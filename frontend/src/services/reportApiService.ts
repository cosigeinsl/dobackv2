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
import { REPORTS_ENDPOINTS } from '../config/api';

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
                REPORTS_ENDPOINTS.V2_SESSION_PDF(sessionId),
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
                REPORTS_ENDPOINTS.V2_COMPARISON_PDF,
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
                REPORTS_ENDPOINTS.V2_DASHBOARD_PDF,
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
                REPORTS_ENDPOINTS.V2_SPEED_PDF,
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
                REPORTS_ENDPOINTS.V2_BLACKSPOTS_PDF,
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
                REPORTS_ENDPOINTS.V2_KPIS_PDF,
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
                REPORTS_ENDPOINTS.V2_EVENTS_PDF,
                body
            );

            return this.parseResponse(response);
        } catch (error) {
            return this.handleError('events', error);
        }
    }

    /**
     * Genera informe organizacional de vehículos con incidencias.
     */
    async generateOrgVehiclesPDF(
        report: { from: string; to: string; vehicles: unknown[] },
        organizationName?: string
    ): Promise<ReportGenerationResult> {
        try {
            logger.info('ReportApiService: generating org vehicles PDF', {
                vehicleCount: report.vehicles.length,
            });

            const response = await apiService.post(
                REPORTS_ENDPOINTS.V2_ORG_VEHICLES_PDF,
                { report, organizationName }
            );

            return this.parseResponse(response);
        } catch (error) {
            return this.handleError('org-vehicles', error);
        }
    }

    /**
     * Genera fichas individuales por vehículo.
     */
    async generateVehicleFichasPDF(
        options: {
            from: string;
            to: string;
            vehicles: unknown[];
            organizationName?: string;
            severityFilter?: 'all' | 'moderada_grave' | 'grave';
            includeStabilityDetails?: boolean;
            includeSpeedDetails?: boolean;
        }
    ): Promise<ReportGenerationResult> {
        try {
            logger.info('ReportApiService: generating vehicle fichas PDF', {
                vehicleCount: options.vehicles.length,
            });

            const response = await apiService.post(
                REPORTS_ENDPOINTS.V2_VEHICLE_FICHAS_PDF,
                options
            );

            return this.parseResponse(response);
        } catch (error) {
            return this.handleError('vehicle-fichas', error);
        }
    }

    /**
     * Descarga un PDF generado y lo abre/guarda en el navegador.
     */
    downloadPDF(downloadUrl: string, fileName?: string): void {
        try {
            // Build full URL if relative
            const baseUrl = window.location.origin;
            const fullUrl = downloadUrl.startsWith('http')
                ? downloadUrl
                : `${baseUrl}${downloadUrl}`;

            // Create hidden anchor and trigger download
            const link = document.createElement('a');
            link.href = fullUrl;
            link.download = fileName ?? 'report.pdf';
            link.target = '_blank';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            logger.info('ReportApiService: download triggered', { fileName });
        } catch (error) {
            logger.error('ReportApiService: download failed', { error });
        }
    }

    /**
     * Genera y descarga automáticamente un PDF.
     * Convenience method: genera + descarga en un solo paso.
     */
    async generateAndDownload(
        type: 'session' | 'comparison' | 'dashboard' | 'speed' | 'blackspots' | 'kpis' | 'events' | 'org-vehicles' | 'vehicle-fichas',
        options: (SessionReportOptions & { sessionId: string }) | ComparisonReportOptions | MultiSessionReportOptions | BlackSpotsReportOptions | EventsReportOptions | Record<string, unknown>
    ): Promise<ReportGenerationResult> {
        let result: ReportGenerationResult;

        switch (type) {
            case 'session': {
                const o = options as SessionReportOptions & { sessionId: string };
                result = await this.generateSessionPDF(o.sessionId, o);
                break;
            }
            case 'comparison':
                result = await this.generateComparisonPDF(options as ComparisonReportOptions);
                break;
            case 'dashboard':
                result = await this.generateDashboardPDF(options as MultiSessionReportOptions);
                break;
            case 'speed':
                result = await this.generateSpeedPDF(options as MultiSessionReportOptions);
                break;
            case 'blackspots':
                result = await this.generateBlackSpotsPDF(options as BlackSpotsReportOptions);
                break;
            case 'kpis':
                result = await this.generateKPIsPDF(options as MultiSessionReportOptions);
                break;
            case 'events':
                result = await this.generateEventsPDF(options as EventsReportOptions);
                break;
            case 'org-vehicles': {
                const ov = options as { report: { from: string; to: string; vehicles: unknown[] }; organizationName?: string };
                result = await this.generateOrgVehiclesPDF(ov.report, ov.organizationName);
                break;
            }
            case 'vehicle-fichas':
                result = await this.generateVehicleFichasPDF(options as Parameters<typeof this.generateVehicleFichasPDF>[0]);
                break;
            default:
                return { success: false, error: `Tipo de informe desconocido: ${type}` };
        }

        if (result.success && result.data) {
            this.downloadPDF(result.data.downloadUrl, result.data.fileName);
        }

        return result;
    }

    // ── Private helpers ──

    private buildBody(options: MultiSessionReportOptions): Record<string, unknown> {
        const body: Record<string, unknown> = {};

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

    private parseResponse(response: unknown): ReportGenerationResult {
        const r = response as { success?: boolean; data?: ReportGenerationResult['data']; error?: string } | null;
        if (r?.success && r?.data) {
            return {
                success: true,
                data: r.data,
            };
        }

        return {
            success: false,
            error: r?.error ?? 'Error desconocido al generar el informe',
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
