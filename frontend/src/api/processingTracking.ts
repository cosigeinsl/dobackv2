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

export type ProcessingStatus = 'STARTED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';
export type ProcessingFileType = 'CAN' | 'ESTABILIDAD' | 'GPS' | 'ROTATIVO';

export interface ProcessingEventDTO {
    id: string;
    fileName: string;
    filePath: string;
    fileType: ProcessingFileType;
    vehicleId: string;
    organizationId: string;
    status: ProcessingStatus;
    dataPointsProcessed: number | null;
    processingTime: number | null;
    errorMessage: string | null;
    errorCode: string | null;
    metadata: Record<string, unknown> | null;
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

// apiService.get<T> ya unwrap el envelope axios y retorna ApiResponse<T> = { success, data, ... }
// El caller hace .data para llegar al shape concreto.

export const processingTrackingApi = {
    getStats: (params?: { startDate?: string; endDate?: string }) =>
        apiService.get<ProcessingStats>('/api/processing-tracking/stats', { params }),

    getHealth: () =>
        apiService.get<ProcessingHealth>('/api/processing-tracking/health'),

    getRecentEvents: (limit: number = 50) =>
        apiService.get<ProcessingEventDTO[]>('/api/processing-tracking/events', {
            params: { limit: String(limit) }
        }),

    getFiles: () =>
        apiService.get<unknown>('/api/processing-tracking/files')
};
