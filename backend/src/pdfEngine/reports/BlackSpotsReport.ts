/**
 * PDF Engine — Black Spots Report
 *
 * Informe de puntos negros (zonas con alta concentración de eventos).
 * Estructura:
 *   1. Portada
 *   2. KPIs de puntos negros
 *   3. Mapa de puntos negros
 *   4. Ranking de puntos negros (tabla)
 *   5. Detalle por punto negro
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
import { MapRenderer } from '../renderers/MapRenderer';
import { NarrativeRenderer } from '../renderers/NarrativeRenderer';
import { StaticMapGenerator } from '../maps/StaticMapGenerator';
import { ChartGenerator } from '../charts/ChartGenerator';
import { ReportDataCollector } from '../data/ReportDataCollector';
import { COMPANY } from '../branding';
import type { BlackSpotsReportConfig, ReportMetadata, TableConfig, BlackSpot } from '../types';
import { logger } from '../../utils/logger';
import { generateReportId } from '../../utils/report/getSystemVersion';
import { prisma } from '../../lib/prisma';

// ────────────────────────────────────────
// Helpers
// ────────────────────────────────────────

function formatEventType(type: string): string {
    const MAP: Record<string, string> = {
        INCLINACION_LATERAL_EXCESIVA: 'Inclinación lateral',
        CURVA_ALTA_VELOCIDAD: 'Curva alta vel.',
        MANIOBRA_LATERAL_BRUSCA: 'Maniobra lateral',
        IMPACTO_O_BACHE: 'Impacto/bache',
        PENDIENTE_O_CABECEO_BRUSCO: 'Pendiente/cabeceo',
        CARGA_DINAMICA_ELEVADA: 'Carga dinámica',
        RIESGO_VUELCO_GENERAL: 'Riesgo vuelco',
    };
    return MAP[type] ?? type.replace(/_/g, ' ').substring(0, 25);
}

// ────────────────────────────────────────
// BlackSpotsReport
// ────────────────────────────────────────

export class BlackSpotsReport {
    static async generate(
        config: BlackSpotsReportConfig
    ): Promise<{ filePath: string; size: number; downloadUrl: string }> {
        const opts = config.options ?? {};
        const minCount = config.minEventCount ?? 3;

        const data = await ReportDataCollector.collectBlackSpotsData(
            config.organizationId,
            config.dateRange,
            config.vehicleIds,
            minCount
        );

        const dateStart = config.dateRange.start.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });
        const dateEnd = config.dateRange.end.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });

        const metadata: ReportMetadata = {
            title: 'Informe de Puntos Negros',
            subtitle: `${data.blackSpots.length} zonas de riesgo identificadas`,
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
                { label: 'Puntos Negros', value: String(data.blackSpots.length) },
                { label: 'Total Eventos', value: String(data.totalEvents) },
                { label: 'Umbral Mínimo', value: `${minCount} eventos` },
            ],
        });

        // ── 2. KPIs ──
        SectionRenderer.renderTitle(layout, 'Resumen de Puntos Negros');

        const totalGrave = data.blackSpots.reduce((sum, bs) => sum + bs.graveCount, 0);
        const totalEvents = data.blackSpots.reduce((sum, bs) => sum + bs.eventCount, 0);
        const uniqueVehicles = new Set(data.blackSpots.flatMap(bs => bs.vehicleNames)).size;

        const kpis: KPICard[] = [
            { label: 'Puntos Negros', value: String(data.blackSpots.length),
                category: data.blackSpots.length > 10 ? 'danger' : data.blackSpots.length > 3 ? 'warning' : 'info' },
            { label: 'Eventos en P.N.', value: String(totalEvents), category: 'warning' },
            { label: 'Eventos Graves', value: String(totalGrave),
                category: totalGrave > 0 ? 'danger' : 'success' },
            { label: 'Vehículos Afect.', value: String(uniqueVehicles), category: 'info' },
            { label: 'Peor Punto', value: data.blackSpots.length > 0 ? String(data.blackSpots[0].eventCount) : '0',
                unit: 'eventos', category: 'danger' },
            { label: 'Total Eventos', value: String(data.totalEvents), category: 'neutral' },
        ];

        KPIRenderer.render(layout, kpis);

        // ── 3. Mapa de puntos negros ──
        if (opts.includeMap !== false && data.gpsPoints.length > 0) {
            SectionRenderer.renderTitle(layout, 'Mapa de Puntos Negros');

            const eventMarkers = data.blackSpots.map(bs => ({
                lat: bs.lat,
                lon: bs.lon,
                severity: bs.graveCount > 0 ? 'GRAVE' as const : bs.moderadaCount > 0 ? 'MODERADA' as const : 'LEVE' as const,
                type: `${bs.eventCount} eventos`,
            }));

            const mapBuffer = await StaticMapGenerator.generateRouteMap({
                gpsPoints: data.gpsPoints,
                events: eventMarkers,
                width: 800,
                height: 450,
                showStartEndMarkers: false,
            });

            await MapRenderer.render(layout, mapBuffer, {
                title: 'Ubicación de puntos negros por severidad',
                legend: [
                    { color: '#EF4444', label: 'Con eventos graves' },
                    { color: '#FB923C', label: 'Con eventos moderados' },
                    { color: '#EAB308', label: 'Solo eventos leves' },
                ],
            });
        }

        // ── 4. Ranking de puntos negros ──
        SectionRenderer.renderTitle(layout, 'Ranking de Puntos Negros');

        const rankingTable: TableConfig = {
            headers: ['#', 'Ubicación', 'Eventos', 'Graves', 'Moderados', 'Vehículos'],
            columnWidths: [0.06, 0.38, 0.12, 0.12, 0.14, 0.18],
            rows: data.blackSpots.slice(0, 30).map((bs, idx) => [
                String(idx + 1),
                bs.location.substring(0, 40),
                String(bs.eventCount),
                String(bs.graveCount),
                String(bs.moderadaCount),
                bs.vehicleNames.slice(0, 3).join(', ').substring(0, 20),
            ]),
            highlightRows: data.blackSpots
                .slice(0, 30)
                .map((bs, i) => bs.graveCount > 0 ? i : -1)
                .filter(i => i >= 0),
        };

        TableRenderer.render(layout, rankingTable);

        // ── 5. Detalle por punto negro (top 10) ──
        if (opts.includeDetails !== false) {
            const topSpots = data.blackSpots.slice(0, 10);

            if (topSpots.length > 0) {
                SectionRenderer.renderTitle(layout, 'Detalle de Puntos Negros Principales');

                for (let i = 0; i < topSpots.length; i++) {
                    const bs = topSpots[i];
                    SectionRenderer.renderSubtitle(layout, `${i + 1}. ${bs.location.substring(0, 50)}`);

                    const info = [
                        `Total eventos: ${bs.eventCount} (Graves: ${bs.graveCount}, Moderados: ${bs.moderadaCount}, Leves: ${bs.leveCount})`,
                        `Tipos de evento: ${bs.eventTypes.map(formatEventType).join(', ')}`,
                        `Vehículos: ${bs.vehicleNames.join(', ')}`,
                    ];

                    SectionRenderer.renderBulletList(layout, info);
                }
            }
        }

        // ── 6. Gráfica top 10 ──
        if (data.blackSpots.length > 1) {
            const top10 = data.blackSpots.slice(0, 10);
            const bsChart = await ChartGenerator.generate({
                type: 'horizontalBar',
                data: {
                    labels: top10.map((bs, i) => `#${i + 1} ${bs.location.substring(0, 20)}`),
                    datasets: [
                        { label: 'Graves', data: top10.map(bs => bs.graveCount), backgroundColor: '#EF4444' },
                        { label: 'Moderados', data: top10.map(bs => bs.moderadaCount), backgroundColor: '#FB923C' },
                        { label: 'Leves', data: top10.map(bs => bs.leveCount), backgroundColor: '#EAB308' },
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
            }, { width: 800, height: 350 });

            await ChartRenderer.render(layout, bsChart, {
                title: 'Top 10 Puntos Negros por Severidad',
            });
        }

        // ── 7. Recomendaciones ──
        if (opts.includeRecommendations !== false) {
            SectionRenderer.renderTitle(layout, 'Recomendaciones');

            const recs = this.generateRecommendations(data.blackSpots, data.totalEvents);
            if (recs.length > 0) {
                NarrativeRenderer.renderRecommendations(layout, recs);
            } else {
                SectionRenderer.renderParagraph(layout, 'No se identificaron puntos negros significativos en el periodo.');
            }
        }

        // ── Finalize ──
        const pdfBuffer = await layout.finalize();

        const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
        await fs.mkdir(reportsDir, { recursive: true });

        const fileName = `blackspots-${config.organizationId.substring(0, 8)}-${Date.now()}.pdf`;
        const filePath = path.join(reportsDir, fileName);
        await fs.writeFile(filePath, pdfBuffer);

        logger.info('BlackSpotsReport: PDF generated', { filePath, size: pdfBuffer.length, pages: layout.totalPages });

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

    private static generateRecommendations(blackSpots: BlackSpot[], totalEvents: number): string[] {
        const recs: string[] = [];

        if (blackSpots.length === 0) return recs;

        // Worst spot
        const worst = blackSpots[0];
        if (worst.eventCount > 5) {
            recs.push(
                `El punto negro principal (${worst.location.substring(0, 40)}) acumula ${worst.eventCount} eventos. ` +
                `Se recomienda una inspección de la vía y señalización preventiva.`
            );
        }

        // Spots with grave events
        const graveSpots = blackSpots.filter(bs => bs.graveCount > 0);
        if (graveSpots.length > 0) {
            recs.push(
                `${graveSpots.length} punto(s) negro(s) tienen eventos de severidad GRAVE. ` +
                `Estas zonas requieren acción prioritaria: reducción de velocidad, formación específica o señalización.`
            );
        }

        // Multi-vehicle spots
        const multiVehicleSpots = blackSpots.filter(bs => bs.vehicleNames.length > 1);
        if (multiVehicleSpots.length > 0) {
            recs.push(
                `${multiVehicleSpots.length} punto(s) negro(s) afectan a múltiples vehículos, ` +
                `lo que sugiere que el riesgo está asociado a la vía, no al conductor.`
            );
        }

        // Concentration
        const eventsInBlackSpots = blackSpots.reduce((sum, bs) => sum + bs.eventCount, 0);
        if (totalEvents > 0) {
            const pct = (eventsInBlackSpots / totalEvents) * 100;
            if (pct > 30) {
                recs.push(
                    `El ${pct.toFixed(1)}% de todos los eventos se concentra en puntos negros. ` +
                    `Actuar sobre estas zonas podría reducir significativamente la incidencia global.`
                );
            }
        }

        return recs;
    }
}
