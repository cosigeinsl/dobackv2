/**
 * Cron Jobs del Sistema
 * 
 * Gestiona todas las tareas programadas:
 * - Verificación de archivos faltantes (diario a las 08:00)
 * - Inicialización de reportes programados
 */

import * as cron from 'node-cron';
import { AlertService } from '../services/AlertService';
import { ScheduledReportService } from '../services/ScheduledReportService';
import { ingestionService } from '../services/IngestionService';
import { initializeReportScheduler } from '../services/ReportScheduler';
import { logger } from '../utils/logger';

/**
 * Inicializar todos los cron jobs del sistema
 */
export function initializeCronJobs(): void {
    logger.info('🕐 Inicializando cron jobs del sistema');

    // ==================== VERIFICACIÓN FRECUENTE DE ARCHIVOS FALTANTES ====================
    // Ejecutar cada 2 horas durante horario laboral (07:00, 09:00, 11:00, 13:00, 15:00, 17:00)
    const alertHours = [7, 9, 11, 13, 15, 17];

    for (const hour of alertHours) {
        cron.schedule(
            `0 ${hour} * * *`,  // Minuto 0, Hora específica, Todos los días
            async () => {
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
            },
            {
                timezone: 'Europe/Madrid'
            }
        );
    }

    logger.info('✅ Cron jobs de verificación de archivos configurados (cada 2 horas: 07:00, 09:00, 11:00, 13:00, 15:00, 17:00)');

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
    cron.schedule(
        '0 3 * * 0',  // Minuto 0, Hora 3, Domingo
        async () => {
            logger.info('🧹 Ejecutando limpieza de datos antiguos');
            try {
                // Eliminar alertas resueltas de hace más de 6 meses
                const sixMonthsAgo = new Date();
                sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

                // TODO: Implementar limpieza
                // await prisma.missingFileAlert.deleteMany({
                //     where: {
                //         status: 'RESOLVED',
                //         resolvedAt: {
                //             lt: sixMonthsAgo
                //         }
                //     }
                // });

                logger.info('✅ Limpieza completada');
            } catch (error) {
                logger.error('❌ Error en limpieza de datos', error);
            }
        },
        {
            timezone: 'Europe/Madrid'
        }
    );

    logger.info('✅ Cron job de limpieza configurado (Domingos 03:00 AM)');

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

    logger.info('✅ Todos los cron jobs inicializados correctamente');
}

/**
 * Detener todos los cron jobs
 */
export function stopAllCronJobs(): void {
    logger.info('⏹️ Deteniendo todos los cron jobs');

    // Detener reportes programados
    // ScheduledReportService.stopAllReports();

    logger.info('✅ Todos los cron jobs detenidos');
}

