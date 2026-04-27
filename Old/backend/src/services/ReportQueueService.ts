/**
 * ReportQueueService - Servicio de Cola de Reportes con BullMQ
 * 
 * Gestiona la programación y cancelación de reportes usando BullMQ y Redis
 * 
 * @version 1.0.0
 * @date 2026-01-13
 */

import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { logger } from '../utils/logger';

// Crear conexión Redis para BullMQ con manejo de errores
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null, // ✅ CORRECCIÓN: Requerido por BullMQ
    retryStrategy: (times) => {
        // Después de 3 intentos, dejar de intentar
        if (times > 3) {
            logger.debug('[RedisService] Redis no disponible, deshabilitando reconexión automática');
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
    // Solo loggear en debug para no llenar los logs
    logger.debug('[RedisService] Redis error (sistema funcionando sin caché)', { 
        error: error.message || String(error) 
    });
});

connection.on('connect', () => {
    logger.debug('[RedisService] Conectando a Redis...');
});

connection.on('ready', () => {
    logger.info('[RedisService] ✅ Redis conectado y listo para BullMQ');
});

connection.on('close', () => {
    logger.debug('[RedisService] Conexión Redis cerrada');
});

// Intentar conectar (pero no fallar si no está disponible)
connection.connect().catch((error) => {
    logger.debug('[RedisService] Redis no disponible para BullMQ (sistema funcionando sin cola de reportes)', {
        error: error.message || String(error)
    });
});

// Crear cola de reportes
export const reportQueue = new Queue('reports', {
    connection,
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 2000
        },
        removeOnComplete: {
            age: 24 * 3600, // Mantener trabajos completados por 24 horas
            count: 1000 // Mantener máximo 1000 trabajos completados
        },
        removeOnFail: {
            age: 7 * 24 * 3600 // Mantener trabajos fallidos por 7 días
        }
    }
});

/**
 * T5-02 — cierre coordinado de queue + connection para tests y shutdown.
 * La connection se crea aparte (no managed by BullMQ) → hay que cerrarla
 * explícitamente o queda colgada y Jest hace force-exit.
 */
export async function closeReportQueue(): Promise<void> {
    try { await reportQueue.close(); } catch { /* idempotent */ }
    try { await connection.quit(); } catch { /* idempotent */ }
}

/**
 * Convertir configuración de schedule a patrón cron
 */
function convertScheduleToCron(schedule: {
    frequency: 'daily' | 'weekly' | 'monthly' | string;
    time?: string;
    dayOfWeek?: number;
    dayOfMonth?: number;
    timezone?: string;
}): string {
    const [hour, minute] = (schedule.time || '08:00').split(':').map(Number);

    switch (schedule.frequency) {
        case 'daily':
            return `${minute} ${hour} * * *`; // Cada día a la hora especificada
        
        case 'weekly':
            const dayOfWeek = schedule.dayOfWeek !== undefined ? schedule.dayOfWeek : 1; // Lunes por defecto
            return `${minute} ${hour} * * ${dayOfWeek}`; // Día de la semana específico
        
        case 'monthly':
            const dayOfMonth = schedule.dayOfMonth !== undefined ? schedule.dayOfMonth : 1; // Día 1 por defecto
            return `${minute} ${hour} ${dayOfMonth} * *`; // Día del mes específico
        
        default:
            // Si viene un patrón cron directo, usarlo
            if (typeof schedule.frequency === 'string' && schedule.frequency.includes('*')) {
                return schedule.frequency;
            }
            // Por defecto, diario
            return `${minute} ${hour} * * *`;
    }
}

/**
 * Programar un trabajo de reporte
 */
export async function scheduleReportJob(jobId: string, schedule: {
    frequency: 'daily' | 'weekly' | 'monthly' | string;
    pattern?: string;
    time?: string;
    dayOfWeek?: number;
    dayOfMonth?: number;
    timezone?: string;
    recipients?: string[];
    // ✅ MEJORA: Datos adicionales para el worker
    organizationId?: string;
    userId?: string;
    input?: {
        module?: string;
        template?: string;
        params?: Record<string, any>;
        options?: Record<string, any>;
    };
}): Promise<void> {
    try {
        const cronPattern = schedule.pattern || convertScheduleToCron(schedule);
        const timezone = schedule.timezone || 'Europe/Madrid';

        logger.info('Programando reporte en BullMQ', {
            jobId,
            cronPattern,
            timezone,
            frequency: schedule.frequency
        });

        // ✅ MEJORA: Incluir todos los datos necesarios para el worker
        await reportQueue.add(
            'generate-report',
            {
                jobId,
                schedule: {
                    frequency: schedule.frequency,
                    recipients: schedule.recipients || [],
                    // ✅ Datos adicionales para el worker (fallback si no están en BD)
                    organizationId: schedule.organizationId,
                    userId: schedule.userId,
                    input: schedule.input,
                    module: schedule.input?.module,
                    template: schedule.input?.template,
                    params: schedule.input?.params,
                    options: schedule.input?.options
                }
            },
            {
                repeat: {
                    pattern: cronPattern,
                    tz: timezone
                },
                jobId: `report-${jobId}` // ID único para poder cancelarlo después
            }
        );

        logger.info('✅ Reporte programado exitosamente', { jobId, cronPattern });
    } catch (error: unknown) {
        logger.error('❌ Error programando reporte en BullMQ', {
            jobId,
            error: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : undefined
        });
        throw error;
    }
}

/**
 * Cancelar un trabajo de reporte programado
 */
export async function cancelReportJob(jobId: string): Promise<boolean> {
    try {
        const fullJobId = `report-${jobId}`;
        
        // Obtener el trabajo
        const job = await reportQueue.getJob(fullJobId);
        
        if (!job) {
            logger.warn('Trabajo no encontrado en cola', { jobId: fullJobId });
            return false;
        }

        // Eliminar trabajo repetitivo
        const repeatableJobs = await reportQueue.getRepeatableJobs();
        const repeatableJob = repeatableJobs.find(j => j.id === fullJobId);
        
        if (repeatableJob) {
            await reportQueue.removeRepeatableByKey(repeatableJob.key);
            logger.info('✅ Trabajo repetitivo eliminado', { jobId: fullJobId });
        }

        // Eliminar trabajo individual si existe
        await job.remove();
        
        logger.info('✅ Reporte cancelado exitosamente', { jobId: fullJobId });
        return true;
    } catch (error: unknown) {
        logger.error('❌ Error cancelando reporte en BullMQ', {
            jobId,
            error: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : undefined
        });
        return false;
    }
}

/**
 * Obtener estado de un trabajo de reporte
 */
export async function getReportJobStatus(jobId: string): Promise<{
    exists: boolean;
    state?: string;
    nextRun?: Date;
} | null> {
    try {
        const fullJobId = `report-${jobId}`;
        const job = await reportQueue.getJob(fullJobId);
        
        if (!job) {
            // Verificar si es un trabajo repetitivo
            const repeatableJobs = await reportQueue.getRepeatableJobs();
            const repeatableJob = repeatableJobs.find(j => j.id === fullJobId);
            
            if (repeatableJob) {
                return {
                    exists: true,
                    state: 'scheduled',
                    nextRun: repeatableJob.next != null ? new Date(repeatableJob.next) : undefined
                };
            }
            
            return { exists: false };
        }

        const state = await job.getState();
        return {
            exists: true,
            state,
            nextRun: (job as unknown as { nextRepeat?: number }).nextRepeat != null ? new Date((job as unknown as { nextRepeat: number }).nextRepeat) : undefined
        };
    } catch (error: unknown) {
        logger.error('Error obteniendo estado de trabajo', { jobId, error: error instanceof Error ? error.message : String(error) });
        return null;
    }
}

/**
 * Obtener estadísticas de la cola
 */
export async function getQueueStats(): Promise<{
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
}> {
    try {
        const [waiting, active, completed, failed, delayed] = await Promise.all([
            reportQueue.getWaitingCount(),
            reportQueue.getActiveCount(),
            reportQueue.getCompletedCount(),
            reportQueue.getFailedCount(),
            reportQueue.getDelayedCount()
        ]);

        return {
            waiting,
            active,
            completed,
            failed,
            delayed
        };
    } catch (error: unknown) {
        logger.error('Error obteniendo estadísticas de cola', { error: error instanceof Error ? error.message : String(error) });
        return {
            waiting: 0,
            active: 0,
            completed: 0,
            failed: 0,
            delayed: 0
        };
    }
}
