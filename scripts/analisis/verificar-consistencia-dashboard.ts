/**
 * SCRIPT DE VERIFICACIÓN DE CONSISTENCIA
 * Compara valores entre /api/kpis/summary y /api/telemetry-v2/daily-summary
 * 
 * Ejecutar: npx ts-node scripts/analisis/verificar-consistencia-dashboard.ts
 */

import { PrismaClient, Prisma } from '@prisma/client';

const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

// ============================================================================
// CONSTANTES
// ============================================================================
const TOLERANCE_PERCENT = 5; // Tolerancia de 5% para considerar valores "iguales"
const TOLERANCE_ABSOLUTE_KM = 0.5; // Tolerancia absoluta para km pequeños
const TOLERANCE_ABSOLUTE_SECONDS = 60; // Tolerancia absoluta para duración

// ============================================================================
// INTERFACES
// ============================================================================
interface KPIMetrics {
    km_total: number;
    driving_hours: number;
    driving_hours_seconds: number;
    average_speed: number;
    rotativo_on_seconds: number;
    rotativo_on_percentage: number;
    emergency_departures: number;
    stability_critical: number;
    stability_moderate: number;
    stability_light: number;
    stability_total: number;
    states_clave0_seconds: number;
    states_clave1_seconds: number;
    states_clave2_seconds: number;
    states_clave3_seconds: number;
    states_clave5_seconds: number;
    time_outside_station_seconds: number;
}

interface DailySummaryMetrics {
    totalDistanceKm: number;
    totalDurationSeconds: number;
    avgSpeed: number;
    maxSpeed: number;
    totalEvents: number;
    severity_grave: number;
    severity_moderada: number;
    severity_leve: number;
}

interface ConsistencyResult {
    metric: string;
    kpisValue: number;
    dailySummaryValue: number;
    difference: number;
    percentDiff: number;
    status: 'OK' | 'WARNING' | 'ERROR';
    notes: string;
}

interface SessionMetrics {
    sessionId: string;
    vehicleId: string;
    date: string;
    distanceKm: number;
    durationSeconds: number;
    eventsCount: number;
}

// ============================================================================
// FUNCIONES DE CÁLCULO (MISMA LÓGICA QUE BACKEND)
// ============================================================================

function haversineDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Radio de la Tierra en km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function formatDuration(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return `${h}h ${m}m ${s}s`;
}

function formatPercent(value: number): string {
    return `${value.toFixed(2)}%`;
}

// ============================================================================
// FUNCIONES DE CONSULTA
// ============================================================================

async function getOrganization(): Promise<{ id: string; name: string } | null> {
    const org = await prisma.organization.findFirst({
        select: { id: true, name: true }
    });
    return org;
}

async function getSessions(params: {
    organizationId: string;
    vehicleIds?: string[];
    dateFrom: Date;
    dateTo: Date;
}): Promise<SessionMetrics[]> {
    const { organizationId, vehicleIds, dateFrom, dateTo } = params;

    // Usar query raw para evitar problemas de schema
    let query = `
        SELECT 
            id, 
            "vehicleId", 
            "startTime", 
            "endTime",
            matcheddistance
        FROM "Session"
        WHERE "organizationId" = $1
        AND "startTime" >= $2
        AND "startTime" < $3
    `;
    
    const queryParams: any[] = [organizationId, dateFrom, dateTo];
    
    if (vehicleIds && vehicleIds.length > 0) {
        query += ` AND "vehicleId" = ANY($4::text[])`;
        queryParams.push(vehicleIds);
    }

    const sessions = await prisma.$queryRawUnsafe<Array<{
        id: string;
        vehicleId: string;
        startTime: Date;
        endTime: Date | null;
        matcheddistance: number | null;
    }>>(query, ...queryParams);

    return sessions.map(s => ({
        sessionId: s.id,
        vehicleId: s.vehicleId,
        date: s.startTime.toISOString().split('T')[0],
        distanceKm: s.matcheddistance ? s.matcheddistance / 1000 : 0,
        durationSeconds: s.endTime ? Math.floor((s.endTime.getTime() - s.startTime.getTime()) / 1000) : 0,
        eventsCount: 0
    }));
}

async function calculateKPIStyleMetrics(params: {
    organizationId: string;
    sessionIds: string[];
    dateFrom: Date;
    dateTo: Date;
}): Promise<KPIMetrics> {
    const { organizationId, sessionIds, dateFrom, dateTo } = params;

    // 1. Calcular distancia desde GPS con smoothing (lógica KPIs)
    let totalDistanceKm = 0;
    let movingSeconds = 0;

    const MOVING_THRESHOLD_KMH = 2;
    const MAX_REASONABLE_SPEED_KMH = 160;
    const MAX_POINT_GAP_SECONDS = 90;

    for (const sessionId of sessionIds) {
        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' },
            select: {
                latitude: true,
                longitude: true,
                timestamp: true,
                speed: true,
                satellites: true
            },
            take: 10000
        });

        let previousPoint: typeof gpsPoints[0] | null = null;

        for (const point of gpsPoints) {
            // Validar coordenadas (Madrid/España)
            const coordsValid = point.latitude >= 40.15 && point.latitude <= 40.80 &&
                point.longitude >= -4.10 && point.longitude <= -3.30 &&
                point.latitude !== 0 && point.longitude !== 0;

            const satellitesCount = typeof point.satellites === 'number' ? point.satellites : null;
            const satellitesValid = satellitesCount === null || satellitesCount >= 4;
            const speedValid = !point.speed || point.speed <= MAX_REASONABLE_SPEED_KMH;

            if (!coordsValid || !satellitesValid || !speedValid) {
                continue;
            }

            if (previousPoint) {
                const segmentKm = haversineDistanceKm(
                    previousPoint.latitude, previousPoint.longitude,
                    point.latitude, point.longitude
                );

                const deltaSeconds = Math.min(
                    MAX_POINT_GAP_SECONDS,
                    Math.max(0, Math.floor((point.timestamp.getTime() - previousPoint.timestamp.getTime()) / 1000))
                );

                // Filtrar saltos imposibles
                if (segmentKm <= 10) {
                    totalDistanceKm += segmentKm;

                    if (deltaSeconds > 0) {
                        const segmentSpeed = segmentKm / (deltaSeconds / 3600);
                        if (Number.isFinite(segmentSpeed) && segmentSpeed >= MOVING_THRESHOLD_KMH) {
                            movingSeconds += deltaSeconds;
                        }
                    }
                }
            }

            previousPoint = point;
        }
    }

    // 2. Obtener estados operacionales
    const stateSegments = await prisma.operationalStateSegment.findMany({
        where: {
            sessionId: { in: sessionIds }
        },
        select: {
            clave: true,
            startTime: true,
            endTime: true
        }
    });

    const durations: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };

    for (const seg of stateSegments) {
        const segStart = Math.max(seg.startTime.getTime(), dateFrom.getTime());
        const segEnd = Math.min(seg.endTime?.getTime() || Date.now(), dateTo.getTime());
        const duration = Math.max(0, (segEnd - segStart) / 1000);

        if (seg.clave in durations) {
            durations[seg.clave] += duration;
        }
    }

    const timeOutsideStation = durations[2] + durations[3] + durations[5];
    const movementTime = durations[2] + durations[5]; // Claves en movimiento

    // 3. Obtener eventos de estabilidad
    const events = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds },
            timestamp: {
                gte: dateFrom,
                lt: dateTo
            }
        },
        select: {
            severity: true,
            details: true
        }
    });

    let critical = 0, moderate = 0, light = 0;

    for (const event of events) {
        const si = (event.details as any)?.si;
        const severity = event.severity?.toLowerCase() || '';

        if (severity.includes('cri') || severity.includes('grav') || (si !== null && si < 0.20)) {
            critical++;
        } else if (severity.includes('mod') || (si !== null && si >= 0.20 && si < 0.35)) {
            moderate++;
        } else {
            light++;
        }
    }

    // 4. Obtener rotativo
    const rotativoMeasurements = await prisma.rotativoMeasurement.findMany({
        where: {
            sessionId: { in: sessionIds },
            state: { in: ['1', '2'] } // Solo estados ON
        }
    });

    const rotativoSeconds = rotativoMeasurements.length * 15; // Cada muestra = 15 segundos
    const rotativoPercentage = timeOutsideStation > 0
        ? Math.min(100, (rotativoSeconds / timeOutsideStation) * 100)
        : 0;

    // 5. Calcular salidas de emergencia (transiciones a clave 2)
    const sortedSegments = stateSegments.sort((a: { startTime: Date }, b: { startTime: Date }) => a.startTime.getTime() - b.startTime.getTime());
    let emergencyDepartures = 0;
    let previousClave: number | null = null;

    for (const seg of sortedSegments) {
        if (previousClave !== null && previousClave !== 2 && seg.clave === 2) {
            emergencyDepartures++;
        }
        previousClave = seg.clave;
    }

    // 6. Velocidad promedio (KPIs usa movementTime, no totalDuration)
    const averageSpeed = movementTime > 0 && totalDistanceKm > 0
        ? totalDistanceKm / (movementTime / 3600)
        : 0;

    return {
        km_total: Math.round(totalDistanceKm * 100) / 100,
        driving_hours: Math.round((timeOutsideStation / 3600) * 10) / 10,
        driving_hours_seconds: Math.round(timeOutsideStation),
        average_speed: Math.round(averageSpeed * 10) / 10,
        rotativo_on_seconds: rotativoSeconds,
        rotativo_on_percentage: Math.round(rotativoPercentage * 10) / 10,
        emergency_departures: emergencyDepartures,
        stability_critical: critical,
        stability_moderate: moderate,
        stability_light: light,
        stability_total: critical + moderate + light,
        states_clave0_seconds: Math.round(durations[0]),
        states_clave1_seconds: Math.round(durations[1]),
        states_clave2_seconds: Math.round(durations[2]),
        states_clave3_seconds: Math.round(durations[3]),
        states_clave5_seconds: Math.round(durations[5]),
        time_outside_station_seconds: Math.round(timeOutsideStation)
    };
}

async function calculateDailySummaryStyleMetrics(params: {
    organizationId: string;
    sessionIds: string[];
    sessions: any[];
}): Promise<DailySummaryMetrics> {
    const { sessionIds, sessions } = params;

    let totalDistanceKm = 0;
    let totalDurationSeconds = 0;
    let maxSpeed = 0;

    // Calcular distancia (daily-summary prioriza matcheddistance)
    for (const session of sessions) {
        if (session.matcheddistance !== null && session.matcheddistance !== undefined) {
            totalDistanceKm += session.matcheddistance / 1000;
        } else {
            // Fallback: calcular desde GPS SIN smoothing (lógica daily-summary)
            const gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: session.id },
                orderBy: { timestamp: 'asc' },
                select: {
                    latitude: true,
                    longitude: true
                },
                take: 10000
            });

            for (let i = 1; i < gpsPoints.length; i++) {
                const prev = gpsPoints[i - 1];
                const curr = gpsPoints[i];

                // Validación simple de daily-summary
                if (prev.latitude === 0 && prev.longitude === 0) continue;
                if (curr.latitude === 0 && curr.longitude === 0) continue;
                if (prev.latitude < 35 || prev.latitude > 45) continue;
                if (curr.latitude < 35 || curr.latitude > 45) continue;

                const distance = haversineDistanceKm(
                    prev.latitude, prev.longitude,
                    curr.latitude, curr.longitude
                );

                if (distance <= 10) {
                    totalDistanceKm += distance;
                }
            }
        }

        // Duración = endTime - startTime (lógica daily-summary)
        if (session.endTime) {
            totalDurationSeconds += Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000);
        }
    }

    // Obtener velocidad máxima
    for (const sessionId of sessionIds) {
        const speedData = await prisma.gpsMeasurement.findMany({
            where: { sessionId },
            select: { speed: true },
            take: 10000
        });

        const validSpeeds = speedData
            .map(m => m.speed)
            .filter((s): s is number => s !== null && s !== undefined);

        if (validSpeeds.length > 0) {
            const sessionMax = Math.max(...validSpeeds) * 3.6; // m/s a km/h
            maxSpeed = Math.max(maxSpeed, sessionMax);
        }
    }

    // Obtener eventos
    const events = await prisma.stability_events.findMany({
        where: { session_id: { in: sessionIds } },
        select: {
            severity: true,
            details: true
        }
    });

    let grave = 0, moderada = 0, leve = 0;

    for (const event of events) {
        const severity = event.severity?.toUpperCase() || '';
        const si = (event.details as any)?.si;

        if (!severity || severity === 'NULL') {
            if (si !== null && si !== undefined) {
                if (si < 0.20) grave++;
                else if (si < 0.35) moderada++;
                else leve++;
            } else {
                leve++;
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

    // avgSpeed (daily-summary usa totalDurationSeconds)
    const avgSpeed = totalDurationSeconds > 0
        ? totalDistanceKm / (totalDurationSeconds / 3600)
        : 0;

    return {
        totalDistanceKm: Math.round(totalDistanceKm * 100) / 100,
        totalDurationSeconds: Math.round(totalDurationSeconds),
        avgSpeed: Math.round(avgSpeed * 100) / 100,
        maxSpeed: Math.round(maxSpeed * 100) / 100,
        totalEvents: grave + moderada + leve,
        severity_grave: grave,
        severity_moderada: moderada,
        severity_leve: leve
    };
}

// ============================================================================
// FUNCIÓN DE COMPARACIÓN
// ============================================================================

function compareMetrics(
    kpi: KPIMetrics,
    daily: DailySummaryMetrics
): ConsistencyResult[] {
    const results: ConsistencyResult[] = [];

    function compare(
        metric: string,
        kpisValue: number,
        dailyValue: number,
        tolerancePercent: number = TOLERANCE_PERCENT,
        toleranceAbsolute: number = 0,
        notes: string = ''
    ): ConsistencyResult {
        const difference = Math.abs(kpisValue - dailyValue);
        const percentDiff = dailyValue !== 0
            ? (difference / dailyValue) * 100
            : (kpisValue !== 0 ? 100 : 0);

        let status: 'OK' | 'WARNING' | 'ERROR' = 'OK';

        if (difference > toleranceAbsolute && percentDiff > tolerancePercent) {
            if (percentDiff > tolerancePercent * 2) {
                status = 'ERROR';
            } else {
                status = 'WARNING';
            }
        }

        return {
            metric,
            kpisValue: Math.round(kpisValue * 100) / 100,
            dailySummaryValue: Math.round(dailyValue * 100) / 100,
            difference: Math.round(difference * 100) / 100,
            percentDiff: Math.round(percentDiff * 100) / 100,
            status,
            notes
        };
    }

    // Comparar distancia
    results.push(compare(
        'Distancia (km)',
        kpi.km_total,
        daily.totalDistanceKm,
        TOLERANCE_PERCENT,
        TOLERANCE_ABSOLUTE_KM,
        'KPIs: GPS con smoothing | Daily: matchedDistance o GPS sin smoothing'
    ));

    // Comparar duración
    results.push(compare(
        'Duración (segundos)',
        kpi.driving_hours_seconds,
        daily.totalDurationSeconds,
        TOLERANCE_PERCENT,
        TOLERANCE_ABSOLUTE_SECONDS,
        'KPIs: tiempo fuera de parque (claves 2+3+5) | Daily: endTime - startTime'
    ));

    // Comparar velocidad promedio
    results.push(compare(
        'Velocidad Promedio (km/h)',
        kpi.average_speed,
        daily.avgSpeed,
        TOLERANCE_PERCENT * 2, // Más tolerancia porque depende de duración
        5, // 5 km/h absoluto
        'KPIs: km / movementTime | Daily: km / totalDuration'
    ));

    // Comparar total de eventos
    results.push(compare(
        'Total Eventos Estabilidad',
        kpi.stability_total,
        daily.totalEvents,
        1, // Muy estricto para conteos
        0,
        'Deben ser idénticos'
    ));

    // Comparar eventos críticos
    results.push(compare(
        'Eventos Críticos/Graves',
        kpi.stability_critical,
        daily.severity_grave,
        1,
        0,
        'Posible diferencia en clasificación SI vs severity string'
    ));

    // Comparar eventos moderados
    results.push(compare(
        'Eventos Moderados',
        kpi.stability_moderate,
        daily.severity_moderada,
        1,
        0,
        'Posible diferencia en clasificación SI vs severity string'
    ));

    // Comparar eventos leves
    results.push(compare(
        'Eventos Leves',
        kpi.stability_light,
        daily.severity_leve,
        1,
        0,
        'Posible diferencia en clasificación SI vs severity string'
    ));

    return results;
}

// ============================================================================
// FUNCIÓN PRINCIPAL
// ============================================================================

async function runConsistencyCheck() {
    logger.info('═'.repeat(80));
    logger.info('VERIFICACIÓN DE CONSISTENCIA: KPIs vs Daily Summary');
    logger.info('═'.repeat(80));
    logger.info('');

    try {
        // 1. Obtener organización
        const org = await getOrganization();
        if (!org) {
            logger.error('❌ No se encontró ninguna organización');
            return;
        }
        logger.info(`📍 Organización: ${org.name} (${org.id})`);

        // 2. Definir rango de fechas (últimos 90 días para encontrar datos)
        const dateTo = new Date();
        dateTo.setHours(23, 59, 59, 999);
        const dateFrom = new Date(dateTo);
        dateFrom.setDate(dateFrom.getDate() - 90);
        dateFrom.setHours(0, 0, 0, 0);

        logger.info(`📅 Rango: ${dateFrom.toISOString().split('T')[0]} a ${dateTo.toISOString().split('T')[0]}`);
        logger.info('');

        // 3. Obtener sesiones usando query raw para evitar problemas de schema
        const sessionsRaw = await prisma.$queryRaw<Array<{
            id: string;
            vehicleId: string;
            startTime: Date;
            endTime: Date | null;
            matcheddistance: number | null;
        }>>`
            SELECT 
                id, 
                "vehicleId", 
                "startTime", 
                "endTime",
                matcheddistance
            FROM "Session"
            WHERE "organizationId" = ${org.id}
            AND "startTime" >= ${dateFrom}
            AND "startTime" < ${dateTo}
        `;

        if (sessionsRaw.length === 0) {
            logger.info('⚠️ No hay sesiones en el rango de fechas especificado');
            return;
        }

        logger.info(`📊 Sesiones encontradas: ${sessionsRaw.length}`);
        const sessionIds = sessionsRaw.map(s => s.id);

        // 4. Calcular métricas estilo KPIs
        logger.info('\n🔄 Calculando métricas estilo KPIs...');
        const kpiMetrics = await calculateKPIStyleMetrics({
            organizationId: org.id,
            sessionIds,
            dateFrom,
            dateTo
        });

        // 5. Calcular métricas estilo Daily-Summary
        logger.info('🔄 Calculando métricas estilo Daily-Summary...');
        const dailyMetrics = await calculateDailySummaryStyleMetrics({
            organizationId: org.id,
            sessionIds,
            sessions: sessionsRaw
        });

        // 6. Comparar métricas
        logger.info('\n' + '─'.repeat(80));
        logger.info('RESULTADOS DE COMPARACIÓN');
        logger.info('─'.repeat(80));

        const results = compareMetrics(kpiMetrics, dailyMetrics);

        // Mostrar resultados
        const statusIcons = {
            'OK': '✅',
            'WARNING': '⚠️',
            'ERROR': '❌'
        };

        for (const result of results) {
            logger.info(`\n${statusIcons[result.status]} ${result.metric}`);
            logger.info(`   KPIs:          ${result.kpisValue}`);
            logger.info(`   Daily-Summary: ${result.dailySummaryValue}`);
            logger.info(`   Diferencia:    ${result.difference} (${result.percentDiff}%)`);
            if (result.notes) {
                logger.info(`   📝 ${result.notes}`);
            }
        }

        // 7. Resumen
        logger.info('\n' + '═'.repeat(80));
        logger.info('RESUMEN');
        logger.info('═'.repeat(80));

        const okCount = results.filter(r => r.status === 'OK').length;
        const warningCount = results.filter(r => r.status === 'WARNING').length;
        const errorCount = results.filter(r => r.status === 'ERROR').length;

        logger.info(`✅ OK:       ${okCount}`);
        logger.info(`⚠️ WARNING:  ${warningCount}`);
        logger.info(`❌ ERROR:    ${errorCount}`);

        // 8. Mostrar detalles de métricas KPI
        logger.info('\n' + '─'.repeat(80));
        logger.info('DETALLE MÉTRICAS KPIs');
        logger.info('─'.repeat(80));
        logger.info(`  km_total:                    ${kpiMetrics.km_total} km`);
        logger.info(`  driving_hours:               ${kpiMetrics.driving_hours} h (${formatDuration(kpiMetrics.driving_hours_seconds)})`);
        logger.info(`  average_speed:               ${kpiMetrics.average_speed} km/h`);
        logger.info(`  rotativo_on_seconds:         ${kpiMetrics.rotativo_on_seconds} s (${formatDuration(kpiMetrics.rotativo_on_seconds)})`);
        logger.info(`  rotativo_on_percentage:      ${kpiMetrics.rotativo_on_percentage}%`);
        logger.info(`  emergency_departures:        ${kpiMetrics.emergency_departures}`);
        logger.info(`  stability_total:             ${kpiMetrics.stability_total} (C:${kpiMetrics.stability_critical}, M:${kpiMetrics.stability_moderate}, L:${kpiMetrics.stability_light})`);
        logger.info(`  states_clave0 (Taller):      ${formatDuration(kpiMetrics.states_clave0_seconds)}`);
        logger.info(`  states_clave1 (Parque):      ${formatDuration(kpiMetrics.states_clave1_seconds)}`);
        logger.info(`  states_clave2 (Emergencia):  ${formatDuration(kpiMetrics.states_clave2_seconds)}`);
        logger.info(`  states_clave3 (Siniestro):   ${formatDuration(kpiMetrics.states_clave3_seconds)}`);
        logger.info(`  states_clave5 (Sin Rotat.):  ${formatDuration(kpiMetrics.states_clave5_seconds)}`);
        logger.info(`  time_outside_station:        ${formatDuration(kpiMetrics.time_outside_station_seconds)}`);

        // 9. Mostrar detalles de métricas Daily-Summary
        logger.info('\n' + '─'.repeat(80));
        logger.info('DETALLE MÉTRICAS DAILY-SUMMARY');
        logger.info('─'.repeat(80));
        logger.info(`  totalDistanceKm:             ${dailyMetrics.totalDistanceKm} km`);
        logger.info(`  totalDurationSeconds:        ${dailyMetrics.totalDurationSeconds} s (${formatDuration(dailyMetrics.totalDurationSeconds)})`);
        logger.info(`  avgSpeed:                    ${dailyMetrics.avgSpeed} km/h`);
        logger.info(`  maxSpeed:                    ${dailyMetrics.maxSpeed} km/h`);
        logger.info(`  totalEvents:                 ${dailyMetrics.totalEvents}`);
        logger.info(`  severity:                    G:${dailyMetrics.severity_grave}, M:${dailyMetrics.severity_moderada}, L:${dailyMetrics.severity_leve}`);

        // 10. Identificar problemas principales
        if (errorCount > 0 || warningCount > 0) {
            logger.info('\n' + '═'.repeat(80));
            logger.info('🔧 PROBLEMAS IDENTIFICADOS Y SOLUCIONES');
            logger.info('═'.repeat(80));

            const distanceResult = results.find(r => r.metric === 'Distancia (km)');
            if (distanceResult && distanceResult.status !== 'OK') {
                logger.info('\n❌ INCONSISTENCIA EN DISTANCIA:');
                logger.info('   Causa: KPIs usa GPS con smoothing, Daily-Summary prioriza matchedDistance');
                logger.info('   Solución: Unificar cálculo de distancia usando la misma fuente');
            }

            const durationResult = results.find(r => r.metric === 'Duración (segundos)');
            if (durationResult && durationResult.status !== 'OK') {
                logger.info('\n❌ INCONSISTENCIA EN DURACIÓN:');
                logger.info('   Causa: KPIs usa tiempo fuera de parque (claves 2+3+5), Daily-Summary usa endTime - startTime');
                logger.info('   Solución: Definir qué significa "tiempo de operación" y usar la misma definición');
            }

            const speedResult = results.find(r => r.metric === 'Velocidad Promedio (km/h)');
            if (speedResult && speedResult.status !== 'OK') {
                logger.info('\n❌ INCONSISTENCIA EN VELOCIDAD PROMEDIO:');
                logger.info('   Causa: Derivada de diferencias en distancia y duración');
                logger.info('   Solución: Unificar cálculos de distancia y duración');
            }

            const eventsResult = results.find(r => r.metric === 'Total Eventos Estabilidad');
            if (eventsResult && eventsResult.status !== 'OK') {
                logger.info('\n❌ INCONSISTENCIA EN EVENTOS:');
                logger.info('   Causa: Diferente lógica de clasificación por severidad');
                logger.info('   Solución: Centralizar clasificación de severidad en un servicio único');
            }
        }

        logger.info('\n' + '═'.repeat(80));
        logger.info('FIN DE VERIFICACIÓN');
        logger.info('═'.repeat(80));

    } catch (error: any) {
        logger.error('❌ Error en verificación:', error.message);
        logger.error(error.stack);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
runConsistencyCheck().catch(logger.error);

