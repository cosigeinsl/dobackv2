const { logger } = require('./scripts/utils/logger');

const { PrismaClient } = require('@prisma/client');

async function checkDec7Data() {
  const prisma = new PrismaClient();

  try {
    logger.info('🔍 Checking violations for December 7, 2025...');

    // Check for specific date range (Dec 7, 2025)
    const startDate = new Date('2025-12-07T00:00:00.000Z');
    const endDate = new Date('2025-12-08T00:00:00.000Z'); // Next day

    const count = await prisma.speed_violations.count({
      where: {
        organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26',
        timestamp: { gte: startDate, lt: endDate }
      }
    });

    logger.info(`📊 Violations for Dec 7, 2025: ${count}`);

    if (count > 0) {
      const sample = await prisma.speed_violations.findMany({
        where: {
          organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26',
          timestamp: { gte: startDate, lt: endDate }
        },
        take: 3,
        orderBy: { timestamp: 'asc' }
      });

      logger.info('📋 Sample violations:');
      sample.forEach(v => {
        logger.info(`  - ${v.timestamp.toISOString()} | ${v.speed.toFixed(1)}km/h | ${v.violationType} | excess: ${v.excess.toFixed(1)}km/h`);
      });
    } else {
      logger.info('❌ No violations found for Dec 7, 2025');

      // Check what dates DO have data around that period
      const nearbyDates = await prisma.speed_violations.findMany({
        where: {
          organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26',
          timestamp: { gte: new Date('2025-12-01'), lt: new Date('2025-12-15') }
        },
        select: { timestamp: true },
        orderBy: { timestamp: 'asc' },
        take: 10
      });

      if (nearbyDates.length > 0) {
        logger.info('📅 Available dates in December 2025:');
        nearbyDates.forEach(d => logger.info(`  - ${d.timestamp.toISOString().split('T')[0]}`));
      }
    }

  } catch (error) {
    logger.error('❌ Error:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

checkDec7Data();