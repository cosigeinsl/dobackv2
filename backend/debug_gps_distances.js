const { logger } = require('./scripts/utils/logger');

const { PrismaClient } = require('@prisma/client');

async function debugGPSDistances() {
    const prisma = new PrismaClient();
    const sessionId = '9cf0abd0-fe51-4831-8fdf-1f3bb84d7bc7';

    logger.info('🔍 ANÁLISIS DE DISTANCIAS GPS');
    logger.info('============================\n');

    try {
        // Obtener datos GPS reales
        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' },
            take: 10 // Solo primeros 10 puntos para análisis
        });

        logger.info(`📊 Total puntos GPS encontrados: ${gpsPoints.length}`);
        
        if (gpsPoints.length === 0) {
            logger.info('❌ No hay datos GPS para esta sesión');
            return;
        }

        logger.info('\n🗺️ PRIMEROS 10 PUNTOS GPS:');
        logger.info('============================');

        let totalDistance = 0;
        
        gpsPoints.forEach((point, index) => {
            logger.info(`Punto ${index + 1}:`);
            logger.info(`  📍 Coordenadas: ${point.latitude}, ${point.longitude}`);
            logger.info(`  ⏰ Timestamp: ${point.timestamp}`);
            logger.info(`  🚗 Velocidad: ${point.speed || 0} km/h`);
            
            if (index > 0) {
                const prev = gpsPoints[index - 1];
                const distance = haversineDistance(
                    prev.latitude, prev.longitude,
                    point.latitude, point.longitude
                );
                logger.info(`  📏 Distancia desde punto anterior: ${distance.toFixed(4)} km`);
                totalDistance += distance;
            }
            logger.info('');
        });

        logger.info(`📏 DISTANCIA TOTAL (primeros 10 puntos): ${totalDistance.toFixed(4)} km`);

        // Análisis completo si hay más puntos
        if (gpsPoints.length < 50) { // Solo si no son demasiados
            const allPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId },
                orderBy: { timestamp: 'asc' }
            });

            let fullDistance = 0;
            for (let i = 1; i < allPoints.length; i++) {
                const prev = allPoints[i - 1];
                const curr = allPoints[i];
                
                const distance = haversineDistance(
                    prev.latitude, prev.longitude,
                    curr.latitude, curr.longitude
                );
                fullDistance += distance;
            }

            logger.info(`\n📏 DISTANCIA TOTAL COMPLETA: ${fullDistance.toFixed(4)} km`);
            logger.info(`📊 Total puntos procesados: ${allPoints.length}`);
            
            // Verificar si hay saltos enormes
            logger.info('\n🚨 ANALIZANDO SALTOS GRANDES:');
            for (let i = 1; i < Math.min(allPoints.length, 100); i++) {
                const prev = allPoints[i - 1];
                const curr = allPoints[i];
                
                const distance = haversineDistance(
                    prev.latitude, prev.longitude,
                    curr.latitude, curr.longitude
                );
                
                if (distance > 1) { // Saltos mayores a 1 km
                    logger.info(`⚠️ Salto grande detectado:`);
                    logger.info(`   Punto ${i}: ${prev.latitude}, ${prev.longitude}`);
                    logger.info(`   Punto ${i+1}: ${curr.latitude}, ${curr.longitude}`);
                    logger.info(`   Distancia: ${distance.toFixed(4)} km`);
                }
            }
        }

    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

function haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Radio de la Tierra en km
    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);

    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function toRadians(degrees) {
    return degrees * (Math.PI / 180);
}

debugGPSDistances().catch((e) => logger.error(e)); 