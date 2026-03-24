const { logger } = require('./scripts/utils/logger');

const { PrismaClient } = require('@prisma/client');

async function debugEventsSave() {
    const prisma = new PrismaClient();
    
    try {
        logger.info('🔍 Debug: Por qué no se guardan los eventos\n');
        
        // 1. Obtener la última sesión
        const lastSession = await prisma.session.findFirst({
            orderBy: { createdAt: 'desc' }
        });
        
        if (!lastSession) {
            logger.info('❌ No hay sesiones');
            return;
        }
        
        logger.info('📊 Última sesión:', lastSession.id);
        
        // 2. Verificar si hay eventos para esta sesión
        const eventsCount = await prisma.stability_events.count({
            where: { session_id: lastSession.id }
        });
        
        logger.info(`🎯 Eventos existentes en BBDD: ${eventsCount}`);
        
        if (eventsCount === 0) {
            logger.info('\n❌ No hay eventos guardados');
            
            // 3. Probar crear un evento de prueba
            logger.info('🧪 Creando evento de prueba...');
            
            try {
                const testEvent = await prisma.stability_events.create({
                    data: {
                        session_id: lastSession.id,
                        timestamp: new Date(),
                        lat: 40.4168,
                        lon: -3.7038,
                        type: 'test_event',
                        details: {
                            level: 'moderate',
                            perc: 45,
                            tipos: ['test'],
                            valores: { si: 0.45, roll: 0, ay: 1.2, yaw: 0.05 },
                            can: { engineRPM: 1500, vehicleSpeed: 50, rotativo: true }
                        }
                    }
                });
                
                logger.info('✅ Evento de prueba creado:', testEvent.id);
                
                // Eliminar el evento de prueba
                await prisma.stability_events.delete({
                    where: { id: testEvent.id }
                });
                
                logger.info('🧹 Evento de prueba eliminado');
                logger.info('\n💡 La tabla funciona correctamente');
                logger.info('❓ El problema puede ser:');
                logger.info('   1. Los eventos no se generan (filtros muy estrictos)');
                logger.info('   2. Error en la función generateStabilityEvents');
                logger.info('   3. Error en la validación de timestamps');
                
            } catch (createError) {
                logger.error('❌ Error creando evento de prueba:', createError.message);
                logger.info('\n💡 Hay un problema con la tabla o campos');
            }
            
        } else {
            logger.info(`✅ Hay ${eventsCount} eventos guardados`);
            
            // Mostrar algunos ejemplos
            const sampleEvents = await prisma.stability_events.findMany({
                where: { session_id: lastSession.id },
                take: 3,
                orderBy: { timestamp: 'asc' }
            });
            
            logger.info('\n📋 Eventos de ejemplo:');
            sampleEvents.forEach((event, i) => {
                const details = event.details || {};
                logger.info(`  ${i + 1}. ${details.level || 'N/A'} | ${details.tipos || 'N/A'} | SI: ${details.perc || 'N/A'}%`);
            });
        }
        
        // 4. Verificar datos de entrada
        const stabilityCount = await prisma.stabilityData.count({
            where: { sessionId: lastSession.id }
        });
        
        const criticalPoints = await prisma.stabilityData.count({
            where: {
                sessionId: lastSession.id,
                si: { lt: 0.5 }
            }
        });
        
        logger.info(`\n📈 Datos de entrada:`);
        logger.info(`   - Puntos de estabilidad: ${stabilityCount}`);
        logger.info(`   - Puntos críticos (SI < 50%): ${criticalPoints}`);
        
        if (criticalPoints === 0) {
            logger.info('⚠️  Todos los puntos son estables (SI ≥ 50%)');
            logger.info('   Por eso no se generan eventos');
        }
        
    } catch (error) {
        logger.error('💥 Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

debugEventsSave(); 