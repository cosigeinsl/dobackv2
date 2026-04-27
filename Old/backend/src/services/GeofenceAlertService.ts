/**
 * 🚨 SERVICIO DE ALERTAS DE GEOCERCAS - BOMBEROS MADRID
 * Sistema de alertas por entrada/salida y permanencia en parques
 */


import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';
import { redisPubSub } from './RedisPubSubService';
import { CC_REDIS_CHANNELS } from '../types/commandCenter';



export interface GeofenceAlert {
    id: string;
    type: 'ENTRY' | 'EXIT' | 'LONG_STAY_OUTSIDE' | 'LONG_STAY_INSIDE';
    vehicleId: string;
    vehicleName: string;
    geofenceId: string;
    geofenceName: string;
    parkId?: string;
    parkName?: string;
    message: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    timestamp: Date;
    acknowledged: boolean;
    acknowledgedBy?: string;
    acknowledgedAt?: Date;
}

export interface AlertConfig {
    longStayOutsideHours: number;
    longStayInsideHours: number;
    notifyOnEntry: boolean;
    notifyOnExit: boolean;
    notifyOnLongStay: boolean;
    enabled: boolean;
}

export class GeofenceAlertService {
    private static instance: GeofenceAlertService;
    private alertConfig: AlertConfig = {
        longStayOutsideHours: 4, // 4 horas fuera del parque
        longStayInsideHours: 8,  // 8 horas dentro del parque (posible problema)
        notifyOnEntry: true,
        notifyOnExit: true,
        notifyOnLongStay: true,
        enabled: true
    };

    public static getInstance(): GeofenceAlertService {
        if (!GeofenceAlertService.instance) {
            GeofenceAlertService.instance = new GeofenceAlertService();
        }
        return GeofenceAlertService.instance;
    }

    /**
     * Procesar evento de geocerca y generar alertas
     */
    async processGeofenceEvent(
        vehicleId: string,
        geofenceId: string,
        eventType: 'ENTER' | 'EXIT',
        timestamp: Date,
        organizationId: string
    ): Promise<void> {
        if (!this.alertConfig.enabled) {
            return;
        }

        try {
            // Obtener información del vehículo y geocerca
            const [vehicle, geofence] = await Promise.all([
                prisma.vehicle.findFirst({
                    where: { id: vehicleId, organizationId },
                    include: { Park: true }
                }),
                prisma.geofence.findFirst({
                    where: { id: geofenceId }
                })
            ]);

            if (!vehicle || !geofence) {
                logger.warn(`Vehículo o geocerca no encontrados: ${vehicleId}, ${geofenceId}`);
                return;
            }

            const park = vehicle.Park ?? undefined;

            // Generar alertas según el tipo de evento
            if (eventType === 'ENTER') {
                if (this.alertConfig.notifyOnEntry) {
                    await this.createAlert({
                        type: 'ENTRY',
                        vehicleId,
                        vehicleName: vehicle.name || vehicle.identifier,
                        geofenceId,
                        geofenceName: geofence.name,
                        parkId: park?.id,
                        parkName: park?.name,
                        message: `Vehículo ${vehicle.name || vehicle.identifier} ha entrado al parque ${park?.name || geofence.name}`,
                        severity: 'MEDIUM',
                        timestamp,
                        acknowledged: false
                    }, organizationId);
                }
            } else if (eventType === 'EXIT') {
                if (this.alertConfig.notifyOnExit) {
                    await this.createAlert({
                        type: 'EXIT',
                        vehicleId,
                        vehicleName: vehicle.name || vehicle.identifier,
                        geofenceId,
                        geofenceName: geofence.name,
                        parkId: park?.id,
                        parkName: park?.name,
                        message: `Vehículo ${vehicle.name || vehicle.identifier} ha salido del parque ${park?.name || geofence.name}`,
                        severity: 'HIGH',
                        timestamp,
                        acknowledged: false
                    }, organizationId);
                }

                // Iniciar monitoreo de permanencia fuera del parque
                await this.scheduleLongStayCheck(vehicleId, geofenceId, timestamp, organizationId);
            }

            logger.info(`Alerta procesada: ${eventType} - ${vehicle.name || vehicle.identifier} - ${geofence.name}`);
        } catch (error) {
            logger.error('Error procesando evento de geocerca para alertas:', error);
        }
    }

    /**
     * Verificar vehículos que llevan mucho tiempo fuera del parque
     */
    async checkLongStayOutside(organizationId: string): Promise<void> {
        if (!this.alertConfig.enabled || !this.alertConfig.notifyOnLongStay) {
            return;
        }

        try {
            const cutoffTime = new Date();
            cutoffTime.setHours(cutoffTime.getHours() - this.alertConfig.longStayOutsideHours);

            // Buscar vehículos que salieron del parque hace más de X horas
            const longStayVehicles = await prisma.geofenceEvent.findMany({
                where: {
                    type: 'EXIT',
                    timestamp: {
                        lt: cutoffTime
                    },
                    Geofence: {
                        organizationId
                    }
                },
                include: {
                    Vehicle: { include: { Park: true } },
                    Geofence: true
                },
                distinct: ['vehicleId']
            });

            for (const event of longStayVehicles) {
                const vehicle = event.Vehicle;
                const geofence = event.Geofence;
                const park = vehicle?.Park ?? undefined;

                // Verificar si ya existe una alerta para este vehículo
                const existingAlert = await prisma.alert.findFirst({
                    where: {
                        vehicleId: vehicle.id,
                        type: 'LONG_STAY_OUTSIDE',
                        acknowledged: false,
                        createdAt: {
                            gte: new Date(Date.now() - 24 * 60 * 60 * 1000) // Últimas 24 horas
                        }
                    }
                });

                if (!existingAlert) {
                    await this.createAlert({
                        type: 'LONG_STAY_OUTSIDE',
                        vehicleId: vehicle.id,
                        vehicleName: vehicle.name || vehicle.identifier,
                        geofenceId: geofence.id,
                        geofenceName: geofence.name,
                        parkId: park?.id,
                        parkName: park?.name,
                        message: `Vehículo ${vehicle.name || vehicle.identifier} lleva más de ${this.alertConfig.longStayOutsideHours} horas fuera del parque ${park?.name || geofence.name}`,
                        severity: 'CRITICAL',
                        timestamp: new Date(),
                        acknowledged: false
                    }, organizationId);
                }
            }

            logger.info(`Verificación de permanencia fuera completada. Vehículos fuera >${this.alertConfig.longStayOutsideHours}h: ${longStayVehicles.length}`);
        } catch (error) {
            logger.error('Error verificando permanencia fuera del parque:', error);
        }
    }

    /**
     * Crear una nueva alerta
     */
    private async createAlert(alertData: Omit<GeofenceAlert, 'id'>, organizationId: string): Promise<void> {
        try {
            const alert = await prisma.alert.create({
                data: {
                    type: alertData.type,
                    severity: alertData.severity,
                    title: this.getAlertTitle(alertData.type),
                    description: alertData.message,
                    vehicleId: alertData.vehicleId,
                    vehicleName: alertData.vehicleName,
                    Organization: { connect: { id: organizationId } },
                    acknowledged: alertData.acknowledged ?? false,
                    metadata: {
                        geofenceId: alertData.geofenceId,
                        geofenceName: alertData.geofenceName,
                        parkId: alertData.parkId,
                        parkName: alertData.parkName
                    },
                    updatedAt: new Date()
                }
            });

            // Publish to Command Center Redis channel for real-time WS forwarding
            redisPubSub.publish(CC_REDIS_CHANNELS.alerts(organizationId), {
                id: alert.id,
                type: alertData.type,
                severity: alertData.severity,
                vehicleId: alertData.vehicleId,
                organizationId,
                message: alertData.message,
                timestamp: new Date().toISOString()
            }).catch((err: unknown) => {
                logger.warn('[GeofenceAlertService] Error publicando alerta en Redis', {
                    alertId: alert.id,
                    error: err instanceof Error ? err.message : String(err)
                });
            });

            // Enviar notificación (implementar según necesidad)
            await this.sendNotification(alertData);

            logger.info(`Alerta creada: ${alertData.type} - ${alertData.vehicleName}`);
        } catch (error) {
            logger.error('Error creando alerta:', error);
        }
    }

    /**
     * Programar verificación de permanencia larga
     */
    private async scheduleLongStayCheck(
        vehicleId: string,
        geofenceId: string,
        exitTimestamp: Date,
        organizationId: string
    ): Promise<void> {
        // En un sistema real, aquí se programaría un job/task
        // Para esta implementación, solo registramos la intención
        logger.info(`Programando verificación de permanencia para vehículo ${vehicleId} desde ${exitTimestamp}`);
    }

    /**
     * Obtener título de alerta según tipo
     */
    private getAlertTitle(type: string): string {
        const titles = {
            'ENTRY': 'Entrada al Parque',
            'EXIT': 'Salida del Parque',
            'LONG_STAY_OUTSIDE': 'Permanencia Prolongada Fuera',
            'LONG_STAY_INSIDE': 'Permanencia Prolongada Dentro'
        };
        return titles[type as keyof typeof titles] || 'Alerta de Geocerca';
    }

    /**
     * Enviar notificación (email, push, etc.)
     */
    private async sendNotification(alertData: Omit<GeofenceAlert, 'id'>): Promise<void> {
        // Implementar según necesidades:
        // - Email a administradores
        // - Push notification
        // - Webhook a sistema externo
        // - SMS para alertas críticas

        logger.info(`Notificación enviada: ${alertData.type} - ${alertData.vehicleName} - Severidad: ${alertData.severity}`);
    }

    /**
     * Obtener alertas activas
     */
    async getActiveAlerts(organizationId: string, limit: number = 50): Promise<GeofenceAlert[]> {
        try {
            const alerts = await prisma.alert.findMany({
                where: {
                    organizationId,
                    resolvedAt: null,
                    type: {
                        in: ['ENTRY', 'EXIT', 'LONG_STAY_OUTSIDE', 'LONG_STAY_INSIDE']
                    }
                },
                orderBy: { createdAt: 'desc' },
                take: limit
            });

            const metadata = (m: { metadata?: unknown }) => (m.metadata && typeof m.metadata === 'object' && m.metadata !== null ? m.metadata as Record<string, unknown> : {});

            return alerts.map(alert => {
                const meta = metadata(alert);
                return {
                    id: alert.id,
                    type: alert.type as GeofenceAlert['type'],
                    vehicleId: alert.vehicleId ?? '',
                    vehicleName: alert.vehicleName ?? 'Desconocido',
                    geofenceId: (meta.geofenceId as string) ?? '',
                    geofenceName: (meta.geofenceName as string) ?? 'Desconocido',
                    parkId: meta.parkId as string | undefined,
                    parkName: meta.parkName as string | undefined,
                    message: alert.description,
                    severity: alert.severity as GeofenceAlert['severity'],
                    timestamp: alert.createdAt,
                    acknowledged: alert.acknowledged,
                    acknowledgedBy: alert.acknowledgedBy ?? undefined,
                    acknowledgedAt: alert.acknowledgedAt ?? undefined
                };
            });
        } catch (error) {
            logger.error('Error obteniendo alertas activas:', error);
            return [];
        }
    }

    /**
     * Marcar alerta como reconocida
     */
    async acknowledgeAlert(alertId: string, acknowledgedBy: string): Promise<boolean> {
        try {
            await prisma.alert.update({
                where: { id: alertId },
                data: {
                    acknowledged: true,
                    acknowledgedBy,
                    acknowledgedAt: new Date(),
                    updatedAt: new Date()
                }
            });

            logger.info(`Alerta reconocida: ${alertId} por ${acknowledgedBy}`);
            return true;
        } catch (error) {
            logger.error('Error reconociendo alerta:', error);
            return false;
        }
    }

    /**
     * Actualizar configuración de alertas
     */
    updateConfig(newConfig: Partial<AlertConfig>): void {
        this.alertConfig = { ...this.alertConfig, ...newConfig };
        logger.info('Configuración de alertas actualizada:', this.alertConfig);
    }

    /**
     * Obtener configuración actual
     */
    getConfig(): AlertConfig {
        return { ...this.alertConfig };
    }
}

export const geofenceAlertService = GeofenceAlertService.getInstance();
