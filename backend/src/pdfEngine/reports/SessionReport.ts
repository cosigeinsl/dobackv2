/**
 * PDF Engine — Session Report
 *
 * Informe completo de sesión única.
 * Estructura:
 *   1. Portada
 *   2. Resumen ejecutivo (KPIs)
 *   3. Mapa de ruta
 *   4. Estabilidad (tabla + gráfica SI)
 *   5. Velocidad (tabla de excesos)
 *   6. Geocercas (tabla separada)
 *   7. Operativa (claves + rotativo)
 *   8. Recomendaciones
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { PDFLayoutEngine } from '../PDFLayoutEngine';
import { CoverRenderer } from '../renderers/CoverRenderer';
import { SectionRenderer } from '../renderers/SectionRenderer';
import { KPIRenderer, type KPICard } from '../renderers/KPIRenderer';
import { TableRenderer } from '../renderers/TableRenderer';
import { ChartRenderer } from '../renderers/ChartRenderer';
import { MapRenderer } from '../renderers/MapRenderer';
import { NarrativeRenderer } from '../renderers/NarrativeRenderer';
import { StaticMapGenerator } from '../maps/StaticMapGenerator';
import { ChartGenerator } from '../charts/ChartGenerator';
import { ReportDataCollector, type SessionReportData } from '../data/ReportDataCollector';
import { MetricsCalculator } from '../data/MetricsCalculator';
import { COMPANY } from '../branding';
import { prisma } from '../../lib/prisma';
import type { SessionReportConfig, ReportMetadata, UnifiedEvent, TableConfig } from '../types';
import { logger } from '../../utils/logger';
import { getSystemVersion, generateReportId } from '../../utils/report/getSystemVersion';
import { PDF_EVENT_LIMITS } from '../../utils/pdfLimits';

// ────────────────────────────────────────
// Helpers
// ────────────────────────────────────────

function formatTimestamp(date: Date): string {
    return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatEventType(type: string): string {
    const MAP: Record<string, string> = {
        INCLINACION_LATERAL_EXCESIVA: 'Inclinación lateral',
        CURVA_ALTA_VELOCIDAD: 'Curva alta vel.',
        MANIOBRA_LATERAL_BRUSCA: 'Maniobra lateral',
        IMPACTO_O_BACHE: 'Impacto/bache',
        PENDIENTE_O_CABECEO_BRUSCO: 'Pendiente/cabeceo',
        CARGA_DINAMICA_ELEVADA: 'Carga dinámica',
        RIESGO_VUELCO_GENERAL: 'Riesgo vuelco',
        EXCESO_VELOCIDAD: 'Exceso velocidad',
        GEOCERCA: 'Geocerca',
    };
    return MAP[type] ?? type.replace(/_/g, ' ').substring(0, 25);
}

function buildStabilityTable(events: UnifiedEvent[]): TableConfig {
    const limited = events.slice(0, PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE);
    return {
        title: 'Eventos de Estabilidad',
        headers: ['Hora', 'Tipo', 'Severidad', 'SI', 'Ubicación'],
        columnWidths: [0.12, 0.22, 0.12, 0.08, 0.46],
        rows: limited.map(e => [
            formatTimestamp(e.timestamp),
            formatEventType(e.type),
            e.severity,
            e.si?.toFixed(3) ?? '-',
            (e.location || '-').substring(0, 50),
        ]),
        footnote: events.length > limited.length
            ? `Mostrando ${limited.length} de ${events.length} eventos.`
            : undefined,
    };
}

function buildSpeedTable(events: UnifiedEvent[]): TableConfig {
    const limited = events.slice(0, PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE);
    return {
        title: 'Excesos de Velocidad',
        headers: ['Hora', 'Vel. Real', 'Límite', 'Exceso', 'Tipo Vía', 'Ubicación'],
        columnWidths: [0.12, 0.10, 0.10, 0.10, 0.14, 0.44],
        rows: limited.map(e => {
            const d = e.details as { kind: 'speed'; actualSpeed: number; speedLimit: number; excess: number; roadType?: string };
            return [
                formatTimestamp(e.timestamp),
                `${d.actualSpeed.toFixed(0)} km/h`,
                `${d.speedLimit.toFixed(0)} km/h`,
                `+${d.excess.toFixed(0)} km/h`,
                (d.roadType ?? '-').substring(0, 15),
                (e.location || '-').substring(0, 45),
            ];
        }),
        footnote: events.length > limited.length
            ? `Mostrando ${limited.length} de ${events.length} excesos.`
            : undefined,
    };
}

function buildGeofenceTable(events: UnifiedEvent[]): TableConfig {
    return {
        title: 'Eventos de Geocerca',
        headers: ['Hora', 'Acción', 'Geocerca', 'Ubicación'],
        columnWidths: [0.15, 0.12, 0.30, 0.43],
        rows: events.map(e => {
            const d = e.details as { kind: 'geofence'; action: string; geofenceName: string };
            return [
                formatTimestamp(e.timestamp),
                d.action === 'ENTER' ? 'Entrada' : 'Salida',
                d.geofenceName.substring(0, 30),
                (e.location || '-').substring(0, 45),
            ];
        }),
    };
}

function buildSegmentsTable(metrics: SessionReportData['metrics']): TableConfig {
    return {
        title: 'Distribución Operativa',
        headers: ['Clave', 'Nombre', 'Duración', 'Porcentaje'],
        columnWidths: [0.10, 0.40, 0.25, 0.25],
        rows: metrics.operationalSegments.map(s => [
            String(s.clave),
            s.name,
            MetricsCalculator.formatDuration(s.durationSeconds),
            MetricsCalculator.formatPercentage(s.percentage),
        ]),
    };
}

// ────────────────────────────────────────
// SessionReport
// ────────────────────────────────────────

export class SessionReport {
    /**
     * Generate a complete session PDF report.
     * Returns { filePath, size, downloadUrl }.
     */
    static async generate(
        config: SessionReportConfig
    ): Promise<{ filePath: string; size: number; downloadUrl: string }> {
        const opts = config.options ?? {};

        // Collect data
        const data = await ReportDataCollector.collectSessionData(
            config.sessionId,
            config.organizationId
        );

        const { metrics } = data;

        // Metadata
        const metadata: ReportMetadata = {
            title: 'Informe de Sesión Operativa',
            subtitle: `Vehículo: ${metrics.vehicleName}`,
            reportId: generateReportId(),
            generatedAt: new Date(),
            organizationName: await this.getOrgName(config.organizationId),
            organizationId: config.organizationId,
            systemVersion: `${COMPANY.product} — ${COMPANY.name}`,
        };

        // Create layout engine
        const layout = new PDFLayoutEngine({
            metadata,
            hasCoverPage: true,
        });

        // ── 1. Cover ──
        const dateStr = metrics.startTime.toLocaleDateString('es-ES', {
            year: 'numeric', month: 'long', day: 'numeric',
        });
        CoverRenderer.render(layout, {
            metadata,
            details: [
                { label: 'Vehículo', value: metrics.vehicleName },
                { label: 'Fecha', value: dateStr },
                { label: 'Duración', value: MetricsCalculator.formatDuration(metrics.totalDurationSeconds) },
                { label: 'Distancia', value: MetricsCalculator.formatDistance(metrics.totalDistanceKm) },
            ],
        });

        // ── 2. KPIs ──
        if (opts.includeMetrics !== false) {
            SectionRenderer.renderTitle(layout, 'Resumen Ejecutivo');

            const kpis: KPICard[] = [
                { label: 'Distancia Total', value: metrics.totalDistanceKm.toFixed(2), unit: 'km', category: 'info' },
                { label: 'Duración', value: MetricsCalculator.formatDuration(metrics.totalDurationSeconds), category: 'info' },
                { label: 'Velocidad Promedio', value: metrics.avgSpeedKmh.toFixed(1), unit: 'km/h', category: 'neutral' },
                { label: 'Velocidad Máxima', value: metrics.maxSpeedKmh.toFixed(1), unit: 'km/h',
                    category: metrics.maxSpeedKmh > 100 ? 'warning' : 'neutral' },
                { label: 'Tiempo con Rotativo', value: MetricsCalculator.formatPercentage(metrics.rotativoPercentage),
                    category: metrics.rotativoPercentage > 50 ? 'success' : 'neutral' },
                { label: 'Total Eventos', value: String(metrics.totalEventCount),
                    category: metrics.totalEventCount > 20 ? 'danger' : metrics.totalEventCount > 5 ? 'warning' : 'success' },
            ];

            KPIRenderer.render(layout, kpis);
        }

        // ── 3. Mapa de ruta ──
        if (opts.includeMap !== false && data.gpsPoints.length > 0) {
            SectionRenderer.renderTitle(layout, 'Mapa de Ruta');

            const eventMarkers = [
                ...data.stabilityEvents.filter(e => e.severity === 'GRAVE' || e.severity === 'MODERADA'),
                ...data.speedViolations.filter(e => e.severity === 'GRAVE'),
            ].map(e => ({ lat: e.lat, lon: e.lon, severity: e.severity, type: e.type }));

            const mapBuffer = await StaticMapGenerator.generateRouteMap({
                gpsPoints: data.gpsPoints,
                events: eventMarkers,
                width: 800,
                height: 400,
                showStartEndMarkers: true,
            });

            await MapRenderer.render(layout, mapBuffer, {
                title: 'Recorrido GPS con eventos críticos',
                legend: [
                    { color: '#22C55E', label: 'Inicio' },
                    { color: '#EF4444', label: 'Fin / Grave' },
                    { color: '#FB923C', label: 'Moderado' },
                ],
            });
        }

        // ── 4. Estabilidad ──
        if (opts.includeStabilityEvents !== false && data.stabilityEvents.length > 0) {
            SectionRenderer.renderTitle(layout, 'Eventos de Estabilidad');
            TableRenderer.render(layout, buildStabilityTable(data.stabilityEvents));

            // SI Chart
            if (opts.includeCharts !== false && data.stabilityMeasurements.length > 0) {
                const siChart = await ChartGenerator.generateSIChart(data.stabilityMeasurements);
                await ChartRenderer.render(layout, siChart, {
                    title: 'Evolución del Stability Index (SI)',
                    caption: 'Valores bajos indican mayor riesgo de inestabilidad.',
                });

                // Severity distribution chart
                const sevChart = await ChartGenerator.generateSeverityChart(metrics.eventsBySeverity);
                await ChartRenderer.render(layout, sevChart, {
                    title: 'Distribución por Severidad',
                    maxHeight: 200,
                });
            }
        }

        // ── 5. Velocidad ──
        if (opts.includeSpeedViolations !== false && data.speedViolations.length > 0) {
            SectionRenderer.renderTitle(layout, 'Excesos de Velocidad');
            TableRenderer.render(layout, buildSpeedTable(data.speedViolations));
        }

        // ── 6. Geocercas ──
        if (opts.includeGeofenceEvents !== false && data.geofenceEvents.length > 0) {
            SectionRenderer.renderTitle(layout, 'Eventos de Geocerca');
            TableRenderer.render(layout, buildGeofenceTable(data.geofenceEvents));
        }

        // ── 7. Operativa ──
        if (opts.includeOperational !== false && metrics.operationalSegments.length > 0) {
            SectionRenderer.renderTitle(layout, 'Distribución Operativa');

            const rotativoInfo = `Tiempo con rotativo: ${MetricsCalculator.formatDuration(metrics.rotativoTimeSeconds)} (${MetricsCalculator.formatPercentage(metrics.rotativoPercentage)})`;
            SectionRenderer.renderParagraph(layout, rotativoInfo);

            TableRenderer.render(layout, buildSegmentsTable(data.metrics));
        }

        // ── 8. Recomendaciones ──
        if (opts.includeRecommendations !== false) {
            SectionRenderer.renderTitle(layout, 'Recomendaciones');

            const recs = this.generateRecommendations(data);
            if (recs.length > 0) {
                NarrativeRenderer.renderRecommendations(layout, recs);
            } else {
                SectionRenderer.renderParagraph(layout, 'No se detectaron áreas que requieran atención inmediata.');
            }
        }

        // ── Finalize ──
        const pdfBuffer = await layout.finalize();

        // Save to disk
        const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
        await fs.mkdir(reportsDir, { recursive: true });

        const fileName = `session-${config.sessionId.substring(0, 8)}-${Date.now()}.pdf`;
        const filePath = path.join(reportsDir, fileName);
        await fs.writeFile(filePath, pdfBuffer);

        const size = pdfBuffer.length;
        const downloadUrl = `/api/v2/reports/download/${encodeURIComponent(fileName)}`;

        logger.info('SessionReport: PDF generated', { filePath, size, pages: layout.totalPages });

        return { filePath, size, downloadUrl };
    }

    // ── Private helpers ──

    private static async getOrgName(orgId: string): Promise<string> {
        try {
            const org = await prisma.organization.findUnique({
                where: { id: orgId },
                select: { name: true },
            });
            return org?.name ?? 'Organización';
        } catch {
            return 'Organización';
        }
    }

    private static generateRecommendations(data: SessionReportData): string[] {
        const recs: string[] = [];
        const { metrics } = data;

        if (metrics.eventsBySeverity.grave > 0) {
            recs.push(
                `Se detectaron ${metrics.eventsBySeverity.grave} evento(s) de severidad GRAVE. ` +
                `Se recomienda revisar las técnicas de conducción para reducir el riesgo de vuelco.`
            );
        }

        if (metrics.speedViolationCount > 5) {
            recs.push(
                `Se registraron ${metrics.speedViolationCount} excesos de velocidad. ` +
                `Se recomienda respetar los límites establecidos para mejorar la seguridad.`
            );
        }

        if (metrics.maxSpeedKmh > 100) {
            recs.push(
                `La velocidad máxima alcanzada fue de ${metrics.maxSpeedKmh.toFixed(1)} km/h. ` +
                `Se recomienda mantener velocidades más moderadas.`
            );
        }

        if (metrics.rotativoPercentage < 20 && metrics.totalDurationSeconds > 600) {
            recs.push(
                `El rotativo estuvo activo solo el ${metrics.rotativoPercentage.toFixed(1)}% del tiempo. ` +
                `Verificar el uso correcto del rotativo durante operaciones.`
            );
        }

        return recs;
    }
}
