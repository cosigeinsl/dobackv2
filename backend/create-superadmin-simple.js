const { logger } = require('./scripts/utils/logger');
const bcrypt = require('bcrypt');
async function createSuperAdmin() {
    logger.info('🔐 Generando hash de contraseña...');
    
    try {
        const password = 'superadmin123';
        const hashedPassword = await bcrypt.hash(password, 10);
        
        logger.info('✅ Hash generado exitosamente');
        logger.info('📧 Email: superadmin@dobacksoft.com');
        logger.info('🔑 Contraseña: superadmin123');
        logger.info('🔐 Hash:', hashedPassword);
        
        logger.info('\n📋 SQL para insertar:');
        logger.info(`INSERT INTO "User" (id, email, name, password, "organizationId", "createdAt", "updatedAt", role, status) VALUES (gen_random_uuid(), 'superadmin@dobacksoft.com', 'Super Administrador', '${hashedPassword}', NULL, NOW(), NOW(), 'ADMIN', 'ACTIVE') ON CONFLICT (email) DO UPDATE SET password = EXCLUDED.password, "updatedAt" = NOW();`);
        
    } catch (error) {
        logger.error('❌ Error:', error);
    }
}

createSuperAdmin(); 