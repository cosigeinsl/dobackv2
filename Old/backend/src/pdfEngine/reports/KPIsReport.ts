/**
 * PDF Engine — KPIs Report
 *
 * Informe de indicadores clave de rendimiento por vehículo y periodo.
 * Usa AdvancedVehicleKPI como fuente principal.
 * Estructura:
 *   1. Portada
 *   2. KPIs globales
 *   3. Evolución temporal (gráficas)
 *   4. Ranking de vehículos (tabla)
 *   5. Detalle por vehículo
 *   6. Recomendaciones
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { PDFLayoutEngine } from '../PDFLayoutEngine';
import { CoverRenderer } from '../renderers/CoverRenderer';
import { SectionRenderer } from '../renderers/SectionRenderer';
import { KPIRenderer, type KPICard } from '../renderers/KPIRenderer';
import { TableRenderer } from '../renderers/TableRenderer';
import { ChartRenderer } from '../renderers/ChartRenderer';
import { NarrativeRenderer } from '../renderers/NarrativeRenderer';
import { ChartGenerator } from '../charts/ChartGenerator';
import { ReportDataCollector } from '../data/ReportDataCollector';
import { MetricsCalculator } from '../data/MetricsCalculator';
import { COMPANY } from '../branding';
import type { KPIsReportConfig, ReportMetadata, TableConfig, VehicleSummary } from '../types';
import { logger } from '../../utils/logger';
import { generateReportId } from '../../utils/report/getSystemVersion';
import { prisma } from '../../lib/prisma';

// ────────────────────────────────────────
// KPIsReport
// ────────────────────────────────────────

export class KPIsReport {
    static async generate(
        config: KPIsReportConfig
    ): Promise<{ filePath: string; size: number; downloadUrl: string }> {
        const opts = config.options ?? {};

        const data = await ReportDataCollector.collectKPIsData(
            config.organizationId,
            config.dateRange,
            config.vehicleIds
        );

        const dateStart = config.dateRange.start.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });
        const dateEnd = config.dateRange.end.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });

        const metadata: ReportMetadata = {
            title: 'Indicadores Clave de Rendimiento',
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
                { label: 'Vehículos', value: String(data.vehicleSummaries.length) },
                { label: 'Distancia Total', value: MetricsCalculator.formatDistance(data.totals.totalDistanceKm) },
            ],
        });

        // ── 2. KPIs Globales ──
        SectionRenderer.renderTitle(layout, 'Resumen Global');

        const { totals } = data;
        const kpis: KPICard[] = [
            { label: 'Distancia Total', value: totals.totalDistanceKm.toFixed(1), unit: 'km', category: 'info' },
            { label: 'Tiempo Total', value: MetricsCalculator.formatDuration(totals.totalDurationSeconds), category: 'info' },
            { label: 'Vel. Promedio', value: totals.avgSpeedKmh.toFixed(1), unit: 'km/h', category: 'neutral' },
            { label: 'Eventos Estabilidad', value: String(totals.totalStabilityEvents),
                category: totals.totalStabilityEvents > 50 ? 'danger' : totals.totalStabilityEvents > 10 ? 'warning' : 'success' },
            { label: 'Excesos Velocidad', value: String(totals.totalSpeedViolations),
                category: totals.totalSpeedViolations > 20 ? 'danger' : totals.totalSpeedViolations > 5 ? 'warning' : 'success' },
            { label: 'Rotativo Promedio', value: MetricsCalculator.formatPercentage(totals.avgRotativoPercentage),
                category: totals.avgRotativoPercentage > 50 ? 'success' : 'neutral' },
        ];

        KPIRenderer.render(layout, kpis);

        // ── 3. Gráficas de evolución ──
        if (opts.includeCharts !== false && data.kpisByDay.length > 1) {
            SectionRenderer.renderTitle(layout, 'Evolución Temporal');

            // Distance per day
            const distChart = await ChartGenerator.generate({
                type: 'bar',
                data: {
                    labels: data.kpisByDay.map(d => d.date.substring(5)),
                    datasets: [{
                        label: 'Distancia (km)',
                        data: data.kpisByDay.map(d => Number(d.distance.toFixed(1))),
                        backgroundColor: '#3B82F6',
                    }],
                },
                options: {
                    plugins: { title: { display: false } },
                    scales: { y: { beginAtZero: true } },
                },
            }, { width: 800, height: 250 });

            await ChartRenderer.render(layout, distChart, {
                title: 'Distancia Recorrida por Día',
            });

            // Events per day
            const evtChart = await ChartGenerator.generate({
                type: 'line',
                data: {
                    labels: data.kpisByDay.map(d => d.date.substring(5)),
                    datasets: [{
                        label: 'Eventos por día',
                        data: data.kpisByDay.map(d => d.events),
                        borderColor: '#EF4444',
                        backgroundColor: 'rgba(239,68,68,0.1)',
                        fill: true,
                        tension: 0.3,
                    }],
                },
                options: {
                    plugins: { title: { display: false } },
                    scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
                },
            }, { width: 800, height: 250 });

            await ChartRenderer.render(layout, evtChart, {
                title: 'Eventos de Estabilidad por Día',
            });
        }

        // ── 4. Ranking de vehículos ──
        if (opts.includeVehicleRanking !== false && data.vehicleSummaries.length > 0) {
            SectionRenderer.renderTitle(layout, 'Ranking de Vehículos');

            const vehicleTable: TableConfig = {
                headers: ['Vehículo', 'Distancia', 'Tiempo', 'Vel. Máx.', 'Eventos', 'Exc. Vel.', 'Graves'],
                columnWidths: [0.22, 0.14, 0.14, 0.12, 0.12, 0.12, 0.14],
                rows: data.vehicleSummaries.map(v => [
                    v.vehicleName.substring(0, 25),
                    MetricsCalculator.formatDistance(v.totalDistanceKm),
                    MetricsCalculator.formatDuration(v.totalDurationSeconds),
                    MetricsCalculator.formatSpeed(v.maxSpeedKmh),
                    String(v.stabilityEventCount),
                    String(v.speedViolationCount),
                    String(v.graveEventCount),
                ]),
                highlightRows: data.vehicleSummaries
                    .map((v, i) => v.graveEventCount > 0 ? i : -1)
                    .filter(i => i >= 0),
            };

            TableRenderer.render(layout, vehicleTable);

            // Vehicle comparison chart (top 10 by events)
            if (data.vehicleSummaries.length > 1 && opts.includeCharts !== false) {
                const top10 = data.vehicleSummaries
                    .sort((a, b) => (b.stabilityEventCount + b.speedViolationCount) - (a.stabilityEventCount + a.speedViolationCount))
                    .slice(0, 10);

                const vehChart = await ChartGenerator.generate({
                    type: 'horizontalBar',
                    data: {
                        labels: top10.map(v => v.vehicleName.substring(0, 15)),
                        datasets: [
                            { label: 'Estabilidad', data: top10.map(v => v.stabilityEventCount), backgroundColor: '#FB923C' },
                            { label: 'Velocidad', data: top10.map(v => v.speedViolationCount), backgroundColor: '#3B82F6' },
                        ],
                    },
                    options: {
                        indexAxis: 'y',
                        plugins: { title: { display: false } },
                        scales: {
                            x: { stacked: true, beginAtZero: true, ticks: { stepSize: 1 } },
                            y: { stacked: true },
                        },
                    },
                }, { width: 800, height: 300 });

                await ChartRenderer.render(layout, vehChart, {
                    title: 'Eventos por Vehículo (Top 10)',
                });
            }
        }

        // ── 5. Recomendaciones ──
        if (opts.includeRecommendations !== false) {
            SectionRenderer.renderTitle(layout, 'Recomendaciones');

            const recs = this.generateRecommendations(data.vehicleSummaries, data.totals);
            if (recs.length > 0) {
                NarrativeRenderer.renderRecommendations(layout, recs);
            } else {
                SectionRenderer.renderParagraph(layout, 'Los indicadores se encuentran dentro de los rangos esperados.');
            }
        }

        // ── Finalize ──
        const pdfBuffer = await layout.finalize();

        const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
        await fs.mkdir(reportsDir, { recursive: true });

        const fileName = `kpis-${config.organizationId.substring(0, 8)}-${Date.now()}.pdf`;
        const filePath = path.join(reportsDir, fileName);
        await fs.writeFile(filePath, pdfBuffer);

        logger.info('KPIsReport: PDF generated', { filePath, size: pdfBuffer.length, pages: layout.totalPages });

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

    private static generateRecommendations(
        vehicles: VehicleSummary[],
        totals: { totalStabilityEvents: number; totalSpeedViolations: number; avgRotativoPercentage: number }
    ): string[] {
        const recs: string[] = [];

        // Vehicles with grave events
        const graveVehicles = vehicles.filter(v => v.graveEventCount > 2);
        if (graveVehicles.length > 0) {
            const names = graveVehicles.slice(0, 3).map(v => v.vehicleName).join(', ');
            recs.push(
                `Los vehículos ${names} presentan múltiples eventos graves. ` +
                `Se recomienda revisión técnica y formación específica para los conductores asignados.`
            );
        }

        // High speed violations
        const speedProblematic = vehicles.filter(v => v.speedViolationCount > 10);
        if (speedProblematic.length > 0) {
            recs.push(
                `${speedProblematic.length} vehículo(s) superan los 10 excesos de velocidad. ` +
                `Se recomienda implementar limitadores de velocidad o alertas más restrictivas.`
            );
        }

        // Low rotativo usage
        if (totals.avgRotativoPercentage < 30 && totals.avgRotativoPercentage > 0) {
            recs.push(
                `El uso promedio del rotativo es del ${totals.avgRotativoPercentage.toFixed(1)}%. ` +
                `Se recomienda verificar que el rotativo se activa durante todas las operaciones de emergencia.`
            );
        }

        // Overall event rate
        if (totals.totalStabilityEvents > 0 && vehicles.length > 0) {
            const avgEventsPerVehicle = totals.totalStabilityEvents / vehicles.length;
            if (avgEventsPerVehicle > 10) {
                recs.push(
                    `El promedio de eventos por vehículo es de ${avgEventsPerVehicle.toFixed(1)}. ` +
                    `Se recomienda un programa de formación general para reducir la incidencia.`
                );
            }
        }

        return recs;
    }
}
