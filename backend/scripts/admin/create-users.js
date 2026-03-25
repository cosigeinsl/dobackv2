const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const bcrypt = require('bcrypt');
const prisma = new PrismaClient();

async function createUsers() {
    try {
        logger.info('🚀 Creando usuarios...');

        // Crear Super Admin
        const superAdminPassword = await bcrypt.hash('superadmin123', 10);
        
        const superAdmin = await prisma.user.upsert({
            where: { email: 'superadmin@dobacksoft.com' },
            update: {},
            create: {
                email: 'superadmin@dobacksoft.com',
                name: 'Super Administrador',
                password: superAdminPassword,
                role: 'ADMIN',
                organizationId: null,
                status: 'ACTIVE'
            }
        });

        logger.info('✅ Super Admin creado:', superAdmin.email);

        // Crear organización de prueba
        const organization = await prisma.organization.upsert({
            where: { name: 'Empresa de Pruebas S.L.' },
            update: {},
            create: {
                name: 'Empresa de Pruebas S.L.',
                apiKey: 'api_key_pruebas_2024_' + Date.now()
            }
        });

        logger.info('✅ Organización creada:', organization.name);

        // Crear usuarios de prueba
        const users = [
            {
                email: 'admin@pruebas.com',
                name: 'Administrador Pruebas',
                role: 'ADMIN',
                password: 'admin123'
            },
            {
                email: 'usuario@pruebas.com',
                name: 'Usuario Normal',
                role: 'USER',
                password: 'user123'
            }
        ];

        for (const userData of users) {
            const hashedPassword = await bcrypt.hash(userData.password, 10);
            
            const user = await prisma.user.upsert({
                where: { email: userData.email },
                update: {},
                create: {
                    email: userData.email,
                    name: userData.name,
                    password: hashedPassword,
                    role: userData.role,
                    organizationId: organization.id,
                    status: 'ACTIVE'
                }
            });

            logger.info(`✅ Usuario creado: ${user.email} (${user.role})`);
        }

        logger.info('\n🎉 ¡Usuarios creados exitosamente!');
        logger.info('\n📋 Credenciales disponibles:');
        logger.info('Super Admin:');
        logger.info('  Email: superadmin@dobacksoft.com');
        logger.info('  Password: superadmin123');
        logger.info('\nUsuario de prueba:');
        logger.info('  Email: usuario@pruebas.com');
        logger.info('  Password: user123');

    } catch (error) {
        logger.error('❌ Error creando usuarios:', error);
    } finally {
        await prisma.$disconnect();
    }
}

createUsers();
