/**
 * Distribución de SI: ¿11.11 tiene calibración distinta?
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const FROM = '2025-10-01';
const TO = '2026-03-01';

async function main() {
    const org = await prisma.organization.findFirst({
        where: { name: { contains: 'CMadrid', mode: 'insensitive' } },
        select: { id: true },
    });
    if (!org) process.exit(1);

    const fromDate = new Date(FROM + 'T00:00:00.000Z');
    const toDate = new Date(TO + 'T00:00:00.000Z');

    const v11 = await prisma.vehicle.findFirst({ where: { organizationId: org.id, identifier: 'DOBACK024' }, select: { id: true, name: true } });
    const v41 = await prisma.vehicle.findFirst({ where: { organizationId: org.id, identifier: 'DOBACK028' }, select: { id: true, name: true } });
    if (!v11 || !v41) process.exit(1);

    const buckets = ['si_0_020', 'si_020_035', 'si_035_050', 'si_050_100'];
    const ranges = [
        { name: 'SI<0.20 (GRAVE)', min: 0, max: 0.20 },
        { name: '0.20≤SI<0.35 (MODERADA)', min: 0.20, max: 0.35 },
        { name: '0.35≤SI<0.50 (LEVE)', min: 0.35, max: 0.50 },
        { name: 'SI≥0.50 (ok)', min: 0.50, max: 2 },
    ];

    console.log('\n=== Distribución SI por vehículo (muestras en rango) ===\n');

    for (const v of [v11, v41]) {
        const total = await prisma.$queryRaw<[{ cnt: bigint }]>`
            SELECT COUNT(*)::bigint AS cnt FROM "StabilityMeasurement" sm
            JOIN "Session" s ON s.id = sm."sessionId"
            WHERE s."vehicleId" = ${v.id} AND s.type != 'TRAINING'
              AND s."startTime" < ${toDate}::timestamptz AND (s."endTime" IS NULL OR s."endTime" > ${fromDate}::timestamptz)
        `;
        const t = Number(total[0]?.cnt ?? 0);

        console.log(`${v.name}:`);
        for (const r of ranges) {
            const row = await prisma.$queryRaw<[{ cnt: bigint }]>`
                SELECT COUNT(*)::bigint AS cnt FROM "StabilityMeasurement" sm
                JOIN "Session" s ON s.id = sm."sessionId"
                WHERE s."vehicleId" = ${v.id} AND s.type != 'TRAINING'
                  AND s."startTime" < ${toDate}::timestamptz AND (s."endTime" IS NULL OR s."endTime" > ${fromDate}::timestamptz)
                  AND sm.si >= ${r.min} AND sm.si < ${r.max}
            `;
            const c = Number(row[0]?.cnt ?? 0);
            const pct = t > 0 ? (100 * c / t).toFixed(2) : '0';
            console.log(`  ${r.name}: ${c.toLocaleString()} (${pct}%)`);
        }
        console.log(`  TOTAL: ${t.toLocaleString()}`);
        console.log('');
    }

    console.log('\n=== Muestras por sesión (media) ===\n');
    const avg11 = await prisma.$queryRaw<[{ avg: number }]>`
        SELECT AVG(cnt)::float AS avg FROM (
            SELECT COUNT(*) AS cnt FROM "StabilityMeasurement" sm
            JOIN "Session" s ON s.id = sm."sessionId"
            WHERE s."vehicleId" = ${v11.id} AND s.type != 'TRAINING'
              AND s."startTime" < ${toDate}::timestamptz AND (s."endTime" IS NULL OR s."endTime" > ${fromDate}::timestamptz)
            GROUP BY sm."sessionId"
        ) x
    `;
    const avg41 = await prisma.$queryRaw<[{ avg: number }]>`
        SELECT AVG(cnt)::float AS avg FROM (
            SELECT COUNT(*) AS cnt FROM "StabilityMeasurement" sm
            JOIN "Session" s ON s.id = sm."sessionId"
            WHERE s."vehicleId" = ${v41.id} AND s.type != 'TRAINING'
              AND s."startTime" < ${toDate}::timestamptz AND (s."endTime" IS NULL OR s."endTime" > ${fromDate}::timestamptz)
            GROUP BY sm."sessionId"
        ) x
    `;
    console.log(`11.11: ${Number(avg11[0]?.avg ?? 0).toFixed(0)} muestras/sesión`);
    console.log(`41.11: ${Number(avg41[0]?.avg ?? 0).toFixed(0)} muestras/sesión`);
    console.log('');
}

main().finally(() => prisma.$disconnect());
