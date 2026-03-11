#!/usr/bin/env node

/**
 * Script para verificar el rol de un usuario
 * Uso: node scripts/check-user-role.js <email>
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
async function checkUserRole(email) {
    if (!email) {
        logger.error('❌ Error: Debes proporcionar un email como parámetro');
        logger.info('Uso: node scripts/check-user-role.js usuario@email.com');
        process.exit(1);
    }

    try {
        logger.info(`🔍 Buscando usuario: ${email}`);

        const user = await prisma.user.findUnique({
            where: { email: email },
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                status: true,
                organizationId: true
            }
        });

        if (!user) {
            logger.error('❌ Usuario no encontrado');
            process.exit(1);
        }

        logger.info('✅ Usuario encontrado:');
        logger.info(`   ID: ${user.id}`);
        logger.info(`   Email: ${user.email}`);
        logger.info(`   Nombre: ${user.name}`);
        logger.info(`   Rol: ${user.role}`);
        logger.info(`   Estado: ${user.status}`);
        logger.info(`   Organización: ${user.organizationId || 'N/A'}`);

        if (user.role === 'ADMIN') {
            logger.info('\n🎉 El usuario tiene rol ADMIN - debería ver la opción de Reportes Automatizados');
        } else {
            logger.info(`\n⚠️ El usuario tiene rol ${user.role} - no verá la opción de Reportes Automatizados`);
            logger.info('   Para dar acceso, ejecuta:');
            logger.info(`   UPDATE users SET role = 'ADMIN' WHERE email = '${email}';`);
        }

    } catch (error) {
        logger.error('❌ Error consultando la base de datos:', error.message);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

// Obtener email desde argumentos de línea de comandos
const email = process.argv[2];
checkUserRole(email);