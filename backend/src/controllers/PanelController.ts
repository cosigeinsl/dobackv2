import { Request, Response } from 'express';
import {
    Alert,
    GeofenceStats,
    HeatmapData,
    KPIData,
    RealtimeEvent,
    SpeedStats,
    TimeStats,
    VehicleStats
} from '../types/panel';
import { prisma } from '../utils/db';
import { logger } from '../utils/logger';

export class PanelController {
    /**
     * Obtiene KPIs numéricas con filtros
     */
    getKPIs = async (req: Request, res: Response) => {
        try {
            const { from, to, vehicleId } = req.query;
            const orgId = req.orgId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            // Construir filtros de fecha
            const dateFilter: Record<string, Date> = {};
            if (from) dateFilter.gte = new Date(from as string);
            if (to) dateFilter.lte = new Date(to as string);

            // Construir filtros de vehículo
            const vehicleFilter: Record<string, string> = {};
            if (vehicleId) vehicleFilter.vehicleId = vehicleId as string;

            // Obtener vehículos activos
            const vehiclesActive = await prisma.vehicle.count({
                where: {
                    organizationId: orgId,
                    ...vehicleFilter
                }
            });

            // Obtener sesiones (Session en Prisma; métricas desde matcheddistance y GpsMeasurement)
            const sessions = await prisma.session.findMany({
                where: {
                    organizationId: orgId,
                    startTime: dateFilter,
                    ...vehicleFilter
                },
                include: {
                    GpsMeasurement: true
                }
            });

            const totalKm = sessions.reduce((sum, session) => sum + (session.matcheddistance ?? 0), 0);
            const totalPoints = sessions.reduce((sum, session) => sum + (session.GpsMeasurement?.length ?? 0), 0);

            // Calcular tiempo por ubicación (mock data por ahora)
            const timeInYard = Math.floor(Math.random() * 1000) + 500;
            const timeOutYard = Math.floor(Math.random() * 2000) + 1000;
            const timeInWorkshop = Math.floor(Math.random() * 200) + 100;

            // Obtener eventos (Event no tiene type speed_exceeded en enum; filtrar por displayData en memoria)
            const speedEventsRaw = await prisma.event.findMany({
                where: {
                    organizationId: orgId,
                    timestamp: dateFilter
                }
            });
            const speedEvents = speedEventsRaw.filter(
                (e) => (e.displayData as { type?: string } | null)?.type === 'speed_exceeded' || e.type === 'GPS'
            );

            // Top vehículos con excesos (vehicleId/vehicleName desde displayData)
            const vehicleSpeedCounts = speedEvents.reduce((acc, event) => {
                const d = (event.displayData || event.data) as { vehicleId?: string; vehicleName?: string } | null;
                const vehicleId = d?.vehicleId ?? event.id;
                if (!acc[vehicleId]) {
                    acc[vehicleId] = {
                        vehicleId,
                        vehicleName: d?.vehicleName ?? `Vehículo ${vehicleId}`,
                        count: 0
                    };
                }
                acc[vehicleId].count++;
                return acc;
            }, {} as Record<string, { vehicleId: string; vehicleName: string; count: number }>);

            const topVehicles = Object.values(vehicleSpeedCounts)
                .sort((a, b) => b.count - a.count)
                .slice(0, 5);

            // Eventos por severidad (severity en displayData; agrupar en memoria)
            const allEvents = await prisma.event.findMany({
                where: { organizationId: orgId, timestamp: dateFilter },
                select: { displayData: true }
            });
            const severityCounts = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
            allEvents.forEach(event => {
                const severity = (event.displayData as { severity?: keyof typeof severityCounts })?.severity;
                if (severity && severity in severityCounts) severityCounts[severity]++;
            });

            // Estadísticas de geocercas (tipos no están en enum EventType; filtrar por type en displayData o por tipo extendido)
            const geofenceEvents = await prisma.event.findMany({
                where: { organizationId: orgId, timestamp: dateFilter }
            });
            const byType = (t: string) => (e: { type: string }) => (e.type as string) === t;
            const geofenceStats = {
                entries: geofenceEvents.filter(byType('geofence_enter')).length,
                exits: geofenceEvents.filter(byType('geofence_exit')).length,
                violations: geofenceEvents.filter(byType('geofence_violation')).length
            };

            const kpiData: KPIData = {
                vehiclesActive,
                km: totalKm,
                timeInYard,
                timeOutYard,
                timeInWorkshop,
                speeding: {
                    count: speedEvents.length,
                    topVehicles
                },
                incidentsBySeverity: severityCounts,
                geofence: geofenceStats
            };

            res.json({
                success: true,
                data: kpiData
            });

        } catch (error) {
            logger.error('Error obteniendo KPIs', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    /**
     * Obtiene datos de heatmap
     */
    getHeatmapData = async (req: Request, res: Response) => {
        try {
            const { type } = req.params;
            const { from, to, vehicleId } = req.query;
            const orgId = req.orgId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            // Construir filtros
            const dateFilter: Record<string, Date> = {};
            if (from) dateFilter.gte = new Date(from as string);
            if (to) dateFilter.lte = new Date(to as string);

            const vehicleFilter: Record<string, string> = {};
            if (vehicleId) vehicleFilter.vehicleId = vehicleId as string;

            let events;
            let eventType;

            switch (type) {
                case 'speeding':
                    eventType = 'speed_exceeded';
                    break;
                case 'critical':
                    eventType = 'critical_event';
                    break;
                case 'violations':
                    eventType = 'geofence_violation';
                    break;
                default:
                    return res.status(400).json({
                        success: false,
                        error: 'Tipo de heatmap no válido'
                    });
            }

            events = await prisma.event.findMany({
                where: {
                    organizationId: orgId,
                    type: eventType as never,
                    timestamp: dateFilter
                }
            });

            const points = events.map(event => {
                const d = (event.displayData || event.data) as { lat?: number; lng?: number; vehicleId?: string } | null;
                return {
                    lat: d?.lat ?? 0,
                    lng: d?.lng ?? 0,
                    intensity: Math.random(),
                    timestamp: event.timestamp.toISOString(),
                    vehicleId: d?.vehicleId ?? event.id,
                    eventType: event.type
                };
            });

            const heatmapData: HeatmapData = {
                type: type as HeatmapData['type'],
                points
            };

            res.json({
                success: true,
                data: heatmapData
            });

        } catch (error) {
            logger.error('Error obteniendo datos de heatmap', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    /**
     * Obtiene alertas
     */
    getAlerts = async (req: Request, res: Response) => {
        try {
            const { from, to, vehicleId, severity, eventType } = req.query;
            const orgId = req.orgId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            // Construir filtros
            const where: Record<string, unknown> = {
                organizationId: orgId
            };

            if (from || to) {
                where.timestamp = {};
                if (from) (where.timestamp as Record<string, Date>).gte = new Date(from as string);
                if (to) (where.timestamp as Record<string, Date>).lte = new Date(to as string);
            }

            if (eventType) where.type = eventType as string;

            const events = await prisma.event.findMany({
                where,
                orderBy: { timestamp: 'desc' },
                take: 100
            });

            const alerts: Alert[] = events.map(event => {
                const d = (event.displayData || event.data) as {
                    severity?: Alert['severity'];
                    vehicleId?: string;
                    vehicleName?: string;
                    lat?: number;
                    lng?: number;
                    meta?: unknown;
                } | null;
                return {
                    id: event.id,
                    timestamp: event.timestamp.toISOString(),
                    type: String(event.type),
                    severity: (d?.severity ?? 'MEDIUM') as Alert['severity'],
                    vehicleId: d?.vehicleId ?? event.id,
                    vehicleName: d?.vehicleName ?? `Vehículo ${event.id}`,
                    message: `Evento ${event.type}`,
                    location: d?.lat != null && d?.lng != null ? { lat: d.lat, lng: d.lng } : undefined,
                    metadata: d?.meta
                };
            });

            res.json({
                success: true,
                data: alerts
            });

        } catch (error) {
            logger.error('Error obteniendo alertas', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    /**
     * Marca una alerta como leída
     */
    markAlertAsRead = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const orgId = req.orgId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            // Por ahora solo simulamos marcar como leída
            // En una implementación real, tendrías una tabla de alertas con estado
            logger.info('Alerta marcada como leída', { alertId: id, orgId });

            res.json({
                success: true,
                data: { id, read: true }
            });

        } catch (error) {
            logger.error('Error marcando alerta como leída', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    /**
     * Obtiene eventos en tiempo real
     */
    getRealtimeEvents = async (req: Request, res: Response) => {
        try {
            const { limit = 50 } = req.query;
            const orgId = req.orgId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            // Obtener eventos recientes (últimas 24 horas; Event no tiene Vehicle, usar displayData)
            const events = await prisma.event.findMany({
                where: {
                    organizationId: orgId,
                    timestamp: {
                        gte: new Date(Date.now() - 24 * 60 * 60 * 1000)
                    }
                },
                orderBy: {
                    timestamp: 'desc'
                },
                take: parseInt(limit as string)
            });

            // Convertir eventos a eventos en tiempo real (vehicleId/vehicleName/lat/lng/meta desde displayData)
            const realtimeEvents: RealtimeEvent[] = events.map(event => {
                const d = (event.displayData || event.data) as {
                    severity?: string;
                    vehicleId?: string;
                    vehicleName?: string;
                    lat?: number;
                    lng?: number;
                    meta?: unknown;
                } | null;
                return {
                    id: event.id,
                    timestamp: event.timestamp.toISOString(),
                    type: String(event.type),
                    severity: (d?.severity ?? 'MEDIUM') as RealtimeEvent['severity'],
                    vehicleId: d?.vehicleId ?? event.id,
                    vehicleName: d?.vehicleName ?? `Vehículo ${d?.vehicleId ?? event.id}`,
                    location: {
                        lat: d?.lat ?? 0,
                        lng: d?.lng ?? 0
                    },
                    data: {
                        message: `Evento ${event.type} en vehículo ${d?.vehicleName ?? d?.vehicleId ?? event.id}`,
                        metadata: d?.meta
                    }
                };
            });

            res.json({
                success: true,
                data: realtimeEvents
            });

        } catch (error) {
            logger.error('Error obteniendo eventos en tiempo real', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    /**
     * Obtiene estadísticas de vehículos
     */
    getVehicleStats = async (req: Request, res: Response) => {
        try {
            const { from, to } = req.query;
            const orgId = req.orgId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            // Construir filtros de fecha
            const dateFilter: Record<string, Date> = {};
            if (from) dateFilter.gte = new Date(from as string);
            if (to) dateFilter.lte = new Date(to as string);

            const vehicles = await prisma.vehicle.findMany({
                where: { organizationId: orgId },
                include: {
                    Session: {
                        where: { startTime: dateFilter },
                        include: {
                            GpsMeasurement: true,
                            stability_events: true
                        }
                    }
                }
            });

            const vehicleStats: VehicleStats[] = vehicles.map(vehicle => {
                const sessions = vehicle.Session ?? [];
                const totalKm = sessions.reduce((sum, session) => sum + (session.matcheddistance ?? 0), 0);
                const totalTime = sessions.reduce((sum, session) => {
                    const start = session.startTime.getTime();
                    const end = (session.endTime ?? new Date()).getTime();
                    return sum + (end - start) / 1000 / 60;
                }, 0);
                const totalPoints = sessions.reduce((sum, session) => sum + (session.GpsMeasurement?.length ?? 0), 0);
                const incidentsCount = sessions.reduce((sum, session) => sum + (session.stability_events?.length ?? 0), 0);
                const avgSpeed = sessions.length > 0 ? totalKm / (totalTime / 60) || 0 : 0;
                const maxSpeed = sessions.length > 0
                    ? Math.max(...sessions.map(s => (s.matcheddistance ?? 0) / Math.max(1, (s.matchedduration ?? 1) / 3600)))
                    : 0;

                return {
                    vehicleId: vehicle.id,
                    vehicleName: vehicle.name,
                    totalKm,
                    totalTime,
                    avgSpeed,
                    maxSpeed,
                    incidentsCount,
                    lastUpdate: new Date().toISOString()
                };
            });

            res.json({
                success: true,
                data: vehicleStats
            });

        } catch (error) {
            logger.error('Error obteniendo estadísticas de vehículos', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    /**
     * Obtiene estadísticas de tiempo
     */
    getTimeStats = async (req: Request, res: Response) => {
        try {
            const { from, to, vehicleId } = req.query;
            const orgId = req.orgId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            // Mock data por ahora
            const timeStats: TimeStats = {
                inYard: Math.floor(Math.random() * 1000) + 500,
                outYard: Math.floor(Math.random() * 2000) + 1000,
                inWorkshop: Math.floor(Math.random() * 200) + 100,
                total: Math.floor(Math.random() * 3000) + 1500
            };

            res.json({
                success: true,
                data: timeStats
            });

        } catch (error) {
            logger.error('Error obteniendo estadísticas de tiempo', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    /**
     * Obtiene estadísticas de velocidad
     */
    getSpeedStats = async (req: Request, res: Response) => {
        try {
            const { from, to, vehicleId } = req.query;
            const orgId = req.orgId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            // Mock data por ahora
            const speedStats: SpeedStats = {
                totalViolations: Math.floor(Math.random() * 100) + 50,
                avgViolationSpeed: Math.floor(Math.random() * 20) + 80,
                maxViolationSpeed: Math.floor(Math.random() * 30) + 120,
                topViolationZones: [
                    {
                        lat: 40.4168 + (Math.random() - 0.5) * 0.1,
                        lng: -3.7038 + (Math.random() - 0.5) * 0.1,
                        count: Math.floor(Math.random() * 20) + 5,
                        avgSpeed: Math.floor(Math.random() * 20) + 80
                    }
                ]
            };

            res.json({
                success: true,
                data: speedStats
            });

        } catch (error) {
            logger.error('Error obteniendo estadísticas de velocidad', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    /**
     * Obtiene estadísticas de geocercas
     */
    getGeofenceStats = async (req: Request, res: Response) => {
        try {
            const { from, to, vehicleId } = req.query;
            const orgId = req.orgId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            // Mock data por ahora
            const geofenceStats: GeofenceStats = {
                totalEntries: Math.floor(Math.random() * 200) + 100,
                totalExits: Math.floor(Math.random() * 200) + 100,
                totalViolations: Math.floor(Math.random() * 50) + 20,
                mostActiveGeofences: [
                    {
                        geofenceId: '1',
                        geofenceName: 'Almacén Central',
                        entries: Math.floor(Math.random() * 50) + 20,
                        exits: Math.floor(Math.random() * 50) + 20,
                        violations: Math.floor(Math.random() * 10) + 5
                    }
                ]
            };

            res.json({
                success: true,
                data: geofenceStats
            });

        } catch (error) {
            logger.error('Error obteniendo estadísticas de geocercas', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };

    /**
     * Obtiene resumen ejecutivo
     */
    getExecutiveSummary = async (req: Request, res: Response) => {
        try {
            const { from, to, vehicleId } = req.query;
            const orgId = req.orgId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID is required'
                });
            }

            // Mock data por ahora
            const summary = {
                summary: "Resumen ejecutivo de la flota para el período seleccionado. Se observa un incremento del 5.2% en vehículos activos y una reducción del 2.1% en kilómetros recorridos.",
                trends: [
                    {
                        metric: "Vehículos Activos",
                        change: 5.2,
                        direction: "up" as const,
                        period: "vs semana pasada"
                    },
                    {
                        metric: "Kilómetros Totales",
                        change: -2.1,
                        direction: "down" as const,
                        period: "vs semana pasada"
                    },
                    {
                        metric: "Incidentes",
                        change: 0.8,
                        direction: "stable" as const,
                        period: "vs semana pasada"
                    }
                ],
                recommendations: [
                    {
                        type: "warning" as const,
                        message: "Aumento del 12.3% en violaciones de geocercas. Revisar configuración de alertas.",
                        action: "Configurar alertas"
                    },
                    {
                        type: "info" as const,
                        message: "3 vehículos requieren mantenimiento programado.",
                        action: "Ver mantenimiento"
                    },
                    {
                        type: "success" as const,
                        message: "Reducción del 15% en excesos de velocidad. Buen trabajo del equipo.",
                        action: null as string | null
                    }
                ]
            };

            res.json({
                success: true,
                data: summary
            });

        } catch (error) {
            logger.error('Error obteniendo resumen ejecutivo', { error, orgId: req.orgId });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor'
            });
        }
    };
}
