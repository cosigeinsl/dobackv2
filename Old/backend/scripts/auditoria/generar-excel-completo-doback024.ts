/**
 * Genera un único Excel DOBACK024-informe-completo.xlsx con 8 hojas:
 *
 *  1. Portada            — contexto, problema, cómo leer el informe
 *  2. Resumen por Mes    — estadísticas mes a mes
 *  3. Anomalías por Día  — todos los días con anomalía, todos los campos stats
 *  4. Top 30 Horas       — horas más anómalas ordenadas por score
 *  5. Sesiones Anómalas  — 37 sesiones con todos los KPIs + eventos G/M/L
 *  6. Agregados Minuto   — todos los campos (min/avg/max/std) por minuto de cada sesión
 *  7. Lecturas Crudas    — filas individuales donde |roll|>1000 ó SI<0.20 ó SI>1.2
 *  8. Leyenda            — definición de cada campo de la tabla StabilityMeasurement
 *
 * Uso: npx ts-node --transpile-only scripts/auditoria/generar-excel-completo-doback024.ts [from] [to]
 * Default: 2025-10-01 .. hoy
 *
 * Salida: docs/AUDITORIA/DOBACK024-ANOMALIAS-DETALLADAS/DOBACK024-informe-completo.xlsx
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });

import { PrismaClient } from '@prisma/client';
import ExcelJS from 'exceljs';

const prisma = new PrismaClient();

// ─── Constantes ──────────────────────────────────────────────────────────────
const VEHICLE_ID = '8d4b386b-1a6e-4365-a46b-cb5ba5c90c47';
const ORG_ID     = '9d91c088-5941-40d7-8ff0-7bcd104fd563';

const ROLL_FILTER  = 1000;    // filtro automático del detector
const ROLL_EXTREME = 10000;   // extremo claro
const SI_STDDEV_TH = 0.12;
const SI_CRITICAL  = 0.20;    // GRAVE
const SI_LEVE      = 0.50;    // umbral apertura episodio

const OUT_DIR  = path.join(__dirname, '../../../docs/AUDITORIA/DOBACK024-ANOMALIAS-DETALLADAS');
const OUT_FILE = path.join(OUT_DIR, 'DOBACK024-informe-completo.xlsx');

// ─── Colores ─────────────────────────────────────────────────────────────────
const COLOR = {
    HEADER_DARK:  'FF1F3864', // azul oscuro — cabecera principal
    HEADER_MED:   'FF2E75B6', // azul medio — subcabecera
    HEADER_LIGHT: 'FFD6E4F0', // azul claro — datos
    RED:          'FFFF0000',
    RED_LIGHT:    'FFFFC7CE',
    ORANGE:       'FFFFA500',
    ORANGE_LIGHT: 'FFFFEB9C',
    GREEN:        'FF00B050',
    GREEN_LIGHT:  'FFC6EFCE',
    YELLOW_LIGHT: 'FFFFFF99',
    GRAY_LIGHT:   'FFF2F2F2',
    WHITE:        'FFFFFFFF',
    BLACK:        'FF000000',
};

// ─── Helpers ─────────────────────────────────────────────────────────────────
function madridDate(d: Date): string {
    return d.toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' }).substring(0, 10);
}
function madridMonth(d: Date): string {
    return d.toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' }).substring(0, 7);
}
function madridDT(d: Date): string {
    return d.toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' }).substring(0, 16);
}
function n(v: number | null | bigint, dec = 4): number | string {
    if (v === null || v === undefined) return '';
    if (typeof v === 'bigint') return Number(v);
    return parseFloat(v.toFixed(dec));
}

function styleHeader(row: ExcelJS.Row, bgColor: string, fontColor = COLOR.WHITE, bold = true) {
    row.eachCell((cell) => {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgColor } };
        cell.font = { bold, color: { argb: fontColor }, size: 10 };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = {
            top: { style: 'thin', color: { argb: 'FFAAAAAA' } },
            bottom: { style: 'thin', color: { argb: 'FFAAAAAA' } },
            left: { style: 'thin', color: { argb: 'FFAAAAAA' } },
            right: { style: 'thin', color: { argb: 'FFAAAAAA' } },
        };
    });
    row.height = 28;
}

function styleDataRow(row: ExcelJS.Row, even: boolean) {
    row.eachCell((cell) => {
        cell.fill = {
            type: 'pattern', pattern: 'solid',
            fgColor: { argb: even ? COLOR.GRAY_LIGHT : COLOR.WHITE },
        };
        cell.font = { size: 9 };
        cell.alignment = { vertical: 'middle' };
        cell.border = {
            bottom: { style: 'hair', color: { argb: 'FFDDDDDD' } },
        };
    });
}

function addTitle(ws: ExcelJS.Worksheet, title: string, cols: number) {
    ws.mergeCells(1, 1, 1, cols);
    const cell = ws.getCell('A1');
    cell.value = title;
    cell.font = { bold: true, size: 14, color: { argb: COLOR.WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.HEADER_DARK } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    ws.getRow(1).height = 36;
}

function setColWidths(ws: ExcelJS.Worksheet, widths: number[]) {
    widths.forEach((w, i) => {
        ws.getColumn(i + 1).width = w;
    });
}

// ─── Queries ──────────────────────────────────────────────────────────────────

interface DayRow {
    fecha: Date;
    total_meds: bigint;
    roll_gt_1k: bigint;
    roll_gt_10k: bigint;
    max_abs_roll: number | null;
    stddev_si: number | null;
    avg_si: number | null;
    min_si: number | null;
    si_critical: bigint;
    si_below_leve: bigint;
}

interface HourRow {
    hora: Date;
    total_meds: bigint;
    roll_gt_1k: bigint;
    roll_gt_10k: bigint;
    max_abs_roll: number | null;
    stddev_si: number | null;
    avg_si: number | null;
    min_si: number | null;
    si_critical: bigint;
    anomaly_score: number | null;
}

interface SessionRow {
    session_id: string;
    start_time: Date;
    end_time: Date | null;
    total_meds: bigint;
    roll_gt_1k: bigint;
    roll_gt_10k: bigint;
    max_abs_roll: number | null;
    stddev_si: number | null;
    avg_si: number | null;
    min_si: number | null;
    si_critical: bigint;
    eventos_grave: bigint;
    eventos_moderada: bigint;
    eventos_leve: bigint;
    anomaly_flags: string;
}

interface MinRow {
    session_id: string;
    session_start: Date;
    minuto: Date;
    cnt: bigint;
    roll_min: number | null; roll_avg: number | null; roll_max: number | null; roll_std: number | null;
    roll_gt1k: bigint; roll_gt10k: bigint;
    pitch_min: number | null; pitch_avg: number | null; pitch_max: number | null;
    yaw_min: number | null; yaw_avg: number | null; yaw_max: number | null;
    si_min: number | null; si_avg: number | null; si_max: number | null; si_std: number | null;
    si_critical: bigint; si_below_leve: bigint;
    sif_avg: number | null;
    accmag_avg: number | null;
    ax_avg: number | null; ay_avg: number | null; az_avg: number | null;
    gx_avg: number | null; gy_avg: number | null; gz_avg: number | null;
    drs_high: bigint; ltrc_critical: bigint; lateral_gforce: bigint;
    conf_avg: number | null;
    anomaly_flags: string;
}

interface RawRow {
    id: string;
    timestamp: Date;
    session_start: Date;
    anomaly_flags: string;
    ax: number | null; ay: number | null; az: number | null;
    gx: number | null; gy: number | null; gz: number | null;
    roll: number | null; pitch: number | null; yaw: number | null;
    timeantwifi: number | null;
    sessionId: string;
    createdAt: Date;
    isDRSHigh: boolean;
    isLTRCritical: boolean;
    isLateralGForceHigh: boolean;
    temperature: number | null;
    accmag: number | null;
    microsds: number | null;
    si: number | null;
    usciclo1: number | null; usciclo2: number | null; usciclo3: number | null; usciclo4: number | null;
    usciclo5: number | null; usciclo6: number | null; usciclo7: number | null; usciclo8: number | null;
    sif: number | null;
    confidence: number | null;
}

// ─── Main ──────────────────────────────────────────────────────────────────────
async function main() {
    const fromStr  = process.argv[2] || '2025-10-01';
    const toStr    = process.argv[3] || new Date().toISOString().substring(0, 10);
    const fromDate = new Date(`${fromStr}T00:00:00.000Z`);
    const toDate   = new Date(`${toStr}T23:59:59.999Z`);

    fs.mkdirSync(OUT_DIR, { recursive: true });

    console.log(`\n[DOBACK024] Generando Excel completo | ${fromStr} .. ${toStr}`);

    // ── Ejecutar todas las queries en paralelo ──────────────────────────────
    console.log('  Consultando BD...');

    const [dayRows, hourRows, sessionRows, minRows, rawRows] = await Promise.all([
        // 1. Datos por día (todos los días con o sin anomalía para contexto)
        prisma.$queryRaw<DayRow[]>`
            SELECT
                DATE_TRUNC('day', sm.timestamp AT TIME ZONE 'Europe/Madrid')::date AS fecha,
                COUNT(*)::bigint AS total_meds,
                COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_FILTER})::bigint AS roll_gt_1k,
                COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_EXTREME})::bigint AS roll_gt_10k,
                MAX(ABS(sm.roll)) AS max_abs_roll,
                STDDEV_POP(sm.si) AS stddev_si,
                AVG(sm.si) AS avg_si,
                MIN(sm.si) AS min_si,
                COUNT(*) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_CRITICAL})::bigint AS si_critical,
                COUNT(*) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_LEVE})::bigint AS si_below_leve
            FROM "StabilityMeasurement" sm
            JOIN "Session" s ON s.id = sm."sessionId"
            WHERE s."vehicleId" = ${VEHICLE_ID}
              AND s."organizationId" = ${ORG_ID}
              AND sm.timestamp >= ${fromDate}::timestamptz
              AND sm.timestamp <= ${toDate}::timestamptz
              AND s.type != 'TRAINING'
            GROUP BY DATE_TRUNC('day', sm.timestamp AT TIME ZONE 'Europe/Madrid')
            HAVING STDDEV_POP(sm.si) > 0.05
               OR COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_FILTER}) > 0
               OR MIN(sm.si) < ${SI_CRITICAL}
            ORDER BY fecha DESC
        `,

        // 2. Top 30 horas anómalas
        prisma.$queryRaw<HourRow[]>`
            SELECT
                DATE_TRUNC('hour', sm.timestamp AT TIME ZONE 'Europe/Madrid') AS hora,
                COUNT(*)::bigint AS total_meds,
                COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_FILTER})::bigint AS roll_gt_1k,
                COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_EXTREME})::bigint AS roll_gt_10k,
                MAX(ABS(sm.roll)) AS max_abs_roll,
                STDDEV_POP(sm.si) AS stddev_si,
                AVG(sm.si) AS avg_si,
                MIN(sm.si) AS min_si,
                COUNT(*) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_CRITICAL})::bigint AS si_critical,
                (
                    COALESCE(STDDEV_POP(sm.si), 0) * 0.5
                    + COALESCE(COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_EXTREME})::float / NULLIF(COUNT(*), 0), 0) * 0.3
                    + COALESCE(COUNT(*) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_CRITICAL})::float / NULLIF(COUNT(*), 0), 0) * 0.2
                ) AS anomaly_score
            FROM "StabilityMeasurement" sm
            JOIN "Session" s ON s.id = sm."sessionId"
            WHERE s."vehicleId" = ${VEHICLE_ID}
              AND s."organizationId" = ${ORG_ID}
              AND sm.timestamp >= ${fromDate}::timestamptz
              AND sm.timestamp <= ${toDate}::timestamptz
              AND s.type != 'TRAINING'
            GROUP BY DATE_TRUNC('hour', sm.timestamp AT TIME ZONE 'Europe/Madrid')
            HAVING STDDEV_POP(sm.si) > 0.08
               OR COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_FILTER}) > 5
               OR COUNT(*) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_CRITICAL}) > 5
            ORDER BY anomaly_score DESC
            LIMIT 50
        `,

        // 3. Sesiones anómalas
        prisma.$queryRaw<SessionRow[]>`
            WITH ss AS (
                SELECT
                    s.id AS session_id, s."startTime" AS start_time, s."endTime" AS end_time,
                    COUNT(sm.id)::bigint AS total_meds,
                    COUNT(sm.id) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_FILTER})::bigint AS roll_gt_1k,
                    COUNT(sm.id) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_EXTREME})::bigint AS roll_gt_10k,
                    MAX(ABS(sm.roll)) AS max_abs_roll,
                    STDDEV_POP(sm.si) AS stddev_si,
                    AVG(sm.si) AS avg_si,
                    MIN(sm.si) AS min_si,
                    COUNT(sm.id) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_CRITICAL})::bigint AS si_critical
                FROM "Session" s
                JOIN "StabilityMeasurement" sm ON sm."sessionId" = s.id
                WHERE s."vehicleId" = ${VEHICLE_ID}
                  AND s."organizationId" = ${ORG_ID}
                  AND s."startTime" >= ${fromDate}::timestamptz
                  AND s."startTime" <= ${toDate}::timestamptz
                  AND s.type != 'TRAINING'
                GROUP BY s.id
            ),
            ev AS (
                SELECT se.session_id,
                    COUNT(*) FILTER (WHERE se.severity = 'GRAVE')::bigint AS eventos_grave,
                    COUNT(*) FILTER (WHERE se.severity = 'MODERADA')::bigint AS eventos_moderada,
                    COUNT(*) FILTER (WHERE se.severity = 'LEVE')::bigint AS eventos_leve
                FROM stability_events se WHERE se.session_id IN (SELECT session_id FROM ss)
                GROUP BY se.session_id
            )
            SELECT ss.*,
                COALESCE(ev.eventos_grave,0)::bigint AS eventos_grave,
                COALESCE(ev.eventos_moderada,0)::bigint AS eventos_moderada,
                COALESCE(ev.eventos_leve,0)::bigint AS eventos_leve,
                CONCAT_WS(', ',
                    CASE WHEN ss.stddev_si > ${SI_STDDEV_TH} THEN 'stddev_SI_alto' END,
                    CASE WHEN ss.roll_gt_10k > 100 THEN 'roll_extremo' END,
                    CASE WHEN ss.max_abs_roll > 50000 THEN 'roll_max_critico' END,
                    CASE WHEN ss.si_critical > 50 THEN 'SI_critico_frecuente' END
                ) AS anomaly_flags
            FROM ss LEFT JOIN ev ON ev.session_id = ss.session_id
            WHERE ss.stddev_si > ${SI_STDDEV_TH}
               OR ss.roll_gt_10k > 100
               OR (ss.max_abs_roll IS NOT NULL AND ss.max_abs_roll > 50000)
            ORDER BY ss.start_time ASC
        `,

        // 4. Agregados por minuto (todos los campos) de las sesiones anómalas
        prisma.$queryRaw<MinRow[]>`
            WITH anom_sessions AS (
                SELECT s.id, s."startTime",
                    CONCAT_WS(', ',
                        CASE WHEN STDDEV_POP(sm.si) > ${SI_STDDEV_TH} THEN 'stddev_SI_alto' END,
                        CASE WHEN COUNT(sm.id) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_EXTREME}) > 100 THEN 'roll_extremo' END,
                        CASE WHEN MAX(ABS(sm.roll)) > 50000 THEN 'roll_max_critico' END,
                        CASE WHEN COUNT(sm.id) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_CRITICAL}) > 50 THEN 'SI_critico_frecuente' END
                    ) AS anomaly_flags
                FROM "Session" s JOIN "StabilityMeasurement" sm ON sm."sessionId" = s.id
                WHERE s."vehicleId" = ${VEHICLE_ID} AND s."organizationId" = ${ORG_ID}
                  AND s."startTime" >= ${fromDate}::timestamptz AND s."startTime" <= ${toDate}::timestamptz
                  AND s.type != 'TRAINING'
                GROUP BY s.id
                HAVING STDDEV_POP(sm.si) > ${SI_STDDEV_TH}
                    OR COUNT(sm.id) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_EXTREME}) > 100
                    OR MAX(ABS(sm.roll)) > 50000
            )
            SELECT
                asn.id AS session_id,
                asn."startTime" AS session_start,
                asn.anomaly_flags,
                DATE_TRUNC('minute', sm.timestamp AT TIME ZONE 'Europe/Madrid') AS minuto,
                COUNT(*)::bigint AS cnt,
                MIN(sm.roll) AS roll_min, AVG(sm.roll) AS roll_avg, MAX(sm.roll) AS roll_max, STDDEV_POP(sm.roll) AS roll_std,
                COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_FILTER})::bigint AS roll_gt1k,
                COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_EXTREME})::bigint AS roll_gt10k,
                MIN(sm.pitch) AS pitch_min, AVG(sm.pitch) AS pitch_avg, MAX(sm.pitch) AS pitch_max,
                MIN(sm.yaw)   AS yaw_min,   AVG(sm.yaw)   AS yaw_avg,   MAX(sm.yaw)   AS yaw_max,
                MIN(sm.si)    AS si_min,    AVG(sm.si)    AS si_avg,    MAX(sm.si)    AS si_max,    STDDEV_POP(sm.si) AS si_std,
                COUNT(*) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_CRITICAL})::bigint AS si_critical,
                COUNT(*) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_LEVE})::bigint AS si_below_leve,
                AVG(sm.sif)    AS sif_avg,
                AVG(sm.accmag) AS accmag_avg,
                AVG(sm.ax) AS ax_avg, AVG(sm.ay) AS ay_avg, AVG(sm.az) AS az_avg,
                AVG(sm.gx) AS gx_avg, AVG(sm.gy) AS gy_avg, AVG(sm.gz) AS gz_avg,
                COUNT(*) FILTER (WHERE sm."isDRSHigh" = true)::bigint AS drs_high,
                COUNT(*) FILTER (WHERE sm."isLTRCritical" = true)::bigint AS ltrc_critical,
                COUNT(*) FILTER (WHERE sm."isLateralGForceHigh" = true)::bigint AS lateral_gforce,
                AVG(sm.confidence) AS conf_avg
            FROM anom_sessions asn
            JOIN "StabilityMeasurement" sm ON sm."sessionId" = asn.id
            GROUP BY asn.id, asn."startTime", asn.anomaly_flags,
                     DATE_TRUNC('minute', sm.timestamp AT TIME ZONE 'Europe/Madrid')
            ORDER BY asn."startTime" ASC, minuto ASC
        `,

        // 5. Filas crudas donde hay anomalía individual: |roll|>1000 ó SI<0.20 ó SI>1.2
        prisma.$queryRaw<RawRow[]>`
            WITH anom_sessions AS (
                SELECT s.id,
                    s."startTime" AS session_start,
                    CONCAT_WS(', ',
                        CASE WHEN STDDEV_POP(sm2.si) > ${SI_STDDEV_TH} THEN 'stddev_SI_alto' END,
                        CASE WHEN COUNT(sm2.id) FILTER (WHERE sm2.roll IS NOT NULL AND ABS(sm2.roll) > ${ROLL_EXTREME}) > 100 THEN 'roll_extremo' END,
                        CASE WHEN MAX(ABS(sm2.roll)) > 50000 THEN 'roll_max_critico' END,
                        CASE WHEN COUNT(sm2.id) FILTER (WHERE sm2.si IS NOT NULL AND sm2.si < ${SI_CRITICAL}) > 50 THEN 'SI_critico_frecuente' END
                    ) AS anomaly_flags
                FROM "Session" s JOIN "StabilityMeasurement" sm2 ON sm2."sessionId" = s.id
                WHERE s."vehicleId" = ${VEHICLE_ID} AND s."organizationId" = ${ORG_ID}
                  AND s."startTime" >= ${fromDate}::timestamptz AND s."startTime" <= ${toDate}::timestamptz
                  AND s.type != 'TRAINING'
                GROUP BY s.id
                HAVING STDDEV_POP(sm2.si) > ${SI_STDDEV_TH}
                    OR COUNT(sm2.id) FILTER (WHERE sm2.roll IS NOT NULL AND ABS(sm2.roll) > ${ROLL_EXTREME}) > 100
                    OR MAX(ABS(sm2.roll)) > 50000
            )
            SELECT
                sm.id, sm.timestamp,
                asn.session_start, asn.anomaly_flags,
                sm.ax, sm.ay, sm.az,
                sm.gx, sm.gy, sm.gz,
                sm.roll, sm.pitch, sm.yaw,
                sm.timeantwifi,
                sm."sessionId",
                sm."createdAt",
                sm."isDRSHigh", sm."isLTRCritical", sm."isLateralGForceHigh",
                sm.temperature,
                sm.accmag, sm.microsds, sm.si,
                sm.usciclo1, sm.usciclo2, sm.usciclo3, sm.usciclo4,
                sm.usciclo5, sm.usciclo6, sm.usciclo7, sm.usciclo8,
                sm.sif, sm.confidence
            FROM anom_sessions asn
            JOIN "StabilityMeasurement" sm ON sm."sessionId" = asn.id
            WHERE (sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_FILTER})
               OR (sm.si IS NOT NULL AND sm.si < ${SI_CRITICAL})
               OR (sm.si IS NOT NULL AND sm.si > 1.2)
            ORDER BY asn.session_start ASC, sm.timestamp ASC
        `,
    ]);

    console.log(`  Días: ${dayRows.length} | Horas: ${hourRows.length} | Sesiones: ${sessionRows.length}`);
    console.log(`  Minutos agregados: ${minRows.length} | Filas crudas anómalas: ${rawRows.length}`);

    // ── Crear workbook ──────────────────────────────────────────────────────
    const wb = new ExcelJS.Workbook();
    wb.creator = 'DobackSoft v3 — DOBACK024 Audit';
    wb.created = new Date();

    // ═══════════════════════════════════════════════════════════════════════
    // HOJA 1: PORTADA
    // ═══════════════════════════════════════════════════════════════════════
    {
        const ws = wb.addWorksheet('1. Portada', { properties: { tabColor: { argb: COLOR.HEADER_DARK.substring(2) } } });
        setColWidths(ws, [30, 80]);

        addTitle(ws, 'DOBACK024 — Informe Completo de Anomalías de Sensor', 2);

        const info: [string, string][] = [
            ['', ''],
            ['DATOS DEL VEHÍCULO', ''],
            ['Identificador interno', '11.11'],
            ['Dispositivo', 'DOBACK024'],
            ['Organización', 'CMadrid'],
            ['Vehicle ID (BD)', VEHICLE_ID],
            ['Org ID (BD)', ORG_ID],
            ['', ''],
            ['PERÍODO ANALIZADO', ''],
            ['Desde', fromStr],
            ['Hasta', toStr],
            ['Generado el', new Date().toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })],
            ['', ''],
            ['DESCRIPCIÓN DEL PROBLEMA', ''],
            ['Qué ocurre',
                'El sensor DOBACK024 emite datos físicamente imposibles: ángulos de inclinación (roll) ' +
                'de hasta 129.000° cuando el máximo físico real es ~180°. Adicionalmente, el Índice de ' +
                'Estabilidad (SI) muestra dispersión extrema (stddev hasta 13.35, cuando lo normal es <0.12). ' +
                'Esto provoca que el detector genere eventos de estabilidad falsos o incorrectos.'],
            ['Impacto en los informes',
                'Los PDFs de incidencias y los KPIs del vehículo 11.11 reflejan estos eventos incorrectos ' +
                'hasta que se regeneran con la corrección de anomalías activada.'],
            ['Corrección software',
                'EventDetectorWithGPS filtra |roll| > 1.000° antes de calcular episodios y aplica EMA ' +
                'al SI. Los datos crudos (StabilityMeasurement) NO se modifican — solo cambia qué ' +
                'eventos se generan en stability_events.'],
            ['Recomendación hardware',
                'La corrección software es una mitigación. Se recomienda revisión física del DOBACK024.'],
            ['', ''],
            ['CONTENIDO DE ESTE DOCUMENTO', ''],
            ['Hoja 2 – Resumen por Mes',    'Visión global: sesiones anómalas, max|roll|, max stddev_SI por mes'],
            ['Hoja 3 – Anomalías por Día',  'Estadísticas completas de cada día con anomalía detectada'],
            ['Hoja 4 – Top 50 Horas',       'Las 50 horas con mayor anomalía de sensor (score ponderado)'],
            ['Hoja 5 – Sesiones Anómalas',  '37 sesiones con KPIs completos: roll, SI, accmag, events G/M/L'],
            ['Hoja 6 – Agregados por Minuto','Todos los campos (min/avg/max/std) por minuto de cada sesión'],
            ['Hoja 7 – Lecturas Crudas',    'Filas individuales donde |roll|>1.000° ó SI<0.20 ó SI>1.2 (anómalas)'],
            ['Hoja 8 – Leyenda',            'Definición de cada campo de la tabla StabilityMeasurement'],
            ['', ''],
            ['UMBRALES DE DETECCIÓN', ''],
            ['|roll| filtrado automáticamente', '> 1.000° (imposible físicamente)'],
            ['|roll| extremo',                  '> 10.000° (señal completamente errática)'],
            ['stddev_SI anomalía',              '> 0.12 (normal: 0.02–0.08)'],
            ['SI GRAVE (rojo en datos)',        '< 0.20'],
            ['SI umbral episodio',              '< 0.50'],
        ];

        for (const [key, val] of info) {
            const row = ws.addRow([key, val]);
            if (val === '' && key !== '') {
                ws.mergeCells(row.number, 1, row.number, 2);
                row.getCell(1).font = { bold: true, size: 11, color: { argb: COLOR.WHITE } };
                row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.HEADER_MED } };
                row.height = 22;
            } else {
                row.getCell(1).font = { bold: true, size: 9 };
                row.getCell(2).font = { size: 9 };
                row.getCell(2).alignment = { wrapText: true, vertical: 'middle' };
            }
            if (key === '') ws.getRow(row.number).height = 8;
        }
    }

    // ═══════════════════════════════════════════════════════════════════════
    // HOJA 2: RESUMEN POR MES
    // ═══════════════════════════════════════════════════════════════════════
    {
        const ws = wb.addWorksheet('2. Resumen por Mes');
        const COLS = 8;
        setColWidths(ws, [14, 14, 16, 16, 16, 16, 20, 35]);
        addTitle(ws, '2. Resumen por Mes — DOBACK024 Anomalías', COLS);

        const hdr = ws.addRow([
            'Mes', 'Sesiones\nanómalas', 'Total\nmediciones',
            'Máx |roll|', 'Máx stddev_SI',
            'Sesiones\nroll_extremo', 'Sesiones\nstddev_SI_alto', 'Tipos de anomalía presentes',
        ]);
        styleHeader(hdr, COLOR.HEADER_MED);

        // Agrupar sesiones por mes
        const byMonth = new Map<string, SessionRow[]>();
        for (const s of sessionRows) {
            const m = madridMonth(s.start_time);
            if (!byMonth.has(m)) byMonth.set(m, []);
            byMonth.get(m)!.push(s);
        }

        let even = false;
        for (const [mes, sRows] of [...byMonth.entries()].sort()) {
            const totalMeds   = sRows.reduce((a, s) => a + Number(s.total_meds), 0);
            const maxRoll     = Math.max(...sRows.map(s => s.max_abs_roll ?? 0));
            const maxStddev   = Math.max(...sRows.map(s => s.stddev_si ?? 0));
            const rollExtreme = sRows.filter(s => s.anomaly_flags.includes('roll_extremo')).length;
            const siHigh      = sRows.filter(s => s.anomaly_flags.includes('stddev_SI_alto')).length;
            const tipos = [...new Set(
                sRows.flatMap(s => s.anomaly_flags.split(', ').filter(Boolean))
            )].join(', ');

            const row = ws.addRow([mes, sRows.length, totalMeds, parseFloat(maxRoll.toFixed(2)), parseFloat(maxStddev.toFixed(4)), rollExtreme, siHigh, tipos]);
            styleDataRow(row, even);
            even = !even;
            // Colorear max|roll| si es extremo
            if (maxRoll > 50000) row.getCell(4).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.RED_LIGHT } };
            if (maxStddev > 1) row.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.RED_LIGHT } };
        }

        ws.autoFilter = { from: 'A2', to: `H2` };
        ws.views = [{ state: 'frozen', ySplit: 2 }];
    }

    // ═══════════════════════════════════════════════════════════════════════
    // HOJA 3: ANOMALÍAS POR DÍA
    // ═══════════════════════════════════════════════════════════════════════
    {
        const ws = wb.addWorksheet('3. Anomalías por Día');
        setColWidths(ws, [13, 10, 10, 10, 14, 12, 9, 9, 9, 10, 12]);
        addTitle(ws, '3. Anomalías por Día — Datos crudos en Europe/Madrid', 11);

        ws.addRow([
            '▶ Qué ver: filas rojas = |roll|>10.000° (imposible), naranja = stddev_SI>0.12 (sensor inestable). ' +
            'Columna "Anomalía" indica el flag detectado. Datos sin filtrar del sensor.',
        ]).getCell(1).font = { italic: true, size: 9, color: { argb: '666666' } };
        ws.mergeCells(3, 1, 3, 11);

        const hdr = ws.addRow([
            'Fecha', 'Total meds', '|roll|>1k', '|roll|>10k',
            'max|roll|', 'stddev_SI', 'avg_SI', 'min_SI', 'SI<0.20', 'SI<0.50',
            'Anomalía',
        ]);
        styleHeader(hdr, COLOR.HEADER_MED);

        let even = false;
        for (const r of dayRows) {
            const dateStr  = new Date(r.fecha).toISOString().substring(0, 10);
            const isRoll   = Number(r.roll_gt_10k) > 100 || (r.max_abs_roll ?? 0) > 50000;
            const isSI     = (r.stddev_si ?? 0) > SI_STDDEV_TH;
            const flag     = [isRoll && 'roll_extremo', isSI && 'stddev_SI_alto'].filter(Boolean).join(', ') || 'ok';

            const row = ws.addRow([
                dateStr,
                Number(r.total_meds),
                Number(r.roll_gt_1k),
                Number(r.roll_gt_10k),
                n(r.max_abs_roll, 2),
                n(r.stddev_si, 4),
                n(r.avg_si, 4),
                n(r.min_si, 4),
                Number(r.si_critical),
                Number(r.si_below_leve),
                flag,
            ]);

            if (isRoll) {
                row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.RED_LIGHT } }; });
            } else if (isSI) {
                row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.ORANGE_LIGHT } }; });
            } else {
                styleDataRow(row, even);
            }
            even = !even;
        }

        ws.autoFilter = { from: 'A4', to: 'K4' };
        ws.views = [{ state: 'frozen', ySplit: 4 }];
    }

    // ═══════════════════════════════════════════════════════════════════════
    // HOJA 4: TOP 50 HORAS
    // ═══════════════════════════════════════════════════════════════════════
    {
        const ws = wb.addWorksheet('4. Top 50 Horas');
        setColWidths(ws, [18, 10, 10, 10, 14, 12, 9, 9, 9, 10]);
        addTitle(ws, '4. Top 50 Horas más anómalas — Score = stddev_SI×0.5 + pct_roll_10k×0.3 + pct_SI<0.20×0.2', 10);

        const hdr = ws.addRow([
            'Hora (Europe/Madrid)', 'Total meds', '|roll|>1k', '|roll|>10k',
            'max|roll|', 'stddev_SI', 'avg_SI', 'min_SI', 'SI<0.20', 'Score anomalía',
        ]);
        styleHeader(hdr, COLOR.HEADER_MED);

        for (let i = 0; i < hourRows.length; i++) {
            const r = hourRows[i];
            const row = ws.addRow([
                madridDT(r.hora),
                Number(r.total_meds),
                Number(r.roll_gt_1k),
                Number(r.roll_gt_10k),
                n(r.max_abs_roll, 2),
                n(r.stddev_si, 4),
                n(r.avg_si, 4),
                n(r.min_si, 4),
                Number(r.si_critical),
                n(r.anomaly_score, 4),
            ]);

            const score = r.anomaly_score ?? 0;
            if (score > 1) {
                row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.RED_LIGHT } }; });
            } else if (score > 0.2) {
                row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.ORANGE_LIGHT } }; });
            } else {
                styleDataRow(row, i % 2 === 0);
            }
        }

        ws.autoFilter = { from: 'A2', to: 'J2' };
        ws.views = [{ state: 'frozen', ySplit: 2 }];
    }

    // ═══════════════════════════════════════════════════════════════════════
    // HOJA 5: SESIONES ANÓMALAS
    // ═══════════════════════════════════════════════════════════════════════
    {
        const ws = wb.addWorksheet('5. Sesiones Anómalas');
        setColWidths(ws, [13, 18, 18, 9, 10, 10, 14, 12, 9, 9, 9, 7, 7, 7, 40]);
        addTitle(ws, '5. Sesiones Anómalas (37 sesiones) — DOBACK024', 15);

        const hdr = ws.addRow([
            'Fecha', 'Inicio (Madrid)', 'Fin (Madrid)',
            'Meds', '|roll|>1k', '|roll|>10k', 'max|roll|',
            'stddev_SI', 'avg_SI', 'min_SI', 'SI<0.20',
            'GRAVE', 'MODER', 'LEVE', 'Flags anomalía',
        ]);
        styleHeader(hdr, COLOR.HEADER_MED);

        for (let i = 0; i < sessionRows.length; i++) {
            const s = sessionRows[i];
            const row = ws.addRow([
                madridDate(s.start_time),
                madridDT(s.start_time),
                s.end_time ? madridDT(s.end_time) : '',
                Number(s.total_meds),
                Number(s.roll_gt_1k),
                Number(s.roll_gt_10k),
                n(s.max_abs_roll, 2),
                n(s.stddev_si, 4),
                n(s.avg_si, 4),
                n(s.min_si, 4),
                Number(s.si_critical),
                Number(s.eventos_grave),
                Number(s.eventos_moderada),
                Number(s.eventos_leve),
                s.anomaly_flags,
            ]);

            const hasRoll = Number(s.roll_gt_10k) > 100 || (s.max_abs_roll ?? 0) > 50000;
            const stddev  = s.stddev_si ?? 0;
            if (stddev > 1 || (s.max_abs_roll ?? 0) > 50000) {
                row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.RED_LIGHT } }; });
            } else if (hasRoll || stddev > SI_STDDEV_TH) {
                row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.ORANGE_LIGHT } }; });
            } else {
                styleDataRow(row, i % 2 === 0);
            }
        }

        ws.autoFilter = { from: 'A2', to: 'O2' };
        ws.views = [{ state: 'frozen', ySplit: 2 }];
    }

    // ═══════════════════════════════════════════════════════════════════════
    // HOJA 6: AGREGADOS POR MINUTO
    // ═══════════════════════════════════════════════════════════════════════
    {
        const ws = wb.addWorksheet('6. Agregados por Minuto');
        setColWidths(ws, [
            13, 18, 8,  // fecha, minuto, meds
            9, 9, 9, 9, 8, 8,  // roll
            9, 9, 9,  // pitch
            9, 9, 9,  // yaw
            9, 9, 9, 9, 8, 8,  // si
            9, 9,  // sif, accmag
            8, 8, 8,  // ax ay az
            8, 8, 8,  // gx gy gz
            6, 6, 6,  // flags
            8,  // conf
            35, // flags sesión
        ]);
        addTitle(ws, '6. Agregados por Minuto — todos los campos de estabilidad (datos crudos)', 34);

        ws.addRow([
            '▶ Cada fila = 1 minuto de una sesión anómala. min/avg/max calculados sobre todas las muestras de ese minuto. ' +
            'Filas rojas = |roll|avg o min_SI críticos. Los valores de roll_min/max muestran el rango real del sensor.',
        ]).getCell(1).font = { italic: true, size: 9, color: { argb: '666666' } };
        ws.mergeCells(3, 1, 3, 34);

        // Grupo cabeceras (fila 4 = grupo, fila 5 = campo)
        const grpRow = ws.addRow([
            'SESIÓN', '', '',
            'ROLL (°)', '', '', '', '', '',
            'PITCH (°)', '', '',
            'YAW (°)', '', '',
            'SI (0–1)', '', '', '', '', '',
            'SIF', 'ACCMAG',
            'ACELERACIÓN (m/s²)', '', '',
            'VEL.ANGULAR (°/s)', '', '',
            'FLAGS TRUE', '', '',
            'CONF',
            'FLAGS SESIÓN',
        ]);
        styleHeader(grpRow, COLOR.HEADER_DARK);
        const grpMerges: [number, number][] = [
            [1, 3], [4, 9], [10, 12], [13, 15], [16, 21],
            [22, 22], [23, 23], [24, 26], [27, 29], [30, 32], [33, 33], [34, 34],
        ];
        for (const [s, e] of grpMerges) ws.mergeCells(4, s, 4, e);

        const hdr = ws.addRow([
            'Fecha', 'Minuto (Madrid)', 'Meds',
            'roll_min', 'roll_avg', 'roll_max', 'roll_std', '>1k', '>10k',
            'pitch_min', 'pitch_avg', 'pitch_max',
            'yaw_min', 'yaw_avg', 'yaw_max',
            'si_min', 'si_avg', 'si_max', 'si_std', '<0.20', '<0.50',
            'sif_avg', 'accmag_avg',
            'ax_avg', 'ay_avg', 'az_avg',
            'gx_avg', 'gy_avg', 'gz_avg',
            'DRS', 'LTRC', 'LatG',
            'conf_avg',
            'Flags sesión',
        ]);
        styleHeader(hdr, COLOR.HEADER_MED);

        ws.views = [{ state: 'frozen', ySplit: 5 }];

        for (let i = 0; i < minRows.length; i++) {
            const m = minRows[i];
            const row = ws.addRow([
                madridDate(m.session_start),
                madridDT(m.minuto),
                Number(m.cnt),
                n(m.roll_min, 2), n(m.roll_avg, 2), n(m.roll_max, 2), n(m.roll_std, 2),
                Number(m.roll_gt1k), Number(m.roll_gt10k),
                n(m.pitch_min, 3), n(m.pitch_avg, 3), n(m.pitch_max, 3),
                n(m.yaw_min, 3), n(m.yaw_avg, 3), n(m.yaw_max, 3),
                n(m.si_min, 4), n(m.si_avg, 4), n(m.si_max, 4), n(m.si_std, 4),
                Number(m.si_critical), Number(m.si_below_leve),
                n(m.sif_avg, 4), n(m.accmag_avg, 4),
                n(m.ax_avg, 4), n(m.ay_avg, 4), n(m.az_avg, 4),
                n(m.gx_avg, 4), n(m.gy_avg, 4), n(m.gz_avg, 4),
                Number(m.drs_high), Number(m.ltrc_critical), Number(m.lateral_gforce),
                n(m.conf_avg, 4),
                m.anomaly_flags,
            ]);

            const rollMax = m.roll_max ?? 0;
            const siMin   = m.si_min   ?? 1;
            if (Math.abs(rollMax) > ROLL_EXTREME || Math.abs(m.roll_min ?? 0) > ROLL_EXTREME) {
                row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.RED_LIGHT } }; });
            } else if (siMin < SI_CRITICAL) {
                row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.ORANGE_LIGHT } }; });
            } else {
                styleDataRow(row, i % 2 === 0);
            }
        }

        ws.autoFilter = { from: 'A5', to: 'AH5' };
    }

    // ═══════════════════════════════════════════════════════════════════════
    // HOJA 7: LECTURAS CRUDAS ANÓMALAS
    // ═══════════════════════════════════════════════════════════════════════
    {
        const ws = wb.addWorksheet('7. Lecturas Crudas Anómalas');
        setColWidths(ws, [
            13, 22, 35,  // fecha, timestamp, flags
            9, 9, 9,     // ax ay az
            9, 9, 9,     // gx gy gz
            12, 9, 9,    // roll pitch yaw
            12, 9,       // timeantwifi, temperature
            8, 8, 8,     // isDRS, isLTR, isLat
            10, 10,      // accmag, microsds
            9,           // si
            9,9,9,9, 9,9,9,9,  // usciclos
            9, 9,        // sif, confidence
        ]);
        addTitle(ws,
            `7. Lecturas Crudas Anómalas — filas donde |roll|>1.000° ó SI<0.20 ó SI>1.2 (${rawRows.length.toLocaleString()} filas)`,
            30
        );

        ws.addRow([
            '▶ Cada fila es una medición individual directamente de la tabla StabilityMeasurement (sin modificar). ' +
            'ROJO = |roll| imposible. NARANJA = SI crítico (<0.20 ó >1.2). ' +
            `Total filas: ${rawRows.length.toLocaleString()} de 477.386 totales en las 37 sesiones.`,
        ]).getCell(1).font = { italic: true, size: 9, color: { argb: '666666' } };
        ws.mergeCells(3, 1, 3, 30);

        const hdr = ws.addRow([
            'Fecha sesión', 'timestamp (UTC)', 'Flags sesión',
            'ax', 'ay', 'az',
            'gx', 'gy', 'gz',
            'roll', 'pitch', 'yaw',
            'timeantwifi', 'temperature',
            'isDRSHigh', 'isLTRCritical', 'isLateralGForceHigh',
            'accmag', 'microsds', 'si',
            'usciclo1', 'usciclo2', 'usciclo3', 'usciclo4',
            'usciclo5', 'usciclo6', 'usciclo7', 'usciclo8',
            'sif', 'confidence',
        ]);
        styleHeader(hdr, COLOR.HEADER_MED);
        ws.views = [{ state: 'frozen', ySplit: 4 }];

        for (let i = 0; i < rawRows.length; i++) {
            const r = rawRows[i];
            const rollAbs = Math.abs(r.roll ?? 0);
            const siVal   = r.si ?? 1;

            const row = ws.addRow([
                madridDate(r.session_start),
                r.timestamp.toISOString(),
                r.anomaly_flags,
                r.ax, r.ay, r.az,
                r.gx, r.gy, r.gz,
                r.roll, r.pitch, r.yaw,
                r.timeantwifi, r.temperature,
                r.isDRSHigh, r.isLTRCritical, r.isLateralGForceHigh,
                r.accmag, r.microsds, r.si,
                r.usciclo1, r.usciclo2, r.usciclo3, r.usciclo4,
                r.usciclo5, r.usciclo6, r.usciclo7, r.usciclo8,
                r.sif, r.confidence,
            ]);

            if (rollAbs > ROLL_EXTREME) {
                row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.RED_LIGHT } }; });
                row.getCell(10).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.RED } };
                row.getCell(10).font = { bold: true, color: { argb: COLOR.WHITE }, size: 9 };
            } else if (siVal < SI_CRITICAL || siVal > 1.2) {
                row.eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.ORANGE_LIGHT } }; });
            } else {
                styleDataRow(row, i % 2 === 0);
            }
        }

        ws.autoFilter = { from: 'A4', to: 'AD4' };
    }

    // ═══════════════════════════════════════════════════════════════════════
    // HOJA 8: LEYENDA
    // ═══════════════════════════════════════════════════════════════════════
    {
        const ws = wb.addWorksheet('8. Leyenda');
        setColWidths(ws, [22, 14, 14, 55]);
        addTitle(ws, '8. Leyenda — Campos de StabilityMeasurement y umbrales de anomalía', 4);

        const hdr = ws.addRow(['Campo', 'Unidad', 'Rango normal', 'Descripción']);
        styleHeader(hdr, COLOR.HEADER_MED);

        const campos: [string, string, string, string][] = [
            ['id', 'UUID', '—', 'Identificador único de la medición'],
            ['timestamp', 'UTC', '—', 'Marca temporal de la medición (almacenada en UTC)'],
            ['ax', 'm/s²', '−15 a 15', 'Aceleración lateral (eje X)'],
            ['ay', 'm/s²', '−15 a 15', 'Aceleración longitudinal (eje Y, frenada/aceleración)'],
            ['az', 'm/s²', '8 a 12', 'Aceleración vertical (eje Z, ~9.8 en reposo = gravedad)'],
            ['gx', '°/s', '−360 a 360', 'Velocidad angular eje X (pitch rate)'],
            ['gy', '°/s', '−360 a 360', 'Velocidad angular eje Y (roll rate)'],
            ['gz', '°/s', '−360 a 360', 'Velocidad angular eje Z (yaw rate)'],
            ['roll', '°', '−90 a 90', '⚠ ANOMALÍA si |roll|>1.000°. Inclinación lateral. DOBACK024 emite hasta 129.000°'],
            ['pitch', '°', '−45 a 45', 'Inclinación frontal/trasera'],
            ['yaw', '°', '−180 a 180 ó acumulado', 'Ángulo de guiñada (dirección de giro)'],
            ['timeantwifi', 'ms', '>0', 'Tiempo de antena WiFi (latencia de transmisión)'],
            ['si', '0–1', '0.50 – 1.00', '⚠ SI = Índice de Estabilidad. 1=estable, 0=máximo riesgo. <0.20 = GRAVE, <0.35 = MODERADO, <0.50 = LEVE'],
            ['sif', '0–1', '0.50 – 1.00', 'SI frontal (componente de pitch en el índice)'],
            ['accmag', 'u.a.', 'varía', 'Magnitud del vector de aceleración resultante (√(ax²+ay²+az²))'],
            ['microsds', 'μs', '>0', 'Tiempo de escritura en la microSD (latencia de almacenamiento local)'],
            ['usciclo1..8', 'μs', 'varía', 'Tiempos de ciclo del procesador del sensor (8 canales)'],
            ['isDRSHigh', 'bool', 'false', 'Dynamic Rollover Stability alta: true cuando hay riesgo de vuelco lateral'],
            ['isLTRCritical', 'bool', 'false', 'Lateral Transfer Ratio crítico: true cuando LTR supera umbral de vuelco'],
            ['isLateralGForceHigh', 'bool', 'false', 'Fuerza G lateral alta: true cuando aceleración lateral supera umbral'],
            ['temperature', '°C', '−20 a 80', 'Temperatura del sensor (puede ser null si no disponible)'],
            ['confidence', '0–1', '0.80 – 1.00', 'Confianza del algoritmo de detección (1=máxima fiabilidad)'],
            ['createdAt', 'UTC', '—', 'Fecha de inserción en BD (puede diferir del timestamp real)'],
            ['updatedAt', 'UTC', '—', 'Fecha de última modificación en BD'],
            ['sessionId', 'UUID', '—', 'FK a la sesión a la que pertenece esta medición'],
            ['', '', '', ''],
            ['UMBRALES DE ANOMALÍA (EventDetectorWithGPS)', '', '', ''],
            ['|roll| > 1.000°', '°', 'filtro automático', 'Mediciones descartadas antes de calcular episodios de estabilidad'],
            ['|roll| > 10.000°', '°', 'extremo claro', 'Señal completamente errática — imposible en cualquier vehículo real'],
            ['stddev_SI > 0.12', '—', 'normal: 0.02–0.08', 'Dispersión alta del SI — sensor inestable aunque los valores individuales parezcan normales'],
            ['SI < 0.20', '—', 'severidad GRAVE', 'Riesgo de vuelco inminente según el algoritmo'],
            ['SI < 0.35', '—', 'severidad MODERADA', 'Maniobra peligrosa'],
            ['SI < 0.50', '—', 'severidad LEVE', 'Conducción fuera del rango seguro — abre episodio'],
        ];

        for (let i = 0; i < campos.length; i++) {
            const [campo, unidad, rango, desc] = campos[i];
            const row = ws.addRow([campo, unidad, rango, desc]);
            if (campo === '' || campo.startsWith('UMBRAL')) {
                if (campo.startsWith('UMBRAL')) {
                    ws.mergeCells(row.number, 1, row.number, 4);
                    row.getCell(1).font = { bold: true, size: 10, color: { argb: COLOR.WHITE } };
                    row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR.HEADER_MED } };
                }
            } else {
                styleDataRow(row, i % 2 === 0);
                if (campo.startsWith('⚠')) row.getCell(1).font = { bold: true, color: { argb: 'FFCC0000' }, size: 9 };
                row.getCell(4).alignment = { wrapText: true };
            }
        }
    }

    // ── Guardar ─────────────────────────────────────────────────────────────
    console.log(`\n  Guardando Excel en: ${OUT_FILE}`);
    await wb.xlsx.writeFile(OUT_FILE);

    const stats  = fs.statSync(OUT_FILE);
    const fileMB = (stats.size / 1024 / 1024).toFixed(2);

    console.log(`\n${'═'.repeat(65)}`);
    console.log(`  EXCEL GENERADO`);
    console.log(`${'═'.repeat(65)}`);
    console.log(`  Archivo : ${OUT_FILE}`);
    console.log(`  Tamaño  : ${fileMB} MB`);
    console.log(`  Hojas   : 8`);
    console.log(`  Hoja 3 – Días anómalos    : ${dayRows.length} filas`);
    console.log(`  Hoja 4 – Top horas        : ${hourRows.length} filas`);
    console.log(`  Hoja 5 – Sesiones         : ${sessionRows.length} filas`);
    console.log(`  Hoja 6 – Agregados/minuto : ${minRows.length} filas`);
    console.log(`  Hoja 7 – Lecturas crudas  : ${rawRows.length.toLocaleString()} filas`);
    console.log(`${'═'.repeat(65)}\n`);
}

main()
    .catch((e) => { console.error(e); process.exit(1); })
    .finally(() => prisma.$disconnect());
