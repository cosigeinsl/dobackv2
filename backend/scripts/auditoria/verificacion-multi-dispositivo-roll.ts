/**
 * Comparativa roll/SI por vehículo (023,024,027,028, resto org) — reproducible.
 * Uso: npx ts-node --transpile-only scripts/auditoria/verificacion-multi-dispositivo-roll.ts [orgName] [from] [to]
 * Default: CMadrid, 2025-10-01, 2026-03-02 (alineado con informe DOBACK024)
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
dotenv.config({ path: path.join(__dirname, '../../.env') });
dotenv.config({ path: path.join(__dirname, '../../../.env') });

import { prisma } from '../../src/lib/prisma';
import { createLogger } from '../../src/utils/logger';

const logger = createLogger('verificacion-multi-dispositivo');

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

    logger.info(`Org: ${org.name} (${org.id}) | periodo: ${fromStr} .. ${toStr}`);

    const rows = await prisma.$queryRaw<
        Array<{
            identifier: string;
            name: string;
            total_mediciones: bigint;
            roll_gt_10k: bigint;
            roll_gt_100k: bigint;
            max_abs_roll: number | null;
            stddev_si: number | null;
            si_lt_050: bigint;
        }>
    >`
        SELECT v.identifier,
               v.name,
               COUNT(*)::bigint AS total_mediciones,
               COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > 10000)::bigint AS roll_gt_10k,
               COUNT(*) FILTER (WHERE sm.roll IS NOT NULL AND ABS(sm.roll) > 100000)::bigint AS roll_gt_100k,
               MAX(ABS(sm.roll)) AS max_abs_roll,
               STDDEV_POP(sm.si) AS stddev_si,
               COUNT(*) FILTER (WHERE sm.si < 0.50)::bigint AS si_lt_050
        FROM "StabilityMeasurement" sm
        JOIN "Session" s ON s.id = sm."sessionId"
        JOIN "Vehicle" v ON v.id = s."vehicleId"
        WHERE s."organizationId" = ${org.id}
          AND s."startTime" >= ${fromDate}::timestamptz
          AND s."startTime" < ${toDate}::timestamptz
          AND s.type != 'TRAINING'
        GROUP BY v.id, v.identifier, v.name
        ORDER BY v.identifier
    `;

    console.log('\n=== Comparativa multi-dispositivo (StabilityMeasurement) ===\n');
    console.log(
        [
            'identifier'.padEnd(12),
            'name'.padEnd(8),
            'total_meds'.padStart(12),
            '|roll|>10k'.padStart(12),
            '|roll|>100k'.padStart(12),
            'max|roll|'.padStart(14),
            'stddev_si'.padStart(10),
            'si<0.50'.padStart(12)
        ].join(' ')
    );
    for (const r of rows) {
        console.log(
            [
                r.identifier.padEnd(12),
                r.name.padEnd(8),
                String(r.total_mediciones).padStart(12),
                String(r.roll_gt_10k).padStart(12),
                String(r.roll_gt_100k).padStart(12),
                (r.max_abs_roll != null ? r.max_abs_roll.toFixed(2) : 'null').padStart(14),
                (r.stddev_si != null ? r.stddev_si.toFixed(4) : 'null').padStart(10),
                String(r.si_lt_050).padStart(12)
            ].join(' ')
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
