/**
 * 🔍 DIAGNÓSTICO DE DIFERENCIAS EN KPIs
 * 
 * Analiza por qué hay diferencias entre:
 * - Cálculo desde datos crudos
 * - Endpoint /api/kpis/summary
 * - Base de datos
 */

import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';

const logger = createLogger('DiagnosticoDiferenciasKPIs');

async function main() {
    const vehicleIdentifier = 'DOBACK028';
    const from = new Date('2025-10-01T00:00:00Z');
    const to = new Date('2025-10-31T23:59:59Z');

    logger.info('🔍 Iniciando diagnóstico de diferencias');
    logger.info(`   Vehículo: ${vehicleIdentifier}`);
    logger.info(`   Período: ${from.toISOString()} a ${to.toISOString()}`);

    try {
        // 1. Obtener vehículo
        const vehicle = await prisma.vehicle.findFirst({
            where: { identifier: vehicleIdentifier },
            select: { id: true, organizationId: true }
        });

        if (!vehicle) {
            logger.error(`❌ Vehículo no encontrado`);
            process.exit(1);
        }

        // 2. Obtener sesiones
        const sessions = await prisma.session.findMany({
            where: {
                vehicleId: vehicle.id,
                startTime: { gte: from, lte: to }
            },
            select: {
                id: true,
                matcheddistance: true,
                startTime: true,
                endTime: true
            }
        });

        const sessionIds = sessions.map(s => s.id);
        logger.info(`✅ Sesiones: ${sessions.length}`);

        // 3. Analizar matchedDistance
        const sessionsWithDistance = sessions.filter(s => s.matcheddistance && s.matcheddistance > 0);
        const sessionsWithoutDistance = sessions.filter(s => !s.matcheddistance || s.matcheddistance === 0);
        
        const totalMatchedDistance = sessions.reduce((sum, s) => sum + (s.matcheddistance || 0), 0) / 1000;
        
        logger.info(`\n📊 Análisis de matchedDistance:`);
        logger.info(`   Sesiones con matchedDistance: ${sessionsWithDistance.length}`);
        logger.info(`   Sesiones sin matchedDistance: ${sessionsWithoutDistance.length}`);
        logger.info(`   Total matchedDistance: ${totalMatchedDistance.toFixed(2)} km`);

        // 4. Calcular distancia desde GPS (mismo método que script de validación)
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
            ]
        });

        logger.info(`\n📊 Análisis de GPS:`);
        logger.info(`   Total puntos GPS: ${gpsPoints.length}`);

        // Contar puntos filtrados
        const MIN_LAT = 40.15;
        const MAX_LAT = 40.80;
        const MIN_LON = -4.10;
        const MAX_LON = -3.30;
        const MIN_SATELLITES = 4;
        const MAX_JUMP_KM = 10;
        const MAX_REASONABLE_SPEED_KMH = 160;

        let puntosValidos = 0;
        let puntosFueraMadrid = 0;
        let puntosSinSatelites = 0;
        let puntosRebote = 0;
        let saltosExcluidos = 0;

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

        let totalDistanceKm = 0;
        let previousPoint: typeof gpsPoints[number] | null = null;

        for (const point of gpsPoints) {
            if (!point || typeof point.latitude !== 'number' || typeof point.longitude !== 'number') {
                continue;
            }

            // Filtro: Zona Madrid
            const coordsValid = point.latitude >= MIN_LAT && point.latitude <= MAX_LAT &&
                               point.longitude >= MIN_LON && point.longitude <= MAX_LON &&
                               point.latitude !== 0 && point.longitude !== 0;

            if (!coordsValid) {
                puntosFueraMadrid++;
                continue;
            }

            // Filtro: Satélites
            const satellitesCount = typeof point.satellites === 'number' ? point.satellites : null;
            const satellitesValid = satellitesCount === null || satellitesCount >= MIN_SATELLITES;

            if (!satellitesValid) {
                puntosSinSatelites++;
                continue;
            }

            // Filtro: Rebotes GPS
            const speedValid = !point.speed || point.speed <= MAX_REASONABLE_SPEED_KMH;

            if (!speedValid) {
                puntosRebote++;
                continue;
            }

            puntosValidos++;

            if (previousPoint && previousPoint.sessionId === point.sessionId) {
                const segmentKm = haversineKm(
                    previousPoint.latitude,
                    previousPoint.longitude,
                    point.latitude,
                    point.longitude
                );

                if (segmentKm > MAX_JUMP_KM) {
                    saltosExcluidos++;
                } else {
                    totalDistanceKm += segmentKm;
                }
            }

            previousPoint = point;
        }

        logger.info(`   Puntos válidos (después de filtros): ${puntosValidos}`);
        logger.info(`   Puntos fuera de Madrid: ${puntosFueraMadrid}`);
        logger.info(`   Puntos sin satélites suficientes: ${puntosSinSatelites}`);
        logger.info(`   Puntos rebote GPS (>160 km/h): ${puntosRebote}`);
        logger.info(`   Saltos excluidos (>10 km): ${saltosExcluidos}`);
        logger.info(`   Distancia calculada desde GPS: ${totalDistanceKm.toFixed(2)} km`);

        // 5. Analizar diferencia
        const diferencia = Math.abs(totalDistanceKm - totalMatchedDistance);
        const diferenciaPorcentaje = totalMatchedDistance > 0 
            ? (diferencia / totalMatchedDistance) * 100 
            : 100;

        logger.info(`\n📊 Comparación:`);
        logger.info(`   matchedDistance (BD): ${totalMatchedDistance.toFixed(2)} km`);
        logger.info(`   Cálculo desde GPS: ${totalDistanceKm.toFixed(2)} km`);
        logger.info(`   Diferencia: ${diferencia.toFixed(2)} km (${diferenciaPorcentaje.toFixed(2)}%)`);

        // 6. Analizar salidas de emergencia
        const segmentsClave2 = await prisma.operational_state_segments.findMany({
            where: {
                sessionId: { in: sessionIds },
                clave: 2
            },
            select: {
                id: true,
                startTime: true,
                endTime: true,
                sessionId: true
            }
        });

        logger.info(`\n📊 Análisis de salidas de emergencia:`);
        logger.info(`   Segmentos con clave 2: ${segmentsClave2.length}`);

        // Agrupar por sesión para ver si hay múltiples segmentos por sesión
        const segmentsBySession = new Map<string, number>();
        segmentsClave2.forEach(seg => {
            const count = segmentsBySession.get(seg.sessionId) || 0;
            segmentsBySession.set(seg.sessionId, count + 1);
        });

        const sessionsWithMultipleSegments = Array.from(segmentsBySession.entries())
            .filter(([_, count]) => count > 1).length;

        logger.info(`   Sesiones con múltiples segmentos clave 2: ${sessionsWithMultipleSegments}`);

        // 7. Analizar rotativo
        const rotativoSamples = await prisma.rotativoMeasurement.findMany({
            where: { sessionId: { in: sessionIds } },
            select: {
                state: true,
                timestamp: true,
                sessionId: true
            }
        });

        const stateCounts = new Map<string, number>();
        rotativoSamples.forEach(sample => {
            const state = String(sample.state || 'unknown');
            stateCounts.set(state, (stateCounts.get(state) || 0) + 1);
        });

        logger.info(`\n📊 Análisis de rotativo:`);
        logger.info(`   Total muestras rotativo: ${rotativoSamples.length}`);
        logger.info(`   Distribución de estados:`);
        Array.from(stateCounts.entries())
            .sort((a, b) => parseInt(a[0]) - parseInt(b[0]))
            .forEach(([state, count]) => {
                logger.info(`     Estado ${state}: ${count} muestras`);
            });

        // 8. Verificar segmentos fuera de parque
        const segmentosFueraParque = await prisma.operational_state_segments.findMany({
            where: {
                sessionId: { in: sessionIds },
                clave: { in: [2, 3, 5] }
            },
            select: {
                sessionId: true,
                startTime: true,
                endTime: true
            }
        });

        let muestrasRotativoFueraParque = 0;
        for (const muestra of rotativoSamples) {
            const state = String(muestra.state || '');
            if (state !== '1' && state !== '2') {
                continue;
            }

            const estaFueraParque = segmentosFueraParque.some(seg => {
                if (seg.sessionId !== muestra.sessionId) return false;
                const muestraTime = muestra.timestamp.getTime();
                const segStart = seg.startTime.getTime();
                const segEnd = seg.endTime ? seg.endTime.getTime() : segStart;
                return muestraTime >= segStart && muestraTime <= segEnd;
            });

            if (estaFueraParque) {
                muestrasRotativoFueraParque++;
            }
        }

        logger.info(`   Muestras rotativo ON fuera de parque: ${muestrasRotativoFueraParque}`);
        logger.info(`   Tiempo rotativo (15s × muestras): ${(muestrasRotativoFueraParque * 15 / 3600).toFixed(2)} horas`);

    } catch (error: any) {
        logger.error(`❌ Error: ${error.message}`);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

main().catch(console.error);

