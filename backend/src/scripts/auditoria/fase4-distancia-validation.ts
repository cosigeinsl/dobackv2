/**
 * 🔍 FASE 4 - AUDITORÍA DE DISTANCIA
 * 
 * ⚠️ REGLAS OBLIGATORIAS:
 * 1. NO usar ninguna distancia previa (matchedDistance, KPIs, endpoints, informes)
 * 2. Recalcular TODO desde cero usando Haversine unificada
 * 3. Aplicar estrictamente filtros de FASE 1:
 *    - Rebotes >160 km/h → DESCARTAR
 *    - Saltos >10 km → DESCARTAR
 *    - Satélites <4 (si existe) → DESCARTAR
 *    - Coordenadas fuera de Madrid → DESCARTAR
 *    - Intervalos >10 minutos → cortar cálculo
 * 4. NO corregir FASE 2, solo auditar y documentar
 * 5. Resultado es diagnóstico, no oficial
 * 
 * IMPORTANTE: Esta auditoría se realiza sobre segmentos con fallos conocidos (FASE 2)
 * - ~580 segmentos clave 3 mal clasificados
 * - 129 sesiones con tiempo muerto
 * - 13 micro segmentos clave 2 inválidos
 */

import { PrismaClient } from '@prisma/client';
import { mkdirSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

// Logger simple para scripts
const logger = {
    info: (msg: string, meta?: any) => console.log(`[INFO] ${msg}`, meta || ''),
    warn: (msg: string, meta?: any) => console.warn(`[WARN] ${msg}`, meta || ''),
    error: (msg: string, meta?: any) => console.error(`[ERROR] ${msg}`, meta || '')
};

interface DistanceReport {
    summary: {
        totalChecked: number;
        totalDistanceKm: number;
        totalValidPoints: number;
        totalDiscardedPoints: number;
        sessionsChecked: string[];
    };
    sessions: Array<{
        sessionId: string;
        sessionNumber: number;
        vehicleIdentifier: string;
        startTime: Date;
        endTime: Date;
        distanceKm: number;
        validPoints: number;
        discardedPoints: number;
        reasons: {
            fueraMadrid: number;
            saltoExcesivo: number;
            reboteGPS: number;
            satelitesInsuficientes: number;
            intervaloExcesivo: number;
            coordenadasInvalidas: number;
        };
        gaps: Array<{
            start: Date;
            end: Date;
            durationSeconds: number;
        }>;
    }>;
    patterns: {
        byVehicle: Record<string, {
            totalDistance: number;
            totalRebotes: number;
            totalSaltos: number;
            sessions: number;
        }>;
        byDay: Record<string, {
            totalDistance: number;
            totalRebotes: number;
            totalSaltos: number;
            sessions: number;
        }>;
    };
    metadata: {
        fechaEjecucion: string;
        version: string;
        ambito: string;
        notaImportante: string;
    };
}

// ============================================================================
// FUNCIÓN HAVERSINE UNIFICADA
// ============================================================================

const EARTH_RADIUS_KM = 6371;

function toRadians(degrees: number): number {
    return degrees * (Math.PI / 180);
}

function haversineDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
): number {
    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);

    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return EARTH_RADIUS_KM * c * 1000; // Convertir a metros
}

// ============================================================================
// FILTROS DE FASE 1 (OBLIGATORIOS)
// ============================================================================

const MADRID_BOUNDS = {
    latMin: 40.15,
    latMax: 40.80,
    lonMin: -4.10,
    lonMax: -3.30
};

const MAX_JUMP_KM = 10;
const MAX_SPEED_KMH = 160; // Rebotes GPS
const MIN_SATELLITES = 4;
const MAX_INTERVAL_SECONDS = 600; // 10 minutos

function isInMadrid(lat: number, lon: number): boolean {
    return lat >= MADRID_BOUNDS.latMin && lat <= MADRID_BOUNDS.latMax &&
           lon >= MADRID_BOUNDS.lonMin && lon <= MADRID_BOUNDS.lonMax;
}

function isValidCoordinates(lat: number, lon: number): boolean {
    return lat !== 0 && lon !== 0 && 
           !isNaN(lat) && !isNaN(lon) &&
           isFinite(lat) && isFinite(lon);
}

// ============================================================================
// CÁLCULO DE DISTANCIA DESDE CERO
// ============================================================================

interface GPSPoint {
    timestamp: Date;
    latitude: number;
    longitude: number;
    speed: number | null;
    satellites: number | null;
}

function calculateDistanceFromScratch(
    points: GPSPoint[]
): {
    distanceKm: number;
    validPoints: number;
    discardedPoints: number;
    reasons: {
        fueraMadrid: number;
        saltoExcesivo: number;
        reboteGPS: number;
        satelitesInsuficientes: number;
        intervaloExcesivo: number;
        coordenadasInvalidas: number;
    };
    gaps: Array<{
        start: Date;
        end: Date;
        durationSeconds: number;
    }>;
} {
    let distanceKm = 0;
    let validPoints = 0;
    let discardedPoints = 0;
    const reasons = {
        fueraMadrid: 0,
        saltoExcesivo: 0,
        reboteGPS: 0,
        satelitesInsuficientes: 0,
        intervaloExcesivo: 0,
        coordenadasInvalidas: 0
    };
    const gaps: Array<{ start: Date; end: Date; durationSeconds: number }> = [];

    let ultimoPuntoValido: GPSPoint | null = null;

    for (let i = 0; i < points.length; i++) {
        const punto = points[i];

        // 1. Validar coordenadas básicas
        if (!isValidCoordinates(punto.latitude, punto.longitude)) {
            discardedPoints++;
            reasons.coordenadasInvalidas++;
            continue;
        }

        // 2. Validar satélites (si existe medición)
        if (punto.satellites !== null && punto.satellites !== undefined) {
            if (punto.satellites < MIN_SATELLITES) {
                discardedPoints++;
                reasons.satelitesInsuficientes++;
                continue;
            }
        }

        // 3. Validar filtro geográfico (Madrid)
        if (!isInMadrid(punto.latitude, punto.longitude)) {
            discardedPoints++;
            reasons.fueraMadrid++;
            continue;
        }

        // 4. Validar intervalo temporal (si hay punto anterior)
        if (ultimoPuntoValido) {
            const intervalo = (punto.timestamp.getTime() - ultimoPuntoValido.timestamp.getTime()) / 1000;
            
            if (intervalo > MAX_INTERVAL_SECONDS) {
                // Gap detectado - NO interpolar, cortar cálculo
                gaps.push({
                    start: ultimoPuntoValido.timestamp,
                    end: punto.timestamp,
                    durationSeconds: intervalo
                });
                discardedPoints++;
                reasons.intervaloExcesivo++;
                // Reiniciar último punto válido (corte en el cálculo)
                ultimoPuntoValido = null;
                continue;
            }
        }

        // 5. Validar salto GPS (si hay punto anterior)
        if (ultimoPuntoValido) {
            const distancia = haversineDistance(
                ultimoPuntoValido.latitude,
                ultimoPuntoValido.longitude,
                punto.latitude,
                punto.longitude
            ) / 1000; // km

            if (distancia > MAX_JUMP_KM) {
                discardedPoints++;
                reasons.saltoExcesivo++;
                continue;
            }

            // 6. Validar rebote GPS (velocidad > 160 km/h)
            if (punto.speed !== null && punto.speed !== undefined) {
                const velocidadKmh = punto.speed * 3.6; // m/s → km/h
                if (velocidadKmh > MAX_SPEED_KMH) {
                    discardedPoints++;
                    reasons.reboteGPS++;
                    continue;
                }
            }

            // 7. Calcular distancia (solo si pasa todos los filtros)
            distanceKm += distancia;
        }

        // Punto válido
        validPoints++;
        ultimoPuntoValido = punto;
    }

    return {
        distanceKm,
        validPoints,
        discardedPoints,
        reasons,
        gaps
    };
}

// ============================================================================
// FUNCIÓN PRINCIPAL DE AUDITORÍA
// ============================================================================

async function auditFase4Distancia(
    vehicleIdentifiers: string[],
    startDate: Date,
    endDate: Date
): Promise<DistanceReport> {
    logger.info('🔍 Iniciando FASE 4 - Auditoría de Distancia', {
        vehiculos: vehicleIdentifiers,
        periodo: `${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
        nota: '⚠️ Esta auditoría recalcula TODO desde cero, NO usa distancias previas'
    });

    const report: DistanceReport = {
        summary: {
            totalChecked: 0,
            totalDistanceKm: 0,
            totalValidPoints: 0,
            totalDiscardedPoints: 0,
            sessionsChecked: []
        },
        sessions: [],
        patterns: {
            byVehicle: {},
            byDay: {}
        },
        metadata: {
            fechaEjecucion: new Date().toISOString(),
            version: '2.1',
            ambito: `vehiculos: ${vehicleIdentifiers.join(',')} | periodo: ${startDate.toISOString().split('T')[0]} a ${endDate.toISOString().split('T')[0]}`,
            notaImportante: '⚠️ Esta auditoría recalcula TODO desde cero usando Haversine. NO usa matchedDistance, KPIs, endpoints ni informes previos. Resultado es diagnóstico, no oficial. Se aplican filtros estrictos de FASE 1: rebotes >160 km/h, saltos >10 km, satélites <4, fuera de Madrid, intervalos >10 min.'
        }
    };

    // Obtener vehículos
    const vehicles = await prisma.vehicle.findMany({
        where: {
            identifier: { in: vehicleIdentifiers }
        },
        select: { id: true, identifier: true, name: true }
    });

    if (vehicles.length === 0) {
        logger.error('❌ No se encontraron vehículos con los identificadores especificados');
        return report;
    }

    logger.info(`✅ Encontrados ${vehicles.length} vehículos: ${vehicles.map(v => v.identifier).join(', ')}`);

    // Obtener sesiones en el período
    const sessions = await prisma.session.findMany({
        where: {
            vehicleId: { in: vehicles.map(v => v.id) },
            startTime: { gte: startDate, lte: endDate }
        },
        select: {
            id: true,
            sessionNumber: true,
            startTime: true,
            endTime: true,
            Vehicle: {
                select: { identifier: true, name: true }
            }
        },
        orderBy: { startTime: 'asc' }
    });

    logger.info(`✅ Encontradas ${sessions.length} sesiones en el período`);

    report.summary.sessionsChecked = sessions.map(s => s.id);
    report.summary.totalChecked = sessions.length;

    // Validar cada sesión
    for (const session of sessions) {
        logger.info(`🔍 Calculando distancia de sesión ${session.sessionNumber} (${session.Vehicle.identifier})`);

        try {
            // Obtener TODOS los puntos GPS de la sesión (sin filtros previos)
            const gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: session.id },
                orderBy: { timestamp: 'asc' },
                select: {
                    timestamp: true,
                    latitude: true,
                    longitude: true,
                    speed: true,
                    satellites: true
                }
            });

            if (gpsPoints.length === 0) {
                logger.warn(`⚠️ Sesión ${session.sessionNumber} sin puntos GPS`);
                report.sessions.push({
                    sessionId: session.id,
                    sessionNumber: session.sessionNumber,
                    vehicleIdentifier: session.Vehicle.identifier,
                    startTime: session.startTime,
                    endTime: session.endTime,
                    distanceKm: 0,
                    validPoints: 0,
                    discardedPoints: 0,
                    reasons: {
                        fueraMadrid: 0,
                        saltoExcesivo: 0,
                        reboteGPS: 0,
                        satelitesInsuficientes: 0,
                        intervaloExcesivo: 0,
                        coordenadasInvalidas: 0
                    },
                    gaps: []
                });
                continue;
            }

            // Convertir a formato GPSPoint
            const points: GPSPoint[] = gpsPoints.map(p => ({
                timestamp: p.timestamp,
                latitude: p.latitude,
                longitude: p.longitude,
                speed: p.speed,
                satellites: p.satellites
            }));

            // Calcular distancia desde cero
            const resultado = calculateDistanceFromScratch(points);

            // NOTA: No calculamos discrepancias porque NO usamos distancias previas
            // El objetivo es recalcular TODO desde cero
            // Las discrepancias se documentarán en el análisis posterior si es necesario

            // Agregar sesión al reporte
            const sessionReport = {
                sessionId: session.id,
                sessionNumber: session.sessionNumber,
                vehicleIdentifier: session.Vehicle.identifier,
                startTime: session.startTime,
                endTime: session.endTime,
                distanceKm: resultado.distanceKm,
                validPoints: resultado.validPoints,
                discardedPoints: resultado.discardedPoints,
                reasons: resultado.reasons,
                gaps: resultado.gaps
            };

            report.sessions.push(sessionReport);

            // Actualizar resumen
            report.summary.totalDistanceKm += resultado.distanceKm;
            report.summary.totalValidPoints += resultado.validPoints;
            report.summary.totalDiscardedPoints += resultado.discardedPoints;

            // Actualizar patrones por vehículo
            if (!report.patterns.byVehicle[session.Vehicle.identifier]) {
                report.patterns.byVehicle[session.Vehicle.identifier] = {
                    totalDistance: 0,
                    totalRebotes: 0,
                    totalSaltos: 0,
                    sessions: 0
                };
            }
            report.patterns.byVehicle[session.Vehicle.identifier].totalDistance += resultado.distanceKm;
            report.patterns.byVehicle[session.Vehicle.identifier].totalRebotes += resultado.reasons.reboteGPS;
            report.patterns.byVehicle[session.Vehicle.identifier].totalSaltos += resultado.reasons.saltoExcesivo;
            report.patterns.byVehicle[session.Vehicle.identifier].sessions++;

            // Actualizar patrones por día
            const dayKey = session.startTime.toISOString().split('T')[0];
            if (!report.patterns.byDay[dayKey]) {
                report.patterns.byDay[dayKey] = {
                    totalDistance: 0,
                    totalRebotes: 0,
                    totalSaltos: 0,
                    sessions: 0
                };
            }
            report.patterns.byDay[dayKey].totalDistance += resultado.distanceKm;
            report.patterns.byDay[dayKey].totalRebotes += resultado.reasons.reboteGPS;
            report.patterns.byDay[dayKey].totalSaltos += resultado.reasons.saltoExcesivo;
            report.patterns.byDay[dayKey].sessions++;

        } catch (error: any) {
            logger.error(`❌ Error calculando distancia de sesión ${session.id}:`, error);
        }
    }

    logger.info('✅ FASE 4 completada', {
        totalChecked: report.summary.totalChecked,
        totalDistanceKm: report.summary.totalDistanceKm.toFixed(2),
        totalValidPoints: report.summary.totalValidPoints,
        totalDiscardedPoints: report.summary.totalDiscardedPoints
    });

    return report;
}

// Ejecutar si se llama directamente
const isMainModule = import.meta.url === `file://${process.argv[1]}` ||
    import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, '/') || '') ||
    process.argv[1]?.includes('fase4-distancia-validation');

if (isMainModule || process.argv.length > 2) {
    const vehicleIdentifiers = process.argv[2]?.split(',') || ['DOBACK023', 'DOBACK027', 'DOBACK028'];
    const startDateStr = process.argv[3] || '2025-10-01';
    const endDateStr = process.argv[4] || '2025-10-31';

    const startDate = new Date(startDateStr);
    const endDate = new Date(endDateStr);
    endDate.setHours(23, 59, 59, 999);

    auditFase4Distancia(vehicleIdentifiers, startDate, endDate)
        .then(report => {
            // Guardar reporte JSON
            const reportDir = join(__dirname, '../../../../docs/AUDITORIA/reportes');
            mkdirSync(reportDir, { recursive: true });

            const reportPath = join(reportDir, `fase4-distancia-${new Date().toISOString().split('T')[0]}.json`);
            writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');

            logger.info(`✅ Reporte guardado en: ${reportPath}`);

            // Mostrar resumen
            console.log('\n📊 RESUMEN FASE 4 - DISTANCIA:');
            console.log(`⚠️ NOTA: Esta auditoría recalcula TODO desde cero, NO usa distancias previas`);
            console.log(`Total sesiones validadas: ${report.summary.totalChecked}`);
            console.log(`Distancia total calculada: ${report.summary.totalDistanceKm.toFixed(2)} km`);
            console.log(`Puntos válidos: ${report.summary.totalValidPoints}`);
            console.log(`Puntos descartados: ${report.summary.totalDiscardedPoints}`);

            // Sesiones con discrepancias >5%
            const sesionesConDiscrepancias = report.sessions.filter(s => s.discrepancies && s.discrepancies.differencePercent && s.discrepancies.differencePercent > 5);
            if (sesionesConDiscrepancias.length > 0) {
                console.log(`\n⚠️ Sesiones con discrepancias >5%: ${sesionesConDiscrepancias.length}`);
                sesionesConDiscrepancias.slice(0, 10).forEach((s, i) => {
                    console.log(`${i + 1}. Sesión ${s.sessionNumber} (${s.vehicleIdentifier}): ${s.discrepancies?.differencePercent?.toFixed(1)}% diferencia`);
                });
            }

            process.exit(0);
        })
        .catch(error => {
            logger.error('❌ Error en auditoría FASE 4:', error);
            process.exit(1);
        })
        .finally(() => {
            prisma.$disconnect();
        });
}

export { auditFase4Distancia };
export type { DistanceReport };

