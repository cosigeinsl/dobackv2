const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();

async function verificarUsuarios() {
    logger.info('\n🔍 VERIFICANDO USUARIOS EN BD\n');
    
    const usuarios = await prisma.user.findMany({
        select: {
            email: true,
            name: true,
            role: true,
            organizationId: true
        }
    });
    
    logger.info(`Total usuarios: ${usuarios.length}\n`);
    
    usuarios.forEach((u, i) => {
        logger.info(`${i + 1}. ${u.email}`);
        logger.info(`   Nombre: ${u.name}`);
        logger.info(`   Rol: ${u.role}`);
        logger.info(`   Org: ${u.organizationId}`);
        logger.info('');
    });
    
    await prisma.$disconnect();
}

verificarUsuarios();

