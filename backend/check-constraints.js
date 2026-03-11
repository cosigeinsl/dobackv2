const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function check() {
    try {
        await prisma.$connect();
        
        // Verificar constraints
        const constraints = await prisma.$queryRawUnsafe(`
            SELECT conname, contype, pg_get_constraintdef(oid) as definition
            FROM pg_constraint
            WHERE conrelid = '"OperationalKey"'::regclass
        `);
        
        logger.info('Constraints de la tabla OperationalKey:');
        console.table(constraints);
        
        // Verificar defaults
        const defaults = await prisma.$queryRawUnsafe(`
            SELECT column_name, column_default
            FROM information_schema.columns
            WHERE table_name = 'OperationalKey' AND column_default IS NOT NULL
        `);
        
        logger.info('\nDefaults de la tabla OperationalKey:');
        console.table(defaults);
        
    } catch (error) {
        logger.error('Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

check();

