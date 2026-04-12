/**
 * PDF Engine — Controller v2
 *
 * Controlador para los nuevos endpoints de generación de PDF.
 * Usa la arquitectura del pdfEngine (layout engine + renderers + data collector).
 *
 * Reemplaza progresivamente PDFExportController + FormacionReportService.
 */

import { Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { logger } from '../utils/logger';
import { sendSuccess, sendError } from '../utils/apiResponse';

import {
    SessionReport,
    ComparatorReport,
    DashboardReport,
    SpeedAnalysisReport,
    BlackSpotsReport,
    KPIsReport,
    EventsReport,
    OrgVehiclesReport,
    VehicleFichaReport,
    GeocodingService,
} from '../pdfEngine';

import type {
    OrgVehiclesReportConfig,
    VehicleFichaReportConfig,
} from '../pdfEngine';

import type {
    SessionReportConfig,
    ComparatorReportConfig,
    DashboardReportConfig,
    SpeedAnalysisReportConfig,
    BlackSpotsReportConfig,
    KPIsReportConfig,
    EventsReportConfig,
} from '../pdfEngine';

// ────────────────────────────────────────
// Helpers
// ────────────────────────────────────────

function getOrganizationId(req: Request): string {
    return req.orgId ?? '';
}

function parseDateRange(body: { from?: string; to?: string }): { start: Date; end: Date } {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    return {
        start: body.from ? new Date(body.from) : thirtyDaysAgo,
        end: body.to ? new Date(body.to) : now,
    };
}

function formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ────────────────────────────────────────
// Controller
// ────────────────────────────────────────

export class PDFEngineController {
    /**
     * POST /api/v2/reports/session/:id/pdf
     * Genera informe PDF de una sesión individual.
     */
    static async generateSessionPDF(req: Request, res: Response) {
        try {
            const organizationId = getOrganizationId(req);
            const sessionId = req.params.id;

            if (!sessionId) {
                return sendError(res, 'Se requiere el ID de sesión', 400, 'VALIDATION_ERROR');
            }

            logger.info('PDFEngineController: generating session PDF', { sessionId, organizationId });

            // Init geocoding service
            const backendUrl = `${req.protocol}://${req.get('host')}`;
            GeocodingService.init(backendUrl);

            const config: SessionReportConfig = {
                sessionId,
                organizationId,
                options: {
                    includeMetrics: req.body.includeMetrics !== false,
                    includeMap: req.body.includeMap !== false,
                    includeCharts: req.body.includeCharts !== false,
                    includeStabilityEvents: req.body.includeStabilityEvents !== false,
                    includeSpeedViolations: req.body.includeSpeedViolations !== false,
                    includeGeofenceEvents: req.body.includeGeofenceEvents !== false,
                    includeOperational: req.body.includeOperational !== false,
                    includeRecommendations: req.body.includeRecommendations !== false,
                },
            };

            const result = await SessionReport.generate(config);

            sendSuccess(res, {
                fileName: path.basename(result.filePath),
                downloadUrl: result.downloadUrl,
                size: formatFileSize(result.size),
                sizeBytes: result.size,
                generatedAt: new Date().toISOString(),
                type: 'session',
            });
        } catch (error) {
            logger.error('PDFEngineController: session PDF failed', {
                error: error instanceof Error ? error.message : String(error),
                sessionId: req.params.id,
            });
            sendError(res, 'Error al generar el PDF de sesión', 500, 'PDF_GENERATION_ERROR');
        }
    }

    /**
     * POST /api/v2/reports/comparison/pdf
     * Genera informe comparativo de dos sesiones.
     */
    static async generateComparisonPDF(req: Request, res: Response) {
        try {
            const organizationId = getOrganizationId(req);
            const { sessionIdA, sessionIdB } = req.body;

            if (!sessionIdA || !sessionIdB) {
                return sendError(res, 'Se requieren sessionIdA y sessionIdB', 400, 'VALIDATION_ERROR');
            }

            logger.info('PDFEngineController: generating comparison PDF', { sessionIdA, sessionIdB, organizationId });

            const backendUrl = `${req.protocol}://${req.get('host')}`;
            GeocodingService.init(backendUrl);

            const config: ComparatorReportConfig = {
                sessionIdA,
                sessionIdB,
                organizationId,
                options: {
                    includeMetrics: req.body.includeMetrics !== false,
                    includeDualMap: req.body.includeDualMap !== false,
                    includeCharts: req.body.includeCharts !== false,
                    includeStabilityEvents: req.body.includeStabilityEvents !== false,
                    includeSpeedViolations: req.body.includeSpeedViolations !== false,
                    includeGeofenceEvents: req.body.includeGeofenceEvents !== false,
                    includeOperational: req.body.includeOperational !== false,
                    includeRecommendations: req.body.includeRecommendations !== false,
                },
            };

            const result = await ComparatorReport.generate(config);

            sendSuccess(res, {
                fileName: path.basename(result.filePath),
                downloadUrl: result.downloadUrl,
                size: formatFileSize(result.size),
                sizeBytes: result.size,
                generatedAt: new Date().toISOString(),
                type: 'comparison',
            });
        } catch (error) {
            logger.error('PDFEngineController: comparison PDF failed', {
                error: error instanceof Error ? error.message : String(error),
            });
            sendError(res, 'Error al generar el PDF comparativo', 500, 'PDF_GENERATION_ERROR');
        }
    }

    /**
     * POST /api/v2/reports/dashboard/pdf
     * Genera informe de dashboard / panel de control.
     */
    static async generateDashboardPDF(req: Request, res: Response) {
        try {
            const organizationId = getOrganizationId(req);
            const dateRange = parseDateRange(req.body);

            logger.info('PDFEngineController: generating dashboard PDF', {
                organizationId, dateRange,
            });

            const backendUrl = `${req.protocol}://${req.get('host')}`;
            GeocodingService.init(backendUrl);

            const config: DashboardReportConfig = {
                organizationId,
                dateRange,
                vehicleIds: req.body.vehicleIds,
                options: {
                    includeKPIs: req.body.includeKPIs !== false,
                    includeCharts: req.body.includeCharts !== false,
                    includeMap: req.body.includeMap !== false,
                    includeEvents: req.body.includeEvents !== false,
                    includeRecommendations: req.body.includeRecommendations !== false,
                },
            };

            const result = await DashboardReport.generate(config);

            sendSuccess(res, {
                fileName: path.basename(result.filePath),
                downloadUrl: result.downloadUrl,
                size: formatFileSize(result.size),
                sizeBytes: result.size,
                generatedAt: new Date().toISOString(),
                type: 'dashboard',
            });
        } catch (error) {
            logger.error('PDFEngineController: dashboard PDF failed', {
                error: error instanceof Error ? error.message : String(error),
            });
            sendError(res, 'Error al generar el PDF del dashboard', 500, 'PDF_GENERATION_ERROR');
        }
    }

    /**
     * POST /api/v2/reports/speed/pdf
     * Genera informe de análisis de velocidad.
     */
    static async generateSpeedPDF(req: Request, res: Response) {
        try {
            const organizationId = getOrganizationId(req);
            const dateRange = parseDateRange(req.body);

            logger.info('PDFEngineController: generating speed analysis PDF', {
                organizationId, dateRange,
            });

            const backendUrl = `${req.protocol}://${req.get('host')}`;
            GeocodingService.init(backendUrl);

            const config: SpeedAnalysisReportConfig = {
                organizationId,
                dateRange,
                vehicleIds: req.body.vehicleIds,
                options: {
                    includeCharts: req.body.includeCharts !== false,
                    includeMap: req.body.includeMap !== false,
                    includeDetails: req.body.includeDetails !== false,
                    includeRecommendations: req.body.includeRecommendations !== false,
                },
            };

            const result = await SpeedAnalysisReport.generate(config);

            sendSuccess(res, {
                fileName: path.basename(result.filePath),
                downloadUrl: result.downloadUrl,
                size: formatFileSize(result.size),
                sizeBytes: result.size,
                generatedAt: new Date().toISOString(),
                type: 'speed-analysis',
            });
        } catch (error) {
            logger.error('PDFEngineController: speed PDF failed', {
                error: error instanceof Error ? error.message : String(error),
            });
            sendError(res, 'Error al generar el PDF de velocidad', 500, 'PDF_GENERATION_ERROR');
        }
    }

    /**
     * POST /api/v2/reports/blackspots/pdf
     * Genera informe de puntos negros.
     */
    static async generateBlackSpotsPDF(req: Request, res: Response) {
        try {
            const organizationId = getOrganizationId(req);
            const dateRange = parseDateRange(req.body);

            logger.info('PDFEngineController: generating blackspots PDF', {
                organizationId, dateRange,
            });

            const backendUrl = `${req.protocol}://${req.get('host')}`;
            GeocodingService.init(backendUrl);

            const config: BlackSpotsReportConfig = {
                organizationId,
                dateRange,
                vehicleIds: req.body.vehicleIds,
                minEventCount: req.body.minEventCount ?? 3,
                options: {
                    includeMap: req.body.includeMap !== false,
                    includeDetails: req.body.includeDetails !== false,
                    includeRecommendations: req.body.includeRecommendations !== false,
                },
            };

            const result = await BlackSpotsReport.generate(config);

            sendSuccess(res, {
                fileName: path.basename(result.filePath),
                downloadUrl: result.downloadUrl,
                size: formatFileSize(result.size),
                sizeBytes: result.size,
                generatedAt: new Date().toISOString(),
                type: 'blackspots',
            });
        } catch (error) {
            logger.error('PDFEngineController: blackspots PDF failed', {
                error: error instanceof Error ? error.message : String(error),
            });
            sendError(res, 'Error al generar el PDF de puntos negros', 500, 'PDF_GENERATION_ERROR');
        }
    }

    /**
     * POST /api/v2/reports/kpis/pdf
     * Genera informe de KPIs.
     */
    static async generateKPIsPDF(req: Request, res: Response) {
        try {
            const organizationId = getOrganizationId(req);
            const dateRange = parseDateRange(req.body);

            logger.info('PDFEngineController: generating KPIs PDF', {
                organizationId, dateRange,
            });

            const config: KPIsReportConfig = {
                organizationId,
                dateRange,
                vehicleIds: req.body.vehicleIds,
                options: {
                    includeCharts: req.body.includeCharts !== false,
                    includeVehicleRanking: req.body.includeVehicleRanking !== false,
                    includeRecommendations: req.body.includeRecommendations !== false,
                },
            };

            const result = await KPIsReport.generate(config);

            sendSuccess(res, {
                fileName: path.basename(result.filePath),
                downloadUrl: result.downloadUrl,
                size: formatFileSize(result.size),
                sizeBytes: result.size,
                generatedAt: new Date().toISOString(),
                type: 'kpis',
            });
        } catch (error) {
            logger.error('PDFEngineController: KPIs PDF failed', {
                error: error instanceof Error ? error.message : String(error),
            });
            sendError(res, 'Error al generar el PDF de KPIs', 500, 'PDF_GENERATION_ERROR');
        }
    }

    /**
     * POST /api/v2/reports/events/pdf
     * Genera informe de eventos.
     */
    static async generateEventsPDF(req: Request, res: Response) {
        try {
            const organizationId = getOrganizationId(req);
            const dateRange = parseDateRange(req.body);

            logger.info('PDFEngineController: generating events PDF', {
                organizationId, dateRange,
            });

            const backendUrl = `${req.protocol}://${req.get('host')}`;
            GeocodingService.init(backendUrl);

            const config: EventsReportConfig = {
                organizationId,
                dateRange,
                vehicleIds: req.body.vehicleIds,
                category: req.body.category,
                severity: req.body.severity,
                options: {
                    includeCharts: req.body.includeCharts !== false,
                    includeMap: req.body.includeMap !== false,
                    includeDetails: req.body.includeDetails !== false,
                    includeRecommendations: req.body.includeRecommendations !== false,
                },
            };

            const result = await EventsReport.generate(config);

            sendSuccess(res, {
                fileName: path.basename(result.filePath),
                downloadUrl: result.downloadUrl,
                size: formatFileSize(result.size),
                sizeBytes: result.size,
                generatedAt: new Date().toISOString(),
                type: 'events',
            });
        } catch (error) {
            logger.error('PDFEngineController: events PDF failed', {
                error: error instanceof Error ? error.message : String(error),
            });
            sendError(res, 'Error al generar el PDF de eventos', 500, 'PDF_GENERATION_ERROR');
        }
    }

    /**
     * GET /api/v2/reports/download/:filename
     * Descarga un PDF generado.
     */
    static async downloadPDF(req: Request, res: Response) {
        try {
            const { filename } = req.params;

            // Path traversal protection
            if (!filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
                return sendError(res, 'Nombre de archivo inválido', 400, 'VALIDATION_ERROR');
            }

            // Only allow PDF files
            if (!filename.endsWith('.pdf')) {
                return sendError(res, 'Solo se permiten archivos PDF', 400, 'VALIDATION_ERROR');
            }

            const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
            const filePath = path.join(reportsDir, filename);

            if (!fs.existsSync(filePath)) {
                return sendError(res, 'Archivo no encontrado', 404, 'NOT_FOUND');
            }

            const stat = fs.statSync(filePath);

            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
            res.setHeader('Content-Length', stat.size);
            res.setHeader('Cache-Control', 'private, max-age=3600');

            const fileStream = fs.createReadStream(filePath);
            fileStream.pipe(res);
        } catch (error) {
            logger.error('PDFEngineController: download failed', {
                error: error instanceof Error ? error.message : String(error),
                filename: req.params.filename,
            });
            sendError(res, 'Error al descargar el archivo', 500, 'DOWNLOAD_ERROR');
        }
    }

    /**
     * POST /api/v2/reports/org-vehicles/pdf
     * Genera informe organizacional de vehículos con incidencias.
     */
    static async generateOrgVehiclesPDF(req: Request, res: Response) {
        try {
            const { report, organizationName } = req.body;

            if (!report?.vehicles || !Array.isArray(report.vehicles)) {
                return sendError(res, 'Se requiere report.vehicles (array)', 400, 'VALIDATION_ERROR');
            }

            logger.info('PDFEngineController: generating org vehicles PDF', {
                vehicleCount: report.vehicles.length,
            });

            const config: OrgVehiclesReportConfig = {
                report: {
                    from: report.from ?? '',
                    to: report.to ?? '',
                    vehicles: report.vehicles,
                },
                organizationName,
            };

            const result = await OrgVehiclesReport.generate(config);

            sendSuccess(res, {
                fileName: path.basename(result.filePath),
                downloadUrl: result.downloadUrl,
                size: formatFileSize(result.size),
                sizeBytes: result.size,
                generatedAt: new Date().toISOString(),
                type: 'org-vehicles',
            });
        } catch (error) {
            logger.error('PDFEngineController: org vehicles PDF failed', {
                error: error instanceof Error ? error.message : String(error),
            });
            sendError(res, 'Error al generar el PDF de vehículos', 500, 'PDF_GENERATION_ERROR');
        }
    }

    /**
     * POST /api/v2/reports/vehicle-fichas/pdf
     * Genera fichas individuales por vehículo.
     */
    static async generateVehicleFichasPDF(req: Request, res: Response) {
        try {
            const { from, to, vehicles, organizationName, severityFilter, includeStabilityDetails, includeSpeedDetails } = req.body;

            if (!vehicles || !Array.isArray(vehicles)) {
                return sendError(res, 'Se requiere vehicles (array)', 400, 'VALIDATION_ERROR');
            }

            logger.info('PDFEngineController: generating vehicle fichas PDF', {
                vehicleCount: vehicles.length,
                from,
                to,
            });

            const config: VehicleFichaReportConfig = {
                from: from ?? '',
                to: to ?? '',
                vehicles,
                organizationName,
                severityFilter,
                includeStabilityDetails,
                includeSpeedDetails,
            };

            const result = await VehicleFichaReport.generate(config);

            sendSuccess(res, {
                fileName: path.basename(result.filePath),
                downloadUrl: result.downloadUrl,
                size: formatFileSize(result.size),
                sizeBytes: result.size,
                generatedAt: new Date().toISOString(),
                type: 'vehicle-fichas',
            });
        } catch (error) {
            logger.error('PDFEngineController: vehicle fichas PDF failed', {
                error: error instanceof Error ? error.message : String(error),
            });
            sendError(res, 'Error al generar las fichas de vehículos', 500, 'PDF_GENERATION_ERROR');
        }
    }
}
