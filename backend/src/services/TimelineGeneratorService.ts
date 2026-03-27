/**
 * ⏱️ TimelineGeneratorService - Servicio compartido para generar timeline operativo
 * 
 * Genera timeline unificada desde datos de GPS, rotativo, eventos y geocercas.
 * Reutiliza la lógica del debug pero adaptada para funcionar con datos de BD.
 * 
 * @version 1.0
 * @date 2025-12-15
 */

import { prisma } from '../lib/prisma';
import { Prisma } from '@prisma/client';
import { logger } from '../utils/logger';
import { haversineDistance } from '../utils/geo';
import { processGPSRotativoArrays } from '../services/OperationalKeyCalculator';

// ✅ Constante configurable para gap máximo en JOIN temporal SI
const DEFAULT_MAX_GAP_MS = 2000; // 2 segundos (configurable)

// ✅ Tipos necesarios
interface GeofenceNormalizada {
    id: string;
    name: string;
    tag: string | null;
    centerLat: number;
    centerLon: number;
    radiusMeters: number;
    polygonCoordinates?: Array<Array<[number, number]>>;
}

interface ClaveOperativa {
    clave: number;
    nombre: string;
    startTime: Date;
    endTime: Date;
    duracionSegundos: number;
}

interface GPSPoint {
    timestamp: Date;
    latitude: number | null;
    longitude: number | null;
    speed: number | null;
}

interface RotativoMeasurement {
    timestamp: Date;
    state: string | number;
}

// ✅ Reutilizar funciones del debug
// Nota: Estas funciones están en debug.ts pero no están exportadas
// Por ahora las copiamos aquí, pero idealmente deberían estar en un módulo compartido

function pointInPolygonDebug(lat: number, lon: number, polygon: Array<[number, number]>): boolean {
    // ✅ CORREGIDO: polygon está en formato [lat, lon] (no [lon, lat])
    if (!polygon || polygon.length < 3) return false;
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        const lati = polygon[i][0], loni = polygon[i][1]; // [lat, lon]
        const latj = polygon[j][0], lonj = polygon[j][1]; // [lat, lon]
        // Ray casting: cruza si el punto está entre las latitudes y la línea cruza la longitud del punto
        const intersect = ((lati > lat) !== (latj > lat)) && (lon < (lonj - loni) * (lat - lati) / ((latj - lati) + 1e-12) + loni);
        if (intersect) inside = !inside;
    }
    return inside;
}

function estaDentroGeocercaDebug(geo: GeofenceNormalizada, lat: number, lon: number): boolean {
    if (geo.polygonCoordinates && geo.polygonCoordinates.length > 0) {
        for (const ring of geo.polygonCoordinates) {
            if (pointInPolygonDebug(lat, lon, ring)) {
                return true;
            }
        }
        return false;
    }
    const distancia = haversineDistance(lat, lon, geo.centerLat, geo.centerLon);
    return distancia <= (geo.radiusMeters || 0);
}

function findNearestIdxByTime(timeline: TimelinePoint[], timeMs: number): number | undefined {
    if (timeline.length === 0) return undefined;
    let lo = 0;
    let hi = timeline.length - 1;
    while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (timeline[mid].tMs < timeMs) lo = mid + 1;
        else hi = mid;
    }
    const candidate = lo;
    if (candidate === 0) return 0;
    const prev = candidate - 1;
    return Math.abs(timeline[candidate].tMs - timeMs) < Math.abs(timeline[prev].tMs - timeMs)
        ? candidate
        : prev;
}

/**
 * ✅ NUEVO: Encuentra el último measurement de estabilidad anterior (previous-within-gap)
 * Estrategia: previous (last known value ≤ tMs) - NO nearest (evita mirar al futuro)
 * 
 * @param gpsTimeMs - Timestamp del punto GPS en epoch ms UTC
 * @param measurements - Array de measurements ordenados por timestamp (asc)
 * @param maxGapMs - Gap máximo permitido en milisegundos
 * @returns SI del measurement anterior más cercano, o null si gap > maxGapMs
 */
function findPreviousSIWithinGap(
    gpsTimeMs: number,
    measurements: Array<{ timestamp: Date; si: number }>,
    maxGapMs: number
): number | null {
    if (measurements.length === 0) {
        return null;
    }

    // Búsqueda binaria para encontrar último measurement ≤ gpsTimeMs
    let left = 0;
    let right = measurements.length - 1;
    let bestIdx: number | null = null;

    while (left <= right) {
        const mid = Math.floor((left + right) / 2);
        const measurementTimeMs = measurements[mid].timestamp.getTime();

        if (measurementTimeMs <= gpsTimeMs) {
            // Este measurement es válido (anterior o igual)
            bestIdx = mid;
            left = mid + 1; // Buscar uno más reciente
        } else {
            // Este measurement es futuro, buscar más atrás
            right = mid - 1;
        }
    }

    // Si no encontramos ningún measurement anterior, retornar null
    if (bestIdx === null) {
        return null;
    }

    // Calcular gap
    const measurementTimeMs = measurements[bestIdx].timestamp.getTime();
    const gap = gpsTimeMs - measurementTimeMs;

    // Si gap > maxGapMs, retornar null (NO DATA)
    if (gap > maxGapMs) {
        return null;
    }

    // Retornar SI del measurement anterior más cercano
    return measurements[bestIdx].si;
}

/**
 * ✅ FASE 2: Obtiene segmentos desde operational_state_segments (fuente única Panel/Visor).
 * Si hay segmentos, los usa. Si no, retorna null para hacer fallback a processGPSRotativoArrays.
 */
async function fetchSegmentsFromOperationalStateSegments(
    sessionIds: string[]
): Promise<{
    segmentos: ClaveOperativa[];
    distribucion: Record<number, { cantidad: number; duracionTotal: number }>;
    tiempoTotal: number;
} | null> {
    if (sessionIds.length === 0) return null;

    const rawSegments = await prisma.$queryRaw<Array<{
        sessionId: string;
        clave: number;
        startTime: Date;
        endTime: Date | null;
    }>>(Prisma.sql`
        SELECT oss."sessionId", oss.clave, oss."startTime", oss."endTime"
        FROM operational_state_segments oss
        WHERE oss."sessionId"::text = ANY(${sessionIds}::text[])
        ORDER BY oss."startTime" ASC
    `);

    if (rawSegments.length === 0) return null;

    const CLAVES: Record<number, string> = {
        0: 'TALLER',
        1: 'PARQUE',
        2: 'EMERGENCIA',
        3: 'INCENDIO',
        5: 'REGRESO'
    };

    const segmentos: ClaveOperativa[] = rawSegments.map((seg) => {
        const endTime = seg.endTime || new Date();
        return {
            clave: seg.clave,
            nombre: CLAVES[seg.clave] || `CLAVE_${seg.clave}`,
            startTime: seg.startTime,
            endTime,
            duracionSegundos: Math.round((endTime.getTime() - seg.startTime.getTime()) / 1000)
        };
    });

    const distribucion: Record<number, { cantidad: number; duracionTotal: number }> = {
        0: { cantidad: 0, duracionTotal: 0 },
        1: { cantidad: 0, duracionTotal: 0 },
        2: { cantidad: 0, duracionTotal: 0 },
        3: { cantidad: 0, duracionTotal: 0 },
        5: { cantidad: 0, duracionTotal: 0 }
    };

    let tiempoTotal = 0;
    for (const seg of segmentos) {
        distribucion[seg.clave].cantidad++;
        distribucion[seg.clave].duracionTotal += seg.duracionSegundos;
        tiempoTotal += seg.duracionSegundos;
    }

    logger.info('🔑 FASE 2: Segmentos desde operational_state_segments', {
        totalSegmentos: segmentos.length,
        tiempoTotal: `${Math.round(tiempoTotal / 60)} min`
    });

    return { segmentos, distribucion, tiempoTotal };
}

/**
 * Calcula claves operativas desde datos de GPS y rotativo (adaptada del debug.ts)
 * ✅ FASE 2: Fallback cuando operational_state_segments no tiene datos
 */
async function calcularClavesOperativasFromSessions(
    gpsMediciones: GPSPoint[],
    rotativoMediciones: RotativoMeasurement[],
    geofences: { parques: GeofenceNormalizada[]; talleres: GeofenceNormalizada[] },
    organizationId: string
): Promise<{
    segmentos: ClaveOperativa[];
    distribucion: Record<number, { cantidad: number; duracionTotal: number }>;
    tiempoTotal: number;
}> {
    const CLAVES: Record<number, string> = {
        0: 'TALLER',
        1: 'PARQUE',
        2: 'EMERGENCIA',
        3: 'INCENDIO',
        5: 'REGRESO'
    };

    // Convertir geofences al formato RawGeofence que espera processGPSRotativoArrays
    const geofencesRaw = [
        ...geofences.parques.map(p => ({
            id: p.id,
            name: p.name,
            tag: p.tag || null,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- geometry loaded lazily from DB, initialized to null
            geometry: null as any,
            geometryCenter: { lat: p.centerLat, lon: p.centerLon },
            geometryRadius: p.radiusMeters
        })),
        ...geofences.talleres.map(t => ({
            id: t.id,
            name: t.name,
            tag: t.tag || null,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- geometry loaded lazily from DB, initialized to null
            geometry: null as any,
            geometryCenter: { lat: t.centerLat, lon: t.centerLon },
            geometryRadius: t.radiusMeters
        }))
    ];

    // Cargar geometrías completas desde BD
    if (geofencesRaw.length > 0) {
        try {
            const geofenceIds = geofencesRaw.map(g => g.id);
            const geofencesFromDB = await prisma.$queryRaw<Array<{ id: string; geometry: unknown; geometry_postgis_json: unknown }>>`
                SELECT
                    id,
                    geometry,
                    CASE 
                        WHEN geometry_postgis IS NOT NULL 
                        THEN ST_AsGeoJSON(geometry_postgis)::json 
                        ELSE NULL 
                    END AS geometry_postgis_json
                FROM "Geofence"
                WHERE id = ANY(${geofenceIds})
            `;
            
            for (const g of geofencesRaw) {
                const dbGeofence = geofencesFromDB.find(db => db.id === g.id);
                if (dbGeofence) {
                    g.geometry = dbGeofence.geometry_postgis_json || dbGeofence.geometry || g.geometry;
                }
            }
        } catch (error) {
            logger.warn('No se pudieron cargar geometrías completas de geocercas', { error });
            // Continuar sin geometrías completas, usar solo center/radius
        }
    }

    // Convertir datos al formato esperado por processGPSRotativoArrays
    const gpsPoints = gpsMediciones.map(gps => ({
        timestamp: gps.timestamp,
        latitude: gps.latitude || 0,
        longitude: gps.longitude || 0,
        speed: gps.speed || null
    }));

    const rotativoPoints = rotativoMediciones.map(rot => ({
        timestamp: rot.timestamp,
        state: rot.state
    }));

    // Usar la misma lógica que producción
    const segments = await processGPSRotativoArrays(
        gpsPoints,
        rotativoPoints,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- geofencesRaw shape doesn't match processGPSRotativoArrays GeofenceZone[] exactly
        geofencesRaw as any,
        'timeline-session',
        organizationId
    );

    // Convertir segmentos al formato esperado
    const segmentos: ClaveOperativa[] = segments.map(seg => ({
        clave: seg.clave,
        nombre: CLAVES[seg.clave] || `CLAVE_${seg.clave}`,
        startTime: seg.startTime,
        endTime: seg.endTime,
        duracionSegundos: Math.round((seg.endTime.getTime() - seg.startTime.getTime()) / 1000)
    }));

    // Calcular distribución
    const distribucion: Record<number, { cantidad: number; duracionTotal: number }> = {
        0: { cantidad: 0, duracionTotal: 0 },
        1: { cantidad: 0, duracionTotal: 0 },
        2: { cantidad: 0, duracionTotal: 0 },
        3: { cantidad: 0, duracionTotal: 0 },
        5: { cantidad: 0, duracionTotal: 0 }
    };

    let tiempoTotal = 0;
    for (const seg of segmentos) {
        distribucion[seg.clave].cantidad++;
        distribucion[seg.clave].duracionTotal += seg.duracionSegundos;
        tiempoTotal += seg.duracionSegundos;
    }

    logger.info(`🔑 Claves detectadas:`, {
        totalSegmentos: segmentos.length,
        tiempoTotal: `${Math.round(tiempoTotal / 60)} min`
    });

    return { segmentos, distribucion, tiempoTotal };
}

export interface TimelinePoint {
    idx: number;
    tMs: number;
    timestamp: string;
    lat: number;
    lon: number;
    speedKmh: number | null;
    rotativo: 'ON' | 'OFF' | 'UNKNOWN';
    opKey: 0 | 1 | 2 | 3 | 5;
    inGeofence: boolean;
    geofenceId?: string;
    geofenceName?: string;
    geofenceTag?: string | null;
    geofenceEvent?: {
        type: 'ENTER' | 'EXIT';
        geofenceId: string;
        geofenceName?: string;
    };
    stability?: {
        tipo: string;
        severidad: string;
        si?: number;
    };
    speedViolation?: {
        limite: number;
        exceso: number;
        tipoVia?: string;
    };
    accumulatedTimes?: {
        [key: number]: number;
    };
}

export interface TimelineResult {
    timeline: TimelinePoint[];
    siSeries: Array<{ tMs: number; si: number | null }>; // ✅ NUEVO: Serie temporal SI alineada
    maxGapMsUsed: number; // ✅ NUEVO: Valor real usado para determinar si=null (trazabilidad)
    segments: Array<{
        clave: number;
        nombre: string;
        startTime: string;
        endTime: string;
        duracionSegundos: number;
        startIdx?: number;
        endIdx?: number;
        anchorIdx?: number;
        labelHuman?: string;
    }>;
    stabilityEvents: Array<{
        id: string;
        timestamp: string;
        tipo: string;
        severidad: string;
        si?: number;
        lat: number;
        lon: number;
        anchorIdx?: number;
    }>;
    speedViolations: Array<{
        id: string;
        timestamp: string;
        velocidad: number;
        limite: number;
        exceso: number;
        tipoVia?: string;
        lat: number;
        lon: number;
        anchorIdx?: number;
    }>;
    geofenceEvents: Array<{
        geofenceId: string;
        geofenceName?: string;
        type: 'ENTER' | 'EXIT';
        lat: number;
        lon: number;
        timestamp: string;
        anchorIdx?: number;
    }>;
    geofences: Array<{
        id: string;
        name: string;
        polygon?: Array<[number, number]>;
        color?: string;
        type?: string;
    }>;
    ruta: {
        puntos: Array<{
            lat: number;
            lon: number;
            timestamp: string;
        }>;
        bounds: {
            north: number;
            south: number;
            east: number;
            west: number;
        };
        eventosEstabilidad?: unknown[];
        eventosVelocidad?: unknown[];
        eventosGeocerca?: unknown[];
        geocercas?: unknown[];
    };
}

interface GPSPointInput {
    timestamp: Date;
    latitude: number | null;
    longitude: number | null;
    speed: number | null;
}

interface RotativoPointInput {
    timestamp: Date;
    state: string | number;
}

/** Opciones para filtrar eventos de estabilidad en el timeline */
export interface TimelineOptions {
    /** Severidad mínima: grave (solo graves), moderada (grave+moderada), leve (todos), all (sin filtrar) */
    minSeverity?: 'grave' | 'moderada' | 'leve' | 'all';
}

function filterByMinSeverity<T extends { severidad?: string }>(
    items: T[],
    minSeverity: string
): T[] {
    if (!minSeverity || minSeverity === 'all') return items;
    const sev = minSeverity.toLowerCase();
    if (sev === 'grave') {
        return items.filter((e) => (e.severidad || '').toUpperCase() === 'GRAVE');
    }
    if (sev === 'moderada') {
        return items.filter((e) => {
            const s = (e.severidad || '').toUpperCase();
            return s === 'GRAVE' || s === 'MODERADA';
        });
    }
    return items; // leve: todos
}

/**
 * Genera timeline operativo desde datos de sesiones en BD
 */
export async function generateTimelineFromSessions(
    sessionIds: string[],
    organizationId: string,
    options?: TimelineOptions
): Promise<TimelineResult> {
    try {
        logger.info(`📊 Generando timeline para ${sessionIds.length} sesiones`, { 
        sessionIds, 
        organizationId,
        sessionIdsList: sessionIds.slice(0, 5) // Solo primeros 5 para log
    });

        // 1. Cargar datos GPS
        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: { sessionId: { in: sessionIds } },
            orderBy: { timestamp: 'asc' },
            select: {
                timestamp: true,
                latitude: true,
                longitude: true,
                speed: true
            }
        });

        if (gpsPoints.length === 0) {
            throw new Error('No se encontraron puntos GPS para las sesiones');
        }

    // 2. Cargar datos rotativo
    const rotativoPoints = await prisma.rotativoMeasurement.findMany({
        where: { sessionId: { in: sessionIds } },
        orderBy: { timestamp: 'asc' },
        select: {
            timestamp: true,
            state: true
        }
    });

    // 3. Cargar eventos de estabilidad con campos nuevos de dirección
    const stabilityEventsRaw = await prisma.stability_events.findMany({
        where: {
            session_id: { in: sessionIds }
        },
        orderBy: { timestamp: 'asc' },
        select: {
            id: true,
            session_id: true,
            timestamp: true,
            lat: true,
            lon: true,
            type: true,
            severity: true,
            speed: true,
            rotativoState: true,
            details: true,
            keyType: true,
            // ✅ NUEVO: Campos de dirección y aceleraciones
        turn_direction: true,
        lateral_accel: true,
        longitudinal_accel: true,
        vertical_accel: true,
        angular_velocity: true
        }
    }).catch((error) => {
        logger.error('Error cargando eventos de estabilidad:', error);
        return [];
    });

    // 4. Cargar excesos de velocidad usando findMany de Prisma
    const speedViolationsRaw = await prisma.speedViolation.findMany({
        where: {
            sessionId: { in: sessionIds }
        },
        orderBy: { timestamp: 'asc' },
        select: {
            id: true,
            sessionId: true,
            timestamp: true,
            lat: true,
            lon: true,
            speed: true,
            speedLimit: true,
            excess: true,
            roadType: true
        }
    }).catch((error) => {
        logger.error('Error cargando excesos de velocidad:', error);
        return [];
    });

    logger.info(`📊 Excesos de velocidad cargados: ${speedViolationsRaw.length}`, {
        sessionIds: sessionIds.length,
        sessionIdsList: sessionIds,
        sample: speedViolationsRaw.slice(0, 3).map(v => ({
            id: v.id,
            sessionId: v.sessionId,
            speed: v.speed,
            speedLimit: v.speedLimit,
            excess: v.excess
        }))
    });
    
    if (speedViolationsRaw.length === 0) {
        logger.warn(`⚠️ No se encontraron excesos de velocidad para las sesiones: ${sessionIds.join(', ')}`);
        // ✅ DIAGNÓSTICO: Verificar si hay speed_violations en la BD para estas sesiones
        const totalSpeedViolations = await prisma.speedViolation.count({
            where: {
                sessionId: { in: sessionIds }
            }
        }).catch(() => 0);
        logger.info(`🔍 Diagnóstico: Total de speed_violations en BD para estas sesiones: ${totalSpeedViolations}`);
        
        // Verificar por sesión individual
        for (const sessionId of sessionIds.slice(0, 3)) { // Solo primeros 3 para no saturar logs
            const count = await prisma.speedViolation.count({
                where: { sessionId }
            }).catch(() => 0);
            if (count > 0) {
                logger.info(`  ✅ Sesión ${sessionId}: ${count} speed_violations encontrados`);
            } else {
                logger.warn(`  ❌ Sesión ${sessionId}: 0 speed_violations`);
            }
        }
    }

    // 5. Cargar geocercas de la organización con geometry_postgis convertido a GeoJSON
    let geofencesRaw: Array<{
        id: string;
        name: string;
        tag: string | null;
        geometry_postgis_json: unknown;
        geometryCenter: unknown;
        geometryRadius: number | null;
    }> = [];
    
    try {
        geofencesRaw = await prisma.$queryRaw<typeof geofencesRaw>`
            SELECT
                id,
                name,
                tag,
                CASE 
                    WHEN geometry_postgis IS NOT NULL 
                    THEN ST_AsGeoJSON(geometry_postgis)::json 
                    ELSE NULL 
                END AS geometry_postgis_json,
                "geometryCenter",
                "geometryRadius"
            FROM "Geofence"
            WHERE "organizationId" = ${organizationId}
              AND enabled = true
        `;
    } catch (error) {
        logger.warn('Error cargando geocercas con PostGIS, usando método alternativo', { error });
        // Fallback: cargar sin PostGIS
        const geofencesRawSimple = await prisma.geofence.findMany({
            where: { organizationId },
            select: {
                id: true,
                name: true,
                tag: true,
                geometryCenter: true,
                geometryRadius: true
            }
        });
        geofencesRaw = geofencesRawSimple.map(gf => ({
            id: gf.id,
            name: gf.name,
            tag: gf.tag,
            geometry_postgis_json: null,
            geometryCenter: gf.geometryCenter,
            geometryRadius: gf.geometryRadius
        }));
    }

    // 6. Normalizar geocercas (similar a debug.ts)
    const geofencesDebug: GeofenceNormalizada[] = [];
    const geofencesForMap: Array<{ id: string; name: string; polygon?: Array<[number, number]>; type?: string; color?: string }> = [];

    // 6. Normalizar geocercas
    for (const gf of geofencesRaw) {
        let polygonCoordinates: Array<Array<[number, number]>> | undefined;
        
        // ✅ Usar geometry_postgis_json que ya viene convertido desde la query
        if (gf.geometry_postgis_json) {
            try {
                const geoJson = gf.geometry_postgis_json;
                // eslint-disable-next-line @typescript-eslint/no-explicit-any -- geoJson is JsonValue from Prisma, GeoJSON shape at runtime
                if ((geoJson as any).type === 'Polygon' && (geoJson as any).coordinates) {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- GeoJSON coordinates from Prisma JsonValue
                    polygonCoordinates = (geoJson as any).coordinates.map((ring: number[][]) =>
                        ring.map(([lon, lat]) => [lat, lon] as [number, number])
                    );
                // eslint-disable-next-line @typescript-eslint/no-explicit-any -- GeoJSON MultiPolygon from Prisma JsonValue
                } else if ((geoJson as any).type === 'MultiPolygon' && (geoJson as any).coordinates) {
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- GeoJSON coordinates from Prisma JsonValue
                    polygonCoordinates = (geoJson as any).coordinates.flatMap((poly: number[][][]) =>
                        poly.map((ring: number[][]) =>
                            ring.map(([lon, lat]) => [lat, lon] as [number, number])
                        )
                    );
                }
            } catch (error) {
                logger.warn(`Error parseando geometría de geocerca ${gf.id}:`, error);
            }
        }

        // Extraer centerLat y centerLon de geometryCenter (JSON con {lat, lon})
        let centerLat = 0;
        let centerLon = 0;
        let radiusMeters = 50;
        
        if (gf.geometryCenter) {
            try {
                const center = typeof gf.geometryCenter === 'string' 
                    ? JSON.parse(gf.geometryCenter) 
                    : gf.geometryCenter;
                if (center && typeof center === 'object') {
                    centerLat = center.lat || center.latitude || 0;
                    centerLon = center.lon || center.longitude || 0;
                }
            } catch (error) {
                logger.warn(`Error parseando geometryCenter de geocerca ${gf.id}:`, error);
            }
        }
        
        if (gf.geometryRadius !== null && gf.geometryRadius !== undefined) {
            radiusMeters = gf.geometryRadius;
        }

        const normalized: GeofenceNormalizada = {
            id: gf.id,
            name: gf.name,
            tag: gf.tag || null,
            centerLat,
            centerLon,
            radiusMeters,
            polygonCoordinates
        };

        geofencesDebug.push(normalized);

        // Para el mapa
        if (polygonCoordinates && polygonCoordinates.length > 0 && polygonCoordinates[0].length > 2) {
            geofencesForMap.push({
                id: gf.id,
                name: gf.name,
                polygon: polygonCoordinates[0],
                type: gf.tag || undefined,
                color: gf.tag === 'PARQUE' ? '#10b981' : gf.tag === 'TALLER' ? '#6366f1' : '#0ea5e9'
            });
        } else if (centerLat !== 0 && centerLon !== 0) {
            // Crear polígono circular
            const radius = radiusMeters;
            const circlePolygon: Array<[number, number]> = [];
            for (let i = 0; i <= 32; i++) {
                const angle = (i / 32) * 2 * Math.PI;
                const lat = centerLat + (radius / 111320) * Math.cos(angle);
                const lon = centerLon + (radius / (111320 * Math.cos(centerLat * Math.PI / 180))) * Math.sin(angle);
                circlePolygon.push([lat, lon]);
            }
            geofencesForMap.push({
                id: gf.id,
                name: gf.name,
                polygon: circlePolygon,
                type: gf.tag || undefined,
                color: gf.tag === 'PARQUE' ? '#10b981' : gf.tag === 'TALLER' ? '#6366f1' : '#0ea5e9'
            });
        }
    }

    // 7. Convertir datos a formato esperado
    const gpsPuntos: Array<{ timestamp: Date; latitude: number | null; longitude: number | null; speed: number | null }> = 
        gpsPoints.map(p => ({
            timestamp: p.timestamp,
            latitude: p.latitude,
            longitude: p.longitude,
            speed: p.speed
        }));

    const rotMediciones: Array<{ timestamp: Date; state: string | number }> = 
        rotativoPoints.map(p => ({
            timestamp: p.timestamp,
            state: p.state
        }));

    // 8. Calcular claves operativas (usar función adaptada)
    // ✅ Tag flexible: PARQUE, parque, PARQUE_CENTRAL, etc.
    const parques = geofencesDebug.filter(g => {
        const t = (g.tag ?? '').trim().toUpperCase();
        return t === 'PARQUE' || t.startsWith('PARQUE');
    });
    const talleres = geofencesDebug.filter(g => (g.tag ?? '').trim().toUpperCase() === 'TALLER');
    const geofences = { parques, talleres };

    // ✅ LOG: Verificar que las geocercas tienen polígonos válidos
    logger.info(`📍 Geocercas normalizadas para timeline:`, {
        total: geofencesDebug.length,
        parques: parques.length,
        talleres: talleres.length,
        parquesConPoligono: parques.filter(p => p.polygonCoordinates && p.polygonCoordinates.length > 0).length,
        parquesConRadio: parques.filter(p => !p.polygonCoordinates && p.radiusMeters > 0).length,
        sampleParque: parques.length > 0 ? {
            id: parques[0].id,
            name: parques[0].name,
            hasPolygon: !!(parques[0].polygonCoordinates && parques[0].polygonCoordinates.length > 0),
            polygonRings: parques[0].polygonCoordinates?.length || 0,
            centerLat: parques[0].centerLat,
            centerLon: parques[0].centerLon,
            radiusMeters: parques[0].radiusMeters
        } : null
    });

    // ✅ FASE 2: Usar operational_state_segments (fuente única con Panel), fallback a processGPSRotativoArrays
    let clavesAnalisis = await fetchSegmentsFromOperationalStateSegments(sessionIds);
    if (!clavesAnalisis) {
        clavesAnalisis = await calcularClavesOperativasFromSessions(
            gpsPuntos,
            rotMediciones,
            geofences,
            organizationId
        );
    }

    // 9. Cargar StabilityMeasurements para JOIN temporal SI
    // ✅ OPTIMIZACIÓN: Calcular rango de fechas de los GPS para filtrar SI measurements
    const minGpsTime = new Date(Math.min(...gpsPuntos.map(p => p.timestamp.getTime())));
    const maxGpsTime = new Date(Math.max(...gpsPuntos.map(p => p.timestamp.getTime())));
    
    // Añadir buffer de 5 segundos antes/después para no perder datos en los bordes
    const bufferMs = 5000;
    const minTimeWithBuffer = new Date(minGpsTime.getTime() - bufferMs);
    const maxTimeWithBuffer = new Date(maxGpsTime.getTime() + bufferMs);
    
    logger.info('📊 Cargando StabilityMeasurements para siSeries...', {
        sessionCount: sessionIds.length,
        gpsCount: gpsPuntos.length,
        timeRange: {
            from: minGpsTime.toISOString(),
            to: maxGpsTime.toISOString()
        }
    });
    
    const stabilityMeasurements = await prisma.stabilityMeasurement.findMany({
        where: { 
            sessionId: { in: sessionIds },
            // ✅ OPTIMIZACIÓN CRÍTICA: Filtrar por rango de tiempo
            timestamp: {
                gte: minTimeWithBuffer,
                lte: maxTimeWithBuffer
            }
        },
        select: {
            timestamp: true,
            si: true
        },
        orderBy: { timestamp: 'asc' }
    });
    
    logger.info(`✅ StabilityMeasurements cargados: ${stabilityMeasurements.length}`, {
        sessionIds: sessionIds.length,
        gpsCount: gpsPuntos.length,
        measurementsCount: stabilityMeasurements.length,
        timeRangeMs: maxGpsTime.getTime() - minGpsTime.getTime(),
        avgMeasurementsPerSecond: stabilityMeasurements.length / ((maxGpsTime.getTime() - minGpsTime.getTime()) / 1000),
        sample: stabilityMeasurements.slice(0, 2).map(m => ({
            timestamp: m.timestamp,
            si: m.si
        }))
    });

    const stabilitySeriesByTime = stabilityMeasurements.map(m => ({
        timestamp: m.timestamp,
        si: m.si
    }));

    // 10. Generar timeline points (misma lógica que debug.ts líneas 1333-1504)
    const orderedGPS = [...gpsPuntos].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    const orderedRot = [...rotMediciones].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
    
    let rotIdx = 0;
    let lastRot: 'ON' | 'OFF' | 'UNKNOWN' = 'UNKNOWN';
    let prevTime: Date | null = null;
    
    const accumulatedTimes: Record<number, number> = {
        0: 0, // TALLER
        1: 0, // PARQUE
        2: 0, // EMERGENCIA
        3: 0, // INCENDIO
        5: 0  // REGRESO
    };
    let prevInGeofence = false;
    let prevGeofenceId: string | undefined = undefined;
    const timelinePoints: TimelinePoint[] = [];
    const siSeries: Array<{ tMs: number; si: number | null }> = []; // ✅ NUEVO: Serie temporal SI
    let siGapWarnCount = 0;

    const isRotOn = (state: unknown): boolean => {
        if (state === null || state === undefined) return false;
        if (typeof state === 'string') {
            const s = state.toLowerCase();
            return s === 'on' || s === '1' || s === '2' || s === 'true';
        }
        return state === 1 || state === 2 || state === true;
    };

    for (let i = 0; i < orderedGPS.length; i++) {
        const p = orderedGPS[i];
        if (p.latitude === null || p.longitude === null) continue;
        
        const timeMs = p.timestamp.getTime();
        
        // ✅ NUEVO: JOIN temporal SI - previous-within-gap
        const si = findPreviousSIWithinGap(
            timeMs,
            stabilitySeriesByTime,
            DEFAULT_MAX_GAP_MS
        );

        // Evitar ruido en logs: máximo 3 avisos por request
        if (si === null && stabilitySeriesByTime.length > 0 && siGapWarnCount < 3) {
            siGapWarnCount += 1;
            logger.debug(`⚠️ SI null para GPS point en ${new Date(timeMs).toISOString()} (gap > ${DEFAULT_MAX_GAP_MS}ms)`);
        }
        
        // Añadir a siSeries (alineada a timeline)
        siSeries.push({
            tMs: timeMs,
            si: si
        });
        const rawDeltaTime = prevTime ? (timeMs - prevTime.getTime()) / 1000 : 0;
        const deltaTime = rawDeltaTime > 0 && rawDeltaTime <= 300 ? rawDeltaTime : 0;

        while (rotIdx < orderedRot.length && orderedRot[rotIdx].timestamp.getTime() <= timeMs) {
            lastRot = isRotOn(orderedRot[rotIdx].state) ? 'ON' : 'OFF';
            rotIdx++;
        }

        const speedKmh = p.speed ?? null;
        
        // Calcular distancia desde punto anterior
        let distanceMeters = 0;
        if (prevTime && timelinePoints.length > 0) {
            const prevPoint = timelinePoints[timelinePoints.length - 1];
            const R = 6371000;
            const lat1 = prevPoint.lat * Math.PI / 180;
            const lat2 = p.latitude * Math.PI / 180;
            const deltaLat = lat2 - lat1;
            const deltaLon = (p.longitude - prevPoint.lon) * Math.PI / 180;
            const a = Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
                Math.cos(lat1) * Math.cos(lat2) *
                Math.sin(deltaLon / 2) * Math.sin(deltaLon / 2);
            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            distanceMeters = R * c;
        }
        
        // Determinar estado de movimiento
        const movement: 'moving' | 'stationary' = (speedKmh !== null && speedKmh >= 8) || distanceMeters >= 50
            ? 'moving'
            : 'stationary';
        
        prevTime = p.timestamp;

        let inParque = false;
        let inTaller = false;
        let geofenceHit: GeofenceNormalizada | undefined;

        // ✅ Validar que las coordenadas son válidas antes de verificar geocercas
        if (p.latitude !== null && p.longitude !== null && 
            !isNaN(p.latitude) && !isNaN(p.longitude) &&
            p.latitude >= -90 && p.latitude <= 90 &&
            p.longitude >= -180 && p.longitude <= 180) {
            
            for (const gf of parques) {
                if (estaDentroGeocercaDebug(gf, p.latitude!, p.longitude!)) {
                    inParque = true;
                    geofenceHit = gf;
                    break;
                }
            }
            if (!inParque) {
                for (const gf of talleres) {
                    if (estaDentroGeocercaDebug(gf, p.latitude!, p.longitude!)) {
                        inTaller = true;
                        geofenceHit = gf;
                        break;
                    }
                }
            }
        }
        
        // ✅ LOG: Solo loguear los primeros puntos donde se detecta parque para diagnóstico
        if (inParque && i < 5) {
            logger.debug(`📍 Punto ${i}: Detectado en PARQUE "${geofenceHit?.name}" (lat: ${p.latitude}, lon: ${p.longitude})`);
        }

        // ✅ MEJORADO: Usar los segmentos calculados como fuente de verdad para opKey
        // Buscar el segmento activo en este momento para obtener la clave correcta
        let opKey: 0 | 1 | 2 | 3 | 5 = 5;
        
        // Buscar segmento activo en este timestamp
        const currentTimeMs = timeMs;
        const activeSegmentFromClaves = clavesAnalisis.segmentos.find(seg => {
            const segStartMs = seg.startTime.getTime();
            const segEndMs = seg.endTime.getTime();
            return currentTimeMs >= segStartMs && currentTimeMs <= segEndMs;
        });
        
        if (activeSegmentFromClaves) {
            // ✅ Usar la clave del segmento (calculada con PostGIS) como fuente de verdad
            opKey = activeSegmentFromClaves.clave as 0 | 1 | 2 | 3 | 5;
            
            // ✅ SINCRONIZAR: Si el segmento dice PARQUE (clave 1), forzar inParque y geofenceHit
            if (opKey === 1 && !inParque) {
                // Buscar el parque más cercano
                const nearestParque = parques[0]; // Usar el primero disponible
                if (nearestParque) {
                    inParque = true;
                    geofenceHit = nearestParque;
                    // ✅ LOG: Solo los primeros casos para diagnóstico
                    if (i < 10) {
                        logger.debug(`📍 Sincronizado: Segmento dice PARQUE, forzando inParque=true (punto ${i})`, {
                            segmentNombre: activeSegmentFromClaves.nombre,
                            geofenceName: nearestParque.name,
                            lat: p.latitude,
                            lon: p.longitude
                        });
                    }
                }
            }
        } else {
            // Fallback: calcular opKey manualmente si no hay segmento activo
            if (inParque) {
                opKey = 1;
            } else if (inTaller && movement === 'stationary' && lastRot !== 'ON') {
                opKey = 0;
            } else if (lastRot === 'ON') {
                opKey = movement === 'moving' ? 2 : 3;
                if (speedKmh !== null && speedKmh >= 8) {
                    opKey = 2;
                }
            } else {
                opKey = 5;
            }
        }

        // Detectar transiciones de geocerca ANTES de crear el punto
        const currentInGeofence = inParque || inTaller;
        let geofenceEvent: { type: 'ENTER' | 'EXIT'; geofenceId: string; geofenceName?: string } | undefined = undefined;
        
        if (i > 0) {
            if (!prevInGeofence && currentInGeofence && geofenceHit) {
                geofenceEvent = {
                    type: 'ENTER',
                    geofenceId: geofenceHit.id,
                    geofenceName: geofenceHit.name
                };
                // ✅ LOG: Solo loguear los primeros 3 eventos para no saturar
                if (timelinePoints.length < 3) {
                    logger.debug(`📍 ENTER geocerca detectado: ${geofenceHit.name} (${geofenceHit.id}) en punto ${i}`);
                }
            } else if (prevInGeofence && !currentInGeofence && prevGeofenceId) {
                const prevPoint = timelinePoints[timelinePoints.length - 1];
                geofenceEvent = {
                    type: 'EXIT',
                    geofenceId: prevGeofenceId,
                    geofenceName: prevPoint?.geofenceName
                };
                // ✅ LOG: Solo loguear los primeros 3 eventos para no saturar
                if (timelinePoints.length < 3) {
                    logger.debug(`📍 EXIT geocerca detectado: ${prevPoint?.geofenceName || prevGeofenceId} en punto ${i}`);
                }
            }
        }

        // ✅ CORRECCIÓN: Calcular acumulados desde segmentos operativos (fuente de verdad)
        // Esto asegura que los tiempos coincidan con el panel de control
        // Calcular tiempos acumulados hasta este punto desde los segmentos que han terminado
        const accumulatedTimesFromSegments: Record<number, number> = {
            0: 0, // TALLER
            1: 0, // PARQUE
            2: 0, // EMERGENCIA
            3: 0, // INCENDIO
            5: 0  // REGRESO
        };
        
        const currentTime = timeMs;
        for (const segmento of clavesAnalisis.segmentos) {
            const segmentEndTime = new Date(segmento.endTime).getTime();
            // Solo contar segmentos que han terminado antes o en este punto
            if (segmentEndTime <= currentTime) {
                const clave = segmento.clave === 4 ? 5 : segmento.clave; // Mapear clave 4 a 5
                if (clave in accumulatedTimesFromSegments) {
                    accumulatedTimesFromSegments[clave] += segmento.duracionSegundos;
                }
            } else {
                // Si el segmento aún no ha terminado, contar solo la parte hasta este punto
                const segmentStartTime = new Date(segmento.startTime).getTime();
                if (segmentStartTime < currentTime) {
                    const clave = segmento.clave === 4 ? 5 : segmento.clave;
                    const partialDuration = (currentTime - segmentStartTime) / 1000; // Convertir a segundos
                    if (clave in accumulatedTimesFromSegments && partialDuration > 0) {
                        accumulatedTimesFromSegments[clave] += partialDuration;
                    }
                }
            }
        }
        
        // Usar los tiempos calculados desde segmentos como fuente de verdad
        const accumulatedTimesForPoint = { ...accumulatedTimesFromSegments };
        
        timelinePoints.push({
            idx: timelinePoints.length,
            tMs: timeMs,
            timestamp: p.timestamp.toISOString(),
            lat: p.latitude ?? 0,
            lon: p.longitude ?? 0,
            speedKmh: speedKmh ?? null,
            rotativo: lastRot,
            opKey,
            inGeofence: currentInGeofence,
            geofenceId: geofenceHit?.id,
            geofenceName: geofenceHit?.name,
            geofenceTag: geofenceHit?.tag || null,
            geofenceEvent,
            accumulatedTimes: accumulatedTimesForPoint
        });
        
        // Actualizar estado para el siguiente punto
        prevInGeofence = currentInGeofence;
        prevGeofenceId = geofenceHit?.id;
    }

    // ✅ CORRECCIÓN: Los tiempos acumulados ya se calculan desde segmentos en cada punto
    // No necesitamos recalcular al final porque ya se hace en cada iteración

    // 10. Asignar anchorIdx a eventos y violaciones
    const idxByTime = (ts: Date): number | undefined => findNearestIdxByTime(timelinePoints, ts.getTime());

    const stabilityEvents = stabilityEventsRaw.map(e => {
        const ts = new Date(e.timestamp);
        const anchorIdx = idxByTime(ts);
        
        // Buscar punto en timeline para añadir stability
        if (anchorIdx !== undefined && anchorIdx < timelinePoints.length) {
            const point = timelinePoints[anchorIdx];
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- stability_events.details is JsonValue from Prisma, shape varies by event type
            const details = e.details as any;
            timelinePoints[anchorIdx] = {
                ...point,
                stability: {
                    tipo: e.type,
                    severidad: e.severity,
                    si: details?.si,
                    turnDirection: e.turn_direction,
                    lateralAccel: e.lateral_accel,
                    longitudinalAccel: e.longitudinal_accel,
                    verticalAccel: e.vertical_accel
                } as { tipo: string; severidad: string; si?: number }
            };
        }
        
        return {
            id: e.id,
            timestamp: e.timestamp.toISOString(),
            tipo: e.type,
            severidad: e.severity,
            si: (e.details as any)?.si,
            lat: e.lat || 0,
            lon: e.lon || 0,
            anchorIdx,
            // ✅ NUEVO: Campos de dirección
                turnDirection: e.turn_direction,
                lateralAccel: e.lateral_accel,
                longitudinalAccel: e.longitudinal_accel,
                verticalAccel: e.vertical_accel
        };
    });

    const speedViolations = speedViolationsRaw.map(v => {
        const ts = new Date(v.timestamp);
        const anchorIdx = idxByTime(ts);
        
        // Buscar punto en timeline para añadir speedViolation
        const limite = v.speedLimit !== null && v.speedLimit !== undefined ? Number(v.speedLimit) : 0;
        const exceso = v.excess !== null && v.excess !== undefined ? Number(v.excess) : 0;
        const velocidad = v.speed !== null && v.speed !== undefined ? Number(v.speed) : 0;
        
        if (anchorIdx !== undefined && anchorIdx < timelinePoints.length) {
            const point = timelinePoints[anchorIdx];
            timelinePoints[anchorIdx] = {
                ...point,
                speedViolation: {
                    limite,
                    exceso,
                    tipoVia: v.roadType || undefined
                }
            };
        }
        
        return {
            id: v.id,
            timestamp: v.timestamp.toISOString(),
            velocidad,
            limite,
            exceso,
            tipoVia: v.roadType || undefined,
            lat: v.lat || 0,
            lon: v.lon || 0,
            anchorIdx
        };
    });

    // 11. Generar eventos de geocerca desde timeline
    const geofenceEvents: Array<{
        geofenceId: string;
        geofenceName?: string;
        type: 'ENTER' | 'EXIT';
        lat: number;
        lon: number;
        timestamp: string;
        anchorIdx?: number;
    }> = [];

    let geofenceEventsCount = 0;
    for (const point of timelinePoints) {
        if (point.geofenceEvent) {
            geofenceEventsCount++;
            geofenceEvents.push({
                geofenceId: point.geofenceEvent.geofenceId,
                geofenceName: point.geofenceEvent.geofenceName,
                type: point.geofenceEvent.type,
                lat: point.lat,
                lon: point.lon,
                timestamp: point.timestamp,
                anchorIdx: point.idx
            });
        }
    }
    
    logger.info(`📍 Eventos de geocerca detectados en timeline: ${geofenceEventsCount}`, {
        total: geofenceEvents.length,
        enter: geofenceEvents.filter(e => e.type === 'ENTER').length,
        exit: geofenceEvents.filter(e => e.type === 'EXIT').length,
        sample: geofenceEvents.slice(0, 3).map(e => ({
            type: e.type,
            geofenceId: e.geofenceId,
            geofenceName: e.geofenceName,
            timestamp: e.timestamp
        }))
    });

    // 12. Enriquecer segmentos con startIdx, endIdx, anchorIdx y labelHuman
    const segments = clavesAnalisis.segmentos.map(s => {
        const startTs = new Date(s.startTime);
        const endTs = new Date(s.endTime);
        const startIdx = idxByTime(startTs);
        const endIdx = idxByTime(endTs);
        const anchorIdx = startIdx ?? idxByTime(startTs);
        
        let labelHuman = s.nombre || `CLAVE_${s.clave}`;
        
        if (startIdx !== undefined && startIdx < timelinePoints.length) {
            const startPoint = timelinePoints[startIdx];
            const midIdx = startIdx !== undefined && endIdx !== undefined 
                ? Math.floor((startIdx + endIdx) / 2)
                : startIdx;
            const midPoint = midIdx !== undefined && midIdx < timelinePoints.length 
                ? timelinePoints[midIdx] 
                : startPoint;
            
            const parts: string[] = [s.nombre || `CLAVE_${s.clave}`];
            
            if (midPoint.inGeofence && midPoint.geofenceName) {
                parts.push(`— ${midPoint.geofenceName}`);
            }
            
            if (midPoint.rotativo === 'ON') {
                if (midPoint.speedKmh !== null && midPoint.speedKmh < 1) {
                    parts.push('— Detenido con rotativo');
                } else if (midPoint.speedKmh !== null && midPoint.speedKmh >= 8) {
                    parts.push('— En movimiento con rotativo');
                } else {
                    parts.push('— Con rotativo encendido');
                }
            } else {
                parts.push('— Sin rotativo');
            }
            
            if (midPoint.speedKmh !== null) {
                parts.push(`(${Math.round(midPoint.speedKmh)} km/h)`);
            }
            
            labelHuman = parts.join(' ');
        }
        
        return {
            clave: s.clave,
            nombre: s.nombre,
            startTime: s.startTime.toISOString(),
            endTime: s.endTime.toISOString(),
            duracionSegundos: s.duracionSegundos,
            anchorIdx,
            startIdx: startIdx ?? undefined,
            endIdx: endIdx ?? undefined,
            labelHuman
        };
    });

    // 13. Construir ruta para el mapa
    const puntos = gpsPoints
        .filter(p => p.latitude !== null && p.longitude !== null)
        .map(p => ({
            lat: p.latitude!,
            lon: p.longitude!,
            timestamp: p.timestamp.toISOString(),
            speed: p.speed ?? null
        }));

    const bounds = puntos.length > 0 ? {
        north: Math.max(...puntos.map(p => p.lat)),
        south: Math.min(...puntos.map(p => p.lat)),
        east: Math.max(...puntos.map(p => p.lon)),
        west: Math.min(...puntos.map(p => p.lon))
    } : { north: 0, south: 0, east: 0, west: 0 };

    // 14. Filtrar eventos por severidad mínima (solo importantes si se solicita)
    const minSev = options?.minSeverity || 'all';
    const stabilityEventsFiltered = filterByMinSeverity(stabilityEvents, minSev);

    // 15. Preparar eventos para el mapa (formato compatible con RouteMap)
    const eventosEstabilidad = stabilityEventsFiltered.map(e => ({
        lat: e.lat,
        lon: e.lon,
        timestamp: e.timestamp,
        tipo: e.tipo,
        severidad: e.severidad,
        si: e.si ?? 0,
        anchorIdx: e.anchorIdx
    }));

    const eventosVelocidad = speedViolations.map(v => ({
        lat: v.lat,
        lon: v.lon,
        timestamp: v.timestamp,
        velocidad: v.velocidad,
        limite: v.limite,
        exceso: v.exceso,
        tipo: v.exceso > 20 ? 'EXCESO_GRAVE' : 'EXCESO_MODERADO',
        anchorIdx: v.anchorIdx
    }));

    const eventosGeocerca = geofenceEvents.map(evt => ({
        geofenceId: evt.geofenceId,
        geofenceName: evt.geofenceName,
        type: evt.type,
        lat: evt.lat,
        lon: evt.lon,
        timestamp: evt.timestamp,
        anchorIdx: evt.anchorIdx
    }));

    logger.info(`📊 Eventos preparados para mapa:`, {
        eventosEstabilidad: eventosEstabilidad.length,
        eventosVelocidad: eventosVelocidad.length,
        eventosGeocerca: eventosGeocerca.length,
        geocercas: geofencesForMap.length,
        timelinePoints: timelinePoints.length,
        segments: segments.length,
        stabilityEvents: stabilityEventsFiltered.length,
        speedViolations: speedViolations.length,
        geofenceEvents: geofenceEvents.length
    });
    
    // ✅ DIAGNÓSTICO: Verificar geocercas cargadas
    if (geofencesForMap.length === 0) {
        logger.warn(`⚠️ No se cargaron geocercas para el mapa. Verificando...`, {
            organizationId,
            geofencesRawCount: geofencesRaw.length,
            geofencesDebugCount: geofencesDebug.length
        });
    } else {
        logger.info(`✅ Geocercas cargadas para mapa:`, {
            total: geofencesForMap.length,
            tipos: geofencesForMap.map(g => ({ id: g.id, name: g.name, type: g.type }))
        });
    }

    // ✅ CRÍTICO: Verificar que siSeries.length === timeline.length antes de retornar
    if (siSeries.length !== timelinePoints.length) {
        logger.error('❌ ERROR CRÍTICO: siSeries.length !== timeline.length', {
            siSeriesLength: siSeries.length,
            timelineLength: timelinePoints.length,
            sessionIds: sessionIds.length
        });
        throw new Error(`Inconsistencia en siSeries: length ${siSeries.length} vs timeline ${timelinePoints.length}`);
    }
    
    // ✅ CRÍTICO: Verificar que tMs coinciden para cada índice
    for (let i = 0; i < timelinePoints.length; i++) {
        if (siSeries[i].tMs !== timelinePoints[i].tMs) {
            logger.error('❌ ERROR CRÍTICO: tMs mismatch en índice', {
                index: i,
                siSeriesTMs: siSeries[i].tMs,
                timelineTMs: timelinePoints[i].tMs
            });
            throw new Error(`Inconsistencia en siSeries: tMs mismatch en índice ${i}`);
        }
    }
    
    logger.info('✅ siSeries generada correctamente', {
        siSeriesLength: siSeries.length,
        timelineLength: timelinePoints.length,
        siNotNullCount: siSeries.filter(s => s.si !== null).length,
        siNullCount: siSeries.filter(s => s.si === null).length,
        maxGapMsUsed: DEFAULT_MAX_GAP_MS
    });

    return {
        timeline: timelinePoints,
        siSeries: siSeries, // ✅ NUEVO
        maxGapMsUsed: DEFAULT_MAX_GAP_MS, // ✅ NUEVO
        segments,
        stabilityEvents: stabilityEventsFiltered,
        speedViolations,
        geofenceEvents,
        geofences: geofencesForMap,
        ruta: {
            puntos,
            eventosEstabilidad,
            eventosVelocidad,
            eventosGeocerca,
            geocercas: geofencesForMap,
            bounds
        }
    };
    } catch (error: unknown) {
        logger.error('Error en generateTimelineFromSessions:', {
            error,
            message: error instanceof Error ? error.message : String(error),
            stack: error instanceof Error ? error.stack : undefined,
            sessionIds: sessionIds.length,
            organizationId
        });
        throw error;
    }
}

