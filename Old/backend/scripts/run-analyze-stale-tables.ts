/**
 * Ejecuta ANALYZE en tablas con estadísticas desactualizadas
 * (supabase-postgres-best-practices: monitor-vacuum-analyze)
 *
 * Ejecuta: cd backend && npx ts-node --transpile-only scripts/run-analyze-stale-tables.ts
 */

import * as dotenv from 'dotenv';
import path from 'path';
const { logger } = require('./utils/logger');

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    const tables = ['GeocodeCache', 'Notification', 'MissingFileAlert'];
    logger.info('=== ANALYZE en tablas con estadísticas antiguas ===\n');

    for (const table of tables) {
        try {
            await prisma.$executeRawUnsafe(`ANALYZE "${table}"`);
            logger.info(`✅ ANALYZE "${table}"`);
        } catch (e) {
            logger.error(`❌ Error en ${table}:`, e);
        }
    }

    logger.info('\nListo.');
}

main()
    .finally(() => prisma.$disconnect());
