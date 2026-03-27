/**
 * PDF Engine — Speed Analysis Report
 *
 * Informe de análisis de excesos de velocidad.
 * Estructura:
 *   1. Portada
 *   2. KPIs de velocidad
 *   3. Mapa de hotspots
 *   4. Distribución por tipo de vía + severidad (gráficas)
 *   5. Evolución temporal
 *   6. Tabla detallada de excesos
 *   7. Recomendaciones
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
import type {
    SpeedAnalysisReportConfig, ReportMetadata, TableConfig, UnifiedEvent,
    SpeedViolationDetails,
} from '../types';
import { logger } from '../../utils/logger';
import { generateReportId } from '../../utils/report/getSystemVersion';
import { PDF_EVENT_LIMITS } from '../../utils/pdfLimits';
import { prisma } from '../../lib/prisma';

// ────────────────────────────────────────
// Helpers
// ────────────────────────────────────────

function formatTimestamp(date: Date): string {
    return date.toLocaleDateString('es-ES', {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
}

// ────────────────────────────────────────
// SpeedAnalysisReport
// ────────────────────────────────────────

export class SpeedAnalysisReport {
    static async generate(
        config: SpeedAnalysisReportConfig
    ): Promise<{ filePath: string; size: number; downloadUrl: string }> {
        const opts = config.options ?? {};

        const data = await ReportDataCollector.collectSpeedData(
            config.organizationId,
            config.dateRange,
            config.vehicleIds
        );

        const dateStart = config.dateRange.start.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });
        const dateEnd = config.dateRange.end.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });

        const metadata: ReportMetadata = {
            title: 'Análisis de Velocidad',
            subtitle: `${data.violations.length} excesos detectados`,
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
                { label: 'Total Excesos', value: String(data.violations.length) },
                { label: 'Graves', value: String(data.bySeverity.grave) },
            ],
        });

        // ── 2. KPIs ──
        SectionRenderer.renderTitle(layout, 'Resumen de Velocidad');

        const avgExcess = data.violations.length > 0
            ? data.violations.reduce((sum, v) => {
                const d = v.details as SpeedViolationDetails;
                return sum + d.excess;
            }, 0) / data.violations.length
            : 0;

        const maxExcess = data.violations.reduce((max, v) => {
            const d = v.details as SpeedViolationDetails;
            return d.excess > max ? d.excess : max;
        }, 0);

        const kpis: KPICard[] = [
            { label: 'Total Excesos', value: String(data.violations.length),
                category: data.violations.length > 20 ? 'danger' : data.violations.length > 5 ? 'warning' : 'success' },
            { label: 'Excesos Graves', value: String(data.bySeverity.grave),
                category: data.bySeverity.grave > 0 ? 'danger' : 'success' },
            { label: 'Excesos Moderados', value: String(data.bySeverity.moderada), category: 'warning' },
            { label: 'Exceso Promedio', value: `+${avgExcess.toFixed(0)}`, unit: 'km/h', category: 'warning' },
            { label: 'Exceso Máximo', value: `+${maxExcess.toFixed(0)}`, unit: 'km/h',
                category: maxExcess > 30 ? 'danger' : 'warning' },
            { label: 'Tipos de Vía', value: String(data.byRoadType.length), category: 'info' },
        ];

        KPIRenderer.render(layout, kpis);

        // ── 3. Mapa de hotspots ──
        if (opts.includeMap !== false && data.gpsPoints.length > 0) {
            SectionRenderer.renderTitle(layout, 'Mapa de Excesos de Velocidad');

            const eventMarkers = data.violations
                .filter(v => v.lat && v.lon)
                .slice(0, 100)
                .map(v => ({ lat: v.lat, lon: v.lon, severity: v.severity, type: 'EXCESO_VELOCIDAD' }));

            const mapBuffer = await StaticMapGenerator.generateRouteMap({
                gpsPoints: data.gpsPoints,
                events: eventMarkers,
                width: 800,
                height: 400,
                showStartEndMarkers: false,
            });

            await MapRenderer.render(layout, mapBuffer, {
                title: 'Ubicación de excesos de velocidad',
                legend: [
                    { color: '#EF4444', label: 'Grave' },
                    { color: '#FB923C', label: 'Moderado' },
                    { color: '#EAB308', label: 'Leve' },
                ],
            });
        }

        // ── 4. Gráficas ──
        if (opts.includeCharts !== false) {
            // By road type
            if (data.byRoadType.length > 0) {
                const rtChart = await ChartGenerator.generateSpeedByRoadTypeChart(
                    data.byRoadType.map(rt => ({
                        roadType: rt.roadType,
                        count: rt.count,
                    }))
                );
                await ChartRenderer.render(layout, rtChart, {
                    title: 'Excesos por Tipo de Vía',
                    maxHeight: 220,
                });
            }

            // Severity distribution
            if (data.violations.length > 0) {
                const sevChart = await ChartGenerator.generateSeverityChart(data.bySeverity);
                await ChartRenderer.render(layout, sevChart, {
                    title: 'Distribución por Severidad',
                    maxHeight: 200,
                });
            }

            // Temporal evolution
            if (data.byDay.length > 1) {
                const evoChart = await ChartGenerator.generate({
                    type: 'bar',
                    data: {
                        labels: data.byDay.map(d => d.date.substring(5)),
                        datasets: [{
                            label: 'Excesos por día',
                            data: data.byDay.map(d => d.count),
                            backgroundColor: '#FB923C',
                        }],
                    },
                    options: {
                        plugins: { title: { display: false } },
                        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
                    },
                }, { width: 800, height: 250 });

                await ChartRenderer.render(layout, evoChart, {
                    title: 'Evolución Temporal de Excesos',
                });
            }
        }

        // ── 5. Tabla por tipo de vía ──
        if (data.byRoadType.length > 0) {
            SectionRenderer.renderTitle(layout, 'Análisis por Tipo de Vía');

            const roadTable: TableConfig = {
                headers: ['Tipo de Vía', 'Excesos', 'Exceso Promedio', '% del Total'],
                columnWidths: [0.35, 0.20, 0.25, 0.20],
                rows: data.byRoadType.map(rt => [
                    rt.roadType,
                    String(rt.count),
                    `+${rt.avgExcess.toFixed(1)} km/h`,
                    `${((rt.count / data.violations.length) * 100).toFixed(1)}%`,
                ]),
            };

            TableRenderer.render(layout, roadTable);
        }

        // ── 6. Tabla detallada ──
        if (opts.includeDetails !== false && data.violations.length > 0) {
            SectionRenderer.renderTitle(layout, 'Detalle de Excesos');

            const limited = data.violations.slice(0, PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE);
            const detailTable: TableConfig = {
                headers: ['Fecha', 'Vel. Real', 'Límite', 'Exceso', 'Tipo Vía', 'Ubicación'],
                columnWidths: [0.16, 0.10, 0.10, 0.10, 0.14, 0.40],
                rows: limited.map(v => {
                    const d = v.details as SpeedViolationDetails;
                    return [
                        formatTimestamp(v.timestamp),
                        `${d.actualSpeed.toFixed(0)} km/h`,
                        `${d.speedLimit.toFixed(0)} km/h`,
                        `+${d.excess.toFixed(0)} km/h`,
                        (d.roadType ?? '-').substring(0, 15),
                        (v.location || '-').substring(0, 45),
                    ];
                }),
                footnote: data.violations.length > limited.length
                    ? `Mostrando ${limited.length} de ${data.violations.length} excesos.`
                    : undefined,
            };

            TableRenderer.render(layout, detailTable);
        }

        // ── 7. Recomendaciones ──
        if (opts.includeRecommendations !== false) {
            SectionRenderer.renderTitle(layout, 'Recomendaciones');

            const recs = this.generateRecommendations(data);
            if (recs.length > 0) {
                NarrativeRenderer.renderRecommendations(layout, recs);
            } else {
                SectionRenderer.renderParagraph(layout, 'No se detectaron excesos significativos en el periodo.');
            }
        }

        // ── Finalize ──
        const pdfBuffer = await layout.finalize();

        const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
        await fs.mkdir(reportsDir, { recursive: true });

        const fileName = `speed-analysis-${config.organizationId.substring(0, 8)}-${Date.now()}.pdf`;
        const filePath = path.join(reportsDir, fileName);
        await fs.writeFile(filePath, pdfBuffer);

        logger.info('SpeedAnalysisReport: PDF generated', { filePath, size: pdfBuffer.length, pages: layout.totalPages });

        return {
            filePath,
            size: pdfBuffer.length,
            downloadUrl: `/api/v2/reports/download/${encodeURIComponent(fileName)}`,
        };
    }

    private static async getOrgName(orgId: string): Promise<string> {
        try {
            const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } });
            return org?.name ?? 'Organización';
        } catch {
            return 'Organización';
        }
    }

    private static generateRecommendations(data: Awaited<ReturnType<typeof ReportDataCollector.collectSpeedData>>): string[] {
        const recs: string[] = [];

        if (data.bySeverity.grave > 0) {
            recs.push(
                `Se detectaron ${data.bySeverity.grave} exceso(s) de velocidad de severidad GRAVE. ` +
                `Estos representan un riesgo elevado y requieren acción correctiva inmediata.`
            );
        }

        if (data.violations.length > 20) {
            recs.push(
                `El volumen total de ${data.violations.length} excesos indica un patrón recurrente. ` +
                `Se recomienda implementar alertas en tiempo real y formación específica.`
            );
        }

        // Most problematic road type
        if (data.byRoadType.length > 0 && data.byRoadType[0].count > 5) {
            const worst = data.byRoadType[0];
            recs.push(
                `El tipo de vía "${worst.roadType}" concentra ${worst.count} excesos ` +
                `con un exceso promedio de +${worst.avgExcess.toFixed(1)} km/h. ` +
                `Se recomienda especial atención en este tipo de vías.`
            );
        }

        // High average excess
        const avgExcess = data.violations.length > 0
            ? data.violations.reduce((sum, v) => {
                const d = v.details as SpeedViolationDetails;
                return sum + d.excess;
            }, 0) / data.violations.length
            : 0;

        if (avgExcess > 15) {
            recs.push(
                `El exceso promedio de +${avgExcess.toFixed(1)} km/h es significativo. ` +
                `Se recomienda revisar las condiciones de operación y la calibración de los límites.`
            );
        }

        return recs;
    }
}
