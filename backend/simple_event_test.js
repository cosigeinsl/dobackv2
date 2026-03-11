const { logger } = require('./scripts/utils/logger');

const { PrismaClient } = require('@prisma/client');

async function simpleEventTest() {
    const prisma = new PrismaClient();
    
    try {
        logger.info('🔍 Test simple de eventos');
        
        // Obtener última sesión
        const session = await prisma.session.findFirst({
            orderBy: { createdAt: 'desc' }
        });
        
        logger.info('Sesión ID:', session?.id || 'N/A');
        
        if (!session) {
            logger.info('❌ No hay sesiones');
            return;
        }
        
        // Contar eventos
        const count = await prisma.stability_events.count({
            where: { session_id: session.id }
        });
        
        logger.info('Eventos encontrados:', count);
        
        // Contar puntos de estabilidad (tabla correcta)
        const stabilityCount = await prisma.stabilityMeasurement.count({
            where: { sessionId: session.id }
        });
        
        logger.info('Puntos de estabilidad total:', stabilityCount);
        
        // Contar puntos críticos
        const criticalCount = await prisma.stabilityMeasurement.count({
            where: {
                sessionId: session.id,
                si: { lt: 0.5 }
            }
        });
        
        logger.info('Puntos críticos (SI < 50%):', criticalCount);
        
        if (criticalCount > 0 && count === 0) {
            logger.info('❌ HAY PUNTOS CRÍTICOS PERO NO HAY EVENTOS GUARDADOS');
            logger.info('El problema está en el guardado, no en la generación');
        } else if (criticalCount === 0) {
            logger.info('⚠️ No hay puntos críticos, por eso no hay eventos');
        } else {
            logger.info('✅ Todo funcionando correctamente');
        }
        
    } catch (error) {
        logger.error('Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

simpleEventTest(); 