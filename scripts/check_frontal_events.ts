import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

(async () => {
    const stats = await prisma.$queryRaw<Array<{ total: bigint; frontales: bigint }>>`
        SELECT 
            COUNT(*) as total,
            COUNT(CASE WHEN type LIKE '%FRONTAL%' THEN 1 END) as frontales
        FROM stability_events;
    `;
    
    logger.info('📊 Eventos en base de datos:');
    logger.info(`   Total: ${Number(stats[0].total).toLocaleString()}`);
    logger.info(`   Frontales: ${Number(stats[0].frontales).toLocaleString()}`);

    if (Number(stats[0].frontales) > 0) {
        const examples = await prisma.$queryRaw<Array<{ type: string; severity: string; timestamp: Date }>>`
            SELECT type, severity, timestamp
            FROM stability_events
            WHERE type LIKE '%FRONTAL%'
            ORDER BY timestamp DESC
            LIMIT 5;
        `;

        logger.info('\n📋 Ejemplos de eventos frontales:');
        examples.forEach((e, i) => {
            logger.info(`   ${i + 1}. ${e.type} - ${e.severity} - ${e.timestamp.toISOString()}`);
        });
    }
    
    await prisma.$disconnect();
    process.exit(0);
})();
