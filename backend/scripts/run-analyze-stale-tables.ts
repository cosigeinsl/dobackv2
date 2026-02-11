/**
 * Ejecuta ANALYZE en tablas con estadísticas desactualizadas
 * (supabase-postgres-best-practices: monitor-vacuum-analyze)
 *
 * Ejecuta: cd backend && npx ts-node --transpile-only scripts/run-analyze-stale-tables.ts
 */

import * as dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    const tables = ['GeocodeCache', 'Notification', 'MissingFileAlert'];
    console.log('=== ANALYZE en tablas con estadísticas antiguas ===\n');

    for (const table of tables) {
        try {
            await prisma.$executeRawUnsafe(`ANALYZE "${table}"`);
            console.log(`✅ ANALYZE "${table}"`);
        } catch (e) {
            console.error(`❌ Error en ${table}:`, e);
        }
    }

    console.log('\nListo.');
}

main()
    .finally(() => prisma.$disconnect());
