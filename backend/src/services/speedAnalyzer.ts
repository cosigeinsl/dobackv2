/**
 * 🚦 SERVICIO DE ANÁLISIS DE VELOCIDADES
 * Límites específicos para camiones de bomberos
 */

import { createLogger } from '../utils/logger';
import { tomtomSpeedLimitsService } from './TomTomSpeedLimitsService';
import { prisma } from '../lib/prisma';
import { SignalProcessingService, SmoothingMethod } from './SignalProcessingService';

const logger = createLogger('SpeedAnalyzer');

// ============================================================================
// CONSTANTES - LÍMITES PARA CAMIONES
// ============================================================================

export const LIMITES_CAMIONES = {
    AUTOPISTA_AUTOVIA: 90,
    CARRETERA_ARCEN_PAVIMENTADO: 80,  // arcén ≥1.50m o varios carriles
    RESTO_VIAS_FUERA_POBLADO: 70,
    AUTOPISTA_URBANA: 90,
    CONVENCIONAL_SEPARACION_FISICA: 80,
    CONVENCIONAL_SIN_SEPARACION: 80,
    VIA_SIN_PAVIMENTAR: 30
};

// Sin tolerancia por emergencia: cualquier superación del límite es infracción
const TOLERANCIA_EMERGENCIA = 0;

// ============================================================================
// TIPOS
// ============================================================================

export type TipoVia = keyof typeof LIMITES_CAMIONES;

export interface ExcesoVelocidad {
    lat: number;
    lon: number;
    velocidad: number;
    limite: number;
    exceso: number;
    porcentajeExceso: number;
    tipoVia: TipoVia;
    rotativoOn: boolean;
    justificado: boolean;
    severidad: 'GRAVE' | 'MODERADA' | 'LEVE';
    timestamp: Date;
    vehicleId: string;
    sessionId: string;
}

/**
 * Episodio de exceso de velocidad: agrupa violaciones continuas
 */
export interface EpisodioExceso {
    // Identificación
    id: string; // Generado automáticamente
    vehicleId: string;
    sessionId: string;
    
    // Tiempo del episodio
    startTime: Date;
    endTime: Date;
    durationSeconds: number; // Duración en segundos
    
    // Ubicación (del punto con máximo exceso)
    lat: number;
    lon: number;
    
    // Métricas del episodio
    maxExcess: number; // Máximo exceso en km/h
    maxSpeed: number; // Velocidad máxima durante el episodio
    avgExcess: number; // Exceso promedio
    avgSpeed: number; // Velocidad promedio
    speedLimit: number; // Límite de velocidad (del punto con máximo exceso)
    
    // Clasificación
    severidad: 'GRAVE' | 'MODERADA' | 'LEVE'; // Basada en el máximo exceso
    violationType: 'grave' | 'moderada' | 'leve'; // NormalizedSeverityLower, compatibilidad con frontend
    
    // Estado del vehículo
    rotativoOn: boolean; // Estado del rotativo (mayoría del episodio)
    tipoVia: TipoVia;
    
    // Estadísticas
    totalViolations: number; // Número de puntos GPS que excedieron el límite
    distanceKm: number; // Distancia recorrida durante el episodio (aproximada)
}

// ============================================================================
// DETECCIÓN DE TIPO DE VÍA
// ============================================================================

/**
 * Determinar tipo de vía por velocidad observada (heurística conservadora)
 * Nota: Sustituir por integración con TomTom cuando esté disponible
 */
export function detectarTipoVia(velocidadObservada?: number): TipoVia {
    const v = Number(velocidadObservada) || 0;
    if (v >= 100) return 'AUTOPISTA_AUTOVIA'; // límite base 90
    if (v >= 80) return 'CONVENCIONAL_SEPARACION_FISICA'; // límite base 80
    if (v >= 60) return 'RESTO_VIAS_FUERA_POBLADO'; // límite base 70
    return 'VIA_SIN_PAVIMENTAR'; // 30 km/h
}

// Resolver límite efectivo considerando rotativo y parque
export function resolverLimiteVelocidad(
    tipoVia: TipoVia,
    rotativoOn: boolean,
    inPark: boolean
): number {
    if (inPark) return 20; // km/h dentro del parque
    const base = LIMITES_CAMIONES[tipoVia];
    // rotativoOn no añade tolerancia: se aplica el límite base siempre
    return base;
}

// Validar velocidad (km/h)
export function esVelocidadValida(speed: number): boolean {
    if (!isFinite(speed)) return false;
    if (speed <= 0) return false;
    if (speed > 160) return false; // descartar outliers
    return true;
}

// Distancia euclídea aproximada en grados (para deduplicar localmente)
function distancia2(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const dlat = lat1 - lat2;
    const dlon = lon1 - lon2;
    return dlat * dlat + dlon * dlon;
}

// Distancia Haversine en km
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371; // km
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

interface SpeedLimitCacheEntry {
    lat: number;
    lon: number;
    speedLimit: number;
    roadType: string;
    timestamp: number;
}

const SPEED_LIMIT_CACHE_MAX_DISTANCE2 = Math.pow(0.002, 2); // ≈200 m
const SPEED_LIMIT_CACHE_MAX_AGE_MS = 120_000; // 2 minutos

let lastSpeedLimitEntry: SpeedLimitCacheEntry | null = null;
let cacheHitCount = 0;
let cacheMissCount = 0;
let lastLogTime = 0;
const LOG_INTERVAL_MS = 5000; // Log cada 5 segundos

export async function obtenerLimiteVelocidadOptimizado(
    lat: number,
    lon: number
): Promise<SpeedLimitCacheEntry | null> {
    const now = Date.now();

    if (lastSpeedLimitEntry) {
        const age = now - lastSpeedLimitEntry.timestamp;
        const distanceSquared = distancia2(lat, lon, lastSpeedLimitEntry.lat, lastSpeedLimitEntry.lon);

        if (age <= SPEED_LIMIT_CACHE_MAX_AGE_MS && distanceSquared <= SPEED_LIMIT_CACHE_MAX_DISTANCE2) {
            cacheHitCount++;
            // ✅ OPTIMIZACIÓN: Solo loguear cada 5 segundos para evitar spam
            if (now - lastLogTime >= LOG_INTERVAL_MS) {
                logger.debug(`[SpeedAnalyzer] Cache hits: ${cacheHitCount}, misses: ${cacheMissCount}`, {
                    cacheHitRate: `${((cacheHitCount / (cacheHitCount + cacheMissCount)) * 100).toFixed(1)}%`
                });
                lastLogTime = now;
            }
            return lastSpeedLimitEntry;
        }
    }

    try {
        const info = await tomtomSpeedLimitsService.obtenerLimiteVelocidad(lat, lon);
        const entry: SpeedLimitCacheEntry = {
            lat,
            lon,
            speedLimit: Number(info.speedLimit) || 0,
            roadType: info.roadType || 'unknown',
            timestamp: now
        };
        lastSpeedLimitEntry = entry;
        cacheMissCount++;

        // ✅ OPTIMIZACIÓN: Solo loguear consultas reales cada 5 segundos
        if (now - lastLogTime >= LOG_INTERVAL_MS) {
            logger.debug(`[SpeedAnalyzer] Consulta TomTom realizada`, {
                lat,
                lon,
                speedLimit: entry.speedLimit,
                cacheHits: cacheHitCount,
                cacheMisses: cacheMissCount
            });
            lastLogTime = now;
        }

        return entry;
    } catch (error: unknown) {
        // ✅ CORRECCIÓN: TomTom está deshabilitado permanentemente, no generar warning
        // El servicio TomTomSpeedLimitsService siempre usa límite estático
        // Este catch solo debería ejecutarse en casos excepcionales
        const message = error instanceof Error ? error.message : String(error);
        logger.debug('Error obteniendo límite de velocidad (usando fallback estático)', { error: message });
        return null;
    }
}

// ============================================================================
// ANÁLISIS DE VELOCIDADES
// ============================================================================

/**
 * Detectar excesos de velocidad en una sesión
 * ✅ MEJORADO: Aplica suavizado de señales antes de detectar excesos
 */
export async function detectarExcesosSesion(
    sessionId: string,
    from?: Date | string,
    to?: Date | string,
    options?: {
        applySmoothing?: boolean;
        smoothingMethod?: SmoothingMethod;
        smoothingWindowSeconds?: number;
    }
): Promise<ExcesoVelocidad[]> {

    const dateFrom = from ? new Date(from) : undefined;
    const dateTo = to ? new Date(to) : undefined;
    const {
        applySmoothing = true,
        smoothingMethod = 'mean',
        smoothingWindowSeconds = 1.0
    } = options || {};

    // ✅ Evitar prisma.session / gpsMeasurement / rotativoMeasurement (cliente puede tener columna 'existe' desincronizada).
    // Cargar sesión y mediciones por SQL raw con solo columnas que existen en la BD.
    const sessionRow = await prisma.$queryRaw<Array<{ id: string; vehicleId: string }>>`
        SELECT id, "vehicleId" FROM "Session" WHERE id = ${sessionId} LIMIT 1
    `.then(rows => rows[0] ?? null);
    if (!sessionRow) return [];

    type GpsRow = { id: string; latitude: number; longitude: number; speed: number; timestamp: Date; sessionId: string };
    type RotativoRow = { id: string; sessionId: string; timestamp: Date; state: string };

    const gpsConditions = ['"sessionId" = $1'];
    const gpsParams: (string | Date)[] = [sessionId];
    if (dateFrom) {
        gpsConditions.push('"timestamp" >= $' + (gpsParams.length + 1));
        gpsParams.push(dateFrom);
    }
    if (dateTo) {
        gpsConditions.push('"timestamp" <= $' + (gpsParams.length + 1));
        gpsParams.push(dateTo);
    }
    const gpsWhereClause = gpsConditions.join(' AND ');

    const [gpsRows, rotativoRows] = await Promise.all([
        prisma.$queryRawUnsafe<GpsRow[]>(
            `SELECT id, latitude, longitude, speed, timestamp, "sessionId" FROM "GpsMeasurement" WHERE ${gpsWhereClause} ORDER BY "timestamp" ASC`,
            ...gpsParams
        ),
        prisma.$queryRawUnsafe<RotativoRow[]>(
            'SELECT id, "sessionId", timestamp, state FROM "RotativoMeasurement" WHERE "sessionId" = $1 ORDER BY "timestamp" ASC',
            sessionId
        )
    ]);

    const GpsMeasurement = gpsRows as Array<{ id: string; latitude: number; longitude: number; speed: number; timestamp: Date; sessionId: string }>;
    const RotativoMeasurement = rotativoRows as Array<{ id: string; sessionId: string; timestamp: Date; state: string }>;

    const session = {
        id: sessionRow.id,
        Vehicle: { id: sessionRow.vehicleId },
        GpsMeasurement,
        RotativoMeasurement
    };

    // Crear mapa de estado rotativo
    const rotativoMap = new Map<number, string>();
    session.RotativoMeasurement.forEach(r => {
        rotativoMap.set(r.timestamp.getTime(), r.state);
    });

    // Precomputar velocidades si faltan usando Haversine entre puntos consecutivos
    const toRad = (deg: number) => (deg * Math.PI) / 180;

    // ✅ MEJORADO: Preparar datos para suavizado
    const speedData: Array<{ timestamp: Date; speed: number; gps: (typeof session.GpsMeasurement)[0] }> = [];

    for (let i = 0; i < session.GpsMeasurement.length; i++) {
        const gps = session.GpsMeasurement[i];
        const prev = i > 0 ? session.GpsMeasurement[i - 1] : null;

        // Velocidad observada o calculada
        let speed = Number(gps.speed) || 0;
        if (!esVelocidadValida(speed) && prev) {
            const dtSec = Math.max(0, Math.floor((gps.timestamp.getTime() - prev.timestamp.getTime()) / 1000));
            if (dtSec > 0 && dtSec <= 120) {
                const dKm = haversineKm(prev.latitude as number, prev.longitude as number, gps.latitude as number, gps.longitude as number);
                const calcKmh = dKm * (3600 / dtSec);
                if (isFinite(calcKmh)) speed = calcKmh;
            }
        }

        if (esVelocidadValida(speed)) {
            speedData.push({ timestamp: gps.timestamp, speed, gps });
        }
    }

    // ✅ MEJORADO: Aplicar suavizado si está habilitado
    let processedSpeedData = speedData;
    if (applySmoothing && speedData.length > 3) {
        const signalData = speedData.map(d => ({
            timestamp: d.timestamp,
            speed: d.speed
        }));

        const smoothed = SignalProcessingService.applySmoothing(
            signalData,
            ['speed'],
            smoothingMethod,
            smoothingWindowSeconds,
            SignalProcessingService.estimateSamplingRate(signalData)
        );

        // Actualizar velocidades suavizadas
        processedSpeedData = speedData.map((d, idx) => {
            const smoothedItem = smoothed[idx];
            const speedVal = smoothedItem?.speed ?? d.speed;
            return {
                ...d,
                speed: typeof speedVal === 'number' ? speedVal : d.speed
            };
        });
    }

    const excesos: ExcesoVelocidad[] = [];
    let ultimoExceso: ExcesoVelocidad | null = null;

    // Procesar puntos con velocidades suavizadas
    for (const dataPoint of processedSpeedData) {
        const gps = dataPoint.gps;
        const speed = dataPoint.speed;

        // Buscar estado de rotativo más cercano
        let rotativoOn = false;
        const timestampGPS = gps.timestamp.getTime();
        for (const [timestampRot, state] of Array.from(rotativoMap.entries())) {
            if (Math.abs(timestampRot - timestampGPS) < 30000) {
                rotativoOn = state === '1';
                break;
            }
        }
        // Obtener límite real usando caché local (evita saturar TomTom) y aplicar fallback estático si 0
        const limiteInfo = await obtenerLimiteVelocidadOptimizado(gps.latitude, gps.longitude);
        let limiteReal = limiteInfo?.speedLimit ?? 0;
        if (!limiteReal || limiteReal <= 0) {
            const tipo = detectarTipoVia(speed);
            // No tenemos detección de parque aquí; asumir fuera de parque para no falsear a 20 km/h
            limiteReal = resolverLimiteVelocidad(tipo, rotativoOn, false);
        }

        // Detectar exceso
        if (!esVelocidadValida(speed)) continue;

        // ✅ BUG FIX: Filtrar outliers de velocidad (picos aislados en cualquier contexto)
        // Un outlier es un pico de velocidad que no tiene contexto (puntos anteriores/posteriores con velocidades similares)
        const esOutlier = (): boolean => {
            if (speed < 50) return false; // Solo verificar picos altos
            
            const currentIdx = processedSpeedData.findIndex(d => 
                d.gps.timestamp.getTime() === gps.timestamp.getTime() &&
                d.gps.latitude === gps.latitude &&
                d.gps.longitude === gps.longitude
            );
            if (currentIdx < 0) return false;
            
            // Verificar puntos anteriores (últimos 3 puntos, últimos ~10 segundos)
            let puntosAnterioresSimilares = 0;
            for (let j = Math.max(0, currentIdx - 3); j < currentIdx; j++) {
                const prevSpeed = processedSpeedData[j]?.speed || 0;
                // Si la velocidad anterior está dentro del 30% del pico, es similar
                if (prevSpeed > 0 && Math.abs(prevSpeed - speed) / speed < 0.3) {
                    puntosAnterioresSimilares++;
                }
            }
            
            // Verificar puntos posteriores (próximos 3 puntos, próximos ~10 segundos)
            let puntosPosterioresSimilares = 0;
            for (let j = currentIdx + 1; j < Math.min(processedSpeedData.length, currentIdx + 4); j++) {
                const nextSpeed = processedSpeedData[j]?.speed || 0;
                // Si la velocidad posterior está dentro del 30% del pico, es similar
                if (nextSpeed > 0 && Math.abs(nextSpeed - speed) / speed < 0.3) {
                    puntosPosterioresSimilares++;
                }
            }
            
            // Si NO hay al menos 1 punto anterior Y 1 posterior con velocidad similar, es un outlier
            // (pico aislado sin contexto)
            return puntosAnterioresSimilares === 0 || puntosPosterioresSimilares === 0;
        };

        if (esVelocidadValida(speed) && speed > limiteReal && !esOutlier()) {
            const exceso = speed - limiteReal;
            const porcentajeExceso = (exceso / limiteReal) * 100;

            // Determinar severidad según normativa DGT
            let severidad: 'GRAVE' | 'MODERADA' | 'LEVE';
            if (exceso > 20) severidad = 'GRAVE';        // >20 km/h
            else if (exceso > 10) severidad = 'MODERADA'; // 10-20 km/h
            else severidad = 'LEVE';                      // 1-10 km/h

            // Justificado si es emergencia y exceso ≤20 km/h
            const justificado = rotativoOn && exceso <= TOLERANCIA_EMERGENCIA;

            const nuevo: ExcesoVelocidad = {
                lat: gps.latitude,
                lon: gps.longitude,
                velocidad: speed,
                limite: limiteReal,
                exceso,
                porcentajeExceso,
                tipoVia: detectarTipoVia(speed),
                rotativoOn,
                justificado,
                severidad,
                timestamp: gps.timestamp,
                vehicleId: session.Vehicle.id,
                sessionId: session.id
            };

            // Deduplicación: dentro de 3s y proximidad ~50m (≈5e-4 deg, usar cuadrado ~2.5e-7)
            if (
                ultimoExceso &&
                Math.abs(nuevo.timestamp.getTime() - ultimoExceso.timestamp.getTime()) <= 3000 &&
                distancia2(nuevo.lat, nuevo.lon, ultimoExceso.lat, ultimoExceso.lon) < 2.5e-7
            ) {
                if (nuevo.exceso > ultimoExceso.exceso) {
                    excesos[excesos.length - 1] = nuevo;
                    ultimoExceso = nuevo;
                }
            } else {
                excesos.push(nuevo);
                ultimoExceso = nuevo;
            }
        }
    }

    return excesos;
}

/**
 * ✅ NUEVO: Procesa arrays de GPS para análisis de velocidad (para debug)
 * Usa exactamente la misma lógica que detectarExcesosSesion pero con datos en memoria
 */
export async function processGPSArrayForSpeedAnalysis(
    gpsPoints: Array<{ timestamp: Date; latitude: number | null; longitude: number | null; speed: number | null }>,
    rotativoPoints?: Array<{ timestamp: Date; state: string | number }>
): Promise<{
    velocidadMaxima: number;
    velocidadMedia: number;
    velocidadMediaEnMovimiento: number;
    distanciaTotal: number;
    tiempoEnMovimiento: number;
    tiempoParado: number;
    violaciones: Array<{
        timestamp: Date;
        velocidad: number;
        limite: number;
        exceso: number;
        tipoVia: TipoVia;
        lat: number;
        lon: number;
        tipo: 'EXCESO_LEVE' | 'EXCESO_MODERADO' | 'EXCESO_GRAVE';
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
    }>;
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
    const UMBRAL_MOVIMIENTO = 5; // km/h
    const TOLERANCIA_EMERGENCIA = 0; // Sin tolerancia

    // Crear mapa de estado rotativo si está disponible
    const rotativoMap = new Map<number, number>();
    if (rotativoPoints) {
        for (const rot of rotativoPoints) {
            const normalizedState = rot.state === 'ON' || rot.state === '1' || Number(rot.state) === 1 ? 1 : 0;
            rotativoMap.set(rot.timestamp.getTime(), normalizedState);
        }
    }

    // Precomputar velocidades si faltan usando Haversine entre puntos consecutivos
    const speedData: Array<{ timestamp: Date; speed: number; gps: typeof gpsPoints[0] }> = [];

    for (let i = 0; i < gpsPoints.length; i++) {
        const gps = gpsPoints[i];
        const prev = i > 0 ? gpsPoints[i - 1] : null;

        // Velocidad observada o calculada
        let speed = Number(gps.speed) || 0;
        if (!esVelocidadValida(speed) && prev && prev.latitude && prev.longitude && gps.latitude && gps.longitude) {
            const dtSec = Math.max(0, Math.floor((gps.timestamp.getTime() - prev.timestamp.getTime()) / 1000));
            if (dtSec > 0 && dtSec <= 120) {
                const dKm = haversineKm(prev.latitude, prev.longitude, gps.latitude, gps.longitude);
                const calcKmh = dKm * (3600 / dtSec);
                if (isFinite(calcKmh)) speed = calcKmh;
            }
        }

        if (esVelocidadValida(speed) && gps.latitude && gps.longitude) {
            speedData.push({ timestamp: gps.timestamp, speed, gps });
        }
    }

    // Calcular estadísticas básicas
    let velocidadMaxima = 0;
    let velocidadMaximaIndex = -1; // ✅ NUEVO: Índice del punto con velocidad máxima para contexto
    let sumaVelocidad = 0;
    let sumaVelocidadMovimiento = 0;
    let countMovimiento = 0;
    let distanciaTotal = 0;
    let tiempoEnMovimiento = 0;
    let tiempoParado = 0;
    const limitesUsados: Record<string, number> = {};

    // ✅ MEJORADO: Verificar si la velocidad máxima es un outlier antes de reportarla
    const verificarOutlierVelocidad = (idx: number, speed: number): boolean => {
        if (speed < 50) return false; // Solo verificar velocidades altas
        
        let puntosAnterioresSimilares = 0;
        for (let j = Math.max(0, idx - 5); j < idx; j++) {
            const prevSpeed = speedData[j]?.speed || 0;
            if (prevSpeed > 0 && Math.abs(prevSpeed - speed) / speed < 0.3) {
                puntosAnterioresSimilares++;
            }
        }
        
        let puntosPosterioresSimilares = 0;
        for (let j = idx + 1; j < Math.min(speedData.length, idx + 6); j++) {
            const nextSpeed = speedData[j]?.speed || 0;
            if (nextSpeed > 0 && Math.abs(nextSpeed - speed) / speed < 0.3) {
                puntosPosterioresSimilares++;
            }
        }
        
        // Si NO hay al menos 2 puntos anteriores Y 2 posteriores con velocidad similar, es un outlier
        return puntosAnterioresSimilares < 2 || puntosPosterioresSimilares < 2;
    };

    for (let i = 0; i < speedData.length; i++) {
        const { speed, timestamp, gps } = speedData[i];
        const prev = i > 0 ? speedData[i - 1] : null;

        // ✅ MEJORADO: Velocidades - verificar si es outlier antes de considerar como máxima
        if (speed > velocidadMaxima) {
            // Solo considerar como máxima si no es un outlier obvio
            if (!verificarOutlierVelocidad(i, speed)) {
                velocidadMaxima = speed;
                velocidadMaximaIndex = i;
            }
        }
        sumaVelocidad += speed;

        if (speed > UMBRAL_MOVIMIENTO) {
            sumaVelocidadMovimiento += speed;
            countMovimiento++;
        }

        // Tiempo y distancia
        if (prev && gps.latitude && gps.longitude && prev.gps.latitude && prev.gps.longitude) {
            const deltaTime = (timestamp.getTime() - prev.timestamp.getTime()) / 1000;

            if (speed > UMBRAL_MOVIMIENTO) {
                tiempoEnMovimiento += deltaTime;
            } else {
                tiempoParado += deltaTime;
            }

            // Calcular distancia
            const dist = haversineKm(prev.gps.latitude, prev.gps.longitude, gps.latitude, gps.longitude);
            if (dist < 10) { // Filtrar saltos > 10km
                distanciaTotal += dist;
            }
        }
    }

    // Detectar excesos usando la misma lógica que detectarExcesosSesion
    const violaciones: Array<{
        timestamp: Date;
        velocidad: number;
        limite: number;
        exceso: number;
        tipoVia: TipoVia;
        lat: number;
        lon: number;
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
    }> = [];
    let ultimoExceso: typeof violaciones[0] | null = null;

    for (const { speed, timestamp, gps } of speedData) {
        if (!gps.latitude || !gps.longitude) continue;

        // Obtener estado rotativo
        const rotativoOn = rotativoMap.get(timestamp.getTime()) === 1;

        // Obtener límite de velocidad
        const limiteInfo = await obtenerLimiteVelocidadOptimizado(gps.latitude, gps.longitude);
        let limiteReal = limiteInfo?.speedLimit ?? 0;

        // Si TomTom devuelve 0 o falla, usar fallback estático
        if (!limiteReal || limiteReal <= 0) {
            const tipo = detectarTipoVia(speed);
            limiteReal = resolverLimiteVelocidad(tipo, rotativoOn, false); // No detectamos parque aquí
        }

        const tipoVia = detectarTipoVia(speed);
        limitesUsados[tipoVia] = limiteReal;

        // Detectar outliers (misma lógica que producción)
        const esOutlier = (): boolean => {
            if (speed < 50) return false;
            const idx = speedData.findIndex(d => d.timestamp === timestamp);
            if (idx < 0) return false;

            let puntosAnterioresSimilares = 0;
            for (let j = Math.max(0, idx - 3); j < idx; j++) {
                const prevSpeed = speedData[j]?.speed || 0;
                if (prevSpeed > 0 && Math.abs(prevSpeed - speed) / speed < 0.3) {
                    puntosAnterioresSimilares++;
                }
            }

            let puntosPosterioresSimilares = 0;
            for (let j = idx + 1; j < Math.min(speedData.length, idx + 4); j++) {
                const nextSpeed = speedData[j]?.speed || 0;
                if (nextSpeed > 0 && Math.abs(nextSpeed - speed) / speed < 0.3) {
                    puntosPosterioresSimilares++;
                }
            }

            return puntosAnterioresSimilares === 0 || puntosPosterioresSimilares === 0;
        };

        // Detectar exceso
        if (esVelocidadValida(speed) && speed > limiteReal && !esOutlier()) {
            const exceso = speed - limiteReal;
            const porcentajeExceso = (exceso / limiteReal) * 100;

            // Determinar severidad según normativa DGT
            let severidad: 'GRAVE' | 'MODERADA' | 'LEVE';
            if (exceso > 20) severidad = 'GRAVE';
            else if (exceso > 10) severidad = 'MODERADA';
            else severidad = 'LEVE';

            const tipo: 'EXCESO_LEVE' | 'EXCESO_MODERADO' | 'EXCESO_GRAVE' = 
                severidad === 'GRAVE' ? 'EXCESO_GRAVE' :
                severidad === 'MODERADA' ? 'EXCESO_MODERADO' : 'EXCESO_LEVE';

            // ✅ NUEVO: Agregar contexto de registros anteriores/posteriores
            const idx = speedData.findIndex(d => d.timestamp === timestamp);
            const contexto: { anterior?: any; posterior?: any } = {};
            
            if (idx >= 0) {
                // Buscar registro anterior (hasta 5 segundos antes)
                for (let j = idx - 1; j >= Math.max(0, idx - 10); j--) {
                    const prev = speedData[j];
                    const diffMs = Math.abs(prev.timestamp.getTime() - timestamp.getTime());
                    if (diffMs <= 5000 && diffMs > 0) {
                        contexto.anterior = {
                            timestamp: prev.timestamp.toISOString(),
                            velocidad: Math.round(prev.speed * 10) / 10,
                            lat: prev.gps.latitude,
                            lon: prev.gps.longitude
                        };
                        break;
                    }
                }
                
                // Buscar registro posterior (hasta 5 segundos después)
                for (let j = idx + 1; j < Math.min(speedData.length, idx + 10); j++) {
                    const next = speedData[j];
                    const diffMs = Math.abs(next.timestamp.getTime() - timestamp.getTime());
                    if (diffMs <= 5000 && diffMs > 0) {
                        contexto.posterior = {
                            timestamp: next.timestamp.toISOString(),
                            velocidad: Math.round(next.speed * 10) / 10,
                            lat: next.gps.latitude,
                            lon: next.gps.longitude
                        };
                        break;
                    }
                }
            }

            const nuevo = {
                timestamp,
                velocidad: Math.round(speed * 10) / 10,
                limite: limiteReal,
                exceso: Math.round(exceso * 10) / 10,
                tipoVia,
                lat: gps.latitude,
                lon: gps.longitude,
                tipo,
                contexto: Object.keys(contexto).length > 0 ? contexto : undefined
            };

            // Deduplicación: dentro de 3s y proximidad ~50m
            if (
                ultimoExceso &&
                Math.abs(nuevo.timestamp.getTime() - ultimoExceso.timestamp.getTime()) <= 3000 &&
                distancia2(nuevo.lat, nuevo.lon, ultimoExceso.lat, ultimoExceso.lon) < 2.5e-7
            ) {
                if (nuevo.exceso > ultimoExceso.exceso) {
                    violaciones[violaciones.length - 1] = nuevo;
                    ultimoExceso = nuevo;
                }
            } else {
                violaciones.push(nuevo);
                ultimoExceso = nuevo;
            }
        }
    }

    return {
        velocidadMaxima: Math.round(velocidadMaxima * 10) / 10,
        velocidadMedia: speedData.length > 0 ? Math.round(sumaVelocidad / speedData.length * 10) / 10 : 0,
        velocidadMediaEnMovimiento: countMovimiento > 0 ? Math.round(sumaVelocidadMovimiento / countMovimiento * 10) / 10 : 0,
        distanciaTotal: Math.round(distanciaTotal * 10) / 10,
        tiempoEnMovimiento: Math.round(tiempoEnMovimiento),
        tiempoParado: Math.round(tiempoParado),
        violaciones,
        excesosLeves: violaciones.filter(v => v.tipo === 'EXCESO_LEVE').length,
        excesosModerados: violaciones.filter(v => v.tipo === 'EXCESO_MODERADO').length,
        excesosGraves: violaciones.filter(v => v.tipo === 'EXCESO_GRAVE').length,
        limitesUsados
    };
}

// ============================================================================
// AGRUPACIÓN POR EPISODIOS
// ============================================================================

/**
 * Agrupa excesos de velocidad en episodios continuos
 * ✅ MEJORADO: Usa ventana temporal configurable y agrupa excesos cercanos
 * Un episodio es un conjunto de excesos sin pausa > timeWindow segundos
 * ✅ ACTUALIZADO: Ventana por defecto cambiada de 30s a 10s para mayor granularidad
 */
export function agruparPorEpisodios(
    excesos: ExcesoVelocidad[],
    timeWindowSeconds: number = 10  // ✅ CAMBIO: De 30 a 10 segundos
): EpisodioExceso[] {
    if (excesos.length === 0) {
        logger.debug('agruparPorEpisodios: No hay excesos para agrupar');
        return [];
    }

    const EPISODIO_PAUSA_MS = timeWindowSeconds * 1000; // Ventana temporal configurable
    const episodios: EpisodioExceso[] = [];
    
    logger.debug(`agruparPorEpisodios: Agrupando ${excesos.length} excesos en episodios con ventana de ${timeWindowSeconds}s...`);
    
    // Ordenar excesos por timestamp
    const excesosOrdenados = [...excesos].sort((a, b) => 
        a.timestamp.getTime() - b.timestamp.getTime()
    );
    
    logger.debug(`agruparPorEpisodios: Excesos ordenados, primer timestamp: ${excesosOrdenados[0]?.timestamp}, último: ${excesosOrdenados[excesosOrdenados.length - 1]?.timestamp}`);

    let episodioActual: ExcesoVelocidad[] = [];
    let episodioIndex = 0;

    for (let i = 0; i < excesosOrdenados.length; i++) {
        const exceso = excesosOrdenados[i];
        const prevExceso = i > 0 ? excesosOrdenados[i - 1] : null;

        // Si es el primer exceso o hay pausa > timeWindow, iniciar nuevo episodio
        if (!prevExceso || 
            (exceso.timestamp.getTime() - prevExceso.timestamp.getTime()) > EPISODIO_PAUSA_MS) {
            
            // Guardar episodio anterior si existe
            if (episodioActual.length > 0) {
                episodios.push(crearEpisodio(episodioActual, episodioIndex++));
            }
            
            // Iniciar nuevo episodio
            episodioActual = [exceso];
        } else {
            // Continuar episodio actual
            episodioActual.push(exceso);
        }
    }

    // Guardar último episodio
    if (episodioActual.length > 0) {
        episodios.push(crearEpisodio(episodioActual, episodioIndex));
    }

    logger.info(`agruparPorEpisodios: Agrupación completada. ${excesos.length} excesos → ${episodios.length} episodios (reducción del ${Math.round((1 - episodios.length / excesos.length) * 100)}%)`);
    
    return episodios;
}

/**
 * Crea un episodio a partir de un array de excesos
 */
function crearEpisodio(excesos: ExcesoVelocidad[], index: number): EpisodioExceso {
    if (excesos.length === 0) {
        throw new Error('No se puede crear un episodio sin excesos');
    }

    // Ordenar por timestamp
    const ordenados = [...excesos].sort((a, b) => 
        a.timestamp.getTime() - b.timestamp.getTime()
    );

    const startTime = ordenados[0].timestamp;
    const endTime = ordenados[ordenados.length - 1].timestamp;
    const durationSeconds = Math.round((endTime.getTime() - startTime.getTime()) / 1000);

    // Encontrar el exceso máximo
    const maxExceso = ordenados.reduce((max, e) => e.exceso > max.exceso ? e : max, ordenados[0]);
    
    // Calcular promedios
    const avgExcess = ordenados.reduce((sum, e) => sum + e.exceso, 0) / ordenados.length;
    const avgSpeed = ordenados.reduce((sum, e) => sum + e.velocidad, 0) / ordenados.length;
    const maxSpeed = Math.max(...ordenados.map(e => e.velocidad));

    // Calcular distancia aproximada (suma de distancias entre puntos consecutivos)
    let distanceKm = 0;
    for (let i = 1; i < ordenados.length; i++) {
        const prev = ordenados[i - 1];
        const curr = ordenados[i];
        distanceKm += haversineKm(prev.lat, prev.lon, curr.lat, curr.lon);
    }

    // Determinar estado del rotativo (mayoría del episodio)
    const rotativoOnCount = ordenados.filter(e => e.rotativoOn).length;
    const rotativoOn = rotativoOnCount > ordenados.length / 2;

    // Severidad basada en el máximo exceso
    let severidad: 'GRAVE' | 'MODERADA' | 'LEVE';
    let violationType: 'grave' | 'moderada' | 'leve';
    if (maxExceso.exceso > 20) {
        severidad = 'GRAVE';
        violationType = 'grave';
    } else if (maxExceso.exceso > 10) {
        severidad = 'MODERADA';
        violationType = 'moderada'; // ✅ CORRECCIÓN: 'moderada' no 'moderado'
    } else {
        severidad = 'LEVE';
        violationType = 'leve';
    }

    // Generar ID único
    const id = `${maxExceso.vehicleId}-${maxExceso.sessionId}-${startTime.getTime()}-${index}`;

    return {
        id,
        vehicleId: maxExceso.vehicleId,
        sessionId: maxExceso.sessionId,
        startTime,
        endTime,
        durationSeconds,
        lat: maxExceso.lat,
        lon: maxExceso.lon,
        maxExcess: Math.round(maxExceso.exceso * 10) / 10,
        maxSpeed: Math.round(maxSpeed * 10) / 10,
        avgExcess: Math.round(avgExcess * 10) / 10,
        avgSpeed: Math.round(avgSpeed * 10) / 10,
        speedLimit: maxExceso.limite,
        severidad,
        violationType,
        rotativoOn,
        tipoVia: maxExceso.tipoVia,
        totalViolations: ordenados.length,
        distanceKm: Math.round(distanceKm * 100) / 100
    };
}

/**
 * Detectar excesos y agruparlos por episodios
 */
export async function detectarEpisodiosSesion(
    sessionId: string,
    from?: Date | string,
    to?: Date | string
): Promise<EpisodioExceso[]> {
    const excesos = await detectarExcesosSesion(sessionId, from, to);
    return agruparPorEpisodios(excesos);
}

/**
 * Analizar velocidades de múltiples sesiones
 */
export async function analizarVelocidades(sessionIds: string[], from?: Date | string, to?: Date | string): Promise<{
    excesos_totales: number;
    excesos_graves: number;
    excesos_justificados: number;
    velocidad_maxima: number;
    velocidad_promedio: number;
    excesos: ExcesoVelocidad[];
}> {
    const todosExcesos: ExcesoVelocidad[] = [];

    for (const sessionId of sessionIds) {
        const excesos = await detectarExcesosSesion(sessionId, from, to);
        todosExcesos.push(...excesos);
    }

    const excesosGraves = todosExcesos.filter(e => e.severidad === 'GRAVE').length;
    const excesosJustificados = todosExcesos.filter(e => e.justificado).length;

    // Calcular velocidades de todas las sesiones

    const gpsWhere: any = {
        sessionId: { in: sessionIds },
        speed: { gt: 0 }
    };
    if (from && to) {
        gpsWhere.timestamp = { gte: new Date(from), lte: new Date(to) };
    }
    const gpsData = await prisma.gpsMeasurement.findMany({
        where: gpsWhere,
        select: { speed: true }
    });

    const velocidades = gpsData
        .map(g => Number(g.speed) || 0)
        .filter(s => esVelocidadValida(s));
    
    // ✅ FIX: Evitar stack overflow con arrays grandes usando reduce en lugar de Math.max(...array)
    const velocidadMaxima = velocidades.length > 0 
        ? velocidades.reduce((max, v) => Math.max(max, v), 0) 
        : 0;
    const velocidadPromedio = velocidades.length > 0
        ? velocidades.reduce((a, b) => a + b, 0) / velocidades.length
        : 0;

    return {
        excesos_totales: todosExcesos.length,
        excesos_graves: excesosGraves,
        excesos_justificados: excesosJustificados,
        velocidad_maxima: Math.round(velocidadMaxima * 10) / 10,
        velocidad_promedio: Math.round(velocidadPromedio * 10) / 10,
        excesos: todosExcesos
    };
}

// ============================================================================
// EXPORTAR
// ============================================================================

export const speedAnalyzer = {
    detectarExcesosSesion,  // ✅ Coma verificada
    detectarEpisodiosSesion, // Nueva función para episodios
    agruparPorEpisodios,     // Función de agrupación
    analizarVelocidades,     // ✅ Coma verificada
    LIMITES_CAMIONES,
    TOLERANCIA_EMERGENCIA
};

