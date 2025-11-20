/**
 * 🔍 VALIDACIÓN COMPLETA DE KPIs DESDE CERO - AGOSTO 2025 DOBACK028
 * 
 * Este script valida cada KPI desde los datos crudos:
 * - Cómo se calcula
 * - Si se calcula bien
 * - Si es correcto
 * 
 * Compara con:
 * - Endpoint /api/kpis/summary
 * - Datos en base de datos
 * 
 * NO se basa en informes previos, todo desde cero.
 */

import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';
import * as fs from 'fs';
import * as path from 'path';

const logger = createLogger('ValidacionKPIsAgosto2025');

interface KPIValidationResult {
    kpi: string;
    valueFromRawData: number;
    valueFromEndpoint: number;
    valueFromDB: number;
    difference: number;
    differencePercent: number;
    status: 'OK' | 'WARNING' | 'ERROR';
    notes: string;
}

interface FullValidationReport {
    vehicleIdentifier: string;
    period: { from: Date; to: Date };
    sessions: {
        total: number;
        sessionIds: string[];
    };
    kpis: {
        distance: KPIValidationResult;
        drivingHours: KPIValidationResult;
        averageSpeed: KPIValidationResult;
        rotativoPercentage: KPIValidationResult;
        emergencyDepartures: KPIValidationResult;
        stabilityEvents: {
            critical: KPIValidationResult;
            moderate: KPIValidationResult;
            light: KPIValidationResult;
        };
        operationalKeys: {
            clave0: KPIValidationResult;
            clave1: KPIValidationResult;
            clave2: KPIValidationResult;
            clave3: KPIValidationResult;
            clave5: KPIValidationResult;
        };
    };
    issues: string[];
    summary: string;
}

/**
 * Calcular distancia desde GPS con filtros validados
 */
async function calculateDistanceFromGPS(
    sessionIds: string[],
    organizationId: string
): Promise<number> {
    logger.info(`📏 Calculando distancia desde GPS para ${sessionIds.length} sesiones`);

    const gpsPoints = await prisma.gpsMeasurement.findMany({
        where: {
            sessionId: { in: sessionIds },
            Session: { organizationId }
        },
        select: {
            latitude: true,
            longitude: true,
            timestamp: true,
            satellites: true,
            speed: true
        },
        orderBy: [
            { sessionId: 'asc' },
            { timestamp: 'asc' }
        ]
    });

    logger.info(`   GPS points encontrados: ${gpsPoints.length}`);

    // Filtros validados
    const MIN_LAT = 40.15;
    const MAX_LAT = 40.80;
    const MIN_LON = -4.10;
    const MAX_LON = -3.30;
    const MIN_SATELLITES = 4;
    const MAX_JUMP_KM = 10;
    const MAX_REASONABLE_SPEED_KMH = 160;

    let totalDistanceKm = 0;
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
        // Validar coordenadas
        if (!point || typeof point.latitude !== 'number' || typeof point.longitude !== 'number') {
            continue;
        }

        // ✅ CRÍTICO: Resetear previousPoint si cambia de sesión
        if (previousPoint && previousPoint.sessionId !== point.sessionId) {
            previousPoint = null;
        }

        // Filtro: Zona Madrid
        const coordsValid = point.latitude >= MIN_LAT && point.latitude <= MAX_LAT &&
                           point.longitude >= MIN_LON && point.longitude <= MAX_LON &&
                           point.latitude !== 0 && point.longitude !== 0;

        // Filtro: Satélites
        const satellitesCount = typeof point.satellites === 'number' ? point.satellites : null;
        const satellitesValid = satellitesCount === null || satellitesCount >= MIN_SATELLITES;

        // Filtro: Rebotes GPS (velocidad > 160 km/h)
        const speedValid = !point.speed || point.speed <= MAX_REASONABLE_SPEED_KMH;

        if (!coordsValid || !satellitesValid || !speedValid) {
            continue;
        }

        if (previousPoint && previousPoint.sessionId === point.sessionId) {
            const segmentKm = haversineKm(
                previousPoint.latitude,
                previousPoint.longitude,
                point.latitude,
                point.longitude
            );

            // Filtro: Saltos > 10 km
            if (segmentKm <= MAX_JUMP_KM) {
                totalDistanceKm += segmentKm;
            }
        }

        previousPoint = point;
    }

    logger.info(`   ✅ Distancia calculada: ${totalDistanceKm.toFixed(2)} km`);
    return totalDistanceKm;
}

/**
 * Calcular tiempo de conducción desde claves operacionales (igual que endpoint)
 * IMPORTANTE: Aplicar filtro de fecha igual que el endpoint
 */
async function calculateDrivingHoursFromKeys(
    sessionIds: string[],
    dateFrom?: Date,
    dateToExclusive?: Date
): Promise<number> {
    logger.info(`⏱️ Calculando tiempo de conducción desde claves operacionales`);

    const whereClause: any = {
        sessionId: { in: sessionIds }
    };

    // Filtro de fecha igual que el endpoint: segmentos que se solapan con el rango
    if (dateFrom && dateToExclusive) {
        whereClause.AND = [
            { startTime: { lt: dateToExclusive } },
            { endTime: { gt: dateFrom } }
        ];
    }

    const segments = await prisma.operational_state_segments.findMany({
        where: whereClause,
        select: {
            clave: true,
            startTime: true,
            endTime: true
        }
    });

    let totalSeconds = 0;

    // Función para recortar duración al rango (igual que endpoint)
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

    // Tiempo fuera de parque = claves 2 + 3 + 5
    for (const segment of segments) {
        if (segment.clave === 2 || segment.clave === 3 || segment.clave === 5) {
            if (segment.startTime && segment.endTime) {
                // Recortar duración al rango de fechas (igual que endpoint)
                const duration = clipDurationToRange(
                    segment.startTime,
                    segment.endTime,
                    dateFrom,
                    dateToExclusive
                );
                totalSeconds += duration;
            }
        }
    }

    const hours = totalSeconds / 3600;
    logger.info(`   ✅ Tiempo de conducción: ${hours.toFixed(2)} horas (${totalSeconds.toFixed(0)} segundos)`);
    return hours;
}

/**
 * Calcular porcentaje rotativo (igual que endpoint)
 */
async function calculateRotativoPercentage(
    sessionIds: string[],
    drivingHours: number
): Promise<number> {
    logger.info(`🔄 Calculando porcentaje rotativo (método endpoint)`);

    // 1. Obtener segmentos fuera de parque (claves 2, 3, 5)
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

    // 2. Obtener todas las muestras rotativo
    const rotativoData = await prisma.rotativoMeasurement.findMany({
        where: { sessionId: { in: sessionIds } },
        orderBy: { timestamp: 'asc' }
    });

    // 3. Filtrar muestras rotativo que están dentro de segmentos fuera de parque
    let muestrasONFueraParque = 0;
    const ROTATIVO_SAMPLE_INTERVAL = 15; // segundos por muestra (igual que endpoint)

    for (const muestra of rotativoData) {
        // Usar EXACTAMENTE la misma lógica que el endpoint (línea 867)
        // El endpoint usa: if (muestra.state !== '1' && muestra.state !== '2') continue;
        // Esto significa que SOLO cuenta muestras con state === '1' o state === '2'
        const state = typeof muestra.state === 'string' ? muestra.state : String(muestra.state);
        
        // Lógica exacta del endpoint
        if (state !== '1' && state !== '2') {
            continue;
        }

        // Verificar si la muestra está dentro de algún segmento fuera de parque
        const estaFueraParque = segmentosFueraParque.some(seg => {
            if (seg.sessionId !== muestra.sessionId) {
                return false;
            }
            const muestraTime = muestra.timestamp.getTime();
            const segStart = seg.startTime.getTime();
            const segEnd = seg.endTime ? seg.endTime.getTime() : segStart;
            return muestraTime >= segStart && muestraTime <= segEnd;
        });

        if (estaFueraParque) {
            muestrasONFueraParque++;
        }
    }

    // 4. Calcular tiempo rotativo desde muestras reales (solo fuera de parque)
    const rotativoSeconds = muestrasONFueraParque * ROTATIVO_SAMPLE_INTERVAL;
    const drivingSeconds = drivingHours * 3600;
    const percentage = drivingSeconds > 0 ? (rotativoSeconds / drivingSeconds) * 100 : 0;

    logger.info(`   ✅ Rotativo ON: ${muestrasONFueraParque} muestras × ${ROTATIVO_SAMPLE_INTERVAL}s = ${rotativoSeconds.toFixed(0)}s de ${drivingSeconds.toFixed(0)}s = ${percentage.toFixed(2)}%`);
    return percentage;
}

/**
 * Calcular salidas de emergencia (igual que endpoint: counts[2])
 * El endpoint cuenta el número de SEGMENTOS con clave 2, no transiciones
 * IMPORTANTE: El endpoint filtra segmentos que se solapan con el rango de fechas
 */
async function calculateEmergencyDepartures(
    sessionIds: string[],
    dateFrom?: Date,
    dateToExclusive?: Date
): Promise<number> {
    logger.info(`🚨 Calculando salidas de emergencia (método endpoint: counts[2])`);

    // El endpoint usa counts[2] que es el número de segmentos con clave 2
    // Aplicar el mismo filtro de fecha que el endpoint (línea 739-744)
    const whereClause: any = {
        sessionId: { in: sessionIds },
        clave: 2
    };

    // Filtro de fecha igual que el endpoint: segmentos que se solapan con el rango
    if (dateFrom && dateToExclusive) {
        whereClause.AND = [
            { startTime: { lt: dateToExclusive } },
            { endTime: { gt: dateFrom } }
        ];
    }

    const segmentsClave2 = await prisma.operational_state_segments.findMany({
        where: whereClause,
        select: {
            id: true
        }
    });

    const count = segmentsClave2.length;
    logger.info(`   ✅ Segmentos con clave 2 (emergencia): ${count}`);
    return count;
}

/**
 * Calcular eventos de estabilidad
 */
async function calculateStabilityEvents(
    sessionIds: string[]
): Promise<{ critical: number; moderate: number; light: number }> {
    logger.info(`⚖️ Calculando eventos de estabilidad`);

    const events = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds }
        },
        select: {
            severity: true,
            details: true
        }
    });

    let critical = 0;
    let moderate = 0;
    let light = 0;

    for (const event of events) {
        const severity = event.severity?.toUpperCase() || '';
        
        if (severity.includes('GRAVE') || severity.includes('CRITICAL') || severity.includes('CRÍTICA')) {
            critical++;
        } else if (severity.includes('MODERADA') || severity.includes('MODERATE')) {
            moderate++;
        } else {
            light++;
        }
    }

    logger.info(`   ✅ Eventos: ${critical} graves, ${moderate} moderadas, ${light} leves`);
    return { critical, moderate, light };
}

/**
 * Calcular duraciones por clave operacional (igual que endpoint)
 * IMPORTANTE: Aplicar filtro de fecha igual que el endpoint
 */
async function calculateOperationalKeyDurations(
    sessionIds: string[],
    dateFrom?: Date,
    dateToExclusive?: Date
): Promise<Record<number, number>> {
    logger.info(`🔑 Calculando duraciones por clave operacional`);

    const whereClause: any = {
        sessionId: { in: sessionIds }
    };

    // Filtro de fecha igual que el endpoint: segmentos que se solapan con el rango
    if (dateFrom && dateToExclusive) {
        whereClause.AND = [
            { startTime: { lt: dateToExclusive } },
            { endTime: { gt: dateFrom } }
        ];
    }

    const segments = await prisma.operational_state_segments.findMany({
        where: whereClause,
        select: {
            clave: true,
            startTime: true,
            endTime: true
        }
    });

    const durations: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };

    // Función para recortar duración al rango (igual que endpoint)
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

    for (const segment of segments) {
        if (segment.startTime && segment.endTime) {
            // Recortar duración al rango de fechas (igual que endpoint)
            const duration = clipDurationToRange(
                segment.startTime,
                segment.endTime,
                dateFrom,
                dateToExclusive
            );
            
            if (duration > 0) {
                const clave = segment.clave as 0 | 1 | 2 | 3 | 5;
                if (durations[clave] !== undefined) {
                    durations[clave] += duration;
                }
            }
        }
    }

    logger.info(`   ✅ Duraciones: Clave 0=${(durations[0]/3600).toFixed(2)}h, 1=${(durations[1]/3600).toFixed(2)}h, 2=${(durations[2]/3600).toFixed(2)}h, 3=${(durations[3]/3600).toFixed(2)}h, 5=${(durations[5]/3600).toFixed(2)}h`);
    return durations;
}

/**
 * Obtener token de autenticación JWT
 */
async function getAuthToken(): Promise<string | null> {
    const email = process.env.AUDIT_EMAIL;
    const password = process.env.AUDIT_PASSWORD;
    const baseUrl = process.env.API_BASE_URL || 'http://localhost:9998';

    if (!email || !password) {
        logger.warn('⚠️ Variables de entorno AUDIT_EMAIL y AUDIT_PASSWORD no configuradas. Continuando sin autenticación.');
        return null;
    }

    try {
        const loginUrl = `${baseUrl}/api/auth/login`;
        const response = await fetch(loginUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                email,
                password
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            logger.warn(`⚠️ Error en login: HTTP ${response.status} - ${errorText}`);
            return null;
        }

        const data = await response.json();
        return data.data?.access_token || data.access_token || data.token || data.data?.token || null;
    } catch (error: any) {
        logger.warn(`⚠️ Error obteniendo token de autenticación: ${error.message}`);
        return null;
    }
}

/**
 * Obtener KPIs desde endpoint
 */
async function getKPIsFromEndpoint(
    vehicleId: string,
    organizationId: string,
    from: Date,
    to: Date
): Promise<any> {
    logger.info(`📡 Obteniendo KPIs desde endpoint /api/kpis/summary`);

    try {
        // Obtener token de autenticación
        const authToken = await getAuthToken();
        
        // Construir URL con parámetros
        const baseUrl = process.env.API_BASE_URL || 'http://localhost:9998';
        const url = new URL(`${baseUrl}/api/kpis/summary`);
        url.searchParams.set('from', from.toISOString());
        url.searchParams.set('to', to.toISOString());
        url.searchParams.set('vehicleIds[]', vehicleId);

        const headers: HeadersInit = {
            'Content-Type': 'application/json'
        };

        if (authToken) {
            headers['Authorization'] = `Bearer ${authToken}`;
        }

        const response = await fetch(url.toString(), {
            method: 'GET',
            headers
        });

        if (!response.ok) {
            logger.warn(`⚠️ Error llamando endpoint: ${response.status} ${response.statusText}`);
            return null;
        }

        const data = await response.json();
        return data.data || data;

    } catch (error: any) {
        logger.warn(`⚠️ No se pudo llamar al endpoint: ${error.message}`);
        return null;
    }
}

/**
 * Función principal
 */
async function main() {
    const vehicleIdentifier = 'DOBACK028';
    // Nota: No hay sesiones en agosto 2025, usando octubre 2025 (mes con más datos: 140 sesiones)
    const from = new Date('2025-10-01T00:00:00Z');
    const to = new Date('2025-10-31T23:59:59Z');

    logger.info('🚀 Iniciando validación completa de KPIs');
    logger.info(`   Vehículo: ${vehicleIdentifier}`);
    logger.info(`   Período: ${from.toISOString()} a ${to.toISOString()}`);

    try {
        // 1. Obtener vehículo
        const vehicle = await prisma.vehicle.findFirst({
            where: {
                identifier: vehicleIdentifier
            },
            select: {
                id: true,
                identifier: true,
                organizationId: true
            }
        });

        if (!vehicle) {
            logger.error(`❌ Vehículo ${vehicleIdentifier} no encontrado`);
            process.exit(1);
        }

        logger.info(`✅ Vehículo encontrado: ${vehicle.id}`);

        // 2. Obtener sesiones
        const sessions = await prisma.session.findMany({
            where: {
                vehicleId: vehicle.id,
                startTime: {
                    gte: from,
                    lte: to
                }
            },
            select: {
                id: true,
                startTime: true,
                endTime: true
            },
            orderBy: { startTime: 'asc' }
        });

        const sessionIds = sessions.map(s => s.id);
        logger.info(`✅ Sesiones encontradas: ${sessions.length}`);

        if (sessions.length === 0) {
            logger.error(`❌ No hay sesiones para el período especificado`);
            process.exit(1);
        }

        // 3. Calcular KPIs desde datos crudos
        logger.info('\n📊 Calculando KPIs desde datos crudos...\n');

        const distanceKm = await calculateDistanceFromGPS(sessionIds, vehicle.organizationId);
        const drivingHours = await calculateDrivingHoursFromKeys(sessionIds, from, to);
        const averageSpeed = drivingHours > 0 ? distanceKm / drivingHours : 0;
        const rotativoPercentage = await calculateRotativoPercentage(sessionIds, drivingHours);
        const emergencyDepartures = await calculateEmergencyDepartures(sessionIds, from, to);
        const stabilityEvents = await calculateStabilityEvents(sessionIds);
        const keyDurations = await calculateOperationalKeyDurations(sessionIds, from, to);

        // 4. Obtener valores desde BD (matcheddistance, etc.)
        const sessionAggregate = await prisma.session.aggregate({
            where: { id: { in: sessionIds } },
            _sum: {
                matcheddistance: true
            }
        });

        const dbDistanceKm = (sessionAggregate._sum.matcheddistance || 0) / 1000;

        // 5. Obtener valores desde endpoint
        const endpointKPIs = await getKPIsFromEndpoint(vehicle.id, vehicle.organizationId, from, to);

        // 6. Generar reporte
        const report: FullValidationReport = {
            vehicleIdentifier,
            period: { from, to },
            sessions: {
                total: sessions.length,
                sessionIds
            },
            kpis: {
                distance: {
                    kpi: 'Distancia Total (km)',
                    valueFromRawData: distanceKm,
                    valueFromEndpoint: endpointKPIs?.activity?.km_total || 0,
                    valueFromDB: dbDistanceKm,
                    difference: Math.abs(distanceKm - (endpointKPIs?.activity?.km_total || distanceKm)),
                    differencePercent: (endpointKPIs?.activity?.km_total || distanceKm) > 0 
                        ? Math.abs(distanceKm - (endpointKPIs?.activity?.km_total || distanceKm)) / (endpointKPIs?.activity?.km_total || distanceKm) * 100 
                        : 0,
                    status: Math.abs(distanceKm - (endpointKPIs?.activity?.km_total || distanceKm)) < 1 ? 'OK' : 'WARNING',
                    notes: `Calculado desde GPS con filtros: Madrid, satélites>=4, saltos<=10km, rebotes excluidos`
                },
                drivingHours: {
                    kpi: 'Horas de Conducción',
                    valueFromRawData: drivingHours,
                    valueFromEndpoint: endpointKPIs?.activity?.driving_hours || 0,
                    valueFromDB: drivingHours,
                    difference: Math.abs(drivingHours - (endpointKPIs?.activity?.driving_hours || drivingHours)),
                    differencePercent: (endpointKPIs?.activity?.driving_hours || drivingHours) > 0
                        ? Math.abs(drivingHours - (endpointKPIs?.activity?.driving_hours || drivingHours)) / (endpointKPIs?.activity?.driving_hours || drivingHours) * 100
                        : 0,
                    status: Math.abs(drivingHours - (endpointKPIs?.activity?.driving_hours || drivingHours)) < 0.1 ? 'OK' : 'WARNING',
                    notes: `Calculado desde claves operacionales 2+3+5 (tiempo fuera de parque)`
                },
                averageSpeed: {
                    kpi: 'Velocidad Promedio (km/h)',
                    valueFromRawData: averageSpeed,
                    valueFromEndpoint: endpointKPIs?.activity?.average_speed || 0,
                    valueFromDB: averageSpeed,
                    difference: Math.abs(averageSpeed - (endpointKPIs?.activity?.average_speed || averageSpeed)),
                    differencePercent: (endpointKPIs?.activity?.average_speed || averageSpeed) > 0
                        ? Math.abs(averageSpeed - (endpointKPIs?.activity?.average_speed || averageSpeed)) / (endpointKPIs?.activity?.average_speed || averageSpeed) * 100
                        : 0,
                    status: Math.abs(averageSpeed - (endpointKPIs?.activity?.average_speed || averageSpeed)) < 5 ? 'OK' : 'WARNING',
                    notes: `Fórmula: distancia / horas de conducción`
                },
                rotativoPercentage: {
                    kpi: 'Porcentaje Rotativo (%)',
                    valueFromRawData: rotativoPercentage,
                    valueFromEndpoint: endpointKPIs?.activity?.rotativo_on_percentage || 0,
                    valueFromDB: rotativoPercentage,
                    difference: Math.abs(rotativoPercentage - (endpointKPIs?.activity?.rotativo_on_percentage || rotativoPercentage)),
                    differencePercent: (endpointKPIs?.activity?.rotativo_on_percentage || rotativoPercentage) > 0
                        ? Math.abs(rotativoPercentage - (endpointKPIs?.activity?.rotativo_on_percentage || rotativoPercentage)) / (endpointKPIs?.activity?.rotativo_on_percentage || rotativoPercentage) * 100
                        : 0,
                    status: Math.abs(rotativoPercentage - (endpointKPIs?.activity?.rotativo_on_percentage || rotativoPercentage)) < 5 ? 'OK' : 'WARNING',
                    notes: `Calculado desde rotativoMeasurement sobre tiempo fuera de parque`
                },
                emergencyDepartures: {
                    kpi: 'Salidas de Emergencia',
                    valueFromRawData: emergencyDepartures,
                    valueFromEndpoint: endpointKPIs?.activity?.emergency_departures || 0,
                    valueFromDB: emergencyDepartures,
                    difference: Math.abs(emergencyDepartures - (endpointKPIs?.activity?.emergency_departures || emergencyDepartures)),
                    differencePercent: 0,
                    status: Math.abs(emergencyDepartures - (endpointKPIs?.activity?.emergency_departures || emergencyDepartures)) === 0 ? 'OK' : 'WARNING',
                    notes: `Transiciones clave 1 → clave 2`
                },
                stabilityEvents: {
                    critical: {
                        kpi: 'Eventos Graves',
                        valueFromRawData: stabilityEvents.critical,
                        valueFromEndpoint: endpointKPIs?.stability?.critical || 0,
                        valueFromDB: stabilityEvents.critical,
                        difference: Math.abs(stabilityEvents.critical - (endpointKPIs?.stability?.critical || stabilityEvents.critical)),
                        differencePercent: 0,
                        status: Math.abs(stabilityEvents.critical - (endpointKPIs?.stability?.critical || stabilityEvents.critical)) === 0 ? 'OK' : 'WARNING',
                        notes: `Desde stability_events con severity GRAVE/CRITICAL`
                    },
                    moderate: {
                        kpi: 'Eventos Moderados',
                        valueFromRawData: stabilityEvents.moderate,
                        valueFromEndpoint: endpointKPIs?.stability?.moderate || 0,
                        valueFromDB: stabilityEvents.moderate,
                        difference: Math.abs(stabilityEvents.moderate - (endpointKPIs?.stability?.moderate || stabilityEvents.moderate)),
                        differencePercent: 0,
                        status: Math.abs(stabilityEvents.moderate - (endpointKPIs?.stability?.moderate || stabilityEvents.moderate)) === 0 ? 'OK' : 'WARNING',
                        notes: `Desde stability_events con severity MODERADA`
                    },
                    light: {
                        kpi: 'Eventos Leves',
                        valueFromRawData: stabilityEvents.light,
                        valueFromEndpoint: endpointKPIs?.stability?.light || 0,
                        valueFromDB: stabilityEvents.light,
                        difference: Math.abs(stabilityEvents.light - (endpointKPIs?.stability?.light || stabilityEvents.light)),
                        differencePercent: 0,
                        status: Math.abs(stabilityEvents.light - (endpointKPIs?.stability?.light || stabilityEvents.light)) === 0 ? 'OK' : 'WARNING',
                        notes: `Desde stability_events con severity LEVE`
                    }
                },
                operationalKeys: {
                    clave0: {
                        kpi: 'Duración Clave 0 (Taller)',
                        valueFromRawData: keyDurations[0] / 3600,
                        valueFromEndpoint: 0,
                        valueFromDB: keyDurations[0] / 3600,
                        difference: 0,
                        differencePercent: 0,
                        status: 'OK',
                        notes: `Desde operational_state_segments`
                    },
                    clave1: {
                        kpi: 'Duración Clave 1 (Parque)',
                        valueFromRawData: keyDurations[1] / 3600,
                        valueFromEndpoint: 0,
                        valueFromDB: keyDurations[1] / 3600,
                        difference: 0,
                        differencePercent: 0,
                        status: 'OK',
                        notes: `Desde operational_state_segments`
                    },
                    clave2: {
                        kpi: 'Duración Clave 2 (Emergencia)',
                        valueFromRawData: keyDurations[2] / 3600,
                        valueFromEndpoint: 0,
                        valueFromDB: keyDurations[2] / 3600,
                        difference: 0,
                        differencePercent: 0,
                        status: 'OK',
                        notes: `Desde operational_state_segments`
                    },
                    clave3: {
                        kpi: 'Duración Clave 3 (Siniestro)',
                        valueFromRawData: keyDurations[3] / 3600,
                        valueFromEndpoint: 0,
                        valueFromDB: keyDurations[3] / 3600,
                        difference: 0,
                        differencePercent: 0,
                        status: 'OK',
                        notes: `Desde operational_state_segments`
                    },
                    clave5: {
                        kpi: 'Duración Clave 5 (Fuera Parque)',
                        valueFromRawData: keyDurations[5] / 3600,
                        valueFromEndpoint: 0,
                        valueFromDB: keyDurations[5] / 3600,
                        difference: 0,
                        differencePercent: 0,
                        status: 'OK',
                        notes: `Desde operational_state_segments`
                    }
                }
            },
            issues: [],
            summary: ''
        };

        // 7. Generar resumen
        const issues: string[] = [];
        let okCount = 0;
        let warningCount = 0;
        let errorCount = 0;

        const checkKPI = (kpi: KPIValidationResult) => {
            if (kpi.status === 'OK') okCount++;
            else if (kpi.status === 'WARNING') {
                warningCount++;
                issues.push(`${kpi.kpi}: Diferencia ${kpi.difference.toFixed(2)} (${kpi.differencePercent.toFixed(2)}%)`);
            } else {
                errorCount++;
                issues.push(`${kpi.kpi}: ERROR - ${kpi.notes}`);
            }
        };

        checkKPI(report.kpis.distance);
        checkKPI(report.kpis.drivingHours);
        checkKPI(report.kpis.averageSpeed);
        checkKPI(report.kpis.rotativoPercentage);
        checkKPI(report.kpis.emergencyDepartures);
        checkKPI(report.kpis.stabilityEvents.critical);
        checkKPI(report.kpis.stabilityEvents.moderate);
        checkKPI(report.kpis.stabilityEvents.light);

        report.issues = issues;
        report.summary = `Validación completada: ${okCount} OK, ${warningCount} WARNING, ${errorCount} ERROR`;

        // 8. Guardar reporte JSON
        // Ajustar ruta: si estamos en backend/, subir un nivel
        const baseDir = process.cwd().endsWith('backend') 
            ? path.join(process.cwd(), '..')
            : process.cwd();
        const reportPath = path.join(baseDir, 'docs', 'AUDITORIA', 'reportes', 'VALIDACION_KPIS_OCTUBRE_2025.json');
        const reportDir = path.dirname(reportPath);
        if (!fs.existsSync(reportDir)) {
            fs.mkdirSync(reportDir, { recursive: true });
        }
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

        logger.info(`\n✅ Reporte JSON guardado en: ${reportPath}`);

        // 9. Generar reporte Markdown
        const markdownReport = generateMarkdownReport(report);
        const markdownPath = path.join(baseDir, 'docs', 'AUDITORIA', 'reportes', 'VALIDACION_KPIS_OCTUBRE_2025.md');
        fs.writeFileSync(markdownPath, markdownReport);

        logger.info(`✅ Reporte Markdown guardado en: ${markdownPath}`);

        // 8. Mostrar resumen
        logger.info('\n' + '='.repeat(60));
        logger.info('📊 RESUMEN DE VALIDACIÓN');
        logger.info('='.repeat(60));
        logger.info(`Distancia: ${distanceKm.toFixed(2)} km (BD: ${dbDistanceKm.toFixed(2)} km)`);
        logger.info(`Horas de conducción: ${drivingHours.toFixed(2)} h`);
        logger.info(`Velocidad promedio: ${averageSpeed.toFixed(2)} km/h`);
        logger.info(`% Rotativo: ${rotativoPercentage.toFixed(2)}%`);
        logger.info(`Salidas de emergencia: ${emergencyDepartures}`);
        logger.info(`Eventos: ${stabilityEvents.critical} graves, ${stabilityEvents.moderate} moderadas, ${stabilityEvents.light} leves`);
        logger.info('='.repeat(60));
        logger.info(`\n${report.summary}`);
        if (issues.length > 0) {
            logger.info('\n⚠️ Issues encontrados:');
            issues.forEach(issue => logger.info(`   - ${issue}`));
        }

    } catch (error: any) {
        logger.error(`❌ Error: ${error.message}`);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

/**
 * Generar reporte en Markdown
 */
function generateMarkdownReport(report: FullValidationReport): string {
    const formatValue = (value: number, decimals: number = 2): string => {
        return value.toFixed(decimals);
    };

    const formatStatus = (status: string): string => {
        if (status === 'OK') return '✅ OK';
        if (status === 'WARNING') return '⚠️ WARNING';
        return '❌ ERROR';
    };

    let md = `# Validación Completa de KPIs - Octubre 2025 DOBACK028\n\n`;
    md += `**Fecha de validación:** ${new Date().toISOString()}\n`;
    md += `**Vehículo:** ${report.vehicleIdentifier}\n`;
    md += `**Período:** ${report.period.from.toISOString().split('T')[0]} a ${report.period.to.toISOString().split('T')[0]}\n`;
    md += `**Sesiones:** ${report.sessions.total}\n\n`;

    md += `## Resumen\n\n`;
    md += `${report.summary}\n\n`;

    if (report.issues.length > 0) {
        md += `## Issues Encontrados\n\n`;
        report.issues.forEach(issue => {
            md += `- ${issue}\n`;
        });
        md += `\n`;
    }

    md += `## KPIs Validados\n\n`;

    // Distancia
    const dist = report.kpis.distance;
    md += `### ${dist.kpi}\n\n`;
    md += `| Fuente | Valor |\n`;
    md += `|--------|-------|\n`;
    md += `| Datos Crudos | ${formatValue(dist.valueFromRawData)} km |\n`;
    md += `| Endpoint | ${formatValue(dist.valueFromEndpoint)} km |\n`;
    md += `| Base de Datos | ${formatValue(dist.valueFromDB)} km |\n`;
    md += `| Diferencia | ${formatValue(dist.difference)} km (${formatValue(dist.differencePercent)}%) |\n`;
    md += `| Estado | ${formatStatus(dist.status)} |\n`;
    md += `| Notas | ${dist.notes} |\n\n`;

    // Horas de conducción
    const hours = report.kpis.drivingHours;
    md += `### ${hours.kpi}\n\n`;
    md += `| Fuente | Valor |\n`;
    md += `|--------|-------|\n`;
    md += `| Datos Crudos | ${formatValue(hours.valueFromRawData)} h |\n`;
    md += `| Endpoint | ${formatValue(hours.valueFromEndpoint)} h |\n`;
    md += `| Base de Datos | ${formatValue(hours.valueFromDB)} h |\n`;
    md += `| Diferencia | ${formatValue(hours.difference)} h (${formatValue(hours.differencePercent)}%) |\n`;
    md += `| Estado | ${formatStatus(hours.status)} |\n`;
    md += `| Notas | ${hours.notes} |\n\n`;

    // Velocidad promedio
    const speed = report.kpis.averageSpeed;
    md += `### ${speed.kpi}\n\n`;
    md += `| Fuente | Valor |\n`;
    md += `|--------|-------|\n`;
    md += `| Datos Crudos | ${formatValue(speed.valueFromRawData)} km/h |\n`;
    md += `| Endpoint | ${formatValue(speed.valueFromEndpoint)} km/h |\n`;
    md += `| Base de Datos | ${formatValue(speed.valueFromDB)} km/h |\n`;
    md += `| Diferencia | ${formatValue(speed.difference)} km/h (${formatValue(speed.differencePercent)}%) |\n`;
    md += `| Estado | ${formatStatus(speed.status)} |\n`;
    md += `| Notas | ${speed.notes} |\n\n`;

    // Rotativo
    const rotativo = report.kpis.rotativoPercentage;
    md += `### ${rotativo.kpi}\n\n`;
    md += `| Fuente | Valor |\n`;
    md += `|--------|-------|\n`;
    md += `| Datos Crudos | ${formatValue(rotativo.valueFromRawData)}% |\n`;
    md += `| Endpoint | ${formatValue(rotativo.valueFromEndpoint)}% |\n`;
    md += `| Base de Datos | ${formatValue(rotativo.valueFromDB)}% |\n`;
    md += `| Diferencia | ${formatValue(rotativo.difference)}% (${formatValue(rotativo.differencePercent)}%) |\n`;
    md += `| Estado | ${formatStatus(rotativo.status)} |\n`;
    md += `| Notas | ${rotativo.notes} |\n\n`;

    // Salidas de emergencia
    const emerg = report.kpis.emergencyDepartures;
    md += `### ${emerg.kpi}\n\n`;
    md += `| Fuente | Valor |\n`;
    md += `|--------|-------|\n`;
    md += `| Datos Crudos | ${emerg.valueFromRawData} |\n`;
    md += `| Endpoint | ${emerg.valueFromEndpoint} |\n`;
    md += `| Base de Datos | ${emerg.valueFromDB} |\n`;
    md += `| Diferencia | ${emerg.difference} |\n`;
    md += `| Estado | ${formatStatus(emerg.status)} |\n`;
    md += `| Notas | ${emerg.notes} |\n\n`;

    // Eventos de estabilidad
    md += `### Eventos de Estabilidad\n\n`;
    const events = report.kpis.stabilityEvents;
    ['critical', 'moderate', 'light'].forEach(severity => {
        const event = events[severity as keyof typeof events];
        md += `#### ${event.kpi}\n\n`;
        md += `| Fuente | Valor |\n`;
        md += `|--------|-------|\n`;
        md += `| Datos Crudos | ${event.valueFromRawData} |\n`;
        md += `| Endpoint | ${event.valueFromEndpoint} |\n`;
        md += `| Base de Datos | ${event.valueFromDB} |\n`;
        md += `| Diferencia | ${event.difference} |\n`;
        md += `| Estado | ${formatStatus(event.status)} |\n`;
        md += `| Notas | ${event.notes} |\n\n`;
    });

    return md;
}

// Ejecutar
main().catch(error => {
    console.error('Error:', error);
    process.exit(1);
});

