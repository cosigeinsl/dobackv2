/**
 * Script para convertir un usuario en ADMIN
 * Uso: ts-node backend/scripts/set-user-admin.ts <username>
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
async function setUserAdmin() {
    try {
        const username = process.argv[2];

        if (!username) {
            logger.info('❌ Error: Debes proporcionar un nombre de usuario\n');
            logger.info('💡 Uso: ts-node backend/scripts/set-user-admin.ts <username>\n');
            logger.info('📋 Usuarios disponibles:');
            
            const users = await prisma.user.findMany({
                select: {
                    username: true,
                    email: true,
                    role: true,
                    firstName: true,
                    lastName: true
                }
            });

            users.forEach(user => {
                logger.info(`   - ${user.username} (${user.email}) - Rol actual: ${user.role}`);
            });

            return;
        }

        logger.info(`🔍 Buscando usuario: ${username}...\n`);

        // Buscar el usuario
        const user = await prisma.user.findFirst({
            where: {
                OR: [
                    { username },
                    { email: username }
                ]
            }
        });

        if (!user) {
            logger.info(`❌ Usuario "${username}" no encontrado\n`);
            logger.info('📋 Usuarios disponibles:');
            
            const users = await prisma.user.findMany({
                select: {
                    username: true,
                    email: true
                }
            });

            users.forEach(u => {
                logger.info(`   - ${u.username} (${u.email})`);
            });

            return;
        }

        logger.info('✅ Usuario encontrado:');
        logger.info(`   Username: ${user.username}`);
        logger.info(`   Email: ${user.email}`);
        logger.info(`   Rol actual: ${user.role}\n`);

        if (user.role === 'ADMIN') {
            logger.info('ℹ️  El usuario ya es ADMIN\n');
            return;
        }

        // Actualizar a ADMIN
        const updatedUser = await prisma.user.update({
            where: { id: user.id },
            data: { role: 'ADMIN' }
        });

        logger.info('✅ Usuario actualizado exitosamente!');
        logger.info(`   Rol anterior: ${user.role}`);
        logger.info(`   Rol nuevo: ${updatedUser.role}\n`);
        logger.info('🎉 Ahora puedes acceder a la sección de Gestión con este usuario\n');

    } catch (error) {
        logger.error('❌ Error actualizando usuario:', error);
    } finally {
        await prisma.$disconnect();
    }
}

setUserAdmin();

