import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

prisma.geofenceEvent.findMany({ 
    include: { 
        Geofence: { select: { name: true } }, 
        Vehicle: { select: { licensePlate: true } } 
    } 
}).then(events => {
    logger.info(`\n📊 EVENTOS EN BD: ${events.length}`);
    events.forEach(e => {
        logger.info(`  ${e.type} → ${e.Geofence.name} (${e.Vehicle.licensePlate}) @ ${e.timestamp}`);
    });
    process.exit(0);
}).catch((err) => {
    logger.error('Error:', err);
    process.exit(1);
});




















