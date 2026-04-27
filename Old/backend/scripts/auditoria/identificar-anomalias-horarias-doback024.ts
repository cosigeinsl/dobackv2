/**
 * Identifica días y horas con anomalías claras del sensor DOBACK024 (vehículo 11.11, CMadrid).
 * Analiza StabilityMeasurement crudos (sin filtrar): |roll|, stddev(SI), SI crítico.
 * Cruza con stability_events para correlacionar con eventos detectados.
 *
 * Uso: npx ts-node --transpile-only scripts/auditoria/identificar-anomalias-horarias-doback024.ts [from] [to]
 * Default: 2025-10-01 .. 2026-03-25 (todo el histórico disponible)
 *
 * Salida:
 *   1. Resumen por día (top días con más anomalías)
 *   2. Top 30 horas más anómalas (score combinado roll + SI)
 *   3. Sesiones concretas con patrón anómalo confirmado
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });

import { prisma } from '../../src/lib/prisma';
import { createLogger } from '../../src/utils/logger';

const logger = createLogger('anomalias-horarias-doback024');

const VEHICLE_ID = '8d4b386b-1a6e-4365-a46b-cb5ba5c90c47';
const ORG_ID = '9d91c088-5941-40d7-8ff0-7bcd104fd563';

// Umbrales (mismos que EventDetectorWithGPS)
const ROLL_FILTER_DEG = 1000;   // filtro automático del detector
const ROLL_EXTREME = 10000;     // "extremo"
const SI_STDDEV_THRESHOLD = 0.12;
const SI_CRITICAL = 0.20;       // severidad GRAVE
const SI_LEVE = 0.50;           // umbral de apertura de episodio

function sep(char = '─', len = 90) {
    return char.repeat(len);
}

function fmtDate(d: Date | string) {
    const dt = new Date(d);
    return dt.toISOString().replace('T', ' ').substring(0, 16);
}

async function main() {
    const fromStr = process.argv[2] || '2025-10-01';
    const toStr = process.argv[3] || '2026-03-25';
    const fromDate = new Date(`${fromStr}T00:00:00.000Z`);
    const toDate = new Date(`${toStr}T23:59:59.999Z`);

    logger.info(
        `Analizando DOBACK024 (vehículo 11.11) | periodo: ${fromStr} .. ${toStr}`
    );

    // ─── 1. RESUMEN POR DÍA ──────────────────────────────────────────────────
    const byDay = await prisma.$queryRaw<
        Array<{
            fecha: Date;
            total_meds: bigint;
            roll_gt_1k: bigint;    // filtrados automáticamente por el detector
            roll_gt_10k: bigint;   // extremos claros
            max_abs_roll: number | null;
            stddev_si: number | null;
            avg_si: number | null;
            min_si: number | null;
            si_critical: bigint;   // SI < 0.20 (GRAVE)
            si_below_leve: bigint; // SI < 0.50 (episodio abierto)
        }>
    >`
        SELECT
            DATE_TRUNC('day', sm.timestamp AT TIME ZONE 'Europe/Madrid')::date AS fecha,
            COUNT(*)::bigint AS total_meds,
            COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_FILTER_DEG})::bigint AS roll_gt_1k,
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
        ORDER BY fecha DESC
    `;

    console.log('\n' + sep('═'));
    console.log('  DOBACK024 — Anomalías de sensor por DÍA (datos crudos en Europe/Madrid)');
    console.log(sep('═'));
    console.log(
        [
            'Fecha'.padEnd(12),
            'Meds'.padStart(8),
            '|r|>1k'.padStart(8),
            '|r|>10k'.padStart(8),
            'max|roll|'.padStart(12),
            'stddev_SI'.padStart(10),
            'avg_SI'.padStart(8),
            'min_SI'.padStart(8),
            'SI<0.20'.padStart(8),
            '⚠ anomalía'.padStart(12)
        ].join(' ')
    );
    console.log(sep());

    const anomalousDays: string[] = [];

    for (const r of byDay) {
        const rollPct = r.total_meds > 0n
            ? ((Number(r.roll_gt_1k) / Number(r.total_meds)) * 100).toFixed(1)
            : '0.0';
        const isAnomaly =
            (r.stddev_si != null && r.stddev_si > SI_STDDEV_THRESHOLD) ||
            r.roll_gt_10k > 100n ||
            (r.max_abs_roll != null && r.max_abs_roll > 50000);
        const dateStr = new Date(r.fecha).toISOString().substring(0, 10);
        if (isAnomaly) anomalousDays.push(dateStr);

        console.log(
            [
                dateStr.padEnd(12),
                String(r.total_meds).padStart(8),
                `${String(r.roll_gt_1k)}(${rollPct}%)`.padStart(8),
                String(r.roll_gt_10k).padStart(8),
                (r.max_abs_roll != null ? r.max_abs_roll.toExponential(2) : 'N/A').padStart(12),
                (r.stddev_si != null ? r.stddev_si.toFixed(4) : 'N/A').padStart(10),
                (r.avg_si != null ? r.avg_si.toFixed(3) : 'N/A').padStart(8),
                (r.min_si != null ? r.min_si.toFixed(3) : 'N/A').padStart(8),
                String(r.si_critical).padStart(8),
                (isAnomaly ? '✗ SÍ' : '✓ ok').padStart(12)
            ].join(' ')
        );
    }
    console.log(sep());
    console.log(`  Total días anómalos: ${anomalousDays.length} / ${byDay.length}`);

    // ─── 2. TOP HORAS MÁS ANÓMALAS ───────────────────────────────────────────
    const byHour = await prisma.$queryRaw<
        Array<{
            hora: Date;
            total_meds: bigint;
            roll_gt_1k: bigint;
            roll_gt_10k: bigint;
            max_abs_roll: number | null;
            stddev_si: number | null;
            avg_si: number | null;
            min_si: number | null;
            si_critical: bigint;
            si_below_leve: bigint;
        }>
    >`
        SELECT
            DATE_TRUNC('hour', sm.timestamp AT TIME ZONE 'Europe/Madrid') AS hora,
            COUNT(*)::bigint AS total_meds,
            COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_FILTER_DEG})::bigint AS roll_gt_1k,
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
        GROUP BY DATE_TRUNC('hour', sm.timestamp AT TIME ZONE 'Europe/Madrid')
        HAVING
            STDDEV_POP(sm.si) > 0.08
            OR COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_FILTER_DEG}) > 5
            OR COUNT(*) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_CRITICAL}) > 10
        ORDER BY (
            COALESCE(STDDEV_POP(sm.si), 0) * 0.5
            + COALESCE(COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_EXTREME})::float / NULLIF(COUNT(*), 0), 0) * 0.3
            + COALESCE(COUNT(*) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_CRITICAL})::float / NULLIF(COUNT(*), 0), 0) * 0.2
        ) DESC
        LIMIT 30
    `;

    console.log('\n' + sep('═'));
    console.log('  TOP 30 HORAS con mayor anomalía de sensor (score ponderado)');
    console.log('  Score = stddev_SI×0.5 + pct_roll_10k×0.3 + pct_SI_crítico×0.2');
    console.log(sep('═'));
    console.log(
        [
            'Hora (Madrid)'.padEnd(17),
            'Meds'.padStart(6),
            '|r|>1k'.padStart(7),
            '|r|>10k'.padStart(8),
            'max|roll|'.padStart(12),
            'stddev_SI'.padStart(10),
            'avg_SI'.padStart(7),
            'min_SI'.padStart(7),
            'SI<0.20'.padStart(8),
            'score'.padStart(7)
        ].join(' ')
    );
    console.log(sep());

    for (const r of byHour) {
        const total = Number(r.total_meds);
        const pctRoll10k = total > 0 ? Number(r.roll_gt_10k) / total : 0;
        const pctCrit = total > 0 ? Number(r.si_critical) / total : 0;
        const stddev = r.stddev_si ?? 0;
        const score = stddev * 0.5 + pctRoll10k * 0.3 + pctCrit * 0.2;

        const horaStr = fmtDate(r.hora);

        console.log(
            [
                horaStr.padEnd(17),
                String(r.total_meds).padStart(6),
                String(r.roll_gt_1k).padStart(7),
                String(r.roll_gt_10k).padStart(8),
                (r.max_abs_roll != null ? r.max_abs_roll.toExponential(2) : 'N/A').padStart(12),
                (r.stddev_si != null ? r.stddev_si.toFixed(4) : 'N/A').padStart(10),
                (r.avg_si != null ? r.avg_si.toFixed(3) : 'N/A').padStart(7),
                (r.min_si != null ? r.min_si.toFixed(3) : 'N/A').padStart(7),
                String(r.si_critical).padStart(8),
                score.toFixed(4).padStart(7)
            ].join(' ')
        );
    }

    // ─── 3. SESIONES CON ANOMALÍA CONFIRMADA ─────────────────────────────────
    const sessions = await prisma.$queryRaw<
        Array<{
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
        }>
    >`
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

    console.log('\n' + sep('═'));
    console.log(`  SESIONES con anomalía confirmada (${sessions.length} sesiones)`);
    console.log(sep('═'));
    console.log(
        [
            'Inicio sesión (Madrid)'.padEnd(22),
            'Meds'.padStart(6),
            '|r|>1k'.padStart(7),
            '|r|>10k'.padStart(8),
            'stddev_SI'.padStart(10),
            'min_SI'.padStart(7),
            'G/M/L ev'.padStart(10),
            'Flags'
        ].join(' ')
    );
    console.log(sep());

    for (const r of sessions) {
        const startStr = fmtDate(r.start_time);
        const evStr = `${r.eventos_grave}/${r.eventos_moderada}/${r.eventos_leve}`;
        console.log(
            [
                startStr.padEnd(22),
                String(r.total_meds).padStart(6),
                String(r.roll_gt_1k).padStart(7),
                String(r.roll_gt_10k).padStart(8),
                (r.stddev_si != null ? r.stddev_si.toFixed(4) : 'N/A').padStart(10),
                (r.min_si != null ? r.min_si.toFixed(3) : 'N/A').padStart(7),
                evStr.padStart(10),
                `  ${r.anomaly_flags || ''}`
            ].join(' ')
        );
    }

    // ─── 4. EVENTOS GRAVITY POR DÍA (correlación con crudo) ──────────────────
    const eventsByDay = await prisma.$queryRaw<
        Array<{
            fecha: Date;
            grave: bigint;
            moderada: bigint;
            leve: bigint;
            total: bigint;
            tipos: string;
        }>
    >`
        SELECT
            DATE_TRUNC('day', se.timestamp AT TIME ZONE 'Europe/Madrid')::date AS fecha,
            COUNT(*) FILTER (WHERE se.severity = 'GRAVE')::bigint AS grave,
            COUNT(*) FILTER (WHERE se.severity = 'MODERADA')::bigint AS moderada,
            COUNT(*) FILTER (WHERE se.severity = 'LEVE')::bigint AS leve,
            COUNT(*)::bigint AS total,
            STRING_AGG(DISTINCT se.type, ', ') AS tipos
        FROM stability_events se
        JOIN "Session" s ON s.id = se.session_id
        WHERE s."vehicleId" = ${VEHICLE_ID}
          AND s."organizationId" = ${ORG_ID}
          AND se.timestamp >= ${fromDate}::timestamptz
          AND se.timestamp <= ${toDate}::timestamptz
        GROUP BY DATE_TRUNC('day', se.timestamp AT TIME ZONE 'Europe/Madrid')
        ORDER BY fecha DESC
    `;

    console.log('\n' + sep('═'));
    console.log('  stability_events por DÍA (ya procesados/filtrados por el detector)');
    console.log(sep('═'));
    console.log(
        [
            'Fecha'.padEnd(12),
            'GRAVE'.padStart(6),
            'MODER'.padStart(6),
            'LEVE'.padStart(6),
            'Total'.padStart(6),
            'Tipos detectados'
        ].join(' ')
    );
    console.log(sep());

    for (const r of eventsByDay) {
        const dateStr = new Date(r.fecha).toISOString().substring(0, 10);
        console.log(
            [
                dateStr.padEnd(12),
                String(r.grave).padStart(6),
                String(r.moderada).padStart(6),
                String(r.leve).padStart(6),
                String(r.total).padStart(6),
                `  ${r.tipos || ''}`
            ].join(' ')
        );
    }

    console.log('\n' + sep('═'));
    console.log('  FIN DEL ANÁLISIS');
    console.log(sep('═') + '\n');

    logger.info('Análisis completado');
}

main()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
