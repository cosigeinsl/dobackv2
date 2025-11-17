import fs from 'fs';
import path from 'path';
import { createLogger } from '../../backend/dist/src/utils/logger.js';

const logger = createLogger('DiffAuditoria');

const APP_OUTPUT_ROOT = path.join('temp', 'analisis', 'geocercas-rotativo-gps');
const AUDIT_OUTPUT_ROOT = path.join('temp', 'analisis', 'auditoria');

const RATIO_TOLERANCE = 0.005; // 0.5 p.p.
const DURATION_TOLERANCE_SEC = 1;
const DISTANCE_TOLERANCE_KM = 0.001;

type VehicleId = string;

interface AppResumenEntry {
    clave: string;
    muestras: number;
    duracionSegundos: number;
    distanciaKm: number;
    rotativoEncendido: number;
}

interface AppPayload {
    schemaVersion: string;
    vehicleId: string;
    rotativoMeasuredRatio: number;
    rotativoMeasuredRatioByKey: Record<string, number>;
    offlineDurationMaxMin: number;
    offlineEventsCount: number;
    resumen: AppResumenEntry[];
}

interface AuditResumenEntry {
    clave: string;
    muestras: number;
    duracionSegundos: number;
    distanciaKm: number;
    rotativoEncendido: number;
}

interface AuditPayload {
    schemaVersion: string;
    vehicleId: string;
    rotativoMeasuredRatio: number;
    rotativoMeasuredRatioByKey: Record<string, number>;
    offlineDurationMaxMin: number;
    offlineEventsCount: number;
    resumen: AuditResumenEntry[];
}

interface DiffRow {
    campo: string;
    app: string;
    auditoria: string;
    diferencia: string;
    estado: 'ok' | 'ko';
}

function formatNumber(value: number, decimals = 6): string {
    if (!Number.isFinite(value)) {
        return 'NaN';
    }
    if (Math.abs(value) >= 1) {
        return value.toFixed(Math.min(decimals, 3));
    }
    return value.toFixed(decimals);
}

function loadAppPayload(vehicleId: VehicleId): AppPayload | null {
    const vehicleDir = path.join(APP_OUTPUT_ROOT, vehicleId);
    const filePath = path.join(vehicleDir, `reporte_geocercas_rotativo_gps_${vehicleId}.json`);
    if (!fs.existsSync(filePath)) {
        logger.warn('⚠️ Archivo de aplicación no encontrado', { vehicleId, filePath });
        return null;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as AppPayload;
}

function loadAuditPayload(vehicleId: VehicleId): AuditPayload | null {
    const filePath = path.join(AUDIT_OUTPUT_ROOT, `auditoria_independiente_${vehicleId.toLowerCase()}.json`);
    if (!fs.existsSync(filePath)) {
        logger.warn('⚠️ Archivo de auditoría no encontrado', { vehicleId, filePath });
        return null;
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as AuditPayload;
}

function compareRatios(rows: DiffRow[], app: number, audit: number, label: string): void {
    const diff = app - audit;
    const estado = Math.abs(diff) <= RATIO_TOLERANCE ? 'ok' : 'ko';
    rows.push({
        campo: label,
        app: formatNumber(app, 6),
        auditoria: formatNumber(audit, 6),
        diferencia: formatNumber(diff, 6),
        estado
    });
}

function compareNumbers(rows: DiffRow[], app: number, audit: number, label: string): void {
    const diff = app - audit;
    const estado = Math.abs(diff) <= DISTANCE_TOLERANCE_KM ? 'ok' : 'ko';
    rows.push({
        campo: label,
        app: formatNumber(app, 6),
        auditoria: formatNumber(audit, 6),
        diferencia: formatNumber(diff, 6),
        estado
    });
}

function compareCounts(rows: DiffRow[], app: number, audit: number, label: string): void {
    const diff = app - audit;
    const estado = diff === 0 ? 'ok' : 'ko';
    rows.push({
        campo: label,
        app: app.toString(),
        auditoria: audit.toString(),
        diferencia: diff.toString(),
        estado
    });
}

function compareDurations(rows: DiffRow[], app: number, audit: number, label: string): void {
    const diff = app - audit;
    const estado = Math.abs(diff) <= DURATION_TOLERANCE_SEC ? 'ok' : 'ko';
    rows.push({
        campo: label,
        app: formatNumber(app, 3),
        auditoria: formatNumber(audit, 3),
        diferencia: formatNumber(diff, 3),
        estado
    });
}

function buildResumenMap(entries: Array<{ clave: string; muestras: number; duracionSegundos: number; distanciaKm: number; rotativoEncendido: number }>): Map<string, AuditResumenEntry> {
    const map = new Map<string, AuditResumenEntry>();
    for (const entry of entries) {
        map.set(entry.clave, entry);
    }
    return map;
}

function renderMarkdown(vehicleId: VehicleId, rows: DiffRow[]): string {
    const lines: string[] = [];
    lines.push(`# Auditoría vs Aplicación · ${vehicleId}`);
    lines.push('');
    lines.push('| Campo | App | Auditoría | Diferencia | Estado |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const row of rows) {
        const status = row.estado === 'ok' ? '✅' : '❌';
        lines.push(`| ${row.campo} | ${row.app} | ${row.auditoria} | ${row.diferencia} | ${status} |`);
    }
    lines.push('');
    lines.push('_Estado ✅ implica que la diferencia está dentro de la tolerancia (0.5 p.p. para ratios, ±1 s para duraciones, ±0.001 km para distancias). Estado ❌ requiere diagnóstico manual._');
    return lines.join('\n');
}

function analyseVehicle(vehicleId: VehicleId): void {
    const appPayload = loadAppPayload(vehicleId);
    const auditPayload = loadAuditPayload(vehicleId);

    if (!appPayload || !auditPayload) {
        return;
    }

    const rows: DiffRow[] = [];

    compareRatios(rows, appPayload.rotativoMeasuredRatio, auditPayload.rotativoMeasuredRatio, 'rotativoMeasuredRatio');
    compareRatios(rows, appPayload.rotativoMeasuredRatioByKey?.['2'] ?? 0, auditPayload.rotativoMeasuredRatioByKey?.['2'] ?? 0, 'rotativoMeasuredRatioByKey["2"]');
    compareRatios(rows, appPayload.rotativoMeasuredRatioByKey?.['3'] ?? 0, auditPayload.rotativoMeasuredRatioByKey?.['3'] ?? 0, 'rotativoMeasuredRatioByKey["3"]');
    compareRatios(rows, appPayload.rotativoMeasuredRatioByKey?.['otros'] ?? 0, auditPayload.rotativoMeasuredRatioByKey?.['otros'] ?? 0, 'rotativoMeasuredRatioByKey["otros"]');

    compareNumbers(rows, appPayload.offlineDurationMaxMin, auditPayload.offlineDurationMaxMin, 'offlineDurationMaxMin');
    compareCounts(rows, appPayload.offlineEventsCount, auditPayload.offlineEventsCount, 'offlineEventsCount');

    const appResumen = buildResumenMap(appPayload.resumen);
    const auditResumen = buildResumenMap(auditPayload.resumen);
    const claves = new Set<string>([...appResumen.keys(), ...auditResumen.keys()]);

    for (const clave of claves) {
        const appEntry = appResumen.get(clave);
        const auditEntry = auditResumen.get(clave);
        if (!appEntry || !auditEntry) {
            rows.push({
                campo: `resumen[${clave}]`,
                app: appEntry ? 'Presente' : '—',
                auditoria: auditEntry ? 'Presente' : '—',
                diferencia: appEntry && !auditEntry ? 'Solo app' : !appEntry && auditEntry ? 'Solo auditoría' : '—',
                estado: 'ko'
            });
            continue;
        }
        compareCounts(rows, appEntry.muestras, auditEntry.muestras, `resumen[${clave}].muestras`);
        compareDurations(rows, appEntry.duracionSegundos, auditEntry.duracionSegundos, `resumen[${clave}].duracionSegundos`);
        compareNumbers(rows, appEntry.distanciaKm, auditEntry.distanciaKm, `resumen[${clave}].distanciaKm`);
        compareCounts(rows, appEntry.rotativoEncendido, auditEntry.rotativoEncendido, `resumen[${clave}].rotativoEncendido`);
    }

    const outputDir = AUDIT_OUTPUT_ROOT;
    if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
    }
    const diffPath = path.join(outputDir, `diff_${vehicleId.toLowerCase()}.md`);
    fs.writeFileSync(diffPath, renderMarkdown(vehicleId, rows), 'utf8');
    logger.info('✅ Diff generado', { vehicleId, diffPath });
}

function parseVehiclesArg(): VehicleId[] {
    const arg = process.argv.find((value) => value.startsWith('--vehicle='));
    if (!arg) {
        return [];
    }
    const list = arg.split('=').slice(1).join('=');
    return list
        .split(',')
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
}

function main(): void {
    logger.info('🚀 Generando diffs auditoría vs aplicación');
    const vehicles = parseVehiclesArg();
    const vehicleDirs = fs.readdirSync(APP_OUTPUT_ROOT).filter((entry) => fs.statSync(path.join(APP_OUTPUT_ROOT, entry)).isDirectory());
    const targetVehicles = vehicles.length > 0 ? vehicles : vehicleDirs;
    for (const vehicleId of targetVehicles) {
        analyseVehicle(vehicleId.toUpperCase());
    }
}

if (require.main === module) {
    main();
}


