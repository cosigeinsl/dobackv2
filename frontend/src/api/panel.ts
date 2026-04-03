import { apiService } from '../services/api';
import {
    Alert,
    GeofenceStats,
    HeatmapData,
    KPIData,
    PanelFilters,
    RealtimeEvent,
    SpeedStats,
    TimeStats,
    VehicleStats
} from '../types/panel';
import { logger } from '../utils/logger';

// API para el módulo Panel & KPIs
export class PanelAPI {
    /**
     * Obtiene KPIs numéricas con filtros
     */
    static async getKPIs(filters: PanelFilters = {}): Promise<KPIData> {
        try {
            const response = await apiService.get<KPIData>('/api/dashboard/panel/kpis', {
                params: {
                    from: filters.from,
                    to: filters.to,
                    vehicleId: filters.vehicleId,
                    organizationId: filters.organizationId
                }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener los KPIs');
            }
            const data = response.data;
            if (data === undefined) throw new Error('No se recibieron datos del servidor');
            return data;
        } catch (error) {
            logger.error('Error obteniendo KPIs', { error, filters });
            throw error;
        }
    }

    /**
     * Obtiene datos de heatmap
     */
    static async getHeatmapData(
        type: 'speeding' | 'critical' | 'violations',
        filters: PanelFilters = {}
    ): Promise<HeatmapData> {
        try {
            const response = await apiService.get<HeatmapData>(`/api/dashboard/panel/heatmap/${type}`, {
                params: {
                    from: filters.from,
                    to: filters.to,
                    vehicleId: filters.vehicleId,
                    organizationId: filters.organizationId
                }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener los datos de heatmap');
            }
            const data = response.data;
            if (data === undefined) throw new Error('No se recibieron datos del servidor');
            return data;
        } catch (error) {
            logger.error('Error obteniendo datos de heatmap', { error, type, filters });
            throw error;
        }
    }

    /**
     * Obtiene alertas recientes
     */
    static async getAlerts(filters: PanelFilters = {}): Promise<Alert[]> {
        try {
            const response = await apiService.get<Alert[]>('/api/dashboard/panel/alerts', {
                params: {
                    from: filters.from,
                    to: filters.to,
                    vehicleId: filters.vehicleId,
                    severity: filters.severity,
                    eventType: filters.eventType,
                    organizationId: filters.organizationId
                }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener las alertas');
            }

            return response.data || [];
        } catch (error) {
            logger.error('Error obteniendo alertas', { error, filters });
            throw error;
        }
    }

    /**
     * Obtiene eventos en tiempo real
     */
    static async getRealtimeEvents(limit = 50): Promise<RealtimeEvent[]> {
        try {
            const response = await apiService.get<RealtimeEvent[]>('/api/dashboard/panel/realtime', {
                params: { limit }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener los eventos en tiempo real');
            }

            return response.data || [];
        } catch (error) {
            logger.error('Error obteniendo eventos en tiempo real', { error, limit });
            throw error;
        }
    }

    /**
     * Obtiene estadísticas detalladas de vehículos
     */
    static async getVehicleStats(filters: PanelFilters = {}): Promise<VehicleStats[]> {
        try {
            const response = await apiService.get<VehicleStats[]>('/api/dashboard/panel/vehicles/stats', {
                params: {
                    from: filters.from,
                    to: filters.to,
                    organizationId: filters.organizationId
                }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener las estadísticas de vehículos');
            }

            return response.data || [];
        } catch (error) {
            logger.error('Error obteniendo estadísticas de vehículos', { error, filters });
            throw error;
        }
    }

    /**
     * Obtiene estadísticas de tiempo
     */
    static async getTimeStats(filters: PanelFilters = {}): Promise<TimeStats> {
        try {
            const response = await apiService.get<TimeStats>('/api/dashboard/panel/time/stats', {
                params: {
                    from: filters.from,
                    to: filters.to,
                    vehicleId: filters.vehicleId,
                    organizationId: filters.organizationId
                }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener las estadísticas de tiempo');
            }
            const data = response.data;
            if (data === undefined) throw new Error('No se recibieron datos del servidor');
            return data;
        } catch (error) {
            logger.error('Error obteniendo estadísticas de tiempo', { error, filters });
            throw error;
        }
    }

    /**
     * Obtiene estadísticas de velocidad
     */
    static async getSpeedStats(filters: PanelFilters = {}): Promise<SpeedStats> {
        try {
            const response = await apiService.get<SpeedStats>('/api/dashboard/panel/speed/stats', {
                params: {
                    from: filters.from,
                    to: filters.to,
                    vehicleId: filters.vehicleId,
                    organizationId: filters.organizationId
                }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener las estadísticas de velocidad');
            }
            const data = response.data;
            if (data === undefined) throw new Error('No se recibieron datos del servidor');
            return data;
        } catch (error) {
            logger.error('Error obteniendo estadísticas de velocidad', { error, filters });
            throw error;
        }
    }

    /**
     * Obtiene estadísticas de geocercas
     */
    static async getGeofenceStats(filters: PanelFilters = {}): Promise<GeofenceStats> {
        try {
            const response = await apiService.get<GeofenceStats>('/api/dashboard/panel/geofence/stats', {
                params: {
                    from: filters.from,
                    to: filters.to,
                    vehicleId: filters.vehicleId,
                    organizationId: filters.organizationId
                }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener las estadísticas de geocercas');
            }
            const data = response.data;
            if (data === undefined) throw new Error('No se recibieron datos del servidor');
            return data;
        } catch (error) {
            logger.error('Error obteniendo estadísticas de geocercas', { error, filters });
            throw error;
        }
    }

    /**
     * Marca una alerta como leída
     */
    static async markAlertAsRead(alertId: string): Promise<void> {
        try {
            const response = await apiService.put(`/api/dashboard/panel/alerts/${alertId}/read`);

            if (!response.success) {
                throw new Error(response.error || 'No se pudo marcar la alerta como leída');
            }
        } catch (error) {
            logger.error('Error marcando alerta como leída', { error, alertId });
            throw error;
        }
    }

    /**
     * Obtiene el resumen ejecutivo
     */
    static async getExecutiveSummary(filters: PanelFilters = {}): Promise<{
        summary: string;
        trends: Array<{
            metric: string;
            change: number;
            direction: 'up' | 'down' | 'stable';
            period: string;
        }>;
        recommendations: Array<{
            type: 'warning' | 'info' | 'success';
            message: string;
            action?: string;
        }>;
    }> {
        try {
            const response = await apiService.get('/api/dashboard/panel/executive-summary', {
                params: {
                    from: filters.from,
                    to: filters.to,
                    vehicleId: filters.vehicleId,
                    organizationId: filters.organizationId
                }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudo obtener el resumen ejecutivo');
            }
            const data = response.data;
            if (data === undefined) throw new Error('No se recibieron datos del servidor');
            return data as { summary: string; trends: Array<{ metric: string; change: number; direction: 'up' | 'down' | 'stable'; period: string }>; recommendations: Array<{ type: 'warning' | 'info' | 'success'; message: string; action?: string }> };
        } catch (error) {
            logger.error('Error obteniendo resumen ejecutivo', { error, filters });
            throw error;
        }
    }
}
