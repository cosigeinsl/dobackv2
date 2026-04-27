/**
 * PDF Engine — Dashboard Report
 *
 * Informe de panel de control / resumen general.
 * Estructura:
 *   1. Portada
 *   2. KPIs generales
 *   3. Mapa de eventos
 *   4. Distribución por severidad + evolución temporal (gráficas)
 *   5. Ranking de vehículos
 *   6. Eventos recientes (tabla)
 *   7. Distribución operativa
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
import { ReportDataCollector } from '../data/ReportDataCollector';
import { MetricsCalculator } from '../data/MetricsCalculator';
import { COMPANY } from '../branding';
import type { DashboardReportConfig, ReportMetadata, TableConfig, DashboardData } from '../types';
import { logger } from '../../utils/logger';
import { generateReportId } from '../../utils/report/getSystemVersion';
import { PDF_EVENT_LIMITS } from '../../utils/pdfLimits';
import { prisma } from '../../lib/prisma';

// ────────────────────────────────────────
// Helpers
// ────────────────────────────────────────

function formatTimestamp(date: Date): string {
    return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatDate(date: Date): string {
    return date.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });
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
    };
    return MAP[type] ?? type.replace(/_/g, ' ').substring(0, 25);
}

// ────────────────────────────────────────
// DashboardReport
// ────────────────────────────────────────

export class DashboardReport {
    static async generate(
        config: DashboardReportConfig
    ): Promise<{ filePath: string; size: number; downloadUrl: string }> {
        const opts = config.options ?? {};

        const data = await ReportDataCollector.collectDashboardData(
            config.organizationId,
            config.dateRange,
            config.vehicleIds
        );

        const dateStart = formatDate(config.dateRange.start);
        const dateEnd = formatDate(config.dateRange.end);

        const metadata: ReportMetadata = {
            title: 'Panel de Control',
            subtitle: `Periodo: ${dateStart} — ${dateEnd}`,
            reportId: generateReportId(),
            generatedAt: new Date(),
            organizationName: await this.getOrgName(config.organizationId),
            organizationId: config.organizationId,
            systemVersion: `${COMPANY.product} — ${COMPANY.name}`,
        };

        const layout = new PDFLayoutEngine({ metadata, hasCoverPage: true });

        // ── 1. Cover ──
        CoverRenderer.render(layout, {
            metadata,
            details: [
                { label: 'Periodo', value: `${dateStart} — ${dateEnd}` },
                { label: 'Sesiones', value: String(data.totalSessions) },
                { label: 'Vehículos', value: String(data.vehicleSummaries.length) },
            ],
        });

        // ── 2. KPIs ──
        if (opts.includeKPIs !== false) {
            SectionRenderer.renderTitle(layout, 'Indicadores Clave');

            const kpis: KPICard[] = [
                { label: 'Sesiones', value: String(data.totalSessions), category: 'info' },
                { label: 'Distancia Total', value: data.totalDistanceKm.toFixed(1), unit: 'km', category: 'info' },
                { label: 'Tiempo Total', value: MetricsCalculator.formatDuration(data.totalDurationSeconds), category: 'info' },
                { label: 'Vel. Promedio', value: data.avgSpeedKmh.toFixed(1), unit: 'km/h', category: 'neutral' },
                { label: 'Vel. Máxima', value: data.maxSpeedKmh.toFixed(1), unit: 'km/h',
                    category: data.maxSpeedKmh > 100 ? 'warning' : 'neutral' },
                { label: 'Eventos Estabilidad', value: String(data.totalStabilityEvents),
                    category: data.totalStabilityEvents > 50 ? 'danger' : data.totalStabilityEvents > 10 ? 'warning' : 'success' },
                { label: 'Excesos Velocidad', value: String(data.totalSpeedViolations),
                    category: data.totalSpeedViolations > 20 ? 'danger' : data.totalSpeedViolations > 5 ? 'warning' : 'success' },
                { label: 'Eventos Graves', value: String(data.eventsBySeverity.grave),
                    category: data.eventsBySeverity.grave > 0 ? 'danger' : 'success' },
                { label: 'Eventos Geocerca', value: String(data.totalGeofenceEvents), category: 'neutral' },
            ];

            KPIRenderer.render(layout, kpis);
        }

        // ── 3. Mapa de eventos ──
        if (opts.includeMap !== false && data.allGpsPoints.length > 0) {
            SectionRenderer.renderTitle(layout, 'Mapa de Actividad');

            const eventMarkers = data.recentEvents
                .filter(e => e.lat && e.lon && (e.severity === 'GRAVE' || e.severity === 'MODERADA'))
                .slice(0, 50)
                .map(e => ({ lat: e.lat, lon: e.lon, severity: e.severity, type: e.type }));

            const mapBuffer = await StaticMapGenerator.generateRouteMap({
                gpsPoints: data.allGpsPoints,
                events: eventMarkers,
                width: 800,
                height: 400,
                showStartEndMarkers: false,
            });

            await MapRenderer.render(layout, mapBuffer, {
                title: 'Distribución geográfica de actividad y eventos',
                legend: [
                    { color: '#EF4444', label: 'Evento Grave' },
                    { color: '#FB923C', label: 'Evento Moderado' },
                ],
            });
        }

        // ── 4. Gráficas ──
        if (opts.includeCharts !== false) {
            // Severity distribution
            if (data.totalStabilityEvents > 0) {
                const sevChart = await ChartGenerator.generateSeverityChart(data.eventsBySeverity);
                await ChartRenderer.render(layout, sevChart, {
                    title: 'Distribución de Eventos por Severidad',
                    maxHeight: 200,
                });
            }

            // Temporal evolution
            if (data.eventsByDay.length > 1) {
                const evoChart = await ChartGenerator.generate({
                    type: 'line',
                    data: {
                        labels: data.eventsByDay.map(d => d.date.substring(5)), // MM-DD
                        datasets: [{
                            label: 'Eventos por día',
                            data: data.eventsByDay.map(d => d.count),
                            borderColor: '#3B82F6',
                            backgroundColor: 'rgba(59,130,246,0.1)',
                            fill: true,
                            tension: 0.3,
                        }],
                    },
                    options: {
                        plugins: { title: { display: false } },
                        scales: {
                            y: { beginAtZero: true, ticks: { stepSize: 1 } },
                        },
                    },
                }, { width: 800, height: 300 });

                await ChartRenderer.render(layout, evoChart, {
                    title: 'Evolución Temporal de Eventos',
                    caption: 'Número de eventos de estabilidad por día.',
                });
            }
        }

        // ── 5. Ranking de vehículos ──
        if (data.vehicleSummaries.length > 0) {
            SectionRenderer.renderTitle(layout, 'Ranking de Vehículos');

            const vehicleTable: TableConfig = {
                headers: ['Vehículo', 'Sesiones', 'Distancia', 'Vel. Máx.', 'Eventos', 'Graves'],
                columnWidths: [0.28, 0.12, 0.16, 0.14, 0.15, 0.15],
                rows: data.vehicleSummaries.slice(0, 20).map(v => [
                    v.vehicleName.substring(0, 30),
                    String(v.sessionCount),
                    MetricsCalculator.formatDistance(v.totalDistanceKm),
                    MetricsCalculator.formatSpeed(v.maxSpeedKmh),
                    String(v.stabilityEventCount + v.speedViolationCount),
                    String(v.graveEventCount),
                ]),
                highlightRows: data.vehicleSummaries
                    .slice(0, 20)
                    .map((v, i) => v.graveEventCount > 0 ? i : -1)
                    .filter(i => i >= 0),
            };

            TableRenderer.render(layout, vehicleTable);
        }

        // ── 6. Eventos recientes ──
        if (opts.includeEvents !== false && data.recentEvents.length > 0) {
            SectionRenderer.renderTitle(layout, 'Eventos Recientes');

            const eventsTable: TableConfig = {
                headers: ['Fecha', 'Tipo', 'Severidad', 'Ubicación'],
                columnWidths: [0.18, 0.22, 0.14, 0.46],
                rows: data.recentEvents.slice(0, PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE).map(e => [
                    `${formatDate(e.timestamp)} ${formatTimestamp(e.timestamp)}`,
                    formatEventType(e.type),
                    e.severity,
                    (e.location || '-').substring(0, 50),
                ]),
                footnote: data.recentEvents.length > PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE
                    ? `Mostrando ${PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE} de ${data.totalStabilityEvents} eventos.`
                    : undefined,
            };

            TableRenderer.render(layout, eventsTable);
        }

        // ── 7. Recomendaciones ──
        if (opts.includeRecommendations !== false) {
            SectionRenderer.renderTitle(layout, 'Recomendaciones');

            const recs = this.generateRecommendations(data);
            if (recs.length > 0) {
                NarrativeRenderer.renderRecommendations(layout, recs);
            } else {
                SectionRenderer.renderParagraph(layout, 'No se detectaron areas que requieran atencion inmediata.');
            }
        }

        // ── Finalize ──
        const pdfBuffer = await layout.finalize();

        const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
        await fs.mkdir(reportsDir, { recursive: true });

        const fileName = `dashboard-${config.organizationId.substring(0, 8)}-${Date.now()}.pdf`;
        const filePath = path.join(reportsDir, fileName);
        await fs.writeFile(filePath, pdfBuffer);

        logger.info('DashboardReport: PDF generated', { filePath, size: pdfBuffer.length, pages: layout.totalPages });

        return {
            filePath,
            size: pdfBuffer.length,
            downloadUrl: `/api/v2/reports/download/${encodeURIComponent(fileName)}`,
        };
    }

    // ── Private helpers ──

    private static async getOrgName(orgId: string): Promise<string> {
        try {
            const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } });
            return org?.name ?? 'Organización';
        } catch {
            return 'Organización';
        }
    }

    private static generateRecommendations(data: DashboardData): string[] {
        const recs: string[] = [];

        if (data.eventsBySeverity.grave > 0) {
            recs.push(
                `Se detectaron ${data.eventsBySeverity.grave} evento(s) de severidad GRAVE en el periodo. ` +
                `Se recomienda revisar las sesiones afectadas y reforzar las técnicas de conducción.`
            );
        }

        if (data.totalSpeedViolations > 10) {
            recs.push(
                `Se registraron ${data.totalSpeedViolations} excesos de velocidad. ` +
                `Se recomienda implementar controles de velocidad más estrictos.`
            );
        }

        if (data.maxSpeedKmh > 120) {
            recs.push(
                `La velocidad máxima registrada fue de ${data.maxSpeedKmh.toFixed(1)} km/h. ` +
                `Se recomienda investigar las circunstancias de esta velocidad.`
            );
        }

        // Vehicle-specific recommendations
        const problematicVehicles = data.vehicleSummaries
            .filter(v => v.graveEventCount > 2)
            .slice(0, 3);

        if (problematicVehicles.length > 0) {
            const names = problematicVehicles.map(v => v.vehicleName).join(', ');
            recs.push(
                `Los vehículos ${names} presentan múltiples eventos graves. ` +
                `Se recomienda una revisión técnica y formativa prioritaria.`
            );
        }

        if (data.eventsByDay.length > 5) {
            const avgPerDay = data.totalStabilityEvents / data.eventsByDay.length;
            if (avgPerDay > 5) {
                recs.push(
                    `El promedio de eventos diarios es de ${avgPerDay.toFixed(1)}. ` +
                    `Se recomienda analizar las causas recurrentes para reducir la incidencia.`
                );
            }
        }

        return recs;
    }
}
