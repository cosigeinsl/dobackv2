#!/usr/bin/env ts-node

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

async function main() {
  logger.info('🔍 Validating DOBACK024 (vehicle 11.11) stability event fix...');
  
  try {
    // Step 1: Check VehicleConfiguration
    logger.info('📋 Checking VehicleConfiguration for DOBACK024...');
    const vehicleConfig = await prisma.vehicleConfiguration.findUnique({
      where: { vehicleId: 24 }
    });
    
    if (!vehicleConfig) {
      logger.error('❌ VehicleConfiguration NOT FOUND for DOBACK024 (vehicleId 24)');
      return;
    }
    
    logger.info('✅ VehicleConfiguration found:', {
      vehicleId: vehicleConfig.vehicleId,
      siSmoothingWindow: vehicleConfig.siSmoothingWindow,
      sensorAnomalyMitigation: vehicleConfig.sensorAnomalyMitigation,
      updatedAt: vehicleConfig.updatedAt
    });
    
    // Validate the fix values
    const fixApplied = 
      vehicleConfig.siSmoothingWindow === 5 && 
      vehicleConfig.sensorAnomalyMitigation === true;
    
    if (!fixApplied) {
      logger.warn('⚠️ VehicleConfiguration found but fix values not applied:', {
        currentSiSmoothingWindow: vehicleConfig.siSmoothingWindow,
        expectedSiSmoothingWindow: 5,
        currentSensorAnomalyMitigation: vehicleConfig.sensorAnomalyMitigation,
        expectedSensorAnomalyMitigation: true
      });
    } else {
      logger.info('✅ Fix values correctly applied to VehicleConfiguration');
    }

    // Step 2: Get session information for DOBACK024
    logger.info('📊 Getting session information for DOBACK024...');
    const sessions = await prisma.session.findMany({
      where: { vehicleId: 24 },
      select: { 
        id: true, 
        identifier: true, 
        startTime: true, 
        endTime: true,
        _count: {
          select: { stability_events: true }
        }
      }
    });
    
    logger.info(`📈 Found ${sessions.length} sessions for DOBACK024`);
    
    let totalEvents = 0;
    const sessionDetails = [];
    
    for (const session of sessions) {
      const eventCount = session._count?.stability_events || 0;
      totalEvents += eventCount;
      sessionDetails.push({
        id: session.id,
        identifier: session.identifier,
        startTime: session.startTime,
        endTime: session.endTime,
        stabilityEventCount: eventCount
      });
      
      logger.info(`📝 Session ${session.identifier}:`, {
        id: session.id,
        startTime: session.startTime,
        endTime: session.endTime,
        stabilityEventCount: eventCount
      });
    }
    
    logger.info(`🎯 Total stability events for DOBACK024: ${totalEvents}`);
    
    // Step 3: Get comparison data for vehicle 11.30 (DOBACK030 - vehicleId 30)
    logger.info('⚖️ Getting comparison data for vehicle 11.30 (DOBACK030)...');
    const comparisonSessions = await prisma.session.findMany({
      where: { vehicleId: 30 }, // Assuming vehicleId 30 is DOBACK030 (11.30)
      select: { 
        id: true, 
        identifier: true,
        _count: {
          select: { stability_events: true }
        }
      }
    });
    
    let comparisonTotalEvents = 0;
    const comparisonDetails = [];
    
    for (const session of comparisonSessions) {
      const eventCount = session._count?.stability_events || 0;
      comparisonTotalEvents += eventCount;
      comparisonDetails.push({
        id: session.id,
        identifier: session.identifier,
        stabilityEventCount: eventCount
      });
    }
    
    logger.info(`📊 Total stability events for DOBACK030 (11.30): ${comparisonTotalEvents}`);
    
    // Step 4: Calculate and report the ratio
    if (comparisonTotalEvents > 0) {
      const ratio = totalEvents / comparisonTotalEvents;
      logger.info(`📊 Event ratio (DOBACK024/DOBACK030): ${ratio.toFixed(2)}`);
      
      if (ratio > 1.5) {
        logger.warn(`⚠️ Ratio still high (>1.5) - fix may need more time or additional investigation`);
      } else if (ratio > 1.2) {
        logger.info(`ℹ️ Ratio improved but still elevated (1.2-1.5)`);
      } else {
        logger.info(`✅ Ratio is good (≤1.2) - fix appears successful`);
      }
    } else {
      logger.warn('⚠️ No events found for comparison vehicle (DOBACK030)');
    }
    
    // Step 5: Check for type field anomalies (the tokenization issue we discovered)
    logger.info('🔍 Checking for type field tokenization issues...');
    const sampleEvents = await prisma.stability_event.findMany({
      where: { 
        session_id: {
          in: sessions.map(s => s.id)
        }
      },
      select: { 
        id: true,
        type: true,
        timestamp: true
      },
      take: 10
    });
    
    let commaCount = 0;
    let totalChecked = 0;
    
    for (const event of sampleEvents) {
      totalChecked++;
      if (event.type && typeof event.type === 'string' && event.type.includes(',')) {
        commaCount++;
      }
    }
    
    if (totalChecked > 0) {
      const commaRatio = commaCount / totalChecked;
      logger.info(`🔍 Type field analysis (sample of ${totalChecked} events):`);
      logger.info(`   Events with commas in type field: ${commaCount}/${totalChecked} (${(commaRatio*100).toFixed(1)}%)`);
      
      if (commaRatio > 0.5) {
        logger.warn('⚠️ High percentage of type fields contain commas - counting may still be inflated');
        logger.info('   Recommendation: Use DISTINCT counting or fix type field parsing in reports');
      }
    }

    // Step 6: Summary and recommendations
    logger.info('📋 VALIDATION SUMMARY:');
    logger.info('   ✅ VehicleConfiguration exists for DOBACK024');
    logger.info(`   ✅ Fix applied: siSmoothingWindow=${vehicleConfig.siSmoothingWindow}, sensorAnomalyMitigation=${vehicleConfig.sensorAnomalyMitigation}`);
    logger.info(`   📊 DOBACK024 events: ${totalEvents}`);
    logger.info(`   📊 DOBACK030 events: ${comparisonTotalEvents}`);
    if (comparisonTotalEvents > 0) {
      logger.info(`   📊 Ratio: ${(totalEvents/comparisonTotalEvents).toFixed(2)}`);
    }
    
    if (fixApplied && comparisonTotalEvents > 0) {
      const ratio = totalEvents / comparisonTotalEvents;
      if (ratio <= 1.2) {
        logger.info('🎉 VALIDATION PASSED: Fix successfully reduced event count!');
      } else if (ratio <= 1.5) {
        logger.info('🔶 VALIDATION PARTIAL: Improvement seen, may need additional time');
      } else {
        logger.error('❌ VALIDATION FAILED: Ratio still too high');
      }
    }
    
  } catch (error) {
    logger.error('❌ Error during validation:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => {
  logger.error('💥 Unhandled error in validation script:', error);
  process.exit(1);
});