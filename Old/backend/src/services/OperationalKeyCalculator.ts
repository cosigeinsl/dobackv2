/**
 * 🔑 GENERADOR DE CLAVES OPERACIONALES
 *
 * Analiza datos de rotativo y genera claves operacionales correlacionando GPS + geocercas.
 *
 * CLAVES OPERACIONALES:
 * - Clave 0: TALLER - Parado en taller
 * - Clave 1: PARQUE - Operativo en parque
 * - Clave 2: EMERGENCIA - Salida en emergencia
 * - Clave 3: INCENDIO - En intervención
 * - Clave 5: REGRESO - Regreso al parque o fin de actuación fuera de parque
 *
 * @version 3.0
 * @date 2025-11-10
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { haversineDistance } from '../utils/geo';
import { PostGISGeometryService } from './PostGISGeometryService';

type OperationalKey = 0 | 1 | 2 | 3 | 5;

const KEY_TYPE_NAMES: Record<number, string> = {
    0: 'TALLER',
    1: 'PARQUE',
    2: 'EMERGENCIA',
    3: 'INCENDIO',
    5: 'REGRESO'
};

const OPERATIONAL_TIME_ZONE = 'Europe/Madrid';

const dateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: OPERATIONAL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
});

const dateTimeFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: OPERATIONAL_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
});

export interface OperationalSegment {
    sessionId: string;
    clave: number;
    startTime: Date;
    endTime: Date;
}

export interface NormalizedGeofence {
    id: string;
    name: string;
    tag: string | null;
    centerLat: number;
    centerLon: number;
    radiusMeters: number;
    polygonCoordinates?: number[][]; // ✅ NUEVO: Coordenadas del polígono para verificación precisa
}

export interface GeofenceContext {
    enParque: boolean;
    enTaller: boolean;
    distanciaParqueActual: number;
}

interface DeterminacionClaveContext {
    enParque: boolean;
    enTaller: boolean;
    enMovimiento: boolean;
    velocidadKmh: number;
    rotativoOn: boolean;
    estabaEnParque: boolean;
    estabaEnClave3: boolean;
    fueraParqueSegundos: number;
    tiempoParadoConRotativoOn: number;
    distanciaParqueActual: number;
    distanciaParqueAnterior: number;
}

type RawGeofence = {
    id: string;
    name: string;
    tag: string | null;
    geometry: unknown;
    geometryCenter: unknown;
    geometryRadius: number | null;
};

// ✅ MEJORADO: Aplicar mejoras del Debug Analyzer
const MOVEMENT_SPEED_THRESHOLD_KMH = 8; // ✅ MEJORADO: De 5 a 8 km/h (más realista)
const EMERGENCY_SPEED_THRESHOLD_KMH = 1;
const INCENDIO_STOP_THRESHOLD_SECONDS = 180;
const REGRESO_METERS_THRESHOLD = 20;
const MISSION_GAP_MAX_SECONDS = 4 * 3600; // 4 horas
const ROTATIVO_STATE_HOLD_MS_ON = 15 * 60 * 1000; // ✅ CORRECCIÓN: 15 min (antes: 5 min)
const ROTATIVO_STATE_HOLD_MS_OFF = 12 * 60 * 60 * 1000;
const MOVEMENT_DISTANCE_THRESHOLD_METERS = 50;
const MAX_SEGMENT_GAP_SECONDS = 600;
const MAX_REASONABLE_SPEED_KMH = 200;
const MIN_SEGMENT_DURATION_SECONDS = 10; // ✅ MEJORADO: De 5 a 10 segundos (filtra ruido)
const MIN_TRANSITION_TIME_SECONDS = 15; // ✅ NUEVO: Mínimo 15 segundos entre transiciones (evita cambios muy rápidos)

type MovementState = 'moving' | 'stationary';

interface ClassifiedPoint {
    timestamp: Date;
    latitude: number;
    longitude: number;
    speedKmh: number | null;
    movement: MovementState;
    clave: OperationalKey | null;
}

export function normalizeSpeedValue(rawSpeed: number | null): number | null {
    if (rawSpeed === null || Number.isNaN(rawSpeed)) {
        return null;
    }

    if (rawSpeed < 0) {
        return null;
    }

    let value = rawSpeed;

    if (value > MAX_REASONABLE_SPEED_KMH && value > 100) {
        value = value / 10;
    }

    if (value > MAX_REASONABLE_SPEED_KMH) {
        return null;
    }

    return value;
}

export function normalizeRotativoState(rawState: string | null): number | null {
    if (!rawState) {
        return null;
    }

    const trimmed = rawState.trim().toUpperCase();

    if (trimmed === 'ON') {
        return 1;
    }

    if (trimmed === 'OFF') {
        return 0;
    }

    const numeric = Number.parseInt(trimmed, 10);

    if (Number.isNaN(numeric)) {
        return null;
    }

    if (numeric > 0) {
        return 1;
    }

    if (numeric === 0) {
        return 0;
    }

    return null;
}

/**
 * ✅ NUEVO: Validar transiciones lógicas entre claves
 * Evita cambios ilógicos como INCENDIO → PARQUE en 2 segundos
 */
function validarTransicionClave(claveAnterior: OperationalKey, claveNueva: OperationalKey): boolean {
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

export function determineMovementState(speedKmh: number | null, distanceMeters: number): MovementState {
    const speedTriggersMovement = speedKmh !== null && speedKmh >= MOVEMENT_SPEED_THRESHOLD_KMH;
    const distanceTriggersMovement = distanceMeters >= MOVEMENT_DISTANCE_THRESHOLD_METERS;
    return speedTriggersMovement || distanceTriggersMovement ? 'moving' : 'stationary';
}

export function determineOperationalKeyFromContext(params: {
    enParque: boolean;
    enTaller: boolean;
    movement: MovementState;
    rotativoState: number | null;
}): OperationalKey | null {
    // cambio aquí
    // ✅ Regla fija: si está en parque, siempre PARQUE (clave 1), sin importar rotativo ni movimiento
    if (params.enParque) {
        return 1;
    }

    // ✅ Taller parado sin rotativo → TALLER
    if (params.enTaller && params.movement === 'stationary' && params.rotativoState !== 1) {
        return 0;
    }

    // ✅ Rotativo ON fuera de parque → EMERGENCIA/INCENDIO según movimiento
    if (params.rotativoState === 1 || params.rotativoState === 2) {
        return params.movement === 'moving' ? 2 : 3;
    }

    // ✅ Rotativo OFF o desconocido fuera de parque → REGRESO
    if (params.rotativoState === null || params.rotativoState === 0) {
        return 5;
    }

    return null;
}

function buildSegmentsFromSamples(sessionId: string, points: ClassifiedPoint[]): OperationalSegment[] {
    const segments: OperationalSegment[] = [];
    if (points.length === 0) {
        return segments;
    }

    let currentSegment: OperationalSegment | null = null;
    let lastTimestamp: Date | null = null;
    let lastKey: OperationalKey | null = null;

    for (const point of points) {
        if (!lastTimestamp) {
            if (point.clave !== null) {
                currentSegment = {
                    sessionId,
                    clave: point.clave,
                    startTime: point.timestamp,
                    endTime: point.timestamp
                };
                lastKey = point.clave;
                lastTimestamp = point.timestamp;
            }
            continue;
        }

        const deltaSeconds = (point.timestamp.getTime() - lastTimestamp.getTime()) / 1000;
        const gapExceeded = deltaSeconds > MAX_SEGMENT_GAP_SECONDS || deltaSeconds < 0;
        const claveChanged = point.clave !== lastKey;

        if (currentSegment && (gapExceeded || claveChanged)) {
            currentSegment.endTime = lastTimestamp;
            const durationSeconds = (currentSegment.endTime.getTime() - currentSegment.startTime.getTime()) / 1000;

            // ✅ MEJORADO: Usar umbral mínimo de 10 segundos (filtra ruido)
            if (durationSeconds >= MIN_SEGMENT_DURATION_SECONDS) {
                segments.push(currentSegment);
            }

            currentSegment = null;
            lastKey = null;
        }

        if (point.clave !== null) {
            // ✅ NUEVO: Validar transición lógica antes de cambiar clave
            let claveAUsar = point.clave;

            if (lastKey !== null && point.clave !== lastKey && lastTimestamp) {
                const timeSinceLastChange = (point.timestamp.getTime() - lastTimestamp.getTime()) / 1000;

                // Si el cambio es muy rápido (< 15s), mantener clave anterior (evita ruido)
                if (timeSinceLastChange < MIN_TRANSITION_TIME_SECONDS) {
                    // Mantener clave anterior, no cambiar
                    claveAUsar = lastKey;
                } else if (!validarTransicionClave(lastKey, point.clave)) {
                    // ✅ NUEVO: Validar transición lógica
                    // Transición ilógica, mantener clave anterior
                    claveAUsar = lastKey;
                }
            }

            // Solo procesar si la clave cambió o es el primer punto
            if (claveAUsar !== lastKey || !currentSegment) {
                // Si hay un segmento anterior, cerrarlo
                if (currentSegment && lastKey !== null && claveAUsar !== lastKey) {
                    currentSegment.endTime = lastTimestamp!;
                    const durationSeconds = (currentSegment.endTime.getTime() - currentSegment.startTime.getTime()) / 1000;
                    if (durationSeconds >= MIN_SEGMENT_DURATION_SECONDS) {
                        segments.push(currentSegment);
                    }
                    currentSegment = null;
                }

                // Iniciar nuevo segmento
                if (!currentSegment) {
                    currentSegment = {
                        sessionId,
                        clave: claveAUsar,
                        startTime: point.timestamp,
                        endTime: point.timestamp
                    };
                } else {
                    currentSegment.endTime = point.timestamp;
                }

                lastKey = claveAUsar;
            } else if (currentSegment) {
                // Continuar segmento actual
                currentSegment.endTime = point.timestamp;
            }
        }

        lastTimestamp = point.timestamp;
    }

    if (currentSegment && lastTimestamp) {
        currentSegment.endTime = lastTimestamp;
        const durationSeconds = (currentSegment.endTime.getTime() - currentSegment.startTime.getTime()) / 1000;

        // ✅ MEJORADO: Usar umbral mínimo de 10 segundos
        if (durationSeconds >= MIN_SEGMENT_DURATION_SECONDS) {
            segments.push(currentSegment);
        }
    }

    return segments;
}

/**
 * Genera segmentos operacionales para una sesión con correlación GPS + geocercas
 * Detecta TODAS las claves (0-5) usando velocidad, posición y rotativo
 * @param sessionId - ID de la sesión
 * @returns Lista de segmentos generados
 */
/**
 * ✅ NUEVO: Procesa arrays de GPS y rotativo para generar segmentos (para debug)
 * Usa exactamente la misma lógica que generateOperationalSegments pero con datos en memoria
 */
export async function processGPSRotativoArrays(
    gpsPoints: Array<{ timestamp: Date; latitude: number; longitude: number; speed: number | null }>,
    rotativoPoints: Array<{ timestamp: Date; state: string | number }>,
    geofencesRaw: RawGeofence[],
    sessionId: string = 'debug-session',
    organizationId?: string
): Promise<OperationalSegment[]> {
    // ✅ MEJORADO: Obtener organizationId si no se proporciona
    if (!organizationId) {
        const session = await prisma.session.findUnique({
            where: { id: sessionId },
            select: { organizationId: true }
        });
        if (!session?.organizationId) {
            throw new Error('No se pudo obtener organizationId para la sesión');
        }
        organizationId = session.organizationId;
    }

    // BATCH N+1 FIX: Pre-resolver geocercas para todos los puntos válidos en 2 queries
    const validGpsPoints = gpsPoints.filter(p => coordenadaValida(Number(p.latitude), Number(p.longitude)));
    const postGISService = new PostGISGeometryService();
    const geofenceBatchMap = await postGISService.batchFindGeofenceContextForPoints(
        validGpsPoints.map(p => ({ lat: Number(p.latitude), lon: Number(p.longitude) })),
        organizationId!
    );

    const samples: ClassifiedPoint[] = [];
    let previousPoint: ClassifiedPoint | null = null;
    let rotativoIndex = 0;
    let lastRotativoState: { state: number; timestamp: Date } | null = null;
    let nextRotativoState: { state: number; timestamp: Date } | null = null;

    const speedBuffer: number[] = [];
    const SPEED_BUFFER_SIZE = 3;

    // Índice paralelo para el batch map (solo puntos válidos)
    let validPointIdx = 0;

    for (const gpsPoint of gpsPoints) {
        const lat = Number(gpsPoint.latitude);
        const lon = Number(gpsPoint.longitude);

        if (!coordenadaValida(lat, lon)) {
            continue;
        }

        const rawSpeed = normalizeSpeedValue(gpsPoint.speed ?? null);

        if (rawSpeed !== null) {
            speedBuffer.push(rawSpeed);
            if (speedBuffer.length > SPEED_BUFFER_SIZE) {
                speedBuffer.shift();
            }
        }

        const speed = speedBuffer.length > 0
            ? speedBuffer.reduce((a, b) => a + b, 0) / speedBuffer.length
            : rawSpeed;

        // ✅ MEJORADO: Correlacionar rotativo con interpolación
        // Avanzar hasta encontrar el siguiente estado de rotativo
        while (
            rotativoIndex < rotativoPoints.length &&
            rotativoPoints[rotativoIndex].timestamp.getTime() <= gpsPoint.timestamp.getTime()
        ) {
            const normalizedState = normalizeRotativoState(String(rotativoPoints[rotativoIndex].state));
            if (normalizedState !== null) {
                lastRotativoState = {
                    state: normalizedState,
                    timestamp: rotativoPoints[rotativoIndex].timestamp
                };
                // Buscar siguiente estado
                if (rotativoIndex + 1 < rotativoPoints.length) {
                    const nextNormalized = normalizeRotativoState(String(rotativoPoints[rotativoIndex + 1].state));
                    if (nextNormalized !== null) {
                        nextRotativoState = {
                            state: nextNormalized,
                            timestamp: rotativoPoints[rotativoIndex + 1].timestamp
                        };
                    }
                } else {
                    nextRotativoState = null;
                }
            } else {
                lastRotativoState = null;
                nextRotativoState = null;
            }
            rotativoIndex += 1;
        }

        // ✅ MEJORADO: Interpolar entre estados conocidos
        let rotativoState: number | null = null;
        if (lastRotativoState && nextRotativoState) {
            // Interpolar entre estados
            const pointTime = gpsPoint.timestamp.getTime();
            const lastTime = lastRotativoState.timestamp.getTime();
            const nextTime = nextRotativoState.timestamp.getTime();

            if (pointTime >= lastTime && pointTime <= nextTime) {
                // Usar estado más cercano
                const distToLast = pointTime - lastTime;
                const distToNext = nextTime - pointTime;
                rotativoState = distToLast < distToNext ? lastRotativoState.state : nextRotativoState.state;
            } else if (pointTime < lastTime) {
                // Antes del primer estado conocido
                rotativoState = null;
            } else {
                // Después del último estado conocido, usar con límite temporal según estado
                const diffMs = pointTime - lastRotativoState.timestamp.getTime();
                const maxHoldMs = (lastRotativoState.state === 1 || lastRotativoState.state === 2)
                    ? ROTATIVO_STATE_HOLD_MS_ON   // 15 min para ON (bomberos en siniestro)
                    : ROTATIVO_STATE_HOLD_MS_OFF;  // 12h para OFF (estado estable)
                if (diffMs <= maxHoldMs) {
                    rotativoState = lastRotativoState.state;
                }
            }
        } else if (lastRotativoState) {
            // Solo hay estado anterior, usar con límite temporal según estado
            const diffMs = gpsPoint.timestamp.getTime() - lastRotativoState.timestamp.getTime();
            const maxHoldMs = (lastRotativoState.state === 1 || lastRotativoState.state === 2)
                ? ROTATIVO_STATE_HOLD_MS_ON   // 15 min para ON
                : ROTATIVO_STATE_HOLD_MS_OFF;  // 12h para OFF
            if (diffMs <= maxHoldMs && diffMs >= 0) {
                rotativoState = lastRotativoState.state;
            }
        }

        const distanceMeters = previousPoint
            ? haversineDistance(previousPoint.latitude, previousPoint.longitude, lat, lon)
            : 0;

        const movement = determineMovementState(speed, distanceMeters);
        // BATCH N+1 FIX: Usar el contexto ya resuelto en el mapa batch
        const geofenceContext = geofenceBatchMap.get(validPointIdx) ?? { enParque: false, enTaller: false };
        validPointIdx++;

        let clave = determineOperationalKeyFromContext({
            enParque: geofenceContext.enParque,
            enTaller: geofenceContext.enTaller,
            movement,
            rotativoState
        });

        if (clave === 3 && speed !== null && speed >= MOVEMENT_SPEED_THRESHOLD_KMH) {
            clave = 2;
        }

        samples.push({
            timestamp: gpsPoint.timestamp,
            latitude: lat,
            longitude: lon,
            speedKmh: speed,
            movement,
            clave
        });

        previousPoint = samples[samples.length - 1];
    }

    const segmentsRaw = buildSegmentsFromSamples(sessionId, samples);
    const segmentosNormalizados = segmentsRaw.flatMap(segment => splitSegmentAcrossMidnights(segment));
    const segmentosInferidos = applyMissionInference(segmentosNormalizados);
    const segmentosOrdenados = sortSegmentsByStart(segmentosInferidos);

    return segmentosOrdenados;
}

export async function generateOperationalSegments(sessionId: string): Promise<OperationalSegment[]> {
    logger.info('🔑 Generando segmentos operacionales con correlación GPS', { sessionId });

    // ✅ CORRECCIÓN: Usar $executeRaw para eliminar segmentos (el modelo puede no estar disponible en Prisma client)
    try {
        await prisma.operationalKey.deleteMany({
            where: { sessionId }
        }).catch(() => {
            // Ignorar si la tabla no existe o el modelo no está disponible
        });
    } catch (error: unknown) {
        logger.debug('No se pudo eliminar operationalKey (puede no existir):', error instanceof Error ? error.message : String(error));
    }

    // ✅ CORRECCIÓN: Usar $executeRaw en lugar de deleteMany para operational_state_segments
    try {
        await prisma.$executeRaw`
            DELETE FROM operational_state_segments
            WHERE "sessionId" = ${sessionId}
        `;
    } catch (error: unknown) {
        // Si falla, intentar con el modelo de Prisma (si está disponible)
        try {
            if (prisma.operationalStateSegment) {
                await prisma.operationalStateSegment.deleteMany({
                    where: { sessionId }
                });
            }
        } catch (fallbackError: unknown) {
            logger.warn('⚠️ No se pudieron eliminar segmentos existentes (continuando):', fallbackError instanceof Error ? fallbackError.message : String(fallbackError));
        }
    }

    const session = await prisma.session.findUnique({
        where: { id: sessionId },
        select: { organizationId: true }
    });

    if (!session?.organizationId) {
        logger.warn('⚠️ Sesión sin organización asociada', { sessionId });
        throw new Error('Sesión sin organización asociada');
    }

    // ✅ MEJORADO: Ya no necesitamos cargar geocercas aquí, se consultan directamente en PostGIS
    logger.debug('📍 Usando PostGIS directamente para verificación de geocercas', {
        sessionId,
        organizationId: session.organizationId
    });

    const gpsMeasurements = await prisma.gpsMeasurement.findMany({
        where: { sessionId },
        orderBy: { timestamp: 'asc' },
        select: {
            timestamp: true,
            latitude: true,
            longitude: true,
            speed: true
        }
    });

    const rotativoMeasurements = await prisma.rotativoMeasurement.findMany({
        where: { sessionId },
        orderBy: { timestamp: 'asc' },
        select: {
            timestamp: true,
            state: true
        }
    });

    if (gpsMeasurements.length === 0) {
        logger.warn('⚠️ Sin datos GPS para generar segmentos', { sessionId });
        return [];
    }

    // BATCH N+1 FIX: Pre-resolver geocercas para todos los puntos válidos en 2 queries
    const validMeasurements = gpsMeasurements.filter(m =>
        coordenadaValida(Number(m.latitude), Number(m.longitude))
    );
    const postGISService = new PostGISGeometryService();
    const geofenceBatchMap = await postGISService.batchFindGeofenceContextForPoints(
        validMeasurements.map(m => ({ lat: Number(m.latitude), lon: Number(m.longitude) })),
        session.organizationId
    );

    const samples: ClassifiedPoint[] = [];
    let previousPoint: ClassifiedPoint | null = null;
    let rotativoIndex = 0;
    let lastRotativoState: { state: number; timestamp: Date } | null = null;
    let nextRotativoState: { state: number; timestamp: Date } | null = null;

    // ✅ NUEVO: Buffer para suavizar velocidad (reduce ruido)
    const speedBuffer: number[] = [];
    const SPEED_BUFFER_SIZE = 3; // Promediar últimos 3 puntos

    // Índice paralelo para el batch map (solo puntos válidos)
    let validMeasIdx = 0;

    for (const measurement of gpsMeasurements) {
        const lat = Number(measurement.latitude);
        const lon = Number(measurement.longitude);

        if (!coordenadaValida(lat, lon)) {
            continue;
        }

        const rawSpeed = normalizeSpeedValue(measurement.speed ?? null);

        // ✅ NUEVO: Suavizar velocidad con buffer
        if (rawSpeed !== null) {
            speedBuffer.push(rawSpeed);
            if (speedBuffer.length > SPEED_BUFFER_SIZE) {
                speedBuffer.shift();
            }
        }

        // Calcular velocidad suavizada (promedio de buffer)
        const speed = speedBuffer.length > 0
            ? speedBuffer.reduce((a, b) => a + b, 0) / speedBuffer.length
            : rawSpeed;

        // ✅ MEJORADO: Correlacionar rotativo con interpolación
        while (
            rotativoIndex < rotativoMeasurements.length &&
            rotativoMeasurements[rotativoIndex].timestamp.getTime() <= measurement.timestamp.getTime()
        ) {
            const normalizedState = normalizeRotativoState(rotativoMeasurements[rotativoIndex].state);
            if (normalizedState !== null) {
                lastRotativoState = {
                    state: normalizedState,
                    timestamp: rotativoMeasurements[rotativoIndex].timestamp
                };
                // Buscar siguiente estado
                if (rotativoIndex + 1 < rotativoMeasurements.length) {
                    const nextNormalized = normalizeRotativoState(rotativoMeasurements[rotativoIndex + 1].state);
                    if (nextNormalized !== null) {
                        nextRotativoState = {
                            state: nextNormalized,
                            timestamp: rotativoMeasurements[rotativoIndex + 1].timestamp
                        };
                    }
                } else {
                    nextRotativoState = null;
                }
            } else {
                lastRotativoState = null;
                nextRotativoState = null;
            }
            rotativoIndex += 1;
        }

        // ✅ MEJORADO: Interpolar entre estados conocidos
        let rotativoState: number | null = null;
        if (lastRotativoState && nextRotativoState) {
            // Interpolar entre estados
            const pointTime = measurement.timestamp.getTime();
            const lastTime = lastRotativoState.timestamp.getTime();
            const nextTime = nextRotativoState.timestamp.getTime();

            if (pointTime >= lastTime && pointTime <= nextTime) {
                // Usar estado más cercano
                const distToLast = pointTime - lastTime;
                const distToNext = nextTime - pointTime;
                rotativoState = distToLast < distToNext ? lastRotativoState.state : nextRotativoState.state;
            } else if (pointTime < lastTime) {
                // Antes del primer estado conocido
                rotativoState = null;
            } else {
                // Después del último estado conocido, usar con límite temporal según estado
                const diffMs = pointTime - lastRotativoState.timestamp.getTime();
                const maxHoldMs = (lastRotativoState.state === 1 || lastRotativoState.state === 2)
                    ? ROTATIVO_STATE_HOLD_MS_ON   // 15 min para ON (bomberos en siniestro)
                    : ROTATIVO_STATE_HOLD_MS_OFF;  // 12h para OFF (estado estable)
                if (diffMs <= maxHoldMs) {
                    rotativoState = lastRotativoState.state;
                }
            }
        } else if (lastRotativoState) {
            // Solo hay estado anterior, usar con límite temporal según estado
            const diffMs = measurement.timestamp.getTime() - lastRotativoState.timestamp.getTime();
            const maxHoldMs = (lastRotativoState.state === 1 || lastRotativoState.state === 2)
                ? ROTATIVO_STATE_HOLD_MS_ON   // 15 min para ON
                : ROTATIVO_STATE_HOLD_MS_OFF;  // 12h para OFF
            if (diffMs <= maxHoldMs && diffMs >= 0) {
                rotativoState = lastRotativoState.state;
            }
        }

        const distanceMeters = previousPoint
            ? haversineDistance(previousPoint.latitude, previousPoint.longitude, lat, lon)
            : 0;

        const movement = determineMovementState(speed, distanceMeters);
        // BATCH N+1 FIX: Usar el contexto ya resuelto en el mapa batch
        const geofenceContext = geofenceBatchMap.get(validMeasIdx) ?? { enParque: false, enTaller: false };
        validMeasIdx++;

        let clave = determineOperationalKeyFromContext({
            enParque: geofenceContext.enParque,
            enTaller: geofenceContext.enTaller,
            movement,
            rotativoState
        });

        if (clave === 3 && speed !== null && speed >= MOVEMENT_SPEED_THRESHOLD_KMH) {
            clave = 2;
        }

        samples.push({
            timestamp: measurement.timestamp,
            latitude: lat,
            longitude: lon,
            speedKmh: speed,
            movement,
            clave
        });

        previousPoint = samples[samples.length - 1];
    }

    const segmentsRaw = buildSegmentsFromSamples(sessionId, samples);
    const segmentosNormalizados = segmentsRaw.flatMap(segment => splitSegmentAcrossMidnights(segment));
    const segmentosInferidos = applyMissionInference(segmentosNormalizados);
    const segmentosOrdenados = sortSegmentsByStart(segmentosInferidos);

    const distribucion = segmentosOrdenados.reduce<Record<number, number>>((acc, s) => {
        acc[s.clave] = (acc[s.clave] || 0) + 1;
        return acc;
    }, {});

    logger.info('📊 Distribución de claves (nueva lógica)', distribucion);

    if (segmentosOrdenados.length > 0) {
        await prisma.operationalStateSegment.createMany({
            data: segmentosOrdenados.map(segment => ({
                sessionId,
                clave: segment.clave,
                startTime: segment.startTime,
                endTime: segment.endTime,
                durationSeconds: segment.endTime && segment.startTime
                    ? Math.round((segment.endTime.getTime() - segment.startTime.getTime()) / 1000)
                    : 0
            }))
        });
    }

    logger.info('✅ Segmentos operacionales guardados en BD', {
        sessionId,
        count: segmentosOrdenados.length
    });

    return segmentosOrdenados;
}

function splitSegmentAcrossMidnights(segment: OperationalSegment): OperationalSegment[] {
    if (!segment.endTime || segment.endTime <= segment.startTime) {
        return [segment];
    }

    const boundaries = collectMidnightBoundaries(segment.startTime, segment.endTime);

    if (boundaries.length === 0) {
        return [segment];
    }

    const parts: OperationalSegment[] = [];
    let currentStart = segment.startTime;

    for (const boundary of boundaries) {
        if (boundary <= currentStart || boundary >= segment.endTime) {
            continue;
        }

        parts.push({
            sessionId: segment.sessionId,
            clave: segment.clave,
            startTime: currentStart,
            endTime: boundary
        });
        currentStart = boundary;
    }

    parts.push({
        sessionId: segment.sessionId,
        clave: segment.clave,
        startTime: currentStart,
        endTime: segment.endTime
    });

    return parts;
}

function collectMidnightBoundaries(start: Date, end: Date): Date[] {
    if (!end || end <= start) {
        return [];
    }

    const boundaries: Date[] = [];
    const startLocal = formatLocalDate(start);
    const endLocal = formatLocalDate(end);

    if (startLocal === endLocal) {
        return boundaries;
    }

    let cursorLocal = startLocal;

    while (true) {
        cursorLocal = incrementLocalDate(cursorLocal);
        const boundary = getUtcMidnightForLocalDate(cursorLocal);

        if (boundary >= end) {
            break;
        }

        if (boundary > start) {
            boundaries.push(boundary);
        }

        if (cursorLocal >= endLocal) {
            break;
        }
    }

    return boundaries;
}

function formatLocalDate(date: Date): string {
    return dateFormatter.format(date);
}

function incrementLocalDate(localDate: string): string {
    const [year, month, day] = localDate.split('-').map(Number);
    const tentative = new Date(Date.UTC(year, month - 1, day, 12));
    tentative.setUTCDate(tentative.getUTCDate() + 1);
    return dateFormatter.format(tentative);
}

function getUtcMidnightForLocalDate(localDate: string): Date {
    const [year, month, day] = localDate.split('-').map(Number);
    const approximateUtc = new Date(Date.UTC(year, month - 1, day));
    const offset = getTimezoneOffsetMilliseconds(approximateUtc);
    return new Date(approximateUtc.getTime() - offset);
}

function getTimezoneOffsetMilliseconds(date: Date): number {
    const parts = dateTimeFormatter.formatToParts(date);
    const map: Record<string, string> = {};

    for (const part of parts) {
        if (part.type !== 'literal') {
            map[part.type] = part.value;
        }
    }

    const year = Number(map.year);
    const month = Number(map.month);
    const day = Number(map.day);
    const hour = Number(map.hour);
    const minute = Number(map.minute);
    const second = Number(map.second);

    const asUTC = Date.UTC(year, month - 1, day, hour, minute, second);
    return asUTC - date.getTime();
}

export function normalizarGeocercas(geocercas: RawGeofence[]): NormalizedGeofence[] {
    const result: NormalizedGeofence[] = [];

    for (const geocerca of geocercas) {
        const geometry = parseJsonValue<any>(geocerca.geometry);
        const geometryCenter = parseJsonValue<any>(geocerca.geometryCenter);

        const { centerLat, centerLon, radiusMeters } = resolverCentroYRadio(
            geometry,
            geometryCenter,
            geocerca.geometryRadius
        );

        if (
            centerLat === null ||
            centerLon === null ||
            radiusMeters === null ||
            radiusMeters <= 0
        ) {
            continue;
        }

        // ✅ NUEVO: Extraer coordenadas del polígono si está disponible
        let polygonCoordinates: number[][] | undefined = undefined;
        if (geometry && geometry.type === 'Polygon' && Array.isArray(geometry.coordinates) && geometry.coordinates.length > 0) {
            polygonCoordinates = geometry.coordinates[0]; // Primer anillo (exterior)
        }

        result.push({
            id: geocerca.id,
            name: geocerca.name,
            tag: geocerca.tag ? geocerca.tag.toUpperCase() : null,
            centerLat,
            centerLon,
            radiusMeters,
            polygonCoordinates
        });
    }

    return result;
}

function resolverCentroYRadio(
    geometry: unknown,
    geometryCenter: unknown,
    geometryRadius: number | null
): { centerLat: number | null; centerLon: number | null; radiusMeters: number | null } {
    const centro = extraerCentro(geometryCenter) || extraerCentro(geometry);
    if (!centro) {
        return { centerLat: null, centerLon: null, radiusMeters: null };
    }

    let radius = numeroValido(geometryRadius) ? Number(geometryRadius) : null;
    if (!numeroValido(radius)) {
        radius = extraerRadio(geometry);
    }

    if (!numeroValido(radius) && geometry) {
        radius = estimarRadioDesdeGeometria(geometry, centro);
    }

    if (!numeroValido(radius)) {
        return { centerLat: centro.lat, centerLon: centro.lon, radiusMeters: null };
    }

    return { centerLat: centro.lat, centerLon: centro.lon, radiusMeters: radius! };
}

function parseJsonValue<T>(valor: unknown): T | null {
    if (valor === null || valor === undefined) {
        return null;
    }
    if (typeof valor === 'string') {
        try {
            return JSON.parse(valor) as T;
        } catch (error) {
            logger.warn('⚠️ No se pudo parsear JSON de geocerca', { error });
            return null;
        }
    }

    return valor as T;
}

function extraerCentro(origen: unknown): { lat: number; lon: number } | null {
    if (!origen || typeof origen !== 'object') {
        return null;
    }
    const o = origen as Record<string, unknown>;

    if (typeof o['lat'] === 'number' && typeof o['lon'] === 'number') {
        return { lat: o['lat'], lon: o['lon'] };
    }

    if (typeof o['lat'] === 'number' && typeof o['lng'] === 'number') {
        return { lat: o['lat'], lon: o['lng'] };
    }

    if (typeof o['latitude'] === 'number' && typeof o['longitude'] === 'number') {
        return { lat: o['latitude'], lon: o['longitude'] };
    }

    if (Array.isArray(o['coordinates'])) {
        const coords = o['coordinates'] as unknown[];
        if (
            o['type'] &&
            typeof o['type'] === 'string' &&
            o['type'].toLowerCase() === 'point' &&
            coords.length === 2 &&
            numeroValido(coords[0]) &&
            numeroValido(coords[1])
        ) {
            const [lon, lat] = coords as [number, number];
            return { lat, lon };
        }

        if (Array.isArray(coords[0]) && Array.isArray((coords[0] as unknown[])[0])) {
            const centroPoligono = calcularCentroPoligono(coords[0] as unknown[]);
            if (centroPoligono) {
                return centroPoligono;
            }
        }
    }

    if (o['center'] && typeof o['center'] === 'object') {
        return extraerCentro(o['center']);
    }

    return null;
}

function calcularCentroPoligono(coordinates: unknown[]): { lat: number; lon: number } | null {
    if (!Array.isArray(coordinates) || coordinates.length === 0) {
        return null;
    }

    let sumLat = 0;
    let sumLon = 0;
    let count = 0;

    for (const punto of coordinates) {
        if (Array.isArray(punto) && punto.length >= 2) {
            const lon = Number((punto as unknown[])[0]);
            const lat = Number((punto as unknown[])[1]);

            if (numeroValido(lon) && numeroValido(lat)) {
                sumLat += lat;
                sumLon += lon;
                count++;
            }
        }
    }

    if (count === 0) {
        return null;
    }

    return {
        lat: sumLat / count,
        lon: sumLon / count
    };
}

function extraerRadio(origen: unknown): number | null {
    if (!origen || typeof origen !== 'object') {
        return null;
    }
    const o = origen as Record<string, unknown>;

    if (numeroValido(o['radius'])) {
        return Number(o['radius']);
    }

    if (numeroValido(o['radiusMeters'])) {
        return Number(o['radiusMeters']);
    }

    if (o['type'] && typeof o['type'] === 'string' && o['type'].toLowerCase() === 'circle') {
        const center = o['center'] as Record<string, unknown> | undefined;
        if (center && numeroValido(center['radius'])) {
            return Number(center['radius']);
        }
    }

    return null;
}

function estimarRadioDesdeGeometria(geometry: unknown, centro: { lat: number; lon: number }): number | null {
    if (!geometry || typeof geometry !== 'object') {
        return null;
    }
    const geo = geometry as Record<string, unknown>;
    if (!Array.isArray(geo['coordinates'])) {
        return null;
    }

    const coords = geo['coordinates'] as unknown[];
    const puntos: unknown[] = Array.isArray(coords[0]) && !numeroValido((coords[0] as unknown[])[0])
        ? (coords[0] as unknown[])
        : coords;

    let maxDistancia = 0;
    let encontrado = false;

    for (const punto of puntos) {
        if (Array.isArray(punto) && punto.length >= 2) {
            const lon = Number(punto[0]);
            const lat = Number(punto[1]);
            if (numeroValido(lon) && numeroValido(lat)) {
                const distancia = haversineDistance(centro.lat, centro.lon, lat, lon);
                if (distancia > maxDistancia) {
                    maxDistancia = distancia;
                    encontrado = true;
                }
            }
        }
    }

    return encontrado ? maxDistancia : null;
}

function numeroValido(valor: unknown): valor is number {
    return typeof valor === 'number' && Number.isFinite(valor);
}

/**
 * ✅ NUEVO: Verificar si un punto está dentro de un polígono usando ray casting
 * GeoJSON usa formato [lon, lat] para coordenadas
 */
function pointInPolygon(lat: number, lon: number, polygon: number[][]): boolean {
    if (!polygon || polygon.length < 3) {
        return false;
    }

    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
        // GeoJSON: [lon, lat]
        const xi = polygon[i][0], yi = polygon[i][1]; // lon, lat del vértice i
        const xj = polygon[j][0], yj = polygon[j][1]; // lon, lat del vértice j

        // Ray casting algorithm: verificar si el rayo horizontal desde (lon, lat) intersecta el borde
        const intersect = ((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / ((yj - yi) + 1e-12) + xi);
        if (intersect) {
            inside = !inside;
        }
    }
    return inside;
}

/**
 * ✅ MEJORADO: Usar PostGIS directamente para verificación precisa de geocercas
 * Reemplaza pointInPolygon/radio con ST_Contains() de PostGIS
 */
export async function obtenerContextoGeocercas(
    lat: number,
    lon: number,
    organizationId: string,
    opts?: { toleranceMeters?: number }
): Promise<GeofenceContext> {
    if (!coordenadaValida(lat, lon)) {
        return {
            enParque: false,
            enTaller: false,
            distanciaParqueActual: Number.POSITIVE_INFINITY
        };
    }

    const tol = opts?.toleranceMeters ?? 30; // tolerancia para borde/polígono

    try {
        const organizationIdString: string = String(organizationId);

        // ✅ CORRECCIÓN CLAVE 1: Geofence con tag flexible (parque, PARQUE, PARQUE_CENTRAL, etc.) + tabla Park como fallback
        // 1. Verificar parques en Geofence (tag = PARQUE o empieza por PARQUE)
        const parquesResult = await prisma.$queryRaw<Array<{
            id: string;
            name: string;
            distancia: number;
        }>>`
            SELECT 
                g.id,
                g.name,
                ST_Distance(
                    COALESCE(
                        g.geometry_postgis,
                        ST_SetSRID(ST_GeomFromGeoJSON(g.geometry::text), 4326)
                    ),
                    ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)
                ) * 111000 as distancia
            FROM "Geofence" g
            WHERE g."organizationId" = ${organizationIdString}
              AND g.enabled = true
              AND (UPPER(TRIM(COALESCE(g.tag, ''))) = 'PARQUE' OR UPPER(TRIM(COALESCE(g.tag, ''))) LIKE 'PARQUE%')
              AND (g.geometry_postgis IS NOT NULL OR g.geometry IS NOT NULL)
              AND (
                    ST_Contains(
                        COALESCE(
                            g.geometry_postgis,
                            ST_SetSRID(ST_GeomFromGeoJSON(g.geometry::text), 4326)
                        ),
                        ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)
                    )
                    OR ST_DWithin(
                        COALESCE(
                            g.geometry_postgis::geography,
                            ST_SetSRID(ST_GeomFromGeoJSON(g.geometry::text), 4326)::geography
                        ),
                        ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography,
                        ${tol}
                    )
              )
            ORDER BY distancia ASC
            LIMIT 1
        `;

        // 2. Fallback: verificar tabla Park (parques de Administración) si Geofence no encontró nada
        let enParqueFromGeofence = parquesResult.length > 0;
        let enParqueFromPark = false;
        if (!enParqueFromGeofence) {
            try {
                const parkResult = await prisma.$queryRaw<Array<{ id: string }>>`
                    SELECT p.id
                    FROM "Park" p
                    WHERE p."organizationId" = ${organizationIdString}
                      AND p.geometry IS NOT NULL
                      AND ST_Contains(
                          ST_SetSRID(ST_GeomFromGeoJSON(p.geometry::text), 4326),
                          ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)
                      )
                    LIMIT 1
                `;
                enParqueFromPark = parkResult.length > 0;
            } catch (parkErr: unknown) {
                logger.debug('Fallback Park en obtenerContextoGeocercas:', parkErr instanceof Error ? parkErr.message : String(parkErr));
            }
        }

        // Verificar talleres
        const talleresResult = await prisma.$queryRaw<Array<{
            id: string;
            name: string;
        }>>`
            SELECT 
                g.id,
                g.name
            FROM "Geofence" g
            WHERE g."organizationId" = ${organizationIdString}
              AND g.enabled = true
              AND UPPER(g.tag) = 'TALLER'
              AND (g.geometry_postgis IS NOT NULL OR g.geometry IS NOT NULL)
              AND ST_Contains(
                  COALESCE(
                      g.geometry_postgis,
                      ST_SetSRID(ST_GeomFromGeoJSON(g.geometry::text), 4326)
                  ),
                  ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)
              )
            LIMIT 1
        `;

        // Calcular distancia al parque más cercano (Geofence + Park)
        let distanciaParqueActual = Number.POSITIVE_INFINITY;
        try {
            const distanciaParqueResult = await prisma.$queryRaw<Array<{
                distancia: number | null;
            }>>`
                SELECT MIN(d) as distancia FROM (
                    SELECT ST_Distance(
                        COALESCE(g.geometry_postgis, ST_SetSRID(ST_GeomFromGeoJSON(g.geometry::text), 4326)),
                        ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)
                    ) * 111000 as d
                    FROM "Geofence" g
                    WHERE g."organizationId" = ${organizationIdString}
                      AND g.enabled = true
                      AND (UPPER(TRIM(COALESCE(g.tag, ''))) = 'PARQUE' OR UPPER(TRIM(COALESCE(g.tag, ''))) LIKE 'PARQUE%')
                      AND (g.geometry_postgis IS NOT NULL OR g.geometry IS NOT NULL)
                    UNION ALL
                    SELECT ST_Distance(
                        ST_SetSRID(ST_GeomFromGeoJSON(p.geometry::text), 4326),
                        ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)
                    ) * 111000 as d
                    FROM "Park" p
                    WHERE p."organizationId" = ${organizationIdString}
                      AND p.geometry IS NOT NULL
                ) sub
            `;
            const d = distanciaParqueResult[0]?.distancia;
            if (d != null && !Number.isNaN(d)) {
                distanciaParqueActual = d;
            }
        } catch (distErr: unknown) {
            logger.debug('Error calculando distancia a parque:', distErr instanceof Error ? distErr.message : String(distErr));
        }

        const enParque = enParqueFromGeofence || enParqueFromPark;
        const enTaller = talleresResult.length > 0;

        return {
            enParque,
            enTaller,
            distanciaParqueActual
        };

    } catch (error) {
        logger.error('Error verificando contexto de geocercas con PostGIS:', error);
        // Fallback: retornar valores por defecto
        return {
            enParque: false,
            enTaller: false,
            distanciaParqueActual: Number.POSITIVE_INFINITY
        };
    }
}

function coordenadaValida(lat: number, lon: number): boolean {
    return numeroValido(lat) &&
        numeroValido(lon) &&
        lat !== 0 &&
        lon !== 0 &&
        lat >= -90 &&
        lat <= 90 &&
        lon >= -180 &&
        lon <= 180;
}

function determinarClavePrioritaria(contexto: DeterminacionClaveContext): number {
    // Prioridad 0 > 1 > 2 > 3 > 5
    if (contexto.enTaller && !contexto.enMovimiento && !contexto.rotativoOn) {
        return 0;
    }

    if (contexto.enParque && !contexto.enMovimiento && !contexto.rotativoOn) {
        return 1;
    }

    const velocidad = contexto.velocidadKmh ?? 0;

    if (
        contexto.rotativoOn &&
        velocidad >= EMERGENCY_SPEED_THRESHOLD_KMH &&
        (!contexto.enParque || !contexto.estabaEnParque)
    ) {
        return 2;
    }

    const acercamientoAlParque =
        contexto.enMovimiento &&
        !contexto.rotativoOn &&
        contexto.distanciaParqueAnterior !== Number.POSITIVE_INFINITY &&
        contexto.distanciaParqueActual < contexto.distanciaParqueAnterior - REGRESO_METERS_THRESHOLD;

    if (
        !contexto.enMovimiento &&
        contexto.rotativoOn &&
        !contexto.enParque &&
        contexto.tiempoParadoConRotativoOn >= INCENDIO_STOP_THRESHOLD_SECONDS &&
        contexto.fueraParqueSegundos >= INCENDIO_STOP_THRESHOLD_SECONDS
    ) {
        return 3;
    }

    if (acercamientoAlParque) {
        return 5;
    }

    if (
        !contexto.rotativoOn &&
        contexto.estabaEnClave3 &&
        !contexto.enParque
    ) {
        return 5;
    }

    return contexto.enParque ? 1 : 5;
}

/**
 * Estadísticas de segmentos de una sesión
 */
export async function getSegmentStats(sessionId: string): Promise<SegmentStats> {
    const segments = await prisma.$queryRaw<any[]>`
        SELECT clave, "startTime", "endTime"
        FROM operational_state_segments
        WHERE "sessionId"::text = ${sessionId}
    `;

    const stats: SegmentStats = {
        total: segments.length,
        byKey: {
            clave0: 0,
            clave1: 0,
            clave2: 0,
            clave3: 0,
            clave5: 0
        },
        totalDuration: 0
    };

    for (const segment of segments) {
        const duration = (segment.endTime.getTime() - segment.startTime.getTime()) / 1000;
        stats.totalDuration += duration;

        const key = `clave${segment.clave}` as keyof typeof stats.byKey;
        stats.byKey[key]++;
    }

    return stats;
}

interface SegmentStats {
    total: number;
    byKey: {
        clave0: number;
        clave1: number;
        clave2: number;
        clave3: number;
        clave5: number;
    };
    totalDuration: number;
}
/**
 * Convierte segmentos operacionales en OperationalKey
 * Enriquece con datos GPS y geocercas
 */
export async function convertSegmentsToOperationalKeys(sessionId: string): Promise<number> {
    logger.info('🔑 Convirtiendo segmentos a OperationalKeys', { sessionId });

    try {
        // Verificar si ya existen OperationalKeys para esta sesión
        const existingKeys = await prisma.operationalKey.count({
            where: { sessionId }
        });

        if (existingKeys > 0) {
            logger.info(`⚠️ Ya existen ${existingKeys} OperationalKeys para esta sesión`, { sessionId });
            return existingKeys;
        }

        // Obtener segmentos de la sesión
        const segments = await prisma.$queryRaw<any[]>`
            SELECT id, clave, "startTime", "endTime", "durationSeconds"
            FROM operational_state_segments
            WHERE "sessionId"::text = ${sessionId}
            ORDER BY "startTime" ASC
        `;

        if (segments.length === 0) {
            logger.warn('⚠️ No hay segmentos operacionales para convertir', { sessionId });
            return 0;
        }

        logger.info(`📊 Procesando ${segments.length} segmentos operacionales`);

        // Obtener primer y último punto GPS de la sesión para geocercas
        const gpsData = await prisma.gpsMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' },
            select: { timestamp: true, latitude: true, longitude: true }
        });

        // Crear OperationalKeys a partir de los segmentos
        let created = 0;
        for (const segment of segments) {
            // ✅ CORRELACIÓN AMPLIADA: Buscar GPS con tolerancia progresiva
            // 1. Primero buscar GPS exacto (±10 seg)
            // 2. Si no hay, buscar GPS cercano (±1 min)
            // 3. Si no hay, buscar GPS más lejano (±5 min)
            let startGps = gpsData.find(g =>
                Math.abs(g.timestamp.getTime() - segment.startTime.getTime()) < 10000 // 10 seg
            );

            if (!startGps) {
                startGps = gpsData.find(g =>
                    Math.abs(g.timestamp.getTime() - segment.startTime.getTime()) < 60000 // 1 min
                );
            }

            if (!startGps) {
                startGps = gpsData.find(g =>
                    Math.abs(g.timestamp.getTime() - segment.startTime.getTime()) < 300000 // 5 min
                );
            }

            let endGps = gpsData.find(g =>
                Math.abs(g.timestamp.getTime() - segment.endTime.getTime()) < 10000 // 10 seg
            );

            if (!endGps) {
                endGps = gpsData.find(g =>
                    Math.abs(g.timestamp.getTime() - segment.endTime.getTime()) < 60000 // 1 min
                );
            }

            if (!endGps) {
                endGps = gpsData.find(g =>
                    Math.abs(g.timestamp.getTime() - segment.endTime.getTime()) < 300000 // 5 min
                );
            }

            // ✅ MEJORA: Buscar GPS dentro del segmento si no hay en inicio/fin
            if (!startGps || !endGps) {
                const gpsEnSegmento = gpsData.find(g => {
                    const gpsTime = g.timestamp.getTime();
                    const segStart = segment.startTime.getTime();
                    const segEnd = segment.endTime.getTime();
                    return gpsTime >= segStart && gpsTime <= segEnd;
                });

                if (gpsEnSegmento) {
                    if (!startGps) startGps = gpsEnSegmento;
                    if (!endGps) endGps = gpsEnSegmento;
                }
            }

            // Detectar geocerca en punto de inicio (si hay coordenadas)
            let geofenceId: string | null = null;
            let geofenceName: string | null = null;

            if (startGps) {
                const geofence = await prisma.$queryRaw<any[]>`
                    SELECT
                        id,
                        name
                    FROM "Geofence"
                    WHERE
                        ST_Contains(
                            ST_SetSRID(
                                ST_GeomFromGeoJSON(geometry::text),
                                4326
                            ),
                            ST_SetSRID(
                                ST_MakePoint(${startGps.longitude}, ${startGps.latitude}),
                                4326
                            )
                        )
                    ORDER BY
                        ST_Distance(
                            ST_SetSRID(
                                ST_MakePoint(${startGps.longitude}, ${startGps.latitude}),
                                4326
                            ),
                            ST_SetSRID(
                                ST_GeomFromGeoJSON(geometry::text),
                                4326
                            )
                    )
                    LIMIT 1
                `;

                if (geofence && geofence.length > 0) {
                    geofenceId = geofence[0].id;
                    geofenceName = geofence[0].name;
                }
            }

            // Determinar estado del rotativo en ese momento
            const rotativoMeasurement = await prisma.rotativoMeasurement.findFirst({
                where: {
                    sessionId,
                    timestamp: {
                        gte: segment.startTime,
                        lte: segment.endTime
                    }
                },
                orderBy: { timestamp: 'asc' }
            });

            const rotativoState = rotativoMeasurement ?
                (rotativoMeasurement.state === '1' || rotativoMeasurement.state === '2') : false;

            // Crear OperationalKey
            await prisma.operationalKey.create({
                data: {
                    sessionId,
                    keyType: segment.clave,
                    keyTypeName: KEY_TYPE_NAMES[segment.clave] || `CLAVE_${segment.clave}`,
                    startTime: segment.startTime,
                    endTime: segment.endTime,
                    duration: segment.durationSeconds || Math.floor((segment.endTime.getTime() - segment.startTime.getTime()) / 1000),
                    startLat: startGps?.latitude || null,
                    startLon: startGps?.longitude || null,
                    endLat: endGps?.latitude || null,
                    endLon: endGps?.longitude || null,
                    rotativoState,
                    geofenceId,
                    geofenceName,
                    details: {
                        segmentId: segment.id,
                        hasGPS: !!startGps,
                        hasGeofence: !!geofenceName
                    }
                }
            });

            created++;
        }

        logger.info(`✅ ${created} OperationalKeys creados exitosamente`, { sessionId });
        return created;

    } catch (error: unknown) {
        logger.error('Error convirtiendo segmentos a OperationalKeys', { sessionId, error: error instanceof Error ? error.message : String(error) });
        throw error;
    }
}

function applyMissionInference(segments: OperationalSegment[]): OperationalSegment[] {
    if (segments.length === 0) {
        return segments;
    }

    const ordered = sortSegmentsByStart(segments);
    const inferred: OperationalSegment[] = [];

    for (let i = 0; i < ordered.length - 1; i++) {
        const current = ordered[i];
        const next = ordered[i + 1];

        if (current.clave !== 2 || next.clave !== 5) {
            continue;
        }

        const gapMs = next.startTime.getTime() - current.endTime.getTime();
        if (gapMs <= 5000 || gapMs <= 0) {
            continue;
        }

        const gapSeconds = gapMs / 1000;
        if (gapSeconds > MISSION_GAP_MAX_SECONDS) {
            continue;
        }

        inferred.push({
            sessionId: current.sessionId,
            clave: 3,
            startTime: current.endTime,
            endTime: next.startTime
        });
    }

    if (inferred.length === 0) {
        return segments;
    }

    const combined = [...segments, ...inferred];
    return sortSegmentsByStart(combined).filter(segment => {
        const durationSeconds = (segment.endTime.getTime() - segment.startTime.getTime()) / 1000;
        return durationSeconds >= 5;
    });
}

function sortSegmentsByStart(segments: OperationalSegment[]): OperationalSegment[] {
    return [...segments].sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
}


