/**
 * PDF Engine — Events Report
 *
 * Informe detallado de eventos de estabilidad (y opcionalmente velocidad).
 * Estructura:
 *   1. Portada
 *   2. KPIs de eventos
 *   3. Mapa de eventos
 *   4. Distribución por severidad + tipo (gráficas)
 *   5. Evolución temporal
 *   6. Tabla detallada de eventos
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
import { COMPANY } from '../branding';
import type { EventsReportConfig, ReportMetadata, TableConfig, UnifiedEvent } from '../types';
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

function formatEventType(type: string): string {
    const MAP: Record<string, string> = {
        INCLINACION_LATERAL_EXCESIVA: 'Inclinación lateral excesiva',
        CURVA_ALTA_VELOCIDAD: 'Curva a alta velocidad',
        MANIOBRA_LATERAL_BRUSCA: 'Maniobra lateral brusca',
        IMPACTO_O_BACHE: 'Impacto o bache',
        PENDIENTE_O_CABECEO_BRUSCO: 'Pendiente / cabeceo brusco',
        CARGA_DINAMICA_ELEVADA: 'Carga dinámica elevada',
        RIESGO_VUELCO_GENERAL: 'Riesgo de vuelco general',
        EXCESO_VELOCIDAD: 'Exceso de velocidad',
    };
    return MAP[type] ?? type.replace(/_/g, ' ').substring(0, 30);
}

function formatEventTypeShort(type: string): string {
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
    return MAP[type] ?? type.replace(/_/g, ' ').substring(0, 20);
}

// ────────────────────────────────────────
// EventsReport
// ────────────────────────────────────────

export class EventsReport {
    static async generate(
        config: EventsReportConfig
    ): Promise<{ filePath: string; size: number; downloadUrl: string }> {
        const opts = config.options ?? {};

        const data = await ReportDataCollector.collectEventsData(
            config.organizationId,
            config.dateRange,
            config.vehicleIds,
            config.category,
            config.severity
        );

        const dateStart = config.dateRange.start.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });
        const dateEnd = config.dateRange.end.toLocaleDateString('es-ES', { year: 'numeric', month: 'short', day: 'numeric' });

        const categoryLabel = config.category
            ? config.category === 'stability' ? 'Estabilidad'
                : config.category === 'speed' ? 'Velocidad'
                    : 'Geocerca'
            : 'Todos';

        const metadata: ReportMetadata = {
            title: 'Informe de Eventos',
            subtitle: `${data.events.length} eventos (${categoryLabel})`,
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
                { label: 'Categoría', value: categoryLabel },
                { label: 'Total Eventos', value: String(data.events.length) },
                { label: 'Eventos Graves', value: String(data.eventsBySeverity.grave) },
            ],
        });

        // ── 2. KPIs ──
        SectionRenderer.renderTitle(layout, 'Resumen de Eventos');

        const kpis: KPICard[] = [
            { label: 'Total Eventos', value: String(data.events.length),
                category: data.events.length > 50 ? 'danger' : data.events.length > 10 ? 'warning' : 'success' },
            { label: 'Graves', value: String(data.eventsBySeverity.grave),
                category: data.eventsBySeverity.grave > 0 ? 'danger' : 'success' },
            { label: 'Moderados', value: String(data.eventsBySeverity.moderada), category: 'warning' },
            { label: 'Leves', value: String(data.eventsBySeverity.leve), category: 'neutral' },
            { label: 'Tipos de Evento', value: String(data.eventsByType.length), category: 'info' },
            { label: 'Días con Eventos', value: String(data.eventsByDay.length), category: 'info' },
        ];

        KPIRenderer.render(layout, kpis);

        // ── 3. Mapa de eventos ──
        if (opts.includeMap !== false && data.gpsPoints.length > 0) {
            SectionRenderer.renderTitle(layout, 'Mapa de Eventos');

            const eventMarkers = data.events
                .filter(e => e.lat && e.lon)
                .slice(0, 100)
                .map(e => ({ lat: e.lat, lon: e.lon, severity: e.severity, type: e.type }));

            const mapBuffer = await StaticMapGenerator.generateRouteMap({
                gpsPoints: data.gpsPoints.slice(0, 500),
                events: eventMarkers,
                width: 800,
                height: 400,
                showStartEndMarkers: false,
            });

            await MapRenderer.render(layout, mapBuffer, {
                title: 'Distribución geográfica de eventos',
                legend: [
                    { color: '#EF4444', label: 'Grave' },
                    { color: '#FB923C', label: 'Moderado' },
                    { color: '#EAB308', label: 'Leve' },
                ],
            });
        }

        // ── 4. Gráficas ──
        if (opts.includeCharts !== false && data.events.length > 0) {
            // Severity distribution
            const sevChart = await ChartGenerator.generateSeverityChart(data.eventsBySeverity);
            await ChartRenderer.render(layout, sevChart, {
                title: 'Distribución por Severidad',
                maxHeight: 200,
            });

            // By event type
            if (data.eventsByType.length > 1) {
                const typeChart = await ChartGenerator.generate({
                    type: 'horizontalBar',
                    data: {
                        labels: data.eventsByType.slice(0, 10).map(t => formatEventType(t.type).substring(0, 25)),
                        datasets: [{
                            label: 'Eventos',
                            data: data.eventsByType.slice(0, 10).map(t => t.count),
                            backgroundColor: '#3B82F6',
                        }],
                    },
                    options: {
                        indexAxis: 'y',
                        plugins: { title: { display: false } },
                        scales: { x: { beginAtZero: true, ticks: { stepSize: 1 } } },
                    },
                }, { width: 800, height: 300 });

                await ChartRenderer.render(layout, typeChart, {
                    title: 'Distribución por Tipo de Evento',
                });
            }

            // Temporal evolution
            if (data.eventsByDay.length > 1) {
                const evoChart = await ChartGenerator.generate({
                    type: 'line',
                    data: {
                        labels: data.eventsByDay.map(d => d.date.substring(5)),
                        datasets: [{
                            label: 'Eventos por día',
                            data: data.eventsByDay.map(d => d.count),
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

                await ChartRenderer.render(layout, evoChart, {
                    title: 'Evolución Temporal',
                    caption: 'Número de eventos por día en el periodo seleccionado.',
                });
            }
        }

        // ── 5. Tabla por tipo ──
        if (data.eventsByType.length > 0) {
            SectionRenderer.renderTitle(layout, 'Resumen por Tipo de Evento');

            const typeTable: TableConfig = {
                headers: ['Tipo de Evento', 'Total', '% del Total'],
                columnWidths: [0.50, 0.25, 0.25],
                rows: data.eventsByType.map(t => [
                    formatEventType(t.type),
                    String(t.count),
                    `${((t.count / data.events.length) * 100).toFixed(1)}%`,
                ]),
            };

            TableRenderer.render(layout, typeTable);
        }

        // ── 6. Tabla detallada ──
        if (opts.includeDetails !== false && data.events.length > 0) {
            SectionRenderer.renderTitle(layout, 'Detalle de Eventos');

            const limited = data.events.slice(0, PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE);
            const detailTable: TableConfig = {
                headers: ['Fecha', 'Tipo', 'Severidad', 'SI', 'Ubicación'],
                columnWidths: [0.18, 0.22, 0.12, 0.08, 0.40],
                rows: limited.map(e => [
                    formatTimestamp(e.timestamp),
                    formatEventTypeShort(e.type),
                    e.severity,
                    e.si?.toFixed(3) ?? '-',
                    (e.location || '-').substring(0, 45),
                ]),
                footnote: data.events.length > limited.length
                    ? `Mostrando ${limited.length} de ${data.events.length} eventos.`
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
                SectionRenderer.renderParagraph(layout, 'No se detectaron patrones que requieran atencion especial.');
            }
        }

        // ── Finalize ──
        const pdfBuffer = await layout.finalize();

        const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
        await fs.mkdir(reportsDir, { recursive: true });

        const fileName = `events-${config.organizationId.substring(0, 8)}-${Date.now()}.pdf`;
        const filePath = path.join(reportsDir, fileName);
        await fs.writeFile(filePath, pdfBuffer);

        logger.info('EventsReport: PDF generated', { filePath, size: pdfBuffer.length, pages: layout.totalPages });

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

    private static generateRecommendations(data: Awaited<ReturnType<typeof ReportDataCollector.collectEventsData>>): string[] {
        const recs: string[] = [];

        if (data.eventsBySeverity.grave > 0) {
            recs.push(
                `Se detectaron ${data.eventsBySeverity.grave} evento(s) de severidad GRAVE. ` +
                `Estos eventos representan riesgos críticos y requieren análisis individual.`
            );
        }

        // Dominant event type
        if (data.eventsByType.length > 0) {
            const dominant = data.eventsByType[0];
            const pct = (dominant.count / data.events.length) * 100;
            if (pct > 40) {
                recs.push(
                    `El tipo "${formatEventType(dominant.type)}" representa el ${pct.toFixed(1)}% de los eventos. ` +
                    `Se recomienda investigar las causas específicas de este tipo de evento.`
                );
            }
        }

        // Increasing trend
        if (data.eventsByDay.length >= 5) {
            const firstHalf = data.eventsByDay.slice(0, Math.floor(data.eventsByDay.length / 2));
            const secondHalf = data.eventsByDay.slice(Math.floor(data.eventsByDay.length / 2));
            const avgFirst = firstHalf.reduce((s, d) => s + d.count, 0) / firstHalf.length;
            const avgSecond = secondHalf.reduce((s, d) => s + d.count, 0) / secondHalf.length;

            if (avgSecond > avgFirst * 1.3) {
                recs.push(
                    `Se observa una tendencia al alza en el número de eventos diarios. ` +
                    `Se recomienda tomar medidas preventivas para revertir esta tendencia.`
                );
            } else if (avgSecond < avgFirst * 0.7) {
                recs.push(
                    `Se observa una tendencia positiva a la baja en el número de eventos diarios. ` +
                    `Las medidas implementadas parecen estar dando resultado.`
                );
            }
        }

        // High volume
        if (data.events.length > 100) {
            recs.push(
                `El volumen de ${data.events.length} eventos es significativo. ` +
                `Se recomienda priorizar la revisión de los eventos graves y ` +
                `establecer un plan de acción para los tipos más frecuentes.`
            );
        }

        return recs;
    }
}
