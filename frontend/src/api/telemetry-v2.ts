import { apiService } from '../services/api';
import {
    EventDTO,
    GeofenceDTO,
    TelemetryFilters,
    TelemetryPointDTO,
    TelemetryPointsParams,
    TelemetrySessionDTO,
    TelemetrySessionParams
} from '../types/telemetry';
import { logger } from '../utils/logger';

// API v2 para Telemetría según especificación
export class TelemetryAPI {
    /**
     * Obtiene sesiones de telemetría con filtros (con paginación)
     */
    static async getSessions(params: TelemetrySessionParams = {}): Promise<TelemetrySessionDTO[]> {
        try {
            const response = await apiService.get<TelemetrySessionDTO[]>('/api/telemetry-v2/sessions', {
                params: {
                    from: params.from,
                    to: params.to,
                    vehicleId: params.vehicleId,
                    page: params.page || 1,
                    limit: params.limit || 20
                }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener las sesiones');
            }

            return response.data || [];
        } catch (error) {
            logger.error('Error obteniendo sesiones de telemetría', { error, params });
            throw error;
        }
    }

    /**
     * Obtiene TODAS las sesiones sin filtros (para auditoría y transparencia total)
     * Devuelve todas las sesiones reales registradas en BBDD, incluyendo sesiones cortas, nulas, extrañas o con huecos
     */
    static async getAllSessions(params: {
        from?: string;
        to?: string;
        vehicleId?: string;
    } = {}): Promise<(TelemetrySessionDTO & {
        flags?: {
            shortDuration: boolean;
            lowDistance: boolean;
            noMovement: boolean;
            gpsPoor: boolean;
            noEndTime: boolean;
        };
    })[]> {
        try {
            const response = await apiService.get<
                (TelemetrySessionDTO & {
                    flags?: {
                        shortDuration: boolean;
                        lowDistance: boolean;
                        noMovement: boolean;
                        gpsPoor: boolean;
                        noEndTime: boolean;
                    };
                })[] | {
                    data: (TelemetrySessionDTO & {
                        flags?: {
                            shortDuration: boolean;
                            lowDistance: boolean;
                            noMovement: boolean;
                            gpsPoor: boolean;
                            noEndTime: boolean;
                        };
                    })[];
                    total?: number;
                }
            >('/api/telemetry-v2/sessions/all', {
                params: {
                    from: params.from,
                    to: params.to,
                    vehicleId: params.vehicleId
                }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener todas las sesiones');
            }

            const payload = response.data;
            if (Array.isArray(payload)) {
                return payload;
            }

            if (payload && Array.isArray((payload as any).data)) {
                return (payload as any).data;
            }

            return [];
        } catch (error) {
            logger.error('Error obteniendo todas las sesiones', { error, params });
            throw error;
        }
    }

    /**
     * ✅ FASE 10: Obtiene resúmenes diarios agregados por vehículo
     * Elimina la necesidad de calcular agregaciones en el frontend
     */
    static async getDailySummary(params: {
        from?: string;
        to?: string;
        vehicleId?: string;
        refresh?: boolean;
        _t?: number;
    } = {}): Promise<Array<{
        vehicleId: string;
        vehicleName: string;
        vehicleIdentifier: string;
        date: string;
        sessionIds: string[];
        totalDistanceKm: number;
        totalDurationSeconds: number;
        avgSpeed: number; // ✅ Calculado correctamente: distancia total / tiempo total
        maxSpeed: number;
        totalEvents: number;
        severity: {
            grave: number;
            moderada: number;
            leve: number;
        };
    }>> {
        try {
            const response = await apiService.get<{
                data: {
                    summaries: Array<{
                        vehicleId: string;
                        vehicleName: string;
                        vehicleIdentifier: string;
                        date: string;
                        sessionIds: string[];
                        totalDistanceKm: number;
                        totalDurationSeconds: number;
                        avgSpeed: number;
                        maxSpeed: number;
                        totalEvents: number;
                        severity: {
                            grave: number;
                            moderada: number;
                            leve: number;
                        };
                    }>;
                };
            }>('/api/telemetry-v2/sessions/daily-summary', {
                params: {
                    from: params.from,
                    to: params.to,
                    vehicleId: params.vehicleId,
                    refresh: params.refresh ? 'true' : undefined,
                    _t: params._t // Timestamp para forzar refresh
                }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener los resúmenes diarios');
            }

            // ✅ CORRECCIÓN CRÍTICA: Backend devuelve { data: { summaries: [...] } }
            // Necesitamos extraer el array de summaries, no data directamente
            return response.data?.summaries || [];
        } catch (error) {
            logger.error('Error obteniendo resúmenes diarios', { error, params });
            throw error;
        }
    }

    /**
     * Bootstrap del visor: sesiones + resúmenes diarios en una sola petición
     */
    static async getVisorBootstrap(params: {
        from?: string;
        to?: string;
        vehicleId?: string;
        page?: number;
        limit?: number;
    } = {}): Promise<{
        sessions: TelemetrySessionDTO[];
        pagination: { page: number; limit: number; total: number; totalPages: number; hasMore: boolean };
        dailySummary: Array<{
            vehicleId: string;
            vehicleName: string;
            vehicleIdentifier: string;
            date: string;
            sessionIds: string[];
            totalDistanceKm: number;
            totalDurationSeconds: number;
            avgSpeed: number;
            maxSpeed: number;
            totalEvents: number;
            severity: { grave: number; moderada: number; leve: number };
        }>;
    }> {
        try {
            const response = await apiService.get<{
                success: boolean;
                data: {
                    sessions: TelemetrySessionDTO[];
                    pagination: { page: number; limit: number; total: number; totalPages: number; hasMore: boolean };
                    dailySummary: Array<{
                        vehicleId: string;
                        vehicleName: string;
                        vehicleIdentifier: string;
                        date: string;
                        sessionIds: string[];
                        totalDistanceKm: number;
                        totalDurationSeconds: number;
                        avgSpeed: number;
                        maxSpeed: number;
                        totalEvents: number;
                        severity: { grave: number; moderada: number; leve: number };
                    }>;
                };
            }>('/api/telemetry-v2/visor/bootstrap', {
                params: {
                    from: params.from,
                    to: params.to,
                    vehicleId: params.vehicleId,
                    page: params.page ?? 1,
                    limit: params.limit ?? 50
                }
            });

            if (!response.success || !response.data) {
                throw new Error((response as any).error || 'No se pudo obtener el bootstrap del visor');
            }

            const data = response.data as any;
            return {
                sessions: data.sessions ?? [],
                pagination: data.pagination ?? { page: 1, limit: 50, total: 0, totalPages: 0, hasMore: false },
                dailySummary: data.dailySummary ?? []
            };
        } catch (error) {
            logger.error('Error obteniendo bootstrap del visor', { error, params });
            throw error;
        }
    }

    /**
     * Obtiene puntos de una sesión con opción de downsample
     */
    static async getSessionPoints(
        sessionId: string,
        params: TelemetryPointsParams = {}
    ): Promise<TelemetryPointDTO[]> {
        try {
            const response = await apiService.get<TelemetryPointDTO[]>(
                `/api/telemetry-v2/sessions/${sessionId}/points`,
                {
                    params: {
                        downsample: params.downsample || '10s'
                    }
                }
            );

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener los puntos');
            }

            return response.data || [];
        } catch (error) {
            logger.error('Error obteniendo puntos de sesión', { error, sessionId, params });
            throw error;
        }
    }

    /**
     * ✅ NUEVO: Obtiene ruta simplificada para visualización rápida (500-2000 puntos)
     * Útil para cargar el mapa instantáneamente sin bloquear UI
     */
    static async getRouteOverview(sessionId: string): Promise<{
        data: TelemetryPointDTO[];
        mode: 'overview';
        totalPoints: number;
        simplifiedPoints: number;
        compressionRatio: string;
    }> {
        try {
            const response = await apiService.get<{
                success: boolean;
                data: TelemetryPointDTO[];
                mode: 'overview';
                totalPoints: number;
                simplifiedPoints: number;
                compressionRatio: string;
            }>(`/api/telemetry-v2/sessions/${sessionId}/route/overview`);

            if (!response.success) {
                throw new Error(response.error || 'No se pudo obtener la ruta simplificada');
            }

            return {
                data: response.data || [],
                mode: response.mode || 'overview',
                totalPoints: response.totalPoints || 0,
                simplifiedPoints: response.simplifiedPoints || 0,
                compressionRatio: response.compressionRatio || '1.00'
            };
        } catch (error) {
            logger.error('Error obteniendo ruta simplificada', { error, sessionId });
            throw error;
        }
    }

    /**
     * ✅ NUEVO: Obtiene ruta detallada para una ventana temporal específica
     * Útil para reproducir timeline con detalle completo
     */
    static async getRouteRange(
        sessionId: string,
        params: { from: string; to: string }
    ): Promise<{
        data: TelemetryPointDTO[];
        mode: 'range';
        from: string;
        to: string;
        count: number;
    }> {
        try {
            const response = await apiService.get<{
                success: boolean;
                data: TelemetryPointDTO[];
                mode: 'range';
                from: string;
                to: string;
                count: number;
            }>(`/api/telemetry-v2/sessions/${sessionId}/route/range`, {
                params: {
                    from: params.from,
                    to: params.to
                }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudo obtener la ruta del rango');
            }

            return {
                data: response.data || [],
                mode: response.mode || 'range',
                from: response.from || params.from,
                to: response.to || params.to,
                count: response.count || 0
            };
        } catch (error) {
            logger.error('Error obteniendo ruta del rango', { error, sessionId, params });
            throw error;
        }
    }

    /**
     * Obtiene eventos con filtros
     */
    static async getEvents(filters: TelemetryFilters = {}): Promise<EventDTO[]> {
        try {
            const response = await apiService.get<EventDTO[]>('/api/telemetry-v2/events', {
                params: {
                    sessionId: filters.sessionId,
                    type: filters.type,
                    severity: filters.severity,
                    geofenceId: filters.geofenceId,
                    from: filters.from,
                    to: filters.to,
                    vehicleId: filters.vehicleId
                }
            });

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener los eventos');
            }

            return response.data || [];
        } catch (error) {
            logger.error('Error obteniendo eventos', { error, filters });
            throw error;
        }
    }

    /**
     * Obtiene geocercas de Radar
     */
    static async getGeofences(): Promise<GeofenceDTO[]> {
        try {
            const response = await apiService.get<GeofenceDTO[]>('/api/telemetry-v2/radar/geofences');

            if (!response.success) {
                throw new Error(response.error || 'No se pudieron obtener las geocercas');
            }

            return response.data || [];
        } catch (error) {
            logger.error('Error obteniendo geocercas', { error });
            throw error;
        }
    }

    /**
     * Crea una nueva geocerca
     */
    static async createGeofence(geofence: Omit<GeofenceDTO, 'id' | 'version'>): Promise<GeofenceDTO> {
        try {
            const response = await apiService.post<GeofenceDTO>('/api/radar/geofences', geofence);

            if (!response.success) {
                throw new Error(response.error || 'No se pudo crear la geocerca');
            }

            return response.data!;
        } catch (error) {
            logger.error('Error creando geocerca', { error, geofence });
            throw error;
        }
    }

    /**
     * Actualiza una geocerca existente
     */
    static async updateGeofence(id: string, geofence: Partial<GeofenceDTO>): Promise<GeofenceDTO> {
        try {
            const response = await apiService.put<GeofenceDTO>(`/api/radar/geofences/${id}`, geofence);

            if (!response.success) {
                throw new Error(response.error || 'No se pudo actualizar la geocerca');
            }

            return response.data!;
        } catch (error) {
            logger.error('Error actualizando geocerca', { error, id, geofence });
            throw error;
        }
    }

    /**
     * Elimina una geocerca
     */
    static async deleteGeofence(id: string): Promise<void> {
        try {
            const response = await apiService.delete(`/api/radar/geofences/${id}`);

            if (!response.success) {
                throw new Error(response.error || 'No se pudo eliminar la geocerca');
            }
        } catch (error) {
            logger.error('Error eliminando geocerca', { error, id });
            throw error;
        }
    }

    /**
     * Procesa webhook de Radar
     */
    static async processRadarWebhook(payload: unknown): Promise<EventDTO> {
        try {
            const response = await apiService.post<EventDTO>('/api/radar/webhook', payload);

            if (!response.success) {
                throw new Error(response.error || 'No se pudo procesar el webhook');
            }

            return response.data!;
        } catch (error) {
            logger.error('Error procesando webhook de Radar', { error, payload });
            throw error;
        }
    }

    /**
     * Obtiene tiles de TomTom (proxy)
     */
    static async getTomTomTiles(x: number, y: number, z: number, style: string = 'basic-main'): Promise<Blob> {
        try {
            const response = await fetch(`/api/tomtom/tiles/${style}/${z}/${x}/${y}`);

            if (!response.ok) {
                throw new Error(`Error obteniendo tile: ${response.status}`);
            }

            return await response.blob();
        } catch (error) {
            logger.error('Error obteniendo tiles de TomTom', { error, x, y, z, style });
            throw error;
        }
    }

    /**
     * Exporta datos a CSV
     */
    static async exportToCSV(
        sessionId: string,
        options: {
            includePoints?: boolean;
            includeEvents?: boolean;
            dateRange?: { from: string; to: string };
        } = {}
    ): Promise<Blob> {
        try {
            const response = await apiService.post<Blob>(
                `/api/telemetry-v2/sessions/${sessionId}/export/csv`,
                options,
                { responseType: 'blob' }
            );

            if (!response.success) {
                throw new Error(response.error || 'No se pudo exportar a CSV');
            }

            return response.data!;
        } catch (error) {
            logger.error('Error exportando a CSV', { error, sessionId, options });
            throw error;
        }
    }

    /**
     * Exporta datos a PDF
     */
    static async exportToPDF(
        sessionId: string,
        options: {
            includeHeatmap?: boolean;
            includeEvents?: boolean;
            includeKPIs?: boolean;
        } = {}
    ): Promise<Blob> {
        try {
            const response = await apiService.post<Blob>(
                `/api/telemetry-v2/sessions/${sessionId}/export/pdf`,
                options,
                { responseType: 'blob' }
            );

            if (!response.success) {
                throw new Error(response.error || 'No se pudo exportar a PDF');
            }

            return response.data!;
        } catch (error) {
            logger.error('Error exportando a PDF', { error, sessionId, options });
            throw error;
        }
    }
}
