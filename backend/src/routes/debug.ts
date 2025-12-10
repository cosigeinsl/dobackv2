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

import { Request, Response, Router } from 'express';
import multer from 'multer';
import { prisma } from '../lib/prisma';
import { attachOrg } from '../middleware/attachOrg';
import { authenticate } from '../middleware/auth';
import { logger } from '../utils/logger';

// Parsers robustos para métricas detalladas
import { parseGPSRobust } from '../services/parsers/RobustGPSParser';
import { parseRotativoRobust } from '../services/parsers/RobustRotativoParser';
import { parseEstabilidadRobust } from '../services/parsers/RobustStabilityParser';

// Detector y correlador
import { SessionDetectorV2 } from '../services/upload/SessionDetectorV2';
import { TemporalCorrelator } from '../services/upload/TemporalCorrelator';
import { SessionValidator } from '../services/upload/validators/SessionValidator';

// Utilidades GPS
import { haversineDistance } from '../services/parsers/gpsUtils';

// ✅ PRODUCCIÓN: Servicios reales de detección
import { clasificarSeveridadPorSI } from '../types/severity';

// ✅ PRODUCCIÓN: Límites de velocidad para camiones
import { LIMITES_CAMIONES } from '../services/speedAnalyzer';
import { tomtomSpeedLimitsService } from '../services/TomTomSpeedLimitsService';

// ✅ NUEVO: Servicios extraídos del analizador
import { StabilityEventAnalyzer } from '../services/debug/StabilityEventAnalyzer';
import { RouteBuilder } from '../services/debug/RouteBuilder';
import { NarrativeGenerator } from '../services/debug/NarrativeGenerator';
import { AnalysisError, AnalysisPhase, GeocodingError, withRetry } from '../services/debug/DailyAnalysisErrors';
import type { DebugMetrics, GPSPoint, StabilityMeasurement, RotativoMeasurement } from '../services/debug/types';

const router = Router();

// ✅ GEOCODIFICACIÓN: Cache y funciones auxiliares
const geocodeCache = new Map<string, { address: string; expiresAt: number }>();
let lastGeocodeRequestAt = 0;
const GEOCODE_CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 horas
const GEOCODE_TIMEOUT_MS = 5000;
const GEOCODE_PAUSE_MS = 1100; // Nominatim requiere 1 request/segundo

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

// Middleware de autenticación
router.use(authenticate);
router.use(attachOrg);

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

// ✅ UNIFICACIÓN: Usar las mismas funciones que el resto de la aplicación
import {
    processGPSRotativoArrays,
    normalizarGeocercas,
    type NormalizedGeofence
} from '../services/OperationalKeyCalculator';
import {
    processGPSArrayForSpeedAnalysis,
    detectarTipoVia,
    resolverLimiteVelocidad,
    obtenerLimiteVelocidadOptimizado,
    LIMITES_CAMIONES
} from '../services/speedAnalyzer';
import { haversineDistance } from '../services/parsers/gpsUtils';

interface GeofenceNormalizada {
    id: string;
    name: string;
    tag: string | null;
    centerLat: number;
    centerLon: number;
    radiusMeters: number;
    polygonCoordinates?: number[][]; // ✅ NUEVO: Coordenadas del polígono para verificación precisa
}

async function calcularClavesOperativas(
    gpsMediciones: GPSPoint[],
    rotativoMediciones: RotativoMeasurement[],
    geofences?: { parques: GeofenceNormalizada[]; talleres: GeofenceNormalizada[] }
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
            geometry: null as any, // Se cargará desde BD si es necesario
            geometryCenter: { lat: p.centerLat, lon: p.centerLon },
            geometryRadius: p.radiusMeters
        })),
        ...geofences.talleres.map(t => ({
            id: t.id,
            name: t.name,
            tag: t.tag || null,
            geometry: null as any,
            geometryCenter: { lat: t.centerLat, lon: t.centerLon },
            geometryRadius: t.radiusMeters
        }))
    ] : [];

    // Cargar geometrías completas desde BD si están disponibles
    if (geofencesRaw.length > 0) {
        try {
            const geofenceIds = geofencesRaw.map(g => g.id);
            const geofencesFromDB = await prisma.geofence.findMany({
                where: { id: { in: geofenceIds } },
                select: { id: true, geometry: true }
            });
            
            for (const g of geofencesRaw) {
                const dbGeofence = geofencesFromDB.find(db => db.id === g.id);
                if (dbGeofence) {
                    g.geometry = dbGeofence.geometry as any;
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
    const segments = await processGPSRotativoArrays(
        gpsPoints,
        rotativoPoints,
        geofencesRaw,
        'debug-session'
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
        const user = (req as any).user;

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
        let gpsResult: { puntos?: GPSPoint[]; estadisticas?: { total?: number; validas?: number }; problemas?: Array<{ tipo: string; descripcion: string }> } | null = null;
        let estResult: { mediciones?: StabilityMeasurement[]; estadisticas?: { total?: number; validas?: number }; problemas?: Array<{ tipo: string; descripcion: string }> } | null = null;
        let rotResult: { mediciones?: RotativoMeasurement[]; estadisticas?: { total?: number; validas?: number }; problemas?: Array<{ tipo: string; descripcion: string }> } | null = null;
        let gpsPuntos: GPSPoint[] = [];
        let estMediciones: StabilityMeasurement[] = [];
        let rotMediciones: RotativoMeasurement[] = [];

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
                gpsPuntos = gpsResult.puntos || [];

                debugMetrics.gps.parsing_time_ms = Date.now() - gpsStart;
                // ✅ CORRECCIÓN: Usar estadisticas.total del parser
                debugMetrics.gps.total_lines = gpsResult.estadisticas?.total || 0;
                debugMetrics.gps.valid_lines = gpsResult.estadisticas?.validas || gpsResult.puntos?.length || 0;
                debugMetrics.gps.invalid_lines = (gpsResult.estadisticas?.total || 0) - (gpsResult.estadisticas?.validas || 0);
                debugMetrics.gps.warnings = gpsResult.problemas?.map((p) => `${p.tipo}: ${p.descripcion}`) || [];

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

            } catch (error: any) {
                debugMetrics.gps.errors.push(error.message);
                debugMetrics.errors.push(`Error parseando GPS: ${error.message}`);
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

            } catch (error: any) {
                debugMetrics.estabilidad.errors.push(error.message);
                debugMetrics.errors.push(`Error parseando ESTABILIDAD: ${error.message}`);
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

            } catch (error: any) {
                debugMetrics.rotativo.errors.push(error.message);
                debugMetrics.errors.push(`Error parseando ROTATIVO: ${error.message}`);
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

        } catch (error: any) {
            debugMetrics.errors.push(`Error en correlación/validación: ${error.message}`);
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
        } catch (error: any) {
            debugMetrics.errors.push(`Error analizando incidencias: ${error.message}`);
            logger.error('❌ Error analizando incidencias:', error);
        }

        // ========== FASE 7: ANALIZAR CLAVES OPERATIVAS ==========
        const clavesStart = Date.now();
        try {
            if (gpsPuntos.length > 0) {
                // ✅ REFACTORIZADO: Usar datos ya parseados

                // ✅ NUEVO: Obtener geofences de la organización (si están disponibles)
                let geofences: { parques: GeofenceNormalizada[]; talleres: GeofenceNormalizada[] } | undefined;
                try {
                    const organizationId = (req as any).user?.organizationId;
                    if (organizationId) {
                        const geofencesRaw = await prisma.geofence.findMany({
                            where: {
                                organizationId,
                                enabled: true
                            },
                            select: {
                                id: true,
                                name: true,
                                tag: true,
                                geometry: true,
                                geometryCenter: true,
                                geometryRadius: true
                            }
                        });

                        // Normalizar geocercas (simplificado para Debug)
                        const parques: GeofenceNormalizada[] = [];
                        const talleres: GeofenceNormalizada[] = [];

                        // ✅ UNIFICACIÓN: Usar la misma función de normalización que el resto de la aplicación
                        const normalizedGeofences = normalizarGeocercas(geofencesRaw);
                        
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
                            }
                        }

                        if (parques.length > 0 || talleres.length > 0) {
                            geofences = { parques, talleres };
                            logger.info(`📍 Geocercas cargadas para Debug: ${parques.length} parques, ${talleres.length} talleres`);
                        }
                    }
                } catch (error: any) {
                    logger.warn(`⚠️ No se pudieron cargar geocercas para Debug: ${error.message}`);
                    // Continuar sin geocercas (modo fallback)
                }

                const clavesAnalisis = await calcularClavesOperativas(gpsPuntos, rotMediciones, geofences);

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

                logger.info(`  🔑 CLAVES: ${clavesAnalisis.segmentos.length} segmentos`, clavesAnalisis.distribucion);
            }
        } catch (error: any) {
            debugMetrics.errors.push(`Error analizando claves: ${error.message}`);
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
        } catch (error: any) {
            debugMetrics.errors.push(`Error analizando velocidad: ${error.message}`);
            logger.error('❌ Error analizando velocidad:', error);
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

                debugMetrics.ruta = rutaData;
            }
        } catch (error: any) {
            debugMetrics.errors.push(`Error construyendo ruta: ${error.message}`);
            logger.error('❌ Error construyendo ruta:', error);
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
        } catch (error: any) {
            debugMetrics.errors.push(`Error generando narrativas: ${error.message}`);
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

        // ✅ NUEVO: Resumen amigable (modo bomberos)
        const minutos = (segundos: number) => Math.round((segundos || 0) / 60);
        const clavesResumidas = Object.entries(debugMetrics.claves.distribucion).map(([clave, datos]) => ({
            clave: Number(clave),
            nombre: {
                0: 'TALLER',
                1: 'PARQUE',
                2: 'EMERGENCIA',
                3: 'INCENDIO',
                5: 'REGRESO'
            }[Number(clave)] || `CLAVE_${clave}`,
            minutos: minutos(datos.duracionTotal),
            porcentaje: datos.porcentaje || 0
        })).sort((a, b) => b.minutos - a.minutos);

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
                si: (e.valores as any)?.si,
                descripcion: e.descripcion
            }));

        debugMetrics.resumenBomberos = {
            fecha: debugMetrics.date,
            vehiculo: debugMetrics.vehicleId,
            calidad: debugMetrics.summary.calidad_general,
            distanciaKm: debugMetrics.velocidad.distanciaTotal,
            velocidadMaxKmh: debugMetrics.velocidad.velocidadMaxima,
            velocidadMediaKmh: debugMetrics.velocidad.velocidadMedia,
            tiempoEnMovimientoMin: minutos(debugMetrics.velocidad.tiempoEnMovimiento),
            tiempoParadoMin: minutos(debugMetrics.velocidad.tiempoParado),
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
                graves: debugMetrics.incidenciasEstabilidad.porSeveridadAgrupada.GRAVE || 0,
                moderadas: debugMetrics.incidenciasEstabilidad.porSeveridadAgrupada.MODERADA || 0,
                leves: debugMetrics.incidenciasEstabilidad.porSeveridadAgrupada.LEVE || 0,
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

    } catch (error: any) {
        logger.error('❌ Error en análisis DEBUG:', error);
        return res.status(500).json({
            success: false,
            error: error.message,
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
        const user = (req as any).user;
        const orgId = (req as any).orgId;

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
        let ingestionStats = null;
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

    } catch (error: any) {
        logger.error('❌ Error obteniendo estado del pipeline:', error);
        return res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ========== INTERFACES ==========

interface DebugMetrics {
    timestamp: string;
    vehicleId: string;
    date: string;
    duration_ms: number;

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

export default router;

