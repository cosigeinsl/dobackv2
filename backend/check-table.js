const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();

async function main() {
    // Verificar tablas operational
    const tables = await prisma.$queryRaw`
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_name LIKE '%operational%' OR table_name LIKE '%Operational%'
    `;
    
    logger.info('Tablas encontradas:');
    logger.info(JSON.stringify(tables, null, 2));
    
    // Verificar tipos enum
    const types = await prisma.$queryRaw`
        SELECT typname 
        FROM pg_type 
        WHERE typname LIKE '%operational%'
    `;
    
    logger.info('\nTipos encontrados:');
    logger.info(JSON.stringify(types, null, 2));
    
    // Verificar estructura de la tabla OperationalKey
    const columns = await prisma.$queryRaw`
        SELECT column_name, data_type, udt_name
        FROM information_schema.columns 
        WHERE table_name = 'OperationalKey'
    `;
    
    logger.info('\nColumnas de OperationalKey:');
    logger.info(JSON.stringify(columns, null, 2));
}

main()
    .then(() => process.exit(0))
    .catch(e => {
        logger.error(e);
        process.exit(1);
    });
