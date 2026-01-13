/**
 * Script para poblar la columna geog en stability_events
 */

import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

(async () => {
    console.log('\n🔄 Poblando columna geog en stability_events...\n');

    // Poblar la columna geog desde lat/lon existentes
    const result = await prisma.$executeRaw`
        UPDATE stability_events
        SET geog = ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography
        WHERE lat IS NOT NULL
          AND lon IS NOT NULL
          AND lat != 0
          AND lon != 0
          AND geog IS NULL
    `;

    console.log(`✅ ${result} eventos actualizados con geog`);

    // Verificar resultado
    const check = await prisma.$queryRaw<Array<{
        total: bigint;
        con_geog: bigint;
        sin_geog: bigint;
    }>>`
        SELECT 
            COUNT(*) as total,
            COUNT(geog) as con_geog,
            COUNT(*) FILTER (WHERE geog IS NULL) as sin_geog
        FROM stability_events
        WHERE session_id IN (
            SELECT id FROM "Session" 
            WHERE "organizationId" = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'
        )
    `;

    console.log(`\n📊 VERIFICACIÓN:`);
    console.log(`   Total eventos: ${check[0].total}`);
    console.log(`   Con geog: ${check[0].con_geog}`);
    console.log(`   Sin geog: ${check[0].sin_geog}`);
    console.log();

    await prisma.$disconnect();
})();
