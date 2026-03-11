const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();

async function main() {
    const tables = await prisma.$queryRaw`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name LIKE '%operational%'
    `;
    
    logger.info('Tablas operacionales encontradas:');
    logger.info(JSON.stringify(tables, null, 2));
    
    await prisma.$disconnect();
}

main();
