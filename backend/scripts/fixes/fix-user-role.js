const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function fix() {
    try {
        await prisma.$connect();
        logger.info('✅ Conectado a la base de datos');
        
        // Verificar si hay usuarios con role USER
        const usersWithUserRole = await prisma.$queryRawUnsafe(`
            SELECT id, email, role FROM "User" WHERE role = 'USER'
        `);
        
        logger.info(`📊 Encontrados ${usersWithUserRole.length} usuarios con role USER`);
        
        if (usersWithUserRole.length > 0) {
            // Actualizar todos los usuarios con role USER a MANAGER
            await prisma.$executeRawUnsafe(`
                UPDATE "User" SET role = 'MANAGER' WHERE role = 'USER'
            `);
            logger.info('✅ Usuarios actualizados de USER a MANAGER');
        }
        
        logger.info('✅ Base de datos actualizada. Ahora puedes ejecutar: npx prisma db push --accept-data-loss');
        
    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

fix();

