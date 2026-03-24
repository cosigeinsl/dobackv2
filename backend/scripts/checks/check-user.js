const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const jwt = require('jsonwebtoken');
const prisma = new PrismaClient();

async function checkCurrentUser() {
  try {
    // Primero verificar si hay organizaciones
    const orgs = await prisma.organization.findMany();
    logger.info('🏢 ORGANIZACIONES:', orgs.length);
    if (orgs.length > 0) {
      orgs.forEach(org => logger.info(`  ${org.id} - ${org.name}`));
    } else {
      logger.info('  ❌ NO HAY ORGANIZACIONES');
    }
    
    // Verificar usuarios y sus organizaciones
    const users = await prisma.user.findMany({
      include: { organization: true }
    });
    logger.info('\n👥 USUARIOS:', users.length);
    users.forEach(user => {
      logger.info(`  ${user.email} - OrgId: ${user.organizationId} - Org: ${user.organization?.name || 'SIN ORG'}`);
    });
    
    // Verificar vehículos
    const vehicles = await prisma.vehicle.findMany({
      include: { organization: true }
    });
    logger.info('\n🚗 VEHÍCULOS:', vehicles.length);
    vehicles.forEach(v => {
      logger.info(`  ${v.name} (${v.licensePlate}) - OrgId: ${v.organizationId} - Org: ${v.organization?.name || 'SIN ORG'}`);
    });
    
    await prisma.$disconnect();
  } catch (error) {
    logger.error('Error:', error);
    await prisma.$disconnect();
  }
}

checkCurrentUser(); 