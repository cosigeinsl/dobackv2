/**
 * Cron Jobs del Sistema
 * 
 * Gestiona todas las tareas programadas:
 * - Verificación de archivos faltantes (diario a las 08:00)
 * - Inicialización de reportes programados
 */

import * as cron from 'node-cron';
import { AlertService } from '../services/AlertService';
import { runWithSystemContext } from '../harness/audit/AuditContext';
import { ingestionService } from '../services/IngestionService';
import { MetricAggregationService } from '../services/MetricAggregationService';
import { PerformanceAlertService } from '../services/PerformanceAlertService';
import { initializeReportScheduler } from '../services/ReportScheduler';
import { ScheduledReportService } from '../services/ScheduledReportService';
import { corroborateStabilityEvents } from '../services/StabilityEventCorroborationService';
import { isFleetMindEnabled } from '../config/env';
import { enqueueReindexOrg } from '../services/fleetmind/FleetMindQueueService';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { redisService } from '../services/redisService';

// Overlap protection: distributed Redis lock — survives process restarts and works across multiple instances.
// TTL of 10 minutes auto-releases the lock if the process crashes mid-job.
const LOCK_TTL_SECONDS = 600;

// Registry of all scheduled tasks — used by stopAllCronJobs() for graceful shutdown.
const scheduledTasks: cron.ScheduledTask[] = [];

async function withMutex(jobName: string, fn: () => Promise<void>): Promise<void> {
    const lockKey = `cron:lock:${jobName}`;

    if (!redisService.isConnected()) {
        logger.warn(`Skipping cron ${jobName}: Redis not available`);
        return;
    }

    const acquired = await redisService.acquireLock(lockKey, LOCK_TTL_SECONDS);
    if (!acquired) {
        logger.debug(`Cron ${jobName} already running (Redis lock held)`);
        return;
    }

    try {
        // Wrappear en AuditContext para que mutaciones Prisma se correlacionen con este cron job
        await runWithSystemContext({ type: 'cron', id: jobName }, fn);
    } finally {
        await redisService.releaseLock(lockKey);
    }
}

/**
 * Inicializar todos los cron jobs del sistema
 */
export function initializeCronJobs(): void {
    logger.info('🕐 Inicializando cron jobs del sistema');

    // ==================== VERIFICACIÓN FRECUENTE DE ARCHIVOS FALTANTES ====================
    // Ejecutar cada 2 horas durante horario laboral (07:00, 09:00, 11:00, 13:00, 15:00, 17:00)
    const alertHours = [7, 9, 11, 13, 15, 17];

    for (const hour of alertHours) {
        const alertTask = cron.schedule(
            `0 ${hour} * * *`,  // Minuto 0, Hora específica, Todos los días
            async () => {
                await withMutex(`alert-check-${hour}`, async () => {
                    logger.info(`⏰ Ejecutando verificación frecuente de archivos faltantes (${hour.toString().padStart(2, '0')}:00)`);
                    try {
                        // Verificar archivos faltantes del día actual y del día anterior
                        const [currentDayAlerts, previousDayAlerts] = await Promise.all([
                            AlertService.checkMissingFilesForDate(new Date()), // Día actual
                            AlertService.checkMissingFilesForDate(new Date(Date.now() - 24 * 60 * 60 * 1000)) // Día anterior
                        ]);

                        logger.info('✅ Verificación completada', {
                            currentDayAlerts: currentDayAlerts.length,
                            previousDayAlerts: previousDayAlerts.length,
                            totalAlerts: currentDayAlerts.length + previousDayAlerts.length
                        });
                    } catch (error) {
                        logger.error('❌ Error en verificación frecuente de archivos', error);
                    }
                });
            },
            {
                timezone: 'Europe/Madrid'
            }
        );
        scheduledTasks.push(alertTask);
    }

    logger.info('✅ Cron jobs de verificación de archivos configurados (cada 2 horas: 07:00, 09:00, 11:00, 13:00, 15:00, 17:00)');

    // ==================== INGESTA AUTOMÁTICA - ESCANEO Y PROCESAMIENTO PERIÓDICO ====================
    // Ejecutar escaneo cada 6 horas para detectar archivos nuevos
    // Después del escaneo, procesa automáticamente los grupos completos (con los 3 archivos obligatorios)
    scheduledTasks.push(cron.schedule(
        '0 */6 * * *',  // Cada 6 horas (00:00, 06:00, 12:00, 18:00)
        async () => {
            await withMutex('ingestion-scan', async () => {
            logger.info('⏰ Ejecutando escaneo periódico de ingesta automática');
            try {
                // 1. Escanear y crear jobs PENDING para archivos nuevos
                const scanResult = await ingestionService.scanAndEnqueue();
                logger.info('✅ Escaneo periódico completado', {
                    filesDetected: scanResult.filesDetected,
                    jobsCreated: scanResult.jobsCreated,
                    errors: scanResult.errors.length
                });

                // 2. Procesar automáticamente los grupos completos (con ROTATIVO, GPS y ESTABILIDAD)
                // Solo procesa si tiene los 3 archivos obligatorios, los demás quedan como PENDING
                if (scanResult.jobsCreated > 0 || scanResult.filesDetected > 0) {
                    logger.info('🔄 Procesando grupos completos de archivos...');
                    const processResult = await ingestionService.processPendingJobs(); // Sin límite = procesar todos los grupos completos
                    logger.info('✅ Procesamiento automático completado', {
                        jobsProcessed: processResult.jobsProcessed,
                        jobsCompleted: processResult.jobsCompleted,
                        jobsFailed: processResult.jobsFailed,
                        sessionsCreated: processResult.sessionIds.length,
                        gruposRechazados: processResult.errors.filter(e => e.includes('Sesión rechazada')).length
                    });
                }
            } catch (error) {
                logger.error('❌ Error en escaneo periódico de ingesta', error);
            }
            });
        },
        {
            timezone: 'Europe/Madrid'
        }
    ));

    logger.info('✅ Cron job de escaneo y procesamiento periódico de ingesta configurado (cada 6 horas)');

    // ==================== INICIALIZACIÓN DE REPORTES PROGRAMADOS ====================
    // Inicializar reportes programados al arrancar el servidor
    ScheduledReportService.initializeScheduledReports()
        .then(() => {
            logger.info('✅ Reportes programados antiguos inicializados');
        })
        .catch(error => {
            logger.error('❌ Error inicializando reportes programados antiguos', error);
        });

    // ==================== INICIALIZACIÓN DE REPORTES EJECUTIVOS AUTOMATIZADOS ====================
    // Inicializar sistema de reportes ejecutivos automatizados
    initializeReportScheduler()
        .then(() => {
            logger.info('✅ Sistema de reportes ejecutivos automatizados inicializado');
        })
        .catch(error => {
            logger.error('❌ Error inicializando reportes ejecutivos automatizados', error);
        });

    // ==================== LIMPIEZA DE DATOS ANTIGUOS ====================
    // Ejecutar cada domingo a las 03:00 AM
    scheduledTasks.push(cron.schedule(
        '0 3 * * 0',  // Minuto 0, Hora 3, Domingo
        async () => {
            logger.info('🧹 Ejecutando limpieza de datos antiguos');
            try {
                // Eliminar MissingFileAlert resueltas con más de 90 días de antigüedad
                const ninetyDaysAgo = new Date();
                ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

                const deleted = await prisma.missingFileAlert.deleteMany({
                    where: {
                        status: 'RESOLVED',
                        resolvedAt: {
                            lt: ninetyDaysAgo
                        }
                    }
                });

                logger.info(`✅ Limpieza completada: ${deleted.count} alertas antiguas eliminadas`);
            } catch (error) {
                logger.error('❌ Error en limpieza de datos', error);
            }
        },
        {
            timezone: 'Europe/Madrid'
        }
    ));

    logger.info('✅ Cron job de limpieza configurado (Domingos 03:00 AM)');

    // ==================== AGREGACIÓN DE MÉTRICAS ====================
    const metricAggregationService = new MetricAggregationService();
    const performanceAlertService = new PerformanceAlertService();

    // Agregar métricas por hora (cada hora en el minuto 0)
    scheduledTasks.push(cron.schedule(
        '0 * * * *',  // Minuto 0, cada hora
        async () => {
            await withMutex('metric-hourly', async () => {
                logger.info('📊 Ejecutando agregación horaria de métricas');
                try {
                    await metricAggregationService.aggregateHourly();
                    logger.info('✅ Agregación horaria completada');
                } catch (error) {
                    logger.error('❌ Error en agregación horaria', error);
                }
            });
        },
        { timezone: 'Europe/Madrid' }
    ));

    // Agregar métricas por día (cada día a las 01:00)
    scheduledTasks.push(cron.schedule(
        '0 1 * * *',  // Minuto 0, Hora 1, Todos los días
        async () => {
            await withMutex('metric-daily', async () => {
                logger.info('📊 Ejecutando agregación diaria de métricas');
                try {
                    await metricAggregationService.aggregateDaily();
                    logger.info('✅ Agregación diaria completada');
                } catch (error) {
                    logger.error('❌ Error en agregación diaria', error);
                }
            });
        },
        { timezone: 'Europe/Madrid' }
    ));

    // Limpiar métricas antiguas (cada domingo a las 02:00)
    scheduledTasks.push(cron.schedule(
        '0 2 * * 0',  // Minuto 0, Hora 2, Domingo
        async () => {
            await withMutex('metric-cleanup', async () => {
                logger.info('🧹 Ejecutando limpieza de métricas antiguas');
                try {
                    const deleted = await metricAggregationService.cleanupOldMetrics();
                    logger.info(`✅ Limpieza completada: ${deleted} métricas eliminadas`);
                } catch (error) {
                    logger.error('❌ Error en limpieza de métricas', error);
                }
            });
        },
        { timezone: 'Europe/Madrid' }
    ));

    logger.info('✅ Cron jobs de agregación de métricas configurados');

    // ==================== EVALUACIÓN DE ALERTAS DE PERFORMANCE ====================
    // Evaluar alertas cada 5 minutos
    scheduledTasks.push(cron.schedule(
        '*/5 * * * *',  // Cada 5 minutos
        async () => {
            await withMutex('performance-alerts', async () => {
                logger.debug('🔔 Evaluando reglas de alerta de performance');
                try {
                    await performanceAlertService.evaluateRules();
                } catch (error) {
                    logger.error('❌ Error evaluando alertas de performance', error);
                }
            });
        }
    ));

    logger.info('✅ Cron job de evaluación de alertas configurado (cada 5 minutos)');

    // ❌ DESACTIVADO: Sistema nuevo de ingesta automática (se usa el antiguo AutomaticDataUploadService)
    // // ==================== INGESTA AUTOMÁTICA - HORARIOS DIURNOS ====================
    // // Ventanas programadas para ingesta en jornada: 07:30, 10:30, 13:30 y 16:30
    // // Cada ejecución escanea y procesa todos los jobs pendientes en horario laboral
    // 
    // const ingestionHours = [7, 10, 13, 16]; // 07:30, 10:30, 13:30, 16:30
    //
    // for (const hour of ingestionHours) {
    //     cron.schedule(
    //         `30 ${hour} * * *`,  // Minuto 30, Hora específica, Todos los días
    //         async () => {
    //             logger.info(`⏰ Ejecutando ingesta automática (${hour.toString().padStart(2, '0')}:30)`);
    //             try {
    //                 // 1. Escanear y crear jobs
    //                 const scanResult = await ingestionService.scanAndEnqueue();
    //                 logger.info('✅ Escaneo completado', {
    //                     filesDetected: scanResult.filesDetected,
    //                     jobsCreated: scanResult.jobsCreated
    //                 });
    //
    //                 // 2. Procesar TODOS los jobs pendientes (sin límite para encontrar todos los grupos completos)
    //                 const processResult = await ingestionService.processPendingJobs(); // Sin límite = procesar todos
    //                 logger.info('✅ Procesamiento completado', {
    //                     jobsProcessed: processResult.jobsProcessed,
    //                     jobsCompleted: processResult.jobsCompleted,
    //                     jobsFailed: processResult.jobsFailed,
    //                     sessionsCreated: processResult.sessionIds.length
    //                 });
    //             } catch (error) {
    //                 logger.error('❌ Error en ingesta automática', error);
    //             }
    //         },
    //         {
    //             timezone: 'Europe/Madrid'
    //         }
    //     );
    // }
    //
    // logger.info('✅ Cron jobs de ingesta automática configurados (07:30, 10:30, 13:30, 16:30)');

    // ==================== CORROBORACIÓN GPS DE EVENTOS DE ESTABILIDAD ====================
    // Corrobora incrementalmente (sólo eventos sin fila en stability_event_corroboration).
    // Método y umbrales en ADR-0018. Ejecuta a las 03:30 para coincidir con ventana de baja carga.
    scheduledTasks.push(cron.schedule(
        '30 3 * * *',
        async () => {
            await withMutex('stability-corroboration-incremental', async () => {
                logger.info('🛰️ Ejecutando corroboración GPS incremental de eventos de estabilidad');
                try {
                    const result = await corroborateStabilityEvents({ incrementalOnly: true });
                    logger.info('✅ Corroboración GPS incremental completada', result);
                } catch (error) {
                    logger.error('❌ Error en corroboración GPS incremental', error);
                }
            });
        },
        { timezone: 'Europe/Madrid' }
    ));

    logger.info('✅ Cron de corroboración GPS configurado (incremental diario 03:30)');

    // ==================== FLEETMIND: RAG RE-INDEX DIARIO ====================
    scheduledTasks.push(cron.schedule(
        '0 4 * * *',
        async () => {
            if (!isFleetMindEnabled()) return;
            logger.info('[FleetMind] Starting daily re-index');
            try {
                const configs = await prisma.organizationConfig.findMany({
                    where: { fleetmindEnabled: true },
                    select: { organizationId: true }
                });
                for (const cfg of configs) {
                    try {
                        await enqueueReindexOrg(cfg.organizationId);
                    } catch (err) {
                        logger.error('[FleetMind] Failed to enqueue reindex', {
                            organizationId: cfg.organizationId,
                            error: err instanceof Error ? err.message : String(err)
                        });
                    }
                }
                logger.info('[FleetMind] Daily re-index enqueued', { orgs: configs.length });
            } catch (error) {
                logger.error('[FleetMind] Error in daily re-index cron', { error });
            }
        },
        { timezone: 'Europe/Madrid' }
    ));

    logger.info('✅ Todos los cron jobs inicializados correctamente');
}

/**
 * Detener todos los cron jobs
 */
export function stopAllCronJobs(): void {
    logger.info('⏹️ Deteniendo todos los cron jobs');

    scheduledTasks.forEach(task => task.stop());

    logger.info(`✅ ${scheduledTasks.length} cron jobs detenidos`);
}

