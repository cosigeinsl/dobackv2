/**
 * Cliente de la API de Pipeline Tracking.
 *
 * Endpoints expuestos por backend/src/routes/processingTracking.ts:
 *   GET  /api/processing-tracking/stats
 *   GET  /api/processing-tracking/health
 *   GET  /api/processing-tracking/events
 *   GET  /api/processing-tracking/files
 *
 * El backend autentica con `authenticate + requireOrg`, así que la org viene
 * del token. No hay que pasarla por query.
 */

import { apiService } from '../services/api';

/* ─── Enums ─── */
export type ProcessingStatus = 'STARTED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';
export type ProcessingFileType = 'CAN' | 'ESTABILIDAD' | 'GPS' | 'ROTATIVO';

/* ─── Metadata ─── */
export interface PhaseTimings {
    ingestion?: number;
    parsing?: number;
    correlation?: number;
    validation?: number;
    result?: number;
}

export interface ProcessingProblem {
    archivo: string;
    error: string;
    tipo: 'INVALIDA_ESTRUCTURA' | 'RECHAZADA_FILTRO_AUTOMATICO';
    startTime?: string;
    endTime?: string;
    durationSeconds?: number;
    filesInvolved?: string[];
    distancia?: number;
    velocidad?: number;
}

export interface StructuredWarning {
    session?: number | null;
    message: string;
    startTime?: string;
    endTime?: string;
    filesInvolved?: string[];
}

export interface ProcessingEstadisticas {
    gpsValido?: number;
    gpsInterpolado?: number;
    gpsSinSenal?: number;
    estabilidadValida?: number;
    rotativoValido?: number;
    totalMediciones?: number;
}

export interface SeverityBreakdown {
    leve: number;
    moderada: number;
    grave: number;
}

export interface IncidentByType {
    type: string;
    severity: string;
    count: number;
}

export interface SpeedViolationsData {
    total: number;
    byRoadType: Record<string, number>;
    avgExcess: number;
    maxExcess: number;
    maxSpeed: number;
}

export interface StabilityEventDetail {
    id: string;
    timestamp: string;
    type: string;
    severity: string;
    speed: number | null;
    lat: number | null;
    lon: number | null;
    rotativoState: number | null;
    turn_direction: string | null;
    lateral_accel: number | null;
    longitudinal_accel: number | null;
    vertical_accel: number | null;
    angular_velocity: number | null;
    details: unknown;
    session_id: string;
}

export interface SpeedViolationDetail {
    id: string;
    timestamp: string;
    speed: number;
    speedLimit: number;
    excess: number;
    violationType: string;
    roadType: string;
    lat: number;
    lon: number;
    rotativoOn: boolean;
    sessionId: string;
}

export interface IncidentsResponse {
    stabilityEvents: StabilityEventDetail[];
    speedViolations: SpeedViolationDetail[];
    pagination: { page: number; limit: number; totalStability: number; totalSpeed: number };
}

export interface CorrelationStats {
    avgTimeDiff?: number;
    maxTimeDiff?: number;
    minTimeDiff?: number;
}

export interface ProcessingMetadata {
    step?: string;
    groupKey?: string;
    userId?: string;
    sessionIds?: string[];
    phaseTimings?: PhaseTimings;
    sesionesCreadas?: number;
    estSessionsCount?: number;
    gpsSessionsCount?: number;
    rotSessionsCount?: number;
    validSessionsCount?: number;
    invalidSessionsCount?: number;
    correlatedSessionsCount?: number;
    problemasCount?: number;
    warningsCount?: number;
    sesionesOmitidas?: number;
    rejectedSessionsCount?: number;
    sesionesRechazadasPorFiltro?: number;
    // Detailed data (v3)
    problemas?: ProcessingProblem[];
    warnings?: string[];
    estadisticas?: ProcessingEstadisticas;
    correlationStats?: CorrelationStats;
    severityBreakdown?: SeverityBreakdown;
    incidentsByType?: IncidentByType[];
    speedViolations?: SpeedViolationsData;
    [key: string]: unknown;
}

/* ─── DTOs ─── */
export interface ProcessingEventDTO {
    id: string;
    fileName: string;
    filePath: string;
    fileType: ProcessingFileType;
    vehicleId: string;
    vehicleName?: string;
    organizationId: string;
    status: ProcessingStatus;
    dataPointsProcessed: number | null;
    processingTime: number | null;
    errorMessage: string | null;
    errorCode: string | null;
    metadata: ProcessingMetadata | null;
    timestamp: string;
}

export interface ProcessingStats {
    totalFiles: number;
    successfulFiles: number;
    failedFiles: number;
    skippedFiles: number;
    totalDataPoints: number;
    averageProcessingTime: number;
    successRate: number;
    errorBreakdown: Record<string, number>;
    topErrors: Array<{ error: string; count: number }>;
    processingTrends?: {
        hourly: Array<{ hour: string; processed: number; failed: number }>;
        daily: Array<{ date: string; processed: number; failed: number }>;
    };
    vehicleStats?: Array<{
        vehicleId: string;
        vehicleName: string;
        filesProcessed: number;
        successRate: number;
        totalDataPoints: number;
    }>;
}

export interface ProcessingHealth {
    status: 'HEALTHY' | 'WARNING' | 'CRITICAL';
    issues: string[];
    recommendations: string[];
    lastProcessedFile?: string;
    averageProcessingTime: number;
    errorRate: number;
    throughput: number;
}

export interface PaginationInfo {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface PaginatedEventsResponse {
    data: ProcessingEventDTO[];
    pagination: PaginationInfo;
}

/* ─── Filter params ─── */
export interface DashboardFilters {
    startDate?: string;
    endDate?: string;
    vehicleId?: string;
    status?: ProcessingStatus;
    fileType?: ProcessingFileType;
}

/* ─── API client ─── */

function buildParams(filters?: DashboardFilters, extra?: Record<string, string>): Record<string, string> {
    const params: Record<string, string> = {};
    if (filters?.startDate) params.startDate = filters.startDate;
    if (filters?.endDate) params.endDate = filters.endDate;
    if (filters?.vehicleId) params.vehicleId = filters.vehicleId;
    if (filters?.status) params.status = filters.status;
    if (filters?.fileType) params.fileType = filters.fileType;
    if (extra) Object.assign(params, extra);
    return params;
}

export const processingTrackingApi = {
    getStats: (filters?: DashboardFilters) =>
        apiService.get<ProcessingStats>('/api/processing-tracking/stats', {
            params: buildParams(filters)
        }),

    getHealth: (filters?: DashboardFilters) =>
        apiService.get<ProcessingHealth>('/api/processing-tracking/health', {
            params: buildParams(filters)
        }),

    getEvents: (filters?: DashboardFilters, page: number = 1, limit: number = 25) =>
        apiService.get<PaginatedEventsResponse>('/api/processing-tracking/events', {
            params: buildParams(filters, { page: String(page), limit: String(limit) })
        }),

    /** @deprecated Use getEvents with pagination */
    getRecentEvents: (limit: number = 50) =>
        apiService.get<ProcessingEventDTO[]>('/api/processing-tracking/events', {
            params: { limit: String(limit) }
        }),

    getFiles: () =>
        apiService.get<unknown>('/api/processing-tracking/files'),

    getIncidents: (sessionIds: string[], options?: { severity?: string; type?: string; page?: number; limit?: number }) =>
        apiService.get<IncidentsResponse>('/api/processing-tracking/incidents', {
            params: {
                sessionIds: sessionIds.join(','),
                ...(options?.severity && { severity: options.severity }),
                ...(options?.type && { type: options.type }),
                ...(options?.page && { page: String(options.page) }),
                ...(options?.limit && { limit: String(options.limit) })
            }
        }),

    /** Reprocesar un archivo fallido */
    reprocessFile: (fileId: string) =>
        apiService.post<{ success: boolean; message: string }>(`/api/processing-tracking/files/${fileId}/reprocess`, {}),

    /** Obtiene tendencias semanales */
    getWeeklyTrends: (weeks?: number) =>
        apiService.get<Array<{ week: string; startDate: string; endDate: string; processed: number; failed: number; successRate: number }>>('/api/processing-tracking/historical/weekly', {
            params: weeks ? { weeks: String(weeks) } : {}
        }),

    /** Obtiene tendencias mensuales */
    getMonthlyTrends: (year?: number) =>
        apiService.get<Array<{ month: string; monthNum: number; processed: number; failed: number; successRate: number }>>('/api/processing-tracking/historical/monthly', {
            params: year ? { year: String(year) } : {}
        }),

    /** Obtiene comparación año contra año */
    getYearOverYearComparison: (year1?: number, year2?: number) =>
        apiService.get<{
            year1: { year: number; total: number; successRate: number; avgProcessingTime: number };
            year2: { year: number; total: number; successRate: number; avgProcessingTime: number };
            comparison: { processedChange: number; successRateChange: number };
        }>('/api/processing-tracking/historical/yoy', {
            params: {
                ...(year1 && { year1: String(year1) }),
                ...(year2 && { year2: String(year2) })
            }
        }),

    /** Obtiene datos crudos de una sesión (GPS, Estabilidad, Rotativo) */
    getSessionRawData: (sessionId: string) =>
        apiService.get<{
            session: { id: string; vehicleId: string; startTime: string; endTime: string };
            gps: { total: number; points: Array<{ id: string; timestamp: string; latitude: number; longitude: number; speed: number; satellites: number; quality: string | null }> };
            estabilidad: { total: number; events: Array<{ id: string; timestamp: string; type: string; severity: string; speed: number; lat: number | null; lon: number | null; lateral_accel: number | null; longitudinal_accel: number | null; vertical_accel: number | null; rotativoState: number | null }> };
            rotativo: { total: number; points: Array<{ id: string; timestamp: string; state: string; key: number | null }> };
        }>('/api/processing-tracking/session-raw-data', {
            params: { sessionId }
        })
};
