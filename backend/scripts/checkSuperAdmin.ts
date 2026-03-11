import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
const { logger } = require('./utils/logger');

const prisma = new PrismaClient();

async function checkAndCreateSuperAdmin() {
    logger.info('🔍 Verificando usuario Super Admin...');

    try {
        // Verificar si el usuario superadmin ya existe
        const existingSuperAdmin = await prisma.user.findUnique({
            where: { email: 'superadmin@dobacksoft.com' }
        });

        if (existingSuperAdmin) {
            logger.info('✅ Usuario Super Admin ya existe');
            logger.info(`👤 Nombre: ${existingSuperAdmin.name}`);
            logger.info(`📧 Email: ${existingSuperAdmin.email}`);
            logger.info(`🔑 Rol: ${existingSuperAdmin.role}`);
            logger.info(`🏢 Organización: ${existingSuperAdmin.organizationId || 'Sistema'}`);
            logger.info(`📊 Estado: ${existingSuperAdmin.status}`);
            return;
        }

        // Crear usuario super admin si no existe
        logger.info('🚀 Creando usuario Super Admin...');
        const superAdminPassword = await bcrypt.hash('superadmin123', 10);

        const superAdmin = await prisma.user.create({
            data: {
                email: 'superadmin@dobacksoft.com',
                name: 'Super Administrador',
                password: superAdminPassword,
                role: 'ADMIN',
                organizationId: null, // Super admin no pertenece a ninguna organización específica
                status: 'ACTIVE'
            }
        });

        logger.info('✅ Usuario Super Admin creado exitosamente');
        logger.info(`👤 Nombre: ${superAdmin.name}`);
        logger.info(`📧 Email: ${superAdmin.email}`);
        logger.info(`🔑 Credenciales: superadmin@dobacksoft.com / superadmin123`);
    } catch (error) {
        logger.error('❌ Error al verificar/crear Super Admin:', error);
    } finally {
        await prisma.$disconnect();
    }
}

checkAndCreateSuperAdmin();
