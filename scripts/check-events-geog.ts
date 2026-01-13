import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

(async () => {
    const result = await prisma.$queryRaw<Array<{
        total: bigint;
        con_geog: bigint;
        fecha_min: Date;
        fecha_max: Date;
    }>>`
        SELECT 
            COUNT(*) as total, 
            COUNT(geog) as con_geog,
            MIN(DATE(timestamp)) as fecha_min,
            MAX(DATE(timestamp)) as fecha_max
        FROM stability_events 
        WHERE session_id IN (
            SELECT id FROM "Session" 
            WHERE "organizationId" = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'
        )
    `;
    
    console.log('\n✅ EVENTOS EN BD:');
    console.log(`   Total eventos: ${result[0].total}`);
    console.log(`   Con columna geog: ${result[0].con_geog}`);
    console.log(`   Fecha mínima: ${result[0].fecha_min}`);
    console.log(`   Fecha máxima: ${result[0].fecha_max}`);
    console.log();
    
    await prisma.$disconnect();
})();
