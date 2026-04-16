/**
 * PDF Engine — Vehicle Ficha Report
 *
 * Fichas individuales por vehículo con datos de conducción, velocidad,
 * estabilidad y claves operativas.
 * Migrado desde PDFExportService.generateOrgVehiclesFichaPDF().
 *
 * Estructura:
 *   1. Portada con resumen organizacional
 *   2. Por cada vehículo: ficha con secciones de conducción, velocidad,
 *      estabilidad, detalles opcionales, y claves operativas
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
// Types
// ────────────────────────────────────────

export interface VehicleFichaData {
    vehicleId?: string;
    vehicleName?: string;
    drivingTimeSeconds: number;
    speedTotalSeconds: number;
    speedLeveSeconds: number;
    speedModeradoSeconds: number;
    speedGraveSeconds: number;
    stability: {
        leves: number;
        moderadas: number;
        graves: number;
        total: number;
    };
    operationalKeys: Array<{
        clave: number;
        label: string;
        durationSeconds: number;
    }>;
    operationalKeysTotalSeconds: number;
    speedByRoadType?: Array<{
        roadType?: string;
        leveSeconds?: number;
        moderadoSeconds?: number;
        graveSeconds?: number;
    }>;
    stabilityDetails?: Array<{
        timestamp: Date | string;
        type: string;
        severity: string;
        lat?: number | null;
        lon?: number | null;
        speed?: number | null;
    }>;
    speedDetails?: Array<{
        timestamp: Date | string;
        speed: number;
        speedLimit: number;
        excess: number;
        roadType: string;
    }>;
}

export interface VehicleFichaReportConfig {
    from: string;
    to: string;
    vehicles: VehicleFichaData[];
    organizationId?: string;
    organizationName?: string;
    severityFilter?: 'all' | 'moderada_grave' | 'grave';
    includeStabilityDetails?: boolean;
    includeSpeedDetails?: boolean;
}

// ────────────────────────────────────────
// Report
// ────────────────────────────────────────

export class VehicleFichaReport {
    static async generate(
        config: VehicleFichaReportConfig
    ): Promise<{ filePath: string; size: number; downloadUrl: string }> {
        const { vehicles } = config;

        logger.info('VehicleFichaReport: generating', { vehicleCount: vehicles.length });

        const metadata: ReportMetadata = {
            title: 'Fichas por Vehículo',
            subtitle: `Periodo: ${config.from} — ${config.to}`,
            reportId: generateReportId(),
            generatedAt: new Date(),
            organizationId: config.organizationId ?? '',
            organizationName: config.organizationName ?? 'Sin nombre',
            systemVersion: `${COMPANY.product} — ${COMPANY.name}`,
        };

        const layout = new PDFLayoutEngine({ metadata, hasCoverPage: true });

        // ── 1. Cover + Org Summary ──
        const summary = this.computeOrgSummary(vehicles);

        CoverRenderer.render(layout, {
            metadata,
            details: [
                { label: 'Periodo', value: `${config.from} — ${config.to}` },
                { label: 'Vehículos', value: String(vehicles.length) },
                { label: 'Organización', value: config.organizationName ?? '—' },
                ...(config.severityFilter && config.severityFilter !== 'all'
                    ? [{ label: 'Filtro', value: config.severityFilter === 'grave' ? 'Solo grave' : 'Moderada y grave' }]
                    : []),
            ],
        });

        // ── 2. Resumen organizacional ──
        SectionRenderer.renderTitle(layout, 'Resumen de la Organización');

        const summaryKpis: KPICard[] = [
            { label: 'Tiempo Conducción', value: this.formatHms(summary.drivingTotalSeconds), category: 'info' },
            { label: 'Estabilidad LEVES', value: String(summary.stabilityLeves), category: 'neutral' },
            { label: 'Estabilidad MODERADAS', value: String(summary.stabilityModeradas),
                category: summary.stabilityModeradas > 0 ? 'warning' : 'success' },
            { label: 'Estabilidad GRAVES', value: String(summary.stabilityGraves),
                category: summary.stabilityGraves > 0 ? 'danger' : 'success' },
            { label: 'Velocidad LEVE', value: this.formatHms(summary.speedLeveSeconds), category: 'neutral' },
            { label: 'Velocidad MODERADO', value: this.formatHms(summary.speedModeradoSeconds),
                category: summary.speedModeradoSeconds > 0 ? 'warning' : 'success' },
            { label: 'Velocidad GRAVE', value: this.formatHms(summary.speedGraveSeconds),
                category: summary.speedGraveSeconds > 0 ? 'danger' : 'success' },
        ];

        KPIRenderer.render(layout, summaryKpis);

        // ── 3. Metodología ──
        SectionRenderer.renderTitle(layout, 'Metodología y Definiciones');
        SectionRenderer.renderBulletList(layout, [
            'Límites DGT: Autopista 90 km/h | Convencional 80 km/h | Urbana 2c 50 km/h | Urbana 1c 30 km/h | Plat. única 20 km/h | No pavimentada 30 km/h',
            'Severidad exceso: LEVE 0-10 km/h | MODERADO 10-20 km/h | GRAVE >20 km/h sobre el límite',
            'Índice de Estabilidad (SI): relación entre fuerzas que determinan riesgo de vuelco. Calculado desde aceleraciones, ángulos (roll/pitch) y datos del firmware Doback',
            'Severidad estabilidad: LEVE SI 0.35-0.50 | MODERADA SI 0.20-0.35 | GRAVE SI <0.20',
            'Claves: 1=Parque | 2=Emergencia en movimiento | 3=Emergencia parado | 5=Fuera de parque sin rotativo',
        ]);

        // ── 4. Fichas por vehículo ──
        for (const vehicle of vehicles) {
            this.renderVehicleFicha(layout, vehicle, config);
        }

        // ── Finalize ──
        const buffer = await layout.finalize();

        const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
        await fs.mkdir(reportsDir, { recursive: true });
        const fileName = `vehicle-fichas-${metadata.reportId}.pdf`;
        const filePath = path.join(reportsDir, fileName);
        await fs.writeFile(filePath, buffer);

        logger.info('VehicleFichaReport: generated', { fileName, size: buffer.length });

        return {
            filePath,
            size: buffer.length,
            downloadUrl: `/reports/${fileName}`,
        };
    }

    // ────────────────────────────────────────
    // Vehicle Ficha Rendering
    // ────────────────────────────────────────

    private static renderVehicleFicha(
        layout: PDFLayoutEngine,
        v: VehicleFichaData,
        config: VehicleFichaReportConfig
    ): void {
        const name = (v.vehicleName ?? '').trim() || 'Sin nombre';

        SectionRenderer.renderTitle(layout, name);

        // ── Conducción ──
        SectionRenderer.renderParagraph(layout, `Tiempo total de conducción: ${this.formatHms(v.drivingTimeSeconds)}`);
        if (v.drivingTimeSeconds === 0) {
            SectionRenderer.renderParagraph(layout, 'Sin datos en el periodo.');
        }

        // ── Velocidad ──
        SectionRenderer.renderInfoBox(layout, 'Velocidad — tiempo incumpliendo límite', 'warning');

        const speedTable: TableConfig = {
            headers: ['LEVE', 'MODERADO', 'GRAVE', 'TOTAL'],
            rows: [[
                this.formatHms(v.speedLeveSeconds),
                this.formatHms(v.speedModeradoSeconds),
                this.formatHms(v.speedGraveSeconds),
                this.formatHms(v.speedTotalSeconds),
            ]],
            columnWidths: [0.25, 0.25, 0.25, 0.25],
        };
        TableRenderer.render(layout, speedTable);

        if (v.speedTotalSeconds === 0) {
            SectionRenderer.renderParagraph(layout, 'Sin excesos en el periodo.');
        }

        // ── Estabilidad ──
        SectionRenderer.renderInfoBox(layout, 'Estabilidad', 'danger');

        const stabTable: TableConfig = {
            headers: ['Severidad', 'Cantidad'],
            rows: [
                ['LEVE', String(v.stability?.leves ?? 0)],
                ['MODERADA', String(v.stability?.moderadas ?? 0)],
                ['GRAVE', String(v.stability?.graves ?? 0)],
                ['TOTAL', String(v.stability?.total ?? 0)],
            ],
            columnWidths: [0.5, 0.5],
        };
        TableRenderer.render(layout, stabTable);

        if ((v.stability?.total ?? 0) === 0) {
            SectionRenderer.renderParagraph(layout, 'Sin incidencias en el periodo.');
        }

        // ── Detalle estabilidad (opcional) ──
        if (config.includeStabilityDetails && v.stabilityDetails && v.stabilityDetails.length > 0) {
            SectionRenderer.renderParagraph(layout, 'Detalle incidencias de estabilidad');

            const detailTable: TableConfig = {
                headers: ['Fecha/Hora', 'Tipo', 'Severidad', 'Lat', 'Lon', 'Vel (km/h)'],
                rows: v.stabilityDetails.map(evt => [
                    this.formatTimestamp(evt.timestamp),
                    evt.type,
                    evt.severity,
                    evt.lat != null ? evt.lat.toFixed(5) : '—',
                    evt.lon != null ? evt.lon.toFixed(5) : '—',
                    evt.speed != null ? String(Math.round(evt.speed)) : '—',
                ]),
                columnWidths: [0.20, 0.24, 0.12, 0.14, 0.14, 0.16],
            };
            TableRenderer.render(layout, detailTable);
        }

        // ── Detalle velocidad (opcional) ──
        if (config.includeSpeedDetails && v.speedDetails && v.speedDetails.length > 0) {
            SectionRenderer.renderParagraph(layout, 'Detalle violaciones de velocidad');

            const speedDetailTable: TableConfig = {
                headers: ['Fecha/Hora', 'Velocidad', 'Límite', 'Exceso', 'Severidad', 'Tipo vía'],
                rows: v.speedDetails.map(viol => {
                    const severity = viol.excess > 20 ? 'GRAVE' : viol.excess > 10 ? 'MODERADO' : 'LEVE';
                    return [
                        this.formatTimestamp(viol.timestamp),
                        `${Math.round(viol.speed)} km/h`,
                        `${Math.round(viol.speedLimit)} km/h`,
                        `+${Math.round(viol.excess)} km/h`,
                        severity,
                        viol.roadType,
                    ];
                }),
                columnWidths: [0.22, 0.13, 0.13, 0.13, 0.14, 0.25],
            };
            TableRenderer.render(layout, speedDetailTable);
        }

        // ── Claves operativas ──
        SectionRenderer.renderInfoBox(layout, 'Claves Operativas', 'info');

        SectionRenderer.renderParagraph(layout, `Tiempo total: ${this.formatHms(v.operationalKeysTotalSeconds)}`);

        if (v.operationalKeys.length > 0) {
            const keysTable: TableConfig = {
                headers: ['Clave', 'Tiempo'],
                rows: v.operationalKeys.map(k => [k.label, this.formatHms(k.durationSeconds)]),
                columnWidths: [0.5, 0.5],
            };
            TableRenderer.render(layout, keysTable);
        } else {
            SectionRenderer.renderParagraph(layout, 'Sin datos de claves operativas en el periodo.');
        }

        layout.moveDown(2);
    }

    // ────────────────────────────────────────
    // Helpers
    // ────────────────────────────────────────

    private static computeOrgSummary(vehicles: VehicleFichaData[]) {
        let drivingTotalSeconds = 0;
        let stabilityLeves = 0;
        let stabilityModeradas = 0;
        let stabilityGraves = 0;
        let speedLeveSeconds = 0;
        let speedModeradoSeconds = 0;
        let speedGraveSeconds = 0;

        for (const v of vehicles) {
            drivingTotalSeconds += v.drivingTimeSeconds ?? 0;
            stabilityLeves += v.stability?.leves ?? 0;
            stabilityModeradas += v.stability?.moderadas ?? 0;
            stabilityGraves += v.stability?.graves ?? 0;

            let leve = Number(v.speedLeveSeconds) || 0;
            let moderado = Number(v.speedModeradoSeconds) || 0;
            let grave = Number(v.speedGraveSeconds) || 0;

            // Fallback: sum from speedByRoadType if top-level is 0
            if (leve === 0 && moderado === 0 && grave === 0 && Array.isArray(v.speedByRoadType) && v.speedByRoadType.length > 0) {
                for (const row of v.speedByRoadType) {
                    leve += Number(row.leveSeconds) || 0;
                    moderado += Number(row.moderadoSeconds) || 0;
                    grave += Number(row.graveSeconds) || 0;
                }
            }

            speedLeveSeconds += leve;
            speedModeradoSeconds += moderado;
            speedGraveSeconds += grave;
        }

        return {
            drivingTotalSeconds,
            stabilityLeves,
            stabilityModeradas,
            stabilityGraves,
            speedLeveSeconds,
            speedModeradoSeconds,
            speedGraveSeconds,
        };
    }

    private static formatHms(seconds: number): string {
        const s = Math.max(0, Math.round(seconds));
        const h = Math.floor(s / 3600);
        const m = Math.floor((s % 3600) / 60);
        const sec = s % 60;
        if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`;
        if (m > 0) return `${m}m ${String(sec).padStart(2, '0')}s`;
        return `${sec}s`;
    }

    private static formatTimestamp(ts: Date | string): string {
        const d = ts instanceof Date ? ts : new Date(ts);
        return d.toLocaleString('es-ES', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
        });
    }
}
