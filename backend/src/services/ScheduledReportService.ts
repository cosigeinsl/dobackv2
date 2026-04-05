/**
 * ScheduledReportService - Servicio de Reportes Programados
 * 
 * Gestiona reportes automáticos:
 * - CRUD de reportes programados
 * - Ejecución automática con cron jobs
 * - Generación y envío por email
 */

import { Prisma, ScheduledReport } from '@prisma/client';
import * as cron from 'node-cron';
import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';

export class ScheduledReportService {
    private static cronJobs: Map<string, cron.ScheduledTask> = new Map();

    /**
     * Inicializar todos los cron jobs de reportes programados
     * Con retry mechanism para manejar casos donde la BD aún no está disponible
     */
    static async initializeScheduledReports(retries: number = 3, delay: number = 2000): Promise<void> {
        for (let attempt = 0; attempt <= retries; attempt++) {
            try {
                // Verificar conexión antes de consultar
                await prisma.$connect();
                
                logger.info('🔄 Inicializando reportes programados', {
                    attempt: attempt + 1,
                    maxAttempts: retries + 1
                });

                const scheduledReports = await prisma.scheduledReport.findMany({
                    where: { isActive: true }
                });

                for (const report of scheduledReports) {
                    this.scheduleReport(report);
                }

                logger.info('✅ Reportes programados inicializados', {
                    total: scheduledReports.length
                });
                return; // Éxito, salir del loop
            } catch (error: unknown) {
                const errorMessage = error instanceof Error ? error.message : String(error);
                const isConnectionError = errorMessage && (
                    errorMessage.includes('Can\'t reach database server') ||
                    errorMessage.includes('not yet connected') ||
                    errorMessage.includes('Engine is not yet connected') ||
                    errorMessage.includes('P1001') // Prisma error code for connection issues
                );

                if (isConnectionError && attempt < retries) {
                    const waitTime = delay * Math.pow(2, attempt); // Backoff exponencial
                    logger.warn(`⚠️ Base de datos no disponible (intento ${attempt + 1}/${retries + 1}), reintentando en ${waitTime}ms...`);
                    await new Promise(resolve => setTimeout(resolve, waitTime));
                    continue;
                } else {
                    // No es un error de conexión o se agotaron los intentos
                    logger.error('❌ Error inicializando reportes programados', {
                        error: errorMessage,
                        attempt: attempt + 1,
                        maxAttempts: retries + 1
                    });
                    
                    // Si es el último intento, programar reintento diferido
                    if (attempt === retries && isConnectionError) {
                        logger.info('⏰ Programando reintento diferido de reportes programados en 30 segundos...');
                        setTimeout(() => {
                            this.initializeScheduledReports(2, 5000).catch(err => {
                                logger.error('❌ Error en reintento diferido de reportes programados', err);
                            });
                        }, 30000);
                    }
                    return; // Salir del loop aunque haya fallado
                }
            }
        }
    }

    /**
     * Programar un reporte
     */
    static scheduleReport(report: ScheduledReport): void {
        try {
            // Convertir configuración a expresión cron
            const cronExpression = this.buildCronExpression(
                report.frequency,
                report.dayOfWeek,
                report.dayOfMonth,
                report.timeOfDay
            );

            logger.info('📅 Programando reporte', {
                reportId: report.id,
                name: report.name,
                cronExpression
            });

            // Detener job anterior si existe
            const existingJob = this.cronJobs.get(report.id);
            if (existingJob) {
                existingJob.stop();
            }

            // Crear nuevo cron job
            const job = cron.schedule(
                cronExpression,
                async () => {
                    await this.executeReport(report.id);
                },
                {
                    timezone: report.timezone || 'Europe/Madrid'
                }
            );

            // Guardar referencia
            this.cronJobs.set(report.id, job);

            // Calcular y actualizar nextRunAt
            const nextRun = this.calculateNextRun(cronExpression, report.timezone);
            prisma.scheduledReport.update({
                where: { id: report.id },
                data: { nextRunAt: nextRun }
            }).catch(err => logger.error('Error actualizando nextRunAt', err));

        } catch (error) {
            logger.error('❌ Error programando reporte', { reportId: report.id, error });
        }
    }

    /**
     * Detener un reporte programado
     */
    static stopReport(reportId: string): void {
        const job = this.cronJobs.get(reportId);
        if (job) {
            job.stop();
            this.cronJobs.delete(reportId);
            logger.info('⏹️ Reporte detenido', { reportId });
        }
    }

    /**
     * Ejecutar un reporte programado
     */
    static async executeReport(reportId: string): Promise<void> {
        try {
            logger.info('🚀 Ejecutando reporte programado', { reportId });

            // Marcar como ejecutándose
            await prisma.scheduledReport.update({
                where: { id: reportId },
                data: {
                    lastStatus: 'RUNNING',
                    lastRunAt: new Date()
                }
            });

            const scheduledReport = await prisma.scheduledReport.findUnique({
                where: { id: reportId },
                include: {
                    User_ScheduledReport_userIdToUser: true,
                    User_ScheduledReport_createdByToUser: true,
                    Organization: true
                }
            });

            if (!scheduledReport) {
                throw new Error('Reporte programado no encontrado');
            }

            // TODO: Integrar con ReportService existente
            // const reportData = await ReportService.generateReport({
            //     userId: scheduledReport.userId,
            //     organizationId: scheduledReport.organizationId,
            //     type: scheduledReport.reportType,
            //     format: scheduledReport.format,
            //     filters: scheduledReport.filters
            // });

            // TODO: Enviar por email
            // for (const recipient of scheduledReport.recipients) {
            //     await EmailService.sendScheduledReport(recipient, scheduledReport.name, reportData);
            // }

            // Actualizar estado exitoso
            const nextRun = this.calculateNextRun(
                this.buildCronExpression(
                    scheduledReport.frequency,
                    scheduledReport.dayOfWeek,
                    scheduledReport.dayOfMonth,
                    scheduledReport.timeOfDay
                ),
                scheduledReport.timezone
            );

            await prisma.scheduledReport.update({
                where: { id: reportId },
                data: {
                    lastStatus: 'SUCCESS',
                    nextRunAt: nextRun,
                    lastError: null
                }
            });

            logger.info('✅ Reporte programado ejecutado con éxito', {
                reportId,
                recipients: scheduledReport.recipients.length
            });

        } catch (error) {
            logger.error('❌ Error ejecutando reporte programado', { reportId, error });

            // Actualizar estado de error
            await prisma.scheduledReport.update({
                where: { id: reportId },
                data: {
                    lastStatus: 'FAILED',
                    lastError: error instanceof Error ? error.message : 'Error desconocido'
                }
            });
        }
    }

    /**
     * Construir expresión cron desde configuración
     */
    private static buildCronExpression(
        frequency: string,
        dayOfWeek?: number | null,
        dayOfMonth?: number | null,
        timeOfDay?: string
    ): string {
        const [hour, minute] = (timeOfDay || '08:00').split(':');

        switch (frequency) {
            case 'DAILY':
                return `${minute} ${hour} * * *`;

            case 'WEEKLY':
                return `${minute} ${hour} * * ${dayOfWeek || 1}`;

            case 'MONTHLY':
                return `${minute} ${hour} ${dayOfMonth || 1} * *`;

            default:
                throw new Error(`Frecuencia no soportada: ${frequency}`);
        }
    }

    /**
     * Calcular próxima ejecución
     */
    private static calculateNextRun(cronExpression: string, timezone: string): Date {
        // Aproximación simple (mejorar con librería cron-parser)
        const now = new Date();
        const nextRun = new Date(now);
        nextRun.setDate(nextRun.getDate() + 1);
        return nextRun;
    }

    /**
     * Crear reporte programado
     */
    static async createScheduledReport(data: {
        userId: string;
        organizationId: string;
        name: string;
        description?: string;
        frequency: string;
        dayOfWeek?: number;
        dayOfMonth?: number;
        timeOfDay: string;
        filters: Record<string, unknown>;
        reportType: string;
        format: string;
        recipients: string[];
        createdBy: string;
    }): Promise<ScheduledReport> {
        try {
            const nextRun = this.calculateNextRun(
                this.buildCronExpression(
                    data.frequency,
                    data.dayOfWeek,
                    data.dayOfMonth,
                    data.timeOfDay
                ),
                'Europe/Madrid'
            );

            const report = await prisma.scheduledReport.create({
                data: {
                    name: data.name,
                    description: data.description,
                    frequency: data.frequency as import('@prisma/client').ReportFrequency,
                    dayOfWeek: data.dayOfWeek,
                    dayOfMonth: data.dayOfMonth,
                    timeOfDay: data.timeOfDay,
                    timezone: 'Europe/Madrid',
                    filters: data.filters as Prisma.InputJsonValue,
                    reportType: data.reportType as import('@prisma/client').ReportType,
                    format: data.format as import('@prisma/client').ReportFormat,
                    recipients: data.recipients,
                    nextRunAt: nextRun,
                    isActive: true,
                    updatedAt: new Date(),
                    Organization: { connect: { id: data.organizationId } },
                    User_ScheduledReport_userIdToUser: { connect: { id: data.userId } },
                    User_ScheduledReport_createdByToUser: { connect: { id: data.createdBy } }
                }
            });

            // Programar el cron job
            this.scheduleReport(report);

            logger.info('✅ Reporte programado creado', {
                reportId: report.id,
                name: report.name
            });

            return report;
        } catch (error) {
            logger.error('❌ Error creando reporte programado', error);
            throw error;
        }
    }

    /**
     * Actualizar reporte programado
     */
    static async updateScheduledReport(
        reportId: string,
        data: Partial<ScheduledReport>
    ): Promise<ScheduledReport> {
        try {
            const report = await prisma.scheduledReport.update({
                where: { id: reportId },
                data: data as unknown as Prisma.ScheduledReportUpdateInput
            });

            // Re-programar si está activo
            if (report.isActive) {
                this.stopReport(reportId);
                this.scheduleReport(report);
            } else {
                this.stopReport(reportId);
            }

            logger.info('✅ Reporte programado actualizado', { reportId });

            return report;
        } catch (error) {
            logger.error('❌ Error actualizando reporte programado', error);
            throw error;
        }
    }

    /**
     * Eliminar reporte programado
     */
    static async deleteScheduledReport(reportId: string): Promise<void> {
        try {
            this.stopReport(reportId);

            await prisma.scheduledReport.delete({
                where: { id: reportId }
            });

            logger.info('✅ Reporte programado eliminado', { reportId });
        } catch (error) {
            logger.error('❌ Error eliminando reporte programado', error);
            throw error;
        }
    }

    /**
     * Obtener reportes programados de una organización
     */
    static async getScheduledReports(organizationId: string): Promise<ScheduledReport[]> {
        try {
            const reports = await prisma.scheduledReport.findMany({
                where: { organizationId },
                include: {
                    User_ScheduledReport_userIdToUser: {
                        select: { name: true, email: true }
                    },
                    User_ScheduledReport_createdByToUser: {
                        select: { name: true }
                    }
                },
                orderBy: {
                    createdAt: 'desc'
                }
            });

            return reports;
        } catch (error) {
            logger.error('❌ Error obteniendo reportes programados', error);
            throw error;
        }
    }
}

