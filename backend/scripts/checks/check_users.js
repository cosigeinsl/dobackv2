const { logger } = require('./scripts/utils/logger');

const { PrismaClient } = require('@prisma/client');

async function checkUsers() {
    const prisma = new PrismaClient();
    
    try {
        const users = await prisma.user.findMany({
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                organizationId: true
            }
        });
        
        logger.info('👥 Usuarios en la base de datos:');
        users.forEach(user => {
            logger.info(`- Email: ${user.email}`);
            logger.info(`  Nombre: ${user.name || 'N/A'}`);
            logger.info(`  Rol: ${user.role}`);
            logger.info(`  Org ID: ${user.organizationId}`);
            logger.info('');
        });
        
        if (users.length === 0) {
            logger.info('❌ No hay usuarios en la base de datos');
        }
        
    } catch (error) {
        logger.error('Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

checkUsers(); 