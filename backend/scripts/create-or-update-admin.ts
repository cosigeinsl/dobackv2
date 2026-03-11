/**
 * Script para crear o actualizar tu usuario como ADMIN
 */

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
const { logger } = require('./utils/logger');

const prisma = new PrismaClient();

async function createOrUpdateAdmin() {
    try {
        logger.info('\n🔧 Script de Configuración de Usuario ADMIN\n');
        
        // Primero, listar todos los usuarios existentes
        const allUsers = await prisma.user.findMany({
            select: {
                id: true,
                username: true,
                email: true,
                role: true,
                isActive: true
            }
        });

        logger.info('📋 Usuarios actuales en la base de datos:');
        if (allUsers.length === 0) {
            logger.info('   ⚠️  No hay usuarios en la base de datos\n');
        } else {
            allUsers.forEach(u => {
                logger.info(`   - ${u.username} (${u.email}) - Rol: ${u.role} - Activo: ${u.isActive}`);
            });
            logger.info('');
        }

        // Preguntar qué hacer
        logger.info('💡 Opciones:');
        logger.info('   1. Crear usuario ADMIN por defecto (username: admin, password: Admin123!)');
        logger.info('   2. Actualizar usuario existente a ADMIN');
        logger.info('   3. Crear usuario personalizado como ADMIN\n');

        // Por simplicidad, vamos a crear el usuario admin por defecto si no existe
        const adminUser = await prisma.user.findFirst({
            where: { username: 'admin' }
        });

        // Buscar o crear organización
        let organization = await prisma.organization.findFirst();
        
        if (!organization) {
            logger.info('🏢 Creando organización "Bomberos Madrid"...');
            organization = await prisma.organization.create({
                data: {
                    name: 'Bomberos Madrid',
                    code: 'BM001'
                }
            });
            logger.info('✅ Organización creada\n');
        }

        if (adminUser) {
            logger.info('👤 Usuario "admin" encontrado');
            logger.info(`   Rol actual: ${adminUser.role}\n`);
            
            if (adminUser.role !== 'ADMIN') {
                logger.info('🔄 Actualizando usuario a ADMIN...');
                await prisma.user.update({
                    where: { id: adminUser.id },
                    data: { 
                        role: 'ADMIN',
                        isActive: true
                    }
                });
                logger.info('✅ Usuario actualizado a ADMIN\n');
            } else {
                logger.info('✅ El usuario ya es ADMIN\n');
            }
        } else {
            logger.info('👤 Usuario "admin" no encontrado');
            logger.info('🔄 Creando usuario ADMIN...\n');
            
            const hashedPassword = await bcrypt.hash('Admin123!', 10);
            
            const newUser = await prisma.user.create({
                data: {
                    username: 'admin',
                    email: 'admin@dobacksoft.com',
                    password: hashedPassword,
                    firstName: 'Super',
                    lastName: 'Admin',
                    role: 'ADMIN',
                    isActive: true,
                    organizationId: organization.id
                }
            });

            logger.info('✅ Usuario ADMIN creado exitosamente!');
            logger.info(`   Username: ${newUser.username}`);
            logger.info(`   Password: Admin123!`);
            logger.info(`   Email: ${newUser.email}`);
            logger.info(`   Rol: ${newUser.role}\n`);
        }

        logger.info('🎉 Configuración completada!\n');
        logger.info('📝 Credenciales para acceder:');
        logger.info('   Username: admin');
        logger.info('   Password: Admin123!\n');
        logger.info('🔗 Ahora puedes acceder a: http://localhost:5174/administration\n');

    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

createOrUpdateAdmin();

