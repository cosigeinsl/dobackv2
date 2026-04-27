/**
 * Plan PR4: Queries de QA para violaciones de velocidad
 * Ejecutar: npx tsx scripts/qa-speed-violations.ts
 *
 * Requisitos:
 * - Migración aplicada: backend/scripts/migrations/add_speed_violation_confirmation_fields.sql
 * - Datos regenerados: npx tsx src/scripts/regenerar-violaciones-velocidad.ts
 */

import * as path from 'path';
import * as dotenv from 'dotenv';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

async function main() {
    logger.info('=== QA Speed Violations ===');

    const total = await prisma.speedViolation.count();
    logger.info(`\nTotal violaciones: ${total}`);
    if (total === 0) {
        logger.info('No hay violaciones. Ejecutar regenerar-violaciones-velocidad.ts primero.');
        return;
    }

    const byStatus = await prisma.$queryRaw<
        Array<{ confirmation_status: string | null; count: bigint; pct: string }>
    >`
        SELECT "confirmationStatus" AS confirmation_status,
               COUNT(*)::bigint AS count,
               ROUND(100.0 * COUNT(*) / NULLIF(SUM(COUNT(*)) OVER (), 0), 2)::text AS pct
        FROM speed_violations
        GROUP BY "confirmationStatus"
    `;

    logger.info('\n--- % por confirmationStatus ---');
    for (const row of byStatus) {
        logger.info(`  ${row.confirmation_status ?? 'NULL'}: ${row.count} (${row.pct}%)`);
    }

    const reasonCodes = await prisma.$queryRaw<
        Array<{ reason_code: string; count: bigint }>
    >`
        SELECT reason_code::text AS reason_code, COUNT(*)::bigint AS count
        FROM speed_violations,
             jsonb_array_elements_text(COALESCE("reasonCodes"::jsonb, '[]'::jsonb)) AS reason_code
        GROUP BY reason_code
        ORDER BY COUNT(*) DESC
        LIMIT 20
    `;

    logger.info('\n--- Principales reasonCodes ---');
    for (const row of reasonCodes) {
        logger.info(`  ${row.reason_code}: ${row.count}`);
    }

    const hdopCorrelation = await prisma.$queryRaw<
        Array<{ gps_quality: string | null; confirmation_status: string | null; count: bigint }>
    >`
        SELECT "gpsQuality" AS gps_quality,
               "confirmationStatus" AS confirmation_status,
               COUNT(*)::bigint AS count
        FROM speed_violations
        GROUP BY "gpsQuality", "confirmationStatus"
    `;

    logger.info('\n--- Correlación gpsQuality vs confirmationStatus ---');
    for (const row of hdopCorrelation) {
        logger.info(`  gps=${row.gps_quality ?? 'NULL'} status=${row.confirmation_status ?? 'NULL'}: ${row.count}`);
    }

    const matchDistCorrelation = await prisma.$queryRaw<
        Array<{ bucket: string; confirmation_status: string | null; count: bigint }>
    >`
        SELECT CASE
                   WHEN "matchDistance" < 10 THEN '0-10'
                   WHEN "matchDistance" < 25 THEN '10-25'
                   ELSE '25+'
               END AS bucket,
               "confirmationStatus" AS confirmation_status,
               COUNT(*)::bigint AS count
        FROM speed_violations
        WHERE "matchDistance" IS NOT NULL
        GROUP BY 1, 2
    `;

    logger.info('\n--- Correlación matchDistance vs confirmationStatus ---');
    for (const row of matchDistCorrelation) {
        logger.info(`  bucket=${row.bucket} status=${row.confirmation_status ?? 'NULL'}: ${row.count}`);
    }

    logger.info('\n=== QA completado ===');
}

main()
    .catch((e) => {
        logger.error('Error:', e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
