/**
 * Servicio de alertas
 * 
 * Gestiona alertas de:
 * - Archivos faltantes (verificación diaria automática)
 * - Calidad GPS baja (< 30% CRITICAL, < 50% WARNING)
 * - Notificaciones a usuarios MANAGER
 * 
 * Características:
 * - Severidad calculada automáticamente
 * - Notificaciones In-App + Email (según preferencias usuario)
 * - Resolución manual con notas
 * - Estadísticas agregadas por organización
 * 
 * Nuevas funcionalidades:
 * - createGPSQualityAlert(): Alertas automáticas desde kpiCalculator
 * - Notificaciones contextualizadas con recomendaciones accionables
 */

import { AlertSeverity, AlertStatus, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { redisPubSub } from './RedisPubSubService';
import { CC_REDIS_CHANNELS } from '../types/commandCenter';
import { score as fleetmindScore } from './fleetmind/AlertScoringService';

type IngestionState = 'OK' | 'MISSING' | 'PROCESSING';

const isAlertStatus = (value?: string): value is AlertStatus =>
    !!value && Object.values(AlertStatus).includes(value as AlertStatus);

const isAlertSeverity = (value?: string): value is AlertSeverity =>
    !!value && Object.values(AlertSeverity).includes(value as AlertSeverity);

export class AlertService {
    private static readonly EXPECTED_FILE_TYPES = ['ROTATIVO', 'ESTABILIDAD', 'GPS'];

    private static formatDayKeyMadrid(date: Date): string {
        const formatter = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Europe/Madrid',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });

        return formatter.format(date); // YYYY-MM-DD
    }

    private static formatDateSpanish(date: Date): string {
        return new Intl.DateTimeFormat('es-ES', {
            timeZone: 'Europe/Madrid',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).format(date);
    }

    private static buildIngestionNotificationMessage(
        vehicleName: string,
        date: Date,
        ingestionState: IngestionState,
        missingFiles: string[] = []
    ): string {
        const formattedDate = this.formatDateSpanish(date);
        const base = `${vehicleName} – ${formattedDate}:`;

        if (ingestionState === 'OK') {
            return `${base} ✅ Subida correcta`;
        }

        if (ingestionState === 'PROCESSING') {
            return `${base} ⏳ Procesando…`;
        }

        return `${base} ⚠️ Falta: ${missingFiles.join(', ')}`;
    }
    /**
     * Verificar archivos faltantes del día anterior (método legacy)
     * Ejecutar diariamente a las 08:00 AM
     * @deprecated Usar checkMissingFilesForDate con fecha específica
     */
    static async checkMissingFiles(): Promise<unknown[]> {
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        return this.checkMissingFilesForDate(yesterday);
    }

    /**
     * Verificar archivos faltantes para una fecha específica
     * Ejecutar frecuentemente durante el día para alertas en tiempo real.
     * Considera tanto ArchivoSubido (upload manual/API) como IngestionJob (ingesta automática),
     * para no marcar como faltantes archivos que ya están detectados o en cola.
     */
    static async checkMissingFilesForDate(targetDate: Date): Promise<unknown[]> {
        try {
            const checkDate = new Date(targetDate);
            checkDate.setHours(0, 0, 0, 0);
            const dayKey = this.formatDayKeyMadrid(checkDate);
            const dayToken = dayKey.replace(/-/g, '');

            logger.info('🔍 Verificando archivos faltantes', {
                date: checkDate.toISOString(),
                isToday: checkDate.toDateString() === new Date().toDateString()
            });

            const alerts: unknown[] = [];
            const expectedFileTypes = this.EXPECTED_FILE_TYPES;

            // Obtener todos los vehículos activos en una sola query (evita N+1 por org)
            const allActiveVehicles = await prisma.vehicle.findMany({
                where: {
                    active: true,
                    status: 'ACTIVE'
                },
                include: {
                    Organization: true
                }
            });

            // Agrupar por organización para aislamiento multi-tenant
            const vehiclesByOrg = new Map<string, typeof allActiveVehicles>();
            for (const v of allActiveVehicles) {
                const orgVehicles = vehiclesByOrg.get(v.organizationId) || [];
                orgVehicles.push(v);
                vehiclesByOrg.set(v.organizationId, orgVehicles);
            }

            for (const [orgId, vehicles] of vehiclesByOrg) {
                if (vehicles.length === 0) continue;
                const vehicleIds = vehicles.map(v => v.id);

                // Batch: all archivoSubido for this org's vehicles in one query
                const allUploadedFiles = await prisma.archivoSubido.findMany({
                    where: {
                        vehiculoId: { in: vehicleIds },
                        nombre: { contains: dayToken },
                        tipo: { in: expectedFileTypes }
                    },
                    select: {
                        vehiculoId: true,
                        tipo: true
                    }
                });

                // Batch: all ingestionJobs for this org's vehicles in one query
                let allIngestionJobs: Array<{ vehicleId: string | null; fileType: string; status: string }> = [];
                try {
                    allIngestionJobs = await prisma.ingestionJob.findMany({
                        where: {
                            organizationId: orgId,
                            vehicleId: { in: vehicleIds },
                            fileName: { contains: dayToken },
                            status: { in: ['PENDING', 'PROCESSING', 'COMPLETED'] }
                        },
                        select: {
                            vehicleId: true,
                            fileType: true,
                            status: true
                        }
                    });
                } catch (err: unknown) {
                    logger.warn('No se pudo consultar IngestionJob para archivos faltantes (batch org)', { orgId, error: err instanceof Error ? err.message : String(err) });
                }

                // Batch: all existing missingFileAlerts for this org's vehicles in one query
                const allExistingAlerts = await prisma.missingFileAlert.findMany({
                    where: {
                        organizationId: orgId,
                        vehicleId: { in: vehicleIds },
                        date: checkDate
                    }
                });
                const existingAlertByVehicle = new Map(allExistingAlerts.map(a => [a.vehicleId, a]));

            for (const vehicle of vehicles) {
                const uploadedFiles = allUploadedFiles.filter(f => f.vehiculoId === vehicle.id);
                const ingestionJobs = allIngestionJobs.filter(j => j.vehicleId === vehicle.id);

                const uploadedTypes = [...new Set([
                    ...uploadedFiles.map(f => f.tipo),
                    ...ingestionJobs.map(j => j.fileType)
                ])];
                const missingTypes = expectedFileTypes.filter(type => !uploadedTypes.includes(type));
                const hasAnyRequiredFile = uploadedTypes.some(type => expectedFileTypes.includes(type));
                const hasAllRequiredFiles = expectedFileTypes.every(type => uploadedTypes.includes(type));
                const hasProcessingJobs = ingestionJobs.some(
                    job => expectedFileTypes.includes(job.fileType) && (job.status === 'PENDING' || job.status === 'PROCESSING')
                );

                const existingAlert = existingAlertByVehicle.get(vehicle.id) ?? null;

                // Solo crear alerta si faltan archivos Y es un día laboral (no crear alertas para días futuros)
                const today = new Date();
                today.setHours(0, 0, 0, 0);

                if (missingTypes.length > 0 && checkDate <= today) {
                    // Calcular severidad
                    const severity = this.calculateSeverity(missingTypes.length, expectedFileTypes.length);

                    // Para el día actual, usar severidad más alta si es después de las 12:00
                    let adjustedSeverity = severity;
                    if (checkDate.toDateString() === today.toDateString() && new Date().getHours() >= 12) {
                        if (severity === AlertSeverity.INFO) adjustedSeverity = AlertSeverity.WARNING;
                        else if (severity === AlertSeverity.WARNING) adjustedSeverity = AlertSeverity.ERROR;
                    }

                    // Crear o actualizar alerta
                    const alert = await prisma.missingFileAlert.upsert({
                        where: {
                            organizationId_vehicleId_date: {
                                organizationId: vehicle.organizationId,
                                vehicleId: vehicle.id,
                                date: checkDate
                            }
                        },
                        update: {
                            missingFiles: missingTypes,
                            uploadedFiles: uploadedTypes,
                            status: AlertStatus.PENDING,
                            severity: adjustedSeverity,
                            updatedAt: new Date()
                        },
                        create: {
                            organizationId: vehicle.organizationId,
                            vehicleId: vehicle.id,
                            date: checkDate,
                            expectedFiles: expectedFileTypes,
                            missingFiles: missingTypes,
                            uploadedFiles: uploadedTypes,
                            status: AlertStatus.PENDING,
                            severity: adjustedSeverity,
                            updatedAt: new Date()
                        },
                        include: {
                            Vehicle: true,
                            Organization: true
                        }
                    });

                    alerts.push(alert);

                    // Notificar usuarios MANAGER (solo si es la primera vez o cambió significativamente)
                    const shouldNotify = await this.shouldNotifyManagers(alert, vehicle);
                    if (shouldNotify) {
                        await this.notifyManagersWithIngestionState(
                            vehicle.organizationId,
                            vehicle,
                            checkDate,
                            'MISSING',
                            missingTypes
                        );
                        // Marcar como notificado
                        await prisma.missingFileAlert.update({
                            where: { id: alert.id },
                            data: {
                                notifiedAt: new Date(),
                                notifiedUsers: await this.getManagerEmails(vehicle.organizationId)
                            }
                        });
                    }
                } else if (existingAlert && existingAlert.status !== AlertStatus.RESOLVED && hasAnyRequiredFile) {
                    const ingestionState: IngestionState = hasAllRequiredFiles
                        ? (hasProcessingJobs ? 'PROCESSING' : 'OK')
                        : 'PROCESSING';

                    await prisma.missingFileAlert.update({
                        where: { id: existingAlert.id },
                        data: {
                            missingFiles: [],
                            uploadedFiles: uploadedTypes,
                            status: AlertStatus.RESOLVED,
                            resolvedAt: new Date(),
                            updatedAt: new Date()
                        }
                    });

                    await this.notifyManagersWithIngestionState(
                        vehicle.organizationId,
                        vehicle,
                        checkDate,
                        ingestionState,
                        []
                    );
                }
            }
            }

            logger.info('✅ Verificación de archivos completada', {
                organizationsChecked: vehiclesByOrg.size,
                alertsCreated: alerts.length,
                date: checkDate.toISOString()
            });

            return alerts;
        } catch (error) {
            logger.error('❌ Error verificando archivos faltantes', error);
            throw error;
        }
    }

    /**
     * Calcular severidad según cantidad de archivos faltantes
     */
    private static calculateSeverity(missing: number, total: number): AlertSeverity {
        const percentage = (missing / total) * 100;
        if (percentage >= 75) return AlertSeverity.CRITICAL;  // 3-4 archivos faltantes
        if (percentage >= 50) return AlertSeverity.ERROR;     // 2 archivos faltantes
        if (percentage >= 25) return AlertSeverity.WARNING;   // 1 archivo faltante
        return AlertSeverity.INFO;
    }

    /**
     * Determinar si se deben notificar managers (evitar spam)
     */
    private static async shouldNotifyManagers(alert: { id: string; notifiedAt?: Date | null; severity: string; missingFiles: string[] }, vehicle: { id: string; organizationId: string }): Promise<boolean> {
        try {
            // Notificar si:
            // 1. Es la primera vez que se crea la alerta
            if (!alert.notifiedAt) return true;

            // 2. Cambió la severidad
            const existingAlert = await prisma.missingFileAlert.findUnique({
                where: { id: alert.id },
                select: { severity: true, missingFiles: true }
            });

            if (!existingAlert) return true;

            if (existingAlert.severity !== alert.severity) return true;

            // 3. Cambiaron los archivos faltantes
            const existingMissing = existingAlert.missingFiles.sort().join(',');
            const newMissing = alert.missingFiles.sort().join(',');

            if (existingMissing !== newMissing) return true;

            // 4. No se ha notificado en las últimas 4 horas
            const hoursSinceLastNotification = (Date.now() - alert.notifiedAt.getTime()) / (1000 * 60 * 60);
            if (hoursSinceLastNotification >= 4) return true;

            return false;
        } catch (error) {
            logger.error('Error determinando si notificar managers', error);
            return true; // En caso de error, notificar para estar seguro
        }
    }

    /**
     * Obtener emails de managers para marcar como notificados
     */
    private static async getManagerEmails(organizationId: string): Promise<string[]> {
        try {
            const managers = await prisma.user.findMany({
                where: {
                    organizationId,
                    role: 'MANAGER',
                    status: 'ACTIVE'
                },
                select: { email: true }
            });

            return managers.map(m => m.email).filter(Boolean);
        } catch (error) {
            logger.error('Error obteniendo emails de managers', error);
            return [];
        }
    }

    /**
     * Notificar a usuarios MANAGER de la organización
     */
    private static async notifyManagersWithIngestionState(
        organizationId: string,
        vehicle: { id: string; name: string; organizationId?: string },
        date: Date,
        ingestionState: IngestionState,
        missingFiles: string[] = []
    ): Promise<void> {
        try {
            // Buscar MANAGERS de la organización
            const managers = await prisma.user.findMany({
                where: {
                    organizationId,
                    role: 'MANAGER',
                    status: 'ACTIVE'
                },
                include: {
                    UserConfig: true
                }
            });

            const dayPrefix = `${vehicle.name} – ${this.formatDateSpanish(date)}:`;
            const message = this.buildIngestionNotificationMessage(vehicle.name, date, ingestionState, missingFiles);

            for (const manager of managers) {
                // Crear notificación in-app
                const existingNotification = await prisma.notification.findFirst({
                    where: {
                        userId: manager.id,
                        type: 'ALERT',
                        channel: 'IN_APP',
                        message: { startsWith: dayPrefix }
                    },
                    orderBy: {
                        createdAt: 'desc'
                    },
                    select: { id: true }
                });

                if (existingNotification) {
                    await prisma.notification.update({
                        where: { id: existingNotification.id },
                        data: {
                            message,
                            status: 'PENDING',
                            updatedAt: new Date()
                        }
                    });
                } else {
                    await prisma.notification.create({
                        data: {
                            userId: manager.id,
                            type: 'ALERT',
                            channel: 'IN_APP',
                            message,
                            status: 'PENDING',
                            updatedAt: new Date()
                        }
                    });
                }

                // TODO: Enviar email si está habilitado
                // const preferences = manager.UserConfig?.notificationPreferences as any;
                // const emailEnabled = preferences?.emailAlerts !== false;
                // if (emailEnabled) {
                //     await EmailService.sendMissingFilesAlert(manager.email, manager.name, vehicle, alert);
                // }
            }

            logger.info('📧 Managers notificados', {
                vehicleId: vehicle.id,
                ingestionState,
                managersNotified: managers.length
            });
        } catch (error) {
            logger.error('❌ Error notificando managers', error);
        }
    }

    /**
     * Obtener alertas de una organización
     */
    static async getAlerts(organizationId: string, filters?: {
        status?: string;
        severity?: string;
        vehicleId?: string;
        startDate?: Date;
        endDate?: Date;
    }): Promise<unknown[]> {
        try {
            const where: Record<string, unknown> = {
                organizationId
            };

            if (isAlertStatus(filters?.status)) {
                where.status = filters.status;
            }

            if (isAlertSeverity(filters?.severity)) {
                where.severity = filters.severity;
            }

            if (filters?.vehicleId) {
                where.vehicleId = filters.vehicleId;
            }

            if (filters?.startDate || filters?.endDate) {
                const dateFilter: { gte?: Date; lte?: Date } = {};
                if (filters.startDate) {
                    dateFilter.gte = filters.startDate;
                }
                if (filters.endDate) {
                    dateFilter.lte = filters.endDate;
                }
                where.date = dateFilter;
            }

            const alerts = await prisma.missingFileAlert.findMany({
                where,
                include: {
                    Vehicle: {
                        select: {
                            id: true,
                            name: true,
                            identifier: true,
                            licensePlate: true
                        }
                    },
                    Organization: {
                        select: {
                            id: true,
                            name: true
                        }
                    },
                    User: {
                        select: {
                            id: true,
                            name: true,
                            email: true
                        }
                    }
                },
                orderBy: {
                    date: 'desc'
                }
            });

            return alerts.map(alert => {
                const { User, ...rest } = alert as typeof alert & { User?: unknown };
                return {
                    ...rest,
                    resolvedByUser: User
                };
            });
        } catch (error) {
            logger.error('❌ Error obteniendo alertas', error);
            throw error;
        }
    }

    /**
     * Resolver una alerta
     */
    static async resolveAlert(
        alertId: string,
        userId: string,
        organizationId: string,
        notes?: string
    ): Promise<unknown> {
        try {
            const alert = await prisma.missingFileAlert.update({
                where: { id: alertId, organizationId },
                data: {
                    status: AlertStatus.RESOLVED,
                    resolvedAt: new Date(),
                    resolvedBy: userId,
                    resolutionNotes: notes
                },
                include: {
                    Vehicle: true,
                    Organization: true,
                    User: {
                        select: {
                            id: true,
                            name: true,
                            email: true
                        }
                    }
                }
            });

            logger.info('✅ Alerta resuelta', {
                alertId,
                userId,
                vehicleId: alert.vehicleId
            });

            const { User, ...rest } = alert as typeof alert & { User?: unknown };
            return {
                ...rest,
                resolvedByUser: User
            };
        } catch (error) {
            logger.error('❌ Error resolviendo alerta', error);
            throw error;
        }
    }

    /**
     * Ignorar una alerta
     */
    static async ignoreAlert(alertId: string, userId: string, organizationId: string): Promise<unknown> {
        try {
            const alert = await prisma.missingFileAlert.update({
                where: { id: alertId, organizationId },
                data: {
                    status: AlertStatus.IGNORED,
                    resolvedBy: userId,
                    resolvedAt: new Date()
                }
            });

            logger.info('ℹ️ Alerta ignorada', { alertId, userId });

            return alert;
        } catch (error) {
            logger.error('❌ Error ignorando alerta', error);
            throw error;
        }
    }

    /**
     * Obtener estadísticas de alertas
     */
    static async getAlertStats(organizationId: string): Promise<unknown> {
        try {
            const [
                totalAlerts,
                pendingAlerts,
                criticalAlerts,
                resolvedLast7Days
            ] = await Promise.all([
                prisma.missingFileAlert.count({
                    where: { organizationId }
                }),
                prisma.missingFileAlert.count({
                    where: {
                        organizationId,
                        status: { in: [AlertStatus.PENDING, AlertStatus.NOTIFIED] }
                    }
                }),
                prisma.missingFileAlert.count({
                    where: {
                        organizationId,
                        severity: AlertSeverity.CRITICAL,
                        status: { in: [AlertStatus.PENDING, AlertStatus.NOTIFIED] }
                    }
                }),
                prisma.missingFileAlert.count({
                    where: {
                        organizationId,
                        status: AlertStatus.RESOLVED,
                        resolvedAt: {
                            gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
                        }
                    }
                })
            ]);

            // Alertas por vehículo
            const alertsByVehicle = await prisma.missingFileAlert.groupBy({
                by: ['vehicleId'],
                where: {
                    organizationId,
                    status: { in: [AlertStatus.PENDING, AlertStatus.NOTIFIED] }
                },
                _count: {
                    _all: true
                }
            });

            return {
                totalAlerts,
                pendingAlerts,
                criticalAlerts,
                resolvedLast7Days,
                alertsByVehicle: alertsByVehicle.map(item => ({
                    vehicleId: item.vehicleId,
                    count: item._count._all
                }))
            };
        } catch (error) {
            logger.error('❌ Error obteniendo estadísticas de alertas', error);
            throw error;
        }
    }

    /**
     * Crear alerta de calidad GPS baja
     * Llamado automáticamente desde kpiCalculator cuando GPS < 50%
     */
    static async createGPSQualityAlert(
        organizationId: string,
        vehicleId: string,
        sessionIds: string[],
        gpsQuality: number
    ): Promise<void> {
        try {
            const severity = gpsQuality < 30 ? 'CRITICAL' : 'WARNING';
            const vehicle = await prisma.vehicle.findUnique({
                where: { id: vehicleId },
                select: { name: true, identifier: true }
            });

            // FleetMind: score alert before persisting
            const scoreResult = await fleetmindScore(
                { type: 'GPS_QUALITY', severity, vehicleId, organizationId },
                organizationId
            );

            const alert = await prisma.alert.create({
                data: {
                    type: 'GPS_QUALITY',
                    severity,
                    title: `Calidad GPS ${severity === 'CRITICAL' ? 'CRÍTICA' : 'BAJA'} - ${vehicle?.name || vehicleId}`,
                    description: `Calidad GPS: ${gpsQuality.toFixed(1)}% válido. ${severity === 'CRITICAL' ? 'Verificar hardware urgentemente.' : 'Revisar antena GPS.'}`,
                    vehicleId,
                    Organization: { connect: { id: organizationId } },
                    metadata: {
                        gpsQuality,
                        sessionIds,
                        threshold: gpsQuality < 30 ? 30 : 50,
                        fleetmindScore: scoreResult.score,
                        fleetmindScoredAt: scoreResult.scoredAt,
                        fleetmindDimensions: scoreResult.dimensions
                    } as unknown as Prisma.InputJsonValue,
                    updatedAt: new Date()
                }
            });

            // Publish to Command Center Redis channel for real-time WS forwarding
            redisPubSub.publish(CC_REDIS_CHANNELS.alerts(organizationId), {
                id: alert.id,
                type: 'GPS_QUALITY',
                severity,
                vehicleId,
                organizationId,
                message: alert.title,
                timestamp: new Date().toISOString()
            }).catch((err: unknown) => {
                logger.warn('[AlertService] Error publicando alerta GPS en Redis', {
                    alertId: alert.id,
                    error: err instanceof Error ? err.message : String(err)
                });
            });

            // Notificar MANAGER
            const managers = await prisma.user.findMany({
                where: {
                    organizationId,
                    role: 'MANAGER',
                    status: 'ACTIVE'
                }
            });

            for (const manager of managers) {
                await prisma.notification.create({
                    data: {
                        userId: manager.id,
                        type: 'ALERT',
                        channel: 'IN_APP',
                        message: `${alert.title}: ${alert.description}`,
                        status: 'PENDING',
                        updatedAt: new Date()
                    }
                });
            }

            logger.info(`✅ Alerta GPS creada: ${alert.title}`);
        } catch (error) {
            logger.error('❌ Error creando alerta GPS', error);
        }
    }

    /**
     * Registrar cliente WebSocket para envío de alertas en tiempo real (uso desde alertWebSocket).
     */
    static registerWebSocketClient(_ws: unknown): void {
        // Opcional: mantener Set de clientes para broadcast de alertas
    }
}
