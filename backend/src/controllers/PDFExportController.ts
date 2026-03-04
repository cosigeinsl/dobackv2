import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { prisma } from '../lib/prisma';
import { kpiCalculator } from '../services/kpiCalculator';
import { PDFExportService } from '../services/PDFExportService';
import { generateOrgVehiclesIncidentsReport } from '../services/OrgVehiclesIncidentsReportService';
import { logger } from '../utils/logger';
// ✅ CORRECCIÓN P1: Importar límites unificados para PDFs
import { PDF_EVENT_LIMITS } from '../utils/pdfLimits';

export class PDFExportController {
    /**
     * POST /api/reports/dashboard-pdf
     * Exporta el dashboard ejecutivo a PDF
     */
    static async exportDashboardPDF(req: Request, res: Response) {
        try {
            const organizationId = (req as any).orgId || (req as any).user?.organizationId;
            const userId = (req as any).user?.id;

            logger.info('Generando PDF del dashboard', {
                organizationId,
                userId,
                timestamp: new Date().toISOString()
            });

            // Obtener filtros del body
            const filters = {
                organizationId,
                from: req.body.from ? new Date(req.body.from) : undefined,
                to: req.body.to ? new Date(req.body.to) : undefined,
                vehicleIds: req.body.vehicleIds
            };

            // Obtener KPIs reales
            const kpis = await kpiCalculator.calcularKPIsCompletos(filters);

            // Configurar PDF
            const config = {
                type: 'dashboard',
                includeCharts: req.body.includeCharts !== false,
                includeMaps: req.body.includeMaps !== false,
                includeEvents: req.body.includeEvents !== false,
                includeKPIs: req.body.includeKPIs !== false,
                includeRecommendations: req.body.includeRecommendations !== false,
                filters,
                organizationId,
                kpis
            };

            // Generar PDF
            const pdfBuffer = await PDFExportService.generateDashboardPDF(config as any);

            // Guardar PDF en disco
            const fileName = `dashboard-${organizationId}-${Date.now()}.pdf`;
            const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
            await fs.promises.mkdir(reportsDir, { recursive: true });
            const filePath = path.join(reportsDir, fileName);
            await fs.promises.writeFile(filePath, pdfBuffer);

            logger.info('PDF del dashboard generado', { fileName, size: pdfBuffer.length });

            res.json({
                success: true,
                message: 'PDF del dashboard generado exitosamente',
                data: {
                    fileName,
                    downloadUrl: `/api/reports/download/${fileName}`,
                    size: `${(pdfBuffer.length / 1024 / 1024).toFixed(2)} MB`,
                    generatedAt: new Date().toISOString()
                }
            });

        } catch (error) {
            logger.error('Error generando PDF del dashboard', { error });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al generar PDF'
            });
        }
    }

    /**
     * POST /api/reports/speed-analysis-pdf
     * Exporta análisis de velocidad a PDF
     */
    static async exportSpeedAnalysisPDF(req: Request, res: Response) {
        try {
            const organizationId = (req as any).orgId;
            const userId = (req as any).user?.id;

            logger.info('Generando PDF de análisis de velocidad', {
                organizationId,
                userId
            });

            // Obtener filtros del body
            const filters = {
                from: req.body.from ? new Date(req.body.from) : undefined,
                to: req.body.to ? new Date(req.body.to) : undefined,
                vehicleIds: req.body.vehicleIds || []
            };

            // Obtener eventos de velocidad desde la BD
            const whereConditions: any = {
                organizationId
            };

            if (filters.vehicleIds && filters.vehicleIds.length > 0) {
                whereConditions.vehicleId = { in: filters.vehicleIds };
            }

            if (filters.from || filters.to) {
                whereConditions.timestamp = {};
                if (filters.from) whereConditions.timestamp.gte = filters.from;
                if (filters.to) whereConditions.timestamp.lte = filters.to;
            }

            const speedEvents = await prisma.$queryRaw<Array<{
                id: string;
                sessionId: string;
                vehicleId: string;
                timestamp: Date;
                speed: number;
                speedLimit: number;
                violationType: string;
                rotativoOn: boolean;
                lat: number;
                lon: number;
            }>>`
                SELECT id, "sessionId", "vehicleId", timestamp, speed, "speedLimit", 
                       "violationType", "rotativoOn", lat, lon
                FROM speed_violations
                WHERE "organizationId" = ${organizationId}
                    ${filters.vehicleIds && filters.vehicleIds.length > 0
                    ? Prisma.sql`AND "vehicleId" = ANY(${filters.vehicleIds}::text[])`
                    : Prisma.empty}
                    ${filters.from ? Prisma.sql`AND timestamp >= ${filters.from}` : Prisma.empty}
                    ${filters.to ? Prisma.sql`AND timestamp <= ${filters.to}` : Prisma.empty}
                ORDER BY timestamp DESC
                LIMIT ${PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB}
            `;

            // Configurar PDF
            const config = {
                events: speedEvents.map(e => ({
                    id: e.id,
                    sessionId: e.sessionId,
                    vehicleId: e.vehicleId,
                    timestamp: e.timestamp.toISOString(),
                    speed: e.speed,
                    speedLimit: e.speedLimit,
                    violationType: e.violationType,
                    rotativoOn: e.rotativoOn,
                    lat: e.lat,
                    lng: e.lon
                })),
                includeCharts: req.body.includeCharts !== false,
                includeMaps: req.body.includeMaps !== false,
                includeRecommendations: req.body.includeRecommendations !== false,
                filters,
                organizationId
            };

            // Generar PDF
            const pdfBuffer = await PDFExportService.generateSpeedAnalysisPDF(config);

            // Guardar PDF en disco
            const fileName = `speed-analysis-${organizationId}-${Date.now()}.pdf`;
            const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
            await fs.promises.mkdir(reportsDir, { recursive: true });
            const filePath = path.join(reportsDir, fileName);
            await fs.promises.writeFile(filePath, pdfBuffer);

            logger.info('PDF de análisis de velocidad generado', { fileName, size: pdfBuffer.length });

            res.json({
                success: true,
                message: 'PDF de análisis de velocidad generado exitosamente',
                data: {
                    fileName,
                    downloadUrl: `/api/reports/download/${fileName}`,
                    size: `${(pdfBuffer.length / 1024 / 1024).toFixed(2)} MB`,
                    generatedAt: new Date().toISOString(),
                    eventsCount: speedEvents.length
                }
            });

        } catch (error) {
            logger.error('Error generando PDF de análisis de velocidad', { error });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al generar PDF'
            });
        }
    }

    /**
     * POST /api/reports/events-pdf
     * Exporta eventos a PDF
     */
    static async exportEventsPDF(req: Request, res: Response) {
        try {
            const organizationId = (req as any).orgId;
            const userId = (req as any).user?.id;

            logger.info('Generando PDF de eventos', {
                organizationId,
                userId
            });

            // Obtener filtros del body
            const filters = {
                from: req.body.from ? new Date(req.body.from) : undefined,
                to: req.body.to ? new Date(req.body.to) : undefined,
                vehicleIds: req.body.vehicleIds || [],
                severity: req.body.severity || []
            };

            // Obtener eventos de estabilidad desde la BD
            const whereConditions: any = {};

            // Obtener sesiones de la organización
            const sessions = await prisma.session.findMany({
                where: {
                    organizationId,
                    ...(filters.vehicleIds && filters.vehicleIds.length > 0
                        ? { vehicleId: { in: filters.vehicleIds } }
                        : {}),
                    ...(filters.from || filters.to
                        ? {
                            startTime: {
                                ...(filters.from ? { gte: filters.from } : {}),
                                ...(filters.to ? { lte: filters.to } : {})
                            }
                        }
                        : {})
                },
                select: { id: true }
            });

            const sessionIds = sessions.map(s => s.id);

            if (sessionIds.length === 0) {
                return res.json({
                    success: true,
                    message: 'PDF de eventos generado exitosamente (sin eventos)',
                    data: {
                        fileName: `events-${Date.now()}.pdf`,
                        downloadUrl: `/api/reports/download/events-${Date.now()}.pdf`,
                        size: '0 MB',
                        generatedAt: new Date().toISOString(),
                        eventsCount: 0
                    }
                });
            }

            const events = await prisma.$queryRaw<Array<{
                id: string;
                session_id: string;
                timestamp: Date;
                type: string;
                si: number;
                severity: string;
                lat: number;
                lng: number;
            }>>`
                SELECT id, session_id, timestamp, type, si, severity, lat, lng
                FROM stability_events
                WHERE session_id = ANY(${sessionIds}::text[])
                    ${filters.severity && filters.severity.length > 0
                    ? Prisma.sql`AND severity = ANY(${filters.severity}::text[])`
                    : Prisma.empty}
                ORDER BY timestamp DESC
                LIMIT ${PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB}
            `;

            // Configurar PDF
            const config = {
                events: events.map(e => ({
                    id: e.id,
                    sessionId: e.session_id,
                    timestamp: e.timestamp.toISOString(),
                    type: e.type,
                    si: e.si,
                    severity: e.severity,
                    lat: e.lat,
                    lng: e.lng
                })),
                includeMaps: req.body.includeMaps !== false,
                includeCharts: req.body.includeCharts !== false,
                filters,
                organizationId
            };

            // Generar PDF
            const pdfBuffer = await PDFExportService.generateEventsPDF(config);

            // Guardar PDF en disco
            const fileName = `events-${organizationId}-${Date.now()}.pdf`;
            const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
            await fs.promises.mkdir(reportsDir, { recursive: true });
            const filePath = path.join(reportsDir, fileName);
            await fs.promises.writeFile(filePath, pdfBuffer);

            logger.info('PDF de eventos generado', { fileName, size: pdfBuffer.length });

            res.json({
                success: true,
                message: 'PDF de eventos generado exitosamente',
                data: {
                    fileName,
                    downloadUrl: `/api/reports/download/${fileName}`,
                    size: `${(pdfBuffer.length / 1024 / 1024).toFixed(2)} MB`,
                    generatedAt: new Date().toISOString(),
                    eventsCount: events.length
                }
            });

        } catch (error) {
            logger.error('Error generando PDF de eventos', { error });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al generar PDF'
            });
        }
    }

    /**
     * GET /api/reports/download/:filename
     * Descarga un PDF generado
     */
    static async downloadPDF(req: Request, res: Response) {
        try {
            const { filename } = req.params;

            logger.info('Descargando PDF', { filename });

            // Validar filename (evitar directory traversal)
            if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
                return res.status(400).json({
                    success: false,
                    error: 'Nombre de archivo inválido'
                });
            }

            // Construir ruta del archivo
            const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
            const filePath = path.join(reportsDir, filename);

            // Verificar que el archivo existe
            if (!fs.existsSync(filePath)) {
                return res.status(404).json({
                    success: false,
                    error: 'Archivo no encontrado'
                });
            }

            // Servir archivo PDF
            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

            const fileStream = fs.createReadStream(filePath);
            fileStream.pipe(res);

            fileStream.on('error', (error) => {
                logger.error('Error leyendo archivo PDF', { error, filename });
                res.status(500).json({
                    success: false,
                    error: 'Error al leer el archivo PDF'
                });
            });

        } catch (error) {
            logger.error('Error descargando PDF', { error });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al descargar PDF'
            });
        }
    }

    /**
     * POST /api/reports/kpis-pdf
     * Exporta KPIs avanzados a PDF
     */
    static async exportKPIsPDF(req: Request, res: Response) {
        try {
            const organizationId = (req as any).orgId;
            const userId = (req as any).user?.id;

            logger.info('Generando PDF de KPIs', {
                organizationId,
                userId
            });

            // Obtener filtros del body
            const filters = {
                organizationId,
                from: req.body.from ? new Date(req.body.from) : undefined,
                to: req.body.to ? new Date(req.body.to) : undefined,
                vehicleIds: req.body.vehicleIds || []
            };

            // Obtener KPIs reales
            const kpis = await kpiCalculator.calcularKPIsCompletos(filters);

            // Configurar PDF
            const config = {
                includeCharts: req.body.includeCharts !== false,
                includeRecommendations: req.body.includeRecommendations !== false,
                dateRange: filters.from && filters.to ? {
                    start: filters.from.toISOString(),
                    end: filters.to.toISOString()
                } : undefined,
                filters,
                organizationId,
                kpis
            };

            // Generar PDF
            const pdfBuffer = await PDFExportService.generateKPIsPDF(config);

            // Guardar PDF en disco
            const fileName = `kpis-${organizationId}-${Date.now()}.pdf`;
            const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
            await fs.promises.mkdir(reportsDir, { recursive: true });
            const filePath = path.join(reportsDir, fileName);
            await fs.promises.writeFile(filePath, pdfBuffer);

            logger.info('PDF de KPIs generado', { fileName, size: pdfBuffer.length });

            res.json({
                success: true,
                message: 'PDF de KPIs generado exitosamente',
                data: {
                    fileName,
                    downloadUrl: `/api/reports/download/${fileName}`,
                    size: `${(pdfBuffer.length / 1024 / 1024).toFixed(2)} MB`,
                    generatedAt: new Date().toISOString()
                }
            });

        } catch (error) {
            logger.error('Error generando PDF de KPIs', { error });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al generar PDF'
            });
        }
    }

    /**
     * POST /api/pdf-export/org-vehicles-incidents-pdf
     * Genera PDF del reporte organizacional: vehículos e incidencias (estabilidad + velocidad)
     */
    static async exportOrgVehiclesIncidentsPDF(req: Request, res: Response) {
        try {
            const organizationId = (req as any).orgId || (req as any).user?.organizationId;
            const userId = (req as any).user?.id;

            if (!organizationId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organización no especificada'
                });
            }

            const from = req.body.from;
            const to = req.body.to;
            if (!from || !to || typeof from !== 'string' || typeof to !== 'string') {
                return res.status(400).json({
                    success: false,
                    error: 'Los parámetros from y to son obligatorios (formato YYYY-MM-DD)'
                });
            }

            logger.info('Generando PDF reporte org vehículos e incidencias', {
                organizationId,
                userId,
                from,
                to
            });

            const report = await generateOrgVehiclesIncidentsReport(organizationId, from, to);

            // Nombre de organización: BD o override para Bomberos Madrid
            const BOMBEROS_MADRID_ID = '9d91c088-5941-40d7-8ff0-7bcd104fd563';
            const BOMBEROS_MADRID_NAME = 'Cuerpo de Bomberos de la Comunidad de Madrid';
            let organizationName: string | undefined;
            if (organizationId === BOMBEROS_MADRID_ID) {
                organizationName = BOMBEROS_MADRID_NAME;
            } else {
                const org = await prisma.organization.findUnique({
                    where: { id: organizationId },
                    select: { name: true }
                });
                organizationName = org?.name ?? undefined;
            }

            const pdfBuffer = await PDFExportService.generateOrgVehiclesIncidentsPDF({
                report,
                organizationName
            });

            const fileName = `org-vehicles-incidents-${organizationId}-${Date.now()}.pdf`;
            const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
            await fs.promises.mkdir(reportsDir, { recursive: true });
            const filePath = path.join(reportsDir, fileName);
            await fs.promises.writeFile(filePath, pdfBuffer);

            logger.info('PDF reporte org vehículos e incidencias generado', { fileName, size: pdfBuffer.length });

            res.json({
                success: true,
                message: 'PDF generado exitosamente',
                data: {
                    fileName,
                    downloadUrl: `/api/pdf-export/download/${fileName}`,
                    size: `${(pdfBuffer.length / 1024).toFixed(2)} KB`,
                    generatedAt: new Date().toISOString()
                }
            });
        } catch (error: any) {
            if (error.message?.includes('from') || error.message?.includes('to')) {
                return res.status(400).json({
                    success: false,
                    error: error.message
                });
            }
            logger.error('Error generando PDF reporte org vehículos e incidencias', { error });
            res.status(500).json({
                success: false,
                error: 'Error interno del servidor al generar PDF'
            });
        }
    }
}