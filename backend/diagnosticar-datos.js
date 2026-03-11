/**
 * DIAGNÓSTICO COMPLETO DE DATOS DISPONIBLES
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
async function diagnosticar() {
    logger.info('\n' + '='.repeat(80));
    logger.info('🔍 DIAGNÓSTICO DE DATOS DISPONIBLES');
    logger.info('='.repeat(80) + '\n');
    
    try {
        const orgId = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';
        
        // 1. SESIONES
        logger.info('📊 SESIONES:');
        const sesiones = await prisma.session.findMany({
            where: { organizationId: orgId },
            orderBy: { startTime: 'desc' },
            take: 5
        });
        logger.info(`   Total: ${sesiones.length} sesiones encontradas`);
        if (sesiones.length > 0) {
            logger.info(`   Última: ${sesiones[0].startTime.toISOString()}\n`);
        }
        
        // 2. EVENTOS DE ESTABILIDAD (para Puntos Negros)
        logger.info('🗺️  DATOS PARA PUNTOS NEGROS:');
        const eventosTotal = await prisma.stabilityEvent.count({
            where: {
                Session: { organizationId: orgId }
            }
        });
        logger.info(`   Total eventos: ${eventosTotal}`);
        
        const eventosConGPS = await prisma.stabilityEvent.count({
            where: {
                Session: { organizationId: orgId },
                lat: { not: 0 },
                lon: { not: 0 }
            }
        });
        logger.info(`   Eventos con GPS (lat/lon != 0): ${eventosConGPS}`);
        
        if (eventosConGPS > 0) {
            const eventosEjemplo = await prisma.stabilityEvent.findMany({
                where: {
                    Session: { organizationId: orgId },
                    lat: { not: 0 },
                    lon: { not: 0 }
                },
                take: 3
            });
            logger.info('\n   Ejemplos de eventos con GPS:');
            eventosEjemplo.forEach((e, i) => {
                logger.info(`      ${i+1}. (${e.lat}, ${e.lon}) - ${e.type}`);
            });
        } else {
            logger.info('   ⚠️  NO HAY EVENTOS CON COORDENADAS GPS');
            logger.info('   Solución: Ejecutar EventDetectorWithGPS para correlacionar GPS\n');
        }
        
        // 3. DATOS GPS (para Velocidad)
        logger.info('\n🚗 DATOS PARA VELOCIDAD:');
        
        // Primero obtener sesiones de la org
        const sessionIds = sesiones.map(s => s.id);
        
        const gpsTotal = await prisma.gpsMeasurement.count({
            where: {
                sessionId: { in: sessionIds }
            }
        });
        logger.info(`   Total puntos GPS: ${gpsTotal}`);
        
        const gpsConVelocidad = await prisma.gpsMeasurement.count({
            where: {
                sessionId: { in: sessionIds },
                speed: { gt: 0 }
            }
        });
        logger.info(`   GPS con velocidad >0: ${gpsConVelocidad}`);
        
        if (gpsConVelocidad > 0) {
            const gpsEjemplo = await prisma.gpsMeasurement.findMany({
                where: {
                    Session: { organizationId: orgId },
                    speed: { gt: 0 }
                },
                orderBy: { speed: 'desc' },
                take: 5
            });
            logger.info('\n   Top 5 velocidades:');
            gpsEjemplo.forEach((g, i) => {
                logger.info(`      ${i+1}. ${g.speed} km/h - (${g.lat}, ${g.lng})`);
            });
        } else {
            logger.info('   ⚠️  NO HAY DATOS GPS CON VELOCIDAD\n');
        }
        
        // 4. DATOS ROTATIVO (para Claves Operacionales)
        logger.info('\n🔑 DATOS PARA CLAVES OPERACIONALES:');
        const rotativoTotal = await prisma.rotativoMeasurement.count({
            where: {
                sessionId: { in: sessionIds }
            }
        });
        logger.info(`   Total mediciones rotativo: ${rotativoTotal}`);
        
        const rotativoConKey = await prisma.rotativoMeasurement.count({
            where: {
                sessionId: { in: sessionIds },
                key: { not: null }
            }
        });
        logger.info(`   Rotativo con 'key' definida: ${rotativoConKey}`);
        
        if (rotativoConKey > 0) {
            const rotativoEjemplo = await prisma.rotativoMeasurement.findMany({
                where: {
                    sessionId: { in: sessionIds },
                    key: { not: null }
                },
                take: 5
            });
            logger.info('\n   Ejemplos con clave:');
            rotativoEjemplo.forEach((r, i) => {
                logger.info(`      ${i+1}. Clave ${r.key} - Estado ${r.state}`);
            });
        } else {
            logger.info('   ⚠️  NO HAY DATOS ROTATIVO CON COLUMNA KEY');
            logger.info('   Solución: Reprocesar archivos ROTATIVO con nueva lógica\n');
        }
        
        // 5. CLAVES OPERACIONALES YA CALCULADAS
        logger.info('\n🔑 CLAVES OPERACIONALES CALCULADAS:');
        const clavesCalculadas = await prisma.operationalKey.count();
        logger.info(`   Total claves en BD: ${clavesCalculadas}`);
        
        if (clavesCalculadas === 0) {
            logger.info('   ⚠️  NO HAY CLAVES CALCULADAS');
            logger.info('   Solución: Ejecutar cálculo de claves para sesiones existentes\n');
        }
        
        logger.info('\n' + '='.repeat(80));
        logger.info('📋 CONCLUSIÓN:');
        logger.info('='.repeat(80) + '\n');
        
        if (eventosConGPS === 0) {
            logger.info('❌ PUNTOS NEGROS: Sin datos - Necesita correlación GPS con eventos');
        } else {
            logger.info(`✅ PUNTOS NEGROS: ${eventosConGPS} eventos con GPS disponibles`);
        }
        
        if (gpsConVelocidad === 0) {
            logger.info('❌ VELOCIDAD: Sin datos - Necesita datos GPS con velocidad');
        } else {
            logger.info(`✅ VELOCIDAD: ${gpsConVelocidad} puntos GPS con velocidad disponibles`);
        }
        
        if (rotativoConKey === 0 && clavesCalculadas === 0) {
            logger.info('❌ CLAVES OPERACIONALES: Sin datos - Necesita reprocesar archivos ROTATIVO');
        } else if (clavesCalculadas > 0) {
            logger.info(`✅ CLAVES OPERACIONALES: ${clavesCalculadas} claves calculadas`);
        }
        
        logger.info('');
        
    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

diagnosticar().catch((e) => logger.error(e));

