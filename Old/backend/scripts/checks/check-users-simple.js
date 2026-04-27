const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function checkUsers() {
    const users = await prisma.user.findMany({
        select: {
            email: true,
            role: true,
            name: true
        }
    });
    
    logger.info('\nUsuarios disponibles:');
    users.forEach(u => {
        logger.info(`- ${u.email} (${u.role}) - ${u.name}`);
    });
    
    await prisma.$disconnect();
}

checkUsers();

