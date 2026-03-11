const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();

async function fixUserOrganizations() {
  try {
    logger.info('🔍 Verificando usuarios y organizaciones...');
    
    // Verificar organizaciones existentes
    const orgs = await prisma.organization.findMany();
    logger.info('\n🏢 ORGANIZACIONES:');
    orgs.forEach(org => logger.info(`  ${org.id} - ${org.name}`));
    
    // Verificar usuarios existentes
    const users = await prisma.user.findMany({
      include: { organization: true }
    });
    logger.info('\n👥 USUARIOS:');
    users.forEach(user => {
      logger.info(`  ${user.email} - OrgId: ${user.organizationId} - Org: ${user.organization?.name || 'SIN ORG'}`);
    });
    
    // Buscar usuarios sin organización válida
    const usersWithoutOrg = users.filter(u => !u.organizationId || !u.organization);
    logger.info(`\n⚠️  USUARIOS SIN ORGANIZACIÓN: ${usersWithoutOrg.length}`);
    
    if (usersWithoutOrg.length > 0 && orgs.length > 0) {
      logger.info('\n🔧 Asignando organización a usuarios sin org...');
      
      // Usar la primera organización disponible
      const defaultOrg = orgs[0];
      
      for (const user of usersWithoutOrg) {
        logger.info(`  Asignando ${user.email} a ${defaultOrg.name}`);
        await prisma.user.update({
          where: { id: user.id },
          data: { organizationId: defaultOrg.id }
        });
      }
      
      logger.info('✅ Usuarios actualizados correctamente');
    }
    
    // Verificar vehículos
    const vehicles = await prisma.vehicle.findMany({
      include: { organization: true }
    });
    logger.info('\n🚗 VEHÍCULOS POR ORGANIZACIÓN:');
    orgs.forEach(org => {
      const orgVehicles = vehicles.filter(v => v.organizationId === org.id);
      logger.info(`  ${org.name}: ${orgVehicles.length} vehículos`);
      orgVehicles.forEach(v => logger.info(`    - ${v.name} (${v.licensePlate})`));
    });
    
    await prisma.$disconnect();
    logger.info('\n✅ Verificación completada');
    
  } catch (error) {
    logger.error('❌ Error:', error);
    await prisma.$disconnect();
  }
}

fixUserOrganizations(); 