/**
 * Analizar el impacto del smoothing en la distancia
 * Comparar con y sin smoothing para entender si la reducción es correcta
 */

import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { calculateDistanceFromGPS } from '../../utils/distanceCalculator';

async function main() {
    const vehicleIdentifier = 'DOBACK028';
    const from = new Date('2025-10-01T00:00:00Z');
    const to = new Date('2025-10-31T23:59:59Z');

    logger.info('🔍 Analizando impacto del smoothing');
    logger.info(`   Vehículo: ${vehicleIdentifier}`);
    logger.info(`   Período: ${from.toISOString()} a ${to.toISOString()}`);

    try {
        const vehicle = await prisma.vehicle.findFirst({
            where: { identifier: vehicleIdentifier },
            select: { id: true, organizationId: true }
        });

        if (!vehicle) {
            logger.error(`❌ Vehículo no encontrado`);
            process.exit(1);
        }

        const sessions = await prisma.session.findMany({
            where: {
                vehicleId: vehicle.id,
                startTime: { gte: from, lte: to }
            },
            select: { id: true }
        });

        const sessionIds = sessions.map(s => s.id);
        logger.info(`✅ Sesiones: ${sessions.length}`);

        // Obtener puntos GPS
        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: {
                sessionId: { in: sessionIds },
                Session: { organizationId: vehicle.organizationId }
            },
            select: {
                latitude: true,
                longitude: true,
                timestamp: true,
                satellites: true,
                speed: true,
                sessionId: true
            },
            orderBy: [
                { sessionId: 'asc' },
                { timestamp: 'asc' }
            ],
            take: 50000 // Limitar para análisis rápido
        });

        logger.info(`📊 Puntos GPS: ${gpsPoints.length}`);

        // Probar diferentes valores de alpha
        const alphas = [0.1, 0.2, 0.3, 0.4, 0.5, 0.7, 1.0]; // 1.0 = sin smoothing

        logger.info(`\n📊 COMPARACIÓN DE ALPHA:`);
        logger.info(`Alpha | Distancia (km) | Reducción vs sin smoothing`);

        const withoutSmoothing = calculateDistanceFromGPS(gpsPoints, { enableSmoothing: false });
        const baseDistance = withoutSmoothing.totalDistanceKm;

        for (const alpha of alphas) {
            const result = calculateDistanceFromGPS(gpsPoints, {
                enableSmoothing: alpha < 1.0,
                smoothingAlpha: alpha
            });

            const reduction = ((baseDistance - result.totalDistanceKm) / baseDistance) * 100;
            logger.info(`${alpha.toFixed(1).padStart(5)} | ${result.totalDistanceKm.toFixed(2).padStart(15)} | ${reduction.toFixed(2)}%`);
        }

        // Analizar si la reducción es por ruido GPS real
        logger.info(`\n🔍 ANÁLISIS DE RUIDO GPS:`);
        
        // Contar saltos grandes que podrían ser ruido
        let largeJumps = 0;
        let totalJumps = 0;
        let previousPoint: typeof gpsPoints[number] | null = null;

        const toRad = (deg: number) => (deg * Math.PI) / 180;
        const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
            const R = 6371;
            const dLat = toRad(lat2 - lat1);
            const dLon = toRad(lon2 - lon1);
            const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
                Math.sin(dLon / 2) * Math.sin(dLon / 2);
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            return R * c;
        };

        for (const point of gpsPoints) {
            if (!point || typeof point.latitude !== 'number' || typeof point.longitude !== 'number') {
                continue;
            }

            if (previousPoint && previousPoint.sessionId === point.sessionId) {
                const segmentKm = haversineKm(
                    previousPoint.latitude,
                    previousPoint.longitude,
                    point.latitude,
                    point.longitude
                );

                totalJumps++;
                if (segmentKm > 1) { // Saltos > 1 km
                    largeJumps++;
                }
            }

            previousPoint = point;
        }

        logger.info(`   Saltos totales: ${totalJumps}`);
        logger.info(`   Saltos > 1 km: ${largeJumps} (${(largeJumps / totalJumps * 100).toFixed(2)}%)`);

        // Recomendación
        logger.info(`\n💡 RECOMENDACIÓN:`);
        const withAlpha03 = calculateDistanceFromGPS(gpsPoints, { enableSmoothing: true, smoothingAlpha: 0.3 });
        const reduction03 = ((baseDistance - withAlpha03.totalDistanceKm) / baseDistance) * 100;

        if (reduction03 > 40) {
            logger.warn(`   ⚠️ Reducción del ${reduction03.toFixed(2)}% es demasiado agresiva`);
            logger.info(`   💡 Considerar alpha más alto (0.5-0.7) o deshabilitar smoothing por defecto`);
        } else if (reduction03 > 20) {
            logger.info(`   ✅ Reducción del ${reduction03.toFixed(2)}% es razonable (elimina ruido GPS)`);
            logger.info(`   💡 Alpha 0.3 es apropiado`);
        } else {
            logger.info(`   ✅ Reducción del ${reduction03.toFixed(2)}% es suave`);
            logger.info(`   💡 Alpha 0.3 es conservador`);
        }

    } catch (error: unknown) {
        logger.error(`❌ Error: ${error instanceof Error ? error.message : String(error)}`);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((err) => logger.error(err));

