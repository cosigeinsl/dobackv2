/**
 * Report API Service v2
 *
 * Cliente frontend para los endpoints del PDF Engine v2.
 * Reemplaza gradualmente pdfExportService.ts y enhancedPdfExportService.ts.
 *
 * Todas las llamadas van al backend — NO se genera PDF en el navegador.
 *
 * Uso:
 *   import { reportApi } from '@/services/reportApiService';
 *
 *   const result = await reportApi.generateSessionPDF(sessionId);
 *   if (result.success) {
 *     reportApi.downloadPDF(result.data.downloadUrl, result.data.fileName);
 *   }
 */

import { apiService } from './api';
import { logger } from '../utils/logger';

// ────────────────────────────────────────
// Types
// ────────────────────────────────────────

export interface ReportGenerationResult {
    success: boolean;
    data?: {
        fileName: string;
        downloadUrl: string;
        size: string;
        sizeBytes: number;
        generatedAt: string;
        type: string;
    };
    error?: string;
}

export interface ReportDateRange {
    from: string;  // ISO date string "2025-01-01"
    to: string;    // ISO date string "2025-01-31"
}

export interface SessionReportOptions {
    includeMetrics?: boolean;
    includeMap?: boolean;
    includeCharts?: boolean;
    includeStabilityEvents?: boolean;
    includeSpeedViolations?: boolean;
    includeGeofenceEvents?: boolean;
    includeOperational?: boolean;
    includeRecommendations?: boolean;
}

export interface ComparisonReportOptions {
    sessionIdA: string;
    sessionIdB: string;
    includeMetrics?: boolean;
    includeDualMap?: boolean;
    includeCharts?: boolean;
    includeStabilityEvents?: boolean;
    includeSpeedViolations?: boolean;
    includeGeofenceEvents?: boolean;
    includeOperational?: boolean;
    includeRecommendations?: boolean;
}

export interface MultiSessionReportOptions {
    dateRange?: ReportDateRange;
    vehicleIds?: string[];
    includeCharts?: boolean;
    includeMap?: boolean;
    includeDetails?: boolean;
    includeEvents?: boolean;
    includeKPIs?: boolean;
    includeRecommendations?: boolean;
    includeVehicleRanking?: boolean;
}

export interface EventsReportOptions extends MultiSessionReportOptions {
    category?: 'stability' | 'speed' | 'geofence';
    severity?: 'GRAVE' | 'MODERADA' | 'LEVE';
}

export interface BlackSpotsReportOptions extends MultiSessionReportOptions {
    minEventCount?: number;
}

// ────────────────────────────────────────
// API Service
// ────────────────────────────────────────

const API_V2_PREFIX = '/api/v2/reports';

class ReportApiService {
    /**
     * Genera informe PDF de una sesión individual.
     */
    async generateSessionPDF(
        sessionId: string,
        options: SessionReportOptions = {}
    ): Promise<ReportGenerationResult> {
        try {
            logger.info('ReportApiService: generating session PDF', { sessionId });

            const response = await apiService.post(
                `${API_V2_PREFIX}/session/${sessionId}/pdf`,
                options
            );

            return this.parseResponse(response);
        } catch (error) {
            return this.handleError('session', error);
        }
    }

    /**
     * Genera informe comparativo de dos sesiones.
     */
    async generateComparisonPDF(
        options: ComparisonReportOptions
    ): Promise<ReportGenerationResult> {
        try {
            logger.info('ReportApiService: generating comparison PDF', {
                sessionIdA: options.sessionIdA,
                sessionIdB: options.sessionIdB,
            });

            const response = await apiService.post(
                `${API_V2_PREFIX}/comparison/pdf`,
                options
            );

            return this.parseResponse(response);
        } catch (error) {
            return this.handleError('comparison', error);
        }
    }

    /**
     * Genera informe de panel de control.
     */
    async generateDashboardPDF(
        options: MultiSessionReportOptions = {}
    ): Promise<ReportGenerationResult> {
        try {
            logger.info('ReportApiService: generating dashboard PDF');

            const body = this.buildBody(options);
            const response = await apiService.post(
                `${API_V2_PREFIX}/dashboard/pdf`,
                body
            );

            return this.parseResponse(response);
        } catch (error) {
            return this.handleError('dashboard', error);
        }
    }

    /**
     * Genera informe de análisis de velocidad.
     */
    async generateSpeedPDF(
        options: MultiSessionReportOptions = {}
    ): Promise<ReportGenerationResult> {
        try {
            logger.info('ReportApiService: generating speed analysis PDF');

            const body = this.buildBody(options);
            const response = await apiService.post(
                `${API_V2_PREFIX}/speed/pdf`,
                body
            );

            return this.parseResponse(response);
        } catch (error) {
            return this.handleError('speed', error);
        }
    }

    /**
     * Genera informe de puntos negros.
     */
    async generateBlackSpotsPDF(
        options: BlackSpotsReportOptions = {}
    ): Promise<ReportGenerationResult> {
        try {
            logger.info('ReportApiService: generating blackspots PDF');

            const body = {
                ...this.buildBody(options),
                minEventCount: options.minEventCount,
            };
            const response = await apiService.post(
                `${API_V2_PREFIX}/blackspots/pdf`,
                body
            );

            return this.parseResponse(response);
        } catch (error) {
            return this.handleError('blackspots', error);
        }
    }

    /**
     * Genera informe de KPIs.
     */
    async generateKPIsPDF(
        options: MultiSessionReportOptions = {}
    ): Promise<ReportGenerationResult> {
        try {
            logger.info('ReportApiService: generating KPIs PDF');

            const body = this.buildBody(options);
            const response = await apiService.post(
                `${API_V2_PREFIX}/kpis/pdf`,
                body
            );

            return this.parseResponse(response);
        } catch (error) {
            return this.handleError('kpis', error);
        }
    }

    /**
     * Genera informe de eventos.
     */
    async generateEventsPDF(
        options: EventsReportOptions = {}
    ): Promise<ReportGenerationResult> {
        try {
            logger.info('ReportApiService: generating events PDF');

            const body = {
                ...this.buildBody(options),
                category: options.category,
                severity: options.severity,
            };
            const response = await apiService.post(
                `${API_V2_PREFIX}/events/pdf`,
                body
            );

            return this.parseResponse(response);
        } catch (error) {
            return this.handleError('events', error);
        }
    }

    /**
     * Descarga un PDF generado y lo abre/guarda en el navegador.
     */
    async downloadPDF(downloadUrl: string, fileName?: string): Promise<void> {
        try {
            const response = await apiService.getBlob(downloadUrl);
            if (!response.ok) {
                throw new Error(`No se pudo descargar el PDF (status ${response.status})`);
            }

            const objectUrl = window.URL.createObjectURL(response.blob);
            const link = document.createElement('a');
            link.href = objectUrl;
            link.download = fileName ?? 'report.pdf';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(objectUrl);

            logger.info('ReportApiService: authenticated download completed', { fileName });
        } catch (error) {
            logger.error('ReportApiService: download failed', { error });
            throw error;
        }
    }

    /**
     * Genera y descarga automáticamente un PDF.
     * Convenience method: genera + descarga en un solo paso.
     */
    async generateAndDownload(
        type: 'session' | 'comparison' | 'dashboard' | 'speed' | 'blackspots' | 'kpis' | 'events',
        options: any
    ): Promise<ReportGenerationResult> {
        let result: ReportGenerationResult;

        switch (type) {
            case 'session':
                result = await this.generateSessionPDF(options.sessionId, options);
                break;
            case 'comparison':
                result = await this.generateComparisonPDF(options);
                break;
            case 'dashboard':
                result = await this.generateDashboardPDF(options);
                break;
            case 'speed':
                result = await this.generateSpeedPDF(options);
                break;
            case 'blackspots':
                result = await this.generateBlackSpotsPDF(options);
                break;
            case 'kpis':
                result = await this.generateKPIsPDF(options);
                break;
            case 'events':
                result = await this.generateEventsPDF(options);
                break;
            default:
                return { success: false, error: `Tipo de informe desconocido: ${type}` };
        }

        if (result.success && result.data) {
            await this.downloadPDF(result.data.downloadUrl, result.data.fileName);
        }

        return result;
    }

    // ── Private helpers ──

    private buildBody(options: MultiSessionReportOptions): Record<string, any> {
        const body: Record<string, any> = {};

        if (options.dateRange) {
            body.from = options.dateRange.from;
            body.to = options.dateRange.to;
        }

        if (options.vehicleIds?.length) {
            body.vehicleIds = options.vehicleIds;
        }

        // Pass through all boolean options
        if (options.includeCharts !== undefined) body.includeCharts = options.includeCharts;
        if (options.includeMap !== undefined) body.includeMap = options.includeMap;
        if (options.includeDetails !== undefined) body.includeDetails = options.includeDetails;
        if (options.includeEvents !== undefined) body.includeEvents = options.includeEvents;
        if (options.includeKPIs !== undefined) body.includeKPIs = options.includeKPIs;
        if (options.includeRecommendations !== undefined) body.includeRecommendations = options.includeRecommendations;
        if (options.includeVehicleRanking !== undefined) body.includeVehicleRanking = options.includeVehicleRanking;

        return body;
    }

    private parseResponse(response: any): ReportGenerationResult {
        if (response?.success && response?.data) {
            return {
                success: true,
                data: response.data,
            };
        }

        return {
            success: false,
            error: response?.error ?? 'Error desconocido al generar el informe',
        };
    }

    private handleError(type: string, error: unknown): ReportGenerationResult {
        const message = error instanceof Error ? error.message : String(error);
        logger.error(`ReportApiService: ${type} PDF generation failed`, { error: message });

        return {
            success: false,
            error: `Error al generar el informe de ${type}: ${message}`,
        };
    }
}

// ── Singleton export ──
export const reportApi = new ReportApiService();
