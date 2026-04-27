/**
 * Diagnóstico rápido: ratio SI<0.50 → eventos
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

    for (const v of [v11, v41]) {
        const [siRow, evRow] = await Promise.all([
            prisma.$queryRaw<[{ cnt: bigint }]>`
                SELECT COUNT(*)::bigint AS cnt FROM "StabilityMeasurement" sm
                JOIN "Session" s ON s.id = sm."sessionId"
                WHERE s."vehicleId" = ${v.id} AND s.type != 'TRAINING'
                  AND s."startTime" < ${toDate}::timestamptz AND (s."endTime" IS NULL OR s."endTime" > ${fromDate}::timestamptz)
                  AND sm.si < 0.50
            `,
            prisma.$queryRaw<[{ cnt: bigint }]>`
                SELECT COUNT(*)::bigint AS cnt FROM stability_events se
                JOIN "Session" s ON s.id = se.session_id
                WHERE s."vehicleId" = ${v.id}
                  AND se.timestamp >= ${fromDate}::timestamptz AND se.timestamp < ${toDate}::timestamptz
            `,
        ]);
        const siBajo = Number(siRow[0]?.cnt ?? 0);
        const events = Number(evRow[0]?.cnt ?? 0);
        const ratio = siBajo > 0 ? (events / siBajo * 100).toFixed(2) : 'N/A';
        console.log(`${v.name}: ${siBajo} muestras SI<0.50 → ${events} eventos (${ratio}% muestras→evento)`);
    }
}

main().finally(() => prisma.$disconnect());
