/**
 * Script para verificar usuarios ADMIN en la base de datos
 */

import { PrismaClient } from '@prisma/client';
import { logger } from '../src/utils/logger';

const prisma = new PrismaClient();

async function checkAdminUsers() {
    try {
        logger.info('🔍 Verificando usuarios ADMIN...\n');

        // Buscar todos los usuarios ADMIN
        const adminUsers = await prisma.user.findMany({
            where: {
                role: 'ADMIN'
            },
            include: {
                organization: true
            }
        });

        logger.info(`✅ Usuarios ADMIN encontrados: ${adminUsers.length}\n`);

        if (adminUsers.length === 0) {
            logger.info('❌ No hay usuarios ADMIN en la base de datos\n');
            logger.info('💡 Para crear un usuario ADMIN, ejecuta:');
            logger.info('   ts-node backend/scripts/create-super-admin.ts\n');
            return;
        }

        // Mostrar detalles de cada usuario ADMIN
        adminUsers.forEach((user, index) => {
            logger.info(`--- Usuario ADMIN ${index + 1} ---`);
            logger.info(`ID: ${user.id}`);
            logger.info(`Username: ${user.username}`);
            logger.info(`Email: ${user.email}`);
            logger.info(`Nombre: ${user.firstName} ${user.lastName}`);
            logger.info(`Rol: ${user.role}`);
            logger.info(`Organización: ${user.organization?.name || 'N/A'}`);
            logger.info(`Activo: ${user.isActive ? 'Sí' : 'No'}`);
            logger.info('');
        });

        // Verificar usuarios con otros roles
        const allUsers = await prisma.user.findMany({
            select: {
                id: true,
                username: true,
                role: true
            }
        });

        logger.info('📊 Resumen de todos los usuarios:');
        const roleCount = allUsers.reduce((acc, user) => {
            acc[user.role] = (acc[user.role] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);

        Object.entries(roleCount).forEach(([role, count]) => {
            logger.info(`   ${role}: ${count} usuario(s)`);
        });

    } catch (error) {
        logger.error('❌ Error verificando usuarios:', error);
    } finally {
        await prisma.$disconnect();
    }
}

checkAdminUsers();

