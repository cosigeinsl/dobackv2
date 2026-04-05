/**
 * Rutas para exportación de reportes Word (.docx)
 */

import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { WordExportService, WordReportConfig, WordReportData } from '../services/WordExportService';
import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';

const router = Router();

/** Coordenadas lat/lng usadas en datos de exportación Word */
interface GeoCoordinates {
    lat: number;
    lng: number;
}

/** Punto negro (cluster de eventos en mapa) */
interface BlackSpot {
    rank?: number;
    totalEvents: number;
    grave: number;
    coordinates?: GeoCoordinates;
}

/** Violación de velocidad */
interface SpeedViolation {
    violationType?: string;
    timestamp?: string | Date;
    coordinates?: GeoCoordinates;
}

/** KPI individual */
interface KpiItem {
    title?: string;
    value?: number;
}

/** Datos personalizados enviados desde el frontend para exportación Word */
interface WordReportCustomData {
    blackSpots?: BlackSpot[];
    speedViolations?: SpeedViolation[];
    kpis?: KpiItem[];
    charts?: Array<{ path: string; title: string; description?: string }>;
}

/**
 * POST /api/word-export/generate
 * Genera un reporte Word (.docx) con gráficas
 */
router.post('/generate', authenticate, requireOrg, async (req, res) => {
    try {
        const user = req.user;
        const organizationId = req.orgId;
        const {
            title,
            tabName, // ✅ NUEVO: Para páginas principales
            client,
            vehicle,
            author,
            sessionId,
            vehicleIds,
            dateRange,
            data: customData // ✅ NUEVO: Datos personalizados desde frontend
        } = req.body;

        if (!title) {
            return res.status(400).json({ error: 'Título es requerido' });
        }

        if (!organizationId) {
            return res.status(400).json({ error: 'Organización no determinada' });
        }

        if (!user) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        // Configuración del reporte
        const config: WordReportConfig = {
            title,
            client,
            vehicle,
            author: author || user?.email,
            date: new Date(),
            organizationId,
            sessionId,
            vehicleIds,
            dateRange: dateRange
                ? {
                      from: new Date(dateRange.from),
                      to: new Date(dateRange.to)
                  }
                : undefined
        };

        // ✅ NUEVO: Si hay datos personalizados (de páginas principales), usarlos directamente
        let data: WordReportData;
        if (customData && tabName) {
            // Datos desde páginas principales (Panel, Puntos Negros, Velocidad)
            data = await gatherReportDataFromCustomData(customData, tabName, organizationId);
        } else {
            // Datos desde sesión (comportamiento original)
            data = await gatherReportData(config, organizationId);
        }

        // Generar reporte Word
        const { filePath, size } = await WordExportService.generateWordReport(config, data);

        logger.info('Reporte Word generado', {
            filePath,
            size,
            userId: user.id,
            sessionId,
            tabName
        });

        // Enviar archivo
        const fileName = `informe-${tabName ? tabName.toLowerCase().replace(/\s+/g, '-') : 'word'}-${Date.now()}.docx`;
        res.download(filePath, fileName, (err) => {
            if (err) {
                logger.error('Error enviando archivo Word', { error: err });
                if (!res.headersSent) {
                    res.status(500).json({ error: 'Error enviando archivo' });
                }
            }
        });
    } catch (error) {
        logger.error('Error generando reporte Word', {
            error: error instanceof Error ? error.message : String(error)
        });
        res.status(500).json({
            error: 'Error generando reporte Word',
            message: error instanceof Error ? error.message : String(error)
        });
    }
});

/**
 * ✅ NUEVO: Recopila datos desde datos personalizados de páginas principales
 */
async function gatherReportDataFromCustomData(
    customData: WordReportCustomData,
    tabName: string,
    organizationId: string
): Promise<WordReportData> {
    let summary = {
        totalSamples: 0,
        minStability: 1.0,
        avgStability: 0.0,
        totalEvents: 0,
        criticalEvents: 0
    };

    const criticalPoints: WordReportData['criticalPoints'] = [];

    // Procesar según el tipo de página
    if (tabName.includes('Puntos Negros') || tabName.includes('Black Spots')) {
        // Datos de puntos negros
        const blackSpots = customData.blackSpots || [];
        summary.totalEvents = blackSpots.reduce((sum, spot) => sum + (spot.totalEvents || 0), 0);
        summary.criticalEvents = blackSpots.reduce((sum, spot) => sum + (spot.grave || 0), 0);

        // Convertir puntos negros a criticalPoints
        blackSpots.slice(0, 10).forEach((spot, index) => {
            if (spot.coordinates) {
                criticalPoints.push({
                    timestamp: new Date(),
                    stability: 0.5 - (spot.totalEvents / 100), // Aproximación
                    lat: spot.coordinates.lat,
                    lon: spot.coordinates.lng,
                    type: `Punto Negro #${spot.rank || index + 1}`
                });
            }
        });
    } else if (tabName.includes('Velocidad') || tabName.includes('Speed')) {
        // Datos de velocidad
        const violations = customData.speedViolations || [];
        summary.totalEvents = violations.length;
        summary.criticalEvents = violations.filter(v => v.violationType === 'grave').length;

        // Convertir violaciones a criticalPoints
        violations.slice(0, 10).forEach((violation, index) => {
            if (violation.coordinates) {
                criticalPoints.push({
                    timestamp: violation.timestamp ? new Date(violation.timestamp) : new Date(),
                    stability: 0.6, // Valor fijo para violaciones
                    lat: violation.coordinates.lat,
                    lon: violation.coordinates.lng,
                    type: `Violación ${violation.violationType || 'velocidad'}`
                });
            }
        });
    } else if (tabName.includes('Estados') || tabName.includes('KPIs')) {
        // Datos de KPIs/Estados
        const kpis = customData.kpis || [];
        // Calcular desde KPIs si están disponibles
        summary.totalEvents = kpis.find(k => k.title?.includes('incidencias'))?.value || 0;
        summary.criticalEvents = kpis.find(k => k.title?.includes('Graves'))?.value || 0;
    }

    return {
        summary,
        criticalPoints: criticalPoints.length > 0 ? criticalPoints : undefined,
        charts: customData.charts || []
    };
}

/**
 * Recopila datos para el reporte
 */
async function gatherReportData(
    config: WordReportConfig,
    organizationId: string
): Promise<WordReportData> {
    let summary = {
        totalSamples: 0,
        minStability: 1.0,
        avgStability: 0.0,
        totalEvents: 0,
        criticalEvents: 0
    };

    const criticalPoints: WordReportData['criticalPoints'] = [];

    // Si hay sessionId, obtener datos de esa sesión
    if (config.sessionId) {
        const session = await prisma.session.findUnique({
            where: { id: config.sessionId },
            include: {
                StabilityMeasurement: {
                    orderBy: { timestamp: 'asc' },
                    select: {
                        timestamp: true,
                        si: true
                    }
                },
                stability_events: {
                    where: {
                        severity: { in: ['GRAVE', 'MODERADA'] }
                    },
                    orderBy: { timestamp: 'asc' },
                    take: 10,
                    select: {
                        timestamp: true,
                        type: true,
                        lat: true,
                        lon: true,
                        severity: true
                    }
                }
            }
        });

        if (session) {
            const measurements = (session as { StabilityMeasurement?: Array<{ timestamp: Date; si: number }> }).StabilityMeasurement ?? [];
            summary.totalSamples = measurements.length;

            if (measurements.length > 0) {
                const siValues = measurements.map(m => m.si).filter((si): si is number => si !== null && si !== undefined);
                summary.minStability = Math.min(...siValues);
                summary.avgStability = siValues.reduce((sum, si) => sum + si, 0) / siValues.length;
            }

            const stabilityEvents = (session as { stability_events?: Array<{ severity: string | null }> }).stability_events ?? [];
            summary.totalEvents = stabilityEvents.length;
            summary.criticalEvents = stabilityEvents.filter(e => e.severity === 'GRAVE').length;

            const sortedByStability = measurements
                .filter(m => m.si !== null && m.si !== undefined)
                .sort((a, b) => a.si - b.si)
                .slice(0, 10);

            criticalPoints.push(
                ...sortedByStability.map((m, index) => ({
                    timestamp: m.timestamp,
                    stability: m.si,
                    lat: undefined as number | undefined,
                    lon: undefined as number | undefined,
                    type: `Muestra ${index + 1}`
                }))
            );
        }
    } else if (config.vehicleIds && config.vehicleIds.length > 0) {
        // Obtener datos agregados de múltiples vehículos
        const where: Prisma.SessionWhereInput = {
            organizationId,
            vehicleId: { in: config.vehicleIds }
        };

        if (config.dateRange) {
            where.startTime = {
                gte: config.dateRange.from,
                lte: config.dateRange.to
            };
        }

        const sessions = await prisma.session.findMany({
            where,
            include: {
                StabilityMeasurement: {
                    select: { si: true }
                },
                stability_events: {
                    select: { severity: true }
                }
            }
        });

        const allMeasurements = sessions.flatMap(s => s.StabilityMeasurement);
        const allEvents = sessions.flatMap(s => s.stability_events);

        summary.totalSamples = allMeasurements.length;
        if (allMeasurements.length > 0) {
            const siValues = allMeasurements.map(m => m.si).filter(si => si !== null && si !== undefined);
            summary.minStability = Math.min(...siValues);
            summary.avgStability = siValues.reduce((sum, si) => sum + si, 0) / siValues.length;
        }
        summary.totalEvents = allEvents.length;
        summary.criticalEvents = allEvents.filter(e => e.severity === 'GRAVE').length;
    }

    return {
        summary,
        criticalPoints: criticalPoints.length > 0 ? criticalPoints : undefined,
        charts: [] // Las gráficas se añadirían aquí si se implementan
    };
}

export default router;
