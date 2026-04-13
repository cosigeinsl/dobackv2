/**
 * PDF Engine — Org Vehicles Incidents Report
 *
 * Informe organizacional de vehículos con incidencias de estabilidad y velocidad.
 * Migrado desde PDFExportService.generateOrgVehiclesIncidentsPDF().
 *
 * Estructura:
 *   1. Portada (organización, periodo, total vehículos)
 *   2. Resumen global (KPIs de toda la flota)
 *   3. Por cada vehículo: sección con estabilidad + velocidad
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { PDFLayoutEngine } from '../PDFLayoutEngine';
import { CoverRenderer } from '../renderers/CoverRenderer';
import { SectionRenderer } from '../renderers/SectionRenderer';
import { KPIRenderer, type KPICard } from '../renderers/KPIRenderer';
import { TableRenderer } from '../renderers/TableRenderer';
import { COMPANY } from '../branding';
import type { ReportMetadata, TableConfig } from '../types';
import { logger } from '../../utils/logger';
import { generateReportId } from '../../utils/report/getSystemVersion';

// ────────────────────────────────────────
// Config Type
// ────────────────────────────────────────

export interface OrgVehiclesReportConfig {
    report: {
        from: string;
        to: string;
        vehicles: OrgVehicleIncidentData[];
    };
    organizationId?: string;
    organizationName?: string;
}

export interface OrgVehicleIncidentData {
    vehicleId: string;
    vehicleName: string;
    stability: Record<string, number>;
    speeding: Array<{
        roadType: string;
        eventType: string;
        durationSeconds: number;
    }>;
}

// ────────────────────────────────────────
// Report
// ────────────────────────────────────────

export class OrgVehiclesReport {
    static async generate(
        config: OrgVehiclesReportConfig
    ): Promise<{ filePath: string; size: number; downloadUrl: string }> {
        const { report } = config;

        logger.info('OrgVehiclesReport: generating', { vehicleCount: report.vehicles.length });

        const metadata: ReportMetadata = {
            title: 'Vehículos e Incidencias',
            subtitle: `Periodo: ${report.from} — ${report.to}`,
            reportId: generateReportId(),
            generatedAt: new Date(),
            organizationId: config.organizationId ?? '',
            organizationName: config.organizationName || 'Sin nombre',
            systemVersion: `${COMPANY.product} — ${COMPANY.name}`,
        };

        const layout = new PDFLayoutEngine({ metadata, hasCoverPage: true });

        // ── 1. Cover ──
        CoverRenderer.render(layout, {
            metadata,
            details: [
                { label: 'Periodo', value: `${report.from} — ${report.to}` },
                { label: 'Vehículos', value: String(report.vehicles.length) },
                { label: 'Organización', value: config.organizationName ?? '—' },
            ],
        });

        // ── 2. Resumen global ──
        SectionRenderer.renderTitle(layout, 'Resumen de la Flota');

        const globalStability = this.aggregateStability(report.vehicles);
        const globalSpeeding = this.aggregateSpeeding(report.vehicles);

        const kpis: KPICard[] = [
            { label: 'Total Vehículos', value: String(report.vehicles.length), category: 'info' },
            { label: 'Incidencias Estabilidad', value: String(globalStability.total),
                category: globalStability.total > 50 ? 'danger' : globalStability.total > 10 ? 'warning' : 'success' },
            { label: 'Excesos Velocidad', value: String(globalSpeeding.totalEntries),
                category: globalSpeeding.totalEntries > 20 ? 'danger' : globalSpeeding.totalEntries > 5 ? 'warning' : 'success' },
            { label: 'Tiempo Exceso', value: this.formatSeconds(globalSpeeding.totalSeconds), unit: '', category: 'neutral' },
        ];

        KPIRenderer.render(layout, kpis);

        // ── 3. Tabla resumen por vehículo ──
        if (report.vehicles.length > 0) {
            SectionRenderer.renderTitle(layout, 'Detalle por Vehículo');

            const summaryTable: TableConfig = {
                headers: ['Vehículo', 'Estabilidad (total)', 'Excesos Velocidad', 'Tiempo Exceso'],
                rows: report.vehicles.map(v => {
                    const stabTotal = Object.values(v.stability).reduce((a, b) => a + b, 0);
                    const speedTotal = v.speeding.reduce((a, s) => a + s.durationSeconds, 0);
                    return [
                        v.vehicleName || v.vehicleId,
                        String(stabTotal),
                        String(v.speeding.length),
                        this.formatSeconds(speedTotal),
                    ];
                }),
                columnWidths: [0.35, 0.2, 0.2, 0.25],
            };

            TableRenderer.render(layout, summaryTable);
        }

        // ── 4. Detalle por vehículo ──
        for (const vehicle of report.vehicles) {
            this.renderVehicleSection(layout, vehicle);
        }

        // ── Finalize ──
        const buffer = await layout.finalize();

        const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
        await fs.mkdir(reportsDir, { recursive: true });
        const fileName = `org-vehicles-${metadata.reportId}.pdf`;
        const filePath = path.join(reportsDir, fileName);
        await fs.writeFile(filePath, buffer);

        logger.info('OrgVehiclesReport: generated', { fileName, size: buffer.length });

        return {
            filePath,
            size: buffer.length,
            downloadUrl: `/reports/${fileName}`,
        };
    }

    // ── Vehicle Section ──

    private static renderVehicleSection(
        layout: PDFLayoutEngine,
        vehicle: OrgVehicleIncidentData
    ): void {
        const name = (vehicle.vehicleName ?? '').trim() || 'Sin nombre';

        SectionRenderer.renderTitle(layout, `${name} (${vehicle.vehicleId})`);

        // Stability table
        const stabilityEntries = Object.entries(vehicle.stability);
        if (stabilityEntries.length > 0) {
            SectionRenderer.renderParagraph(layout, 'Estabilidad — conteo por tipo de evento');

            const stabTable: TableConfig = {
                headers: ['Tipo de Evento', 'Cantidad'],
                rows: stabilityEntries.map(([type, count]) => [
                    type.replace(/_/g, ' '),
                    String(count),
                ]),
                columnWidths: [0.7, 0.3],
            };
            TableRenderer.render(layout, stabTable);
        } else {
            SectionRenderer.renderParagraph(layout, 'Estabilidad: sin incidencias en el periodo.');
        }

        // Speed table
        if (vehicle.speeding.length > 0) {
            SectionRenderer.renderParagraph(layout, 'Velocidad — duración por tipo de vía y exceso');

            const speedTable: TableConfig = {
                headers: ['Tipo de Vía', 'Tipo Exceso', 'Duración (s)'],
                rows: vehicle.speeding.map(s => [
                    s.roadType,
                    s.eventType,
                    String(s.durationSeconds),
                ]),
                columnWidths: [0.4, 0.35, 0.25],
            };
            TableRenderer.render(layout, speedTable);
        } else {
            SectionRenderer.renderParagraph(layout, 'Velocidad: sin excesos en el periodo.');
        }

        layout.moveDown(1);
    }

    // ── Aggregation Helpers ──

    private static aggregateStability(vehicles: OrgVehicleIncidentData[]): { total: number } {
        let total = 0;
        for (const v of vehicles) {
            total += Object.values(v.stability).reduce((a, b) => a + b, 0);
        }
        return { total };
    }

    private static aggregateSpeeding(vehicles: OrgVehicleIncidentData[]): {
        totalEntries: number;
        totalSeconds: number;
    } {
        let totalEntries = 0;
        let totalSeconds = 0;
        for (const v of vehicles) {
            totalEntries += v.speeding.length;
            totalSeconds += v.speeding.reduce((a, s) => a + s.durationSeconds, 0);
        }
        return { totalEntries, totalSeconds };
    }

    private static formatSeconds(seconds: number): string {
        if (seconds <= 0) return '0s';
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = seconds % 60;
        if (h > 0) return `${h}h ${m}m ${s}s`;
        if (m > 0) return `${m}m ${s}s`;
        return `${s}s`;
    }
}
