const { logger } = require('./scripts/utils/logger');

const { PrismaClient } = require('@prisma/client');

async function quickAnalysis() {
    const prisma = new PrismaClient();
    
    try {
        // Obtener la última sesión
        const session = await prisma.session.findFirst({
            orderBy: { createdAt: 'desc' }
        });
        
        logger.info('Sesión ID:', session.id);
        
        // Contar puntos críticos
        const criticalCount = await prisma.stabilityData.count({
            where: {
                sessionId: session.id,
                si: { lt: 0.5 }
            }
        });
        
        logger.info('Puntos críticos (SI < 50%):', criticalCount);
        
        // Obtener un punto crítico de ejemplo
        const samplePoint = await prisma.stabilityData.findFirst({
            where: {
                sessionId: session.id,
                si: { lt: 0.5 }
            }
        });
        
        if (samplePoint) {
            logger.info('Punto de ejemplo:');
            logger.info('- Timestamp:', samplePoint.timestamp);
            logger.info('- SI:', (samplePoint.si * 100).toFixed(1) + '%');
            
            // Buscar GPS cercano
            const targetTime = new Date(samplePoint.timestamp);
            const gpsNear = await prisma.gPSData.findFirst({
                where: {
                    sessionId: session.id,
                    timestamp: {
                        gte: new Date(targetTime.getTime() - 5000),
                        lte: new Date(targetTime.getTime() + 5000)
                    }
                }
            });
            
            if (gpsNear) {
                logger.info('- GPS encontrado, speed:', gpsNear.speed);
            } else {
                logger.info('- GPS NO encontrado');
            }
            
            // Buscar CAN cercano
            const canNear = await prisma.cANData.findFirst({
                where: {
                    sessionId: session.id,
                    timestamp: {
                        gte: new Date(targetTime.getTime() - 5000),
                        lte: new Date(targetTime.getTime() + 5000)
                    }
                }
            });
            
            if (canNear) {
                logger.info('- CAN encontrado:');
                logger.info('  RPM:', canNear.engineRPM);
                logger.info('  Rotativo:', canNear.rotativo);
                logger.info('  Speed:', canNear.vehicleSpeed);
            } else {
                logger.info('- CAN NO encontrado');
            }
        }
        
    } catch (error) {
        logger.error('Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

quickAnalysis(); 