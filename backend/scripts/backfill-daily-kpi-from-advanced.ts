/**
 * Rellena `daily_kpi` desde filas existentes de `AdvancedVehicleKPI` (sin recalcular GPS).
 *
 * Uso:
 *   npx ts-node --transpile-only scripts/backfill-daily-kpi-from-advanced.ts [organizationId]
 *   npx ts-node --transpile-only scripts/backfill-daily-kpi-from-advanced.ts --dry-run [organizationId]
 *
 * Opcional: --from YYYY-MM-DD --to YYYY-MM-DD
 */

import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient } from '@prisma/client';
import { upsertDailyKpiFromAdvanced } from '../src/services/DailyKpiSyncService';
import { logger } from '../src/utils/logger';

const prisma = new PrismaClient();

function parseArgs() {
    const argv = process.argv.slice(2);
    const dryRun = argv.includes('--dry-run');
    let orgId: string | undefined;
    let fromStr: string | undefined;
    let toStr: string | undefined;
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a === '--from') {
            fromStr = argv[++i];
        } else if (a === '--to') {
            toStr = argv[++i];
        } else if (a === '--dry-run') {
            /* ya */
        } else if (!a.startsWith('--')) {
            orgId = a;
        }
    }
    const fromDate = fromStr ? new Date(`${fromStr}T00:00:00.000Z`) : undefined;
    const toDate = toStr ? new Date(`${toStr}T23:59:59.999Z`) : undefined;
    if (fromStr && fromDate && isNaN(fromDate.getTime())) {
        throw new Error(`--from inválido: ${fromStr}`);
    }
    if (toStr && toDate && isNaN(toDate.getTime())) {
        throw new Error(`--to inválido: ${toStr}`);
    }
    return { dryRun, orgId, fromDate, toDate };
}

async function main() {
    const { dryRun, orgId, fromDate, toDate } = parseArgs();
    const batchSize = 300;
    let skip = 0;
    let processed = 0;

    const dateFilter =
        fromDate || toDate
            ? {
                  ...(fromDate ? { gte: fromDate } : {}),
                  ...(toDate ? { lte: toDate } : {}),
              }
            : undefined;

    logger.info('[backfill-daily-kpi] Inicio', { dryRun, orgId, fromDate, toDate });

    for (;;) {
        const rows = await prisma.advancedVehicleKPI.findMany({
            where: {
                ...(orgId ? { organizationId: orgId } : {}),
                isValid: true,
                ...(dateFilter ? { date: dateFilter } : {}),
            },
            select: {
                vehicleId: true,
                organizationId: true,
                date: true,
                tiempoEnParque: true,
                tiempoEnTaller: true,
                tiempoFueraParque: true,
                tiempoEnZonaSensible: true,
                distanciaRecorrida: true,
                eventosCriticos: true,
                eventosPeligrosos: true,
                eventosModerados: true,
                eventosLeves: true,
                clave2Minutes: true,
                clave5Minutes: true,
            },
            take: batchSize,
            skip,
            orderBy: [{ date: 'asc' }, { vehicleId: 'asc' }],
        });

        if (rows.length === 0) break;

        for (const row of rows) {
            processed += 1;
            if (dryRun) continue;
            await upsertDailyKpiFromAdvanced(prisma, {
                vehicleId: row.vehicleId,
                organizationId: row.organizationId,
                date: row.date,
                kpi: {
                    tiempoEnParque: row.tiempoEnParque,
                    tiempoEnTaller: row.tiempoEnTaller,
                    tiempoFueraParque: row.tiempoFueraParque,
                    tiempoEnZonaSensible: row.tiempoEnZonaSensible,
                    distanciaRecorrida: Number(row.distanciaRecorrida),
                    eventosCriticos: row.eventosCriticos,
                    eventosPeligrosos: row.eventosPeligrosos,
                    eventosModerados: row.eventosModerados,
                    eventosLeves: row.eventosLeves,
                    clave2Minutes: row.clave2Minutes,
                    clave5Minutes: row.clave5Minutes,
                },
            });
        }

        skip += batchSize;
        logger.info('[backfill-daily-kpi] Lote', { skip, processed, dryRun });
    }

    logger.info('[backfill-daily-kpi] Fin', { processed, dryRun });
}

main()
    .catch((e) => {
        logger.error('[backfill-daily-kpi] Error', { error: e instanceof Error ? e.message : String(e) });
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
