/**
 * Rutas de Ingesta Automática
 * 
 * Endpoints para gestionar la ingesta automática de archivos:
 * - Resumen de ingesta
 * - Lista de jobs
 * - Ejecutar escaneo manual
 * - Ejecutar procesamiento manual
 * 
 * @version 1.0
 * @date 2025-01-15
 */

import * as fs from 'fs';
import * as path from 'path';
import { Request, Response, Router } from 'express';
import { IngestionController } from '../controllers/IngestionController';
import { auditBusinessEvent, BusinessAction, ResourceType } from '../harness/audit/AuditBusinessService';
import { prisma } from '../lib/prisma';
import { authenticate, authorize } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { validateBody } from '../middleware/validate';
import { processIngestionSchema, purgeDataSchema } from '../middleware/schemas';
import { ingestionService } from '../services/IngestionService';
import { deleteAllVehicleData } from '../services/VehicleDataDeletionService';
import { logger } from '../utils/logger';
import { acquireRegenerationLock, releaseRegenerationLock } from '../utils/regenerationLock';

const router = Router();

// ✅ CORRECCIÓN 2026-01-05: Reemplazado attachOrg por requireOrg para seguridad cross-org
// Todas las rutas requieren autenticación
router.use(authenticate);
router.use(requireOrg);

/**
 * GET /api/ingestion/summary
 * Resumen de ingesta del día
 */
router.get('/summary', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        // ✅ Verificar que el modelo ingestionJob existe en Prisma Client
        if (!prisma.ingestionJob) {
            logger.warn('Modelo IngestionJob no disponible en Prisma Client');
            return res.json({
                success: true,
                data: {
                    totalDetected: 0,
                    totalProcessed: 0,
                    totalFailed: 0,
                    totalPending: 0,
                    lastProcessedAt: null,
                    byType: {
                        GPS: { detected: 0, processed: 0, failed: 0 },
                        ESTABILIDAD: { detected: 0, processed: 0, failed: 0 },
                        ROTATIVO: { detected: 0, processed: 0, failed: 0 },
                        CAN: { detected: 0, processed: 0, failed: 0 }
                    }
                },
                message: 'Modelo IngestionJob no disponible. Regenera Prisma Client.'
            });
        }

        // Verificar si la tabla existe (si no, devolver datos vacíos)
        try {
            // Intentar una consulta simple para verificar si la tabla existe
            await prisma.ingestionJob.findFirst({ take: 1 });
        } catch (tableError) {
            // Si la tabla no existe, devolver datos vacíos
            if (tableError.message?.includes('does not exist') ||
                tableError.message?.includes('Unknown model') ||
                tableError.code === 'P2021') {
                logger.warn('Tabla IngestionJob no existe aún, devolviendo datos vacíos');
                return res.json({
                    success: true,
                    data: {
                        totalDetected: 0,
                        totalProcessed: 0,
                        totalFailed: 0,
                        totalPending: 0,
                        lastProcessedAt: null,
                        byType: {
                            GPS: { detected: 0, processed: 0, failed: 0 },
                            ESTABILIDAD: { detected: 0, processed: 0, failed: 0 },
                            ROTATIVO: { detected: 0, processed: 0, failed: 0 },
                            CAN: { detected: 0, processed: 0, failed: 0 }
                        }
                    }
                });
            }
            throw tableError;
        }

        // Estadísticas del día
        // "Archivos Detectados" = archivos que NO están completados (pendientes, procesando o fallidos)
        // Esto evita contar archivos ya procesados como "detectados"
        const [totalDetected, totalProcessed, totalFailed, totalPending] = await Promise.all([
            prisma.ingestionJob.count({
                where: {
                    organizationId: orgId,
                    status: {
                        not: 'COMPLETED'  // Solo contar archivos que NO están completados
                    },
                    detectedAt: { gte: today, lt: tomorrow }
                }
            }),
            prisma.ingestionJob.count({
                where: {
                    organizationId: orgId,
                    status: 'COMPLETED',
                    detectedAt: { gte: today, lt: tomorrow }
                }
            }),
            prisma.ingestionJob.count({
                where: {
                    organizationId: orgId,
                    status: 'FAILED',
                    detectedAt: { gte: today, lt: tomorrow }
                }
            }),
            prisma.ingestionJob.count({
                where: {
                    organizationId: orgId,
                    status: 'PENDING'
                }
            })
        ]);

        // Estadísticas por tipo de archivo
        const byType = await prisma.ingestionJob.groupBy({
            by: ['fileType'],
            where: {
                organizationId: orgId,
                detectedAt: { gte: today, lt: tomorrow }
            },
            _count: true
        });

        const byTypeStats: Record<string, { detected: number; processed: number; failed: number }> = {};

        for (const type of ['GPS', 'ESTABILIDAD', 'ROTATIVO', 'CAN'] as const) {
            const [detected, processed, failed] = await Promise.all([
                prisma.ingestionJob.count({
                    where: {
                        organizationId: orgId,
                        fileType: type,
                        status: {
                            not: 'COMPLETED'  // Solo contar archivos que NO están completados
                        },
                        detectedAt: { gte: today, lt: tomorrow }
                    }
                }),
                prisma.ingestionJob.count({
                    where: {
                        organizationId: orgId,
                        fileType: type,
                        status: 'COMPLETED',
                        detectedAt: { gte: today, lt: tomorrow }
                    }
                }),
                prisma.ingestionJob.count({
                    where: {
                        organizationId: orgId,
                        fileType: type,
                        status: 'FAILED',
                        detectedAt: { gte: today, lt: tomorrow }
                    }
                })
            ]);

            byTypeStats[type] = { detected, processed, failed };
        }

        // Último procesamiento
        const lastProcessed = await prisma.ingestionJob.findFirst({
            where: {
                organizationId: orgId,
                status: 'COMPLETED'
            },
            orderBy: { completedAt: 'desc' },
            select: { completedAt: true }
        });

        res.json({
            success: true,
            data: {
                totalDetected,
                totalProcessed,
                totalFailed,
                totalPending,
                lastProcessedAt: lastProcessed?.completedAt || null,
                byType: byTypeStats
            }
        });
    } catch (error) {
        logger.error('Error obteniendo resumen de ingesta', {
            error: error.message,
            code: error.code,
            stack: error.stack
        });

        // Si es error de tabla no existe, devolver datos vacíos
        if (error.message?.includes('does not exist') ||
            error.message?.includes('Unknown model') ||
            error.code === 'P2021' ||
            error.code === 'P2001') {
            return res.json({
                success: true,
                data: {
                    totalDetected: 0,
                    totalProcessed: 0,
                    totalFailed: 0,
                    totalPending: 0,
                    lastProcessedAt: null,
                    byType: {
                        GPS: { detected: 0, processed: 0, failed: 0 },
                        ESTABILIDAD: { detected: 0, processed: 0, failed: 0 },
                        ROTATIVO: { detected: 0, processed: 0, failed: 0 },
                        CAN: { detected: 0, processed: 0, failed: 0 }
                    }
                },
                message: 'Tabla IngestionJob no existe. Ejecuta la migración de Prisma.'
            });
        }

        res.status(500).json({
            success: false,
            error: error.message,
            details: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
});

/**
 * GET /api/ingestion/jobs
 * Lista de jobs con filtros
 */
router.get('/jobs', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const {
            status,
            vehicleId,
            limit = '50',
            offset = '0'
        } = req.query;

        // ✅ Verificar que el modelo ingestionJob existe en Prisma Client
        if (!prisma.ingestionJob) {
            logger.warn('Modelo IngestionJob no disponible en Prisma Client');
            return res.json({
                success: true,
                data: {
                    jobs: [],
                    total: 0,
                    limit: parseInt((req.query.limit as string) || '50', 10),
                    offset: parseInt((req.query.offset as string) || '0', 10)
                },
                message: 'Modelo IngestionJob no disponible. Regenera Prisma Client.'
            });
        }

        // Verificar si la tabla existe
        try {
            await prisma.ingestionJob.findFirst({ take: 1 });
        } catch (tableError) {
            if (tableError.message?.includes('does not exist') ||
                tableError.message?.includes('Unknown model') ||
                tableError.code === 'P2021') {
                logger.warn('Tabla IngestionJob no existe aún, devolviendo lista vacía');
                return res.json({
                    success: true,
                    data: {
                        jobs: [],
                        total: 0,
                        limit: parseInt(limit as string, 10),
                        offset: parseInt(offset as string, 10)
                    }
                });
            }
            throw tableError;
        }

        const where: Record<string, unknown> = {
            organizationId: orgId
        };

        if (status) {
            where.status = status;
        }

        if (vehicleId) {
            where.vehicleId = vehicleId;
        }

        const [jobs, total] = await Promise.all([
            prisma.ingestionJob.findMany({
                where,
                include: {
                    Vehicle: {
                        select: {
                            id: true,
                            name: true,
                            identifier: true
                        }
                    },
                    Organization: {
                        select: {
                            id: true,
                            name: true
                        }
                    }
                },
                orderBy: { detectedAt: 'desc' },
                take: parseInt(limit as string, 10),
                skip: parseInt(offset as string, 10)
            }),
            prisma.ingestionJob.count({ where })
        ]);

        res.json({
            success: true,
            data: {
                jobs,
                total,
                limit: parseInt(limit as string, 10),
                offset: parseInt(offset as string, 10)
            }
        });
    } catch (error) {
        logger.error('Error obteniendo jobs', {
            error: error.message,
            code: error.code,
            stack: error.stack
        });

        // Si es error de tabla no existe, devolver lista vacía
        if (error.message?.includes('does not exist') ||
            error.message?.includes('Unknown model') ||
            error.code === 'P2021' ||
            error.code === 'P2001') {
            return res.json({
                success: true,
                data: {
                    jobs: [],
                    total: 0,
                    limit: parseInt((req.query.limit as string) || '50', 10),
                    offset: parseInt((req.query.offset as string) || '0', 10)
                },
                message: 'Tabla IngestionJob no existe. Ejecuta la migración de Prisma.'
            });
        }

        res.status(500).json({
            success: false,
            error: error.message,
            details: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
});

/**
 * POST /api/ingestion/scan
 * Ejecuta escaneo manual (ADMIN o MANAGER con email específico)
 */
router.post('/scan', async (req: Request, res: Response) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ success: false, error: 'Authentication required' });

        // Verificar que sea ADMIN o MANAGER con email permitido
        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = (process.env.SUPER_USER_EMAILS || '').split(',').map(e => e.trim()).includes(user.email ?? '');

        if (!isAdmin && !(isManager && isAllowedEmail)) {
            return res.status(403).json({
                success: false,
                error: 'No tienes permisos para ejecutar escaneo manual'
            });
        }

        const orgId = req.orgId;
        let { folderPath, startDate, organizationIds, scanAll, ingestIntoAllOrgs } = req.body;
        if (typeof startDate === 'string' && startDate.trim() === '') startDate = undefined;

        // ✅ ADMIN: Escanear múltiples organizaciones en paralelo (scanAll o organizationIds)
        let orgIdForScan: string | undefined = orgId;
        if (isAdmin) {
            if (scanAll === true) {
                orgIdForScan = undefined; // Escanear todas las organizaciones
                logger.info('Ejecutando escaneo manual (TODAS las organizaciones)', { userId: user.id, folderPath, startDate });
            } else if (Array.isArray(organizationIds) && organizationIds.length > 0) {
                // ingestIntoAllOrgs: escanear UNA carpeta (la primera org con archivos) y crear jobs para TODAS las orgs
                if (ingestIntoAllOrgs === true) {
                    const sourceFolder = await ingestionService.getSourceFolderForOrgs(organizationIds, folderPath);
                    if (!sourceFolder) {
                        return res.status(400).json({
                            success: false,
                            error: 'No se encontró ninguna carpeta con archivos para las organizaciones seleccionadas. Verifica que existan CMadrid, demo o Formacion bajo datosDoback.'
                        });
                    }
                    logger.info('Usando carpeta como fuente para multiorg', { sourceFolder, organizationIds });
                    const r = await ingestionService.scanFolderForMultipleOrgs(sourceFolder, organizationIds, startDate);
                    return res.json({ success: true, data: r });
                }
                // Escanear solo las orgs indicadas (cada una su carpeta)
                logger.info('Ejecutando escaneo manual (múltiples organizaciones)', { userId: user.id, organizationIds, folderPath, startDate });
                const results: { orgId: string; filesDetected: number; jobsCreated: number; errors?: string[] }[] = [];
                for (const oid of organizationIds) {
                    const r = await ingestionService.scanAndEnqueue(folderPath, oid, startDate);
                    results.push({ orgId: oid, ...r });
                }
                const merged = {
                    filesDetected: results.reduce((s, r) => s + r.filesDetected, 0),
                    jobsCreated: results.reduce((s, r) => s + r.jobsCreated, 0),
                    errors: results.flatMap(r => r.errors || [])
                };
                return res.json({ success: true, data: merged });
            }
        }
        if (orgIdForScan === orgId) {
            logger.info('Ejecutando escaneo manual', { userId: user.id, orgId, folderPath, startDate });
        }

        const result = await ingestionService.scanAndEnqueue(folderPath, orgIdForScan, startDate);

        res.json({
            success: true,
            data: result
        });
    } catch (error) {
        logger.error('Error ejecutando escaneo manual', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/ingestion/process
 * Ejecuta procesamiento manual (ADMIN o MANAGER con email específico)
 */
router.post('/process', validateBody(processIngestionSchema), async (req: Request, res: Response) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ success: false, error: 'Authentication required' });

        // Verificar que sea ADMIN o MANAGER con email permitido
        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = (process.env.SUPER_USER_EMAILS || '').split(',').map(e => e.trim()).includes(user.email ?? '');

        if (!isAdmin && !(isManager && isAllowedEmail)) {
            return res.status(403).json({
                success: false,
                error: 'No tienes permisos para ejecutar procesamiento manual'
            });
        }

        // ✅ CRÍTICO: Log detallado de lo que se recibe ANTES de procesar
        logger.info('🔍 DEBUG: Request recibido en /api/ingestion/process', {
            body: req.body,
            bodyType: typeof req.body,
            bodyKeys: Object.keys(req.body || {}),
            hasLimit: 'limit' in (req.body || {}),
            limitValue: req.body?.limit,
            limitType: typeof req.body?.limit,
            bodyStringified: JSON.stringify(req.body)
        });

        // ✅ Límite por defecto de grupos por petición: evita que un solo request dure 30+ min
        // y sea cortado por reinicio del servidor (ts-node-dev al guardar archivos).
        // Para procesar todos de una vez: enviar body { limit: 999 }.
        const DEFAULT_GROUP_LIMIT = 25;
        let limit: number | undefined = undefined;

        if ('limit' in req.body && req.body.limit !== undefined && req.body.limit !== null) {
            const parsedLimit = parseInt(req.body.limit, 10);
            if (!isNaN(parsedLimit) && parsedLimit > 0) {
                limit = parsedLimit;
                logger.info('Límite recibido en request', { limit });
            }
        }
        if (limit === undefined) {
            limit = DEFAULT_GROUP_LIMIT;
            logger.info(`Sin límite en request: usando ${DEFAULT_GROUP_LIMIT} grupos por petición (evita cortes por reinicio). Para todos: body { limit: 999 }`);
        }

        // ✅ NUEVO: Concurrencia para procesar grupos en paralelo (ej. 4 = 4 grupos a la vez)
        let concurrency: number = 1;
        if ('concurrency' in req.body && req.body.concurrency !== undefined && req.body.concurrency !== null) {
            const parsed = parseInt(req.body.concurrency, 10);
            if (!isNaN(parsed) && parsed >= 1 && parsed <= 8) {
                concurrency = parsed;
                logger.info('Concurrencia recibida', { concurrency });
            }
        }

        logger.info('🔧 Ejecutando procesamiento manual', {
            userId: user.id,
            bodyReceived: req.body,
            limitValue: limit,
            limitType: typeof limit,
            concurrency,
            limitFinal: limit !== undefined ? `LÍMITE: ${limit} grupos` : 'SIN LÍMITE (procesar todos)'
        });

        const result = await ingestionService.processPendingJobs(limit, concurrency);

        auditBusinessEvent({
            actionType: BusinessAction.INGESTION_REPROCESSED,
            resourceType: ResourceType.INGESTION_JOB,
            resourceId: 'batch',
            summary: `Ingesta manual: ${result.jobsCompleted} completados, ${result.jobsFailed} fallidos, ${result.sessionIds?.length ?? 0} sesiones creadas`,
            metadata: {
                jobsProcessed: result.jobsProcessed,
                jobsCompleted: result.jobsCompleted,
                jobsFailed: result.jobsFailed,
                sessionsCreated: result.sessionIds?.length ?? 0,
                sessionIds: result.sessionIds?.slice(0, 10),
                triggeredBy: 'manual',
            },
        });

        const pendingJobsRemaining = await prisma.ingestionJob.count({
            where: { status: 'PENDING' }
        });

        res.json({
            success: true,
            data: result,
            pendingJobsRemaining,
            suggestContinue: pendingJobsRemaining > 0
        });
    } catch (error) {
        logger.error('Error ejecutando procesamiento manual', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/ingestion/force-rescan
 * Fuerza el reprocesamiento eliminando jobs existentes y recreándolos (ADMIN o MANAGER con email específico)
 */
router.post('/force-rescan', async (req: Request, res: Response) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ success: false, error: 'Authentication required' });

        // Verificar que sea ADMIN o MANAGER con email permitido
        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = (process.env.SUPER_USER_EMAILS || '').split(',').map(e => e.trim()).includes(user.email ?? '');

        if (!isAdmin && !(isManager && isAllowedEmail)) {
            return res.status(403).json({
                success: false,
                error: 'No tienes permisos para forzar reprocesamiento'
            });
        }

        const orgId = req.orgId;
        let { folderPath, startDate, organizationIds, scanAll, ingestIntoAllOrgs } = req.body;
        // Si startDate viene vacío o solo espacios, no aplicar filtro de fecha (reprocesar todos los archivos)
        if (typeof startDate === 'string' && startDate.trim() === '') startDate = undefined;

        // ✅ ADMIN: Force rescan de múltiples organizaciones
        let orgIdForScan: string | undefined = orgId;
        if (isAdmin) {
            if (scanAll === true) {
                orgIdForScan = undefined; // Todas las organizaciones
                logger.info('Ejecutando force rescan (TODAS las organizaciones)', { userId: user.id, folderPath, startDate });
            } else if (Array.isArray(organizationIds) && organizationIds.length > 0) {
                // ingestIntoAllOrgs: usar una carpeta y crear jobs para todas las orgs
                if (ingestIntoAllOrgs === true) {
                    const sourceFolder = await ingestionService.getSourceFolderForOrgs(organizationIds, folderPath);
                    if (!sourceFolder) {
                        return res.status(400).json({
                            success: false,
                            error: 'No se encontró ninguna carpeta con archivos. Verifica CMadrid, demo o Formacion bajo datosDoback.'
                        });
                    }
                    for (const oid of organizationIds) {
                        await prisma.ingestionJob.deleteMany({ where: { organizationId: oid } });
                    }
                    logger.info('Force rescan multiorg: carpeta fuente', { sourceFolder, organizationIds });
                    const r = await ingestionService.scanFolderForMultipleOrgs(sourceFolder, organizationIds, startDate);
                    return res.json({
                        success: true,
                        data: r,
                        message: `Force rescan completado: ${r.filesDetected} archivos, ${r.jobsCreated} jobs para ${organizationIds.length} orgs`
                    });
                }
                logger.info('Ejecutando force rescan (múltiples organizaciones)', { userId: user.id, organizationIds, folderPath, startDate });
                const results: { orgId: string; filesDetected: number; jobsCreated: number; errors?: string[] }[] = [];
                for (const oid of organizationIds) {
                    const r = await ingestionService.forceRescan(folderPath, oid, startDate);
                    results.push({ orgId: oid, ...r });
                }
                const merged = {
                    filesDetected: results.reduce((s, r) => s + r.filesDetected, 0),
                    jobsCreated: results.reduce((s, r) => s + r.jobsCreated, 0),
                    errors: results.flatMap(r => r.errors || [])
                };
                return res.json({
                    success: true,
                    data: merged,
                    message: `Force rescan completado: ${merged.filesDetected} archivos detectados, ${merged.jobsCreated} jobs creados`
                });
            }
        }
        if (orgIdForScan === orgId) {
            logger.info('Ejecutando force rescan', { userId: user.id, orgId, folderPath, startDate });
        }

        const result = await ingestionService.forceRescan(folderPath, orgIdForScan, startDate);

        res.json({
            success: true,
            data: result,
            message: `Force rescan completado: ${result.filesDetected} archivos detectados, ${result.jobsCreated} jobs creados`
        });
    } catch (error) {
        logger.error('Error ejecutando force rescan', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * DELETE /api/ingestion/cleanup-can
 * Limpia jobs CAN antiguos (ya no se procesan)
 */
router.delete('/cleanup-can', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;

        // Eliminar todos los jobs CAN con status PENDING o FAILED
        const deleted = await prisma.ingestionJob.deleteMany({
            where: {
                organizationId: orgId,
                fileType: 'CAN',
                status: {
                    in: ['PENDING', 'FAILED']
                }
            }
        });

        logger.info(`Jobs CAN eliminados: ${deleted.count}`, {
            organizationId: orgId
        });

        return res.json({
            success: true,
            message: `Se eliminaron ${deleted.count} jobs CAN`,
            deleted: deleted.count
        });
    } catch (error) {
        logger.error('Error limpiando jobs CAN', error);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/ingestion/fix-pending
 * Corrige archivos PENDING que deberían estar COMPLETED
 * (archivos que pertenecen a grupos ya procesados)
 */
router.post('/fix-pending', async (req: Request, res: Response) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ success: false, error: 'Authentication required' });

        // Verificar que sea ADMIN o MANAGER con email permitido
        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = (process.env.SUPER_USER_EMAILS || '').split(',').map(e => e.trim()).includes(user.email ?? '');

        if (!isAdmin && !(isManager && isAllowedEmail)) {
            return res.status(403).json({
                success: false,
                error: 'No tienes permisos para ejecutar esta corrección'
            });
        }

        logger.info('Ejecutando corrección de archivos PENDING en grupos COMPLETED...', {
            userId: user.id
        });

        const result = await ingestionService.fixPendingFilesInCompletedGroups();

        return res.json({
            success: true,
            message: `Corrección completada: ${result.fixed} archivos corregidos`,
            data: result
        });
    } catch (error) {
        logger.error('Error ejecutando corrección de archivos PENDING', error);
        return res.status(500).json({
            success: false,
            error: error.message,
            details: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
});

/**
 * Preflight + segmentos + eventos estabilidad + violaciones + KPIs + postcheck.
 * Misma tubería que scripts/recalcular-incidencias-y-kpis.ps1
 */
async function handleFullRegenerationStart(
    req: Request,
    res: Response,
    routeLabel: 'regenerate-all' | 'regenerate-stability-full'
): Promise<void> {
    try {
        const user = req.user;
        if (!user) { res.status(401).json({ success: false, error: 'Authentication required' }); return; }
        const orgId = req.orgId;

        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = (process.env.SUPER_USER_EMAILS || '').split(',').map(e => e.trim()).includes(user.email ?? '');

        if (!isAdmin && !(isManager && isAllowedEmail)) {
            res.status(403).json({
                success: false,
                error: 'No tienes permisos para ejecutar regeneración'
            });
            return;
        }

        if (!orgId) {
            res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
            return;
        }

        if (!acquireRegenerationLock(orgId)) {
            res.status(409).json({
                success: false,
                error: 'Ya hay una regeneración en curso para esta organización. Espera a que termine.'
            });
            return;
        }

        const { fromDate, verbose } = req.body || {};

        let runRegeneration: (orgId: string, opts?: { fromDate?: string; verbose?: boolean }) => Promise<{ success: boolean; steps: Array<{ name: string; success: boolean; error?: string }> }>;
        try {
            const mod = await import('../scripts/run-regeneration');
            runRegeneration = mod.runRegeneration;
        } catch (err) {
            releaseRegenerationLock(orgId);
            throw err;
        }

        logger.info(`Iniciando regeneración completa (${routeLabel})`, { orgId, fromDate: fromDate || null });

        // No usar setImmediate: en algunos hosts el trabajo diferido no llega a ejecutarse tras res.json.
        // runRegeneration() arranca de inmediato (log + spawn del preflight) y devuelve la promesa sin bloquear.
        const regenOpts = { fromDate: fromDate || undefined, verbose: Boolean(verbose) };
        void runRegeneration(orgId, regenOpts)
            .then((result) => {
                if (result.success) {
                    logger.info(`✅ Regeneración completada (${routeLabel})`, { orgId, steps: result.steps.map((s) => s.name) });
                } else {
                    const failedStep = result.steps.find((s) => !s.success);
                    logger.error(`❌ Regeneración falló (${routeLabel})`, { orgId, failedStep: failedStep?.name, error: failedStep?.error });
                }
            })
            .catch((err) => {
                logger.error(`❌ Error regeneración segundo plano (${routeLabel})`, { orgId, error: err });
            })
            .finally(() => {
                releaseRegenerationLock(orgId);
            });

        const baseStability =
            routeLabel === 'regenerate-stability-full'
                ? 'Regeneración de estabilidad, violaciones y KPIs iniciada en segundo plano'
                : 'Regeneración iniciada en segundo plano';
        const msg = fromDate ? `${baseStability} (desde ${fromDate}). Revisa los logs del backend.` : `${baseStability}. Revisa los logs del backend.`;

        res.json({
            success: true,
            message: msg,
            fromDate: fromDate || null,
            route: routeLabel
        });
    } catch (error) {
        logger.error('Error iniciando regeneración', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
}

/**
 * POST /api/ingestion/regenerate-all
 * Regenera todos los datos: segmentos, eventos, geocercas, violaciones y KPIs.
 */
router.post('/regenerate-all', authorize(['ADMIN']), (req: Request, res: Response) => {
    void handleFullRegenerationStart(req, res, 'regenerate-all');
});

/**
 * POST /api/ingestion/regenerate-stability-full
 * Misma tubería que regenerate-all (UI producción: "Regenerar estabilidad e incidencias").
 */
router.post('/regenerate-stability-full', authorize(['ADMIN']), (req: Request, res: Response) => {
    void handleFullRegenerationStart(req, res, 'regenerate-stability-full');
});

/**
 * POST /api/ingestion/regenerate-events
 * Regenera SOLO eventos de estabilidad (aplica filtro minSamples).
 * Elimina eventos existentes y los regenera con EventDetectorWithGPS.
 * Ejecuta en segundo plano; la respuesta es inmediata.
 */
router.post('/regenerate-events', async (req: Request, res: Response) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ success: false, error: 'Authentication required' });
        const orgId = req.orgId;

        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = (process.env.SUPER_USER_EMAILS || '').split(',').map(e => e.trim()).includes(user.email ?? '');

        if (!isAdmin && !(isManager && isAllowedEmail)) {
            return res.status(403).json({
                success: false,
                error: 'No tienes permisos para ejecutar regeneración de eventos'
            });
        }

        if (!orgId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        if (!acquireRegenerationLock(orgId)) {
            return res.status(409).json({
                success: false,
                error: 'Ya hay una regeneración en curso para esta organización. Espera a que termine.'
            });
        }

        void (async () => {
            try {
                const { EventDetectorWithGPS } = await import('../services/EventDetectorWithGPS');
                const sessions = await prisma.session.findMany({
                    where: { organizationId: orgId },
                    select: { id: true }
                });
                let totalGuardados = 0;
                let sesionesProcesadas = 0;
                let errores = 0;
                const { createSnapshotBeforeRegeneration } = await import('../services/EventSnapshotService');
                for (const s of sessions) {
                    try {
                        // Audit trail: snapshot events before regeneration
                        await createSnapshotBeforeRegeneration(s.id, 'MANUAL_REPROCESS', user.email).catch(() => {});
                        await prisma.stability_events.deleteMany({ where: { session_id: s.id } });
                        const detector = new EventDetectorWithGPS();
                        const r = await detector.detectarYGuardarEventos(s.id);
                        totalGuardados += r.guardados;
                        sesionesProcesadas++;
                    } catch (err) {
                        errores++;
                        logger.error(`Error regenerando eventos sesión ${s.id}: ${err?.message}`);
                    }
                }
                logger.info('✅ Regeneración de eventos completada', {
                    orgId,
                    sesionesProcesadas,
                    totalGuardados,
                    errores
                });
            } catch (err) {
                logger.error('❌ Error en regeneración de eventos', { orgId, error: err?.message });
            } finally {
                releaseRegenerationLock(orgId);
            }
        })();

        res.json({
            success: true,
            message: 'Regeneración de eventos iniciada en segundo plano. Aplica filtro minSamples (episodios <3 muestras se descartan). Revisa los logs del backend.'
        });
    } catch (error) {
        logger.error('Error iniciando regeneración de eventos', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/ingestion/backup-db
 * Ejecuta backup de la base de datos (pg_dump).
 * El archivo se guarda en backups/dobacksoft_backup_YYYYMMDD_HHMMSS.sql
 * Ejecuta en segundo plano; la respuesta es inmediata.
 */
router.post('/backup-db', authorize(['ADMIN']), async (req: Request, res: Response) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ success: false, error: 'Authentication required' });

        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = (process.env.SUPER_USER_EMAILS || '').split(',').map(e => e.trim()).includes(user.email ?? '');

        if (!isAdmin && !(isManager && isAllowedEmail)) {
            return res.status(403).json({
                success: false,
                error: 'No tienes permisos para ejecutar backup'
            });
        }

        const projectRoot = path.resolve(__dirname, '../../../');
        const backupScript = path.join(projectRoot, 'scripts', 'backup', 'backup-bbdd-desde-windows.ps1');

        if (!fs.existsSync(backupScript)) {
            return res.status(500).json({
                success: false,
                error: 'Script de backup no encontrado. Ejecuta manualmente: .\\scripts\\backup-bbdd.ps1'
            });
        }

        // Ejecutar en segundo plano
        const { spawn } = await import('child_process');
        const isWindows = process.platform === 'win32';
        const child = spawn(
            isWindows ? 'powershell' : 'sh',
            isWindows
                ? ['-ExecutionPolicy', 'Bypass', '-File', backupScript]
                : [path.join(projectRoot, 'scripts', 'utils', 'backup-bbdd-completo.sh')],
            { cwd: projectRoot, detached: true, stdio: 'ignore' }
        );
        child.unref();

        res.json({
            success: true,
            message: 'Backup iniciado en segundo plano. El archivo se guardará en backups/'
        });
    } catch (error) {
        logger.error('Error iniciando backup', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/ingestion/delete-vehicle-all-data
 * Elimina de la BDD todo lo asociado a un vehículo (sesiones, eventos, KPIs, etc.) y el propio vehículo.
 * Solo ADMIN o MANAGER con email permitido.
 */
router.post('/delete-vehicle-all-data', async (req: Request, res: Response) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ success: false, error: 'Authentication required' });
        const orgId = req.orgId;
        const { vehicleId } = req.body;

        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = (process.env.SUPER_USER_EMAILS || '').split(',').map(e => e.trim()).includes(user.email ?? '');

        if (!isAdmin && !(isManager && isAllowedEmail)) {
            return res.status(403).json({
                success: false,
                error: 'No tienes permisos para eliminar datos de vehículos'
            });
        }

        if (!vehicleId || typeof vehicleId !== 'string') {
            return res.status(400).json({
                success: false,
                error: 'vehicleId es obligatorio'
            });
        }

        if (!orgId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        const result = await deleteAllVehicleData(vehicleId.trim(), orgId);

        if (!result.success) {
            return res.status(400).json({
                success: false,
                error: result.message
            });
        }

        return res.json({
            success: true,
            message: result.message,
            vehicleName: result.vehicleName,
            vehicleIdentifier: result.vehicleIdentifier
        });
    } catch (error) {
        logger.error('Error eliminando datos del vehículo', error);
        return res.status(500).json({
            success: false,
            error: error.message || 'Error al eliminar datos del vehículo'
        });
    }
});

/**
 * GET /api/ingestion/dashboard/summary
 * Resumen general del estado de ingesta para dashboard
 */
router.get('/dashboard/summary', IngestionController.getSummary);

/**
 * GET /api/ingestion/dashboard/status
 * Estado detallado de ingesta por vehículo y día para dashboard
 */
router.get('/dashboard/status', IngestionController.getStatus);

/**
 * POST /api/ingestion/filewatcher/start
 * Inicia el FileWatcher para detección automática de archivos
 */
router.post('/filewatcher/start', async (req: Request, res: Response) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ success: false, error: 'Authentication required' });
        const { autoProcess } = req.body;

        // Verificar que sea ADMIN o MANAGER con email permitido
        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = (process.env.SUPER_USER_EMAILS || '').split(',').map(e => e.trim()).includes(user.email ?? '');

        if (!isAdmin && !(isManager && isAllowedEmail)) {
            return res.status(403).json({
                success: false,
                error: 'No tienes permisos para iniciar FileWatcher'
            });
        }

        ingestionService.startFileWatcher(autoProcess === true);

        res.json({
            success: true,
            message: 'FileWatcher iniciado exitosamente',
            status: ingestionService.getFileWatcherStatus()
        });
    } catch (error) {
        logger.error('Error iniciando FileWatcher', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * POST /api/ingestion/filewatcher/stop
 * Detiene el FileWatcher
 */
router.post('/filewatcher/stop', async (req: Request, res: Response) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ success: false, error: 'Authentication required' });

        // Verificar que sea ADMIN o MANAGER con email permitido
        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = (process.env.SUPER_USER_EMAILS || '').split(',').map(e => e.trim()).includes(user.email ?? '');

        if (!isAdmin && !(isManager && isAllowedEmail)) {
            return res.status(403).json({
                success: false,
                error: 'No tienes permisos para detener FileWatcher'
            });
        }

        ingestionService.stopFileWatcher();

        res.json({
            success: true,
            message: 'FileWatcher detenido exitosamente',
            status: ingestionService.getFileWatcherStatus()
        });
    } catch (error) {
        logger.error('Error deteniendo FileWatcher', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * GET /api/ingestion/filewatcher/status
 * Obtiene el estado del FileWatcher
 */
router.get('/filewatcher/status', async (req: Request, res: Response) => {
    try {
        const status = ingestionService.getFileWatcherStatus();

        res.json({
            success: true,
            status
        });
    } catch (error) {
        logger.error('Error obteniendo estado de FileWatcher', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * GET /api/ingestion/daily-summary
 * Resumen diario detallado de subidas exitosas y fallidas por vehículo
 */
router.get('/daily-summary', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;

        // ✅ Validar que orgId existe
        if (!orgId) {
            logger.error('Organization ID no encontrado en request');
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        const { date } = req.query;

        // Usar fecha proporcionada o fecha de hoy
        const targetDate = date ? new Date(date as string) : new Date();
        const dateStr = targetDate.toISOString().split('T')[0];
        const startOfDay = new Date(`${dateStr}T00:00:00.000Z`);
        const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

        logger.info('Buscando resumen diario para fecha:', dateStr);

        logger.info('Obteniendo resumen diario de ingesta', { orgId, date: dateStr });

        // 1. Obtener resumen del IngestionService (jobs de ingesta automática)
        type IngestionJobWithVehicle = Awaited<ReturnType<typeof prisma.ingestionJob.findMany>>[number] & { Vehicle?: { id: string; name: string; identifier: string } | null };
        let ingestionJobs: IngestionJobWithVehicle[] = [];
        try {
            ingestionJobs = (await prisma.ingestionJob.findMany({
                where: {
                    organizationId: orgId,
                    detectedAt: { gte: startOfDay, lt: endOfDay }
                },
                include: {
                    Vehicle: {
                        select: {
                            id: true,
                            name: true,
                            identifier: true
                        }
                    }
                },
                orderBy: { detectedAt: 'desc' }
            })) as unknown as IngestionJobWithVehicle[];
        } catch (error) {
            logger.warn('Error obteniendo jobs de ingestion (posiblemente tabla no existe)', error.message);
        }

        // 2. Obtener archivos subidos y sesiones del nuevo servicio
        // ✅ Obtener IDs de vehículos primero para evitar consulta anidada problemática
        const vehicleIds = await prisma.vehicle.findMany({
            where: { organizationId: orgId, active: true },
            select: { id: true }
        }).then(vehicles => vehicles.map(v => v.id));

        // ✅ Si no hay vehículos, devolver respuesta vacía
        if (vehicleIds.length === 0) {
            logger.info('No hay vehículos activos para la organización', { orgId });
            return res.json({
                success: true,
                data: {
                    date: dateStr,
                    summary: {
                        totalVehicles: 0,
                        totalSuccessfulSessions: 0,
                        totalFailedUploads: 0,
                        vehiclesWithIssues: 0
                    },
                    vehicles: [],
                    message: `No hay vehículos activos para la fecha ${dateStr}.`
                }
            });
        }

        const uploadedFiles = await prisma.archivoSubido.findMany({
            where: {
                vehiculoId: { in: vehicleIds },
                fechaSubida: { gte: startOfDay, lt: endOfDay }
            },
            include: {
                Vehicle: {
                    select: {
                        id: true,
                        name: true,
                        identifier: true
                    }
                }
            },
            orderBy: { fechaSubida: 'desc' }
        });

        // ✅ Obtener sesiones con manejo de errores (puede fallar si hay desincronización de schema)
        type SessionWithVehicle = Awaited<ReturnType<typeof prisma.session.findMany>>[number] & { Vehicle?: { id: string; name: string; identifier: string } | null };
        let sessions: SessionWithVehicle[] = [];
        try {
            sessions = (await prisma.session.findMany({
                where: {
                    organizationId: orgId,
                    createdAt: { gte: startOfDay, lt: endOfDay }
                },
                include: {
                    Vehicle: {
                        select: {
                            id: true,
                            name: true,
                            identifier: true
                        }
                    }
                },
                orderBy: { createdAt: 'desc' }
            })) as unknown as SessionWithVehicle[];
        } catch (sessionError) {
            logger.error('Error obteniendo sesiones (posible desincronización de schema)', {
                error: sessionError.message,
                code: sessionError.code,
                meta: sessionError.meta
            });
            // Continuar sin sesiones si hay error (puede ser problema de schema)
            sessions = [];
        }

        // 3. Agrupar información por vehículo
        const vehicleSummary = new Map<string, {
            vehicleId: string;
            vehicleName: string;
            vehicleIdentifier: string;
            successfulSessions: number;
            failedUploads: number;
            missingFiles: string[];
            sessionIds: string[];
            uploadedFiles: { type: string; filename: string; uploadedAt: string }[];
            ingestionJobs: {
                id: string;
                fileName: string;
                fileType: string;
                status: string;
                errorMessage: string | null;
                detectedAt: string;
                completedAt?: string;
                sessionIds: string[];
                originalSessionIdsCount: number;
                validSessionIdsCount: number;
            }[];
            lastActivity: string;
        }>();

        // Procesar archivos subidos
        uploadedFiles.forEach(file => {
            const vehicleId = file.vehiculoId ?? 'UNKNOWN';
            const key = vehicleId;

            if (!vehicleSummary.has(key)) {
                vehicleSummary.set(key, {
                    vehicleId,
                    vehicleName: file.Vehicle?.name || 'Desconocido',
                    vehicleIdentifier: file.Vehicle?.identifier || '',
                    successfulSessions: 0,
                    failedUploads: 0,
                    missingFiles: [],
                    sessionIds: [],
                    uploadedFiles: [],
                    ingestionJobs: [],
                    lastActivity: file.fechaSubida.toISOString()
                });
            }

            const vehicle = vehicleSummary.get(key)!;
            vehicle.uploadedFiles.push({
                type: file.tipo ?? '',
                filename: file.nombre ?? '',
                uploadedAt: file.fechaSubida.toISOString()
            });
            if (file.fechaSubida.toISOString() > vehicle.lastActivity) {
                vehicle.lastActivity = file.fechaSubida.toISOString();
            }
        });

        // ✅ NUEVO: Crear un Set de IDs de sesiones existentes para validación rápida
        const existingSessionIds = new Set(sessions.map(s => s.id));

        // Procesar sesiones creadas
        sessions.forEach(session => {
            const vehicleId = session.vehicleId;
            const key = vehicleId;

            if (!vehicleSummary.has(key)) {
                vehicleSummary.set(key, {
                    vehicleId,
                    vehicleName: session.Vehicle?.name || 'Desconocido',
                    vehicleIdentifier: session.Vehicle?.identifier || '',
                    successfulSessions: 0,
                    failedUploads: 0,
                    missingFiles: [],
                    sessionIds: [],
                    uploadedFiles: [],
                    ingestionJobs: [],
                    lastActivity: session.createdAt.toISOString()
                });
            }

            const vehicle = vehicleSummary.get(key)!;
            vehicle.successfulSessions++;
            vehicle.sessionIds.push(session.id);
            if (session.createdAt.toISOString() > vehicle.lastActivity) {
                vehicle.lastActivity = session.createdAt.toISOString();
            }
        });

        // Procesar jobs de ingestion
        ingestionJobs.forEach(job => {
            // ✅ Validar que vehicleId existe antes de procesar
            const vehicleId = job.vehicleId;
            if (!vehicleId) {
                logger.warn('Job de ingestion sin vehicleId, saltando', { jobId: job.id, fileName: job.fileName });
                return; // Saltar este job si no tiene vehicleId
            }

            const key = vehicleId;

            if (!vehicleSummary.has(key)) {
                vehicleSummary.set(key, {
                    vehicleId,
                    vehicleName: job.Vehicle?.name || 'Desconocido',
                    vehicleIdentifier: job.Vehicle?.identifier || '',
                    successfulSessions: 0,
                    failedUploads: 0,
                    missingFiles: [],
                    sessionIds: [],
                    uploadedFiles: [],
                    ingestionJobs: [],
                    lastActivity: job.detectedAt.toISOString()
                });
            }

            const vehicle = vehicleSummary.get(key);
            if (!vehicle) {
                logger.warn('No se pudo obtener resumen de vehículo', { vehicleId, jobId: job.id });
                return;
            }

            // ✅ NUEVO: Validar que los sessionIds del job existen antes de incluirlos
            const validSessionIds = (job.sessionIds || []).filter(sessionId => existingSessionIds.has(sessionId));

            // ✅ NUEVO: Solo agregar sessionIds válidos al resumen del vehículo
            validSessionIds.forEach(sessionId => {
                if (!vehicle.sessionIds.includes(sessionId)) {
                    vehicle.sessionIds.push(sessionId);
                }
            });

            // ✅ NUEVO: Si el job tiene sessionIds pero ninguno es válido, no contar como sesión exitosa
            // Solo contar como exitoso si tiene sessionIds válidos Y el status es COMPLETED
            if (job.status === 'COMPLETED' && validSessionIds.length > 0) {
                // Las sesiones ya fueron contadas arriba, no duplicar
            } else if (job.status === 'COMPLETED' && (job.sessionIds || []).length > 0 && validSessionIds.length === 0) {
                // ✅ Job completado pero sus sesiones fueron borradas - no contar como exitoso
                logger.debug('Job completado con sesiones borradas, no contando como exitoso', {
                    jobId: job.id,
                    fileName: job.fileName,
                    originalSessionIds: job.sessionIds,
                    validSessionIds: validSessionIds.length
                });
            }

            vehicle.ingestionJobs.push({
                id: job.id,
                fileName: job.fileName,
                fileType: job.fileType,
                status: job.status,
                errorMessage: job.errorMessage,
                detectedAt: job.detectedAt.toISOString(),
                completedAt: job.completedAt?.toISOString(),
                sessionIds: validSessionIds, // ✅ NUEVO: Solo incluir sessionIds válidos
                originalSessionIdsCount: (job.sessionIds || []).length, // ✅ NUEVO: Para debugging
                validSessionIdsCount: validSessionIds.length // ✅ NUEVO: Para debugging
            });

            if (job.status === 'FAILED') {
                vehicle.failedUploads++;
            }

            if (job.detectedAt.toISOString() > vehicle.lastActivity) {
                vehicle.lastActivity = job.detectedAt.toISOString();
            }
        });

        // Determinar archivos faltantes para cada vehículo
        // Los archivos obligatorios son: ESTABILIDAD, GPS, ROTATIVO
        const requiredFileTypes = ['ESTABILIDAD', 'GPS', 'ROTATIVO'];

        for (const [vehicleId, vehicle] of vehicleSummary.entries()) {
            // ✅ NUEVO: Filtrar sessionIds para asegurar que solo incluimos sesiones que existen
            vehicle.sessionIds = vehicle.sessionIds.filter(sessionId => existingSessionIds.has(sessionId));

            // ✅ NUEVO: Recalcular successfulSessions basado solo en sessionIds válidos
            vehicle.successfulSessions = vehicle.sessionIds.length;

            const uploadedTypes = new Set(vehicle.uploadedFiles.map(f => f.type));
            const missing = requiredFileTypes.filter(type => !uploadedTypes.has(type));

            if (missing.length > 0) {
                vehicle.missingFiles = missing;
                // Si faltan archivos obligatorios y no se creó sesión, contar como fallo
                if (vehicle.successfulSessions === 0) {
                    vehicle.failedUploads = Math.max(vehicle.failedUploads, 1);
                }
            }
        }

        // Convertir a array y ordenar por última actividad
        const summary = Array.from(vehicleSummary.values())
            .sort((a, b) => new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime());

        // ✅ Estadísticas generales del día - solo contar sesiones que existen
        const totalVehicles = summary.length;
        const totalSuccessfulSessions = summary.reduce((sum, v) => sum + v.successfulSessions, 0);
        const totalFailedUploads = summary.reduce((sum, v) => sum + v.failedUploads, 0);
        const vehiclesWithIssues = summary.filter(v => v.failedUploads > 0 || v.missingFiles.length > 0).length;

        // Si no hay datos para la fecha específica, buscar información de fechas recientes
        let recentActivityMessage: string | null = null;
        if (totalVehicles === 0) {
            try {
                // Buscar la fecha más reciente con actividad
                let recentSession: { createdAt: Date } | null = null;
                try {
                    recentSession = await prisma.session.findFirst({
                        where: { organizationId: orgId },
                        orderBy: { createdAt: 'desc' },
                        select: { createdAt: true }
                    });
                } catch (sessionError) {
                    logger.warn('Error buscando sesión reciente (posible desincronización de schema)', {
                        error: sessionError.message
                    });
                    // Continuar sin sesión reciente
                }

                // ✅ Reutilizar vehicleIds obtenidos arriba (ya validado que no está vacío)
                const recentFile = await prisma.archivoSubido.findFirst({
                    where: {
                        vehiculoId: { in: vehicleIds }
                    },
                    orderBy: { fechaSubida: 'desc' },
                    select: { fechaSubida: true }
                });

                const mostRecentDate = recentSession && recentFile
                    ? (recentSession.createdAt > recentFile.fechaSubida ? recentSession.createdAt : recentFile.fechaSubida)
                    : (recentSession?.createdAt || recentFile?.fechaSubida);

                if (mostRecentDate) {
                    const recentDateStr = mostRecentDate.toISOString().split('T')[0];
                    recentActivityMessage = `No hay actividad registrada para ${dateStr}. La última actividad fue el ${new Date(recentDateStr).toLocaleDateString('es-ES', {
                        weekday: 'long',
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric'
                    })}.`;
                } else {
                    recentActivityMessage = `No hay actividad registrada para ${dateStr}. No se encontraron datos históricos en el sistema.`;
                }
            } catch (error) {
                logger.warn('Error buscando actividad reciente:', error);
                recentActivityMessage = `No hay actividad registrada para ${dateStr}.`;
            }
        }

        const response = {
            date: dateStr,
            summary: {
                totalVehicles,
                totalSuccessfulSessions,
                totalFailedUploads,
                vehiclesWithIssues
            },
            vehicles: summary,
            message: recentActivityMessage
        };

        logger.info('Resumen diario generado', {
            date: dateStr,
            totalVehicles,
            totalSuccessfulSessions,
            totalFailedUploads,
            vehiclesWithIssues
        });

        res.json({
            success: true,
            data: response
        });

    } catch (error) {
        logger.error('Error obteniendo resumen diario de ingesta', error);
        res.status(500).json({
            success: false,
            error: error.message,
            details: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
});

/**
 * POST /api/ingestion/purge-all-data
 * Borra TODAS las mediciones, sesiones, eventos, segmentos, violaciones, KPIs y jobs de ingesta.
 * Conserva: vehículos, usuarios, organizaciones, geofences, zonas, parques.
 * Body: { allOrgs?: boolean } — si true (solo ADMIN), purga TODAS las organizaciones.
 * Sin allOrgs, purga solo la org actual del usuario.
 */
router.post('/purge-all-data', validateBody(purgeDataSchema), async (req: Request, res: Response) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ success: false, error: 'Authentication required' });

        const isAdmin = user.role === 'ADMIN';
        const { allOrgs } = req.body;

        if (allOrgs && !isAdmin) {
            return res.status(403).json({ success: false, error: 'Solo ADMIN puede purgar todas las organizaciones' });
        }

        let orgIds: string[];
        if (allOrgs && isAdmin) {
            const orgs = await prisma.organization.findMany({ select: { id: true } });
            orgIds = orgs.map((o) => o.id);
        } else {
            const orgId = req.orgId;
            if (!orgId) return res.status(400).json({ success: false, error: 'Organization context required' });
            orgIds = [orgId];
        }

        logger.warn(`[PURGE] Iniciando purga de datos`, {
            userId: user.id,
            userEmail: user.email,
            allOrgs: !!allOrgs,
            orgCount: orgIds.length,
        });

        const { deleteSessionsByOrganizations } = await import('../services/SessionDeleteService');
        const { kpiCacheService } = await import('../services/KPICacheService');

        const deletedCounts = await deleteSessionsByOrganizations({
            organizationIds: orgIds,
            actorUserId: user.id,
            reason: allOrgs ? 'Purga total (todas las orgs) desde UI' : 'Purga de org actual desde UI',
            source: 'clean-all-sessions',
        });

        for (const oid of orgIds) {
            await kpiCacheService.invalidateAllByOrg(oid);
        }

        // Limpiar DailyProcessingReport y ProcessingEvent también
        try {
            await prisma.dailyProcessingReport.deleteMany({
                where: { organizationId: { in: orgIds } },
            });
        } catch { /* tabla puede no existir */ }

        try {
            // PipelineStep depende de ProcessingEvent — scope by org via FK
            const eventsToDelete = await prisma.processingEvent.findMany({
                where: { organizationId: { in: orgIds } },
                select: { id: true }
            });
            if (eventsToDelete.length > 0) {
                await prisma.pipelineStep.deleteMany({
                    where: { processingEventId: { in: eventsToDelete.map(e => e.id) } }
                });
            }
            await prisma.processingEvent.deleteMany({
                where: { organizationId: { in: orgIds } },
            });
        } catch { /* tabla puede no existir */ }

        res.json({
            success: true,
            message: allOrgs
                ? `Datos purgados de ${orgIds.length} organizaciones. Vehículos y usuarios conservados.`
                : 'Datos purgados de la organización. Vehículos y usuarios conservados.',
            deleted: deletedCounts,
        });
    } catch (error) {
        logger.error('[PURGE] Error en purga de datos', error);
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : 'Error desconocido',
        });
    }
});

/**
 * GET /api/ingestion/file-trail/:jobId
 * Reconstructs the complete audit trail for a single IngestionJob.
 * Returns: job → processingEvents → pipelineSteps → archivosSubidos → sessions → expectedVsActual
 */
router.get('/file-trail/:jobId', async (req: Request, res: Response) => {
    try {
        const { jobId } = req.params;
        const orgId = req.orgId;

        const job = await prisma.ingestionJob.findFirst({
            where: { id: jobId, organizationId: orgId },
            include: {
                Vehicle: { select: { id: true, name: true, identifier: true } },
                ProcessingEvents: {
                    include: {
                        PipelineStep: { orderBy: { startedAt: 'asc' } }
                    },
                    orderBy: { timestamp: 'asc' }
                }
            }
        });

        if (!job) {
            return res.status(404).json({ error: 'IngestionJob not found' });
        }

        // Parse date from fileName for ExpectedVsActual lookup
        const dateMatch = job.fileName.match(/(\d{8})/);
        let expectedVsActual: Awaited<ReturnType<typeof prisma.expectedVsActualComparison.findUnique>> = null;
        if (dateMatch && job.vehicleId) {
            const dateStr = dateMatch[1];
            const year = parseInt(dateStr.substring(0, 4));
            const month = parseInt(dateStr.substring(4, 6));
            const day = parseInt(dateStr.substring(6, 8));
            const compDate = new Date(year, month - 1, day);
            expectedVsActual = await prisma.expectedVsActualComparison.findUnique({
                where: { vehicleId_date: { vehicleId: job.vehicleId, date: compDate } }
            });
        }

        // Find ArchivoSubido records matching this file
        const archivosSubidos = await prisma.archivoSubido.findMany({
            where: {
                nombre: job.fileName,
                ...(job.vehicleId ? { vehiculoId: job.vehicleId } : {})
            },
            orderBy: { fechaSubida: 'desc' },
            take: 5
        });

        // Find FileState
        const fileState = await prisma.fileState.findFirst({
            where: {
                fileHash: job.fileHash,
                organizationId: orgId!
            }
        });

        // Fetch linked sessions
        const sessionSelect = {
            id: true, startTime: true, endTime: true, status: true,
            source: true, matcheddistance: true, matchedduration: true,
            _count: { select: { stability_events: true, speed_violations: true, GpsMeasurement: true } }
        } as const;
        const sessions = job.sessionIds.length > 0
            ? await prisma.session.findMany({
                where: { id: { in: job.sessionIds } },
                select: sessionSelect
            })
            : [];

        const trail = {
            job: {
                id: job.id,
                fileName: job.fileName,
                filePath: job.filePath,
                fileType: job.fileType,
                fileHash: job.fileHash,
                status: job.status,
                priority: job.priority,
                detectedAt: job.detectedAt,
                startedAt: job.startedAt,
                completedAt: job.completedAt,
                processedBy: job.processedBy,
                errorMessage: job.errorMessage,
                errorDetails: job.errorDetails,
                sessionIds: job.sessionIds,
                vehicle: job.Vehicle
            },
            fileState: fileState ? {
                id: fileState.id,
                processingStatus: fileState.processingStatus,
                dataPointsCount: fileState.dataPointsCount,
                lastProcessedAt: fileState.lastProcessedAt,
                processingErrors: fileState.processingErrors,
                decodedStatus: fileState.decodedStatus
            } : null,
            processingEvents: job.ProcessingEvents.map(event => ({
                id: event.id,
                fileType: event.fileType,
                status: event.status,
                dataPointsProcessed: event.dataPointsProcessed,
                processingTime: event.processingTime,
                errorMessage: event.errorMessage,
                errorCode: event.errorCode,
                timestamp: event.timestamp,
                pipelineSteps: event.PipelineStep.map(step => ({
                    id: step.id,
                    phase: step.phase,
                    status: step.status,
                    durationMs: step.durationMs,
                    dataPoints: step.dataPoints,
                    errorMessage: step.errorMessage,
                    startedAt: step.startedAt,
                    completedAt: step.completedAt
                }))
            })),
            archivosSubidos: archivosSubidos.map(a => ({
                id: a.id,
                nombre: a.nombre,
                tipo: a.tipo,
                sessionId: a.sessionId,
                lineasTotales: a.lineasTotales,
                lineasValidas: a.lineasValidas,
                lineasInvalidas: a.lineasInvalidas,
                porcentajeValido: a.porcentajeValido,
                errores: a.errores,
                fechaSubida: a.fechaSubida
            })),
            sessions: sessions.map(s => ({
                id: s.id,
                startTime: s.startTime,
                endTime: s.endTime,
                status: s.status,
                source: s.source,
                matchedDistance: s.matcheddistance,
                matchedDuration: s.matchedduration,
                counts: s._count
            })),
            expectedVsActual: expectedVsActual ? {
                matchStatus: expectedVsActual.matchStatus,
                expectedFiles: expectedVsActual.expectedFiles,
                actualFiles: expectedVsActual.actualFiles,
                missingTypes: expectedVsActual.missingTypes,
                extraTypes: expectedVsActual.extraTypes,
                date: expectedVsActual.date
            } : null,
            summary: {
                hasJob: true,
                hasFileState: !!fileState,
                hasProcessingEvents: job.ProcessingEvents.length > 0,
                hasPipelineSteps: job.ProcessingEvents.some(e => e.PipelineStep.length > 0),
                hasArchivosSubidos: archivosSubidos.length > 0,
                hasSessions: sessions.length > 0,
                hasExpectedVsActual: !!expectedVsActual,
                trailComplete: !!fileState &&
                    job.ProcessingEvents.length > 0 &&
                    job.ProcessingEvents.some(e => e.PipelineStep.length > 0) &&
                    sessions.length > 0
            }
        };

        res.json(trail);
    } catch (error) {
        logger.error('Error fetching file trail', error);
        res.status(500).json({ error: 'Error fetching file trail' });
    }
});

/**
 * GET /api/ingestion/pipeline-status
 * Audit dashboard: filterable view of pipeline state.
 * Query params: status, fileType, vehicleId, dateFrom, dateTo, page, limit, failedOnly, incomplete
 */
router.get('/pipeline-status', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const {
            status, fileType, vehicleId,
            dateFrom, dateTo,
            page: pageStr, limit: limitStr,
            failedOnly, incomplete
        } = req.query;

        const page = Math.max(1, parseInt(pageStr as string) || 1);
        const limit = Math.min(200, Math.max(1, parseInt(limitStr as string) || 50));
        const skip = (page - 1) * limit;

        const where: Record<string, unknown> = { organizationId: orgId };
        if (status) where.status = status;
        if (fileType) where.fileType = fileType;
        if (vehicleId) where.vehicleId = vehicleId;
        if (failedOnly === 'true') where.status = 'FAILED';
        if (incomplete === 'true') where.status = { in: ['PENDING', 'PROCESSING'] };
        if (dateFrom || dateTo) {
            where.detectedAt = {
                ...(dateFrom && { gte: new Date(dateFrom as string) }),
                ...(dateTo && { lte: new Date(dateTo as string) })
            };
        }

        const [total, jobs] = await Promise.all([
            prisma.ingestionJob.count({ where }),
            prisma.ingestionJob.findMany({
                where,
                include: {
                    Vehicle: { select: { id: true, name: true, identifier: true } },
                    ProcessingEvents: {
                        select: {
                            id: true, status: true, processingTime: true,
                            errorMessage: true, fileType: true,
                            PipelineStep: {
                                select: { phase: true, status: true, durationMs: true, errorMessage: true },
                                orderBy: { startedAt: 'asc' }
                            }
                        },
                        orderBy: { timestamp: 'asc' }
                    }
                },
                orderBy: { detectedAt: 'desc' },
                skip,
                take: limit
            })
        ]);

        // Aggregate stats
        const [totalCount, pendingCount, processingCount, completedCount, failedCount] = await Promise.all([
            prisma.ingestionJob.count({ where: { organizationId: orgId } }),
            prisma.ingestionJob.count({ where: { organizationId: orgId, status: 'PENDING' } }),
            prisma.ingestionJob.count({ where: { organizationId: orgId, status: 'PROCESSING' } }),
            prisma.ingestionJob.count({ where: { organizationId: orgId, status: 'COMPLETED' } }),
            prisma.ingestionJob.count({ where: { organizationId: orgId, status: 'FAILED' } })
        ]);

        const items = jobs.map(job => {
            const lastEvent = job.ProcessingEvents[job.ProcessingEvents.length - 1];
            const failedStep = lastEvent?.PipelineStep.find(s => s.status === 'FAILED');
            return {
                id: job.id,
                fileName: job.fileName,
                fileType: job.fileType,
                status: job.status,
                vehicle: job.Vehicle,
                detectedAt: job.detectedAt,
                startedAt: job.startedAt,
                completedAt: job.completedAt,
                errorMessage: job.errorMessage,
                sessionIds: job.sessionIds,
                processingTime: lastEvent?.processingTime ?? null,
                failedAtPhase: failedStep?.phase ?? null,
                failedPhaseError: failedStep?.errorMessage ?? null,
                pipelineStepCount: lastEvent?.PipelineStep.length ?? 0,
                hasProcessingEvent: job.ProcessingEvents.length > 0,
                trailComplete: job.status === 'COMPLETED' &&
                    job.ProcessingEvents.length > 0 &&
                    job.sessionIds.length > 0
            };
        });

        res.json({
            items,
            pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
            stats: {
                total: totalCount,
                pending: pendingCount,
                processing: processingCount,
                completed: completedCount,
                failed: failedCount,
                completionRate: totalCount > 0 ? ((completedCount / totalCount) * 100).toFixed(1) : '0'
            }
        });
    } catch (error) {
        logger.error('Error fetching pipeline status', error);
        res.status(500).json({ error: 'Error fetching pipeline status' });
    }
});

/**
 * GET /api/ingestion/expected-vs-actual
 * Exposes ExpectedVsActualComparison data for audit dashboard.
 * Query params: vehicleId, dateFrom, dateTo, matchStatus, page, limit
 */
router.get('/expected-vs-actual', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        const { vehicleId, dateFrom, dateTo, matchStatus, page: pageStr, limit: limitStr } = req.query;

        const page = Math.max(1, parseInt(pageStr as string) || 1);
        const limit = Math.min(200, Math.max(1, parseInt(limitStr as string) || 50));
        const skip = (page - 1) * limit;

        const where: Record<string, unknown> = { organizationId: orgId };
        if (vehicleId) where.vehicleId = vehicleId;
        if (matchStatus) where.matchStatus = matchStatus;
        if (dateFrom || dateTo) {
            where.date = {
                ...(dateFrom && { gte: new Date(dateFrom as string) }),
                ...(dateTo && { lte: new Date(dateTo as string) })
            };
        }

        const [total, comparisons] = await Promise.all([
            prisma.expectedVsActualComparison.count({ where }),
            prisma.expectedVsActualComparison.findMany({
                where,
                include: {
                    Vehicle: { select: { id: true, name: true, identifier: true } },
                    Session: { select: { id: true, startTime: true, endTime: true, status: true } }
                },
                orderBy: { date: 'desc' },
                skip,
                take: limit
            })
        ]);

        const items = comparisons.map(c => ({
            id: c.id,
            vehicle: c.Vehicle,
            date: c.date,
            matchStatus: c.matchStatus,
            expectedFiles: c.expectedFiles,
            actualFiles: c.actualFiles,
            missingTypes: c.missingTypes,
            extraTypes: c.extraTypes,
            session: c.Session,
            notes: c.notes
        }));

        // Aggregate match status counts
        const matchCounts = await prisma.expectedVsActualComparison.groupBy({
            by: ['matchStatus'],
            where: { organizationId: orgId },
            _count: { id: true }
        });

        res.json({
            items,
            pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
            matchStatusSummary: Object.fromEntries(
                matchCounts.map(m => [m.matchStatus, m._count.id])
            )
        });
    } catch (error) {
        logger.error('Error fetching expected vs actual', error);
        res.status(500).json({ error: 'Error fetching expected vs actual comparisons' });
    }
});

export default router;

