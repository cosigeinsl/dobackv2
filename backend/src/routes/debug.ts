/**
 * 🔍 DEBUG ROUTES - Análisis Diario de Ingestión COMPLETO
 * 
 * Endpoints para diagnóstico y auditoría del pipeline de procesamiento.
 * 
 * ✅ VERSIÓN 3.0: USA LOS MISMOS SERVICIOS DE PRODUCCIÓN
 * - eventDetector.ts para eventos de estabilidad
 * - speedAnalyzer.ts para eventos de velocidad (con TomTom)
 * - OperationalKeyCalculator.ts para claves operativas
 * 
 * Solo accesible para ADMIN.
 * 
 * @version 3.0
 * @date 2025-12-09
 */

import { Prisma } from '@prisma/client';
import { Request, Response, Router } from 'express';
import multer from 'multer';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { requireRole } from '../middleware/authorization';
import { UserRole } from '../types/domain';
import { logger } from '../utils/logger';

// Parsers robustos para métricas detalladas
import { parseGPSRobust, type GPSParsingResult } from '../services/parsers/RobustGPSParser';
import { parseRotativoRobust, type RotativoParsingResult } from '../services/parsers/RobustRotativoParser';
import { parseEstabilidadRobust, type StabilityParsingResult } from '../services/parsers/RobustStabilityParser';

// Detector y correlador
import { SessionDetectorV2 } from '../services/upload/SessionDetectorV2';
import { TemporalCorrelator } from '../services/upload/TemporalCorrelator';
import { SessionValidator } from '../services/upload/validators/SessionValidator';

// Utilidades GPS
import { haversineDistance } from '../services/parsers/gpsUtils';

// ✅ PRODUCCIÓN: Servicios reales de detección

// ✅ PRODUCCIÓN: Límites de velocidad para camiones

// ✅ NUEVO: Servicios extraídos del analizador
import { AnalysisPhase, GeocodingError, withRetry } from '../services/debug/DailyAnalysisErrors';
import { NarrativeGenerator } from '../services/debug/NarrativeGenerator';
import { RouteBuilder } from '../services/debug/RouteBuilder';
import { StabilityEventAnalyzer } from '../services/debug/StabilityEventAnalyzer';
import type { GPSPoint, RotativoMeasurement, StabilityMeasurement } from '../services/debug/types';

// ✅ CORRECCIÓN: Importar servicios para usar la MISMA lógica que Panel de Control
import { kpisRepository } from '../repositories/KPIsRepository';
import { calcularTiemposPorClave } from '../services/keyCalculator';
import { kpiTimelineService } from '../services/kpis/KPITimelineService';
import { formatDuration } from '../utils/kpisTime';

// Función helper para formatear tiempo (igual que keyCalculator)
function formatearTiempo(segundos: number): string {
    const horas = Math.floor(segundos / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const segs = Math.floor(segundos % 60);
    return `${horas.toString().padStart(2, '0')}:${minutos.toString().padStart(2, '0')}:${segs.toString().padStart(2, '0')}`;
}

const router = Router();

// ✅ GEOCODIFICACIÓN: Cache y funciones auxiliares
const geocodeCache = new Map<string, { address: string; expiresAt: number }>();
let lastGeocodeRequestAt = 0;
const GEOCODE_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas
const GEOCODE_TIMEOUT_MS = 5000;
const GEOCODE_PAUSE_MS = 1100; // Nominatim requiere 1 request/segundo
// Δt de matching (ajustables)
const DELTA_ESTABILIDAD_MS = 500;
const DELTA_ROTATIVO_MS = 2000;
const DELTA_VELOCIDAD_MS = 1000;

async function throttleGeocode(): Promise<void> {
    const elapsed = Date.now() - lastGeocodeRequestAt;
    if (elapsed < GEOCODE_PAUSE_MS) {
        await new Promise((resolve) => setTimeout(resolve, GEOCODE_PAUSE_MS - elapsed));
    }
    lastGeocodeRequestAt = Date.now();
}

function composeStreetAddress(address: Record<string, unknown> | undefined, displayName: string | undefined, lat: number, lng: number): string {
    const candidates = [
        address?.road,
        address?.pedestrian,
        address?.path,
        address?.footway,
        address?.highway,
        address?.neighbourhood,
    ].filter((value): value is string => typeof value === 'string' && value.trim().length > 0);

    let base = candidates.length > 0 ? candidates[0] : undefined;
    const houseNumber = typeof address?.house_number === 'string' ? address.house_number.trim() : '';

    if (!base && typeof displayName === 'string') {
        base = displayName.split(',')[0];
    }

    if (!base) {
        return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    }

    // Abreviar nombres de calles
    let simplified = base.trim();
    const replacements = [
        { match: 'calle ', replace: 'C/' },
        { match: 'avenida ', replace: 'Av.' },
        { match: 'paseo ', replace: 'P.º ' },
        { match: 'plaza ', replace: 'Pl.' },
        { match: 'camino ', replace: 'Cam. ' },
        { match: 'carretera ', replace: 'Ctra. ' },
    ];

    for (const rule of replacements) {
        if (simplified.toLowerCase().startsWith(rule.match)) {
            simplified = rule.replace + simplified.substring(rule.match.length);
            break;
        }
    }

    return houseNumber ? `${simplified} ${houseNumber}` : simplified;
}

async function geocodificarCoordenadas(lat: number, lng: number): Promise<string> {
    const cacheKey = `${lat.toFixed(5)},${lng.toFixed(5)}`;
    const cached = geocodeCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.address;
    }

    await throttleGeocode();

    return withRetry(async () => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), GEOCODE_TIMEOUT_MS);

        try {
            const emailParam = 'contacto@dobacksoft.com';
            const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&email=${encodeURIComponent(emailParam)}`;
            const response = await fetch(url, {
                headers: {
                    'User-Agent': 'DobackSoft/1.0 (contacto@dobacksoft.com)',
                    'Accept': 'application/json',
                    'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
                },
                signal: controller.signal,
            });

            if (!response.ok) {
                throw new GeocodingError(`Reverse geocode error ${response.status}`, lat, lng);
            }

            const data = await response.json() as { address?: Record<string, unknown>; display_name?: string };
            const address = data?.address ?? {};
            const result = composeStreetAddress(address, data?.display_name, lat, lng);

            // Evict oldest entry to keep cache bounded at 100 keys
            if (geocodeCache.size >= 100) {
                const firstKey = geocodeCache.keys().next().value;
                if (firstKey !== undefined) {
                    geocodeCache.delete(firstKey);
                }
            }
            geocodeCache.set(cacheKey, {
                address: result,
                expiresAt: Date.now() + GEOCODE_CACHE_TTL_MS,
            });

            return result;
        } catch (error) {
            if (error instanceof GeocodingError) {
                throw error;
            }
            throw new GeocodingError(
                error instanceof Error ? error.message : String(error),
                lat,
                lng
            );
        } finally {
            clearTimeout(timeout);
        }
    }, 3, 1000, AnalysisPhase.GEOCODING).catch((error) => {
        logger.warn('Error al geocodificar punto después de reintentos', {
            lat,
            lng,
            error: error instanceof Error ? error.message : String(error)
        });
        return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
    });
}

// Configurar multer para archivos en memoria
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB
    fileFilter: (req, file, cb) => {
        if (file.originalname.endsWith('.txt')) {
            cb(null, true);
        } else {
            cb(new Error('Solo se permiten archivos .txt'));
        }
    }
});

// ✅ CORRECCIÓN: Aumentar límite de listeners para evitar warnings de memory leak
// Los objetos File de multer son EventEmitters y pueden tener múltiples listeners
// cuando se procesan múltiples archivos. Aumentamos el límite global.
import { EventEmitter } from 'events';
EventEmitter.defaultMaxListeners = 20;

// ✅ CORRECCIÓN 2026-01-05: Reemplazado attachOrg por requireOrg para seguridad cross-org
// Debug routes son solo para ADMIN
router.use(authenticate);
router.use(requireOrg);
router.use(requireRole([UserRole.ADMIN]));

// ========== FUNCIONES DE ANÁLISIS ==========
// ✅ REFACTORIZADO: Funciones de detección de eventos movidas a StabilityEventAnalyzer
// ✅ REFACTORIZADO: normalizeSI movida a StabilityEventAnalyzer

/**
 * Calcula claves operativas desde datos de GPS y rotativo
 * Sin guardar en BD - solo análisis
 */
interface ClaveOperativa {
    clave: number;
    nombre: string;
    startTime: Date;
    endTime: Date;
    duracionSegundos: number;
}

/**
 * ✅ VALIDACIÓN DE TRANSICIONES LÓGICAS: Evita cambios ilógicos entre claves
 * Con sentido común: un vehículo no puede pasar de INCENDIO a PARQUE en 2 segundos
 */
function validarTransicionClave(claveAnterior: number, claveNueva: number): boolean {
    // ✅ Transiciones válidas con sentido común:
    // - PARQUE (1) → EMERGENCIA (2): ✅ Válido (sale con rotativo ON)
    // - PARQUE (1) → REGRESO (5): ✅ Válido (sale sin rotativo)
    // - EMERGENCIA (2) → INCENDIO (3): ✅ Válido (llega y se para)
    // - INCENDIO (3) → EMERGENCIA (2): ✅ Válido (sale de nuevo)
    // - INCENDIO (3) → REGRESO (5): ✅ Válido (apaga rotativo y sale)
    // - REGRESO (5) → PARQUE (1): ✅ Válido (llega al parque)
    // - REGRESO (5) → EMERGENCIA (2): ✅ Válido (vuelve a encender rotativo)

    // ❌ Transiciones inválidas (muy rápidas o ilógicas):
    // - INCENDIO (3) → PARQUE (1): ❌ Debe pasar por REGRESO primero
    // - EMERGENCIA (2) → PARQUE (1): ❌ Debe pasar por REGRESO primero
    // - PARQUE (1) → INCENDIO (3): ❌ Debe pasar por EMERGENCIA primero

    const transicionesValidas: Record<number, number[]> = {
        1: [2, 5], // PARQUE → EMERGENCIA o REGRESO
        2: [3, 5], // EMERGENCIA → INCENDIO o REGRESO
        3: [2, 5], // INCENDIO → EMERGENCIA o REGRESO
        5: [1, 2], // REGRESO → PARQUE o EMERGENCIA
        0: [1, 2, 5] // TALLER → Cualquiera
    };

    return transicionesValidas[claveAnterior]?.includes(claveNueva) ?? true; // Por defecto permitir si no está definido
}

import {
    normalizarGeocercas,
    processGPSRotativoArrays
} from '../services/OperationalKeyCalculator';
import {
    processGPSArrayForSpeedAnalysis
} from '../services/speedAnalyzer';

interface GeofenceNormalizada {
    id: string;
    name: string;
    tag: string | null;
    centerLat: number;
    centerLon: number;
    radiusMeters: number;
    polygonCoordinates?: Array<Array<[number, number]>>; // Anillos [lat, lon] (Polygon o MultiPolygon)
}

// ... existing code ...
// cambio aquí
// ✅ Utilidades locales para geocercas en modo debug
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
    return distancia <= geo.radiusMeters;
}

// ✅ Nueva envoltura: usar normalizarGeocercas oficial y adaptar polígonos a [lat, lon] para debug/mapa
function normalizarGeocercasShared(raw: Array<{
    id: string;
    name: string;
    tag: string | null;
    geometry: Record<string, unknown> | null;
    geometryCenter: Record<string, unknown> | null;
    geometryRadius: number | null;
}>): GeofenceNormalizada[] {
    // ... existing code ...
    // cambio aquí
    const toLatLonRings = (geometry: Record<string, unknown> | null): Array<Array<[number, number]>> | undefined => {
        if (!geometry || !geometry.type || !geometry.coordinates) return undefined;

        if (geometry.type === 'Polygon' && Array.isArray(geometry.coordinates)) {
            const outer = geometry.coordinates[0];
            if (Array.isArray(outer) && outer.length > 2) {
                return [outer.map(([lon, lat]: [number, number]) => [lat, lon])];
            }
        }

        if (geometry.type === 'MultiPolygon' && Array.isArray(geometry.coordinates)) {
            const rings: Array<Array<[number, number]>> = [];
            for (const poly of geometry.coordinates) {
                const outer = Array.isArray(poly) ? poly[0] : null;
                if (outer && Array.isArray(outer) && outer.length > 2) {
                    rings.push(outer.map(([lon, lat]: [number, number]) => [lat, lon]));
                }
            }
            return rings.length > 0 ? rings : undefined;
        }

        return undefined;
    };

    const normalized = normalizarGeocercas(raw as Parameters<typeof normalizarGeocercas>[0]);
    return normalized.map((n) => {
        const rawGeo = raw.find(r => r.id === n.id)?.geometry;
        const ringsFromRaw = toLatLonRings(rawGeo ?? null);
        const ringsFromNormalized = n.polygonCoordinates
            ? [n.polygonCoordinates.map(([lon, lat]) => [lat, lon] as [number, number])]
            : undefined;

        return {
            id: n.id,
            name: n.name,
            tag: n.tag,
            centerLat: n.centerLat,
            centerLon: n.centerLon,
            radiusMeters: n.radiusMeters,
            polygonCoordinates: ringsFromRaw ?? ringsFromNormalized
        };
    });
}

// ✅ Aproximar círculo a polígono (para mostrar en mapa si no hay polígono real)
function circleToPolygon(lat: number, lon: number, radiusMeters: number, steps: number = 36): Array<[number, number]> {
    const R = 6371000;
    const res: Array<[number, number]> = [];
    for (let i = 0; i < steps; i++) {
        const theta = (2 * Math.PI * i) / steps;
        const latRad = (lat * Math.PI) / 180;
        const lonRad = (lon * Math.PI) / 180;
        const lat2 = Math.asin(Math.sin(latRad) * Math.cos(radiusMeters / R) + Math.cos(latRad) * Math.sin(radiusMeters / R) * Math.cos(theta));
        const lon2 = lonRad + Math.atan2(Math.sin(theta) * Math.sin(radiusMeters / R) * Math.cos(latRad), Math.cos(radiusMeters / R) - Math.sin(latRad) * Math.sin(lat2));
        res.push([(lat2 * 180) / Math.PI, (lon2 * 180) / Math.PI]);
    }
    return res;
}

function detectarOrdenCoordenadas(gps: GPSPoint[]): 'latlon' | 'lonlat' | 'unknown' {
    const sample = gps.slice(0, Math.min(20, gps.length));
    let latLonCount = 0;
    let lonLatCount = 0;
    for (const p of sample) {
        if (p.latitude === null || p.longitude === null) continue;
        const latOk = Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180;
        const lonOk = Math.abs(p.longitude) <= 90 && Math.abs(p.latitude) <= 180;
        if (latOk && !lonOk) {
            latLonCount++;
        } else if (lonOk && !latOk) {
            lonLatCount++;
        }
    }
    if (latLonCount > lonLatCount && latLonCount >= 3) return 'latlon';
    if (lonLatCount > latLonCount && lonLatCount >= 3) return 'lonlat';
    return 'unknown';
}

function bboxFromPolygon(rings: Array<Array<[number, number]>>): { minLat: number; maxLat: number; minLon: number; maxLon: number } | null {
    if (!rings || rings.length === 0) return null;
    let minLat = Number.POSITIVE_INFINITY;
    let maxLat = Number.NEGATIVE_INFINITY;
    let minLon = Number.POSITIVE_INFINITY;
    let maxLon = Number.NEGATIVE_INFINITY;
    for (const ring of rings) {
        for (const [lat, lon] of ring) {
            if (lat < minLat) minLat = lat;
            if (lat > maxLat) maxLat = lat;
            if (lon < minLon) minLon = lon;
            if (lon > maxLon) maxLon = lon;
        }
    }
    if (!Number.isFinite(minLat) || !Number.isFinite(minLon)) return null;
    return { minLat, maxLat, minLon, maxLon };
}

function pointInBbox(lat: number, lon: number, bbox: { minLat: number; maxLat: number; minLon: number; maxLon: number }): boolean {
    return lat >= bbox.minLat && lat <= bbox.maxLat && lon >= bbox.minLon && lon <= bbox.maxLon;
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

async function calcularClavesOperativas(
    gpsMediciones: GPSPoint[],
    rotativoMediciones: RotativoMeasurement[],
    geofences?: { parques: GeofenceNormalizada[]; talleres: GeofenceNormalizada[] },
    organizationId?: string
): Promise<{
    segmentos: ClaveOperativa[];
    distribucion: Record<number, { cantidad: number; duracionTotal: number }>;
    tiempoTotal: number;
}> {
    // ✅ UNIFICACIÓN TOTAL: Usar exactamente la misma lógica que producción
    const CLAVES: Record<number, string> = {
        0: 'TALLER',
        1: 'PARQUE',
        2: 'EMERGENCIA',
        3: 'INCENDIO',
        5: 'REGRESO'
    };

    // Convertir geofences al formato RawGeofence que espera processGPSRotativoArrays
    const geofencesRaw = geofences ? [
        ...geofences.parques.map(p => ({
            id: p.id,
            name: p.name,
            tag: p.tag || null,
            geometry: null as Record<string, unknown> | null, // Se cargará desde BD si es necesario
            geometryCenter: { lat: p.centerLat, lon: p.centerLon },
            geometryRadius: p.radiusMeters
        })),
        ...geofences.talleres.map(t => ({
            id: t.id,
            name: t.name,
            tag: t.tag || null,
            geometry: null as Record<string, unknown> | null,
            geometryCenter: { lat: t.centerLat, lon: t.centerLon },
            geometryRadius: t.radiusMeters
        }))
    ] : [];

    // Cargar geometrías completas desde BD (incluyendo geometry_postgis -> GeoJSON) si están disponibles
    if (geofencesRaw.length > 0) {
        try {
            const geofenceIds = geofencesRaw.map(g => g.id);
            // Obtener geometría JSON y, si existe geometry_postgis, convertirla a GeoJSON
            const geofencesFromDB = await prisma.$queryRaw<Array<{ id: string; geometry: Record<string, unknown> | null; geometry_postgis_json: Record<string, unknown> | null }>>(
                organizationId
                    ? Prisma.sql`
                        SELECT
                            id,
                            geometry,
                            ST_AsGeoJSON(geometry_postgis)::json AS geometry_postgis_json
                        FROM "Geofence"
                        WHERE id = ANY(${geofenceIds})
                        AND "organizationId" = ${organizationId}`
                    : Prisma.sql`
                        SELECT
                            id,
                            geometry,
                            ST_AsGeoJSON(geometry_postgis)::json AS geometry_postgis_json
                        FROM "Geofence"
                        WHERE id = ANY(${geofenceIds})`
            );

            for (const g of geofencesRaw) {
                const dbGeofence = geofencesFromDB.find(db => db.id === g.id);
                if (dbGeofence) {
                    // Preferir geometry_postgis si existe; si no, usar geometry
                    g.geometry = dbGeofence.geometry_postgis_json || dbGeofence.geometry || g.geometry;
                }
            }
        } catch (error) {
            logger.warn('No se pudieron cargar geometrías completas de geocercas', { error });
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

    // ✅ USAR LA MISMA LÓGICA QUE PRODUCCIÓN
    // Obtener organizationId de la sesión, geocercas o parámetro
    const resolvedOrgId =
        organizationId ??
        (geofencesRaw.length > 0
            ? (await prisma.geofence.findUnique({ where: { id: geofencesRaw[0].id }, select: { organizationId: true } }))?.organizationId
            : undefined);

    const segments = await processGPSRotativoArrays(
        gpsPoints,
        rotativoPoints,
        geofencesRaw as Parameters<typeof processGPSRotativoArrays>[2],
        'debug-session',
        resolvedOrgId
    );

    // Convertir segmentos al formato esperado por debug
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

    logger.info(`🔑 Claves detectadas (usando lógica de producción):`, {
        clave0: `${distribucion[0].cantidad} segmentos, ${Math.round(distribucion[0].duracionTotal / 60)} min`,
        clave1: `${distribucion[1].cantidad} segmentos, ${Math.round(distribucion[1].duracionTotal / 60)} min`,
        clave2: `${distribucion[2].cantidad} segmentos, ${Math.round(distribucion[2].duracionTotal / 60)} min`,
        clave3: `${distribucion[3].cantidad} segmentos, ${Math.round(distribucion[3].duracionTotal / 60)} min`,
        clave5: `${distribucion[5].cantidad} segmentos, ${Math.round(distribucion[5].duracionTotal / 60)} min`,
        tiempoTotal: `${Math.round(tiempoTotal / 60)} min`,
        totalSegmentos: segmentos.length
    });

    return { segmentos, distribucion, tiempoTotal };
}

/**
 * ✅ PRODUCCIÓN: Analiza violaciones de velocidad usando LÍMITES DE CAMIONES
 * Misma lógica que speedAnalyzer.ts
 */
interface ViolacionVelocidad {
    timestamp: Date;
    velocidad: number;
    limite: number;           // ✅ NUEVO: Límite aplicable
    exceso: number;           // ✅ NUEVO: Diferencia velocidad - limite
    tipoVia: string;          // ✅ NUEVO: Tipo de vía detectado
    lat?: number;
    lon?: number;
    tipo: 'EXCESO_LEVE' | 'EXCESO_MODERADO' | 'EXCESO_GRAVE';
    // ✅ NUEVO: Contexto de registros anteriores/posteriores para auditoría
    contexto?: {
        anterior?: {
            timestamp: string;
            velocidad: number;
            lat?: number;
            lon?: number;
        };
        posterior?: {
            timestamp: string;
            velocidad: number;
            lat?: number;
            lon?: number;
        };
    };
}

/**
 * ✅ PRODUCCIÓN: Detecta tipo de vía por velocidad observada (heurística conservadora)
 * Misma lógica que speedAnalyzer.ts
 */
// ✅ UNIFICACIÓN: Funciones eliminadas - ahora se usan desde speedAnalyzer.ts

/**
 * ✅ UNIFICACIÓN TOTAL: Usa exactamente la misma lógica que producción
 * Wrapper que convierte los datos de debug al formato esperado por processGPSArrayForSpeedAnalysis
 */
async function analizarVelocidadProduccion(gpsMediciones: GPSPoint[], rotativoMediciones?: RotativoMeasurement[]): Promise<{
    velocidadMaxima: number;
    velocidadMedia: number;
    velocidadMediaEnMovimiento: number;
    distanciaTotal: number;
    tiempoEnMovimiento: number;
    tiempoParado: number;
    violaciones: ViolacionVelocidad[];
    excesosLeves: number;
    excesosModerados: number;
    excesosGraves: number;
    limitesUsados: Record<string, number>;
    // ✅ NUEVO: Contexto de velocidad máxima para auditoría
    velocidadMaximaContexto?: {
        anterior?: {
            timestamp: string;
            velocidad: number;
            lat?: number;
            lon?: number;
        };
        posterior?: {
            timestamp: string;
            velocidad: number;
            lat?: number;
            lon?: number;
        };
    };
}> {
    // Convertir datos al formato esperado por processGPSArrayForSpeedAnalysis
    const gpsPoints = gpsMediciones.map(gps => ({
        timestamp: gps.timestamp,
        latitude: gps.latitude || null,
        longitude: gps.longitude || null,
        speed: gps.speed || null
    }));

    const rotativoPoints = rotativoMediciones?.map(rot => ({
        timestamp: rot.timestamp,
        state: rot.state
    }));

    // ✅ USAR LA MISMA LÓGICA QUE PRODUCCIÓN
    const resultado = await processGPSArrayForSpeedAnalysis(gpsPoints, rotativoPoints);

    // Convertir violaciones al formato esperado por debug (incluyendo contexto)
    const violaciones: ViolacionVelocidad[] = resultado.violaciones.map(v => ({
        timestamp: v.timestamp,
        velocidad: v.velocidad,
        limite: v.limite,
        exceso: v.exceso,
        tipoVia: v.tipoVia,
        lat: v.lat,
        lon: v.lon,
        tipo: v.tipo,
        contexto: v.contexto
    }));

    return {
        velocidadMaxima: resultado.velocidadMaxima,
        velocidadMedia: resultado.velocidadMedia,
        velocidadMediaEnMovimiento: resultado.velocidadMediaEnMovimiento,
        distanciaTotal: resultado.distanciaTotal,
        tiempoEnMovimiento: resultado.tiempoEnMovimiento,
        tiempoParado: resultado.tiempoParado,
        violaciones,
        excesosLeves: resultado.excesosLeves,
        excesosModerados: resultado.excesosModerados,
        excesosGraves: resultado.excesosGraves,
        limitesUsados: resultado.limitesUsados,
        velocidadMaximaContexto: resultado.velocidadMaximaContexto
    };
}

/**
 * POST /api/debug/daily-analysis
 * 
 * Análisis exhaustivo de un día de datos.
 * Ejecuta el pipeline en modo DEBUG sin guardar en BD.
 * 
 * Body (multipart/form-data):
 * - GPS: archivo GPS
 * - ESTABILIDAD: archivo Estabilidad
 * - ROTATIVO: archivo Rotativo
 */
router.post('/daily-analysis', upload.fields([
    { name: 'GPS', maxCount: 1 },
    { name: 'ESTABILIDAD', maxCount: 1 },
    { name: 'ROTATIVO', maxCount: 1 }
]), async (req: Request, res: Response) => {
    const startTime = Date.now();

    try {
        const user = req.user;
        if (!user) return res.status(401).json({ success: false, error: 'Authentication required' });

        // Verificar que sea ADMIN
        if (user.role !== 'ADMIN') {
            return res.status(403).json({
                success: false,
                error: 'Solo ADMIN puede ejecutar análisis de debug'
            });
        }

        const files = req.files as Record<string, Express.Multer.File[]>;

        // ✅ NUEVO: Parámetro para activar geocodificación
        const geocodificar = req.body?.geocodificar === 'true' || req.body?.geocodificar === true;
        logger.info(`📍 Geocodificación: ${geocodificar ? 'ACTIVADA' : 'DESACTIVADA'}`);

        if (!files || Object.keys(files).length === 0) {
            return res.status(400).json({
                success: false,
                error: 'No se proporcionaron archivos para analizar'
            });
        }

        logger.info('🔍 Iniciando análisis DEBUG de día', {
            userId: user.id,
            archivos: Object.keys(files).map(k => files[k]?.[0]?.originalname)
        });

        // Extraer información de fecha del primer archivo
        let baseDate = new Date();
        let vehicleId = 'DESCONOCIDO';
        let dateDisplay = new Date().toISOString().split('T')[0]; // Formato YYYY-MM-DD

        const firstFile = Object.values(files)[0]?.[0];
        if (firstFile) {
            const match = firstFile.originalname.match(/_(DOBACK\d+)_(\d{8})\.txt$/i);
            if (match) {
                vehicleId = match[1].toUpperCase();
                const dateStr = match[2]; // YYYYMMDD

                // ✅ BUG FIX: Crear fecha con hora 12:00 para evitar problemas de zona horaria
                baseDate = new Date(
                    parseInt(dateStr.substring(0, 4)),
                    parseInt(dateStr.substring(4, 6)) - 1,
                    parseInt(dateStr.substring(6, 8)),
                    12, 0, 0 // Hora 12:00 para evitar cambio de día con UTC
                );

                // ✅ BUG FIX: Usar formato directo sin conversión UTC
                dateDisplay = `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`;
                logger.info(`📅 Fecha extraída del archivo: ${dateDisplay}`);
            }
        }

        // ✅ REFACTORIZADO: Parsear archivos una sola vez y reutilizar resultados
        // ✅ TIPOS: Usar tipos estrictos en lugar de any
        let gpsResult: GPSParsingResult | null = null;
        let estResult: StabilityParsingResult | null = null;
        let rotResult: RotativoParsingResult | null = null;
        let gpsPuntos: GPSPoint[] = [];
        let estMediciones: StabilityMeasurement[] = [];
        let rotMediciones: RotativoMeasurement[] = [];
        let geofencesForMap: Array<{ id: string; name: string; polygon?: Array<[number, number]>; type?: string }> = [];
        let geofencesDebug: GeofenceNormalizada[] = [];
        let debugTrace: DebugMetrics['debugTrace'] = undefined;
        let timelinePoints: TimelinePoint[] = [];

        // Inicializar métricas DEBUG
        const debugMetrics: DebugMetrics = {
            timestamp: new Date().toISOString(),
            vehicleId,
            date: dateDisplay, // ✅ BUG FIX: Usar fecha directa sin conversión UTC
            duration_ms: 0,

            gps: {
                fileName: files.GPS?.[0]?.originalname || null,
                fileSize: files.GPS?.[0]?.size || 0,
                total_lines: 0,
                valid_lines: 0,
                invalid_lines: 0,
                gaps_detected: 0,
                parsing_time_ms: 0,
                sessions_detected: 0,
                points_per_session: [],
                errors: [],
                warnings: []
            },

            estabilidad: {
                fileName: files.ESTABILIDAD?.[0]?.originalname || null,
                fileSize: files.ESTABILIDAD?.[0]?.size || 0,
                total_lines: 0,
                valid_lines: 0,
                invalid_lines: 0,
                parsing_time_ms: 0,
                sessions_detected: 0,
                measurements_per_session: [],
                errors: [],
                warnings: []
            },

            rotativo: {
                fileName: files.ROTATIVO?.[0]?.originalname || null,
                fileSize: files.ROTATIVO?.[0]?.size || 0,
                total_lines: 0,
                intervals_detected: 0,
                parsing_time_ms: 0,
                sessions_detected: 0,
                inconsistencies: [],
                errors: [],
                warnings: []
            },

            sessions: {
                gps_sessions: 0,
                estabilidad_sessions: 0,
                rotativo_sessions: 0,
                correlated_sessions: 0,
                valid_sessions: 0,
                invalid_sessions: 0,
                rejected_by_distance: 0,
                rejected_by_speed: 0,
                rejected_by_no_gps: 0,
                correlation_time_ms: 0,
                validation_time_ms: 0,
                session_details: []
            },

            // ✅ NUEVO: Claves operativas
            claves: {
                segmentos: [],
                distribucion: {
                    0: { cantidad: 0, duracionTotal: 0, porcentaje: 0 },
                    1: { cantidad: 0, duracionTotal: 0, porcentaje: 0 },
                    2: { cantidad: 0, duracionTotal: 0, porcentaje: 0 },
                    3: { cantidad: 0, duracionTotal: 0, porcentaje: 0 },
                    5: { cantidad: 0, duracionTotal: 0, porcentaje: 0 }
                },
                tiempoTotal: 0,
                analisis_time_ms: 0
            },

            // ✅ NUEVO: Incidencias de estabilidad
            incidenciasEstabilidad: {
                total: 0,
                porTipo: {},
                porSeveridad: {},
                porSeveridadAgrupada: { GRAVE: 0, MODERADA: 0, LEVE: 0 },
                timestampsUnicos: 0,
                eventos: [],
                analisis_time_ms: 0
            },

            // ✅ PRODUCCIÓN: Análisis de velocidad con límites de camiones
            velocidad: {
                velocidadMaxima: 0,
                velocidadMedia: 0,
                velocidadMediaEnMovimiento: 0,
                distanciaTotal: 0,
                tiempoEnMovimiento: 0,
                tiempoParado: 0,
                violaciones: [],
                excesosLeves: 0,
                excesosModerados: 0,
                excesosGraves: 0,
                limitesUsados: {},
                velocidadMaximaContexto: undefined, // ✅ NUEVO: Contexto de velocidad máxima para auditoría
                analisis_time_ms: 0
            },

            // ✅ NUEVO: Ruta del recorrido para el mapa
            ruta: {
                puntos: [],
                eventosEstabilidad: [],
                eventosVelocidad: [],
                bounds: { north: 0, south: 0, east: 0, west: 0 }
            },

            // ✅ NUEVO: Narrativas explicativas de cada salida
            narrativas: {
                salidas: [],
                resumenDia: [],
                totalSalidas: 0,
                totalIntervenciones: 0
            },

            summary: {
                archivos_procesados: 0,
                sesiones_detectadas: 0,
                sesiones_validas: 0,
                sesiones_rechazadas: 0,
                incidencias_totales: 0,
                excesos_velocidad: 0,
                distancia_total_km: 0,
                duracion_total_segundos: 0,
                velocidad_media_kmh: 0,
                velocidad_maxima_kmh: 0,
                tiempo_parque: 0,
                tiempo_emergencia: 0,
                tiempo_incendio: 0,
                tiempo_regreso: 0,
                tiempo_rotativo: 0,
                porcentaje_rotativo: 0,
                calidad_general: 'DESCONOCIDA' as const
            },

            warnings: [],
            errors: []
        };

        // ========== FASE 1: PARSEAR GPS ==========
        if (files.GPS?.[0]) {
            const gpsStart = Date.now();
            try {
                const gpsBuffer = files.GPS[0].buffer;
                gpsResult = parseGPSRobust(gpsBuffer, baseDate);
                if (!gpsResult) throw new Error('GPS parser returned null');
                gpsPuntos = (gpsResult.puntos || []) as unknown as GPSPoint[];

                debugMetrics.gps.parsing_time_ms = Date.now() - gpsStart;
                // ✅ CORRECCIÓN: Usar estadisticas.total del parser
                debugMetrics.gps.total_lines = gpsResult.estadisticas?.total || 0;
                debugMetrics.gps.valid_lines = gpsResult.estadisticas?.validas || gpsResult.puntos?.length || 0;
                debugMetrics.gps.invalid_lines = (gpsResult.estadisticas?.total || 0) - (gpsResult.estadisticas?.validas || 0);

                // ✅ MEJORADO: Agrupar problemas por tipo para mejor diagnóstico
                const problemasPorTipo: Record<string, number> = {};
                gpsResult.problemas?.forEach(p => {
                    problemasPorTipo[p.tipo] = (problemasPorTipo[p.tipo] || 0) + 1;
                });

                debugMetrics.gps.warnings = [
                    ...Object.entries(problemasPorTipo).map(([tipo, count]) => `${tipo}: ${count} líneas`),
                    ...(gpsResult.estadisticas ? [
                        `Sin señal GPS: ${gpsResult.estadisticas.sinSenal || 0}`,
                        `Coordenadas inválidas: ${gpsResult.estadisticas.coordenadasInvalidas || 0}`,
                        `Timestamps corruptos: ${gpsResult.estadisticas.timestampsCorruptos || 0}`,
                        `Saltos GPS filtrados: ${gpsResult.estadisticas.saltosGPS || 0}`
                    ] : [])
                ];

                // Detectar sesiones GPS
                const gpsSessions = SessionDetectorV2.detectGPSSessions(
                    gpsBuffer,
                    baseDate,
                    files.GPS[0].originalname
                );

                debugMetrics.gps.sessions_detected = gpsSessions.length;
                debugMetrics.gps.points_per_session = gpsSessions.map(s => ({
                    sessionNumber: s.sessionNumber,
                    startTime: s.startTime.toISOString(),
                    endTime: s.endTime.toISOString(),
                    measurements: s.measurementCount
                }));

                debugMetrics.sessions.gps_sessions = gpsSessions.length;
                debugMetrics.summary.archivos_procesados++;

                logger.info(`  📍 GPS: ${gpsSessions.length} sesiones, ${gpsResult.puntos?.length || 0} puntos válidos`);

            } catch (error) {
                debugMetrics.gps.errors.push(error instanceof Error ? error.message : String(error));
                debugMetrics.errors.push(`Error parseando GPS: ${error instanceof Error ? error.message : String(error)}`);
                logger.error('❌ Error parseando GPS:', error);
            }
        }

        // ========== FASE 2: PARSEAR ESTABILIDAD ==========
        if (files.ESTABILIDAD?.[0]) {
            const estStart = Date.now();
            try {
                const estBuffer = files.ESTABILIDAD[0].buffer;
                estResult = parseEstabilidadRobust(estBuffer, baseDate);
                estMediciones = estResult.mediciones || [];

                debugMetrics.estabilidad.parsing_time_ms = Date.now() - estStart;
                // ✅ CORRECCIÓN: Usar estadisticas.total del parser
                debugMetrics.estabilidad.total_lines = estResult.estadisticas?.total || 0;
                debugMetrics.estabilidad.valid_lines = estResult.estadisticas?.validas || estResult.mediciones?.length || 0;
                debugMetrics.estabilidad.invalid_lines = (estResult.estadisticas?.total || 0) - (estResult.estadisticas?.validas || 0);
                debugMetrics.estabilidad.warnings = estResult.problemas?.map((p) => `${p.tipo}: ${p.descripcion}`) || [];

                // Detectar sesiones Estabilidad
                const estSessions = SessionDetectorV2.detectEstabilidadSessions(
                    estBuffer,
                    baseDate,
                    files.ESTABILIDAD[0].originalname
                );

                debugMetrics.estabilidad.sessions_detected = estSessions.length;
                debugMetrics.estabilidad.measurements_per_session = estSessions.map(s => ({
                    sessionNumber: s.sessionNumber,
                    startTime: s.startTime.toISOString(),
                    endTime: s.endTime.toISOString(),
                    measurements: s.measurementCount
                }));

                debugMetrics.sessions.estabilidad_sessions = estSessions.length;
                debugMetrics.summary.archivos_procesados++;

                logger.info(`  📊 ESTABILIDAD: ${estSessions.length} sesiones, ${estResult.mediciones?.length || 0} mediciones válidas`);

            } catch (error) {
                debugMetrics.estabilidad.errors.push(error instanceof Error ? error.message : String(error));
                debugMetrics.errors.push(`Error parseando ESTABILIDAD: ${error instanceof Error ? error.message : String(error)}`);
                logger.error('❌ Error parseando ESTABILIDAD:', error);
            }
        }

        // ========== FASE 3: PARSEAR ROTATIVO ==========
        if (files.ROTATIVO?.[0]) {
            const rotStart = Date.now();
            try {
                const rotBuffer = files.ROTATIVO[0].buffer;
                rotResult = parseRotativoRobust(rotBuffer, baseDate);
                rotMediciones = rotResult.mediciones || [];

                debugMetrics.rotativo.parsing_time_ms = Date.now() - rotStart;
                // ✅ CORRECCIÓN: Usar estadisticas.total del parser
                debugMetrics.rotativo.total_lines = rotResult.estadisticas?.total || 0;
                debugMetrics.rotativo.intervals_detected = rotResult.estadisticas?.validas || rotResult.mediciones?.length || 0;
                debugMetrics.rotativo.warnings = rotResult.problemas?.map((p) => `${p.tipo}: ${p.descripcion}`) || [];

                // Detectar sesiones Rotativo
                const rotSessions = SessionDetectorV2.detectRotativoSessions(
                    rotBuffer,
                    baseDate,
                    files.ROTATIVO[0].originalname
                );

                debugMetrics.rotativo.sessions_detected = rotSessions.length;
                debugMetrics.sessions.rotativo_sessions = rotSessions.length;
                debugMetrics.summary.archivos_procesados++;

                logger.info(`  🔄 ROTATIVO: ${rotSessions.length} sesiones, ${rotResult.mediciones?.length || 0} intervalos`);

            } catch (error) {
                debugMetrics.rotativo.errors.push(error instanceof Error ? error.message : String(error));
                debugMetrics.errors.push(`Error parseando ROTATIVO: ${error instanceof Error ? error.message : String(error)}`);
                logger.error('❌ Error parseando ROTATIVO:', error);
            }
        }

        // ========== FASE 4: CORRELACIONAR SESIONES ==========
        const correlationStart = Date.now();
        try {
            // Re-detectar sesiones para correlación
            const estSessions = files.ESTABILIDAD?.[0]
                ? SessionDetectorV2.detectEstabilidadSessions(files.ESTABILIDAD[0].buffer, baseDate, files.ESTABILIDAD[0].originalname)
                : [];
            const gpsSessions = files.GPS?.[0]
                ? SessionDetectorV2.detectGPSSessions(files.GPS[0].buffer, baseDate, files.GPS[0].originalname)
                : [];
            const rotSessions = files.ROTATIVO?.[0]
                ? SessionDetectorV2.detectRotativoSessions(files.ROTATIVO[0].buffer, baseDate, files.ROTATIVO[0].originalname)
                : [];

            // Correlacionar
            const correlationResult = TemporalCorrelator.correlateSessions(
                estSessions,
                gpsSessions,
                rotSessions
            );

            debugMetrics.sessions.correlation_time_ms = Date.now() - correlationStart;
            debugMetrics.sessions.correlated_sessions = correlationResult.correlatedSessions.length;
            debugMetrics.warnings.push(...correlationResult.warnings);

            logger.info(`  🔗 CORRELACIÓN: ${correlationResult.correlatedSessions.length} sesiones correlacionadas`);

            // ========== FASE 5: VALIDAR SESIONES ==========
            const validationStart = Date.now();
            const validationResult = SessionValidator.validateBatch(correlationResult.correlatedSessions);

            debugMetrics.sessions.validation_time_ms = Date.now() - validationStart;
            debugMetrics.sessions.valid_sessions = validationResult.validSessions.length;
            debugMetrics.sessions.invalid_sessions = validationResult.invalidSessions.length;

            // Contar razones de rechazo
            for (const invalid of validationResult.invalidSessions) {
                if (invalid.invalidReason?.includes('distancia')) {
                    debugMetrics.sessions.rejected_by_distance++;
                } else if (invalid.invalidReason?.includes('velocidad')) {
                    debugMetrics.sessions.rejected_by_speed++;
                } else if (invalid.invalidReason?.includes('GPS')) {
                    debugMetrics.sessions.rejected_by_no_gps++;
                }
            }

            // Detalles de cada sesión
            for (const session of correlationResult.correlatedSessions) {
                const isValid = validationResult.validSessions.some(
                    v => v.sessionNumber === session.sessionNumber
                );
                const invalidInfo = validationResult.invalidSessions.find(
                    v => v.sessionNumber === session.sessionNumber
                );

                debugMetrics.sessions.session_details.push({
                    sessionNumber: session.sessionNumber,
                    startTime: session.startTime.toISOString(),
                    endTime: session.endTime.toISOString(),
                    durationSeconds: session.durationSeconds,
                    hasEstabilidad: !!session.estabilidad,
                    hasGPS: !!session.gps,
                    hasRotativo: !!session.rotativo,
                    estabilidadMeasurements: session.estabilidad?.measurementCount || 0,
                    gpsMeasurements: session.gps?.measurementCount || 0,
                    rotativoMeasurements: session.rotativo?.measurementCount || 0,
                    isValid,
                    invalidReason: invalidInfo?.invalidReason || null,
                    observations: session.observations || []
                });
            }

            logger.info(`  ✅ VALIDACIÓN: ${validationResult.validSessions.length} válidas, ${validationResult.invalidSessions.length} inválidas`);

        } catch (error) {
            debugMetrics.errors.push(`Error en correlación/validación: ${error instanceof Error ? error.message : String(error)}`);
            logger.error('❌ Error en correlación/validación:', error);
        }

        // ========== FASE 6: ANALIZAR INCIDENCIAS DE ESTABILIDAD ==========
        const incidenciasStart = Date.now();
        try {
            if (estMediciones.length > 0) {
                // ✅ REFACTORIZADO: Usar StabilityEventAnalyzer con datos ya parseados

                const analisisEstabilidad = StabilityEventAnalyzer.analizar(
                    estMediciones,
                    gpsPuntos.length > 0 ? gpsPuntos : undefined
                );

                debugMetrics.incidenciasEstabilidad = {
                    total: analisisEstabilidad.total,
                    porTipo: analisisEstabilidad.porTipo,
                    porSeveridad: analisisEstabilidad.porSeveridad,
                    porSeveridadAgrupada: analisisEstabilidad.porSeveridadAgrupada,
                    timestampsUnicos: analisisEstabilidad.timestampsUnicos,
                    eventos: analisisEstabilidad.eventos,
                    analisis_time_ms: analisisEstabilidad.analisis_time_ms
                };

                logger.info(`  🚨 INCIDENCIAS: ${analisisEstabilidad.total} eventos (${analisisEstabilidad.timestampsUnicos} únicos), Agrupado: G=${analisisEstabilidad.porSeveridadAgrupada.GRAVE}, M=${analisisEstabilidad.porSeveridadAgrupada.MODERADA}, L=${analisisEstabilidad.porSeveridadAgrupada.LEVE}`);
            }
        } catch (error) {
            debugMetrics.errors.push(`Error analizando incidencias: ${error instanceof Error ? error.message : String(error)}`);
            logger.error('❌ Error analizando incidencias:', error);
        }

        // ========== FASE 7: ANALIZAR CLAVES OPERATIVAS ==========
        const clavesStart = Date.now();
        try {
            if (gpsPuntos.length > 0) {
                // ✅ CORRECCIÓN: Intentar primero usar segmentos persistidos (igual que Panel de Control)
                let usarSegmentosPersistidos = false;
                let tiemposDesdePersistidos: { durations: Record<number, number>; counts: Record<number, number>; totalSeconds: number } | null = null;

                // Obtener sessionIds buscando sesiones en BD por vehículo y fecha
                let sessionIds: string[] = [];
                try {
                    const organizationId = req.orgId;
                    const vehicleId = debugMetrics.vehicleId;
                    const dateStr = debugMetrics.date; // Formato: YYYY-MM-DD

                    logger.info(`  🔍 Buscando sesiones persistidas: orgId=${organizationId}, vehicleId=${vehicleId}, date=${dateStr}`);

                    if (organizationId && vehicleId && dateStr) {
                        // ✅ CORRECCIÓN: Usar MISMA lógica de fechas que Panel de Control
                        // dateFrom: inicio del día (00:00:00)
                        // dateToExclusive: inicio del día siguiente (exclusivo)
                        const dateFrom = new Date(dateStr);
                        dateFrom.setHours(0, 0, 0, 0);
                        const toDate = new Date(dateStr);
                        const dateToExclusive = new Date(toDate.getTime());
                        dateToExclusive.setDate(dateToExclusive.getDate() + 1); // Día siguiente (exclusivo)

                        // Primero intentar buscar por vehicleId exacto
                        let sessionsInDB = await prisma.session.findMany({
                            where: {
                                organizationId,
                                vehicleId,
                                startTime: {
                                    gte: dateFrom,
                                    lt: dateToExclusive // ✅ Usar < (exclusivo) igual que Panel de Control
                                }
                            },
                            select: {
                                id: true,
                                startTime: true,
                                endTime: true,
                                vehicleId: true
                            }
                        });

                        // Si no se encontraron, intentar buscar por identifier o name
                        if (sessionsInDB.length === 0) {
                            const vehicle = await prisma.vehicle.findFirst({
                                where: {
                                    organizationId,
                                    OR: [
                                        { identifier: { equals: vehicleId, mode: 'insensitive' } },
                                        { name: { equals: vehicleId, mode: 'insensitive' } },
                                        { id: vehicleId }
                                    ]
                                },
                                select: { id: true, identifier: true, name: true }
                            });

                            if (vehicle) {
                                logger.info(`  🔍 Vehículo encontrado por identifier/name: "${vehicleId}" -> id=${vehicle.id} (identifier=${vehicle.identifier}, name=${vehicle.name})`);

                                sessionsInDB = await prisma.session.findMany({
                                    where: {
                                        organizationId,
                                        vehicleId: vehicle.id,
                                        startTime: {
                                            gte: dateFrom,
                                            lt: dateToExclusive // ✅ Usar < (exclusivo)
                                        }
                                    },
                                    select: {
                                        id: true,
                                        startTime: true,
                                        endTime: true,
                                        vehicleId: true
                                    }
                                });
                            } else {
                                logger.warn(`  ⚠️ No se encontró vehículo con identifier/name/id="${vehicleId}" en organización ${organizationId}`);
                            }
                        }

                        sessionIds = sessionsInDB.map(s => s.id);

                        if (sessionIds.length > 0) {
                            logger.info(`  ✅ Encontradas ${sessionIds.length} sesiones en BD para usar segmentos persistidos:`, {
                                sessionIds: sessionIds.slice(0, 5), // Mostrar solo los primeros 5
                                total: sessionIds.length,
                                vehicleIdUsed: sessionsInDB[0]?.vehicleId,
                                dateRange: {
                                    from: dateFrom.toISOString(),
                                    toExclusive: dateToExclusive.toISOString()
                                }
                            });
                        } else {
                            logger.warn(`  ⚠️ No se encontraron sesiones en BD para vehicleId=${vehicleId}, date=${dateStr}. Se recalculará desde datos en bruto.`, {
                                dateRange: {
                                    from: dateFrom.toISOString(),
                                    toExclusive: dateToExclusive.toISOString()
                                }
                            });
                        }
                    } else {
                        logger.warn(`  ⚠️ Faltan datos para buscar sesiones: orgId=${!!organizationId}, vehicleId=${!!vehicleId}, date=${!!dateStr}`);
                    }
                } catch (error) {
                    logger.warn(`⚠️ Error buscando sesiones en BD: ${error instanceof Error ? error.message : String(error)}`, { error: error instanceof Error ? error.stack : undefined });
                }

                if (sessionIds.length > 0) {
                    try {
                        // ✅ CORRECCIÓN CRÍTICA: Usar EXACTAMENTE la misma lógica que Panel de Control
                        const organizationId = req.orgId;
                        const dateStr = debugMetrics.date;

                        if (organizationId) {
                            // ✅ CORRECCIÓN: Usar MISMA lógica de fechas que Panel de Control
                            const dateFrom = dateStr ? (() => {
                                const d = new Date(dateStr);
                                d.setHours(0, 0, 0, 0);
                                return d;
                            })() : undefined;

                            const dateToExclusive = dateStr ? (() => {
                                const toDate = new Date(dateStr);
                                const exclusive = new Date(toDate.getTime());
                                exclusive.setDate(exclusive.getDate() + 1); // Día siguiente (exclusivo)
                                return exclusive;
                            })() : undefined;

                            // Obtener vehicleId real si se encontró por identifier/name
                            let realVehicleId: string | undefined = vehicleId;
                            if (vehicleId && vehicleId !== 'DESCONOCIDO') {
                                const vehicle = await prisma.vehicle.findFirst({
                                    where: {
                                        organizationId,
                                        OR: [
                                            { identifier: { equals: vehicleId, mode: 'insensitive' } },
                                            { name: { equals: vehicleId, mode: 'insensitive' } },
                                            { id: vehicleId }
                                        ]
                                    },
                                    select: { id: true }
                                });
                                if (vehicle) {
                                    realVehicleId = vehicle.id;
                                }
                            }

                            // ✅ CORRECCIÓN: Para Visor de Formación, mostrar JORNADA COMPLETA de sesiones
                            // NO recortar al día calendario - si una sesión cruza medianoche, mostrar toda la jornada
                            // Esto es diferente del Panel de Control que recorta al día para estadísticas
                            const timelineResult = await kpiTimelineService.getOperationalTimelineAggregation({
                                organizationId,
                                sessionIds,
                                vehicleIds: realVehicleId ? [realVehicleId] : undefined,
                                // ✅ NO pasar dateFrom/dateToExclusive para mostrar jornada completa
                                dateFrom: undefined,
                                dateToExclusive: undefined
                            });

                            const { durations, counts, totalSeconds } = timelineResult;

                            // Verificar si hay datos válidos (no todos en 0)
                            const totalSegundos = durations[0] + durations[1] + durations[2] + durations[3] + durations[5];

                            if (totalSegundos > 0) {
                                usarSegmentosPersistidos = true;
                                tiemposDesdePersistidos = {
                                    durations,
                                    counts,
                                    totalSeconds
                                };
                                logger.info(`  ✅ CLAVES: Usando MISMA lógica que Panel de Control (${sessionIds.length} sesiones, ${totalSegundos}s total)`);
                            }
                        }
                    } catch (error) {
                        logger.warn(`⚠️ No se pudieron obtener segmentos persistidos, recalculando desde datos en bruto: ${error instanceof Error ? error.message : String(error)}`, { error: error instanceof Error ? error.stack : undefined });
                    }
                }

                if (usarSegmentosPersistidos && tiemposDesdePersistidos) {
                    // ✅ Usar datos desde timeline service (EXACTAMENTE igual que Panel de Control)
                    const { durations, counts, totalSeconds } = tiemposDesdePersistidos;

                    const distribucionConPorcentaje: Record<number, { cantidad: number; duracionTotal: number; porcentaje: number }> = {
                        0: { cantidad: counts[0] || 0, duracionTotal: durations[0] || 0, porcentaje: 0 },
                        1: { cantidad: counts[1] || 0, duracionTotal: durations[1] || 0, porcentaje: 0 },
                        2: { cantidad: counts[2] || 0, duracionTotal: durations[2] || 0, porcentaje: 0 },
                        3: { cantidad: counts[3] || 0, duracionTotal: durations[3] || 0, porcentaje: 0 },
                        5: { cantidad: counts[5] || 0, duracionTotal: durations[5] || 0, porcentaje: 0 }
                    };

                    const tiempoTotal = totalSeconds;
                    for (const claveNum of [0, 1, 2, 3, 5]) {
                        distribucionConPorcentaje[claveNum].porcentaje = tiempoTotal > 0
                            ? Math.round((distribucionConPorcentaje[claveNum].duracionTotal / tiempoTotal) * 1000) / 10
                            : 0;
                    }

                    // ✅ CORRECCIÓN: Obtener TODOS los segmentos de las sesiones (jornada completa)
                    // NO filtrar por fecha para mostrar la jornada operativa completa
                    const segmentosPersistidos = await kpisRepository.fetchOperationalSegments({
                        sessionIds,
                        // ✅ NO pasar dateFrom/dateToExclusive para obtener jornada completa
                        dateFrom: undefined,
                        dateToExclusive: undefined
                    });

                    const CLAVES_NOMBRES: Record<number, string> = {
                        0: 'TALLER',
                        1: 'PARQUE',
                        2: 'EMERGENCIA',
                        3: 'INCENDIO',
                        5: 'REGRESO'
                    };

                    debugMetrics.claves = {
                        segmentos: segmentosPersistidos.map(s => ({
                            clave: s.clave,
                            nombre: CLAVES_NOMBRES[s.clave] || `CLAVE_${s.clave}`,
                            startTime: s.startTime.toISOString(),
                            endTime: (s.endTime || s.startTime).toISOString(),
                            duracionSegundos: Math.round(((s.endTime || s.startTime).getTime() - s.startTime.getTime()) / 1000)
                        })),
                        distribucion: distribucionConPorcentaje,
                        tiempoTotal: tiempoTotal,
                        analisis_time_ms: Date.now() - clavesStart
                    };

                    logger.info(`  🔑 CLAVES (desde timeline service - igual que Panel): ${segmentosPersistidos.length} segmentos`, {
                        distribucion: distribucionConPorcentaje,
                        detalles: {
                            clave0: `${formatearTiempo(durations[0])} (${durations[0]}s)`,
                            clave1: `${formatearTiempo(durations[1])} (${durations[1]}s)`,
                            clave2: `${formatearTiempo(durations[2])} (${durations[2]}s)`,
                            clave3: `${formatearTiempo(durations[3])} (${durations[3]}s)`,
                            clave5: `${formatearTiempo(durations[5])} (${durations[5]}s)`,
                            total: `${formatearTiempo(totalSeconds)} (${totalSeconds}s)`
                        }
                    });
                } else {
                    // ✅ Fallback: Recalcular desde datos en bruto (comportamiento original)
                    // ✅ NUEVO: Obtener geofences de la organización (si están disponibles)
                    let geofences: { parques: GeofenceNormalizada[]; talleres: GeofenceNormalizada[] } | undefined;
                    try {
                        const organizationId = req.orgId;
                        if (organizationId) {
                            // ✅ Cargar geocercas con geometry_postgis convertido a GeoJSON
                            const geofencesRawWithGeo = await prisma.$queryRaw<Array<{
                                id: string;
                                name: string;
                                tag: string | null;
                                geometry: Record<string, unknown> | null;
                                geometry_postgis_json: Record<string, unknown> | null;
                                geometryCenter: Record<string, unknown> | null;
                                geometryRadius: number | null;
                            }>>`
                                SELECT
                                    id,
                                    name,
                                    tag,
                                    geometry,
                                    ST_AsGeoJSON(geometry_postgis)::json AS geometry_postgis_json,
                                    "geometryCenter",
                                    "geometryRadius"
                                FROM "Geofence"
                                WHERE "organizationId" = ${organizationId}
                                  AND enabled = true
                            `;

                            // Preferir geometry_postgis si existe; si no, usar geometry
                            const geofencesRaw = geofencesRawWithGeo.map(g => ({
                                id: g.id,
                                name: g.name,
                                tag: g.tag,
                                geometry: g.geometry_postgis_json || g.geometry,
                                geometryCenter: g.geometryCenter,
                                geometryRadius: g.geometryRadius
                            }));

                            // Normalizar geocercas (simplificado para Debug)
                            let parques: GeofenceNormalizada[] = [];
                            let talleres: GeofenceNormalizada[] = [];

                            // ✅ Usar normalizarGeocercas oficial (adaptado a lat/lon para debug)
                            const normalizedGeofences = normalizarGeocercasShared(geofencesRaw);

                            for (const normalized of normalizedGeofences) {
                                // ✅ Filtro case-insensitive para tags
                                const tagUpper = (normalized.tag ?? '').toUpperCase();
                                if (tagUpper === 'PARQUE') {
                                    parques.push({
                                        id: normalized.id,
                                        name: normalized.name,
                                        tag: normalized.tag,
                                        centerLat: normalized.centerLat,
                                        centerLon: normalized.centerLon,
                                        radiusMeters: normalized.radiusMeters,
                                        polygonCoordinates: normalized.polygonCoordinates // ✅ NUEVO: Incluir polígono
                                    });
                                } else if (tagUpper === 'TALLER') {
                                    talleres.push({
                                        id: normalized.id,
                                        name: normalized.name,
                                        tag: normalized.tag,
                                        centerLat: normalized.centerLat,
                                        centerLon: normalized.centerLon,
                                        radiusMeters: normalized.radiusMeters,
                                        polygonCoordinates: normalized.polygonCoordinates // ✅ NUEVO: Incluir polígono
                                    });
                                } else {
                                    // Si no tiene tag, asumir parque para evitar 0% PARQUE
                                    parques.push({
                                        id: normalized.id,
                                        name: normalized.name,
                                        tag: 'PARQUE',
                                        centerLat: normalized.centerLat,
                                        centerLon: normalized.centerLon,
                                        radiusMeters: normalized.radiusMeters,
                                        polygonCoordinates: normalized.polygonCoordinates
                                    });
                                }
                            }

                            if (parques.length > 0 || talleres.length > 0) {
                                geofences = { parques, talleres };
                                logger.info(`📍 Geocercas cargadas para Debug: ${parques.length} parques, ${talleres.length} talleres`);
                                geofencesDebug = [...parques, ...talleres];
                                geofencesForMap = [
                                    ...parques.map(p => ({
                                        id: p.id,
                                        name: p.name,
                                        type: 'PARQUE',
                                        polygon: p.polygonCoordinates && p.polygonCoordinates[0] && p.polygonCoordinates[0].length > 2
                                            ? p.polygonCoordinates[0]
                                            : circleToPolygon(p.centerLat, p.centerLon, p.radiusMeters || 50)
                                    })),
                                    ...talleres.map(t => ({
                                        id: t.id,
                                        name: t.name,
                                        type: 'TALLER',
                                        polygon: t.polygonCoordinates && t.polygonCoordinates[0] && t.polygonCoordinates[0].length > 2
                                            ? t.polygonCoordinates[0]
                                            : circleToPolygon(t.centerLat, t.centerLon, t.radiusMeters || 50)
                                    }))
                                ];
                            }
                        }
                    } catch (error) {
                        logger.warn(`⚠️ No se pudieron cargar geocercas para Debug: ${error instanceof Error ? error.message : String(error)}`);
                        // Continuar sin geocercas (modo fallback)
                    }

                    const orgId = req.orgId as string | undefined;
                    const clavesAnalisis = await calcularClavesOperativas(gpsPuntos, rotMediciones, geofences, orgId);

                    // Calcular porcentajes
                    const distribucionConPorcentaje: Record<number, { cantidad: number; duracionTotal: number; porcentaje: number }> = {};
                    for (const [clave, datos] of Object.entries(clavesAnalisis.distribucion)) {
                        const claveNum = parseInt(clave);
                        distribucionConPorcentaje[claveNum] = {
                            cantidad: datos.cantidad,
                            duracionTotal: datos.duracionTotal,
                            porcentaje: clavesAnalisis.tiempoTotal > 0
                                ? Math.round((datos.duracionTotal / clavesAnalisis.tiempoTotal) * 1000) / 10
                                : 0
                        };
                    }

                    debugMetrics.claves = {
                        segmentos: clavesAnalisis.segmentos.map(s => ({
                            clave: s.clave,
                            nombre: s.nombre,
                            startTime: s.startTime.toISOString(),
                            endTime: s.endTime.toISOString(),
                            duracionSegundos: s.duracionSegundos
                        })),
                        distribucion: distribucionConPorcentaje,
                        tiempoTotal: clavesAnalisis.tiempoTotal,
                        analisis_time_ms: Date.now() - clavesStart
                    };

                    logger.info(`  🔑 CLAVES (recalculadas): ${clavesAnalisis.segmentos.length} segmentos`, clavesAnalisis.distribucion);
                }
            }
        } catch (error) {
            debugMetrics.errors.push(`Error analizando claves: ${error instanceof Error ? error.message : String(error)}`);
            logger.error('❌ Error analizando claves:', error);
        }

        // ========== FASE 8: ANALIZAR VELOCIDAD (PRODUCCIÓN) ==========
        const velocidadStart = Date.now();
        try {
            if (gpsPuntos.length > 0) {
                // ✅ REFACTORIZADO: Usar datos ya parseados
                // ✅ PRODUCCIÓN: Usar función con límites de camiones y TomTom (misma lógica que producción)
                const velocidadAnalisis = await analizarVelocidadProduccion(gpsPuntos, rotMediciones);

                debugMetrics.velocidad = {
                    velocidadMaxima: velocidadAnalisis.velocidadMaxima,
                    velocidadMedia: velocidadAnalisis.velocidadMedia,
                    velocidadMediaEnMovimiento: velocidadAnalisis.velocidadMediaEnMovimiento,
                    distanciaTotal: velocidadAnalisis.distanciaTotal,
                    tiempoEnMovimiento: velocidadAnalisis.tiempoEnMovimiento,
                    tiempoParado: velocidadAnalisis.tiempoParado,
                    violaciones: velocidadAnalisis.violaciones.map(v => ({
                        timestamp: v.timestamp.toISOString(),
                        velocidad: v.velocidad,
                        limite: v.limite,       // ✅ NUEVO
                        exceso: v.exceso,       // ✅ NUEVO
                        tipoVia: v.tipoVia,     // ✅ NUEVO
                        tipo: v.tipo,
                        lat: v.lat,
                        lon: v.lon,
                        contexto: v.contexto   // ✅ NUEVO: Contexto para auditoría
                    })),
                    excesosLeves: velocidadAnalisis.excesosLeves,
                    excesosModerados: velocidadAnalisis.excesosModerados,
                    excesosGraves: velocidadAnalisis.excesosGraves,
                    limitesUsados: velocidadAnalisis.limitesUsados, // ✅ NUEVO
                    velocidadMaximaContexto: velocidadAnalisis.velocidadMaximaContexto, // ✅ NUEVO: Contexto de velocidad máxima
                    analisis_time_ms: Date.now() - velocidadStart
                };

                logger.info(`  🚗 VELOCIDAD (PRODUCCIÓN): max=${velocidadAnalisis.velocidadMaxima} km/h, distancia=${velocidadAnalisis.distanciaTotal.toFixed(2)} km, excesos=${velocidadAnalisis.violaciones.length}`);
            }
        } catch (error) {
            debugMetrics.errors.push(`Error analizando velocidad: ${error instanceof Error ? error.message : String(error)}`);
            logger.error('❌ Error analizando velocidad:', error);
        }

        // ========== FASE 8.5: TIMELINE OPERATIVA UNIFICADA ==========
        try {
            if (gpsPuntos.length > 0) {
                const orderedGPS = [...gpsPuntos].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
                const orderedRot = [...rotMediciones].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
                const parques = geofencesDebug.filter(g => (g.tag ?? '').toUpperCase() === 'PARQUE');
                const talleres = geofencesDebug.filter(g => (g.tag ?? '').toUpperCase() === 'TALLER');
                let rotIdx = 0;
                let lastRot: 'ON' | 'OFF' | 'UNKNOWN' = 'UNKNOWN';
                let prevTime: Date | null = null;
                let stationaryAccum = 0; // segundos parado

                // ✅ NUEVO: Acumulados por clave operativa
                const accumulatedTimes: Record<number, number> = {
                    0: 0, // TALLER
                    1: 0, // PARQUE
                    2: 0, // EMERGENCIA
                    3: 0, // INCENDIO
                    5: 0  // REGRESO
                };
                let prevInGeofence = false;
                let prevGeofenceId: string | undefined = undefined;

                const isRotOn = (state: string | number): boolean => {
                    if (state === null || state === undefined) return false;
                    if (typeof state === 'string') {
                        const s = state.toLowerCase();
                        return s === 'on' || s === '1' || s === '2' || s === 'true';
                    }
                    return state === 1 || state === 2;
                };

                for (let i = 0; i < orderedGPS.length; i++) {
                    const p = orderedGPS[i];
                    const timeMs = p.timestamp.getTime();
                    // ✅ FIX: Limitar deltaTime a máximo 300 segundos (5 min) para evitar saltos enormes
                    // Si hay un gap mayor, probablemente es un error de datos o un salto no válido
                    const rawDeltaTime = prevTime ? (timeMs - prevTime.getTime()) / 1000 : 0;
                    const deltaTime = rawDeltaTime > 0 && rawDeltaTime <= 300 ? rawDeltaTime : 0;

                    while (rotIdx < orderedRot.length && orderedRot[rotIdx].timestamp.getTime() <= timeMs) {
                        lastRot = isRotOn(orderedRot[rotIdx].state) ? 'ON' : 'OFF';
                        rotIdx++;
                    }

                    const speedKmh = p.speed ?? null;

                    // ✅ ALINEADO CON PRODUCCIÓN: Calcular distancia desde punto anterior
                    let distanceMeters = 0;
                    if (prevTime && timelinePoints.length > 0) {
                        const prevPoint = timelinePoints[timelinePoints.length - 1];
                        // Calcular distancia usando haversine
                        const R = 6371000; // Radio de la Tierra en metros
                        const lat1 = prevPoint.lat * Math.PI / 180;
                        const lat2 = (p.latitude ?? 0) * Math.PI / 180;
                        const deltaLat = lat2 - lat1;
                        const deltaLon = ((p.longitude ?? 0) - prevPoint.lon) * Math.PI / 180;
                        const a = Math.sin(deltaLat / 2) * Math.sin(deltaLat / 2) +
                            Math.cos(lat1) * Math.cos(lat2) *
                            Math.sin(deltaLon / 2) * Math.sin(deltaLon / 2);
                        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                        distanceMeters = R * c;
                    }

                    // ✅ ALINEADO CON PRODUCCIÓN: Determinar estado de movimiento
                    // MOVEMENT_SPEED_THRESHOLD_KMH = 8, MOVEMENT_DISTANCE_THRESHOLD_METERS = 50
                    const movement: 'moving' | 'stationary' = (speedKmh !== null && speedKmh >= 8) || distanceMeters >= 50
                        ? 'moving'
                        : 'stationary';

                    prevTime = p.timestamp;

                    let inParque = false;
                    let inTaller = false;
                    let geofenceHit: GeofenceNormalizada | undefined;

                    for (const gf of parques) {
                        if (p.latitude !== null && p.longitude !== null && estaDentroGeocercaDebug(gf, p.latitude, p.longitude)) {
                            inParque = true;
                            geofenceHit = gf;
                            break;
                        }
                    }
                    if (!inParque) {
                        for (const gf of talleres) {
                            if (p.latitude !== null && p.longitude !== null && estaDentroGeocercaDebug(gf, p.latitude, p.longitude)) {
                                inTaller = true;
                                geofenceHit = gf;
                                break;
                            }
                        }
                    }

                    // ✅ ALINEADO CON PRODUCCIÓN: Usar misma lógica que determineOperationalKeyFromContext
                    let opKey: 0 | 1 | 2 | 3 | 5 = 5;

                    // 1. Si está en parque, siempre PARQUE (clave 1)
                    if (inParque) {
                        opKey = 1;
                    }
                    // 2. Si está en taller y parado sin rotativo → TALLER
                    else if (inTaller && movement === 'stationary' && lastRot !== 'ON') {
                        opKey = 0;
                    }
                    // 3. Si rotativo ON (1 o 2) fuera de parque → EMERGENCIA/INCENDIO según movimiento
                    else if (lastRot === 'ON') {
                        // ✅ ALINEADO: En producción, INCENDIO es cuando movement === 'stationary'
                        // Pero luego se corrige si speed >= 8 (línea 487-489 de OperationalKeyCalculator.ts)
                        opKey = movement === 'moving' ? 2 : 3;

                        // ✅ ALINEADO: Corrección adicional: si speed >= 8, forzar EMERGENCIA incluso si estaba parado
                        if (speedKmh !== null && speedKmh >= 8) {
                            opKey = 2;
                        }
                    }
                    // 4. Si rotativo OFF o desconocido fuera de parque → REGRESO
                    else {
                        opKey = 5;
                    }

                    // ✅ FIX: Calcular acumulados (sumar tiempo del punto anterior a su clave)
                    // Solo sumar si deltaTime es válido (mayor a 0 y menor o igual a 300 segundos)
                    if (i > 0 && deltaTime > 0) {
                        const prevPoint = timelinePoints[timelinePoints.length - 1];
                        // ✅ FIX: Asegurar que la clave existe en accumulatedTimes
                        if (prevPoint.opKey in accumulatedTimes) {
                            accumulatedTimes[prevPoint.opKey] += deltaTime;
                        }
                    }

                    // ✅ NUEVO: Detectar transiciones de geocerca
                    const currentInGeofence = inParque || inTaller;
                    let geofenceEvent: { type: 'ENTER' | 'EXIT'; geofenceId: string; geofenceName?: string } | undefined = undefined;

                    if (i > 0) {
                        if (!prevInGeofence && currentInGeofence && geofenceHit) {
                            // ENTER
                            geofenceEvent = {
                                type: 'ENTER',
                                geofenceId: geofenceHit.id,
                                geofenceName: geofenceHit.name
                            };
                        } else if (prevInGeofence && !currentInGeofence && prevGeofenceId) {
                            // EXIT
                            geofenceEvent = {
                                type: 'EXIT',
                                geofenceId: prevGeofenceId,
                                geofenceName: timelinePoints[timelinePoints.length - 1]?.geofenceName
                            };
                        }
                    }

                    prevInGeofence = currentInGeofence;
                    prevGeofenceId = geofenceHit?.id;

                    timelinePoints.push({
                        idx: timelinePoints.length,
                        tMs: timeMs,
                        timestamp: p.timestamp.toISOString(),
                        lat: p.latitude ?? 0,
                        lon: p.longitude ?? 0,
                        speedKmh,
                        rotativo: lastRot,
                        opKey,
                        inGeofence: currentInGeofence,
                        geofenceId: geofenceHit?.id,
                        geofenceName: geofenceHit?.name,
                        geofenceTag: geofenceHit?.tag || null,
                        geofenceEvent, // ✅ NUEVO: Evento de transición
                        accumulatedTimes: { ...accumulatedTimes } // ✅ NUEVO: Copia de acumulados hasta este punto
                    });
                }

                const idxByTime = (ts: Date): number | undefined => findNearestIdxByTime(timelinePoints, ts.getTime());

                debugMetrics.incidenciasEstabilidad.eventos = (debugMetrics.incidenciasEstabilidad.eventos || []).map(e => {
                    const ts = new Date(e.timestamp);
                    const anchorIdx = idxByTime(ts);
                    return { ...e, anchorIdx };
                });

                debugMetrics.velocidad.violaciones = (debugMetrics.velocidad.violaciones || []).map(v => {
                    const ts = new Date(v.timestamp);
                    const anchorIdx = idxByTime(ts);
                    return { ...v, anchorIdx };
                });

                if (debugMetrics.ruta?.eventosGeocerca) {
                    debugMetrics.ruta.eventosGeocerca = debugMetrics.ruta.eventosGeocerca.map(ev => {
                        const ts = new Date(ev.timestamp);
                        const anchorIdx = idxByTime(ts);
                        return { ...ev, anchorIdx };
                    });
                }

                // ✅ MEJORADO: Añadir startIdx, endIdx y labelHuman a segmentos
                debugMetrics.claves.segmentos = (debugMetrics.claves.segmentos || []).map(s => {
                    const startTs = new Date(s.startTime);
                    const endTs = new Date(s.endTime);
                    const startIdx = idxByTime(startTs);
                    const endIdx = idxByTime(endTs);
                    const anchorIdx = startIdx ?? idxByTime(startTs);

                    // Generar labelHuman descriptivo
                    const nombreClave = s.nombre || `CLAVE_${s.clave}`;
                    let labelHuman = nombreClave;

                    // Buscar información del segmento en timeline para enriquecer label
                    if (startIdx !== undefined && startIdx < timelinePoints.length) {
                        const startPoint = timelinePoints[startIdx];
                        const midIdx = startIdx !== undefined && endIdx !== undefined
                            ? Math.floor((startIdx + endIdx) / 2)
                            : startIdx;
                        const midPoint = midIdx !== undefined && midIdx < timelinePoints.length
                            ? timelinePoints[midIdx]
                            : startPoint;

                        // Añadir información contextual
                        const parts: string[] = [nombreClave];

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
                        ...s,
                        anchorIdx,
                        startIdx: startIdx ?? undefined,
                        endIdx: endIdx ?? undefined,
                        labelHuman
                    };
                });

                debugMetrics.timeline = timelinePoints;
            }
        } catch (error) {
            debugMetrics.errors.push(`Error construyendo timeline: ${error instanceof Error ? error.message : String(error)}`);
            logger.error('❌ Error construyendo timeline:', error);
        }

        // ========== FASE 9: CONSTRUIR RUTA PARA MAPA ==========
        try {
            if (gpsPuntos.length > 0) {
                // ✅ REFACTORIZADO: Usar RouteBuilder con datos ya parseados
                const rutaData = RouteBuilder.construir(
                    gpsPuntos,
                    debugMetrics.incidenciasEstabilidad.eventos,
                    debugMetrics.velocidad.violaciones
                );

                // ✅ NUEVO: Detectar entradas/salidas de geocerca en debug
                let eventosGeocerca: Array<{
                    geofenceId: string;
                    geofenceName?: string;
                    type: 'ENTER' | 'EXIT';
                    lat: number;
                    lon: number;
                    timestamp: string;
                }> = [];

                if (geofencesDebug.length > 0) {
                    const ordered = [...gpsPuntos].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
                    const stateMap = new Map<string, boolean>();
                    for (const gf of geofencesDebug) {
                        stateMap.set(gf.id, false);
                    }

                    for (const p of ordered) {
                        for (const gf of geofencesDebug) {
                            const wasInside = stateMap.get(gf.id) || false;
                            const isInside = estaDentroGeocercaDebug(gf, p.latitude, p.longitude);

                            if (isInside && !wasInside) {
                                eventosGeocerca.push({
                                    geofenceId: gf.id,
                                    geofenceName: gf.name,
                                    type: 'ENTER',
                                    lat: p.latitude,
                                    lon: p.longitude,
                                    timestamp: p.timestamp.toISOString()
                                });
                            }

                            if (!isInside && wasInside) {
                                eventosGeocerca.push({
                                    geofenceId: gf.id,
                                    geofenceName: gf.name,
                                    type: 'EXIT',
                                    lat: p.latitude,
                                    lon: p.longitude,
                                    timestamp: p.timestamp.toISOString()
                                });
                            }

                            stateMap.set(gf.id, isInside);
                        }
                    }
                }

                const rutaEnriquecida = {
                    ...rutaData,
                    geocercas: geofencesForMap,
                    eventosGeocerca
                };

                debugMetrics.ruta = rutaEnriquecida;
            }
        } catch (error) {
            debugMetrics.errors.push(`Error construyendo ruta: ${error instanceof Error ? error.message : String(error)}`);
            logger.error('❌ Error construyendo ruta:', error);
        }

        // ========== FASE 9.5: TRAZAS DE GEO Y MATCH ==========
        try {
            const lonLatOrderDetected = detectarOrdenCoordenadas(gpsPuntos);
            const geofenceMatchStats: Array<{ geofenceId: string; name: string; inside: number; total: number; percentInside: number }> = [];
            const samplePointsInsidePark: Array<{ lat: number; lon: number; timestamp?: string; geofenceId?: string; inside: boolean }> = [];

            if (geofencesDebug.length > 0 && gpsPuntos.length > 0) {
                const sampleEvery = Math.max(1, Math.floor(gpsPuntos.length / 500));

                for (const gf of geofencesDebug) {
                    let inside = 0;
                    let total = 0;
                    const rings = gf.polygonCoordinates;
                    const bbox = rings ? bboxFromPolygon(rings) : null;

                    for (let i = 0; i < gpsPuntos.length; i += sampleEvery) {
                        const p = gpsPuntos[i];
                        if (p.latitude === null || p.longitude === null) continue;
                        if (bbox && !pointInBbox(p.latitude, p.longitude, bbox)) continue;
                        total++;
                        const isInside = estaDentroGeocercaDebug(gf, p.latitude, p.longitude);
                        if (isInside) inside++;
                    }

                    const percentInside = total > 0 ? Math.round((inside / total) * 1000) / 10 : 0;
                    geofenceMatchStats.push({
                        geofenceId: gf.id,
                        name: gf.name,
                        inside,
                        total,
                        percentInside
                    });
                }

                const parques = geofencesDebug.filter(g => (g.tag ?? '').toUpperCase() === 'PARQUE');
                if (parques.length > 0) {
                    const park = parques[0];
                    const bbox = park.polygonCoordinates ? bboxFromPolygon(park.polygonCoordinates) : null;
                    let collected = 0;
                    for (const p of gpsPuntos) {
                        if (collected >= 5) break;
                        if (p.latitude === null || p.longitude === null) continue;
                        if (bbox && !pointInBbox(p.latitude, p.longitude, bbox)) continue;
                        const inside = estaDentroGeocercaDebug(park, p.latitude, p.longitude);
                        samplePointsInsidePark.push({
                            lat: p.latitude,
                            lon: p.longitude,
                            timestamp: p.timestamp.toISOString(),
                            geofenceId: park.id,
                            inside
                        });
                        collected++;
                    }
                }
            }

            const stabilityMatched = {
                matched: debugMetrics.incidenciasEstabilidad.eventos.length,
                total: estMediciones.length
            };
            const speedViolationMatched = {
                matched: debugMetrics.velocidad.violaciones.length,
                total: debugMetrics.velocidad.violaciones.length
            };

            debugTrace = {
                samplePointsInsidePark,
                geofenceMatchStats,
                lonLatOrderDetected,
                stabilityMatched,
                speedViolationMatched,
                matchingConfig: {
                    deltaEstabilidadMs: DELTA_ESTABILIDAD_MS,
                    deltaRotativoMs: DELTA_ROTATIVO_MS,
                    deltaVelocidadMs: DELTA_VELOCIDAD_MS
                }
            };
        } catch (error) {
            logger.warn('⚠️ No se pudo construir debugTrace de geocercas/match', { error });
        }

        // ========== FASE 10: GENERAR NARRATIVAS DE CADA SALIDA ==========
        const narrativasStart = Date.now();
        try {
            // Generar narrativas a partir de las sesiones correlacionadas
            const correlatedSessions = debugMetrics.sessions.session_details || [];

            if (correlatedSessions.length > 0 && gpsPuntos.length > 0 && rotMediciones.length > 0) {
                // ✅ REFACTORIZADO: Usar datos ya parseados (sin duplicación)

                // ✅ REFACTORIZADO: Usar NarrativeGenerator
                const narrativasResult = await NarrativeGenerator.generar(
                    correlatedSessions,
                    gpsPuntos,
                    rotMediciones,
                    geocodificar,
                    geocodificarCoordenadas
                );

                debugMetrics.narrativas.salidas = narrativasResult.salidas;
                debugMetrics.narrativas.totalSalidas = narrativasResult.totalSalidas;
                debugMetrics.narrativas.totalIntervenciones = narrativasResult.totalIntervenciones;
                debugMetrics.narrativas.resumenDia = narrativasResult.resumenDia;

                logger.info(`  📝 NARRATIVAS: ${narrativasResult.totalSalidas} salidas, ${narrativasResult.totalIntervenciones} intervenciones en ${Date.now() - narrativasStart}ms`);
            }
        } catch (error) {
            debugMetrics.errors.push(`Error generando narrativas: ${error instanceof Error ? error.message : String(error)}`);
            logger.error('❌ Error generando narrativas:', error);
        }

        // ========== FASE 11: CALCULAR RESUMEN ==========
        debugMetrics.duration_ms = Date.now() - startTime;
        debugMetrics.summary.sesiones_detectadas = Math.max(
            debugMetrics.sessions.gps_sessions,
            debugMetrics.sessions.estabilidad_sessions,
            debugMetrics.sessions.rotativo_sessions
        );
        debugMetrics.summary.sesiones_validas = debugMetrics.sessions.valid_sessions;
        debugMetrics.summary.sesiones_rechazadas = debugMetrics.sessions.invalid_sessions;
        debugMetrics.debugTrace = debugTrace;

        // ✅ NUEVO: Incluir nuevas métricas en resumen
        debugMetrics.summary.incidencias_totales = debugMetrics.incidenciasEstabilidad.total;
        debugMetrics.summary.excesos_velocidad =
            debugMetrics.velocidad.excesosLeves +
            debugMetrics.velocidad.excesosModerados +
            debugMetrics.velocidad.excesosGraves;
        debugMetrics.summary.tiempo_emergencia = debugMetrics.claves.distribucion[2]?.duracionTotal || 0;
        debugMetrics.summary.tiempo_incendio = debugMetrics.claves.distribucion[3]?.duracionTotal || 0;

        // Determinar calidad general basándose en múltiples factores
        const incidenciasGraves = debugMetrics.incidenciasEstabilidad.porSeveridad['GRAVE'] || 0;
        const excesosGraves = debugMetrics.velocidad.excesosGraves;

        if (debugMetrics.errors.length > 0) {
            debugMetrics.summary.calidad_general = 'ERROR';
        } else if (debugMetrics.sessions.valid_sessions === 0) {
            debugMetrics.summary.calidad_general = 'MALA';
        } else if (incidenciasGraves > 5 || excesosGraves > 10) {
            debugMetrics.summary.calidad_general = 'MALA';
        } else if (debugMetrics.sessions.invalid_sessions > debugMetrics.sessions.valid_sessions) {
            debugMetrics.summary.calidad_general = 'REGULAR';
        } else if (incidenciasGraves > 0 || excesosGraves > 0 || debugMetrics.warnings.length > 5) {
            debugMetrics.summary.calidad_general = 'BUENA';
        } else {
            debugMetrics.summary.calidad_general = 'EXCELENTE';
        }

        // ✅ CORRECCIÓN CRÍTICA: Resumen amigable (modo bomberos) - Usar EXACTAMENTE los mismos datos que Panel de Control
        // ✅ IMPORTANTE: Usar duracionTotal directamente desde distribucion (ya viene del timeline service)
        const clavesResumidas = Object.entries(debugMetrics.claves.distribucion).map(([clave, datos]) => {
            const claveNum = Number(clave);
            const duracionTotal = datos.duracionTotal || 0;
            return {
                clave: claveNum,
                nombre: {
                    0: 'TALLER',
                    1: 'PARQUE',
                    2: 'EMERGENCIA',
                    3: 'INCENDIO',
                    5: 'REGRESO'
                }[claveNum] || `CLAVE_${clave}`,
                minutos: Math.floor(duracionTotal / 60), // Minutos completos (sin redondear)
                segundos: Math.floor(duracionTotal % 60), // Segundos restantes
                duracionTotalSegundos: duracionTotal, // ✅ Segundos totales exactos (desde timeline service)
                porcentaje: datos.porcentaje || 0
            };
        }).sort((a, b) => b.duracionTotalSegundos - a.duracionTotalSegundos);

        // ✅ LOG: Verificar que los datos coinciden
        logger.info('📊 Resumen de claves para visor de formación:', {
            claves: clavesResumidas.map(c => ({
                clave: c.clave,
                nombre: c.nombre,
                segundos: c.duracionTotalSegundos,
                minutos: c.minutos,
                segundosRestantes: c.segundos
            }))
        });

        // ✅ OPTIMIZADO: Limitar arrays grandes para evitar problemas de memoria
        const MAX_TOP_ITEMS = 5;
        const topExcesos = (debugMetrics.velocidad.violaciones || [])
            .sort((a, b) => (b.velocidad || 0) - (a.velocidad || 0))
            .slice(0, MAX_TOP_ITEMS)
            .map(v => ({
                hora: v.timestamp,
                velocidad: v.velocidad,
                limite: v.limite,
                exceso: v.exceso,
                ubicacion: v.lat && v.lon ? `${v.lat.toFixed(4)}, ${v.lon.toFixed(4)}` : undefined
            }));

        const topEstabilidad = (debugMetrics.incidenciasEstabilidad.eventos || [])
            .slice(0, MAX_TOP_ITEMS)
            .map(e => ({
                hora: e.timestamp,
                tipo: e.tipo,
                severidad: e.severidad,
                si: (e.valores as Record<string, unknown>)?.si as number,
                descripcion: e.descripcion
            }));

        debugMetrics.resumenBomberos = {
            fecha: debugMetrics.date,
            vehiculo: debugMetrics.vehicleId,
            calidad: debugMetrics.summary.calidad_general,
            distanciaKm: debugMetrics.velocidad.distanciaTotal,
            velocidadMaxKmh: debugMetrics.velocidad.velocidadMaxima,
            velocidadMediaKmh: debugMetrics.velocidad.velocidadMedia,
            tiempoEnMovimientoMin: Math.round(debugMetrics.velocidad.tiempoEnMovimiento / 60),
            tiempoParadoMin: Math.round(debugMetrics.velocidad.tiempoParado / 60),
            claves: clavesResumidas,
            excesos: {
                total: debugMetrics.velocidad.violaciones.length,
                leves: debugMetrics.velocidad.excesosLeves,
                moderados: debugMetrics.velocidad.excesosModerados,
                graves: debugMetrics.velocidad.excesosGraves,
                top: topExcesos
            },
            estabilidad: {
                totalEventos: debugMetrics.incidenciasEstabilidad.total,
                graves: debugMetrics.incidenciasEstabilidad.porSeveridadAgrupada?.GRAVE || 0,
                moderadas: debugMetrics.incidenciasEstabilidad.porSeveridadAgrupada?.MODERADA || 0,
                leves: debugMetrics.incidenciasEstabilidad.porSeveridadAgrupada?.LEVE || 0,
                top: topEstabilidad
            },
            narrativas: debugMetrics.narrativas.resumenDia || []
        };

        logger.info(`🔍 Análisis DEBUG completado en ${debugMetrics.duration_ms}ms`, {
            calidad: debugMetrics.summary.calidad_general,
            sesionesValidas: debugMetrics.summary.sesiones_validas,
            sesionesRechazadas: debugMetrics.summary.sesiones_rechazadas,
            incidencias: debugMetrics.summary.incidencias_totales,
            excesosVelocidad: debugMetrics.summary.excesos_velocidad,
            tiempoEmergencia: `${Math.round(debugMetrics.summary.tiempo_emergencia / 60)}min`,
            tiempoIncendio: `${Math.round(debugMetrics.summary.tiempo_incendio / 60)}min`
        });

        return res.json({
            success: true,
            data: debugMetrics
        });

    } catch (error) {
        logger.error('❌ Error en análisis DEBUG:', error);
        return res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : String(error),
            duration_ms: Date.now() - startTime
        });
    }
});

/**
 * GET /api/debug/pipeline-status
 * 
 * Obtiene el estado actual del pipeline de ingestión
 */
router.get('/pipeline-status', async (req: Request, res: Response) => {
    try {
        const user = req.user;
        if (!user) return res.status(401).json({ success: false, error: 'Authentication required' });
        const orgId = req.orgId;

        // Verificar que sea ADMIN
        if (user.role !== 'ADMIN') {
            return res.status(403).json({
                success: false,
                error: 'Solo ADMIN puede ver el estado del pipeline'
            });
        }

        // Obtener estadísticas de sesiones
        const [totalSessions, recentSessions, sessionsByStatus] = await Promise.all([
            prisma.session.count({
                where: { organizationId: orgId }
            }),
            prisma.session.findMany({
                where: { organizationId: orgId },
                orderBy: { createdAt: 'desc' },
                take: 10,
                include: {
                    Vehicle: { select: { identifier: true, name: true } },
                    _count: {
                        select: {
                            GpsMeasurement: true,
                            StabilityMeasurement: true,
                            RotativoMeasurement: true,
                            stability_events: true
                        }
                    }
                }
            }),
            prisma.session.groupBy({
                by: ['status'],
                where: { organizationId: orgId },
                _count: true
            })
        ]);

        // Obtener estadísticas de ingestion jobs si existe la tabla
        let ingestionStats: { pending: number; processing: number; completed: number; failed: number } | null = null;
        try {
            const [pending, processing, completed, failed] = await Promise.all([
                prisma.ingestionJob.count({ where: { organizationId: orgId, status: 'PENDING' } }),
                prisma.ingestionJob.count({ where: { organizationId: orgId, status: 'PROCESSING' } }),
                prisma.ingestionJob.count({ where: { organizationId: orgId, status: 'COMPLETED' } }),
                prisma.ingestionJob.count({ where: { organizationId: orgId, status: 'FAILED' } })
            ]);
            ingestionStats = { pending, processing, completed, failed };
        } catch (e) {
            // Tabla no existe
        }

        return res.json({
            success: true,
            data: {
                sessions: {
                    total: totalSessions,
                    byStatus: sessionsByStatus,
                    recent: recentSessions.map(s => ({
                        id: s.id,
                        vehicle: s.Vehicle?.identifier || s.Vehicle?.name || 'Desconocido',
                        sessionNumber: s.sessionNumber,
                        startTime: s.startTime,
                        endTime: s.endTime,
                        status: s.status,
                        measurements: {
                            gps: s._count?.GpsMeasurement || 0,
                            stability: s._count?.StabilityMeasurement || 0,
                            rotativo: s._count?.RotativoMeasurement || 0,
                            events: s._count?.stability_events || 0
                        }
                    }))
                },
                ingestion: ingestionStats
            }
        });

    } catch (error) {
        logger.error('❌ Error obteniendo estado del pipeline:', error);
        return res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : String(error)
        });
    }
});

// ========== INTERFACES ==========

interface DebugMetrics {
    timestamp: string;
    vehicleId: string;
    date: string;
    duration_ms: number;
    debugTrace?: {
        samplePointsInsidePark?: Array<{
            lat: number;
            lon: number;
            timestamp?: string;
            geofenceId?: string;
            inside: boolean;
        }>;
        geofenceMatchStats?: Array<{
            geofenceId: string;
            name: string;
            inside: number;
            total: number;
            percentInside: number;
        }>;
        lonLatOrderDetected?: 'latlon' | 'lonlat' | 'unknown';
        stabilityMatched?: { matched: number; total: number };
        speedViolationMatched?: { matched: number; total: number };
        matchingConfig?: {
            deltaEstabilidadMs: number;
            deltaRotativoMs: number;
            deltaVelocidadMs: number;
        };
    };
    timeline?: TimelinePoint[];

    // ✅ Resumen amigable (modo bomberos)
    resumenBomberos?: {
        fecha: string | null;
        vehiculo: string | null;
        calidad: string | null;
        distanciaKm: number;
        velocidadMaxKmh: number;
        velocidadMediaKmh: number;
        tiempoEnMovimientoMin: number;
        tiempoParadoMin: number;
        claves: Array<{ clave: number; nombre: string; minutos: number; porcentaje: number }>;
        excesos: {
            total: number;
            leves: number;
            moderados: number;
            graves: number;
            top: Array<{ hora: string; velocidad: number; limite: number; exceso: number; ubicacion?: string }>;
        };
        estabilidad: {
            totalEventos: number;
            graves: number;
            moderadas: number;
            leves: number;
            top: Array<{ hora: string; tipo: string; severidad: string; si?: number; descripcion?: string }>;
        };
        narrativas: string[];
    };

    gps: {
        fileName: string | null;
        fileSize: number;
        total_lines: number;
        valid_lines: number;
        invalid_lines: number;
        gaps_detected: number;
        parsing_time_ms: number;
        sessions_detected: number;
        points_per_session: Array<{
            sessionNumber: number;
            startTime: string;
            endTime: string;
            measurements: number;
        }>;
        errors: string[];
        warnings: string[];
    };

    estabilidad: {
        fileName: string | null;
        fileSize: number;
        total_lines: number;
        valid_lines: number;
        invalid_lines: number;
        parsing_time_ms: number;
        sessions_detected: number;
        measurements_per_session: Array<{
            sessionNumber: number;
            startTime: string;
            endTime: string;
            measurements: number;
        }>;
        errors: string[];
        warnings: string[];
    };

    rotativo: {
        fileName: string | null;
        fileSize: number;
        total_lines: number;
        intervals_detected: number;
        parsing_time_ms: number;
        sessions_detected: number;
        inconsistencies: string[];
        errors: string[];
        warnings: string[];
    };

    sessions: {
        gps_sessions: number;
        estabilidad_sessions: number;
        rotativo_sessions: number;
        correlated_sessions: number;
        valid_sessions: number;
        invalid_sessions: number;
        rejected_by_distance: number;
        rejected_by_speed: number;
        rejected_by_no_gps: number;
        correlation_time_ms: number;
        validation_time_ms: number;
        session_details: Array<{
            sessionNumber: number;
            startTime: string;
            endTime: string;
            durationSeconds: number;
            hasEstabilidad: boolean;
            hasGPS: boolean;
            hasRotativo: boolean;
            estabilidadMeasurements: number;
            gpsMeasurements: number;
            rotativoMeasurements: number;
            isValid: boolean;
            invalidReason: string | null;
            observations: string[];
        }>;
    };

    // ✅ NUEVO: Análisis de claves operativas
    claves: {
        segmentos: Array<{
            clave: number;
            nombre: string;
            startTime: string;
            endTime: string;
            duracionSegundos: number;
        }>;
        distribucion: Record<number, { cantidad: number; duracionTotal: number; porcentaje: number }>;
        tiempoTotal: number;
        analisis_time_ms: number;
    };

    // ✅ NUEVO: Análisis de incidencias de estabilidad
    incidenciasEstabilidad: {
        total: number;
        porTipo: Record<string, number>;
        porSeveridad: Record<string, number>;
        // ✅ NUEVO: Severidad agrupada por timestamp (como Dashboard)
        porSeveridadAgrupada?: Record<string, number>;
        timestampsUnicos?: number;
        eventos: Array<{
            tipo: string;
            severidad: string;
            timestamp: string;
            descripcion: string;
            valores: Record<string, number>;
            lat?: number;
            lon?: number;
        }>;
        analisis_time_ms: number;
    };

    // ✅ PRODUCCIÓN: Análisis de velocidad con límites de camiones
    velocidad: {
        velocidadMaxima: number;
        velocidadMedia: number;
        velocidadMediaEnMovimiento: number;
        distanciaTotal: number; // km
        tiempoEnMovimiento: number; // segundos
        tiempoParado: number; // segundos
        violaciones: Array<{
            timestamp: string;
            velocidad: number;
            limite: number;       // ✅ NUEVO: Límite de la vía
            exceso: number;       // ✅ NUEVO: Exceso sobre el límite
            tipoVia: string;      // ✅ NUEVO: Tipo de vía
            tipo: string;         // EXCESO_LEVE/MODERADO/GRAVE
            lat?: number;
            lon?: number;
        }>;
        excesosLeves: number;
        excesosModerados: number;
        excesosGraves: number;
        limitesUsados: Record<string, number>; // ✅ NUEVO: Límites aplicados
        velocidadMaximaContexto?: {
            anterior?: { timestamp: string; velocidad: number; lat?: number; lon?: number };
            posterior?: { timestamp: string; velocidad: number; lat?: number; lon?: number };
        };
        analisis_time_ms: number;
    };

    // ✅ NUEVO: Ruta del recorrido para el mapa
    ruta: {
        puntos: Array<{
            lat: number;
            lon: number;
            speed: number;
            timestamp: string;
        }>;
        eventosEstabilidad: Array<{
            lat: number;
            lon: number;
            tipo: string;
            severidad: string;
            timestamp: string;
            si: number;
        }>;
        eventosVelocidad: Array<{
            lat: number;
            lon: number;
            velocidad: number;
            limite: number;
            exceso: number;
            tipo: string;
            timestamp: string;
        }>;
        bounds: {
            north: number;
            south: number;
            east: number;
            west: number;
        };
        eventosGeocerca?: Array<{ timestamp: string; lat: number; lon: number; [k: string]: unknown }>;
        geocercas?: Array<{ id: string; name: string; polygon?: Array<[number, number]>; type?: string }>;
    };

    // ✅ NUEVO: Narrativas explicativas de cada salida
    narrativas: {
        salidas: Array<{
            numero: number;
            titulo: string;
            horaInicio: string;
            horaFin: string;
            duracionMinutos: number;
            distanciaKm: number;
            intervenciones: Array<{
                hora: string;
                ubicacion: string;
                duracionMinutos: number;
            }>;
            segmentos: Array<{
                tipo: 'departure' | 'arrival' | 'transfer' | 'return' | 'idle';
                tipoNombre: string;
                horaInicio: string;
                horaFin: string;
                duracionSegundos: number;
                distanciaMetros: number;
                rotativoOn: boolean;
                coordInicio: { lat: number; lng: number };
                coordFin: { lat: number; lng: number };
            }>;
            timeline: string[];
            rotativoInicio: boolean;
            rotativoFin: boolean;
        }>;
        resumenDia: string[];
        totalSalidas: number;
        totalIntervenciones: number;
    };

    summary: {
        archivos_procesados: number;
        sesiones_detectadas: number;
        sesiones_validas: number;
        sesiones_rechazadas: number;
        incidencias_totales: number;
        excesos_velocidad: number;
        // ✅ PRODUCCIÓN: Métricas consistentes con DailyOperativeReportTab
        distancia_total_km: number;
        duracion_total_segundos: number;
        velocidad_media_kmh: number;
        velocidad_maxima_kmh: number;
        tiempo_parque: number;      // segundos en clave 1
        tiempo_emergencia: number;  // segundos en clave 2
        tiempo_incendio: number;    // segundos en clave 3
        tiempo_regreso: number;     // segundos en clave 5
        tiempo_rotativo: number;    // segundos con rotativo encendido
        porcentaje_rotativo: number; // % del tiempo fuera de parque
        calidad_general: 'EXCELENTE' | 'BUENA' | 'REGULAR' | 'MALA' | 'ERROR' | 'DESCONOCIDA';
    };

    warnings: string[];
    errors: string[];
}

interface TimelinePoint {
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
        [key: number]: number; // clave operativa -> segundos acumulados
    };
}

/**
 * GET /api/debug/diagnostico-tiempos
 * 
 * Endpoint de diagnóstico para comparar tiempos calculados por diferentes métodos
 * 
 * Query params:
 * - date: YYYY-MM-DD (requerido)
 * - vehicleId: ID o identifier del vehículo (opcional)
 * 
 * Retorna comparación detallada entre:
 * - calcularTiemposPorClave() (suma simple)
 * - kpiTimelineService (Panel de Control, con recortes)
 * - Consulta SQL directa (sin recortes)
 */
router.get('/diagnostico-tiempos', authenticate, requireOrg, async (req: Request, res: Response) => {
    try {
        const organizationId = req.orgId;
        if (!organizationId) return res.status(401).json({ success: false, error: 'Organization context required' });
        const dateStr = req.query.date as string; // YYYY-MM-DD
        const vehicleId = req.query.vehicleId as string;

        if (!dateStr) {
            return res.status(400).json({
                success: false,
                error: 'Parámetro date requerido (YYYY-MM-DD)'
            });
        }

        const dateFrom = new Date(dateStr);
        dateFrom.setHours(0, 0, 0, 0);
        const dateToExclusive = new Date(dateStr);
        dateToExclusive.setDate(dateToExclusive.getDate() + 1);

        logger.info('🔍 DIAGNÓSTICO: Iniciando comparación de tiempos', {
            organizationId,
            dateStr,
            vehicleId,
            dateFrom: dateFrom.toISOString(),
            dateToExclusive: dateToExclusive.toISOString()
        });

        // 1. Buscar sesiones
        let vehicleFilter: Prisma.SessionWhereInput['vehicleId'] | undefined;
        if (vehicleId) {
            // Intentar buscar por identifier/name primero
            const vehicle = await prisma.vehicle.findFirst({
                where: {
                    organizationId,
                    OR: [
                        { identifier: { equals: vehicleId, mode: 'insensitive' } },
                        { name: { equals: vehicleId, mode: 'insensitive' } },
                        { id: vehicleId }
                    ]
                },
                select: { id: true, identifier: true, name: true }
            });

            if (vehicle) {
                vehicleFilter = vehicle.id;
                logger.info(`✅ Vehículo encontrado: "${vehicleId}" -> ${vehicle.id} (${vehicle.identifier || vehicle.name})`);
            } else {
                vehicleFilter = vehicleId;
            }
        }

        const sessions = await prisma.session.findMany({
            where: {
                organizationId,
                startTime: { gte: dateFrom, lt: dateToExclusive },
                ...(vehicleFilter ? { vehicleId: vehicleFilter } : {})
            },
            select: {
                id: true,
                vehicleId: true,
                startTime: true,
                endTime: true,
                Vehicle: {
                    select: {
                        identifier: true,
                        name: true
                    }
                }
            },
            orderBy: {
                startTime: 'asc'
            }
        });

        const sessionIds = sessions.map(s => s.id);

        logger.info(`📋 Sesiones encontradas: ${sessions.length}`, {
            sessionIds: sessionIds.slice(0, 5),
            vehicles: [...new Set(sessions.map(s => s.Vehicle?.identifier || s.Vehicle?.name || s.vehicleId))]
        });

        if (sessionIds.length === 0) {
            return res.json({
                success: true,
                data: {
                    error: 'No se encontraron sesiones para esta fecha/vehículo',
                    sessions: [],
                    methods: {}
                }
            });
        }

        // 2. Método 1: calcularTiemposPorClave (suma simple)
        const tiemposKeyCalculator = await calcularTiemposPorClave(sessionIds, dateFrom, dateToExclusive);

        // 3. Método 2: kpiTimelineService (Panel de Control)
        const vehicleIds = vehicleId ? [sessions[0].vehicleId] : [...new Set(sessions.map(s => s.vehicleId))];
        const timelineResult = await kpiTimelineService.getOperationalTimelineAggregation({
            organizationId,
            sessionIds,
            vehicleIds: vehicleIds.length > 0 ? vehicleIds : undefined,
            dateFrom,
            dateToExclusive
        });

        // 4. Método 3: Consulta directa SQL (sin recortes)
        const segmentosDirectos = await prisma.$queryRaw<Array<{
            clave: number;
            startTime: Date;
            endTime: Date;
            duracion_segundos: number;
        }>>`
            SELECT 
                CASE WHEN clave = 4 THEN 5 ELSE clave END as clave,
                "startTime",
                COALESCE("endTime", "startTime") as "endTime",
                EXTRACT(EPOCH FROM (COALESCE("endTime", "startTime") - "startTime")) as duracion_segundos
            FROM operational_state_segments
            WHERE "sessionId"::text = ANY(${sessionIds}::text[])
            ORDER BY "startTime" ASC
        `;

        const tiemposDirectos: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };
        segmentosDirectos.forEach(seg => {
            tiemposDirectos[seg.clave] += seg.duracion_segundos;
        });

        // 5. Comparación
        const comparacion = {
            metodo1_calcularTiemposPorClave: {
                clave0: tiemposKeyCalculator.clave0_segundos,
                clave1: tiemposKeyCalculator.clave1_segundos,
                clave2: tiemposKeyCalculator.clave2_segundos,
                clave3: tiemposKeyCalculator.clave3_segundos,
                clave5: tiemposKeyCalculator.clave5_segundos,
                total: tiemposKeyCalculator.total_segundos
            },
            metodo2_kpiTimelineService: {
                clave0: timelineResult.durations[0],
                clave1: timelineResult.durations[1],
                clave2: timelineResult.durations[2],
                clave3: timelineResult.durations[3],
                clave5: timelineResult.durations[5],
                total: timelineResult.totalSeconds
            },
            metodo3_directoSQL: {
                clave0: tiemposDirectos[0],
                clave1: tiemposDirectos[1],
                clave2: tiemposDirectos[2],
                clave3: tiemposDirectos[3],
                clave5: tiemposDirectos[5],
                total: Object.values(tiemposDirectos).reduce((a, b) => a + b, 0)
            },
            diferencias: {
                metodo1_vs_metodo2: {
                    clave0: tiemposKeyCalculator.clave0_segundos - timelineResult.durations[0],
                    clave1: tiemposKeyCalculator.clave1_segundos - timelineResult.durations[1],
                    clave2: tiemposKeyCalculator.clave2_segundos - timelineResult.durations[2],
                    clave3: tiemposKeyCalculator.clave3_segundos - timelineResult.durations[3],
                    clave5: tiemposKeyCalculator.clave5_segundos - timelineResult.durations[5],
                    total: tiemposKeyCalculator.total_segundos - timelineResult.totalSeconds
                },
                metodo1_vs_metodo3: {
                    clave0: tiemposKeyCalculator.clave0_segundos - tiemposDirectos[0],
                    clave1: tiemposKeyCalculator.clave1_segundos - tiemposDirectos[1],
                    clave2: tiemposKeyCalculator.clave2_segundos - tiemposDirectos[2],
                    clave3: tiemposKeyCalculator.clave3_segundos - tiemposDirectos[3],
                    clave5: tiemposKeyCalculator.clave5_segundos - tiemposDirectos[5],
                    total: tiemposKeyCalculator.total_segundos - Object.values(tiemposDirectos).reduce((a, b) => a + b, 0)
                },
                metodo2_vs_metodo3: {
                    clave0: timelineResult.durations[0] - tiemposDirectos[0],
                    clave1: timelineResult.durations[1] - tiemposDirectos[1],
                    clave2: timelineResult.durations[2] - tiemposDirectos[2],
                    clave3: timelineResult.durations[3] - tiemposDirectos[3],
                    clave5: timelineResult.durations[5] - tiemposDirectos[5],
                    total: timelineResult.totalSeconds - Object.values(tiemposDirectos).reduce((a, b) => a + b, 0)
                }
            },
            segmentos: {
                total: segmentosDirectos.length,
                porClave: {
                    0: segmentosDirectos.filter(s => s.clave === 0).length,
                    1: segmentosDirectos.filter(s => s.clave === 1).length,
                    2: segmentosDirectos.filter(s => s.clave === 2).length,
                    3: segmentosDirectos.filter(s => s.clave === 3).length,
                    5: segmentosDirectos.filter(s => s.clave === 5).length
                },
                muestra: segmentosDirectos.slice(0, 20).map(s => ({
                    clave: s.clave,
                    startTime: s.startTime.toISOString(),
                    endTime: s.endTime.toISOString(),
                    duracion_segundos: s.duracion_segundos,
                    duracion_formateado: formatearTiempo(s.duracion_segundos)
                }))
            }
        };

        // Formatear resultados para legibilidad
        const resultadosFormateados = {
            fecha: dateStr,
            sesiones: {
                total: sessions.length,
                ids: sessionIds,
                detalles: sessions.map(s => ({
                    id: s.id,
                    vehicleId: s.vehicleId,
                    vehicleIdentifier: s.Vehicle?.identifier || s.Vehicle?.name,
                    startTime: s.startTime.toISOString(),
                    endTime: s.endTime?.toISOString() || null
                }))
            },
            metodos: {
                metodo1_calcularTiemposPorClave: {
                    descripcion: 'Suma simple de segmentos (sin recortes por día)',
                    tiempos: {
                        clave0: {
                            segundos: comparacion.metodo1_calcularTiemposPorClave.clave0,
                            formateado: formatearTiempo(comparacion.metodo1_calcularTiemposPorClave.clave0),
                            formateadoPanel: formatDuration(comparacion.metodo1_calcularTiemposPorClave.clave0)
                        },
                        clave1: {
                            segundos: comparacion.metodo1_calcularTiemposPorClave.clave1,
                            formateado: formatearTiempo(comparacion.metodo1_calcularTiemposPorClave.clave1),
                            formateadoPanel: formatDuration(comparacion.metodo1_calcularTiemposPorClave.clave1)
                        },
                        clave2: {
                            segundos: comparacion.metodo1_calcularTiemposPorClave.clave2,
                            formateado: formatearTiempo(comparacion.metodo1_calcularTiemposPorClave.clave2),
                            formateadoPanel: formatDuration(comparacion.metodo1_calcularTiemposPorClave.clave2)
                        },
                        clave3: {
                            segundos: comparacion.metodo1_calcularTiemposPorClave.clave3,
                            formateado: formatearTiempo(comparacion.metodo1_calcularTiemposPorClave.clave3),
                            formateadoPanel: formatDuration(comparacion.metodo1_calcularTiemposPorClave.clave3)
                        },
                        clave5: {
                            segundos: comparacion.metodo1_calcularTiemposPorClave.clave5,
                            formateado: formatearTiempo(comparacion.metodo1_calcularTiemposPorClave.clave5),
                            formateadoPanel: formatDuration(comparacion.metodo1_calcularTiemposPorClave.clave5)
                        },
                        total: {
                            segundos: comparacion.metodo1_calcularTiemposPorClave.total,
                            formateado: formatearTiempo(comparacion.metodo1_calcularTiemposPorClave.total),
                            formateadoPanel: formatDuration(comparacion.metodo1_calcularTiemposPorClave.total)
                        }
                    }
                },
                metodo2_kpiTimelineService: {
                    descripcion: 'Panel de Control (con recortes por día)',
                    tiempos: {
                        clave0: {
                            segundos: comparacion.metodo2_kpiTimelineService.clave0,
                            formateado: formatearTiempo(comparacion.metodo2_kpiTimelineService.clave0),
                            formateadoPanel: formatDuration(comparacion.metodo2_kpiTimelineService.clave0),
                            cantidad: timelineResult.counts[0]
                        },
                        clave1: {
                            segundos: comparacion.metodo2_kpiTimelineService.clave1,
                            formateado: formatearTiempo(comparacion.metodo2_kpiTimelineService.clave1),
                            formateadoPanel: formatDuration(comparacion.metodo2_kpiTimelineService.clave1),
                            cantidad: timelineResult.counts[1]
                        },
                        clave2: {
                            segundos: comparacion.metodo2_kpiTimelineService.clave2,
                            formateado: formatearTiempo(comparacion.metodo2_kpiTimelineService.clave2),
                            formateadoPanel: formatDuration(comparacion.metodo2_kpiTimelineService.clave2),
                            cantidad: timelineResult.counts[2]
                        },
                        clave3: {
                            segundos: comparacion.metodo2_kpiTimelineService.clave3,
                            formateado: formatearTiempo(comparacion.metodo2_kpiTimelineService.clave3),
                            formateadoPanel: formatDuration(comparacion.metodo2_kpiTimelineService.clave3),
                            cantidad: timelineResult.counts[3]
                        },
                        clave5: {
                            segundos: comparacion.metodo2_kpiTimelineService.clave5,
                            formateado: formatearTiempo(comparacion.metodo2_kpiTimelineService.clave5),
                            formateadoPanel: formatDuration(comparacion.metodo2_kpiTimelineService.clave5),
                            cantidad: timelineResult.counts[5]
                        },
                        total: {
                            segundos: comparacion.metodo2_kpiTimelineService.total,
                            formateado: formatearTiempo(comparacion.metodo2_kpiTimelineService.total),
                            formateadoPanel: formatDuration(comparacion.metodo2_kpiTimelineService.total),
                            gaps: timelineResult.totalGapSeconds
                        }
                    }
                },
                metodo3_directoSQL: {
                    descripcion: 'Consulta SQL directa (sin recortes, sin filtros)',
                    tiempos: {
                        clave0: {
                            segundos: comparacion.metodo3_directoSQL.clave0,
                            formateado: formatearTiempo(comparacion.metodo3_directoSQL.clave0),
                            formateadoPanel: formatDuration(comparacion.metodo3_directoSQL.clave0)
                        },
                        clave1: {
                            segundos: comparacion.metodo3_directoSQL.clave1,
                            formateado: formatearTiempo(comparacion.metodo3_directoSQL.clave1),
                            formateadoPanel: formatDuration(comparacion.metodo3_directoSQL.clave1)
                        },
                        clave2: {
                            segundos: comparacion.metodo3_directoSQL.clave2,
                            formateado: formatearTiempo(comparacion.metodo3_directoSQL.clave2),
                            formateadoPanel: formatDuration(comparacion.metodo3_directoSQL.clave2)
                        },
                        clave3: {
                            segundos: comparacion.metodo3_directoSQL.clave3,
                            formateado: formatearTiempo(comparacion.metodo3_directoSQL.clave3),
                            formateadoPanel: formatDuration(comparacion.metodo3_directoSQL.clave3)
                        },
                        clave5: {
                            segundos: comparacion.metodo3_directoSQL.clave5,
                            formateado: formatearTiempo(comparacion.metodo3_directoSQL.clave5),
                            formateadoPanel: formatDuration(comparacion.metodo3_directoSQL.clave5)
                        },
                        total: {
                            segundos: comparacion.metodo3_directoSQL.total,
                            formateado: formatearTiempo(comparacion.metodo3_directoSQL.total),
                            formateadoPanel: formatDuration(comparacion.metodo3_directoSQL.total)
                        }
                    }
                }
            },
            diferencias: {
                metodo1_vs_metodo2: {
                    descripcion: 'Diferencia entre suma simple y Panel de Control (debe ser por recortes)',
                    diferencias: {
                        clave0: {
                            segundos: comparacion.diferencias.metodo1_vs_metodo2.clave0,
                            formateado: formatearTiempo(Math.abs(comparacion.diferencias.metodo1_vs_metodo2.clave0))
                        },
                        clave1: {
                            segundos: comparacion.diferencias.metodo1_vs_metodo2.clave1,
                            formateado: formatearTiempo(Math.abs(comparacion.diferencias.metodo1_vs_metodo2.clave1))
                        },
                        clave2: {
                            segundos: comparacion.diferencias.metodo1_vs_metodo2.clave2,
                            formateado: formatearTiempo(Math.abs(comparacion.diferencias.metodo1_vs_metodo2.clave2))
                        },
                        clave3: {
                            segundos: comparacion.diferencias.metodo1_vs_metodo2.clave3,
                            formateado: formatearTiempo(Math.abs(comparacion.diferencias.metodo1_vs_metodo2.clave3))
                        },
                        clave5: {
                            segundos: comparacion.diferencias.metodo1_vs_metodo2.clave5,
                            formateado: formatearTiempo(Math.abs(comparacion.diferencias.metodo1_vs_metodo2.clave5))
                        },
                        total: {
                            segundos: comparacion.diferencias.metodo1_vs_metodo2.total,
                            formateado: formatearTiempo(Math.abs(comparacion.diferencias.metodo1_vs_metodo2.total))
                        }
                    }
                }
            },
            segmentos: comparacion.segmentos
        };

        logger.info('✅ Diagnóstico completado', {
            sesiones: sessions.length,
            metodo1_total: comparacion.metodo1_calcularTiemposPorClave.total,
            metodo2_total: comparacion.metodo2_kpiTimelineService.total,
            metodo3_total: comparacion.metodo3_directoSQL.total,
            diferencia_metodo1_vs_2: comparacion.diferencias.metodo1_vs_metodo2.total
        });

        return res.json({
            success: true,
            data: resultadosFormateados
        });

    } catch (error) {
        logger.error('❌ Error en diagnóstico de tiempos:', error);
        return res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : String(error)
        });
    }
});

export default router;

