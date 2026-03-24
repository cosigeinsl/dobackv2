const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const jwt = require('jsonwebtoken');
const prisma = new PrismaClient();

async function createTestUser() {
    try {
        logger.info('👤 Creando usuario de prueba...');

        // Obtener la organización existente (Bomberos Madrid)
        const organization = await prisma.organization.findFirst();
        
        if (!organization) {
            logger.info('❌ No se encontró ninguna organización');
            return;
        }

        logger.info(`✅ Usando organización: ${organization.name} (${organization.id})`);

        // Verificar si el usuario ya existe
        let user = await prisma.user.findFirst({
            where: { email: 'test@bomberosmadrid.es' }
        });

        if (!user) {
            // Crear usuario de prueba
            user = await prisma.user.create({
                data: {
                    email: 'test@bomberosmadrid.es',
                    name: 'Usuario de Prueba',
                    password: '$2b$10$example.hash.for.testing', // Hash de ejemplo
                    organizationId: organization.id,
                    role: 'ADMIN',
                    status: 'ACTIVE'
                }
            });
            logger.info(`✅ Usuario creado: ${user.email} (${user.id})`);
        } else {
            logger.info(`✅ Usuario existente: ${user.email} (${user.id})`);
        }

        // Generar token JWT real
        const tokenPayload = {
            id: user.id,
            email: user.email,
            role: user.role,
            organizationId: user.organizationId
        };

        const token = jwt.sign(tokenPayload, process.env.JWT_SECRET || 'secret', { expiresIn: '24h' });

        logger.info('\n🔑 Token JWT generado:');
        logger.info(token);
        logger.info('\n📋 Información del usuario:');
        logger.info(`   Email: ${user.email}`);
        logger.info(`   Nombre: ${user.name}`);
        logger.info(`   Rol: ${user.role}`);
        logger.info(`   Organización: ${organization.name} (${organization.id})`);
        logger.info(`   Estado: ${user.status}`);

        logger.info('\n🧪 Para probar la API:');
        logger.info(`curl -H "Authorization: Bearer ${token}" http://localhost:9998/api/geofences`);

    } catch (error) {
        logger.error('❌ Error creando usuario de prueba:', error);
    } finally {
        await prisma.$disconnect();
    }
}

createTestUser();
