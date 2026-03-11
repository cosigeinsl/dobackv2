import { PrismaClient } from '@prisma/client';
import { logger } from '../src/utils/logger';

const prisma = new PrismaClient();

async function listUsers() {
    const users = await prisma.user.findMany();
    logger.info('\n📋 Usuarios en la base de datos:\n');
    users.forEach(u => {
        logger.info(`Username: ${u.username}`);
        logger.info(`Email: ${u.email}`);
        logger.info(`Rol: ${u.role}`);
        logger.info(`Activo: ${u.isActive}`);
        logger.info('---');
    });
    await prisma.$disconnect();
}

listUsers();

