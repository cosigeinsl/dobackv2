/**
 * Exporta TODAS las filas crudas de StabilityMeasurement de sesiones anómalas del DOBACK024
 * en un único CSV con todas las columnas de la tabla, más dos columnas de contexto:
 *   session_date_madrid  — fecha de la sesión en Europe/Madrid
 *   anomaly_flags        — flags de anomalía detectados en la sesión
 *
 * Columnas: session_date_madrid, anomaly_flags, id, timestamp, ax, ay, az, gx, gy, gz,
 *           roll, pitch, yaw, timeantwifi, sessionId, createdAt, isDRSHigh, isLTRCritical,
 *           isLateralGForceHigh, temperature, updatedAt, accmag, microsds, si,
 *           usciclo1..8, sif, confidence
 *
 * Uso: npx ts-node --transpile-only scripts/auditoria/exportar-crudos-anomalias-doback024.ts [from] [to]
 * Default: 2025-10-01 .. hoy
 *
 * Salida: docs/AUDITORIA/DOBACK024-ANOMALIAS-DETALLADAS/DOBACK024-datos-crudos-completos.csv
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const VEHICLE_ID = '8d4b386b-1a6e-4365-a46b-cb5ba5c90c47';
const ORG_ID     = '9d91c088-5941-40d7-8ff0-7bcd104fd563';

const ROLL_FILTER_DEG     = 1000;
const ROLL_EXTREME        = 10000;
const SI_STDDEV_THRESHOLD = 0.12;
const SI_CRITICAL         = 0.20;

const OUT_DIR  = path.join(__dirname, '../../../docs/AUDITORIA/DOBACK024-ANOMALIAS-DETALLADAS');
const OUT_FILE = path.join(OUT_DIR, 'DOBACK024-datos-crudos-completos.csv');

const BATCH_SIZE = 5000;

// ─── CSV helpers ─────────────────────────────────────────────────────────────
function csvVal(v: unknown): string {
    if (v === null || v === undefined) return '';
    const s = String(v);
    // Escapar si contiene coma, comilla o salto de línea
    if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
        return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
}

function csvRow(vals: unknown[]): string {
    return vals.map(csvVal).join(',') + '\n';
}

// ─── Columnas CSV (orden igual al ejemplo del usuario + contexto al inicio) ──
const CSV_HEADER = [
    'session_date_madrid',
    'anomaly_flags',
    'id',
    'timestamp',
    'ax', 'ay', 'az',
    'gx', 'gy', 'gz',
    'roll', 'pitch', 'yaw',
    'timeantwifi',
    'sessionId',
    'createdAt',
    'isDRSHigh', 'isLTRCritical', 'isLateralGForceHigh',
    'temperature',
    'updatedAt',
    'accmag',
    'microsds',
    'si',
    'usciclo1', 'usciclo2', 'usciclo3', 'usciclo4',
    'usciclo5', 'usciclo6', 'usciclo7', 'usciclo8',
    'sif',
    'confidence',
];

// ─── Tipos ────────────────────────────────────────────────────────────────────
interface SessionInfo {
    session_id:    string;
    start_time:    Date;
    total_meds:    bigint;
    roll_gt_1k:    bigint;
    roll_gt_10k:   bigint;
    max_abs_roll:  number | null;
    stddev_si:     number | null;
    si_critical:   bigint;
    anomaly_flags: string;
}

interface RawMeasurement {
    id:                  string;
    timestamp:           Date;
    ax:                  number | null;
    ay:                  number | null;
    az:                  number | null;
    gx:                  number | null;
    gy:                  number | null;
    gz:                  number | null;
    roll:                number | null;
    pitch:               number | null;
    yaw:                 number | null;
    timeantwifi:         number | null;
    sessionId:           string;
    createdAt:           Date;
    isDRSHigh:           boolean;
    isLTRCritical:       boolean;
    isLateralGForceHigh: boolean;
    temperature:         number | null;
    updatedAt:           Date;
    accmag:              number | null;
    microsds:            number | null;
    si:                  number | null;
    usciclo1:            number | null;
    usciclo2:            number | null;
    usciclo3:            number | null;
    usciclo4:            number | null;
    usciclo5:            number | null;
    usciclo6:            number | null;
    usciclo7:            number | null;
    usciclo8:            number | null;
    sif:                 number | null;
    confidence:          number | null;
}

// ─── Queries ─────────────────────────────────────────────────────────────────
async function getAnomalousSessions(fromDate: Date, toDate: Date): Promise<SessionInfo[]> {
    return prisma.$queryRaw<SessionInfo[]>`
        SELECT
            s.id AS session_id,
            s."startTime" AS start_time,
            COUNT(sm.id)::bigint AS total_meds,
            COUNT(sm.id) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_FILTER_DEG})::bigint  AS roll_gt_1k,
            COUNT(sm.id) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_EXTREME})::bigint     AS roll_gt_10k,
            MAX(ABS(sm.roll)) AS max_abs_roll,
            STDDEV_POP(sm.si) AS stddev_si,
            COUNT(sm.id) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_CRITICAL})::bigint AS si_critical,
            CONCAT_WS(', ',
                CASE WHEN STDDEV_POP(sm.si) > ${SI_STDDEV_THRESHOLD} THEN 'stddev_SI_alto' END,
                CASE WHEN COUNT(sm.id) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_EXTREME}) > 100 THEN 'roll_extremo' END,
                CASE WHEN MAX(ABS(sm.roll)) > 50000 THEN 'roll_max_critico' END,
                CASE WHEN COUNT(sm.id) FILTER (WHERE sm.si IS NOT NULL AND sm.si < ${SI_CRITICAL}) > 50 THEN 'SI_critico_frecuente' END
            ) AS anomaly_flags
        FROM "Session" s
        JOIN "StabilityMeasurement" sm ON sm."sessionId" = s.id
        WHERE s."vehicleId" = ${VEHICLE_ID}
          AND s."organizationId" = ${ORG_ID}
          AND s."startTime" >= ${fromDate}::timestamptz
          AND s."startTime" <= ${toDate}::timestamptz
          AND s.type != 'TRAINING'
        GROUP BY s.id
        HAVING
            STDDEV_POP(sm.si) > ${SI_STDDEV_THRESHOLD}
            OR COUNT(sm.id) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > ${ROLL_EXTREME}) > 100
            OR MAX(ABS(sm.roll)) > 50000
        ORDER BY s."startTime" ASC
    `;
}

async function getBatch(sessionId: string, offset: number): Promise<RawMeasurement[]> {
    return prisma.$queryRaw<RawMeasurement[]>`
        SELECT
            sm.id,
            sm.timestamp,
            sm.ax, sm.ay, sm.az,
            sm.gx, sm.gy, sm.gz,
            sm.roll, sm.pitch, sm.yaw,
            sm.timeantwifi,
            sm."sessionId",
            sm."createdAt",
            sm."isDRSHigh",
            sm."isLTRCritical",
            sm."isLateralGForceHigh",
            sm.temperature,
            sm."updatedAt",
            sm.accmag,
            sm.microsds,
            sm.si,
            sm.usciclo1, sm.usciclo2, sm.usciclo3, sm.usciclo4,
            sm.usciclo5, sm.usciclo6, sm.usciclo7, sm.usciclo8,
            sm.sif,
            sm.confidence
        FROM "StabilityMeasurement" sm
        WHERE sm."sessionId" = ${sessionId}
        ORDER BY sm.timestamp ASC
        LIMIT ${BATCH_SIZE} OFFSET ${offset}
    `;
}

function madridDate(d: Date): string {
    return d.toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' }).substring(0, 10);
}

function rowToValues(
    row: RawMeasurement,
    sessionDate: string,
    anomalyFlags: string
): unknown[] {
    return [
        sessionDate,
        anomalyFlags,
        row.id,
        row.timestamp.toISOString(),
        row.ax, row.ay, row.az,
        row.gx, row.gy, row.gz,
        row.roll, row.pitch, row.yaw,
        row.timeantwifi,
        row.sessionId,
        row.createdAt.toISOString(),
        row.isDRSHigh, row.isLTRCritical, row.isLateralGForceHigh,
        row.temperature,
        row.updatedAt.toISOString(),
        row.accmag,
        row.microsds,
        row.si,
        row.usciclo1, row.usciclo2, row.usciclo3, row.usciclo4,
        row.usciclo5, row.usciclo6, row.usciclo7, row.usciclo8,
        row.sif,
        row.confidence,
    ];
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
    const fromStr  = process.argv[2] || '2025-10-01';
    const toStr    = process.argv[3] || new Date().toISOString().substring(0, 10);
    const fromDate = new Date(`${fromStr}T00:00:00.000Z`);
    const toDate   = new Date(`${toStr}T23:59:59.999Z`);

    console.log(`\n[DOBACK024] Exportación crudos completos | ${fromStr} .. ${toStr}`);
    console.log(`Salida: ${OUT_FILE}\n`);

    fs.mkdirSync(OUT_DIR, { recursive: true });

    // Abrir stream de escritura
    const stream = fs.createWriteStream(OUT_FILE, { encoding: 'utf8' });
    stream.write('\uFEFF'); // BOM UTF-8 para compatibilidad Excel
    stream.write(csvRow(CSV_HEADER));

    // Obtener sesiones anómalas
    const sessions = await getAnomalousSessions(fromDate, toDate);
    console.log(`Sesiones anómalas: ${sessions.length}`);

    let totalRows = 0;
    let sessionNum = 0;

    for (const sess of sessions) {
        sessionNum++;
        const sessionDate = madridDate(sess.start_time);
        const flags       = sess.anomaly_flags || '';
        const totalMeds   = Number(sess.total_meds);

        console.log(
            `  [${String(sessionNum).padStart(2)}/${sessions.length}] ${sessionDate}` +
            ` | ${totalMeds.toLocaleString().padStart(7)} filas` +
            ` | ${flags}`
        );

        let offset = 0;
        let batchNum = 0;

        while (true) {
            const batch = await getBatch(sess.session_id, offset);
            if (batch.length === 0) break;

            batchNum++;
            let batchStr = '';
            for (const row of batch) {
                batchStr += csvRow(rowToValues(row, sessionDate, flags));
            }

            // Escribir batch al stream (await drain si el buffer está lleno)
            const ok = stream.write(batchStr);
            if (!ok) {
                await new Promise<void>((resolve) => stream.once('drain', resolve));
            }

            totalRows += batch.length;
            offset += batch.length;

            process.stdout.write(
                `\r      batch ${batchNum} | ${offset.toLocaleString()}/${totalMeds.toLocaleString()} filas escritas   `
            );

            if (batch.length < BATCH_SIZE) break;
        }
        console.log(''); // newline tras el progreso
    }

    // Cerrar stream
    await new Promise<void>((resolve, reject) => {
        stream.end((err?: Error | null) => (err ? reject(err) : resolve()));
    });

    const stats   = fs.statSync(OUT_FILE);
    const fileMB  = (stats.size / 1024 / 1024).toFixed(2);

    console.log(`\n${'═'.repeat(65)}`);
    console.log(`  EXPORTACIÓN COMPLETADA`);
    console.log(`${'═'.repeat(65)}`);
    console.log(`  Archivo : ${OUT_FILE}`);
    console.log(`  Tamaño  : ${fileMB} MB`);
    console.log(`  Filas   : ${totalRows.toLocaleString()} (+ 1 cabecera)`);
    console.log(`  Sesiones: ${sessions.length}`);
    console.log(`  Columnas: ${CSV_HEADER.length}`);
    console.log(`${'═'.repeat(65)}\n`);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
