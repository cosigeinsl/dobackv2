/**
 * PDF Engine — Comparator Report (Dual Session)
 *
 * Informe comparativo de dos sesiones. Rediseñado:
 *   - SIN cronología narrativa
 *   - Rotativo con datos REALES (RotativoMeasurement + fallback OperationalKey)
 *   - Secciones separadas: estabilidad, velocidad, geocercas
 *   - Tabla comparativa de métricas con indicadores de tendencia
 *
 * Estructura:
 *   1. Portada dual
 *   2. Resumen comparativo (tabla A vs B con KPIs)
 *   3. Mapa dual (ruta A azul, ruta B roja)
 *   4. Estabilidad (tablas A + B, gráfica SI comparativa)
 *   5. Velocidad (tablas A + B)
 *   6. Geocercas (tablas A + B)
 *   7. Operativa (claves + rotativo A vs B)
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
import { COMPANY, MAP_COLORS } from '../branding';
import type {
    ComparatorReportConfig, ReportMetadata, MetricComparison,
    UnifiedEvent, TableConfig,
} from '../types';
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

function determineTrend(
    valueA: number,
    valueB: number,
    lowerIsBetter: boolean
): 'better' | 'worse' | 'neutral' {
    const diff = Math.abs(valueA - valueB);
    const base = Math.max(Math.abs(valueA), Math.abs(valueB), 1);
    if (diff / base < 0.05) return 'neutral'; // <5% difference = neutral

    if (lowerIsBetter) {
        return valueA < valueB ? 'better' : 'worse';
    }
    return valueA > valueB ? 'better' : 'worse';
}

function buildMetricComparisons(a: SessionReportData, b: SessionReportData): MetricComparison[] {
    const mA = a.metrics;
    const mB = b.metrics;

    const comparisons: MetricComparison[] = [];

    // Distance
    const distDiff = mA.totalDistanceKm - mB.totalDistanceKm;
    comparisons.push({
        metric: 'Distancia Total',
        valueA: MetricsCalculator.formatDistance(mA.totalDistanceKm),
        valueB: MetricsCalculator.formatDistance(mB.totalDistanceKm),
        difference: `${distDiff > 0 ? '+' : ''}${distDiff.toFixed(2)} km`,
        trend: 'neutral',
    });

    // Duration
    const durDiff = mA.totalDurationSeconds - mB.totalDurationSeconds;
    comparisons.push({
        metric: 'Duración',
        valueA: MetricsCalculator.formatDuration(mA.totalDurationSeconds),
        valueB: MetricsCalculator.formatDuration(mB.totalDurationSeconds),
        difference: `${durDiff > 0 ? '+' : ''}${MetricsCalculator.formatDuration(Math.abs(durDiff))}`,
        trend: 'neutral',
    });

    // Avg speed
    const spdDiff = mA.avgSpeedKmh - mB.avgSpeedKmh;
    comparisons.push({
        metric: 'Velocidad Promedio',
        valueA: MetricsCalculator.formatSpeed(mA.avgSpeedKmh),
        valueB: MetricsCalculator.formatSpeed(mB.avgSpeedKmh),
        difference: `${spdDiff > 0 ? '+' : ''}${spdDiff.toFixed(1)} km/h`,
        trend: 'neutral',
    });

    // Max speed
    const maxDiff = mA.maxSpeedKmh - mB.maxSpeedKmh;
    comparisons.push({
        metric: 'Velocidad Máxima',
        valueA: MetricsCalculator.formatSpeed(mA.maxSpeedKmh),
        valueB: MetricsCalculator.formatSpeed(mB.maxSpeedKmh),
        difference: `${maxDiff > 0 ? '+' : ''}${maxDiff.toFixed(1)} km/h`,
        trend: determineTrend(mA.maxSpeedKmh, mB.maxSpeedKmh, true),
    });

    // Rotativo
    const rotDiff = mA.rotativoPercentage - mB.rotativoPercentage;
    comparisons.push({
        metric: 'Tiempo con Rotativo',
        valueA: MetricsCalculator.formatPercentage(mA.rotativoPercentage),
        valueB: MetricsCalculator.formatPercentage(mB.rotativoPercentage),
        difference: `${rotDiff > 0 ? '+' : ''}${rotDiff.toFixed(1)}%`,
        trend: 'neutral',
    });

    // Total events (fewer is better)
    const evtDiff = mA.totalEventCount - mB.totalEventCount;
    comparisons.push({
        metric: 'Total Eventos',
        valueA: String(mA.totalEventCount),
        valueB: String(mB.totalEventCount),
        difference: `${evtDiff > 0 ? '+' : ''}${evtDiff}`,
        trend: determineTrend(mA.totalEventCount, mB.totalEventCount, true),
    });

    // Stability events
    const stabDiff = mA.stabilityEventCount - mB.stabilityEventCount;
    comparisons.push({
        metric: 'Eventos Estabilidad',
        valueA: String(mA.stabilityEventCount),
        valueB: String(mB.stabilityEventCount),
        difference: `${stabDiff > 0 ? '+' : ''}${stabDiff}`,
        trend: determineTrend(mA.stabilityEventCount, mB.stabilityEventCount, true),
    });

    // Speed violations
    const spdVDiff = mA.speedViolationCount - mB.speedViolationCount;
    comparisons.push({
        metric: 'Excesos Velocidad',
        valueA: String(mA.speedViolationCount),
        valueB: String(mB.speedViolationCount),
        difference: `${spdVDiff > 0 ? '+' : ''}${spdVDiff}`,
        trend: determineTrend(mA.speedViolationCount, mB.speedViolationCount, true),
    });

    // Grave events
    const graveDiff = mA.eventsBySeverity.grave - mB.eventsBySeverity.grave;
    comparisons.push({
        metric: 'Eventos Graves',
        valueA: String(mA.eventsBySeverity.grave),
        valueB: String(mB.eventsBySeverity.grave),
        difference: `${graveDiff > 0 ? '+' : ''}${graveDiff}`,
        trend: determineTrend(mA.eventsBySeverity.grave, mB.eventsBySeverity.grave, true),
    });

    return comparisons;
}

function buildEventTable(events: UnifiedEvent[], label: string): TableConfig {
    const limited = events.slice(0, PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE);
    return {
        title: `Eventos de Estabilidad — Sesión ${label}`,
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

function buildSpeedTable(events: UnifiedEvent[], label: string): TableConfig {
    const limited = events.slice(0, PDF_EVENT_LIMITS.MAX_EVENTS_IN_TABLE);
    return {
        title: `Excesos de Velocidad — Sesión ${label}`,
        headers: ['Hora', 'Vel. Real', 'Límite', 'Exceso', 'Ubicación'],
        columnWidths: [0.14, 0.14, 0.14, 0.14, 0.44],
        rows: limited.map(e => {
            const d = e.details as { kind: 'speed'; actualSpeed: number; speedLimit: number; excess: number };
            return [
                formatTimestamp(e.timestamp),
                `${d.actualSpeed.toFixed(0)} km/h`,
                `${d.speedLimit.toFixed(0)} km/h`,
                `+${d.excess.toFixed(0)} km/h`,
                (e.location || '-').substring(0, 45),
            ];
        }),
    };
}

function buildGeofenceTable(events: UnifiedEvent[], label: string): TableConfig {
    return {
        title: `Geocercas — Sesión ${label}`,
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

// ────────────────────────────────────────
// ComparatorReport
// ────────────────────────────────────────

export class ComparatorReport {
    /**
     * Generate a dual-session comparator PDF report.
     */
    static async generate(
        config: ComparatorReportConfig
    ): Promise<{ filePath: string; size: number; downloadUrl: string }> {
        const opts = config.options ?? {};

        // Collect data for both sessions
        const { sessionA, sessionB } = await ReportDataCollector.collectComparatorData(
            config.sessionIdA,
            config.sessionIdB,
            config.organizationId
        );

        const mA = sessionA.metrics;
        const mB = sessionB.metrics;

        const labelA = `A (${mA.vehicleName})`;
        const labelB = `B (${mB.vehicleName})`;

        // Metadata
        const metadata: ReportMetadata = {
            title: 'Informe Comparativo de Sesiones',
            subtitle: `${mA.vehicleName} vs ${mB.vehicleName}`,
            reportId: generateReportId(),
            generatedAt: new Date(),
            organizationName: await this.getOrgName(config.organizationId),
            organizationId: config.organizationId,
            systemVersion: `${COMPANY.product} — ${COMPANY.name}`,
        };

        const layout = new PDFLayoutEngine({
            metadata,
            hasCoverPage: true,
        });

        // ── 1. Cover (dual session) ──
        const dateA = mA.startTime.toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' });
        const dateB = mB.startTime.toLocaleDateString('es-ES', { year: 'numeric', month: 'long', day: 'numeric' });

        CoverRenderer.render(layout, {
            metadata,
            details: [
                { label: 'Sesión A', value: `${mA.vehicleName} — ${dateA}` },
                { label: 'Sesión B', value: `${mB.vehicleName} — ${dateB}` },
            ],
        });

        // ── 2. Resumen Comparativo ──
        if (opts.includeMetrics !== false) {
            SectionRenderer.renderTitle(layout, 'Resumen Comparativo');

            const comparisons = buildMetricComparisons(sessionA, sessionB);
            TableRenderer.renderComparison(layout, comparisons, labelA, labelB);
        }

        // ── 3. Mapa Dual ──
        if (opts.includeDualMap !== false && (sessionA.gpsPoints.length > 0 || sessionB.gpsPoints.length > 0)) {
            SectionRenderer.renderTitle(layout, 'Mapa Comparativo');

            const mapBuffer = await StaticMapGenerator.generateDualRouteMap({
                routeA: { points: sessionA.gpsPoints, label: labelA },
                routeB: { points: sessionB.gpsPoints, label: labelB },
            });

            await MapRenderer.render(layout, mapBuffer, {
                title: 'Recorridos comparados',
                legend: [
                    { color: MAP_COLORS.routeA, label: labelA },
                    { color: MAP_COLORS.routeB, label: labelB },
                ],
            });
        }

        // ── 4. Estabilidad ──
        if (opts.includeStabilityEvents !== false) {
            const hasA = sessionA.stabilityEvents.length > 0;
            const hasB = sessionB.stabilityEvents.length > 0;

            if (hasA || hasB) {
                SectionRenderer.renderTitle(layout, 'Eventos de Estabilidad');

                if (hasA) {
                    TableRenderer.render(layout, buildEventTable(sessionA.stabilityEvents, 'A'));
                }
                if (hasB) {
                    TableRenderer.render(layout, buildEventTable(sessionB.stabilityEvents, 'B'));
                }

                // Comparative SI chart
                if (opts.includeCharts !== false &&
                    (sessionA.stabilityMeasurements.length > 0 || sessionB.stabilityMeasurements.length > 0)) {
                    const dualSIChart = await ChartGenerator.generateDualSIChart(
                        sessionA.stabilityMeasurements,
                        sessionB.stabilityMeasurements,
                        labelA,
                        labelB
                    );
                    await ChartRenderer.render(layout, dualSIChart, {
                        title: 'Comparación Stability Index (SI)',
                        caption: 'Valores bajos indican mayor riesgo de inestabilidad.',
                    });
                }
            }
        }

        // ── 5. Velocidad ──
        if (opts.includeSpeedViolations !== false) {
            const hasA = sessionA.speedViolations.length > 0;
            const hasB = sessionB.speedViolations.length > 0;

            if (hasA || hasB) {
                SectionRenderer.renderTitle(layout, 'Excesos de Velocidad');

                if (hasA) {
                    TableRenderer.render(layout, buildSpeedTable(sessionA.speedViolations, 'A'));
                }
                if (hasB) {
                    TableRenderer.render(layout, buildSpeedTable(sessionB.speedViolations, 'B'));
                }
            }
        }

        // ── 6. Geocercas ──
        if (opts.includeGeofenceEvents !== false) {
            const hasA = sessionA.geofenceEvents.length > 0;
            const hasB = sessionB.geofenceEvents.length > 0;

            if (hasA || hasB) {
                SectionRenderer.renderTitle(layout, 'Eventos de Geocerca');

                if (hasA) {
                    TableRenderer.render(layout, buildGeofenceTable(sessionA.geofenceEvents, 'A'));
                }
                if (hasB) {
                    TableRenderer.render(layout, buildGeofenceTable(sessionB.geofenceEvents, 'B'));
                }
            }
        }

        // ── 7. Operativa ──
        if (opts.includeOperational !== false) {
            SectionRenderer.renderTitle(layout, 'Distribución Operativa');

            // Rotativo comparison
            SectionRenderer.renderParagraph(layout,
                `Rotativo Sesión A: ${MetricsCalculator.formatDuration(mA.rotativoTimeSeconds)} (${MetricsCalculator.formatPercentage(mA.rotativoPercentage)})`
            );
            SectionRenderer.renderParagraph(layout,
                `Rotativo Sesión B: ${MetricsCalculator.formatDuration(mB.rotativoTimeSeconds)} (${MetricsCalculator.formatPercentage(mB.rotativoPercentage)})`
            );

            // Operational segments comparison table
            const allClaves = new Set([
                ...mA.operationalSegments.map(s => s.clave),
                ...mB.operationalSegments.map(s => s.clave),
            ]);

            if (allClaves.size > 0) {
                const segComparisons = Array.from(allClaves).sort().map(clave => {
                    const segA = mA.operationalSegments.find(s => s.clave === clave);
                    const segB = mB.operationalSegments.find(s => s.clave === clave);
                    const name = segA?.name ?? segB?.name ?? `Clave ${clave}`;
                    return {
                        metric: name,
                        valueA: segA ? MetricsCalculator.formatPercentage(segA.percentage) : '0.0%',
                        valueB: segB ? MetricsCalculator.formatPercentage(segB.percentage) : '0.0%',
                        difference: `${((segA?.percentage ?? 0) - (segB?.percentage ?? 0)).toFixed(1)}%`,
                        trend: 'neutral' as const,
                    };
                });

                TableRenderer.renderComparison(layout, segComparisons, labelA, labelB, 'Claves Operativas');
            }
        }

        // ── 8. Recomendaciones ──
        if (opts.includeRecommendations !== false) {
            SectionRenderer.renderTitle(layout, 'Recomendaciones');

            const recs = this.generateComparativeRecommendations(sessionA, sessionB);
            if (recs.length > 0) {
                NarrativeRenderer.renderRecommendations(layout, recs);
            } else {
                SectionRenderer.renderParagraph(layout,
                    'Ambas sesiones muestran métricas similares. No se detectaron diferencias significativas.'
                );
            }
        }

        // ── Finalize ──
        const pdfBuffer = await layout.finalize();

        const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
        await fs.mkdir(reportsDir, { recursive: true });

        const fileName = `comparator-${config.sessionIdA.substring(0, 8)}-${config.sessionIdB.substring(0, 8)}-${Date.now()}.pdf`;
        const filePath = path.join(reportsDir, fileName);
        await fs.writeFile(filePath, pdfBuffer);

        logger.info('ComparatorReport: PDF generated', { filePath, size: pdfBuffer.length, pages: layout.totalPages });

        return {
            filePath,
            size: pdfBuffer.length,
            downloadUrl: `/api/v2/reports/download/${encodeURIComponent(fileName)}`,
        };
    }

    // ── Private ──

    private static async getOrgName(orgId: string): Promise<string> {
        try {
            const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { name: true } });
            return org?.name ?? 'Organización';
        } catch {
            return 'Organización';
        }
    }

    private static generateComparativeRecommendations(a: SessionReportData, b: SessionReportData): string[] {
        const recs: string[] = [];
        const mA = a.metrics;
        const mB = b.metrics;

        // Event comparison
        const evtDiff = mA.totalEventCount - mB.totalEventCount;
        if (Math.abs(evtDiff) > 2) {
            const better = evtDiff > 0 ? 'B' : 'A';
            const worse = evtDiff > 0 ? 'A' : 'B';
            recs.push(
                `La sesión ${worse} presenta ${Math.abs(evtDiff)} evento(s) más que la sesión ${better}. ` +
                `Se recomienda analizar las causas de los eventos adicionales.`
            );
        }

        // Speed comparison
        const spdDiff = Math.abs(mA.avgSpeedKmh - mB.avgSpeedKmh);
        if (spdDiff > 5) {
            const faster = mA.avgSpeedKmh > mB.avgSpeedKmh ? 'A' : 'B';
            recs.push(
                `La sesión ${faster} tiene una velocidad promedio ${spdDiff.toFixed(1)} km/h mayor. ` +
                `Velocidades más altas pueden aumentar el riesgo de eventos de estabilidad.`
            );
        }

        // Rotativo comparison
        const rotDiff = Math.abs(mA.rotativoPercentage - mB.rotativoPercentage);
        if (rotDiff > 10) {
            const more = mA.rotativoPercentage > mB.rotativoPercentage ? 'A' : 'B';
            recs.push(
                `La sesión ${more} utilizó el rotativo ${rotDiff.toFixed(1)}% más. ` +
                `Esto puede indicar diferencias en el tipo de operación.`
            );
        }

        // Speed violations comparison
        const spdVA = mA.speedViolationCount;
        const spdVB = mB.speedViolationCount;
        if (spdVA !== spdVB && (spdVA > 3 || spdVB > 3)) {
            const worse = spdVA > spdVB ? 'A' : 'B';
            const better = spdVA > spdVB ? 'B' : 'A';
            recs.push(
                `La sesión ${worse} tiene ${Math.abs(spdVA - spdVB)} exceso(s) de velocidad más que la sesión ${better}. ` +
                `Se recomienda respetar los límites de velocidad.`
            );
        }

        // Grave events
        const graveA = mA.eventsBySeverity.grave;
        const graveB = mB.eventsBySeverity.grave;
        if (graveA > 0 || graveB > 0) {
            recs.push(
                `Eventos graves: Sesión A (${graveA}), Sesión B (${graveB}). ` +
                `Cualquier evento grave requiere revisión de técnicas de conducción.`
            );
        }

        return recs;
    }
}
