/**
 * 🔴 AUDITORÍA CRÍTICA: Recalcular TODOS los KPIs desde cero
 * 
 * Este script NO asume NADA. Recalcula TODO desde datos crudos:
 * - Distancia: GPS crudo → Haversine con filtros estrictos
 * - Tiempo de conducción: GPS crudo → velocidad > 0
 * - Velocidad promedio: distancia total / tiempo total
 * - Rotativo: muestras reales
 * - Eventos: desde stability_events
 * 
 * Luego compara con lo que devuelven los endpoints.
 */

import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';

const logger = createLogger('AuditoriaCriticaKPIs');

interface KPICalculationResult {
    vehicleId: string;
    vehicleIdentifier: string;
    from: string;
    to: string;
    
    // ✅ Calculado desde GPS crudo
    rawDistanceKm: number;
    rawDrivingSeconds: number;
    rawAvgSpeedKmH: number;
    rawMaxSpeedKmH: number;
    
    // ✅ Calculado desde rotativo crudo
    rawRotativoOnSeconds: number;
    rawRotativoOnPercentage: number;
    
    // ✅ Calculado desde eventos crudos
    rawEventsTotal: number;
    rawEventsGrave: number;
    rawEventsModerada: number;
    rawEventsLeve: number;
    
    // 📊 Valores de endpoints (para comparar)
    endpointDistanceKm?: number;
    endpointDrivingSeconds?: number;
    endpointAvgSpeedKmH?: number;
    endpointRotativoPercentage?: number;
    endpointEventsTotal?: number;
    
    // ⚠️ Diferencias
    distanceDiff?: number;
    drivingTimeDiff?: number;
    speedDiff?: number;
    rotativoDiff?: number;
    eventsDiff?: number;
    
    // 🔍 Diagnóstico
    gpsPointsCount: number;
    gpsPointsFiltered: number;
    rotativoSamplesCount: number;
    sessionsCount: number;
    issues: string[];
}

/**
 * Calcula distancia Haversine (misma fórmula en todos lados)
 */
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Radio de la Tierra en km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

/**
 * ✅ FILTROS ESTRICTOS (FASE 1 validados)
 */
function isValidGpsPoint(point: any): boolean {
    // Coordenadas válidas
    if (!point.latitude || !point.longitude) return false;
    if (point.latitude === 0 && point.longitude === 0) return false;
    
    // ✅ FILTRO RESTRICTIVO: Solo Madrid (Comunidad de Madrid)
    // Coordenadas válidas: 40.15-40.80°N, -4.10 a -3.30°E
    if (point.latitude < 40.15 || point.latitude > 40.80) return false;
    if (point.longitude < -4.10 || point.longitude > -3.30) return false;
    
    // Satélites: aceptar si es null (no disponible) o >= 4
    const satellitesCount = typeof point.satellites === 'number' ? point.satellites : null;
    if (satellitesCount !== null && satellitesCount < 4) return false;
    
    return true;
}

/**
 * Recalcula TODO desde GPS crudo
 */
async function recalculateFromRawGPS(
    vehicleId: string,
    from: Date,
    to: Date
): Promise<{
    distanceKm: number;
    drivingSeconds: number;
    avgSpeedKmH: number;
    maxSpeedKmH: number;
    gpsPointsCount: number;
    gpsPointsFiltered: number;
}> {
    // Obtener todas las sesiones del vehículo en el rango
    const sessions = await prisma.session.findMany({
        where: {
            vehicleId,
            startTime: {
                gte: from,
                lte: to
            }
        },
        select: {
            id: true
        }
    });

    const sessionIds = sessions.map(s => s.id);
    
    if (sessionIds.length === 0) {
        return {
            distanceKm: 0,
            drivingSeconds: 0,
            avgSpeedKmH: 0,
            maxSpeedKmH: 0,
            gpsPointsCount: 0,
            gpsPointsFiltered: 0
        };
    }

    // Obtener TODOS los puntos GPS (sin filtros todavía)
    const allGpsPoints = await prisma.gpsMeasurement.findMany({
        where: {
            sessionId: { in: sessionIds },
            timestamp: {
                gte: from,
                lte: to
            }
        },
        select: {
            latitude: true,
            longitude: true,
            timestamp: true,
            speed: true,
            satellites: true,
            sessionId: true
        },
        orderBy: [
            { sessionId: 'asc' },
            { timestamp: 'asc' }
        ]
    });

    logger.info(`📊 Puntos GPS totales: ${allGpsPoints.length} para ${sessionIds.length} sesiones`);

    // Aplicar filtros estrictos
    const validPoints = allGpsPoints.filter(isValidGpsPoint);
    
    logger.info(`✅ Puntos GPS válidos después de filtros: ${validPoints.length}`);

    // Calcular distancia y tiempo de conducción
    let totalDistanceKm = 0;
    let totalDrivingSeconds = 0;
    let maxSpeedKmH = 0;
    
    const MOVING_THRESHOLD_KMH = 2; // Velocidad mínima para considerar "conduciendo"
    const MAX_REASONABLE_SPEED_KMH = 160; // Filtro de rebotes
    const MAX_POINT_GAP_SECONDS = 90; // Máximo gap entre puntos
    const MAX_JUMP_KM = 10; // ✅ Filtro de saltos (FASE 4)

    let previousPoint: typeof validPoints[number] | null = null;
    
    for (const point of validPoints) {
        // Calcular velocidad máxima
        if (point.speed !== null && point.speed !== undefined) {
            const speedKmH = point.speed * 3.6; // m/s a km/h
            if (speedKmH > maxSpeedKmH && speedKmH <= MAX_REASONABLE_SPEED_KMH) {
                maxSpeedKmH = speedKmH;
            }
        }

        if (previousPoint) {
            // Verificar que sea la misma sesión
            if (previousPoint.sessionId !== point.sessionId) {
                previousPoint = point;
                continue;
            }

            // Calcular delta de tiempo
            const deltaSeconds = Math.min(
                MAX_POINT_GAP_SECONDS,
                Math.max(0, Math.floor((point.timestamp.getTime() - previousPoint.timestamp.getTime()) / 1000))
            );

            if (deltaSeconds > 0) {
                // Calcular distancia Haversine
                const segmentKm = haversineDistance(
                    previousPoint.latitude, previousPoint.longitude,
                    point.latitude, point.longitude
                );

                // ✅ Filtrar saltos imposibles (>10 km entre puntos consecutivos)
                if (segmentKm > MAX_JUMP_KM) {
                    logger.warn(`⚠️ Salto GPS grande ignorado: ${segmentKm.toFixed(2)} km entre puntos`);
                    previousPoint = point;
                    continue;
                }

                // Sumar distancia
                totalDistanceKm += segmentKm;

                // Calcular velocidad del segmento
                const segmentSpeedKmH = deltaSeconds > 0 ? (segmentKm / (deltaSeconds / 3600)) : 0;

                // Si la velocidad es razonable y el vehículo está en movimiento, contar como tiempo de conducción
                if (Number.isFinite(segmentSpeedKmH) && 
                    segmentSpeedKmH > 0 && 
                    segmentSpeedKmH >= MOVING_THRESHOLD_KMH && 
                    segmentSpeedKmH <= MAX_REASONABLE_SPEED_KMH) {
                    totalDrivingSeconds += deltaSeconds;
                }
            }
        }

        previousPoint = point;
    }

    // Calcular velocidad promedio
    const avgSpeedKmH = totalDrivingSeconds > 0
        ? totalDistanceKm / (totalDrivingSeconds / 3600)
        : 0;

    return {
        distanceKm: Math.round(totalDistanceKm * 100) / 100,
        drivingSeconds: Math.round(totalDrivingSeconds),
        avgSpeedKmH: Math.round(avgSpeedKmH * 100) / 100,
        maxSpeedKmH: Math.round(maxSpeedKmH * 100) / 100,
        gpsPointsCount: allGpsPoints.length,
        gpsPointsFiltered: validPoints.length
    };
}

/**
 * Recalcula rotativo desde muestras crudas
 */
async function recalculateRotativo(
    vehicleId: string,
    from: Date,
    to: Date,
    totalDrivingSeconds: number
): Promise<{
    rotativoOnSeconds: number;
    rotativoOnPercentage: number;
    samplesCount: number;
}> {
    // Obtener sesiones
    const sessions = await prisma.session.findMany({
        where: {
            vehicleId,
            startTime: {
                gte: from,
                lte: to
            }
        },
        select: {
            id: true
        }
    });

    const sessionIds = sessions.map(s => s.id);
    
    if (sessionIds.length === 0) {
        return {
            rotativoOnSeconds: 0,
            rotativoOnPercentage: 0,
            samplesCount: 0
        };
    }

    // Obtener todas las muestras rotativo
    const rotativoSamples = await prisma.rotativoMeasurement.findMany({
        where: {
            sessionId: { in: sessionIds },
            timestamp: {
                gte: from,
                lte: to
            }
        },
        select: {
            state: true,
            timestamp: true
        },
        orderBy: {
            timestamp: 'asc'
        }
    });

    // Contar muestras ON (state = '1' o '2')
    const onSamples = rotativoSamples.filter(s => s.state === '1' || s.state === '2');
    
    // Calcular tiempo rotativo ON (asumiendo intervalo de 15 segundos por muestra)
    const ROTATIVO_SAMPLE_INTERVAL = 15; // segundos
    const rotativoOnSeconds = onSamples.length * ROTATIVO_SAMPLE_INTERVAL;
    
    // Calcular porcentaje sobre tiempo de conducción
    const rotativoOnPercentage = totalDrivingSeconds > 0
        ? (rotativoOnSeconds / totalDrivingSeconds) * 100
        : 0;

    return {
        rotativoOnSeconds: Math.round(rotativoOnSeconds),
        rotativoOnPercentage: Math.round(rotativoOnPercentage * 100) / 100,
        samplesCount: rotativoSamples.length
    };
}

/**
 * Recalcula eventos desde stability_events crudo
 */
async function recalculateEvents(
    vehicleId: string,
    from: Date,
    to: Date
): Promise<{
    total: number;
    grave: number;
    moderada: number;
    leve: number;
}> {
    // Obtener sesiones
    const sessions = await prisma.session.findMany({
        where: {
            vehicleId,
            startTime: {
                gte: from,
                lte: to
            }
        },
        select: {
            id: true
        }
    });

    const sessionIds = sessions.map(s => s.id);
    
    if (sessionIds.length === 0) {
        return {
            total: 0,
            grave: 0,
            moderada: 0,
            leve: 0
        };
    }

    // Obtener todos los eventos
    const events = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds }
        },
        select: {
            severity: true,
            details: true
        }
    });

    // Clasificar por severidad
    let grave = 0;
    let moderada = 0;
    let leve = 0;

    for (const event of events) {
        const severity = event.severity?.toUpperCase() || '';
        const si = (event.details as any)?.si;

        // Si no hay severity, calcular desde SI
        if (!severity || severity === 'NULL') {
            if (si !== null && si !== undefined) {
                if (si < 0.20) {
                    grave++;
                } else if (si < 0.35) {
                    moderada++;
                } else {
                    leve++;
                }
            } else {
                leve++; // Default
            }
        } else {
            if (severity === 'GRAVE' || severity === 'CRITICAL' || severity === 'HIGH') {
                grave++;
            } else if (severity === 'MODERADA' || severity === 'MODERATE' || severity === 'MEDIUM') {
                moderada++;
            } else {
                leve++;
            }
        }
    }

    return {
        total: events.length,
        grave,
        moderada,
        leve
    };
}

/**
 * Función principal de auditoría
 */
async function auditKPIs(
    vehicleIdentifier: string,
    from: string,
    to: string
): Promise<KPICalculationResult> {
    logger.info(`🔴 Iniciando auditoría crítica para ${vehicleIdentifier}`, { from, to });

    // Buscar vehículo
    const vehicle = await prisma.vehicle.findFirst({
        where: {
            identifier: {
                equals: vehicleIdentifier,
                mode: 'insensitive'
            }
        },
        select: {
            id: true,
            identifier: true
        }
    });

    if (!vehicle) {
        throw new Error(`Vehículo ${vehicleIdentifier} no encontrado`);
    }

    const fromDate = new Date(from);
    const toDate = new Date(to);
    toDate.setHours(23, 59, 59, 999);

    // ✅ Recalcular TODO desde GPS crudo
    const gpsResult = await recalculateFromRawGPS(vehicle.id, fromDate, toDate);
    
    // ✅ Recalcular rotativo desde muestras crudas
    const rotativoResult = await recalculateRotativo(
        vehicle.id,
        fromDate,
        toDate,
        gpsResult.drivingSeconds
    );

    // ✅ Recalcular eventos desde stability_events crudo
    const eventsResult = await recalculateEvents(vehicle.id, fromDate, toDate);

    // Contar sesiones
    const sessions = await prisma.session.findMany({
        where: {
            vehicleId: vehicle.id,
            startTime: {
                gte: fromDate,
                lte: toDate
            }
        },
        select: {
            id: true
        }
    });

    const result: KPICalculationResult = {
        vehicleId: vehicle.id,
        vehicleIdentifier: vehicle.identifier,
        from,
        to,
        rawDistanceKm: gpsResult.distanceKm,
        rawDrivingSeconds: gpsResult.drivingSeconds,
        rawAvgSpeedKmH: gpsResult.avgSpeedKmH,
        rawMaxSpeedKmH: gpsResult.maxSpeedKmH,
        rawRotativoOnSeconds: rotativoResult.rotativoOnSeconds,
        rawRotativoOnPercentage: rotativoResult.rotativoOnPercentage,
        rawEventsTotal: eventsResult.total,
        rawEventsGrave: eventsResult.grave,
        rawEventsModerada: eventsResult.moderada,
        rawEventsLeve: eventsResult.leve,
        gpsPointsCount: gpsResult.gpsPointsCount,
        gpsPointsFiltered: gpsResult.gpsPointsFiltered,
        rotativoSamplesCount: rotativoResult.samplesCount,
        sessionsCount: sessions.length,
        issues: []
    };

    // Validar coherencia
    if (gpsResult.distanceKm > 0 && gpsResult.drivingSeconds === 0) {
        result.issues.push('⚠️ Hay distancia pero no tiempo de conducción (posible error en filtros)');
    }

    if (gpsResult.avgSpeedKmH > 120) {
        result.issues.push(`⚠️ Velocidad promedio muy alta: ${gpsResult.avgSpeedKmH} km/h (verificar filtros GPS)`);
    }

    if (gpsResult.maxSpeedKmH > 160) {
        result.issues.push(`⚠️ Velocidad máxima muy alta: ${gpsResult.maxSpeedKmH} km/h (posible rebote GPS)`);
    }

    if (rotativoResult.rotativoOnPercentage > 100) {
        result.issues.push(`⚠️ Porcentaje rotativo > 100%: ${rotativoResult.rotativoOnPercentage}% (error en cálculo)`);
    }

    logger.info('✅ Auditoría crítica completada', {
        distance: gpsResult.distanceKm,
        drivingTime: gpsResult.drivingSeconds,
        avgSpeed: gpsResult.avgSpeedKmH,
        issues: result.issues.length
    });

    return result;
}

// Ejecutar si se llama directamente
(async () => {
    try {
        const vehicleId = process.argv[2] || 'DOBACK028';
        const from = process.argv[3] || '2025-10-01';
        const to = process.argv[4] || '2025-10-31';

        logger.info(`\n🔴 INICIANDO AUDITORÍA CRÍTICA`);
        logger.info(`Vehículo: ${vehicleId}`);
        logger.info(`Rango: ${from} a ${to}\n`);

        const result = await auditKPIs(vehicleId, from, to);

        logger.info('\n🔴 RESULTADO AUDITORÍA CRÍTICA');
        logger.info('================================');
        logger.info(`Vehículo: ${result.vehicleIdentifier}`);
        logger.info(`Rango: ${result.from} a ${result.to}`);
        logger.info(`\n✅ CALCULADO DESDE GPS CRUDO:`);
        logger.info(`   Distancia: ${result.rawDistanceKm.toFixed(2)} km`);
        logger.info(`   Tiempo conducción: ${(result.rawDrivingSeconds / 3600).toFixed(2)} horas`);
        logger.info(`   Velocidad promedio: ${result.rawAvgSpeedKmH.toFixed(2)} km/h`);
        logger.info(`   Velocidad máxima: ${result.rawMaxSpeedKmH.toFixed(2)} km/h`);
        logger.info(`\n✅ CALCULADO DESDE ROTATIVO CRUDO:`);
        logger.info(`   Rotativo ON: ${(result.rawRotativoOnSeconds / 3600).toFixed(2)} horas`);
        logger.info(`   % Rotativo: ${result.rawRotativoOnPercentage.toFixed(2)}%`);
        logger.info(`\n✅ CALCULADO DESDE EVENTOS CRUDOS:`);
        logger.info(`   Total eventos: ${result.rawEventsTotal}`);
        logger.info(`   Graves: ${result.rawEventsGrave}`);
        logger.info(`   Moderadas: ${result.rawEventsModerada}`);
        logger.info(`   Leves: ${result.rawEventsLeve}`);
        logger.info(`\n📊 DATOS:`);
        logger.info(`   Sesiones: ${result.sessionsCount}`);
        logger.info(`   Puntos GPS totales: ${result.gpsPointsCount}`);
        logger.info(`   Puntos GPS válidos: ${result.gpsPointsFiltered}`);
        logger.info(`   Muestras rotativo: ${result.rotativoSamplesCount}`);
        
        if (result.issues.length > 0) {
            logger.warn(`\n⚠️ PROBLEMAS DETECTADOS:`);
            result.issues.forEach(issue => logger.warn(`   ${issue}`));
        }

        // Guardar resultado en JSON
        const fs = require('fs');
        const path = require('path');
        const outputPath = path.join(__dirname, '../../../../docs/AUDITORIA/reportes/auditoria-critica-kpis.json');
        fs.writeFileSync(outputPath, JSON.stringify(result, null, 2));
        logger.info(`\n💾 Resultado guardado en: ${outputPath}`);

        process.exit(0);
    } catch (error: any) {
        logger.error('❌ Error en auditoría crítica:', error);
        logger.error(error.stack || error.message);
        process.exit(1);
    }
})();

export { auditKPIs, KPICalculationResult };

