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

import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { ingestionService } from '../services/IngestionService';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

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
        const orgId = (req as any).orgId;
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        // Verificar si la tabla existe (si no, devolver datos vacíos)
        try {
            // Intentar una consulta simple para verificar si la tabla existe
            await prisma.ingestionJob.findFirst({ take: 1 });
        } catch (tableError: any) {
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
    } catch (error: any) {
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
        const orgId = (req as any).orgId;
        const {
            status,
            vehicleId,
            limit = '50',
            offset = '0'
        } = req.query;

        // Verificar si la tabla existe
        try {
            await prisma.ingestionJob.findFirst({ take: 1 });
        } catch (tableError: any) {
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

        const where: any = {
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
    } catch (error: any) {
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
        const user = (req as any).user;
        
        // Verificar que sea ADMIN o MANAGER con email permitido
        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = user.email === 'ahermoso@rugexport.de';
        
        if (!isAdmin && !(isManager && isAllowedEmail)) {
            return res.status(403).json({
                success: false,
                error: 'No tienes permisos para ejecutar escaneo manual'
            });
        }

        const orgId = (req as any).orgId;
        const { folderPath, startDate } = req.body;

        logger.info('Ejecutando escaneo manual', { userId: user.id, orgId, folderPath, startDate });

        const result = await ingestionService.scanAndEnqueue(folderPath, orgId, startDate);

        res.json({
            success: true,
            data: result
        });
    } catch (error: any) {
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
router.post('/process', async (req: Request, res: Response) => {
    try {
        const user = (req as any).user;
        
        // Verificar que sea ADMIN o MANAGER con email permitido
        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = user.email === 'ahermoso@rugexport.de';
        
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

        // ✅ CRÍTICO: No pasar límite por defecto - procesar TODOS los archivos disponibles
        // Si el usuario quiere un límite, puede especificarlo explícitamente en el body
        // Solo aceptar límite si es un número válido y mayor que 0
        let limit: number | undefined = undefined;
        
        // ✅ CRÍTICO: Verificar explícitamente si existe la propiedad limit
        if ('limit' in req.body && req.body.limit !== undefined && req.body.limit !== null) {
            const parsedLimit = parseInt(req.body.limit, 10);
            if (!isNaN(parsedLimit) && parsedLimit > 0) {
                limit = parsedLimit;
                logger.warn('⚠️⚠️⚠️ LÍMITE RECIBIDO EN REQUEST: Se aplicará límite', {
                    receivedLimit: req.body.limit,
                    parsedLimit,
                    limitFinal: limit
                });
            } else {
                logger.warn('⚠️ Límite inválido recibido, ignorando y procesando todos los archivos', {
                    receivedLimit: req.body.limit,
                    parsedLimit
                });
            }
        } else {
            logger.info('✅✅✅ NO HAY LÍMITE EN REQUEST: Procesando todos los archivos', {
                bodyHasLimit: 'limit' in req.body,
                limitValue: req.body?.limit
            });
        }

        logger.info('🔧 Ejecutando procesamiento manual', { 
            userId: user.id,
            bodyReceived: req.body,
            limitValue: limit,
            limitType: typeof limit,
            limitFinal: limit !== undefined ? `LÍMITE: ${limit} grupos` : 'SIN LÍMITE (procesar todos)' 
        });

        const result = await ingestionService.processPendingJobs(limit);

        res.json({
            success: true,
            data: result
        });
    } catch (error: any) {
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
        const user = (req as any).user;
        
        // Verificar que sea ADMIN o MANAGER con email permitido
        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = user.email === 'ahermoso@rugexport.de';
        
        if (!isAdmin && !(isManager && isAllowedEmail)) {
            return res.status(403).json({
                success: false,
                error: 'No tienes permisos para forzar reprocesamiento'
            });
        }

        const orgId = (req as any).orgId;
        const { folderPath, startDate } = req.body;

        logger.info('Ejecutando force rescan', { userId: user.id, orgId, folderPath, startDate });

        const result = await ingestionService.forceRescan(folderPath, orgId, startDate);

        res.json({
            success: true,
            data: result,
            message: `Force rescan completado: ${result.filesDetected} archivos detectados, ${result.jobsCreated} jobs creados`
        });
    } catch (error: any) {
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
        const orgId = (req as any).orgId;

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
    } catch (error: any) {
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
        const user = (req as any).user;
        
        // Verificar que sea ADMIN o MANAGER con email permitido
        const isAdmin = user.role === 'ADMIN';
        const isManager = user.role === 'MANAGER';
        const isAllowedEmail = user.email === 'ahermoso@rugexport.de';
        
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
    } catch (error: any) {
        logger.error('Error ejecutando corrección de archivos PENDING', error);
        return res.status(500).json({
            success: false,
            error: error.message,
            details: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
});

export default router;

