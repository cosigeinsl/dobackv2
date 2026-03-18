/**
 * Diagnóstico exhaustivo: 11.11 (DOBACK024) vs 41.11 (DOBACK028)
 * Compara StabilityMeasurement, GPS, sesiones duplicadas, tipos de evento.
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const ORG_NAME = 'CMadrid';
const FROM = '2025-10-01';
const TO = '2026-03-01';

async function main() {
    const org = await prisma.organization.findFirst({
        where: { name: { contains: ORG_NAME, mode: 'insensitive' } },
        select: { id: true, name: true },
    });
    if (!org) {
        console.error('Organización no encontrada:', ORG_NAME);
        process.exit(1);
    }

    const fromDate = new Date(FROM + 'T00:00:00.000Z');
    const toDate = new Date(TO + 'T00:00:00.000Z');

    const v11 = await prisma.vehicle.findFirst({
        where: { organizationId: org.id, identifier: 'DOBACK024' },
        select: { id: true, name: true, identifier: true },
    });
    const v41 = await prisma.vehicle.findFirst({
        where: { organizationId: org.id, identifier: 'DOBACK028' },
        select: { id: true, name: true, identifier: true },
    });

    if (!v11 || !v41) {
        console.error('Vehículos no encontrados.');
        process.exit(1);
    }

    console.log('\n=== 1. StabilityMeasurement: muestras SI < 0.50 por sesión ===\n');

    for (const v of [v11, v41]) {
        const stats = await prisma.$queryRaw<
            Array<{ total: bigint; si_bajo_050: bigint; pct_si_bajo: number }>
        >`
            SELECT COUNT(*)::bigint AS total,
                   COUNT(*) FILTER (WHERE sm.si < 0.50)::bigint AS si_bajo_050,
                   CASE WHEN COUNT(*) > 0
                        THEN 100.0 * COUNT(*) FILTER (WHERE sm.si < 0.50) / COUNT(*)
                        ELSE 0 END AS pct_si_bajo
            FROM "StabilityMeasurement" sm
            JOIN "Session" s ON s.id = sm."sessionId"
            WHERE s."vehicleId" = ${v.id}
              AND s."startTime" < ${toDate}::timestamptz
              AND (s."endTime" IS NULL OR s."endTime" > ${fromDate}::timestamptz)
              AND s.type != 'TRAINING'
        `;

        const perSession = await prisma.$queryRaw<
            Array<{ session_id: string; total: bigint; si_bajo: bigint }>
        >`
            SELECT sm."sessionId" AS session_id,
                   COUNT(*)::bigint AS total,
                   COUNT(*) FILTER (WHERE sm.si < 0.50)::bigint AS si_bajo
            FROM "StabilityMeasurement" sm
            JOIN "Session" s ON s.id = sm."sessionId"
            WHERE s."vehicleId" = ${v.id}
              AND s."startTime" < ${toDate}::timestamptz
              AND (s."endTime" IS NULL OR s."endTime" > ${fromDate}::timestamptz)
              AND s.type != 'TRAINING'
            GROUP BY sm."sessionId"
        `;

        const sessions = await prisma.session.count({
            where: {
                vehicleId: v.id,
                startTime: { lt: toDate },
                endTime: { gt: fromDate },
                type: { not: 'TRAINING' },
            },
        });

        const total = Number(stats[0]?.total ?? 0);
        const siBajo = Number(stats[0]?.si_bajo_050 ?? 0);
        const pct = Number(stats[0]?.pct_si_bajo ?? 0);
        const avgPerSession = perSession.length > 0
            ? perSession.reduce((s, r) => s + Number(r.total), 0) / perSession.length
            : 0;
        const avgSiBajoPerSession = perSession.length > 0
            ? perSession.reduce((s, r) => s + Number(r.si_bajo), 0) / perSession.length
            : 0;

        console.log(`${v.name} (${v.identifier}):`);
        console.log(`  Sesiones: ${sessions}`);
        console.log(`  Total muestras estabilidad: ${total}`);
        console.log(`  Muestras SI<0.50: ${siBajo} (${pct.toFixed(2)}%)`);
        console.log(`  Media muestras/sesión: ${avgPerSession.toFixed(0)}`);
        console.log(`  Media SI<0.50/sesión: ${avgSiBajoPerSession.toFixed(0)}`);
        console.log('');
    }

    console.log('\n=== 2. GPS: GpsMeasurement y DataQualityMetrics ===\n');

    for (const v of [v11, v41]) {
        const gpsCount = await prisma.gpsMeasurement.count({
            where: {
                Session: {
                    vehicleId: v.id,
                    startTime: { lt: toDate },
                    endTime: { gt: fromDate },
                    type: { not: 'TRAINING' },
                },
            },
        });

        const sessions = await prisma.session.findMany({
            where: {
                vehicleId: v.id,
                startTime: { lt: toDate },
                endTime: { gt: fromDate },
                type: { not: 'TRAINING' },
            },
            select: { id: true },
        });
        const sessionIds = sessions.map((s) => s.id);

        let dqmCount = 0;
        let avgPctGps = 0;
        if (sessionIds.length > 0) {
            const dqm = await prisma.dataQualityMetrics.findMany({
                where: { sessionId: { in: sessionIds } },
                select: { porcentajeGPSValido: true, gpsTotal: true, estabilidadTotal: true },
            });
            dqmCount = dqm.length;
            avgPctGps = dqm.length > 0
                ? dqm.reduce((s, r) => s + r.porcentajeGPSValido, 0) / dqm.length
                : 0;
        }

        const sessionCount = sessions.length;
        const avgGpsPerSession = sessionCount > 0 ? gpsCount / sessionCount : 0;

        console.log(`${v.name} (${v.identifier}):`);
        console.log(`  Total puntos GPS: ${gpsCount}`);
        console.log(`  Media puntos GPS/sesión: ${avgGpsPerSession.toFixed(0)}`);
        console.log(`  Sesiones con DataQualityMetrics: ${dqmCount}`);
        console.log(`  Media % GPS válido (DQM): ${avgPctGps.toFixed(2)}%`);
        console.log('');
    }

    console.log('\n=== 3. Sesiones duplicadas mismo día ===\n');

    const dupes11: Array<{ day: string; cnt: bigint }> = await prisma.$queryRaw`
        SELECT DATE(s."startTime" AT TIME ZONE 'UTC')::text AS day, COUNT(*)::bigint AS cnt
        FROM "Session" s
        WHERE s."vehicleId" = ${v11.id}
          AND s."startTime" >= ${fromDate}::timestamptz
          AND s."startTime" < ${toDate}::timestamptz
          AND s.type != 'TRAINING'
        GROUP BY DATE(s."startTime" AT TIME ZONE 'UTC')
        HAVING COUNT(*) > 1
        ORDER BY cnt DESC
        LIMIT 10
    `;
    const dupes41: Array<{ day: string; cnt: bigint }> = await prisma.$queryRaw`
        SELECT DATE(s."startTime" AT TIME ZONE 'UTC')::text AS day, COUNT(*)::bigint AS cnt
        FROM "Session" s
        WHERE s."vehicleId" = ${v41.id}
          AND s."startTime" >= ${fromDate}::timestamptz
          AND s."startTime" < ${toDate}::timestamptz
          AND s.type != 'TRAINING'
        GROUP BY DATE(s."startTime" AT TIME ZONE 'UTC')
        HAVING COUNT(*) > 1
        ORDER BY cnt DESC
        LIMIT 10
    `;

    console.log(`11.11: ${dupes11.length} días con múltiples sesiones`);
    dupes11.forEach((d) => console.log(`  ${d.day}: ${d.cnt} sesiones`));
    console.log(`41.11: ${dupes41.length} días con múltiples sesiones`);
    dupes41.forEach((d) => console.log(`  ${d.day}: ${d.cnt} sesiones`));
    console.log('');

    console.log('\n=== 4. Ratio muestras SI<0.50 → eventos (eficiencia detección) ===\n');

    for (const v of [v11, v41]) {
        const stats = await prisma.$queryRaw<
            Array<{ total_si_bajo: bigint; total_events: bigint }>
        >`
            SELECT
                (SELECT COUNT(*) FROM "StabilityMeasurement" sm
                 JOIN "Session" s ON s.id = sm."sessionId"
                 WHERE s."vehicleId" = ${v.id}
                   AND s."startTime" < ${toDate}::timestamptz
                   AND (s."endTime" IS NULL OR s."endTime" > ${fromDate}::timestamptz)
                   AND s.type != 'TRAINING'
                   AND sm.si < 0.50)::bigint AS total_si_bajo,
                (SELECT COUNT(*) FROM stability_events se
                 JOIN "Session" s ON s.id = se.session_id
                 WHERE s."vehicleId" = ${v.id}
                   AND se.timestamp >= ${fromDate}::timestamptz
                   AND se.timestamp < ${toDate}::timestamptz)::bigint AS total_events
        `;

        const siBajo = Number(stats[0]?.total_si_bajo ?? 0);
        const events = Number(stats[0]?.total_events ?? 0);
        const ratio = siBajo > 0 ? (events / siBajo).toFixed(4) : 'N/A';

        console.log(`${v.name}: ${siBajo} muestras SI<0.50 → ${events} eventos (ratio ${ratio})`);
    }
    console.log('');

    console.log('\n=== 5. Distribución tipos de evento ===\n');

    const types11 = await prisma.$queryRaw<Array<{ type: string; cnt: bigint }>>`
        SELECT se.type, COUNT(*)::bigint AS cnt
        FROM stability_events se
        JOIN "Session" s ON s.id = se.session_id
        WHERE s."vehicleId" = ${v11.id}
          AND se.timestamp >= ${fromDate}::timestamptz
          AND se.timestamp < ${toDate}::timestamptz
        GROUP BY se.type
        ORDER BY cnt DESC
    `;
    const types41 = await prisma.$queryRaw<Array<{ type: string; cnt: bigint }>>`
        SELECT se.type, COUNT(*)::bigint AS cnt
        FROM stability_events se
        JOIN "Session" s ON s.id = se.session_id
        WHERE s."vehicleId" = ${v41.id}
          AND se.timestamp >= ${fromDate}::timestamptz
          AND se.timestamp < ${toDate}::timestamptz
        GROUP BY se.type
        ORDER BY cnt DESC
    `;

    console.log('11.11:');
    types11.slice(0, 8).forEach((r) => console.log(`  ${r.type}: ${r.cnt}`));
    console.log('41.11:');
    types41.slice(0, 8).forEach((r) => console.log(`  ${r.type}: ${r.cnt}`));
    console.log('');

    console.log('\n=== 6. Sesiones con 0 eventos vs con eventos ===\n');

    for (const v of [v11, v41]) {
        const withEvents = await prisma.session.count({
            where: {
                vehicleId: v.id,
                startTime: { lt: toDate },
                endTime: { gt: fromDate },
                type: { not: 'TRAINING' },
                stability_events: { some: {} },
            },
        });
        const total = await prisma.session.count({
            where: {
                vehicleId: v.id,
                startTime: { lt: toDate },
                endTime: { gt: fromDate },
                type: { not: 'TRAINING' },
            },
        });
        const withoutEvents = total - withEvents;
        console.log(`${v.name}: ${withEvents} sesiones con eventos, ${withoutEvents} sin eventos (total ${total})`);
    }

    console.log('\n=== FIN ===\n');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
