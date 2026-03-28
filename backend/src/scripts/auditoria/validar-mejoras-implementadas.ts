/**
 * Validar que las mejoras implementadas funcionan correctamente
 * Compara valores antes/después de las mejoras
 */

import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { calculateDistanceFromGPS } from '../../utils/distanceCalculator';

async function main() {
    const vehicleIdentifier = 'DOBACK028';
    const from = new Date('2025-10-01T00:00:00Z');
    const to = new Date('2025-10-31T23:59:59Z');

    logger.info('🔍 Validando mejoras implementadas');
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
                id: true
            }
        });

        const sessionIds = sessions.map(s => s.id);
        logger.info(`✅ Sesiones: ${sessions.length}`);

        // 3. Calcular distancia CON smoothing (nuevo método)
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

        logger.info(`📊 Total puntos GPS: ${gpsPoints.length}`);

        // 3.1. Con smoothing (nuevo)
        const withSmoothing = calculateDistanceFromGPS(gpsPoints, {
            enableSmoothing: true,
            smoothingAlpha: 0.3
        });

        // 3.2. Sin smoothing (anterior)
        const withoutSmoothing = calculateDistanceFromGPS(gpsPoints, {
            enableSmoothing: false
        });

        logger.info(`\n📏 DISTANCIA:`);
        logger.info(`   Con smoothing (nuevo): ${withSmoothing.totalDistanceKm.toFixed(2)} km`);
        logger.info(`   Sin smoothing (anterior): ${withoutSmoothing.totalDistanceKm.toFixed(2)} km`);
        logger.info(`   Diferencia: ${(withSmoothing.totalDistanceKm - withoutSmoothing.totalDistanceKm).toFixed(2)} km (${((withSmoothing.totalDistanceKm - withoutSmoothing.totalDistanceKm) / withoutSmoothing.totalDistanceKm * 100).toFixed(2)}%)`);

        logger.info(`\n📊 Estadísticas con smoothing:`);
        logger.info(`   Total puntos: ${withSmoothing.stats.totalPoints}`);
        logger.info(`   Puntos válidos: ${withSmoothing.stats.validPoints}`);
        logger.info(`   Filtrados:`);
        logger.info(`     - Inválidos: ${withSmoothing.stats.filteredPoints.invalid}`);
        logger.info(`     - Fuera de Madrid: ${withSmoothing.stats.filteredPoints.outsideZone}`);
        logger.info(`     - Satélites insuficientes: ${withSmoothing.stats.filteredPoints.lowSatellites}`);
        logger.info(`     - Rebotes GPS: ${withSmoothing.stats.filteredPoints.rebound}`);
        logger.info(`     - Saltos >10km: ${withSmoothing.stats.filteredPoints.jump}`);

        // 4. Calcular horas de conducción
        const whereClause: Record<string, unknown> = {
            sessionId: { in: sessionIds }
        };

        if (from && to) {
            whereClause.AND = [
                { startTime: { lt: to } },
                { endTime: { gt: from } }
            ];
        }

        const segments = await prisma.operationalStateSegment.findMany({
            where: whereClause,
            select: {
                clave: true,
                startTime: true,
                endTime: true
            }
        });

        const clipDurationToRange = (
            segmentStart: Date,
            segmentEnd: Date | null,
            rangeStart?: Date,
            rangeEndExclusive?: Date
        ): number => {
            const safeEnd = segmentEnd ?? new Date();
            const startMs = segmentStart.getTime();
            const endMs = Math.max(safeEnd.getTime(), startMs);

            let clippedStart = startMs;
            let clippedEnd = endMs;

            if (rangeStart) {
                clippedStart = Math.max(clippedStart, rangeStart.getTime());
            }

            if (rangeEndExclusive) {
                clippedEnd = Math.min(clippedEnd, rangeEndExclusive.getTime());
            }

            return Math.max(0, (clippedEnd - clippedStart) / 1000);
        };

        let totalSeconds = 0;
        const byClave: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };

        for (const segment of segments) {
            if (segment.startTime && segment.endTime) {
                const duration = clipDurationToRange(
                    segment.startTime,
                    segment.endTime,
                    from,
                    to
                );
                
                if (duration > 0) {
                    const clave = segment.clave as 0 | 1 | 2 | 3 | 5;
                    if (byClave[clave] !== undefined) {
                        byClave[clave] += duration;
                        if (clave === 2 || clave === 3 || clave === 5) {
                            totalSeconds += duration;
                        }
                    }
                }
            }
        }

        const hours = totalSeconds / 3600;

        logger.info(`\n⏱️ HORAS DE CONDUCCIÓN:`);
        logger.info(`   Total: ${hours.toFixed(2)} horas (${totalSeconds.toFixed(0)} segundos)`);
        logger.info(`   Desglose:`);
        logger.info(`     - Clave 0 (Taller): ${(byClave[0] / 3600).toFixed(2)} h`);
        logger.info(`     - Clave 1 (Parque): ${(byClave[1] / 3600).toFixed(2)} h`);
        logger.info(`     - Clave 2 (Emergencia movimiento): ${(byClave[2] / 3600).toFixed(2)} h`);
        logger.info(`     - Clave 3 (Emergencia parado): ${(byClave[3] / 3600).toFixed(2)} h`);
        logger.info(`     - Clave 5 (Fuera parque): ${(byClave[5] / 3600).toFixed(2)} h`);

        // 5. Calcular velocidad promedio
        const avgSpeed = hours > 0 ? withSmoothing.totalDistanceKm / hours : 0;

        logger.info(`\n🚗 VELOCIDAD PROMEDIO:`);
        logger.info(`   ${avgSpeed.toFixed(2)} km/h`);

        // 6. Calcular salidas de emergencia por transición
        const segmentsClave2 = await prisma.operationalStateSegment.findMany({
            where: {
                sessionId: { in: sessionIds },
                ...(from && to ? {
                    AND: [
                        { startTime: { lt: to } },
                        { endTime: { gt: from } }
                    ]
                } : {})
            },
            select: {
                clave: true,
                startTime: true
            },
            orderBy: [
                { sessionId: 'asc' },
                { startTime: 'asc' }
            ]
        });

        const sortedSegments = segmentsClave2.sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
        let transitionCount = 0;
        let previousClave: number | null = null;

        for (const seg of sortedSegments) {
            if (previousClave !== null && previousClave !== 2 && seg.clave === 2) {
                transitionCount++;
            }
            previousClave = seg.clave;
        }

        logger.info(`\n🚨 SALIDAS DE EMERGENCIA:`);
        logger.info(`   Por transición (nuevo): ${transitionCount}`);
        logger.info(`   Por conteo segmentos (anterior): ${segmentsClave2.filter(s => s.clave === 2).length}`);

        // 7. Comparar con valores del Dashboard
        logger.info(`\n📊 COMPARACIÓN CON DASHBOARD:`);
        logger.info(`   Dashboard muestra:`);
        logger.info(`     - Distancia: 1440.3 km`);
        logger.info(`     - Horas: 1d:10h:49m (34.82 h)`);
        logger.info(`     - Velocidad: 41.3 km/h`);
        logger.info(`     - Rotativo: 57.0%`);
        logger.info(`     - Salidas: ?`);
        
        logger.info(`\n   Cálculo actual:`);
        logger.info(`     - Distancia: ${withSmoothing.totalDistanceKm.toFixed(2)} km`);
        logger.info(`     - Horas: ${hours.toFixed(2)} h`);
        logger.info(`     - Velocidad: ${avgSpeed.toFixed(2)} km/h`);
        logger.info(`     - Salidas: ${transitionCount}`);

        const distanciaDiff = Math.abs(withSmoothing.totalDistanceKm - 1440.3);
        const distanciaDiffPercent = (distanciaDiff / 1440.3) * 100;
        const horasDiff = Math.abs(hours - 34.82);
        const horasDiffPercent = (horasDiff / 34.82) * 100;
        const velocidadDiff = Math.abs(avgSpeed - 41.3);
        const velocidadDiffPercent = (velocidadDiff / 41.3) * 100;

        logger.info(`\n   Diferencias:`);
        logger.info(`     - Distancia: ${distanciaDiff.toFixed(2)} km (${distanciaDiffPercent.toFixed(2)}%)`);
        logger.info(`     - Horas: ${horasDiff.toFixed(2)} h (${horasDiffPercent.toFixed(2)}%)`);
        logger.info(`     - Velocidad: ${velocidadDiff.toFixed(2)} km/h (${velocidadDiffPercent.toFixed(2)}%)`);

        // 8. Análisis del smoothing
        logger.info(`\n🔍 ANÁLISIS DEL SMOOTHING:`);
        logger.info(`   El smoothing reduce la distancia en: ${(withoutSmoothing.totalDistanceKm - withSmoothing.totalDistanceKm).toFixed(2)} km`);
        logger.info(`   Esto es ${((withoutSmoothing.totalDistanceKm - withSmoothing.totalDistanceKm) / withoutSmoothing.totalDistanceKm * 100).toFixed(2)}% de reducción`);
        logger.info(`   ¿Es razonable?`);
        
        if ((withoutSmoothing.totalDistanceKm - withSmoothing.totalDistanceKm) / withoutSmoothing.totalDistanceKm > 0.3) {
            logger.warn(`   ⚠️ Reducción >30% - puede ser demasiado agresivo`);
        } else if ((withoutSmoothing.totalDistanceKm - withSmoothing.totalDistanceKm) / withoutSmoothing.totalDistanceKm > 0.1) {
            logger.info(`   ✅ Reducción 10-30% - razonable (elimina ruido GPS)`);
        } else {
            logger.info(`   ✅ Reducción <10% - suave (puede ser insuficiente)`);
        }

    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error(`❌ Error: ${message}`);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((err) => logger.error(err));

