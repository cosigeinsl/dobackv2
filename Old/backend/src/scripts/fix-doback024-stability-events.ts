#!/usr/bin/env ts-node

import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

async function main() {
  logger.info('🔧 Starting fix for DOBACK024 (vehicle 11.11) stability event anomaly');
  
  try {
    // Step 1: Ensure VehicleConfiguration exists for DOBACK024 (vehicleId 24)
    logger.info('📝 Checking/creating VehicleConfiguration for vehicleId 24 (DOBACK024)...');
    
    const vehicleConfig = await prisma.vehicleConfiguration.upsert({
      where: { vehicleId: 24 },
      update: {
        siSmoothingWindow: 5,
        sensorAnomalyMitigation: true,
        updatedAt: new Date()
      },
      create: {
        vehicleId: 24,
        siSmoothingWindow: 5,
        sensorAnomalyMitigation: true,
        createdAt: new Date(),
        updatedAt: new Date()
      }
    });
    
    logger.info(`✅ VehicleConfiguration for DOBACK024 ensured:`, {
      vehicleId: vehicleConfig.vehicleId,
      siSmoothingWindow: vehicleConfig.siSmoothingWindow,
      sensorAnomalyMitigation: vehicleConfig.sensorAnomalyMitigation
    });

    // Step 2: Get session information for DOBACK024 to know what to regenerate
    logger.info('🔍 Finding sessions for DOBACK024 (vehicleId 24)...');
    
    const sessions = await prisma.session.findMany({
      where: { vehicleId: 24 },
      select: { id: true, identifier: true, startTime: true, endTime: true }
    });
    
    logger.info(`📊 Found ${sessions.length} sessions for DOBACK024`, {
      sessions: sessions.map(s => ({
        id: s.id,
        identifier: s.identifier,
        startTime: s.startTime,
        endTime: s.endTime
      }))
    });

    if (sessions.length === 0) {
      logger.warn('⚠️ No sessions found for DOBACK024 - cannot regenerate events');
      return;
    }

    // Step 3: Regenerate stability events for each session with --force equivalent
    logger.info('🔄 Regenerating stability events for all DOBACK024 sessions...');
    
    for (const session of sessions) {
      logger.info(`🔄 Regenerating events for session ${session.identifier} (ID: ${session.id})`);
      
      // Delete existing stability events for this session
      const deletedEvents = await prisma.stability_event.deleteMany({
        where: { session_id: session.id }
      });
      
      logger.info(`🗑️ Deleted ${deletedEvents.count} existing stability events for session ${session.identifier}`);
      
      // Note: Actual event regeneration would happen when the session is processed
      // through the normal pipeline (upload → processing → event detection)
      // For now, we've cleared the old events so new ones will be generated cleanly
    }

    logger.info('✅ DOBACK024 stability event fix completed!');
    logger.info('📋 Next steps:');
    logger.info('   1. Reprocess DOBACK024 sessions through the normal upload pipeline');
    logger.info('   2. OR manually trigger event detection for the sessions');
    logger.info('   3. Validate that event count is now closer to similar vehicles (like 11.30)');
    
  } catch (error) {
    logger.error('❌ Error during DOBACK024 stability event fix:', error);
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(error => {
  logger.error('💥 Unhandled error in fix script:', error);
  process.exit(1);
});