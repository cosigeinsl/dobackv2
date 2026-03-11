const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function fix() {
    try {
        await prisma.$connect();
        logger.info('✅ Conectado a la base de datos');
        
        // Limpiar tipos temporales
        await prisma.$executeRawUnsafe('DROP TYPE IF EXISTS "UserRole_new" CASCADE');
        logger.info('✅ UserRole_new eliminado');
        
        await prisma.$executeRawUnsafe('DROP TYPE IF EXISTS "OperationalKeyType_new" CASCADE');
        logger.info('✅ OperationalKeyType_new eliminado');
        
        logger.info('✅ Base de datos limpiada. Ahora puedes ejecutar: npx prisma db push --accept-data-loss');
        
    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

fix();

