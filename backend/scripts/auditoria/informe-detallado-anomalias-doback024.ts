/**
 * Informe detallado DOBACK024 — todos los campos de estabilidad para días/horas anómalos.
 * Organizado por mes, desde oct-2025 hasta hoy.
 *
 * Genera:
 *   docs/AUDITORIA/DOBACK024-ANOMALIAS-DETALLADAS/
 *     resumen-general.md          ← índice maestro + tabla por mes
 *     2025-10/sesion-<id>.json    ← agregados por minuto de todos los campos
 *     2025-11/...
 *     ...
 *
 * Uso: npx ts-node --transpile-only scripts/auditoria/informe-detallado-anomalias-doback024.ts [from] [to]
 * Default: 2025-10-01 .. hoy
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const VEHICLE_ID = '8d4b386b-1a6e-4365-a46b-cb5ba5c90c47';
const ORG_ID = '9d91c088-5941-40d7-8ff0-7bcd104fd563';

const ROLL_FILTER_DEG = 1000;
const ROLL_EXTREME = 10000;
const SI_STDDEV_THRESHOLD = 0.12;
const SI_CRITICAL = 0.20;
const SI_LEVE = 0.50;

// Directorio de salida
const OUT_DIR = path.join(__dirname, '../../../docs/AUDITORIA/DOBACK024-ANOMALIAS-DETALLADAS');

function ensureDir(p: string) {
    fs.mkdirSync(p, { recursive: true });
}

function fmtTs(d: Date | string) {
    return new Date(d).toISOString().replace('T', ' ').substring(0, 19);
}

function madridDate(d: Date | string): string {
    return new Date(d)
        .toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' })
        .substring(0, 10);
}

function madridMonth(d: Date | string): string {
    return new Date(d)
        .toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' })
        .substring(0, 7);
}

// ─────────────────────────────────────────────────────────────────────────────
// Tipos de resultado de queries
// ─────────────────────────────────────────────────────────────────────────────

interface SessionStat {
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

interface MinuteAgg {
    minuto: Date;
    cnt: bigint;
    // roll
    roll_min: number | null;
    roll_avg: number | null;
    roll_max: number | null;
    roll_std: number | null;
    roll_gt1k: bigint;
    roll_gt10k: bigint;
    // pitch
    pitch_min: number | null;
    pitch_avg: number | null;
    pitch_max: number | null;
    // yaw
    yaw_min: number | null;
    yaw_avg: number | null;
    yaw_max: number | null;
    // SI
    si_min: number | null;
    si_avg: number | null;
    si_max: number | null;
    si_std: number | null;
    si_critical: bigint;
    si_below_leve: bigint;
    // sif
    sif_min: number | null;
    sif_avg: number | null;
    sif_max: number | null;
    // accmag
    accmag_min: number | null;
    accmag_avg: number | null;
    accmag_max: number | null;
    // ax ay az
    ax_min: number | null; ax_avg: number | null; ax_max: number | null;
    ay_min: number | null; ay_avg: number | null; ay_max: number | null;
    az_min: number | null; az_avg: number | null; az_max: number | null;
    // gx gy gz (velocidad angular °/s)
    gx_min: number | null; gx_avg: number | null; gx_max: number | null;
    gy_min: number | null; gy_avg: number | null; gy_max: number | null;
    gz_min: number | null; gz_avg: number | null; gz_max: number | null;
    // booleans
    drs_high: bigint;
    ltrc_critical: bigint;
    lateral_gforce: bigint;
    // confidence
    conf_min: number | null;
    conf_avg: number | null;
    conf_max: number | null;
}

// ─────────────────────────────────────────────────────────────────────────────
async function getAnomalousSessions(fromDate: Date, toDate: Date): Promise<SessionStat[]> {
    return prisma.$queryRaw<SessionStat[]>`
        WITH session_stats AS (
            SELECT
                s.id AS session_id,
                s."startTime" AS start_time,
                s."endTime" AS end_time,
                COUNT(sm.id)::bigint AS total_meds,
                COUNT(sm.id) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_FILTER_DEG})::bigint AS roll_gt_1k,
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
        event_counts AS (
            SELECT
                se.session_id,
                COUNT(*) FILTER (WHERE se.severity = 'GRAVE')::bigint AS eventos_grave,
                COUNT(*) FILTER (WHERE se.severity = 'MODERADA')::bigint AS eventos_moderada,
                COUNT(*) FILTER (WHERE se.severity = 'LEVE')::bigint AS eventos_leve
            FROM stability_events se
            WHERE se.session_id IN (SELECT session_id FROM session_stats)
            GROUP BY se.session_id
        )
        SELECT
            ss.*,
            COALESCE(ec.eventos_grave, 0)::bigint AS eventos_grave,
            COALESCE(ec.eventos_moderada, 0)::bigint AS eventos_moderada,
            COALESCE(ec.eventos_leve, 0)::bigint AS eventos_leve,
            CONCAT_WS(', ',
                CASE WHEN ss.stddev_si > ${SI_STDDEV_THRESHOLD} THEN 'stddev_SI_alto' END,
                CASE WHEN ss.roll_gt_10k > 100 THEN 'roll_extremo' END,
                CASE WHEN ss.max_abs_roll > 50000 THEN 'roll_max_critico' END,
                CASE WHEN ss.si_critical > 50 THEN 'SI_critico_frecuente' END
            ) AS anomaly_flags
        FROM session_stats ss
        LEFT JOIN event_counts ec ON ec.session_id = ss.session_id
        WHERE
            ss.stddev_si > ${SI_STDDEV_THRESHOLD}
            OR ss.roll_gt_10k > 100
            OR (ss.max_abs_roll IS NOT NULL AND ss.max_abs_roll > 50000)
        ORDER BY ss.start_time DESC
    `;
}

async function getMinuteAggregates(sessionId: string): Promise<MinuteAgg[]> {
    return prisma.$queryRaw<MinuteAgg[]>`
        SELECT
            DATE_TRUNC('minute', sm.timestamp AT TIME ZONE 'Europe/Madrid') AS minuto,
            COUNT(*)::bigint AS cnt,
            -- ROLL
            MIN(sm.roll) AS roll_min, AVG(sm.roll) AS roll_avg, MAX(sm.roll) AS roll_max,
            STDDEV_POP(sm.roll) AS roll_std,
            COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_FILTER_DEG})::bigint AS roll_gt1k,
            COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_EXTREME})::bigint AS roll_gt10k,
            -- PITCH
            MIN(sm.pitch) AS pitch_min, AVG(sm.pitch) AS pitch_avg, MAX(sm.pitch) AS pitch_max,
            -- YAW
            MIN(sm.yaw) AS yaw_min, AVG(sm.yaw) AS yaw_avg, MAX(sm.yaw) AS yaw_max,
            -- SI
            MIN(sm.si) AS si_min, AVG(sm.si) AS si_avg, MAX(sm.si) AS si_max,
            STDDEV_POP(sm.si) AS si_std,
            COUNT(*) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_CRITICAL})::bigint AS si_critical,
            COUNT(*) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_LEVE})::bigint AS si_below_leve,
            -- SIF
            MIN(sm.sif) AS sif_min, AVG(sm.sif) AS sif_avg, MAX(sm.sif) AS sif_max,
            -- ACCMAG
            MIN(sm.accmag) AS accmag_min, AVG(sm.accmag) AS accmag_avg, MAX(sm.accmag) AS accmag_max,
            -- ACELERACIÓN (ax, ay, az)
            MIN(sm.ax) AS ax_min, AVG(sm.ax) AS ax_avg, MAX(sm.ax) AS ax_max,
            MIN(sm.ay) AS ay_min, AVG(sm.ay) AS ay_avg, MAX(sm.ay) AS ay_max,
            MIN(sm.az) AS az_min, AVG(sm.az) AS az_avg, MAX(sm.az) AS az_max,
            -- VELOCIDAD ANGULAR (gx, gy, gz °/s)
            MIN(sm.gx) AS gx_min, AVG(sm.gx) AS gx_avg, MAX(sm.gx) AS gx_max,
            MIN(sm.gy) AS gy_min, AVG(sm.gy) AS gy_avg, MAX(sm.gy) AS gy_max,
            MIN(sm.gz) AS gz_min, AVG(sm.gz) AS gz_avg, MAX(sm.gz) AS gz_max,
            -- BOOLEANS (conteo de TRUE)
            COUNT(*) FILTER (WHERE sm."isDRSHigh" = true)::bigint AS drs_high,
            COUNT(*) FILTER (WHERE sm."isLTRCritical" = true)::bigint AS ltrc_critical,
            COUNT(*) FILTER (WHERE sm."isLateralGForceHigh" = true)::bigint AS lateral_gforce,
            -- CONFIDENCE
            MIN(sm.confidence) AS conf_min, AVG(sm.confidence) AS conf_avg, MAX(sm.confidence) AS conf_max
        FROM "StabilityMeasurement" sm
        WHERE sm."sessionId" = ${sessionId}
        GROUP BY DATE_TRUNC('minute', sm.timestamp AT TIME ZONE 'Europe/Madrid')
        ORDER BY minuto ASC
    `;
}

function numFmt(v: number | null, decimals = 3): number | null {
    if (v === null || v === undefined) return null;
    return parseFloat(v.toFixed(decimals));
}

function minuteToJson(r: MinuteAgg) {
    return {
        minuto: fmtTs(r.minuto),
        meds: Number(r.cnt),
        roll: {
            min: numFmt(r.roll_min, 2),
            avg: numFmt(r.roll_avg, 2),
            max: numFmt(r.roll_max, 2),
            stddev: numFmt(r.roll_std, 2),
            cnt_gt_1k: Number(r.roll_gt1k),
            cnt_gt_10k: Number(r.roll_gt10k),
        },
        pitch: { min: numFmt(r.pitch_min, 3), avg: numFmt(r.pitch_avg, 3), max: numFmt(r.pitch_max, 3) },
        yaw:   { min: numFmt(r.yaw_min, 3),   avg: numFmt(r.yaw_avg, 3),   max: numFmt(r.yaw_max, 3) },
        si: {
            min: numFmt(r.si_min, 4),
            avg: numFmt(r.si_avg, 4),
            max: numFmt(r.si_max, 4),
            stddev: numFmt(r.si_std, 4),
            cnt_critical_lt020: Number(r.si_critical),
            cnt_below_leve_lt050: Number(r.si_below_leve),
        },
        sif:    { min: numFmt(r.sif_min, 4),    avg: numFmt(r.sif_avg, 4),    max: numFmt(r.sif_max, 4) },
        accmag: { min: numFmt(r.accmag_min, 4), avg: numFmt(r.accmag_avg, 4), max: numFmt(r.accmag_max, 4) },
        aceleracion: {
            ax: { min: numFmt(r.ax_min, 4), avg: numFmt(r.ax_avg, 4), max: numFmt(r.ax_max, 4) },
            ay: { min: numFmt(r.ay_min, 4), avg: numFmt(r.ay_avg, 4), max: numFmt(r.ay_max, 4) },
            az: { min: numFmt(r.az_min, 4), avg: numFmt(r.az_avg, 4), max: numFmt(r.az_max, 4) },
        },
        velocidad_angular_deg_s: {
            gx: { min: numFmt(r.gx_min, 4), avg: numFmt(r.gx_avg, 4), max: numFmt(r.gx_max, 4) },
            gy: { min: numFmt(r.gy_min, 4), avg: numFmt(r.gy_avg, 4), max: numFmt(r.gy_max, 4) },
            gz: { min: numFmt(r.gz_min, 4), avg: numFmt(r.gz_avg, 4), max: numFmt(r.gz_max, 4) },
        },
        flags_activos: {
            isDRSHigh:          Number(r.drs_high),
            isLTRCritical:      Number(r.ltrc_critical),
            isLateralGForceHigh: Number(r.lateral_gforce),
        },
        confidence: { min: numFmt(r.conf_min, 4), avg: numFmt(r.conf_avg, 4), max: numFmt(r.conf_max, 4) },
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Generador de markdown por sesión (resumen tabular de horas)
// ─────────────────────────────────────────────────────────────────────────────
function sessionMarkdown(sess: SessionStat, minutes: MinuteAgg[], jsonFile: string): string {
    const dateStr = madridDate(sess.start_time);
    const startStr = fmtTs(sess.start_time);

    // Agrupar por hora
    const byHour = new Map<string, MinuteAgg[]>();
    for (const m of minutes) {
        const h = fmtTs(m.minuto).substring(0, 13) + ':00';
        if (!byHour.has(h)) byHour.set(h, []);
        byHour.get(h)!.push(m);
    }

    let md = `\n### Sesión ${dateStr} — inicio ${startStr}\n`;
    md += `- **Mediciones:** ${Number(sess.total_meds).toLocaleString()}  \n`;
    md += `- **Flags:** \`${sess.anomaly_flags || 'ninguno'}\`  \n`;
    md += `- **Eventos G/M/L:** ${Number(sess.eventos_grave)}/${Number(sess.eventos_moderada)}/${Number(sess.eventos_leve)}  \n`;
    md += `- **Archivo detalle:** [\`${path.basename(jsonFile)}\`](./${path.basename(jsonFile)})  \n`;
    md += `\n#### Resumen por hora (todos los campos — crudos en UTC, hora en Europe/Madrid)\n\n`;

    md += `| Hora (Madrid) | Meds | roll min/avg/max | |roll|>1k | |roll|>10k | SI min/avg/max | SI std | SI<0.20 | accmag avg | drs | ltrc | lat_g |\n`;
    md += `|---|---|---|---|---|---|---|---|---|---|---|---|\n`;

    for (const [hora, meds] of byHour) {
        const cnt = meds.reduce((a, m) => a + Number(m.cnt), 0);
        const rollMin = Math.min(...meds.map(m => m.roll_min ?? 0));
        const rollMax = Math.max(...meds.map(m => m.roll_max ?? 0));
        const rollAvg = meds.reduce((a, m) => a + (m.roll_avg ?? 0) * Number(m.cnt), 0) / cnt;
        const rollGt1k = meds.reduce((a, m) => a + Number(m.roll_gt1k), 0);
        const rollGt10k = meds.reduce((a, m) => a + Number(m.roll_gt10k), 0);
        const siMin = Math.min(...meds.map(m => m.si_min ?? 1));
        const siMax = Math.max(...meds.map(m => m.si_max ?? 0));
        const siAvg = meds.reduce((a, m) => a + (m.si_avg ?? 0) * Number(m.cnt), 0) / cnt;
        const siStd = meds.reduce((a, m) => a + (m.si_std ?? 0) * Number(m.cnt), 0) / cnt;
        const siCrit = meds.reduce((a, m) => a + Number(m.si_critical), 0);
        const accmagAvg = meds.reduce((a, m) => a + (m.accmag_avg ?? 0) * Number(m.cnt), 0) / cnt;
        const drs = meds.reduce((a, m) => a + Number(m.drs_high), 0);
        const ltrc = meds.reduce((a, m) => a + Number(m.ltrc_critical), 0);
        const latg = meds.reduce((a, m) => a + Number(m.lateral_gforce), 0);

        md += `| ${hora} | ${cnt} | ${rollMin.toFixed(1)}/${rollAvg.toFixed(1)}/${rollMax.toFixed(1)} | ${rollGt1k} | ${rollGt10k} | ${siMin.toFixed(3)}/${siAvg.toFixed(3)}/${siMax.toFixed(3)} | ${siStd.toFixed(4)} | ${siCrit} | ${accmagAvg.toFixed(4)} | ${drs} | ${ltrc} | ${latg} |\n`;
    }

    return md;
}

// ─────────────────────────────────────────────────────────────────────────────
async function main() {
    const fromStr = process.argv[2] || '2025-10-01';
    const toStr   = process.argv[3] || new Date().toISOString().substring(0, 10);
    const fromDate = new Date(`${fromStr}T00:00:00.000Z`);
    const toDate   = new Date(`${toStr}T23:59:59.999Z`);

    console.log(`\n[DOBACK024] Informe detallado anomalías | ${fromStr} .. ${toStr}`);
    console.log(`Directorio de salida: ${OUT_DIR}\n`);

    ensureDir(OUT_DIR);

    // 1. Obtener sesiones anómalas
    const sessions = await getAnomalousSessions(fromDate, toDate);
    console.log(`Sesiones anómalas encontradas: ${sessions.length}`);

    // Agrupar por mes
    const byMonth = new Map<string, SessionStat[]>();
    for (const s of sessions) {
        const m = madridMonth(s.start_time);
        if (!byMonth.has(m)) byMonth.set(m, []);
        byMonth.get(m)!.push(s);
    }

    // ── Markdown maestro ──────────────────────────────────────────────────────
    let masterMd = `# DOBACK024 — Informe detallado anomalías de sensor\n`;
    masterMd += `**Vehículo 11.11** | dispositivo DOBACK024 | CMadrid  \n`;
    masterMd += `**Periodo analizado:** ${fromStr} → ${toStr}  \n`;
    masterMd += `**Generado:** ${new Date().toISOString()}  \n\n`;
    masterMd += `> Los datos crudos (\`StabilityMeasurement\`) no se modifican; este informe muestra los valores tal como los emitió el sensor.  \n`;
    masterMd += `> Umbrales de anomalía: \`stddev_SI > 0.12\` ó \`|roll| > 10.000°\` en >100 mediciones ó \`max|roll| > 50.000°\`.  \n\n`;

    masterMd += `## Resumen por mes\n\n`;
    masterMd += `| Mes | Sesiones anómalas | Total mediciones | Máx |roll| | Máx stddev_SI |\n`;
    masterMd += `|---|---|---|---|---|\n`;

    for (const [mes, sessMes] of [...byMonth.entries()].sort()) {
        const totalMeds = sessMes.reduce((a, s) => a + Number(s.total_meds), 0);
        const maxRoll   = Math.max(...sessMes.map(s => s.max_abs_roll ?? 0));
        const maxStddev = Math.max(...sessMes.map(s => s.stddev_si ?? 0));
        masterMd += `| [${mes}](#${mes.replace('-', '')}) | ${sessMes.length} | ${totalMeds.toLocaleString()} | ${maxRoll.toExponential(2)} | ${maxStddev.toFixed(4)} |\n`;
    }

    masterMd += `\n---\n`;

    // 2. Por cada mes: crear directorio y procesar sesiones
    for (const [mes, sessMes] of [...byMonth.entries()].sort()) {
        const mesDir = path.join(OUT_DIR, mes);
        ensureDir(mesDir);

        masterMd += `\n## ${mes}\n\n`;
        masterMd += `**${sessMes.length} sesiones anómalas**\n`;

        for (const sess of sessMes) {
            const dateStr = madridDate(sess.start_time);
            const shortId = sess.session_id.substring(0, 8);
            const jsonFile = path.join(mesDir, `sesion-${dateStr}-${shortId}.json`);

            console.log(`  → ${dateStr} (${shortId}…) | ${Number(sess.total_meds).toLocaleString()} meds | ${sess.anomaly_flags}`);

            // 3. Obtener agregados por minuto
            const minutes = await getMinuteAggregates(sess.session_id);

            // 4. Construir JSON de sesión
            const sessionJson = {
                meta: {
                    vehiculo: '11.11',
                    dispositivo: 'DOBACK024',
                    organizacion: 'CMadrid',
                    session_id: sess.session_id,
                    inicio_madrid: fmtTs(sess.start_time),
                    fin_madrid: sess.end_time ? fmtTs(sess.end_time) : null,
                    total_mediciones: Number(sess.total_meds),
                    anomaly_flags: sess.anomaly_flags || '',
                    resumen_sensor: {
                        roll_gt_1k: Number(sess.roll_gt_1k),
                        roll_gt_10k: Number(sess.roll_gt_10k),
                        max_abs_roll: sess.max_abs_roll ? parseFloat(sess.max_abs_roll.toFixed(2)) : null,
                        stddev_si: sess.stddev_si ? parseFloat(sess.stddev_si.toFixed(6)) : null,
                        avg_si: sess.avg_si ? parseFloat(sess.avg_si.toFixed(4)) : null,
                        min_si: sess.min_si ? parseFloat(sess.min_si.toFixed(4)) : null,
                        si_critical_lt020: Number(sess.si_critical),
                    },
                    eventos: {
                        grave: Number(sess.eventos_grave),
                        moderada: Number(sess.eventos_moderada),
                        leve: Number(sess.eventos_leve),
                    },
                },
                // Leyenda de campos
                leyenda: {
                    minuto: 'Timestamp truncado al minuto (Europe/Madrid)',
                    meds: 'Mediciones en ese minuto',
                    roll: 'Ángulo inclinación lateral (°) — valores >1000° son físicamente imposibles',
                    pitch: 'Ángulo inclinación frontal (°)',
                    yaw: 'Ángulo de guiñada (°)',
                    si: 'Índice de estabilidad (0=máximo riesgo, 1=estable). >0.50 = normal',
                    sif: 'SI frontal',
                    accmag: 'Magnitud de aceleración resultante',
                    aceleracion: 'ax/ay/az en m/s²: lateral, longitudinal, vertical',
                    velocidad_angular_deg_s: 'gx/gy/gz en °/s (giroscopio)',
                    flags_activos: 'Conteo de muestras donde el flag era TRUE en ese minuto',
                    confidence: 'Confianza del detector (0-1)',
                },
                agregados_por_minuto: minutes.map(minuteToJson),
            };

            fs.writeFileSync(jsonFile, JSON.stringify(sessionJson, null, 2), 'utf8');

            // 5. Añadir sección al markdown maestro
            const relJson = path.join(mes, path.basename(jsonFile));
            masterMd += sessionMarkdown(sess, minutes, relJson);
        }

        masterMd += `\n---\n`;
    }

    // 6. Escribir markdown maestro
    const mdFile = path.join(OUT_DIR, 'resumen-general.md');
    fs.writeFileSync(mdFile, masterMd, 'utf8');

    // 7. Resumen consola
    console.log(`\n${'═'.repeat(70)}`);
    console.log(`  INFORME GENERADO`);
    console.log(`${'═'.repeat(70)}`);
    console.log(`  Directorio: ${OUT_DIR}`);
    console.log(`  Markdown maestro: ${mdFile}`);
    console.log(`  Meses con anomalías: ${byMonth.size}`);
    console.log(`  Total sesiones: ${sessions.length}`);

    const totalMeds = sessions.reduce((a, s) => a + Number(s.total_meds), 0);
    console.log(`  Total mediciones procesadas: ${totalMeds.toLocaleString()}`);
    console.log('');

    for (const [mes, sessMes] of [...byMonth.entries()].sort()) {
        console.log(`  ${mes}: ${sessMes.length} sesiones`);
        for (const s of sessMes) {
            const d = madridDate(s.start_time);
            console.log(`    ${d} | ${Number(s.total_meds).toLocaleString().padStart(7)} meds | ${(s.stddev_si ?? 0).toFixed(4)} stddev_SI | max|roll|=${s.max_abs_roll?.toExponential(2) ?? 'N/A'} | flags: ${s.anomaly_flags}`);
        }
    }
    console.log(`${'═'.repeat(70)}\n`);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
