/**
 * Distribución de tamaño de sesión (conteo de mediciones de estabilidad) para inferir
 * si el parser usa rama streaming (>10 MB buffer) vs en memoria.
 * Umbral aproximado: ~60k líneas de datos ≈ 10 MB (línea ~150–200 bytes).
 * Uso: npx ts-node --transpile-only scripts/auditoria/verificacion-parser-streaming-sesiones.ts
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });

import { prisma } from '../../src/lib/prisma';
import { createLogger } from '../../src/utils/logger';

const logger = createLogger('verificacion-streaming-sesiones');

const LINES_THRESHOLD = 60000; // proxy para archivo > 10 MB en parser

async function main() {
    const orgName = process.argv[2] || 'CMadrid';
    const fromStr = process.argv[3] || '2025-10-01';
    const toStr = process.argv[4] || '2026-03-02';
    const fromDate = new Date(`${fromStr}T00:00:00.000Z`);
    const toDate = new Date(`${toStr}T00:00:00.000Z`);

    const org = await prisma.organization.findFirst({
        where: { name: { contains: orgName, mode: 'insensitive' } },
        select: { id: true, name: true }
    });
    if (!org) {
        logger.error(`Organización no encontrada: ${orgName}`);
        process.exit(1);
    }

    const perVehicle = await prisma.$queryRaw<
        Array<{
            identifier: string;
            name: string;
            num_sessions: bigint;
            sessions_over_threshold: bigint;
            max_meds_one_session: bigint;
            p50_meds: number | null;
            p90_meds: number | null;
        }>
    >`
        WITH per_session AS (
            SELECT s."vehicleId",
                   sm."sessionId",
                   COUNT(*)::bigint AS meds
            FROM "StabilityMeasurement" sm
            JOIN "Session" s ON s.id = sm."sessionId"
            WHERE s."organizationId" = ${org.id}
              AND s."startTime" >= ${fromDate}::timestamptz
              AND s."startTime" < ${toDate}::timestamptz
              AND s.type != 'TRAINING'
            GROUP BY s."vehicleId", sm."sessionId"
        ),
        agg AS (
            SELECT ps."vehicleId",
                   COUNT(*)::bigint AS num_sessions,
                   COUNT(*) FILTER (WHERE ps.meds > ${LINES_THRESHOLD})::bigint AS sessions_over_threshold,
                   MAX(ps.meds) AS max_meds_one_session,
                   PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ps.meds) AS p50_meds,
                   PERCENTILE_CONT(0.9) WITHIN GROUP (ORDER BY ps.meds) AS p90_meds
            FROM per_session ps
            GROUP BY ps."vehicleId"
        )
        SELECT v.identifier,
               v.name,
               a.num_sessions,
               a.sessions_over_threshold,
               a.max_meds_one_session::bigint,
               a.p50_meds,
               a.p90_meds
        FROM agg a
        JOIN "Vehicle" v ON v.id = a."vehicleId"
        ORDER BY v.identifier
    `;

    console.log('\n=== Sesiones: conteo mediciones/estabilidad (proxy tamaño archivo parser) ===');
    console.log(`Umbral aprox. streaming (>10MB): > ${LINES_THRESHOLD} mediciones/sesión\n`);
    console.log(
        [
            'identifier'.padEnd(12),
            'sessions'.padStart(10),
            '>thr'.padStart(8),
            'max_meds'.padStart(12),
            'p50'.padStart(10),
            'p90'.padStart(10)
        ].join(' ')
    );
    for (const r of perVehicle) {
        console.log(
            [
                r.identifier.padEnd(12),
                String(r.num_sessions).padStart(10),
                String(r.sessions_over_threshold).padStart(8),
                String(r.max_meds_one_session).padStart(12),
                (r.p50_meds != null ? r.p50_meds.toFixed(0) : '').padStart(10),
                (r.p90_meds != null ? r.p90_meds.toFixed(0) : '').padStart(10)
            ].join(' ')
        );
    }
    console.log(
        '\nNota: SI y roll se parsean igual en streaming y no-streaming; solo gx/gy/gz/accmag difieren entre ramas.\n'
    );
}

main()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
