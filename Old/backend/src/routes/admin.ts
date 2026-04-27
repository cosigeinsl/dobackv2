/**
 * 🔐 ENDPOINTS ADMINISTRATIVOS
 * Solo accesibles por rol ADMIN o MANAGER
 * 
 * Endpoints:
 * - POST /api/admin/delete-all-data - Eliminar TODOS los datos de la organización
 * - POST /api/admin/delete-vehicle-data - Eliminar datos de un vehículo específico
 * - POST /api/admin/process-all-cmadrid - Batch carpeta CMadrid (scripts)
 * - POST /api/admin/regenerate-all-events - Regeneración global de eventos
 */

import { Request, Response, Router } from 'express';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireRole } from '../middleware/authorization';
import { requireOrg } from '../middleware/requireOrg';
import { kpiCacheService } from '../services/KPICacheService';
import { setMaintenanceMode } from '../services/maintenanceModeService';
import { UserRole } from '../types/domain';
import { createLogger } from '../utils/logger';
import { MissionControlService } from '../services/MissionControlService';
import uploadBatchRoutes from './uploadOps';
import { auditBusinessEvent, BusinessAction, ResourceType } from '../harness/audit/AuditBusinessService';

const router = Router();
const logger = createLogger('AdminAPI');

/** Middleware: solo ADMIN o MANAGER; requireOrg garantiza req.orgId */
const adminOrManager = [requireOrg, requireRole([UserRole.ADMIN, UserRole.MANAGER])];

/** Rate limiter para operaciones destructivas: 1 request por 5 minutos por IP+usuario */
const destructiveRateLimit = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 1,
    keyGenerator: (req: Request) => `${req.ip}-${req.user?.id ?? 'anon'}`,
    message: { success: false, error: 'Límite de operaciones destructivas alcanzado. Espere 5 minutos.' },
    standardHeaders: true,
    legacyHeaders: false,
});

/**
 * PUT /api/admin/maintenance-mode
 * Activa o desactiva el modo mantenimiento del sistema (solo ADMIN).
 */
router.put('/maintenance-mode', authenticate, requireOrg, requireRole([UserRole.ADMIN]), async (req: Request, res: Response) => {
    try {
        const enabled = req.body?.enabled === true;
        setMaintenanceMode(enabled);
        logger.info('Modo mantenimiento actualizado', { enabled, userId: req.user?.id });
        return res.json({ success: true, enabled });
    } catch (error: unknown) {
        logger.error('Error actualizando modo mantenimiento', error);
        return res.status(500).json({ success: false, error: 'Error al actualizar modo mantenimiento' });
    }
});

/**
 * GET /api/admin/mission-control
 * Aggregated system governance status for admin Mission Control.
 */
router.get('/mission-control', authenticate, requireOrg, requireRole([UserRole.ADMIN]), async (_req: Request, res: Response) => {
    try {
        const status = await MissionControlService.getFullStatus();
        return res.json({ success: true, data: status });
    } catch (error: unknown) {
        logger.error('Error fetching mission control status', error);
        return res.status(500).json({ success: false, error: 'Error al obtener estado del sistema' });
    }
});

/**
 * POST /api/admin/delete-all-data
 * Elimina TODOS los datos de una organización
 * ⚠️ ACCIÓN IRREVERSIBLE - Para ADMIN o MANAGER
 */
router.post('/delete-all-data', authenticate, ...adminOrManager, destructiveRateLimit, async (req: Request, res: Response) => {
    try {
        const { confirmacion } = req.body;

        if (confirmacion !== 'ELIMINAR_TODO') {
            return res.status(400).json({
                success: false,
                error: 'Confirmación incorrecta. Debe enviar: confirmacion: "ELIMINAR_TODO"'
            });
        }

        const orgId = req.orgId;
        if (!orgId) return res.status(401).json({ success: false, error: 'Organization context required' });

        logger.warn(`🚨 BORRADO TOTAL DE DATOS iniciado`, {
            userId: req.user?.id,
            userEmail: req.user?.email,
            organizationId: orgId,
            timestamp: new Date().toISOString()
        });

        // Objeto para contar registros eliminados
        const deletedCounts = {
            sessions: 0,
            events: 0,
            segments: 0,
            gps: 0,
            can: 0,
            rotativo: 0,
            estabilidad: 0,
            operationalKeys: 0
        };

        // Usar transacción para seguridad (todo o nada)
        await prisma.$transaction(async (tx) => {
            // ORDEN CORRECTO: Eliminar tablas dependientes primero, padres al final

            // 1. Eliminar segmentos operacionales (dependen de Session)
            const seg = await tx.operationalStateSegment.deleteMany({
                where: {
                    Session: { organizationId: orgId }
                }
            });
            deletedCounts.segments = seg.count;

            // 2. Eliminar OperationalKeys (tabla vieja, por si acaso)
            try {
                const opKeys = await tx.operationalKey.deleteMany({
                    where: {
                        Session: { organizationId: orgId }
                    }
                });
                deletedCounts.operationalKeys = opKeys.count;
            } catch (e) {
                logger.warn('No se pudieron eliminar OperationalKeys (tabla puede no existir)');
            }

            // 3. Eliminar eventos de estabilidad (dependen de Session)
            const evt = await tx.stability_events.deleteMany({
                where: {
                    Session: { organizationId: orgId }
                }
            });
            deletedCounts.events = evt.count;

            // 4. Eliminar mediciones GPS (dependen de Session)
            const gps = await tx.gpsMeasurement.deleteMany({
                where: {
                    Session: { organizationId: orgId }
                }
            });
            deletedCounts.gps = gps.count;

            // 5. Eliminar mediciones CAN (dependen de Session)
            const can = await tx.canMeasurement.deleteMany({
                where: {
                    Session: { organizationId: orgId }
                }
            });
            deletedCounts.can = can.count;

            // 6. Eliminar mediciones Rotativo (dependen de Session)
            const rot = await tx.rotativoMeasurement.deleteMany({
                where: {
                    Session: { organizationId: orgId }
                }
            });
            deletedCounts.rotativo = rot.count;

            // 7. Eliminar mediciones de Estabilidad (dependen de Session)
            const stb = await tx.stabilityMeasurement.deleteMany({
                where: {
                    Session: { organizationId: orgId }
                }
            });
            deletedCounts.estabilidad = stb.count;

            // 8. Eliminar sesiones (tabla padre, al final)
            const ses = await tx.session.deleteMany({
                where: { organizationId: orgId }
            });
            deletedCounts.sessions = ses.count;

            logger.warn(`✅ Borrado completado exitosamente:`, deletedCounts);
        }, { timeout: 60000 });

        // Invalidar TODA la caché de KPIs
        try {
            await kpiCacheService.invalidateAllByOrg(orgId);
            logger.info('✅ Caché de KPIs invalidada');
        } catch (cacheError) {
            logger.error('Error invalidando caché (no crítico):', cacheError);
        }

        // v15 S2-01: AuditLog en BD para acción destructiva (no solo logger.warn).
        auditBusinessEvent({
            actionType: BusinessAction.DATA_DELETED_ALL,
            resourceType: ResourceType.ORGANIZATION,
            resourceId: orgId,
            summary: `Borrado total de datos de organización ${orgId}`,
            metadata: {
                deletedCounts,
                requestedBy: req.user?.id,
                requestedAt: new Date().toISOString(),
                confirmacion,
                ip: req.ip,
            },
        });

        res.json({
            success: true,
            message: 'Todos los datos han sido eliminados exitosamente',
            deleted: deletedCounts
        });

    } catch (error: unknown) {
        logger.error('❌ Error ejecutando borrado total de datos:', {
            error: error instanceof Error ? error.message : error,
            stack: error instanceof Error ? error.stack : undefined
        });
        res.status(500).json({
            success: false,
            error: 'Error al eliminar datos',
            details: error instanceof Error ? error.message : 'Error desconocido'
        });
    }
});

/**
 * POST /api/admin/delete-vehicle-data
 * Elimina TODOS los datos de un vehículo específico
 * ⚠️ ACCIÓN IRREVERSIBLE - Para ADMIN o MANAGER
 */
router.post('/delete-vehicle-data', authenticate, ...adminOrManager, destructiveRateLimit, async (req: Request, res: Response) => {
    try {
        const { vehicleIdentifier, confirmacion } = req.body;

        if (!vehicleIdentifier) {
            return res.status(400).json({
                success: false,
                error: 'Se requiere el identificador del vehículo (vehicleIdentifier)'
            });
        }

        if (confirmacion !== 'ELIMINAR_VEHICULO') {
            return res.status(400).json({
                success: false,
                error: 'Confirmación incorrecta. Debe enviar: confirmacion: "ELIMINAR_VEHICULO"'
            });
        }

        const orgId = req.orgId;
        if (!orgId) return res.status(401).json({ success: false, error: 'Organization context required' });

        // Buscar el vehículo por identificador dentro de la organización
        const vehicle = await prisma.vehicle.findFirst({
            where: {
                identifier: vehicleIdentifier,
                organizationId: orgId
            }
        });

        if (!vehicle) {
            return res.status(404).json({
                success: false,
                error: `No se encontró el vehículo ${vehicleIdentifier} en tu organización`
            });
        }

        logger.warn(`🚨 BORRADO DE DATOS DE VEHÍCULO iniciado`, {
            userId: req.user?.id,
            userEmail: req.user?.email,
            organizationId: orgId,
            vehicleId: vehicle.id,
            vehicleIdentifier: vehicleIdentifier,
            timestamp: new Date().toISOString()
        });

        // Objeto para contar registros eliminados
        const deletedCounts = {
            sessions: 0,
            events: 0,
            segments: 0,
            gps: 0,
            can: 0,
            rotativo: 0,
            estabilidad: 0,
            operationalKeys: 0
        };

        // Usar transacción para seguridad (todo o nada)
        await prisma.$transaction(async (tx) => {
            // ORDEN CORRECTO: Eliminar tablas dependientes primero, padres al final

            // 1. Eliminar segmentos operacionales (dependen de Session)
            const seg = await tx.operationalStateSegment.deleteMany({
                where: {
                    Session: { 
                        vehicleId: vehicle.id,
                        organizationId: orgId 
                    }
                }
            });
            deletedCounts.segments = seg.count;

            // 2. Eliminar OperationalKeys (tabla vieja, por si acaso)
            try {
                const opKeys = await tx.operationalKey.deleteMany({
                    where: {
                        Session: { 
                            vehicleId: vehicle.id,
                            organizationId: orgId 
                        }
                    }
                });
                deletedCounts.operationalKeys = opKeys.count;
            } catch (e) {
                logger.warn('No se pudieron eliminar OperationalKeys (tabla puede no existir)');
            }

            // 3. Eliminar eventos de estabilidad (dependen de Session)
            const evt = await tx.stability_events.deleteMany({
                where: {
                    Session: { 
                        vehicleId: vehicle.id,
                        organizationId: orgId 
                    }
                }
            });
            deletedCounts.events = evt.count;

            // 4. Eliminar mediciones GPS (dependen de Session)
            const gps = await tx.gpsMeasurement.deleteMany({
                where: {
                    Session: { 
                        vehicleId: vehicle.id,
                        organizationId: orgId 
                    }
                }
            });
            deletedCounts.gps = gps.count;

            // 5. Eliminar mediciones CAN (dependen de Session)
            const can = await tx.canMeasurement.deleteMany({
                where: {
                    Session: { 
                        vehicleId: vehicle.id,
                        organizationId: orgId 
                    }
                }
            });
            deletedCounts.can = can.count;

            // 6. Eliminar mediciones Rotativo (dependen de Session)
            const rot = await tx.rotativoMeasurement.deleteMany({
                where: {
                    Session: { 
                        vehicleId: vehicle.id,
                        organizationId: orgId 
                    }
                }
            });
            deletedCounts.rotativo = rot.count;

            // 7. Eliminar mediciones de Estabilidad (dependen de Session)
            const stb = await tx.stabilityMeasurement.deleteMany({
                where: {
                    Session: { 
                        vehicleId: vehicle.id,
                        organizationId: orgId 
                    }
                }
            });
            deletedCounts.estabilidad = stb.count;

            // 8. Eliminar sesiones (tabla padre, al final)
            const ses = await tx.session.deleteMany({
                where: { 
                    vehicleId: vehicle.id,
                    organizationId: orgId 
                }
            });
            deletedCounts.sessions = ses.count;

            logger.warn(`✅ Borrado de vehículo ${vehicleIdentifier} completado exitosamente:`, deletedCounts);
        }, { timeout: 60000 });

        // Invalidar TODA la caché de KPIs
        try {
            await kpiCacheService.invalidateAllByOrg(orgId);
            logger.info('✅ Caché de KPIs invalidada');
        } catch (cacheError) {
            logger.error('Error invalidando caché (no crítico):', cacheError);
        }

        // v15 S2-01: AuditLog en BD para borrado de vehículo.
        auditBusinessEvent({
            actionType: BusinessAction.DATA_DELETED_VEHICLE,
            resourceType: ResourceType.VEHICLE,
            resourceId: vehicle.id,
            summary: `Borrado de datos del vehículo ${vehicleIdentifier}`,
            metadata: {
                deletedCounts,
                vehicleIdentifier,
                organizationId: orgId,
                requestedBy: req.user?.id,
                requestedAt: new Date().toISOString(),
                confirmacion,
                ip: req.ip,
            },
        });

        res.json({
            success: true,
            message: `Todos los datos del vehículo ${vehicleIdentifier} han sido eliminados exitosamente`,
            vehicleIdentifier: vehicleIdentifier,
            deleted: deletedCounts
        });

    } catch (error: unknown) {
        logger.error('❌ Error ejecutando borrado de datos de vehículo:', {
            error: error instanceof Error ? error.message : error,
            stack: error instanceof Error ? error.stack : undefined
        });
        res.status(500).json({
            success: false,
            error: 'Error al eliminar datos del vehículo',
            details: error instanceof Error ? error.message : 'Error desconocido'
        });
    }
});

/** Batch CMadrid + regeneración global de eventos (solo ADMIN/MANAGER; ver uploadOps.ts) */
router.use(authenticate, ...adminOrManager, uploadBatchRoutes);

/**
 * GET /api/admin/organizations
 * Lista todas las organizaciones (solo ADMIN)
 */
router.get('/organizations', authenticate, requireRole([UserRole.ADMIN]), async (req: Request, res: Response) => {
    try {
        const organizations = await prisma.organization.findMany({
            select: {
                id: true,
                name: true,
                createdAt: true,
                _count: {
                    select: {
                        Vehicle: true,
                        User: true
                    }
                }
            },
            orderBy: { name: 'asc' }
        });

        res.json({ success: true, data: organizations });
    } catch (error) {
        logger.error('Error obteniendo organizaciones', error);
        res.status(500).json({ success: false, error: 'Error al obtener organizaciones' });
    }
});

/**
 * GET /api/admin/operations/:organizationId
 * Panel de operaciones para una organización específica (solo ADMIN)
 * Devuelve resumen de jobs, métricas de procesamiento y estado de tablas
 */
router.get('/operations/:organizationId', authenticate, requireRole([UserRole.ADMIN]), async (req: Request, res: Response) => {
    try {
        const { organizationId } = req.params;
        const { days = '7' } = req.query;
        const daysNum = parseInt(days as string, 10);

        const startDate = new Date();
        startDate.setDate(startDate.getDate() - daysNum);
        startDate.setHours(0, 0, 0, 0);

        // 1. Resumen de jobs de ingestión
        const ingestionStats = await prisma.ingestionJob.groupBy({
            by: ['status'],
            where: {
                organizationId,
                createdAt: { gte: startDate }
            },
            _count: { id: true }
        });

        // 2. Últimos 50 jobs
        const recentJobs = await prisma.ingestionJob.findMany({
            where: { organizationId },
            orderBy: { createdAt: 'desc' },
            take: 50,
            select: {
                id: true,
                fileName: true,
                status: true,
                errorMessage: true,
                createdAt: true,
                updatedAt: true,
                completedAt: true,
                vehicleId: true,
                sessionIds: true
            }
        });

        // 3. Métricas de tablas
        const [
            totalSessions,
            totalGps,
            totalStability,
            totalRotativo,
            totalGeofenceEvents,
            totalVehicles,
            lastIngestion
        ] = await Promise.all([
            prisma.session.count({ where: { organizationId } }),
            prisma.gpsMeasurement.count({ where: { Session: { organizationId } } }),
            prisma.stability_events.count({ where: { Session: { organizationId } } }),
            prisma.rotativoMeasurement.count({ where: { Session: { organizationId } } }),
            prisma.geofenceEvent.count({ where: { organizationId } }),
            prisma.vehicle.count({ where: { organizationId } }),
            prisma.ingestionJob.findFirst({
                where: { organizationId, status: 'COMPLETED' },
                orderBy: { completedAt: 'desc' },
                select: { completedAt: true, fileName: true }
            })
        ]);

        // 4. Últimas sesiones procesadas
        const recentSessions = await prisma.session.findMany({
            where: { organizationId },
            orderBy: { startTime: 'desc' },
            take: 20,
            include: {
                Vehicle: { select: { id: true, name: true } }
            }
        });

        // Obtener counts por separado para evitar conflicto select+include
        const sessionCounts = await Promise.all(
            recentSessions.map(s => prisma.session.findUnique({
                where: { id: s.id },
                select: {
                    _count: {
                        select: {
                            GpsMeasurement: true,
                            stability_events: true,
                            RotativoMeasurement: true
                        }
                    }
                }
            }))
        );

        res.json({
            success: true,
            data: {
                summary: {
                    totalVehicles,
                    totalSessions,
                    totalGpsMeasurements: totalGps,
                    totalStabilityEvents: totalStability,
                    totalRotativoMeasurements: totalRotativo,
                    totalGeofenceEvents,
                    lastIngestion: lastIngestion ? {
                        fileName: lastIngestion.fileName,
                        completedAt: lastIngestion.completedAt
                    } : null
                },
                jobs: {
                    stats: ingestionStats.reduce((acc, stat) => {
                        acc[stat.status] = stat._count.id;
                        return acc;
                    }, {} as Record<string, number>),
                    recent: recentJobs
                },
                sessions: {
                    recent: recentSessions.map((s, idx) => ({
                        id: s.id,
                        vehicleName: s.Vehicle?.name || s.vehicleId,
                        vehicleId: s.vehicleId,
                        startTime: s.startTime,
                        endTime: s.endTime,
                        duration: s.endTime && s.startTime
                            ? Math.round((s.endTime.getTime() - s.startTime.getTime()) / 1000)
                            : null,
                        gpsCount: (sessionCounts[idx] as { _count?: { GpsMeasurement?: number; stability_events?: number; RotativoMeasurement?: number } } | null | undefined)?._count?.GpsMeasurement ?? 0,
                        stabilityCount: (sessionCounts[idx] as { _count?: { GpsMeasurement?: number; stability_events?: number; RotativoMeasurement?: number } } | null | undefined)?._count?.stability_events ?? 0,
                        rotativoCount: (sessionCounts[idx] as { _count?: { GpsMeasurement?: number; stability_events?: number; RotativoMeasurement?: number } } | null | undefined)?._count?.RotativoMeasurement ?? 0
                    }))
                }
            }
        });
    } catch (error) {
        logger.error('Error obteniendo operaciones', error);
        res.status(500).json({ success: false, error: 'Error al obtener operaciones' });
    }
});

/**
 * GET /api/admin/operations/:organizationId/delete-preview
 * Preview de borrado: muestra exactamente qué datos se eliminarán
 */
router.get('/operations/:organizationId/delete-preview', authenticate, requireRole([UserRole.ADMIN]), async (req: Request, res: Response) => {
    try {
        const { organizationId } = req.params;
        const orgWhere = { organizationId };
        const sessionWhere = { Session: { organizationId } };

        // Get ALL sessions with per-session counts
        const sessions = await prisma.session.findMany({
            where: orgWhere,
            orderBy: { startTime: 'desc' },
            include: {
                Vehicle: { select: { id: true, name: true } },
                _count: {
                    select: {
                        GpsMeasurement: true,
                        CanMeasurement: true,
                        StabilityMeasurement: true,
                        RotativoMeasurement: true,
                        stability_events: true,
                        speed_violations: true,
                        OperationalKey: true,
                        operationalStateSegments: true,
                        ProcessingLog: true,
                        Evidence: true,
                    }
                }
            }
        });

        // Aggregate totals
        const [
            totalGps, totalCan, totalStability, totalRotativo,
            totalEvents, totalViolations, totalSegments, totalKeys,
            totalGeofenceEvents, totalIngestionJobs, totalProcessingLogs
        ] = await Promise.all([
            prisma.gpsMeasurement.count({ where: sessionWhere }),
            prisma.canMeasurement.count({ where: sessionWhere }),
            prisma.stabilityMeasurement.count({ where: sessionWhere }),
            prisma.rotativoMeasurement.count({ where: sessionWhere }),
            prisma.stability_events.count({ where: sessionWhere }),
            prisma.speedViolation.count({ where: sessionWhere }),
            prisma.operationalStateSegment.count({ where: sessionWhere }),
            prisma.operationalKey.count({ where: sessionWhere }),
            prisma.geofenceEvent.count({ where: orgWhere }),
            prisma.ingestionJob.count({ where: orgWhere }),
            prisma.processingLog.count({ where: sessionWhere }),
        ]);

        // What STAYS (for reassurance)
        const [vehicleCount, userCount, geofenceCount, zoneCount] = await Promise.all([
            prisma.vehicle.count({ where: orgWhere }),
            prisma.user.count({ where: orgWhere }),
            prisma.geofence.count({ where: orgWhere }),
            prisma.zone.count({ where: orgWhere }),
        ]);

        res.json({
            success: true,
            data: {
                sessions: sessions.map(s => ({
                    id: s.id,
                    vehicleId: s.vehicleId,
                    vehicleName: s.Vehicle?.name || s.vehicleId,
                    startTime: s.startTime,
                    endTime: s.endTime,
                    duration: s.endTime && s.startTime
                        ? Math.round((s.endTime.getTime() - s.startTime.getTime()) / 1000)
                        : null,
                    gpsCount: s._count.GpsMeasurement,
                    canCount: s._count.CanMeasurement,
                    stabilityCount: s._count.StabilityMeasurement,
                    rotativoCount: s._count.RotativoMeasurement,
                    eventCount: s._count.stability_events,
                    violationCount: s._count.speed_violations,
                })),
                totals: {
                    sessions: sessions.length,
                    gps: totalGps,
                    can: totalCan,
                    stability: totalStability,
                    rotativo: totalRotativo,
                    events: totalEvents,
                    violations: totalViolations,
                    segments: totalSegments,
                    operationalKeys: totalKeys,
                    geofenceEvents: totalGeofenceEvents,
                    ingestionJobs: totalIngestionJobs,
                    processingLogs: totalProcessingLogs,
                },
                preserved: {
                    vehicles: vehicleCount,
                    users: userCount,
                    geofences: geofenceCount,
                    zones: zoneCount,
                }
            }
        });
    } catch (error) {
        logger.error('Error obteniendo preview de borrado', error);
        res.status(500).json({ success: false, error: 'Error al obtener preview' });
    }
});

/**
 * POST /api/admin/operations/:organizationId/delete-sessions
 * Borrado de todas las sesiones de una organización (solo ADMIN)
 */
router.post('/operations/:organizationId/delete-sessions', authenticate, requireRole([UserRole.ADMIN]), async (req: Request, res: Response) => {
    try {
        const { organizationId } = req.params;

        const { deleteSessionsByOrganizations } = await import('../services/SessionDeleteService');
        const { kpiCacheService } = await import('../services/KPICacheService');

        const deletedCounts = await deleteSessionsByOrganizations({
            organizationIds: [organizationId],
            actorUserId: req.user?.id,
            reason: 'Borrado desde Panel de Operaciones Admin',
            source: 'admin-delete-all-data'
        });

        await kpiCacheService.invalidateAllByOrg(organizationId);

        res.json({
            success: true,
            data: {
                message: 'Sesiones eliminadas exitosamente',
                organizationId,
                deleted: deletedCounts
            }
        });
    } catch (error) {
        logger.error('Error borrando sesiones desde admin', error);
        res.status(500).json({ success: false, error: 'Error al borrar sesiones' });
    }
});

/**
 * GET /api/admin/audit-log/:organizationId
 * Log de auditoría de operaciones (subidas, regeneraciones, deletes)
 */
router.get('/audit-log/:organizationId', authenticate, requireRole([UserRole.ADMIN]), async (req: Request, res: Response) => {
    try {
        const { organizationId } = req.params;
        const { limit = '100', offset = '0', type } = req.query;

        const where: Record<string, unknown> = {};

        if (organizationId) {
            where.organizationId = organizationId;
        }

        if (type) {
            where.decision = type;
        }

        const logs = await prisma.auditLog.findMany({
            where,
            orderBy: { when: 'desc' },
            take: parseInt(limit as string, 10),
            skip: parseInt(offset as string, 10),
            select: {
                id: true,
                decision: true,
                who: true,
                what: true,
                why: true,
                when: true,
                organizationId: true
            }
        });

        const total = await prisma.auditLog.count({ where });

        res.json({
            success: true,
            data: {
                logs,
                total,
                limit: parseInt(limit as string, 10),
                offset: parseInt(offset as string, 10)
            }
        });
    } catch (error) {
        logger.error('Error obteniendo audit log', error);
        // Si la tabla no existe, devolver empty
        const err = error as Error & { code?: string };
        if (err.message?.includes('does not exist') || err.code === 'P2021') {
            return res.json({ success: true, data: { logs: [], total: 0 } });
        }
        res.status(500).json({ success: false, error: 'Error al obtener audit log' });
    }
});

// ---------------------------------------------------------------------------
// Device Management (WebSocket vehicle tokens)
// ---------------------------------------------------------------------------

import { generateToken, revokeToken, getTokenStatus } from '../services/realtime/DeviceTokenService';

/**
 * POST /api/admin/devices/:vehicleId/token
 * Genera un nuevo token para un vehículo (conectar por WebSocket)
 */
router.post('/devices/:vehicleId/token', authenticate, ...adminOrManager, async (req: Request, res: Response) => {
    try {
        const { vehicleId } = req.params;
        const orgId = req.orgId;

        if (!orgId) {
            return res.status(401).json({ success: false, error: 'Organization context required' });
        }

        // Verificar que el vehículo pertenece a la organización
        const vehicle = await prisma.vehicle.findFirst({
            where: { id: vehicleId, organizationId: orgId },
            select: { id: true, name: true, identifier: true }
        });

        if (!vehicle) {
            return res.status(404).json({ success: false, error: 'Vehículo no encontrado en tu organización' });
        }

        const result = await generateToken(vehicleId);

        logger.info('Token de dispositivo generado', {
            vehicleId,
            identifier: vehicle.identifier,
            orgId,
            userId: req.user?.id
        });

        res.json({
            success: true,
            data: {
                vehicleId: vehicle.id,
                vehicleName: vehicle.name,
                identifier: vehicle.identifier,
                token: result.token,
                expiresAt: result.expiresAt,
                note: 'Este token solo se muestra una vez. Guárdalo de forma segura.'
            }
        });
    } catch (error: unknown) {
        logger.error('Error generando token de dispositivo', error);
        res.status(500).json({ success: false, error: 'Error al generar token de dispositivo' });
    }
});

/**
 * DELETE /api/admin/devices/:vehicleId/token
 * Revoca el token de un vehículo
 */
router.delete('/devices/:vehicleId/token', authenticate, ...adminOrManager, async (req: Request, res: Response) => {
    try {
        const { vehicleId } = req.params;
        const orgId = req.orgId;

        if (!orgId) {
            return res.status(401).json({ success: false, error: 'Organization context required' });
        }

        // Verificar que el vehículo pertenece a la organización
        const vehicle = await prisma.vehicle.findFirst({
            where: { id: vehicleId, organizationId: orgId },
            select: { id: true }
        });

        if (!vehicle) {
            return res.status(404).json({ success: false, error: 'Vehículo no encontrado en tu organización' });
        }

        await revokeToken(vehicleId);

        logger.info('Token de dispositivo revocado', {
            vehicleId,
            orgId,
            userId: req.user?.id
        });

        res.json({ success: true, message: 'Token revocado correctamente' });
    } catch (error: unknown) {
        logger.error('Error revocando token de dispositivo', error);
        res.status(500).json({ success: false, error: 'Error al revocar token de dispositivo' });
    }
});

/**
 * GET /api/admin/devices/:vehicleId/token/status
 * Obtiene el estado del token de un vehículo
 */
router.get('/devices/:vehicleId/token/status', authenticate, ...adminOrManager, async (req: Request, res: Response) => {
    try {
        const { vehicleId } = req.params;
        const orgId = req.orgId;

        if (!orgId) {
            return res.status(401).json({ success: false, error: 'Organization context required' });
        }

        // Verificar que el vehículo pertenece a la organización
        const vehicle = await prisma.vehicle.findFirst({
            where: { id: vehicleId, organizationId: orgId },
            select: { id: true }
        });

        if (!vehicle) {
            return res.status(404).json({ success: false, error: 'Vehículo no encontrado en tu organización' });
        }

        const status = await getTokenStatus(vehicleId);

        res.json({
            success: true,
            data: {
                vehicleId,
                hasToken: status?.hasToken ?? false,
                expiresAt: status?.expiresAt
            }
        });
    } catch (error: unknown) {
        logger.error('Error obteniendo estado de token', error);
        res.status(500).json({ success: false, error: 'Error al obtener estado de token' });
    }
});

/**
 * POST /api/admin/devices/:vehicleId/command
 * Envía un comando a un vehículo conectado por WebSocket
 */
router.post('/devices/:vehicleId/command', authenticate, ...adminOrManager, async (req: Request, res: Response) => {
    try {
        const { vehicleId } = req.params;
        const { command, data } = req.body;
        const orgId = req.orgId;

        if (!orgId) {
            return res.status(401).json({ success: false, error: 'Organization context required' });
        }

        if (!command) {
            return res.status(400).json({ success: false, error: 'Comando requerido (DIAGNOSTIC, CONFIG_UPDATE, REBOOT, PING)' });
        }

        const validCommands = ['DIAGNOSTIC', 'CONFIG_UPDATE', 'REBOOT', 'PING'];
        if (!validCommands.includes(command)) {
            return res.status(400).json({ 
                success: false, 
                error: `Comando inválido. Usar: ${validCommands.join(', ')}` 
            });
        }

        // Verificar que el vehículo pertenece a la organización
        const vehicle = await prisma.vehicle.findFirst({
            where: { id: vehicleId, organizationId: orgId },
            select: { id: true, name: true, identifier: true }
        });

        if (!vehicle) {
            return res.status(404).json({ success: false, error: 'Vehículo no encontrado en tu organización' });
        }

        // Importar VehicleWebSocket y enviar comando
        const { VehicleWebSocket } = await import('../websocket/vehicleWebSocket');
        
        const sent = await VehicleWebSocket.sendCommand(vehicleId, {
            type: command,
            data: data ?? {}
        });

        if (!sent) {
            return res.status(409).json({ 
                success: false, 
                error: 'Vehículo no conectado actualmente. El comando se enviará cuando se reconecte.' 
            });
        }

        logger.info('Comando enviado a vehículo', {
            vehicleId,
            identifier: vehicle.identifier,
            command,
            userId: req.user?.id
        });

        res.json({
            success: true,
            data: {
                vehicleId: vehicle.id,
                vehicleName: vehicle.name,
                identifier: vehicle.identifier,
                command,
                status: 'sent'
            }
        });
    } catch (error: unknown) {
        logger.error('Error enviando comando a vehículo', error);
        res.status(500).json({ success: false, error: 'Error al enviar comando' });
    }
});

/**
 * GET /api/admin/devices/connected
 * Lista vehículos conectados actualmente por WebSocket
 */
router.get('/devices/connected', authenticate, ...adminOrManager, async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;

        if (!orgId) {
            return res.status(401).json({ success: false, error: 'Organization context required' });
        }

        // Importar VehicleWebSocket para obtener stats
        const { VehicleWebSocket } = await import('../websocket/vehicleWebSocket');
        const stats = VehicleWebSocket.getStats();

        res.json({
            success: true,
            data: {
                totalConnected: stats.totalClients,
                vehicles: stats.vehiclesConnected
            }
        });
    } catch (error: unknown) {
        logger.error('Error obteniendo vehículos conectados', error);
        res.status(500).json({ success: false, error: 'Error al obtener vehículos conectados' });
    }
});

/**
 * GET /api/admin/devices/status
 * Estado de tokens y conexión de TODOS los vehículos de la org (batch)
 */
router.get('/devices/status', authenticate, ...adminOrManager, async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(401).json({ success: false, error: 'Organization context required' });
        }

        // Obtener vehículos con config, última sesión y conteo
        const vehicles = await prisma.vehicle.findMany({
            where: { organizationId: orgId },
            select: {
                id: true,
                name: true,
                identifier: true,
                VehicleConfiguration: {
                    select: { authToken: true, authTokenExpiresAt: true }
                },
                Session: {
                    select: { id: true, startTime: true },
                    orderBy: { startTime: 'desc' },
                    take: 1
                },
                _count: { select: { Session: true } }
            }
        });

        // Obtener última posición conocida por vehículo (RealtimePosition)
        const lastPositions = await prisma.realtimePosition.findMany({
            where: {
                vehicleId: { in: vehicles.map(v => v.id) }
            },
            orderBy: { timestamp: 'desc' },
            distinct: ['vehicleId'],
            select: {
                vehicleId: true,
                lat: true,
                lon: true,
                speed: true,
                timestamp: true
            }
        });
        const posMap = new Map(lastPositions.map(p => [p.vehicleId, p]));

        // Obtener dispositivos conectados
        const { VehicleWebSocket } = await import('../websocket/vehicleWebSocket');
        const stats = VehicleWebSocket.getStats();
        const connectedIds = new Set(stats.vehiclesConnected ?? []);

        const data = vehicles.map(v => {
            const lastSession = v.Session[0] ?? null;
            const pos = posMap.get(v.id);
            return {
                vehicleId: v.id,
                name: v.name,
                identifier: v.identifier,
                hasToken: !!v.VehicleConfiguration?.authToken,
                expiresAt: v.VehicleConfiguration?.authTokenExpiresAt?.toISOString() ?? null,
                isConnected: connectedIds.has(v.id),
                totalSessions: v._count.Session,
                lastActivity: lastSession?.startTime?.toISOString() ?? null,
                lastPosition: pos ? {
                    lat: pos.lat,
                    lon: pos.lon,
                    speed: pos.speed,
                    timestamp: pos.timestamp.toISOString()
                } : null
            };
        });

        res.json({
            success: true,
            data
        });
    } catch (error: unknown) {
        logger.error('Error obteniendo estado de dispositivos', error);
        res.status(500).json({ success: false, error: 'Error al obtener estado de dispositivos' });
    }
});

export default router;
