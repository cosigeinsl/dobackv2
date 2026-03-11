import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

async function main() {
    try {
        await prisma.$connect();
        logger.info('✅ Conexión exitosa a la base de datos');

        const orgsCount = await prisma.organization.count();
        logger.info(`📊 Número de organizaciones: ${orgsCount}`);
    } catch (error) {
        logger.error('❌ Error:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
        logger.info('👋 Desconexión exitosa');
    }
}

main();
