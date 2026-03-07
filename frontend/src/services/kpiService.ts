import { logger } from '../utils/logger';
import { apiService } from './api';

export type GeofencesInsightSeverity = 'info' | 'warn' | 'critical';

export interface KPIFilters {
    from?: string;
    to?: string;
    vehicleIds?: string[];
    force?: boolean;
}

export interface GeofencesInsight {
    severity: GeofencesInsightSeverity;
    code: string;
    message: string;
    sessionId?: string;
    context?: Record<string, unknown>;
}

export interface GeofencesRotativoInterval {
    start: string;
    end: string;
    durationMs: number;
    state: number;
    sessionId: number;
    sourceFile: string;
}

export interface GeofencesGpsInterval {
    start: string;
    end: string;
    durationMs: number;
    gapMs: number;
    sessionId: number;
    startCoordinates?: { latitude: number; longitude: number };
    endCoordinates?: { latitude: number; longitude: number };
    sourceFile: string;
}

export interface GeofencesReportSummaryEntry {
    clave: string;
    muestras: number;
    duracionSegundos: number;
    distanciaKm: number;
    rotativoEncendido: number;
    geocercas: string[];
}

export interface GeofencesReportGeofenceEntry {
    name: string;
    sampleCount: number;
    durationSec: number;
    distanceKm: number;
    keys: Record<string, number>;
}

export interface GeofencesReportSegmentEntry {
    clave: string;
    geocerca: string | null;
    rotativoOn: boolean;
    inicio: string;
    fin: string;
    duracionSegundos: number;
    distanciaKm: number;
    muestras: number;
    sessionId: number | null;
}

export interface GeofencesSessionKeyMetrics {
    samples: number;
    distanceKm: number;
    durationSeconds: number;
    rotativoOnSamples: number;
    rotativoMissingSamples: number;
}

export interface GeofencesSessionReport {
    sessionId: string;
    startTimestamp: string;
    endTimestamp: string;
    totalSamples: number;
    totalDistanceKm: number;
    totalDurationSeconds: number;
    keyMetrics: Record<string, GeofencesSessionKeyMetrics>;
    sinClasificarRatio: number;
    rotativoMissingSamples: number;
    rotativoMissingRatio: number;
    rotativoMissingPercentage?: number;  // ✅ FASE 10.6: 0-100
    gpsGapCount: number;
    maxGpsGapSeconds: number;
    sessionClave2RotativoPercentage?: number | null;  // ✅ FASE 10.6: 0-100
    sessionClave5RotativoPercentage?: number | null;  // ✅ FASE 10.6: 0-100
    longestRotativoOnMinutes?: number;  // ✅ FASE 10.6: minutos
    insights: GeofencesInsight[];
}

export interface GeofencesSampleEntry {
    timestamp: string;
    sessionId: number | null;
    rotativoState: number | null;
    rotativoOn: boolean;
    rotativoInterval?: GeofencesRotativoInterval | null;
    latitude: number | null;
    longitude: number | null;
    speedKmh: number | null;
    distanceFromPrevKm: number;
    cumulativeDistanceKm: number;
    geofence: string | null;
    movement: string;
    recommendedKey: string;
    durationSec: number;
}

export interface GeofencesRotativoRawEntry {
    timestamp: string;
    state: number;
    sessionId: number;
    sourceFile: string;
}

export interface GeofencesGpsRawEntry {
    timestamp: string;
    sessionId: number;
    latitude: number | null;
    longitude: number | null;
    speedKmh: number | null;
    satellites: number | null;
    hdop: number | null;
    sourceFile: string;
}

export interface GeofencesReportVehicle {
    vehicleId: string;
    vehicleName: string | null;
    resumen: GeofencesReportSummaryEntry[];
    geocercas: GeofencesReportGeofenceEntry[];
    segmentos: GeofencesReportSegmentEntry[];
    samples?: GeofencesSampleEntry[];
    rotativoRaw?: GeofencesRotativoRawEntry[];
    gpsRaw?: GeofencesGpsRawEntry[];
    rotativoIntervals?: GeofencesRotativoInterval[];
    gpsIntervals?: GeofencesGpsInterval[];
    sessions?: GeofencesSessionReport[];
    insights?: GeofencesInsight[];
    unclassifiedDiagnostics?: GeofencesUnclassifiedDiagnostics;
    rotativoMissingPercentage?: number;  // ✅ FASE 10.6: 0-100
    rotativoMeasuredPercentage?: number;  // ✅ FASE 10.6: 0-100
    rotativoMeasuredPercentageByKey?: {  // ✅ FASE 10.6: 0-100
        '2': number;
        '3': number;
        otros: number;
    };
    totalDistanceKm?: number;  // ✅ FASE 10.6: Suma agregada
    artifacts?: {
        excelPath?: string;
        htmlPath?: string;
        jsonPath?: string;
    };
}

export interface GeofencesReport {
    generadoEn: string;
    vehicles: GeofencesReportVehicle[];
}

export interface GeofencesUnclassifiedDiagnostics {
    summary: {
        sampleCount: number;
        durationSeconds: number;
        distanceKm: number;
        ratio: number;
    };
    bySession: Array<{
        sessionId: string;
        sampleCount: number;
        ratio: number;
        rotativoMeasuredRatio: number | null;
        distanceKm: number;
        durationSeconds: number;
    }>;
    byFile: Array<{
        fileName: string;
        totalSamples: number;
        unclassifiedSamples: number;
        ratio: number;
    }>;
}

export interface StateInterval {
    key: number;
    name: string;
    duration_seconds: number;
    duration_formatted: string;
    count: number;
}

export interface StatesSummary {
    states: StateInterval[];
    total_time_seconds: number;
    total_time_formatted: string;
    time_outside_station: number;
    time_outside_formatted: string;
}

export interface ActivityMetrics {
    km_total: number;
    driving_hours: number;
    driving_hours_formatted: string;
    rotativo_on_seconds: number;
    rotativo_on_percentage: number;
    rotativo_on_formatted: string;
    emergency_departures: number;
}

export interface EventDetail {
    session_id: string;
    vehicle_identifier: string;
    vehicle_name: string;
    session_date: string;
    tipo: string;
    si: number;
    timestamp: string;
}

export interface StabilityMetrics {
    total_incidents: number;
    critical: number;
    moderate: number;
    light: number;
    por_tipo?: Record<string, number>; // Eventos por tipo
    eventos_detallados?: {
        critical: EventDetail[];
        moderate: EventDetail[];
        light: EventDetail[];
    };
}

export interface QualityMetrics {
    indice_promedio: number;
    calificacion: string;
    estrellas: string;
    total_muestras: number;
}

export interface CoverageGapVehicleSummary {
    vehicleId: string;
    gap_seconds: number;
    gap_formatted: string;
}

export interface CompleteSummaryMetadata {
    sesiones_analizadas?: number;
    fecha_calculo?: string;
    coverage_gap_seconds?: number;
    coverage_gap_formatted?: string;
    vehicles_con_gap?: CoverageGapVehicleSummary[];
    [key: string]: unknown;
}

export interface CompleteSummary {
    states: StatesSummary;
    activity: ActivityMetrics;
    stability: StabilityMetrics;
    quality?: QualityMetrics;
    metadata?: CompleteSummaryMetadata;
}

class KPIService {
    /**
     * Obtiene resumen de estados operativos (claves 0-5)
     */
    async getStatesSummary(filters?: KPIFilters): Promise<StatesSummary> {
        try {
            const params = this.buildQueryParams(filters);
            const response = await apiService.get<StatesSummary>(
                `/api/kpis/states${params}`
            );

            if ((response as { success?: boolean }).success !== undefined) {
                // Soportar ApiResponse envolviendo data
                const resp = response as unknown as { success: boolean; data: StatesSummary };
                if (resp.success && resp.data) return resp.data;
            } else {
                // Soportar retorno directo de StatesSummary
                return response as unknown as StatesSummary;
            }

            throw new Error('Invalid response from server');
        } catch (error) {
            logger.error('Error obteniendo resumen de estados', { error });
            return this.getEmptyStatesSummary();
        }
    }

    /**
     * Obtiene métricas de actividad (km, horas, rotativo, salidas)
     */
    async getActivityMetrics(filters?: KPIFilters): Promise<ActivityMetrics> {
        try {
            const params = this.buildQueryParams(filters);
            const response = await apiService.get<ActivityMetrics>(
                `/api/kpis/activity${params}`
            );

            if ((response as { success?: boolean }).success !== undefined) {
                const resp = response as unknown as { success: boolean; data: ActivityMetrics };
                if (resp.success && resp.data) return resp.data;
            } else {
                return response as unknown as ActivityMetrics;
            }

            throw new Error('Invalid response from server');
        } catch (error) {
            logger.error('Error obteniendo métricas de actividad', { error });
            return this.getEmptyActivityMetrics();
        }
    }

    /**
     * Obtiene métricas de estabilidad (incidencias)
     */
    async getStabilityMetrics(filters?: KPIFilters): Promise<StabilityMetrics> {
        try {
            const params = this.buildQueryParams(filters);
            const response = await apiService.get<StabilityMetrics>(
                `/api/kpis/stability${params}`
            );

            if ((response as { success?: boolean }).success !== undefined) {
                const resp = response as unknown as { success: boolean; data: StabilityMetrics };
                if (resp.success && resp.data) return resp.data;
            } else {
                return response as unknown as StabilityMetrics;
            }

            throw new Error('Invalid response from server');
        } catch (error) {
            logger.error('Error obteniendo métricas de estabilidad', { error });
            return this.getEmptyStabilityMetrics();
        }
    }

    /**
     * Obtiene resumen completo con todos los KPIs
     */
    async getCompleteSummary(filters?: KPIFilters): Promise<CompleteSummary> {
        try {
            const params = this.buildQueryParams(filters);
            const response = await apiService.get<CompleteSummary>(
                `/api/kpis/summary${params}`
            );
            const data = this.extractData<CompleteSummary>(response);

            if (data) {
                return data;
            }

            throw new Error('Invalid response from server');
        } catch (error) {
            logger.error('Error obteniendo resumen completo', { error });
            return {
                states: this.getEmptyStatesSummary(),
                activity: this.getEmptyActivityMetrics(),
                stability: this.getEmptyStabilityMetrics(),
                metadata: {
                    coverage_gap_seconds: 0,
                    coverage_gap_formatted: this.formatDuration(0),
                    vehicles_con_gap: []
                }
            };
        }
    }

    /**
     * Obtiene el reporte combinado de geocercas + rotativo + GPS
     */
    async getGeofencesReport(): Promise<GeofencesReport | null> {
        try {
            const response = await apiService.get<GeofencesReport>(`/api/kpis/geofences-report`);
            const data = this.extractData<GeofencesReport>(response);
            if (data && Array.isArray(data.vehicles)) {
                return data;
            }
            return null;
        } catch (error: unknown) {
            logger.error('Error obteniendo reporte de geocercas', { error });

            if (typeof error === 'object' && error !== null) {
                const axiosError = error as {
                    response?: {
                        data?: { candidatePaths?: string[]; error?: string };
                        status?: number;
                    };
                };

                const candidatePaths = axiosError.response?.data?.candidatePaths;
                if (candidatePaths && candidatePaths.length > 0) {
                    throw new Error(
                        `Reporte no disponible. Rutas revisadas: ${candidatePaths.join(', ')}`
                    );
                }
            }

            if (error instanceof Error) {
                throw error;
            }
            throw new Error('Error desconocido obteniendo reporte de geocercas');
        }
    }

    /**
     * Construye query params para los filtros
     */
    private buildQueryParams(f?: KPIFilters): string {
        if (!f) return '';

        const params = new URLSearchParams();

        if (f.from) {
            params.append('from', f.from);
        }

        if (f.to) {
            params.append('to', f.to);
        }

        if (f.vehicleIds && f.vehicleIds.length > 0) {
            f.vehicleIds.forEach((id: string) => {
                params.append('vehicleIds[]', id);
            });
        }

        if (f.force) {
            params.append('force', 'true');
        }

        const queryString = params.toString();
        return queryString ? `?${queryString}` : '';
    }

    /**
     * Retorna estructura vacía de estados
     */
    private getEmptyStatesSummary(): StatesSummary {
        const defaultStates: Array<{ key: number; name: string }> = [
            { key: 0, name: 'Taller' },
            { key: 1, name: 'Operativo en Parque' },
            { key: 2, name: 'Salida en Emergencia' },
            { key: 3, name: 'En Siniestro' },
            { key: 5, name: 'Fuera de Parque sin Rotativo' }
        ];

        const states = defaultStates.map(state => ({
            key: state.key,
            name: state.name,
            duration_seconds: 0,
            duration_formatted: '00:00:00',
            count: 0
        }));

        return {
            states,
            total_time_seconds: 0,
            total_time_formatted: '00:00:00',
            time_outside_station: 0,
            time_outside_formatted: '00:00:00'
        };
    }

    /**
     * Retorna estructura vacía de actividad
     */
    private getEmptyActivityMetrics(): ActivityMetrics {
        return {
            km_total: 0,
            driving_hours: 0,
            driving_hours_formatted: '00:00:00',
            rotativo_on_seconds: 0,
            rotativo_on_percentage: 0,
            rotativo_on_formatted: '00:00:00',
            emergency_departures: 0
        };
    }

    /**
     * Retorna estructura vacía de estabilidad
     */
    private getEmptyStabilityMetrics(): StabilityMetrics {
        return {
            total_incidents: 0,
            critical: 0,
            moderate: 0,
            light: 0
        };
    }

    /**
     * Formatea segundos a formato legible (HH:MM)
     */
    formatDuration(seconds: number): string {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    }

    // ✅ FASE 10.6: Función calculateAverageSpeed eliminada completamente
    // El frontend ahora usa exclusivamente response.average_speed del backend

    /**
     * Normaliza respuestas del apiService extrayendo la propiedad data cuando corresponda
     */
    private extractData<T>(response: unknown): T | null {
        if (!response || typeof response !== 'object') {
            return null;
        }

        const typedResponse = response as { success?: boolean; data?: unknown };

        if (Object.prototype.hasOwnProperty.call(typedResponse, 'success')) {
            if (typedResponse.success) {
                if (typedResponse.data !== undefined) {
                    return this.extractData<T>(typedResponse.data as unknown);
                }
                return null;
            }
            return null;
        }

        return response as T;
    }

    /**
     * Calcula velocidad máxima desde datos GPS (pendiente implementar)
     */
    async getMaxSpeed(): Promise<number> {
        // TODO: Implementar cuando tengamos endpoint de velocidad máxima
        return 0;
    }
}

export const kpiService = new KPIService();

