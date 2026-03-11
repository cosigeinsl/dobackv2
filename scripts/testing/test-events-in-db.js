const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function testEvents() {
  try {
    logger.info('Testing events in database...');
            
            // Count total events
            const totalEvents = await prisma.stabilityEvent.count();
            logger.info('Total events in DB:', totalEvents);
            
            if (totalEvents > 0) {
              // Get sample events
              const sampleEvents = await prisma.stabilityEvent.findMany({
                take: 10,
                orderBy: { timestamp: 'desc' },
                select: {
                  id: true,
                  session_id: true,
                  type: true,
                  severity: true,
                  timestamp: true
                }
              });
              
              logger.info('\nSample events:');
              sampleEvents.forEach((event, i) => {
                logger.info(`  ${i + 1}. ${event.type} (${event.severity}) - ${event.timestamp} - Session: ${event.session_id}`);
              });
              
              // Count events by type
              const eventsByType = await prisma.stabilityEvent.groupBy({
                by: ['type'],
                _count: { type: true }
              });
              
              logger.info('\nEvents by type:');
              eventsByType.forEach(group => {
                logger.info(`  ${group.type}: ${group._count.type}`);
              });
              
              // Count events by severity
              const eventsBySeverity = await prisma.stabilityEvent.groupBy({
                by: ['severity'],
                _count: { severity: true }
              });
              
              logger.info('\nEvents by severity:');
              eventsBySeverity.forEach(group => {
                logger.info(`  ${group.severity}: ${group._count.severity}`);
              });
            }
            
    await prisma.$disconnect();
  } catch (error) {
    logger.error('Error:', error.message);
  }
}

testEvents();
      