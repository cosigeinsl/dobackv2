/**
 * Report Worker - Worker de BullMQ para procesar reportes programados
 * 
 * Procesa trabajos de reportes en segundo plano usando BullMQ
 * 
 * @version 1.0.0
 * @date 2026-01-13
 */

import { Worker, Job } from 'bullmq';
import { Redis } from 'ioredis';
import { runWithSystemContext } from '../harness/audit/AuditContext';
import { logger } from '../utils/logger';
import { ReportsController } from '../controllers/ReportsController';
import { prisma } from '../lib/prisma';

// Crear conexión Redis para BullMQ con manejo de errores
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null, // ✅ CORRECCIÓN: Requerido por BullMQ
    retryStrategy: (times) => {
        // Después de 3 intentos, dejar de intentar
        if (times > 3) {
            logger.debug('[ReportWorker] Redis no disponible, deshabilitando reconexión automática');
            return null; // Detener reconexión
        }
        // Backoff exponencial
        return Math.min(times * 100, 1000);
    },
    connectTimeout: 2000, // Timeout de 2 segundos
    lazyConnect: true // No conectar automáticamente
});

// ✅ CRÍTICO: Manejar errores no capturados de ioredis
connection.on('error', (error) => {
    logger.debug('[ReportWorker] Redis error (sistema funcionando sin cola de reportes)', { 
        error: error.message || String(error) 
    });
});

connection.on('connect', () => {
    logger.debug('[ReportWorker] Conectando a Redis...');
});

connection.on('ready', () => {
    logger.info('[ReportWorker] ✅ Redis conectado y listo para procesar reportes');
});

connection.on('close', () => {
    logger.debug('[ReportWorker] Conexión Redis cerrada');
});

// Intentar conectar (pero no fallar si no está disponible)
connection.connect().catch((error) => {
    logger.debug('[ReportWorker] Redis no disponible para worker (sistema funcionando sin cola de reportes)', {
        error: error.message || String(error)
    });
});

// Crear worker para procesar trabajos de reportes
const worker = new Worker(
    'reports',
    async (job: Job) => {
        return runWithSystemContext({ type: 'worker', id: `report:${job.id}` }, async () => {
        const { jobId, schedule } = job.data;

        logger.info('🔄 Procesando reporte programado', {
            jobId,
            jobIdFromQueue: job.id,
            attempt: job.attemptsMade + 1,
            maxAttempts: job.opts.attempts
        });

        try {
            // ✅ CORRECCIÓN: Obtener reporte real de la base de datos
            const report = await prisma.report.findUnique({
                where: { id: jobId },
                include: {
                    User: {
                        select: {
                            id: true,
                            name: true,
                            email: true
                        }
                    },
                    Organization: {
                        select: {
                            id: true,
                            name: true
                        }
                    }
                }
            });

            if (!report) {
                throw new Error(`Reporte con ID ${jobId} no encontrado en la base de datos`);
            }

            // Atomic status claim: only proceed if we can transition PENDING → PROCESSING
            const claimed = await prisma.report.updateMany({
                where: { id: jobId, status: 'PENDING' },
                data: { status: 'PROCESSING' as 'PENDING', updatedAt: new Date() }
            });

            if (claimed.count === 0) {
                logger.warn('Reporte no está en estado PENDING o ya fue reclamado, omitiendo', {
                    jobId,
                    currentStatus: report.status
                });
                return {
                    success: false,
                    jobId,
                    reason: `Reporte en estado ${report.status}, no se puede procesar`
                };
            }

            // Parsear params del reporte
            let inputParams: Record<string, unknown> = {};
            try {
                if (typeof report.params === 'string') {
                    inputParams = JSON.parse(report.params);
                } else if (typeof report.params === 'object') {
                    inputParams = report.params as Record<string, unknown>;
                }
            } catch (parseError) {
                logger.warn('Error parseando params del reporte, usando valores por defecto', {
                    jobId,
                    error: parseError
                });
            }

            // Crear instancia del controlador
            const controller = new ReportsController();
            
            // ✅ CORRECCIÓN: Construir reportJob desde datos reales de BD
            const reportJob = {
                id: jobId,
                orgId: report.organizationId,
                createdBy: report.requestedById,
                createdAt: report.createdAt.toISOString(),
                scheduledAt: new Date().toISOString(),
                status: 'processing' as const,
                input: {
                    module: inputParams.module || schedule?.module || 'panel',
                    template: inputParams.template || schedule?.template || 'default',
                    params: inputParams.params || schedule?.params || {},
                    options: inputParams.options || schedule?.options || {}
                },
                meta: {
                    schedule: {
                        pattern: schedule?.pattern,
                        timezone: schedule?.timezone || 'Europe/Madrid',
                        recipients: schedule?.recipients || []
                    }
                }
            };

            // Procesar reporte de forma asíncrona
            interface IReportsController {
                processReportAsync(jobId: string, reportJob: unknown): Promise<void>;
            }
            await (controller as unknown as IReportsController).processReportAsync(jobId, reportJob);

            logger.info('✅ Reporte procesado exitosamente', {
                jobId,
                jobIdFromQueue: job.id
            });

            return {
                success: true,
                jobId,
                processedAt: new Date().toISOString()
            };
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            const stack = error instanceof Error ? error.stack : undefined;
            logger.error('❌ Error procesando reporte programado', {
                jobId,
                jobIdFromQueue: job.id,
                error: msg,
                stack
            });

            // Re-lanzar error para que BullMQ lo maneje (reintentos)
            throw error;
        }
        }); // runWithSystemContext
    },
    {
        connection: connection as unknown as import('bullmq').ConnectionOptions,
        concurrency: 3, // Procesar hasta 3 reportes simultáneamente
        limiter: {
            max: 10, // Máximo 10 trabajos
            duration: 60000 // Por minuto
        }
    }
);

// Eventos del worker
worker.on('completed', (job: Job) => {
    logger.info('✅ Trabajo de reporte completado', {
        jobId: job.id,
        data: job.data,
        duration: job.finishedOn && job.processedOn 
            ? job.finishedOn - job.processedOn 
            : undefined
    });
});

worker.on('failed', (job: Job | undefined, err: Error) => {
    logger.error('❌ Trabajo de reporte fallido', {
        jobId: job?.id,
        data: job?.data,
        error: err.message,
        stack: err.stack,
        attemptsMade: job?.attemptsMade,
        maxAttempts: job?.opts.attempts
    });
});

// Evitar spam cuando Redis no está disponible (solo primer error de conexión a nivel warn)
let reportWorkerConnectionErrorLogged = false;
function isConnectionError(err: Error | { error?: string }): boolean {
    const msg = (err && 'message' in err ? (err as Error).message : '').toLowerCase();
    const errStr = String(err).toLowerCase();
    const errProp = (err && typeof (err as { error?: unknown }).error === 'string' ? (err as { error: string }).error : '').toLowerCase();
    return (
        !msg ||
        msg === 'connection is closed.' ||
        msg.includes('econnrefused') ||
        msg.includes('max retries') ||
        msg.includes('connection closed') ||
        msg.includes('write epipe') ||
        errStr.includes('write epipe') ||
        errProp.includes('write epipe')
    );
}

worker.on('error', (err: Error) => {
    if (isConnectionError(err)) {
        if (!reportWorkerConnectionErrorLogged) {
            reportWorkerConnectionErrorLogged = true;
            logger.warn(
                '⚠️ Worker de reportes sin Redis - cola deshabilitada. Para habilitar: iniciar Redis en localhost:6379 (ej. docker-compose -f frontend/frontend/docker-compose.redis.yml up -d).'
            );
        }
        logger.debug('[ReportWorker] Error de conexión (Redis no disponible)', {
            error: err?.message || String(err)
        });
        return;
    }
    logger.error('❌ Error en worker de reportes', {
        error: err?.message ?? String(err),
        stack: err?.stack
    });
});

worker.on('stalled', (jobId: string) => {
    logger.warn('⚠️ Trabajo de reporte estancado', { jobId });
});

// Log de inicialización (no implica que Redis esté conectado)
logger.info('Report worker registrado (requiere Redis en localhost:6379 para cola de reportes)');

// Exportar worker para poder cerrarlo si es necesario
export { worker as reportWorker };
