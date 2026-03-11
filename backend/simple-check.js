const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function main() {
  const orgs = await prisma.organization.findMany();
  logger.info('Organizaciones:');
  logger.info(orgs);
  
  const users = await prisma.user.findMany();
  logger.info('\nUsuarios:');
  users.forEach(u => logger.info(`${u.email} - Org: ${u.organizationId}`));
  
  const vehicles = await prisma.vehicle.findMany();
  logger.info('\nVehículos:');
  vehicles.forEach(v => logger.info(`${v.name} - Org: ${v.organizationId}`));
}

main().then(() => process.exit(0)).catch((e) => logger.error(e)); 