/**
 * Script para verificar qué usuarios existen en la base de datos
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function checkUsers() {
    logger.info('👥 VERIFICANDO USUARIOS EN LA BASE DE DATOS');
    logger.info('==========================================\n');

    try {
        await prisma.$connect();
        logger.info('✅ Conexión exitosa\n');

        // Obtener todos los usuarios
        const users = await prisma.user.findMany({
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                organizationId: true,
                status: true
            }
        });

        logger.info(`📊 Total de usuarios: ${users.length}\n`);

        if (users.length > 0) {
            logger.info('👤 Usuarios disponibles:');
            users.forEach((user, index) => {
                logger.info(`   ${index + 1}. ${user.email}`);
                logger.info(`      - Nombre: ${user.name || 'N/A'}`);
                logger.info(`      - Rol: ${user.role || 'N/A'}`);
                logger.info(`      - Organización: ${user.organizationId || 'N/A'}`);
                logger.info(`      - Estado: ${user.status || 'N/A'}`);
                logger.info('');
            });

            // Mostrar el primer usuario activo para pruebas
            const activeUser = users.find(u => u.status === 'ACTIVE' || u.status === 'active');
            if (activeUser) {
                logger.info('🔑 Usuario recomendado para pruebas:');
                logger.info(`   Email: ${activeUser.email}`);
                logger.info(`   ID: ${activeUser.id}`);
                logger.info(`   Organización: ${activeUser.organizationId}`);
            }
        } else {
            logger.info('⚠️ No hay usuarios en la base de datos');
        }

        // Verificar organizaciones
        logger.info('\n🏢 VERIFICANDO ORGANIZACIONES:');
        const organizations = await prisma.organization.findMany({
            select: {
                id: true,
                name: true
            }
        });

        organizations.forEach(org => {
            logger.info(`   - ${org.id}: ${org.name}`);
        });

    } catch (error) {
        logger.error('❌ Error durante la verificación:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar verificación
checkUsers().catch((err) => logger.error(err));
