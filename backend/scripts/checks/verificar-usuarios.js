const { PrismaClient } = require('@prisma/client');

const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();

async function main() {
    logger.info('\n🔍 VERIFICANDO USUARIOS EN LA BD\n');
    
    const users = await prisma.user.findMany({
        select: {
            id: true,
            email: true,
            name: true,
            role: true,
            organizationId: true
        }
    });
    
    logger.info(`📊 Total usuarios: ${users.length}\n`);
    
    users.forEach((user, idx) => {
        logger.info(`${idx + 1}. Email: ${user.email}`);
        logger.info(`   Nombre: ${user.name}`);
        logger.info(`   Role: ${user.role}`);
        logger.info(`   Org ID: ${user.organizationId}`);
        logger.info('');
    });
}

main()
    .then(() => prisma.$disconnect())
    .catch(err => {
        logger.error(err);
        prisma.$disconnect();
    });

