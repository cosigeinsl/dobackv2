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
import uploadBatchRoutes from './uploadOps';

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

export default router;
