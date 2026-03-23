/**
 * Muestra N sesiones por vehículo: ratio de StabilityMeasurement con GPS válido
 * en ventana ±5s y bbox España (misma idea que DataCorrelationService, sin logs).
 * Uso: npx ts-node --transpile-only scripts/auditoria/verificacion-ratio-gps-muestra.ts [samples]
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });

import { prisma } from '../../src/lib/prisma';
import { createLogger } from '../../src/utils/logger';

const logger = createLogger('verificacion-ratio-gps');

async function ratioForSession(sessionId: string): Promise<{ total: bigint; withGps: bigint }> {
    const [row] = await prisma.$queryRaw<Array<{ total: bigint; with_gps: bigint }>>`
        SELECT COUNT(*)::bigint AS total,
               COUNT(*) FILTER (WHERE EXISTS (
                   SELECT 1
                   FROM "GpsMeasurement" g
                   WHERE g."sessionId" = sm."sessionId"
                     AND g.timestamp BETWEEN sm.timestamp - interval '5 seconds'
                                         AND sm.timestamp + interval '5 seconds'
                     AND g.latitude BETWEEN 35 AND 45
                     AND g.longitude BETWEEN -10 AND 5
                     AND NOT (g.latitude = 0 AND g.longitude = 0)
               ))::bigint AS with_gps
        FROM "StabilityMeasurement" sm
        WHERE sm."sessionId" = ${sessionId}
    `;
    return { total: row?.total ?? 0n, withGps: row?.with_gps ?? 0n };
}

async function main() {
    const samples = Math.min(20, Math.max(5, parseInt(process.argv[2] || '10', 10) || 10));
    const orgName = process.argv[3] || 'CMadrid';
    const fromStr = process.argv[4] || '2025-10-01';
    const toStr = process.argv[5] || '2026-03-02';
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

    const vehicles = await prisma.vehicle.findMany({
        where: { organizationId: org.id, identifier: { in: ['DOBACK024', 'DOBACK028'] } },
        select: { id: true, identifier: true, name: true }
    });

    console.log(`\n=== Ratio muestras estabilidad con GPS ±5s (muestra ${samples} sesiones/vehículo) ===\n`);

    for (const v of vehicles) {
        const sessions = await prisma.session.findMany({
            where: {
                vehicleId: v.id,
                organizationId: org.id,
                startTime: { gte: fromDate, lt: toDate },
                type: { not: 'TRAINING' },
                StabilityMeasurement: { some: {} }
            },
            select: { id: true },
            orderBy: { startTime: 'desc' },
            take: samples
        });

        let sumTotal = 0n;
        let sumGps = 0n;
        let ok = 0;
        for (const s of sessions) {
            try {
                const { total, withGps } = await ratioForSession(s.id);
                sumTotal += total;
                sumGps += withGps;
                ok++;
            } catch (e: unknown) {
                logger.warn(`Sesión ${s.id}: ${(e as Error).message}`);
            }
        }
        const pct = sumTotal > 0n ? (100 * Number(sumGps)) / Number(sumTotal) : 0;
        console.log(
            `${v.identifier} (${v.name}): sesiones=${ok}/${sessions.length} meds_total=${sumTotal} con_gps_window=${sumGps} pct_con_gps=${pct.toFixed(2)}%`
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
