require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const { PrismaClient } = require('@prisma/client');
const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
prisma.$queryRaw`SELECT COUNT(*)::bigint as n FROM road_speed_limits`
  .then(r => { logger.info('road_speed_limits count:', r[0].n.toString()); })
  .catch(e => logger.info('Error:', e.message))
  .finally(() => prisma.$disconnect());
