#!/usr/bin/env ts-node

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: "postgresql://postgres:postgres@/dobacksoft?host=/tmp/.s.PGSQL.5432"
    }
  }
});

async function main() {
  try {
    console.log('🔌 Testing database connection via Unix socket...');
    
    // Simple connection test
    const versionResult = await prisma.$queryRaw`SELECT version();`;
    const versionString = Array.isArray(versionResult) && versionResult.length > 0 
      ? String((versionResult as any)[0]?.version || versionResult[0]) 
      : 'unknown';
    console.log('✅ Database connected:', versionString);
    
    // Check if VehicleConfiguration exists for vehicleId 24 (as string to match schema)
    console.log('🔍 Checking VehicleConfiguration for vehicleId "24"...');
    const count = await prisma.vehicleConfiguration.count({
      where: { vehicleId: "24" as const }
    });
    
    if (count > 0) {
      const config = await prisma.vehicleConfiguration.findUnique({
        where: { vehicleId: "24" }
      });
      console.log('✅ VehicleConfiguration found:', {
        vehicleId: config?.vehicleId,
        siSmoothingWindow: config?.siSmoothingWindow,
        sensorAnomalyMitigation: config?.sensorAnomalyMitigation
      });
    } else {
      console.log('❌ No VehicleConfiguration found for vehicleId "24"');
      console.log('📝 Creating one...');
      
      const newConfig = await prisma.vehicleConfiguration.create({
        data: {
          vehicleId: "24",
          siSmoothingWindow: 5,
          sensorAnomalyMitigation: true,
          createdAt: new Date(),
          updatedAt: new Date()
        }
      });
      
      console.log('✅ VehicleConfiguration created:', newConfig);
    }
    
    // Count sessions for vehicle 11.11 (assuming vehicleId "24")
    console.log('📊 Checking sessions for vehicleId "24"...');
    const sessionCount = await prisma.session.count({
      where: { vehicleId: "24" as const }
    });
    console.log(`📈 Found ${sessionCount} sessions for vehicleId "24"`);
    
    // Count stability events for those sessions
    console.log('📈 Counting stability events for vehicleId "24" sessions...');
    const eventCount = await prisma.stability_events.count({
      where: {
        session: {
          vehicleId: "24"
        }
      }
    });
    console.log(`🎯 Total stability events for vehicleId "24": ${eventCount}`);
    
    // Same for vehicle 11.30 (assuming vehicleId "30" for comparison)
    console.log('📊 Checking sessions for vehicleId "30" (comparison)...');
    const sessionCount30 = await prisma.session.count({
      where: { vehicleId: "30" as const }
    });
    console.log(`📈 Found ${sessionCount30} sessions for vehicleId "30"`);
    
    const eventCount30 = await prisma.stability_events.count({
      where: {
        session: {
          vehicleId: "30"
        }
      }
    });
    console.log(`🎯 Total stability events for vehicleId "30": ${eventCount30}`);
    
    if (eventCount30 > 0) {
      const ratio = eventCount / eventCount30;
      console.log(`📊 Event ratio (24/30): ${ratio.toFixed(2)}`);
      
      if (ratio > 2.0) {
        console.log('⚠️  Ratio still high - fix may be needed');
      } else if (ratio > 1.2) {
        console.log('ℹ️  Ratio improved but still elevated');
      } else {
        console.log('✅ Ratio is good - fix appears successful');
      }
    }
    
  } catch (error: any) {
    console.error('❌ Error:', error.message);
    // Don't print full error to avoid clutter
  } finally {
    await prisma.$disconnect();
  }
}

main();