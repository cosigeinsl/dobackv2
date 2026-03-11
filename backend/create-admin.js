const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const bcrypt = require('bcryptjs');
async function createAdmin() {
  const prisma = new PrismaClient();
  
  try {
    logger.info('🔍 Verificando usuario admin...');
    
    const existing = await prisma.user.findUnique({ 
      where: { email: 'admin@cosigein.com' } 
    });
    
    if (existing) {
      logger.info('✅ Usuario admin ya existe:', existing.email);
      logger.info('👤 Nombre:', existing.name);
      logger.info('🔑 Rol:', existing.role);
    } else {
      logger.info('🔧 Creando usuario admin...');
      const hashedPassword = await bcrypt.hash('admin123', 12);
      
      const admin = await prisma.user.create({
        data: {
          email: 'admin@cosigein.com',
          name: 'Administrador',
          password: hashedPassword,
          role: 'ADMIN',
          organizationId: null
        }
      });
      
      logger.info('✅ Usuario admin creado exitosamente!');
      logger.info('📧 Email:', admin.email);
      logger.info('👤 Nombre:', admin.name);
      logger.info('🔑 Rol:', admin.role);
    }
  } catch (error) {
    logger.error('❌ Error:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

createAdmin();