import { Prisma, ReportStatus } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { Router } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { logger } from '../utils/logger';
import { generateOrgVehiclesIncidentsReport } from '../services/OrgVehiclesIncidentsReportService';
import { generateVehicleFichaReport, type VehicleFichaReportOptions } from '../services/VehicleReportFichaService';
import { PDFExportService, type OrgVehiclesFichaPDFConfig } from '../services/PDFExportService';

const router = Router();

// Autenticación y organización (requireOrg asigna req.orgId)
router.use(authenticate, requireOrg);

// Reporte organizacional: preview JSON de fichas por vehículo (diagnóstico)
// GET /api/reports/org-vehicles-ficha?from=2025-10-01&to=2026-03-01&vehicleIds=id1,id2
router.get('/org-vehicles-ficha', async (req, res) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(400).json({
                success: false,
                error: 'Organización no especificada',
            });
        }
        const from = req.query.from as string;
        const to = req.query.to as string;
        if (!from || !to || typeof from !== 'string' || typeof to !== 'string') {
            return res.status(400).json({
                success: false,
                error: 'Los parámetros from y to son obligatorios (formato YYYY-MM-DD)',
            });
        }
        const vehicleIdsParam = req.query.vehicleIds;
        const vehicleIds = typeof vehicleIdsParam === 'string' && vehicleIdsParam.trim()
            ? vehicleIdsParam.split(',').map((id) => id.trim()).filter(Boolean)
            : undefined;
        const report = await generateVehicleFichaReport(orgId, from, to, vehicleIds);
        res.json(report);
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes('from') || message.includes('to')) {
            return res.status(400).json({
                success: false,
                error: message,
            });
        }
        logger.error('Error generando preview org-vehicles-ficha:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor',
        });
    }
});

// Reporte organizacional: vehículos con incidencias de estabilidad y velocidad
// GET /api/reports/org-vehicles-incidents?from=2025-10-01&to=2026-03-01&severity=all|moderada_grave|grave
router.get('/org-vehicles-incidents', async (req, res) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(400).json({
                success: false,
                error: 'Organización no especificada',
            });
        }
        const { from, to, severity } = req.query;
        if (!from || !to || typeof from !== 'string' || typeof to !== 'string') {
            return res.status(400).json({
                success: false,
                error: 'Los parámetros from y to son obligatorios (formato YYYY-MM-DD)',
            });
        }
        const severityFilter =
            severity === 'grave' || severity === 'moderada_grave' ? (severity as 'grave' | 'moderada_grave') : 'all';
        const report = await generateOrgVehiclesIncidentsReport(orgId, from, to, severityFilter);
        res.json(report);
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes('from') || message.includes('to')) {
            return res.status(400).json({
                success: false,
                error: message,
            });
        }
        logger.error('Error generando reporte org-vehicles-incidents:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor',
        });
    }
});

// Reporte organizacional: fichas por vehículo → PDF profesional
// POST /api/reports/org-vehicles-incidents-pdf (body: { from, to, vehicleIds?: string[] })
router.post('/org-vehicles-incidents-pdf', async (req, res) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(400).json({
                success: false,
                error: 'Organización no especificada',
            });
        }
        const from = req.body?.from;
        const to = req.body?.to;
        if (!from || !to || typeof from !== 'string' || typeof to !== 'string') {
            return res.status(400).json({
                success: false,
                error: 'Los parámetros from y to son obligatorios (formato YYYY-MM-DD)',
            });
        }
        const vehicleIds = Array.isArray(req.body?.vehicleIds) ? req.body.vehicleIds.filter((id: unknown) => typeof id === 'string') : undefined;
        const skipRecalculation = req.body?.skipRecalculation !== false; // true = solo datos persistidos; false = recalcular sesiones legacy
        const severityFilter =
            req.body?.severity === 'grave' || req.body?.severity === 'moderada_grave' ? (req.body.severity as 'grave' | 'moderada_grave') : 'all';
        const includeStabilityDetails = req.body?.includeStabilityDetails === true;
        const includeSpeedDetails = req.body?.includeSpeedDetails === true;
        const generateMonthly = req.body?.generateMonthly === true;
        logger.info('Reporte org-vehicles-incidents-pdf: request', {
            from,
            to,
            vehicleIds,
            vehicleCount: vehicleIds?.length ?? 'all',
            skipRecalculation,
            severityFilter,
            includeStabilityDetails,
            includeSpeedDetails,
            generateMonthly,
        });

        const reportOptions: VehicleFichaReportOptions = {
            skipRecalculation,
            severityFilter,
            includeStabilityDetails,
            includeSpeedDetails,
        };

        const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } });
        const orgName = org?.name ?? undefined;

        const buildPdfConfig = (report: Awaited<ReturnType<typeof generateVehicleFichaReport>>): OrgVehiclesFichaPDFConfig => ({
            from: report.from,
            to: report.to,
            vehicles: report.vehicles,
            organizationName: orgName,
            severityFilter,
            includeStabilityDetails,
            includeSpeedDetails,
        });

        // Monthly zip generation
        if (generateMonthly) {
            const JSZip = (await import('jszip')).default;
            const zip = new JSZip();

            // Complete report
            const fullReport = await generateVehicleFichaReport(orgId, from, to, vehicleIds, reportOptions);
            if (fullReport.vehicles.length > 0) {
                const fullPdf = await PDFExportService.generateOrgVehiclesFichaPDF(buildPdfConfig(fullReport));
                zip.file(`reporte-completo-${from}-${to}.pdf`, fullPdf);
            }

            // Monthly reports
            let current = new Date(from);
            const endDate = new Date(to);
            while (current < endDate) {
                const monthStart = current.toISOString().slice(0, 10);
                const nextMonth = new Date(current);
                nextMonth.setMonth(nextMonth.getMonth() + 1);
                const monthEnd = nextMonth > endDate ? to : nextMonth.toISOString().slice(0, 10);

                const monthReport = await generateVehicleFichaReport(orgId, monthStart, monthEnd, vehicleIds, reportOptions);
                if (monthReport.vehicles.length > 0) {
                    const monthPdf = await PDFExportService.generateOrgVehiclesFichaPDF(buildPdfConfig(monthReport));
                    zip.file(`reporte-${monthStart}-${monthEnd}.pdf`, monthPdf);
                }
                current = nextMonth;
            }

            const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });
            logger.info('ZIP reportes mensuales generado', { size: zipBuffer.length, from, to });
            res.setHeader('Content-Type', 'application/zip');
            res.setHeader('Content-Disposition', `attachment; filename="reportes-${from}-${to}.zip"`);
            res.setHeader('Content-Length', String(zipBuffer.length));
            res.end(zipBuffer);
            return;
        }

        // Single PDF generation
        const report = await generateVehicleFichaReport(orgId, from, to, vehicleIds, reportOptions);
        if (report.vehicles.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No hay vehículos para incluir en el reporte',
            });
        }
        const first = report.vehicles[0];
        logger.info('Reporte org-vehicles-incidents-pdf: primer vehículo', {
            vehicleId: first?.vehicleId,
            vehicleName: first?.vehicleName,
            drivingTimeSeconds: first?.drivingTimeSeconds,
            speedTotalSeconds: first?.speedTotalSeconds,
            stabilityTotal: first?.stability?.total,
            operationalKeysTotalSeconds: first?.operationalKeysTotalSeconds,
        });
        const pdfBuffer = await PDFExportService.generateOrgVehiclesFichaPDF(buildPdfConfig(report));
        if (!Buffer.isBuffer(pdfBuffer) || pdfBuffer.length === 0) {
            logger.error('PDF buffer inválido o vacío');
            return res.status(500).json({ success: false, error: 'Error al generar el PDF (buffer vacío)' });
        }
        const fileName = `org-vehicles-incidents-${orgId}-${Date.now()}.pdf`;
        const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
        await fs.promises.mkdir(reportsDir, { recursive: true });
        const filePath = path.join(reportsDir, fileName);
        await fs.promises.writeFile(filePath, pdfBuffer);
        logger.info('PDF reporte org vehículos e incidencias generado', { fileName, size: pdfBuffer.length });
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
        res.setHeader('Content-Length', String(pdfBuffer.length));
        res.end(pdfBuffer);
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        const stack = error instanceof Error ? error.stack : undefined;
        if (message.includes('from') || message.includes('to')) {
            return res.status(400).json({
                success: false,
                error: message,
            });
        }
        logger.error('Error generando PDF reporte org vehículos e incidencias', { error, message, stack });
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor al generar PDF',
        });
    }
});

// Obtener lista de reportes
router.get('/', async (req, res) => {
    try {
        const organizationId = req.orgId ?? req.user?.organizationId;
        if (!organizationId) {
            return res.json({ success: true, data: [] });
        }
        const { limit = 50, offset = 0, type, status } = req.query;

        const where: Prisma.ReportWhereInput = {
            organizationId
        };

        if (status) {
            where.status = status as ReportStatus;
        }

        const reports = await prisma.report.findMany({
            where,
            orderBy: {
                createdAt: 'desc'
            },
            take: Number(limit),
            skip: Number(offset),
            include: {
                User: {
                    select: {
                        name: true,
                        email: true
                    }
                }
            }
        });

        res.json({
            success: true,
            data: reports.map(report => ({
                id: report.id,
                title: `Reporte ${report.id}`,
                type: 'dashboard',
                status: report.status.toLowerCase(),
                created_at: report.createdAt,
                created_by: report.User?.name || 'Sistema',
                file_path: report.filePath,
                file_size: report.sizeBytes,
                description: `Reporte generado el ${report.createdAt.toLocaleDateString('es-ES')}`,
                parameters: report.params,
                download_count: 0
            }))
        });
    } catch (error) {
        logger.error('Error obteniendo reportes:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor'
        });
    }
});

// Generar nuevo reporte
router.post('/generate', async (req, res) => {
    try {
        const { organizationId: rawOrgId, id: userId } = req.user!;
        const organizationId = rawOrgId ?? undefined;
        const { templateId, parameters } = req.body;

        if (!templateId) {
            return res.status(400).json({
                success: false,
                error: 'Template ID es requerido'
            });
        }

        // Crear registro de reporte
        const report = await prisma.report.create({
            data: {
                organizationId: organizationId!,
                requestedById: userId,
                params: parameters || {},
                status: 'PENDING',
                expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 días
                updatedAt: new Date()
            }
        });

        // Simular generación de reporte en segundo plano
        setImmediate(async () => {
            try {
                // Simular tiempo de procesamiento
                await new Promise(resolve => setTimeout(resolve, 3000));

                const fileName = `report_${templateId}_${Date.now()}.pdf`;
                const filePath = `generated/${fileName}`;
                const fileSize = Math.floor(Math.random() * 2000000) + 500000; // 500KB - 2.5MB

                // Actualizar reporte con archivo generado
                await prisma.report.update({
                    where: { id: report.id },
                    data: {
                        status: 'READY',
                        filePath: filePath,
                        sizeBytes: fileSize,
                        updatedAt: new Date()
                    }
                });

                logger.info('Reporte generado exitosamente', {
                    reportId: report.id,
                    templateId,
                    filePath
                });
            } catch (error) {
                logger.error('Error generando reporte:', error);

                // Marcar reporte como error
                await prisma.report.update({
                    where: { id: report.id },
                    data: {
                        status: 'FAILED',
                        updatedAt: new Date()
                    }
                });
            }
        });

        res.json({
            success: true,
            data: {
                id: report.id,
                message: 'Reporte en proceso de generación'
            }
        });
    } catch (error) {
        logger.error('Error iniciando generación de reporte:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor'
        });
    }
});

// Descargar reporte
router.get('/:id/download', async (req, res) => {
    try {
        const { organizationId: rawOrgId1 } = req.user!;
        const organizationId = rawOrgId1 ?? undefined;
        const { id } = req.params;

        const report = await prisma.report.findFirst({
            where: {
                id,
                organizationId: organizationId,
                status: 'READY'
            }
        });

        if (!report || !report.filePath) {
            return res.status(404).json({
                success: false,
                error: 'Reporte no encontrado o no disponible'
            });
        }

        // Simular descarga de archivo
        res.json({
            success: true,
            message: 'Descarga simulada',
            filePath: report.filePath,
            fileName: `reporte_${report.id}.pdf`
        });

        logger.info('Reporte descargado', { reportId: id, userId: req.user!.id });
    } catch (error) {
        logger.error('Error descargando reporte:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor'
        });
    }
});

// Eliminar reporte
router.delete('/:id', async (req, res) => {
    try {
        const { organizationId: rawOrgId2 } = req.user!;
        const organizationId = rawOrgId2 ?? undefined;
        const { id } = req.params;

        const report = await prisma.report.findFirst({
            where: {
                id,
                organizationId: organizationId
            }
        });

        if (!report) {
            return res.status(404).json({
                success: false,
                error: 'Reporte no encontrado'
            });
        }

        // Eliminar registro de la base de datos
        await prisma.report.delete({
            where: { id }
        });

        res.json({
            success: true,
            message: 'Reporte eliminado exitosamente'
        });

        logger.info('Reporte eliminado', { reportId: id, userId: req.user!.id });
    } catch (error) {
        logger.error('Error eliminando reporte:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor'
        });
    }
});

// Obtener estadísticas de reportes
router.get('/stats', async (req, res) => {
    try {
        const { organizationId: rawOrgId3 } = req.user!;
        const organizationId = rawOrgId3 ?? undefined;

        const stats = await prisma.report.groupBy({
            by: ['status'],
            where: {
                organizationId: organizationId
            },
            _count: {
                id: true
            }
        });

        const totalReports = await prisma.report.count({
            where: {
                organizationId: organizationId
            }
        });

        res.json({
            success: true,
            data: {
                totalReports,
                totalDownloads: 0,
                byType: {
                    dashboard: stats.reduce((acc, stat) => {
                        if (!acc[stat.status]) {
                            acc[stat.status] = 0;
                        }
                        acc[stat.status] += (stat._count as { id?: number } | undefined)?.id ?? 0;
                        return acc;
                    }, {} as Record<string, number>)
                }
            }
        });
    } catch (error) {
        logger.error('Error obteniendo estadísticas de reportes:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor'
        });
    }
});

export default router;