const { PrismaClient } = require('@prisma/client');

async function checkSpeedData() {
  const prisma = new PrismaClient();

  try {
    console.log('🔍 Checking speed violations data...');

    // Check total count for organization
    const totalCount = await prisma.speed_violations.count({
      where: { organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26' }
    });

    console.log(`📊 Total speed violations in DB: ${totalCount}`);

    if (totalCount > 0) {
      // Get date range
      const dateRange = await prisma.speed_violations.aggregate({
        where: { organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26' },
        _min: { timestamp: true },
        _max: { timestamp: true }
      });

      console.log(`📅 Date range: ${dateRange._min.timestamp?.toISOString()} to ${dateRange._max.timestamp?.toISOString()}`);

      // Get sample violations (without include since there's no direct relation)
      const sample = await prisma.speed_violations.findMany({
        where: { organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26' },
        take: 5,
        orderBy: { timestamp: 'desc' }
      });

      // Get vehicle names separately
      const vehicleIds = [...new Set(sample.map(v => v.vehicleId))];
      const vehicles = await prisma.vehicle.findMany({
        where: { id: { in: vehicleIds } },
        select: { id: true, name: true, identifier: true }
      });
      const vehicleMap = new Map(vehicles.map(v => [v.id, v.name || v.identifier]));

      console.log('📋 Sample violations:');
      sample.forEach(v => {
        console.log(`  - ${v.timestamp.toISOString()} | ${vehicleMap.get(v.vehicleId) || v.vehicleId} | ${v.violationType} | ${v.speed}km/h | excess: ${v.excess}km/h`);
      });

      // Check violations for recent dates (last 7 days)
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const recentCount = await prisma.speed_violations.count({
        where: {
          organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26',
          timestamp: { gte: sevenDaysAgo }
        }
      });

      console.log(`📈 Recent violations (last 7 days): ${recentCount}`);
    } else {
      console.log('❌ No speed violations found in database');

      // Check if there are any GPS measurements for recent dates
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const gpsCount = await prisma.gpsMeasurement.count({
        where: {
          Session: { organizationId: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26' },
          timestamp: { gte: sevenDaysAgo }
        }
      });

      console.log(`📍 GPS measurements in last 7 days: ${gpsCount}`);

      if (gpsCount === 0) {
        console.log('❌ No GPS data found for recent dates - this explains empty speed analysis');
      } else {
        console.log('⚠️ GPS data exists but no speed violations calculated yet');
      }
    }

  } catch (error) {
    console.error('❌ Error checking speed data:', error.message);
  } finally {
    await prisma.$disconnect();
  }
}

checkSpeedData();