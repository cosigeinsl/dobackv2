import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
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
    
    logger.info('\n✅ EVENTOS EN BD:');
    logger.info(`   Total eventos: ${result[0].total}`);
    logger.info(`   Con columna geog: ${result[0].con_geog}`);
    logger.info(`   Fecha mínima: ${result[0].fecha_min}`);
    logger.info(`   Fecha máxima: ${result[0].fecha_max}`);
    logger.info('');
    
    await prisma.$disconnect();
})();
