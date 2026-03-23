/**
 * Duración y densidad de sesiones 11.11 vs 41.11 (y resto org).
 * Uso: npx ts-node --transpile-only scripts/auditoria/verificacion-sesiones-duracion.ts
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });

import { prisma } from '../../src/lib/prisma';
import { createLogger } from '../../src/utils/logger';

const logger = createLogger('verificacion-sesiones-duracion');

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

    const summary = await prisma.$queryRaw<
        Array<{
            identifier: string;
            name: string;
            num_sessions: bigint;
            with_end: bigint;
            avg_duration_h: number | null;
            max_duration_h: number | null;
            max_sessions_same_day: bigint;
        }>
    >`
        WITH base AS (
            SELECT s.id,
                   s."vehicleId",
                   s."startTime",
                   s."endTime",
                   EXTRACT(EPOCH FROM (s."endTime" - s."startTime")) / 3600.0 AS dur_h,
                   DATE_TRUNC('day', s."startTime" AT TIME ZONE 'UTC') AS day_utc
            FROM "Session" s
            WHERE s."organizationId" = ${org.id}
              AND s."startTime" >= ${fromDate}::timestamptz
              AND s."startTime" < ${toDate}::timestamptz
              AND s.type != 'TRAINING'
        ),
        per_day AS (
            SELECT "vehicleId", day_utc, COUNT(*)::bigint AS cnt
            FROM base
            GROUP BY "vehicleId", day_utc
        ),
        max_day AS (
            SELECT "vehicleId", MAX(cnt)::bigint AS max_sessions_same_day
            FROM per_day
            GROUP BY "vehicleId"
        )
        SELECT v.identifier,
               v.name,
               COUNT(*)::bigint AS num_sessions,
               COUNT(b."endTime")::bigint AS with_end,
               AVG(b.dur_h) FILTER (WHERE b."endTime" IS NOT NULL) AS avg_duration_h,
               MAX(b.dur_h) FILTER (WHERE b."endTime" IS NOT NULL) AS max_duration_h,
               COALESCE(MAX(m.max_sessions_same_day), 0::bigint) AS max_sessions_same_day
        FROM base b
        JOIN "Vehicle" v ON v.id = b."vehicleId"
        LEFT JOIN max_day m ON m."vehicleId" = b."vehicleId"
        GROUP BY v.id, v.identifier, v.name
        ORDER BY v.identifier
    `;

    console.log('\n=== Sesiones: duración y máximo de sesiones el mismo día (UTC) ===\n');
    for (const r of summary) {
        console.log(
            `${r.identifier} (${r.name}): sessions=${r.num_sessions} con_end=${r.with_end} avg_h=${r.avg_duration_h?.toFixed(2) ?? 'n/a'} max_h=${r.max_duration_h?.toFixed(2) ?? 'n/a'} max_same_day=${r.max_sessions_same_day}`
        );
    }
    console.log('');
}

main()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
