import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';
import { debugLog, debugLogEntry, debugLogExit, debugLogBefore, debugLogAfter, debugLogBranch, debugLogError } from '../utils/debugLogger';
import { dataCorrelationService } from './DataCorrelationService';
import { validateAndNormalizeSI, formatSIForStorage } from '../utils/siValidator';
import { classifySeverityFromSI } from '../utils/severity';
import { isFrontalRolloverRisk } from '../utils/sifCalculator';
import { LATERAL_ACCEL_THRESHOLDS_MS2, SLOPE_THRESHOLDS_DEG } from '../utils/unitsConfig';
import { classifyEventDescriptively } from '../utils/descriptiveEventClassification';
import { canonicalizeTypes, pickPrimaryType } from '../utils/eventTypeCanonicalizer';
import { DYNAMIC_ROTATION_AXIS, COMPOUND_DETECTION } from '../config/eventDetection';
import { runCompoundEvaluation } from './compoundEventDetector';
import { getDefaultLens } from './LensService';
import { logAudit, AuditDecisionTypes } from './AuditService';
import * as crypto from 'crypto';
const logger = createLogger('EventDetectorWithGPS');

/**
 * Resultado estándar de una detección de eventos para una sesión.
 *
 * Nota (2026-04-16, ADR-0015): este tipo vivía anteriormente en
 * `EventDetectorFactory.ts`. Al eliminarse el subsistema experimental
 * (AdvancedEventDetector, CompoundEventDetector, EventDetectorFactory,
 * ImprovedStabilityCalculator) se trasladó aquí conforme a la instrucción
 * documentada en el propio factory antes de su eliminación.
 */
export interface DetectionResult {
    success: boolean;
    eventsGenerated: number;
    skipped?: boolean;
    reason?: string;
    errors?: string[];
}

/** Safely coerce nullable number to number (default 0) for sensor comparisons */
const n = (v: number | null | undefined): number => v ?? 0;

interface StabilityMeasurementLike {
    timestamp: Date;
    si?: number | null;
    sif?: number | null;
    ax?: number | null;
    ay?: number | null;
    az?: number | null;
    gx?: number | null;
    gy?: number | null;
    gz?: number | null;
    roll?: number | null;
    pitch?: number | null;
    yaw?: number | null;
    speed?: number | null;
    lat?: number | null;
    lon?: number | null;
    interpolatedGPS?: boolean;
    rotativoState?: number;
    [key: string]: unknown;
}

interface LensConfigShape {
    thresholds?: { grave?: number; moderada?: number; leve?: number };
    config?: { thresholds?: { event?: number }; rules?: { episodeGapMs?: number; maxEpisodeMs?: number } };
    [key: string]: unknown;
}

/** Umbrales para detección automática de sensor anómalo (patrón DOBACK024) */
const SENSOR_ANOMALY_THRESHOLDS = {
    /** stddev(SI) > este valor indica variabilidad anormal */
    SI_STDDEV: 0.12,
    /** Más de N mediciones con |roll| > 10000° indica picos imposibles */
    ROLL_EXTREME_COUNT: 1500,
    /** max(|roll|) > este valor indica corrupción de datos */
    ROLL_MAX_ABS: 50000,
    /** Máximo de mediciones a muestrear para no penalizar rendimiento */
    SAMPLE_SIZE: 10000,
    /** Descartar mediciones con |roll| > este valor (físicamente imposible) antes de EMA */
    ROLL_FILTER_DEG: 1000
};

/**
 * Coeficientes para reconstrucción de SI desde acelerómetros (ax, ay, az),
 * sin usar el canal de roll. Calibrados mediante regresión múltiple sobre
 * 332.232 muestras limpias del DOBACK028 (vehículo de referencia CMadrid,
 * 3 sesiones oct-2025 / dic-2025 / feb-2026).
 *
 * Fórmula: SI_rec = INTERCEPT + AX_COEF*|ax| + AY_COEF*|ay| + AZ_COEF*az
 * RMSE de validación = 0.00373  |  Pearson(SI, |ax|) = -0.995
 *
 * Justificación: ax (aceleración longitudinal) explica el 99,5 % de la
 * varianza de SI en sensor limpio. El canal roll tiene influencia marginal
 * pero cuando sufre spikes extremos (ej. |roll| > 100.000°) satura el SI
 * a 0 vía la fórmula del firmware, generando falsas incidencias graves.
 * La reconstrucción se aplica únicamente cuando detectSensorAnomaly() = true
 * o sensorAnomalyMitigation = 'always', por lo que sensores limpios
 * (DOBACK022, 023, 025, 027, 028) no se ven afectados.
 */
const SI_RECONSTRUCTION_COEFFS = {
    INTERCEPT:  0.94002,
    AX_COEF:   -0.001108,   // negativo: a mayor |ax|, menor SI
    AY_COEF:    0.0000037,
    AZ_COEF:    0.0000614,
} as const;

/**
 * Filtra mediciones con |roll| imposible (> maxRollDeg).
 * Solo se aplica cuando hay anomalía de sensor; elimina datos que sabemos son erróneos.
 * @param measurements Mediciones ordenadas por timestamp
 * @param maxRollDeg Máximo |roll| permitido (por defecto 1000°, valores >100° son imposibles)
 */
function filterRollImpossible(measurements: StabilityMeasurementLike[], maxRollDeg: number = SENSOR_ANOMALY_THRESHOLDS.ROLL_FILTER_DEG): StabilityMeasurementLike[] {
    if (!measurements?.length) return measurements;
    const filtered = measurements.filter(m => {
        const roll = Number(m?.roll);
        if (!Number.isFinite(roll)) return true; // sin roll válido, mantener
        return Math.abs(roll) <= maxRollDeg;
    });
    if (filtered.length < measurements.length) {
        logger.debug(`[SensorAnomaly] Filtradas ${measurements.length - filtered.length} mediciones con |roll| > ${maxRollDeg}°`);
    }
    return filtered;
}

/**
 * Reconstruye el campo SI de cada medición usando los acelerómetros (ax, ay, az),
 * descartando el canal de roll corrompido.
 *
 * Debe llamarse ANTES de applySISmoothing y DESPUÉS de filterRollImpossible,
 * únicamente cuando se ha detectado anomalía de sensor. En sensores limpios
 * el flujo normal no pasa por aquí.
 *
 * Devuelve un nuevo array (no muta el original). Las mediciones sin ax/ay/az
 * válidos conservan su SI original como fallback.
 *
 * @param measurements Mediciones (con campos ax, ay, az) ordenadas por timestamp
 */
function reconstructSIFromAccelerometers(measurements: StabilityMeasurementLike[]): StabilityMeasurementLike[] {
    if (!measurements?.length) return measurements;
    let nReconstructed = 0;
    const result = measurements.map(m => {
        const ax = Number(m?.ax);
        const ay = Number(m?.ay);
        const az = Number(m?.az);
        if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(az)) {
            return m; // fallback: mantener SI original si faltan acelerómetros
        }
        const siRec = Math.max(0, Math.min(1,
            SI_RECONSTRUCTION_COEFFS.INTERCEPT
            + SI_RECONSTRUCTION_COEFFS.AX_COEF * Math.abs(ax)
            + SI_RECONSTRUCTION_COEFFS.AY_COEF * Math.abs(ay)
            + SI_RECONSTRUCTION_COEFFS.AZ_COEF * az
        ));
        nReconstructed++;
        return { ...m, si: siRec };
    });
    logger.debug(`[SensorAnomaly] SI reconstruido desde ax/ay/az: ${nReconstructed}/${measurements.length} muestras`);
    return result;
}

/**
 * Detecta si las mediciones de una sesión muestran el patrón de sensor anómalo
 * (variabilidad SI extrema, roll imposible). Usado para aplicar corrección automática.
 * No modifica datos; solo devuelve si se recomienda suavizado.
 */
function detectSensorAnomaly(measurements: StabilityMeasurementLike[]): boolean {
    if (!measurements?.length) return false;
    const n = Math.min(measurements.length, SENSOR_ANOMALY_THRESHOLDS.SAMPLE_SIZE);
    const step = measurements.length <= n ? 1 : Math.max(1, Math.floor(measurements.length / n));
    const sample: StabilityMeasurementLike[] = [];
    for (let i = 0; i < measurements.length && sample.length < n; i += step) {
        sample.push(measurements[i]);
    }
    if (sample.length === 0) return false;
    let sumSi = 0, sumSqSi = 0;
    let siCount = 0;
    let rollExtremeCount = 0;
    let rollMaxAbs = 0;
    for (const m of sample) {
        const si = Number(m?.si);
        if (Number.isFinite(si)) {
            sumSi += si;
            sumSqSi += si * si;
            siCount++;
        }
        const roll = Number(m?.roll);
        if (Number.isFinite(roll)) {
            const absRoll = Math.abs(roll);
            if (absRoll > 10000) rollExtremeCount++;
            if (absRoll > rollMaxAbs) rollMaxAbs = absRoll;
        }
    }
    const meanSi = siCount > 0 ? sumSi / siCount : 0;
    const stddevSi = siCount > 0 ? Math.sqrt(Math.max(0, sumSqSi / siCount - meanSi * meanSi)) : 0;
    const siAnomaly = stddevSi > SENSOR_ANOMALY_THRESHOLDS.SI_STDDEV;
    const rollCountAnomaly = rollExtremeCount > SENSOR_ANOMALY_THRESHOLDS.ROLL_EXTREME_COUNT;
    const rollMaxAnomaly = rollMaxAbs > SENSOR_ANOMALY_THRESHOLDS.ROLL_MAX_ABS;
    const anomaly = siAnomaly || rollCountAnomaly || rollMaxAnomaly;
    if (anomaly) {
        logger.info(`[SensorAnomaly] Detectado patrón anómalo: stddev_si=${stddevSi.toFixed(3)} (${siAnomaly}), roll_extreme=${rollExtremeCount} (${rollCountAnomaly}), max_roll=${rollMaxAbs.toFixed(0)}° (${rollMaxAnomaly}) → aplicando suavizado SI`);
    }
    return anomaly;
}

/**
 * Aplica suavizado EMA (Exponential Moving Average) al campo SI de las mediciones.
 * Reduce el impacto de picos de ruido del sensor sin eliminar caídas reales y sostenidas.
 *
 * @param measurements Mediciones ordenadas por timestamp
 * @param window Tamaño de ventana EMA (1 = sin suavizado)
 * @returns Mediciones con SI suavizado (copia, no muta el original)
 */
export function applySISmoothing(measurements: StabilityMeasurementLike[], window: number): StabilityMeasurementLike[] {
    if (window <= 1 || measurements.length === 0) return measurements;
    const alpha = 2 / (window + 1);
    const result = new Array(measurements.length);
    let ema = n(measurements[0].si);
    for (let i = 0; i < measurements.length; i++) {
        ema = alpha * n(measurements[i].si) + (1 - alpha) * ema;
        result[i] = { ...measurements[i], si: ema };
    }
    return result;
}

/**
 * ✅ PLASMA: Clasifica severidad usando umbrales del lente
 */
function classifySeverityWithLens(si: number, lensConfig: LensConfigShape): string | null {
    const thresholds = lensConfig?.thresholds || {
        grave: 0.20,
        moderada: 0.35,
        leve: 0.50
    };
    
    if (si <= (thresholds.grave ?? 0.20)) {
        return 'GRAVE';
    } else if (si <= (thresholds.moderada ?? 0.35)) {
        return 'MODERADA';
    } else if (si <= (thresholds.leve ?? 0.50)) {
        return 'LEVE';
    } else {
        return null; // Sin evento
    }
}

/**
 * ✅ PLASMA: Calcula la confianza de un evento basado en calidad de datos
 * 
 * @param event Evento detectado
 * @param gpsQuality Porcentaje GPS válido de la sesión (0-100)
 * @param gpsProximitySeconds Diferencia temporal con GPS más cercano (segundos)
 * @param siQuality Calidad de SI ('validated' | 'raw')
 * @param gpsSatellites Número de satélites GPS (opcional)
 * @param gpsHdop HDOP del GPS (opcional)
 * @returns Confianza del evento (0-1)
 */
function calculateEventConfidence(
    event: EventoDetectado,
    gpsQuality: number,
    gpsProximitySeconds: number | null,
    siQuality: 'validated' | 'raw',
    gpsSatellites?: number | null,
    gpsHdop?: number | null
): number {
    let confidence = 0.7; // Base de confianza
    
    // GPS quality (0-1) - máximo 15% de confianza
    // Si gpsQuality es 0 (sin GPS), no penalizar tanto si hay otros indicadores
    if (gpsQuality > 0) {
        confidence += (gpsQuality / 100) * 0.15;
    } else {
        // Sin GPS: confianza base más baja
        confidence = 0.6;
    }
    
    // GPS proximity - más cercano = más confianza
    if (gpsProximitySeconds !== null) {
        if (gpsProximitySeconds <= 5) {
            confidence += 0.1; // GPS muy cercano (≤5s)
        } else if (gpsProximitySeconds <= 15) {
            confidence += 0.05; // GPS cercano (≤15s)
        } else if (gpsProximitySeconds <= 30) {
            confidence += 0.02; // GPS en ventana (≤30s)
        }
        // Si > 30s, no agregar confianza (fuera de ventana)
    }
    
    // SI quality - validado es más confiable
    if (siQuality === 'validated') {
        confidence += 0.05;
    }
    
    // GPS quality indicators (si disponibles)
    if (gpsSatellites !== null && gpsSatellites !== undefined) {
        if (gpsSatellites >= 8) confidence += 0.03;
        else if (gpsSatellites >= 6) confidence += 0.02;
        else if (gpsSatellites >= 4) confidence += 0.01;
    }
    
    if (gpsHdop !== null && gpsHdop !== undefined) {
        if (gpsHdop < 1.0) confidence += 0.02;
        else if (gpsHdop < 2.0) confidence += 0.01;
    }
    
    // Penalizar si GPS es interpolado
    if (event.interpolatedGPS) {
        confidence -= 0.05;
    }
    
    // Asegurar rango [0, 1]
    return Math.max(0.0, Math.min(1.0, confidence));
}

/**
 * Calcula la dirección de la maniobra basándose en inclinación lateral
 * 
 * DECISIÓN TÉCNICA (2026-01-XX - Basada en análisis de datos reales):
 * - Usar roll (inclinación lateral) como fuente principal (más preciso)
 * - Usar ax (aceleración lateral) como fallback si roll no está disponible
 * 
 * Análisis de datos reales (500 eventos):
 * - 53.2% coherentes (ax y roll mismo signo)
 * - 46.8% incoherentes (ax y roll signo opuesto)
 * - Correlación baja (0.080) → ax y roll no están fuertemente relacionados
 * 
 * Interpretación física:
 * - roll > 0 → Inclinación hacia DERECHA → Riesgo vuelco DERECHA
 * - roll < 0 → Inclinación hacia IZQUIERDA → Riesgo vuelco IZQUIERDA
 * - ax > 0 → Inclinación hacia DERECHA (fallback si roll no disponible)
 * - ax < 0 → Inclinación hacia IZQUIERDA (fallback si roll no disponible)
 * 
 * Del firmware Doback (línea 1980, 2258):
 * - ax > 0 → LEDs izquierda→derecha (riesgo vuelco DERECHA)
 * - ax < 0 → LEDs derecha→izquierda (riesgo vuelco IZQUIERDA)
 * 
 * @param ax Aceleración lateral en m/s² (fallback)
 * @param roll Ángulo de inclinación lateral en grados (prioridad si disponible)
 * @param ay Aceleración longitudinal en m/s²
 * @returns Dirección de la maniobra
 */
function calcularDireccionManiobra(ax: number, roll: number | null, ay: number): 'derecha' | 'izquierda' | 'frontal' | 'recto' {
    const ayAbs = Math.abs(ay);
    
    // Prioridad 1: Usar roll si está disponible (más preciso que ax)
    // Umbral: 5 grados de inclinación lateral
    if (roll !== null && !isNaN(roll)) {
        const rollAbs = Math.abs(roll);
        if (rollAbs > 5) {
            return roll > 0 ? 'derecha' : 'izquierda';
        }
    }
    
    // Prioridad 2: Fallback a ax si roll no está disponible o es muy pequeño
    const axAbs = Math.abs(ax);
    if (axAbs > LATERAL_ACCEL_THRESHOLDS_MS2.MIN_TURN) {
        return ax > 0 ? 'derecha' : 'izquierda';
    }
    
    // Prioridad 3: Movimiento longitudinal sin lateral (frenada/aceleración)
    if (ayAbs > LATERAL_ACCEL_THRESHOLDS_MS2.MIN_FRONTAL && axAbs <= LATERAL_ACCEL_THRESHOLDS_MS2.MIN_TURN) {
        return 'frontal';
    }
    
    // Sin movimiento significativo
    return 'recto';
}


export interface EventoDetectado {
    timestamp: Date;
    tipo: string;
    severidad: string; // 'LEVE' | 'MODERADA' | 'GRAVE' | null
    lat: number | null; // ✅ NUEVO: Nullable para eventos sin GPS
    lon: number | null; // ✅ NUEVO: Nullable para eventos sin GPS
    speed: number | null; // ✅ NUEVO: Nullable para eventos sin GPS
    interpolatedGPS: boolean;
    rotativoState: number;
    keyType?: number;
    dedupeKey?: string; // ✅ FASE 2: Clave de deduplicación para idempotencia
    confidence?: number; // ✅ PLASMA: Confianza del evento (0-1)
    lensId?: string; // ✅ PLASMA: ID del lente usado para detección
    // ✅ NUEVO: Dirección de la maniobra
    turnDirection?: 'derecha' | 'izquierda' | 'frontal' | 'recto';
    lateralAccel?: number;
    longitudinalAccel?: number;
    verticalAccel?: number;
    angularVelocity?: number;
    valores: {
        ax: number;
        ay: number;
        az: number;
        gx: number;
        gy: number;
        gz: number;
        roll: number;
        pitch: number;
        yaw: number;
        si: number;
        accmag: number;
    };
    // ✅ NUEVO: Details con clasificación descriptiva (JSON)
    details?: Record<string, unknown>;
}

/**
 * Detecta todos los tipos posibles de evento para una muestra
 * 
 * @param muestra Muestra de estabilidad
 * @param turnDirection Dirección de la maniobra calculada
 * @param descriptiveClassification Clasificación descriptiva (opcional)
 * @returns Array de tipos de eventos detectados
 */
function detectarTiposEvento(
    muestra: StabilityMeasurementLike,
    turnDirection: 'derecha' | 'izquierda' | 'frontal' | 'recto',
    descriptiveClassification?: { type: string; description: string; confidence: number }
): string[] {
    const tipos: string[] = [];
    // Extract nullable sensor values with safe defaults for comparisons
    const si = n(muestra.si), sif = n(muestra.sif), ax = n(muestra.ax);
    const ay = n(muestra.ay), gx = n(muestra.gx), gz = n(muestra.gz);
    const roll = n(muestra.roll);

    // ✅ CATEGORIZACIÓN PRINCIPAL SEGÚN FIRMWARE
    if (muestra.sif !== null && muestra.sif !== undefined) {
        // Prioridad 1: Vuelco frontal (SI > SIF)
        if (si > sif) {
            tipos.push('VUELCO_FRONTAL');
            // Si SIF < 0.17, es crítico (según firmware línea 1955)
            if (isFrontalRolloverRisk(sif)) {
                tipos.push('VUELCO_FRONTAL_CRITICO');
            }
        }
        // Prioridad 2: Vuelco lateral (SI < SIF)
        else if (si < sif) {
            // Dirección según signo de ax (firmware líneas 1980, 2258)
            if (ax > 0) {
                tipos.push('VUELCO_LATERAL_DERECHA');
            } else if (ax < 0) {
                tipos.push('VUELCO_LATERAL_IZQUIERDA');
            } else {
                tipos.push('VUELCO_LATERAL');
            }
        }
    } else {
        // Si no hay SIF, usar solo SI y ax para determinar dirección
        if (ax > 0) {
            tipos.push('VUELCO_LATERAL_DERECHA');
        } else if (ax < 0) {
            tipos.push('VUELCO_LATERAL_IZQUIERDA');
        } else {
            tipos.push('VUELCO_LATERAL');
        }
    }

    // ✅ UMBRALES CRÍTICOS DEL FIRMWARE
    // SI < 0.17 → Crítico (activa señales de voz, firmware línea 1955)
    if (si < 0.17) {
        tipos.push('VUELCO_CRITICO');
    }

    // ✅ DETECCIÓN DE VUELCO INMINENTE
    // Basado en SI muy bajo y alta velocidad angular o inclinación extrema
    if (si < 0.10 && (Math.abs(roll) > 10 || Math.abs(gx) > 30)) {
        tipos.push('VUELCO_INMINENTE');
    }

    // ✅ DERIVA PELIGROSA (alta velocidad angular lateral)
    // Del firmware: gx alto indica deriva peligrosa
    if (Math.abs(gx) > 45) {
        if (turnDirection === 'derecha') {
            tipos.push('DERIVA_PELIGROSA_DERECHA');
        } else if (turnDirection === 'izquierda') {
            tipos.push('DERIVA_PELIGROSA_IZQUIERDA');
        } else {
            tipos.push('DERIVA_PELIGROSA');
        }
    }

    // ✅ FRENADAS Y ACELERACIONES (basado en ay)
    // Del firmware: ay en mg (ya convertido a m/s² por parser)
    // ay < -3.0 m/s² (≈ -300 mg) → FRENADA
    // ay > 3.0 m/s² (≈ 300 mg) → ACELERACIÓN
    if (ay < -3.0) {
        const severidadFrenada = ay < -5.0 ? 'SEVERA' : 'BRUSCA';
        tipos.push(`FRENADA_${severidadFrenada}`);
    } else if (ay > 3.0) {
        const severidadAcel = ay > 5.0 ? 'SEVERA' : 'FUERTE';
        tipos.push(`ACELERACION_${severidadAcel}`);
    } else if (Math.abs(ay) > 300) {
        // Fallback para valores en mg no convertidos (compatibilidad)
        tipos.push('MANIOBRA_BRUSCA');
    }

    // ✅ RIESGO DE VUELCO GENERAL (SI < 0.30)
    if (si < 0.30) {
        tipos.push('RIESGO_VUELCO');
    }

    // ✅ ZONA INESTABLE (alta variación/velocidad angular en gz)
    // Umbral corregido: gz en °/s (parser divide por 100). Legacy eventDetector usa maxVariacionGz > 50 °/s.
    // |gz| > 50 °/s indica rotación rápida en yaw (terreno irregular, vibraciones).
    if (Math.abs(gz) > 50) {
        tipos.push('ZONA_INESTABLE');
    }

    // ✅ CURVA RAPIDA desde clasificación descriptiva
    if (descriptiveClassification?.type === 'CURVA_RAPIDA' && (turnDirection === 'derecha' || turnDirection === 'izquierda')) {
        tipos.push(`CURVA_RAPIDA_${turnDirection.toUpperCase()}`);
    }

    return tipos;
}

/**
 * Configuración de episodios (Event-Based Detection)
 * 
 * Parámetros del algoritmo de episodios:
 * - SI_THRESHOLD: Umbral para considerar evento (SI < 0.50)
 * - END_GAP_MS: Tiempo que debe estar SI ≥ threshold para cerrar episodio (700ms)
 * - MAX_EPISODE_MS: Duración máxima de un episodio antes de forzar cierre (10s)
 */
const DEFAULT_SI_THRESHOLD = 0.50;
const DEFAULT_END_GAP_MS = 700;
const DEFAULT_MAX_EPISODE_MS = 30000; // 30s por defecto
/** Mínimo de muestras para considerar episodio válido. Evita falsos positivos por micro-dips/ruido. Generador INFORMES usa 3. */
const DEFAULT_MIN_SAMPLES = 3;
const DETECTOR_VERSION = 'EDWGPS_v2.1'; // v2.1: reconstrucción SI desde ax/ay/az en sensor anómalo
/** Ventana para priorizar con GPS: no guardar evento sin GPS si hay uno con GPS en ±30s */
const OVERLAP_PRIORITIZE_GPS_MS = 30 * 1000;

/**
 * Interfaz para representar un episodio de inestabilidad
 */
interface Episode {
    startTs: Date;
    endTs: Date;
    siMin: number;
    siMinTs: Date;
    siAvg: number;
    samples: Array<{
        timestamp: Date;
        si: number;
        siValidation: ReturnType<typeof validateAndNormalizeSI>;
        muestra: StabilityMeasurementLike;
    }>;
    allTypes: string[];
}

/**
 * Construye episodios de inestabilidad por continuidad
 * 
 * Un episodio se abre cuando SI < threshold y se cierra cuando:
 * - SI ≥ threshold durante END_GAP_MS consecutivos, o
 * - El episodio alcanza MAX_EPISODE_MS de duración
 * 
 * @param measurements Mediciones de estabilidad ordenadas por timestamp
 * @returns Array de episodios detectados
 */
export function buildEpisodes(measurements: StabilityMeasurementLike[], lensConfig: LensConfigShape): Episode[] {
    const SI_THRESHOLD = lensConfig?.config?.thresholds?.event ?? DEFAULT_SI_THRESHOLD;
    const END_GAP_MS = lensConfig?.config?.rules?.episodeGapMs ?? DEFAULT_END_GAP_MS;
    const MAX_EPISODE_MS = lensConfig?.config?.rules?.maxEpisodeMs ?? DEFAULT_MAX_EPISODE_MS;
    
    const episodes: Episode[] = [];
    let currentEpisode: Episode | null = null;
    let gapStartTime: number | null = null;

    for (const muestra of measurements) {
        const siValidation = validateAndNormalizeSI(muestra.si);
        const si = siValidation.si_clamped;
        const timestamp = muestra.timestamp.getTime();

        // Verificar si estamos en un episodio
        if (si < SI_THRESHOLD) { // SI_THRESHOLD viene del lente
            // Estamos en zona de evento
            if (!currentEpisode) {
                // Abrir nuevo episodio
                currentEpisode = {
                    startTs: muestra.timestamp,
                    endTs: muestra.timestamp,
                    siMin: si,
                    siMinTs: muestra.timestamp,
                    siAvg: si,
                    samples: [],
                    allTypes: []
                };
                gapStartTime = null; // Resetear gap
            }

            // Actualizar episodio actual
            currentEpisode.samples.push({
                timestamp: muestra.timestamp,
                si,
                siValidation,
                muestra
            });

            // Actualizar SI mínimo
            if (si < currentEpisode.siMin) {
                currentEpisode.siMin = si;
                currentEpisode.siMinTs = muestra.timestamp;
            }

            // Actualizar promedio
            const totalSi = currentEpisode.samples.reduce((sum, s) => sum + s.si, 0);
            currentEpisode.siAvg = totalSi / currentEpisode.samples.length;

            // Actualizar fin del episodio
            currentEpisode.endTs = muestra.timestamp;

            // Resetear gap si estábamos en uno
            gapStartTime = null;
        } else {
            // Estamos fuera de zona de evento (SI ≥ threshold)
            if (currentEpisode) {
                // Verificar si debemos cerrar el episodio
                if (gapStartTime === null) {
                    // Iniciar contador de gap
                    gapStartTime = timestamp;
                }

                const gapDuration = timestamp - gapStartTime;

                // Verificar si el gap es suficiente para cerrar
                if (gapDuration >= END_GAP_MS) {
                    // Cerrar episodio
                    episodes.push(currentEpisode);
                    currentEpisode = null;
                    gapStartTime = null;
                } else {
                    // Aún en gap, actualizar fin del episodio (por si acaso)
                    currentEpisode.endTs = muestra.timestamp;
                }

                // Verificar si el episodio es demasiado largo
                const episodeDuration = currentEpisode ? 
                    (currentEpisode.endTs.getTime() - currentEpisode.startTs.getTime()) : 0;
                
                if (episodeDuration >= MAX_EPISODE_MS) {
                    // Forzar cierre del episodio
                    if (currentEpisode) {
                        episodes.push(currentEpisode);
                        currentEpisode = null;
                        gapStartTime = null;
                    }
                }
            }
        }
    }

    // Cerrar episodio abierto al final
    if (currentEpisode) {
        episodes.push(currentEpisode);
    }

    // ── Minimum episode duration filter ─────────────────────────────
    // Discard episodes shorter than MIN_EPISODE_SAMPLES. A real stability
    // event (dangerous maneuver) keeps SI below threshold for seconds.
    // Episodes with 1-4 samples (< 500ms at 10Hz) are momentary threshold
    // crossings from sensor variability — not actionable events.
    // Evidence: DOBACK024 (vehicle 11.11) has SI baseline ~0.87 (vs ~0.93
    // normal) with per-session stddev 0.07-0.09, causing frequent brief
    // crossings that don't trigger detectSensorAnomaly (threshold 0.12).
    const MIN_EPISODE_SAMPLES = DEFAULT_MIN_SAMPLES; // Was hardcoded 5, now uses DEFAULT_MIN_SAMPLES (3)
    const beforeFilter = episodes.length;
    const filtered = episodes.filter(ep => ep.samples.length >= MIN_EPISODE_SAMPLES);
    if (beforeFilter !== filtered.length) {
        logger.info(`[buildEpisodes] Filtered ${beforeFilter - filtered.length} short episodes (< ${MIN_EPISODE_SAMPLES} samples) from ${beforeFilter} total`);
    }

    // ── Sensor-artifact filter (INCONS-08) ──────────────────────────
    // Un cluster < 1.5s con extremos físicos (|roll|>20°, |pitch|>30°, |gy|>150°/s)
    // es compatible con arranque del dispositivo, golpe sobre la carcasa o
    // reinicialización del IMU. No es una maniobra real del vehículo y
    // generaba eventos GRAVES falsos (caso DOBACK024/16-abr 09:42:42.7→44.7).
    const beforeArtifactFilter = filtered.length;
    const cleanedOfArtifacts = filtered.filter(ep => {
        const durMs = ep.endTs.getTime() - ep.startTs.getTime();
        if (durMs >= 1500 || ep.samples.length >= 20) return true;
        // Pico = muestra con SI mínimo
        const peak = ep.samples.reduce((a, b) => (a.si <= b.si ? a : b));
        const m = peak.muestra;
        const rollAbs = Math.abs(m.roll ?? 0);
        const pitchAbs = Math.abs(m.pitch ?? 0);
        const gyAbs = Math.abs(m.gy ?? 0);
        const looksLikeArtifact = (rollAbs > 20 || pitchAbs > 30) && gyAbs > 150;
        if (looksLikeArtifact) {
            logger.info(`[buildEpisodes] Filtered sensor-artifact episode ${ep.startTs.toISOString()} (${durMs}ms, ${ep.samples.length} samples, peak roll=${rollAbs.toFixed(1)} pitch=${pitchAbs.toFixed(1)} gy=${gyAbs.toFixed(1)})`);
        }
        return !looksLikeArtifact;
    });
    if (beforeArtifactFilter !== cleanedOfArtifacts.length) {
        logger.info(`[buildEpisodes] Filtered ${beforeArtifactFilter - cleanedOfArtifacts.length} sensor-artifact episodes from ${beforeArtifactFilter}`);
    }

    return cleanedOfArtifacts;
}

/**
 * Event Detector con GPS - VERSIÓN CANÓNICA (Fases -1, 0 y 1)
 * 
 * FASES IMPLEMENTADAS:
 * ✅ FASE -1: Detector canónico con idempotencia (upsert + constraint único)
 * ✅ FASE 0: Validación robusta SI con siValidator (si_raw + si_clamped)
 * ✅ FASE 1: Agrupación temporal (3 segundos) y categorización múltiple inteligente
 * 
 * CARACTERÍSTICAS:
 * 1. Severidad viene SOLO del SI validado (classifySeverityFromSI)
 * 2. SI validado con validateAndNormalizeSI (maneja 0, negativos, porcentajes)
 * 3. Umbrales canónicos desde unitsConfig (m/s²)
 * 4. Idempotencia real con upsert (constraint unique_event_per_session)
 * 5. Dirección maniobra con turnDirection
 * 6. Agrupación temporal: ventana de 3 segundos (configurable)
 * 7. Categorización múltiple: mantiene tipos válidos, elimina redundantes
 * 
 * SEVERIDAD (clasificación con si_clamped):
 * - GRAVE: si_clamped < 0.20
 * - MODERADA: 0.20 ≤ si_clamped < 0.35
 * - LEVE: 0.35 ≤ si_clamped < 0.50
 * - NORMAL (no se guarda evento): si_clamped ≥ 0.50
 * 
 * EPISODIOS (Event-Based):
 * - Se abre cuando SI < 0.50
 * - Se cierra cuando SI ≥ 0.50 durante 700ms (END_GAP_MS)
 * - Máximo 30s de duración (MAX_EPISODE_MS)
 * - Un evento por episodio con múltiples tipos canónicos
 * - Timestamp = inicio del episodio (episodeStartTs)
 */
export class EventDetectorWithGPS {

    /**
     * IEventDetector: detecta y guarda eventos para una sesión
     */
    async detectEvents(sessionId: string): Promise<DetectionResult> {
        try {
            const { total, guardados } = await this.detectarYGuardarEventos(sessionId);
            return { success: true, eventsGenerated: guardados };
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            logger.error(`Error en detectEvents para sesión ${sessionId}`, { error: message });
            return { success: false, eventsGenerated: 0, errors: [message] };
        }
    }

    /**
     * Detecta y guarda eventos de estabilidad con coordenadas GPS
     */
    async detectarYGuardarEventos(sessionId: string): Promise<{ total: number; guardados: number }> {
        // #region agent log - Event detection entry
        debugLogEntry(
            'EventDetectorWithGPS.ts',
            'detectarYGuardarEventos',
            { sessionId },
            'A'
        );
        // #endregion

        try {
            logger.info(`Detectando eventos para sesión ${sessionId}`);

            // 0. Obtener calidad GPS de la sesión para cálculo de confianza
            const dataQuality = await prisma.dataQualityMetrics.findUnique({
                where: { sessionId },
                select: { porcentajeGPSValido: true }
            });
            const gpsQuality = dataQuality?.porcentajeGPSValido || 0;

            // 0.1. Obtener lente de interpretación y config del vehículo
            const session = await prisma.session.findUnique({
                where: { id: sessionId },
                select: { organizationId: true, vehicleId: true }
            });
            const lens = await getDefaultLens(session?.organizationId);
            const lensConfig = lens.config as LensConfigShape;

            let siSmoothingWindow = 1;
            let sensorAnomalyMitigation: 'auto' | 'always' | 'never' = 'auto';
            if (session?.vehicleId) {
                try {
                    const vehicleConfig = await prisma.vehicleConfiguration.findUnique({
                        where: { vehicleId: session.vehicleId },
                        select: { stabilityThresholds: true }
                    });
                    const thresholds = vehicleConfig?.stabilityThresholds as Record<string, unknown> | null;
                    const mitigation = String(thresholds?.sensorAnomalyMitigation ?? 'auto').toLowerCase();
                    if (mitigation === 'never') sensorAnomalyMitigation = 'never';
                    else if (mitigation === 'always') sensorAnomalyMitigation = 'always';
                    if (sensorAnomalyMitigation !== 'never') {
                        const smoothing = Number(thresholds?.siSmoothingWindow);
                        if (smoothing > 1 && Number.isFinite(smoothing)) {
                            siSmoothingWindow = smoothing;
                            logger.info(`Suavizado SI (config manual) para vehículo ${session.vehicleId}: EMA(${siSmoothingWindow})`);
                        }
                    } else {
                        siSmoothingWindow = 1;
                        logger.debug(`SensorAnomalyMitigation=never para vehículo ${session.vehicleId}: sin suavizado`);
                    }
                } catch {
                    // VehicleConfiguration puede no existir; usar default
                }
            }

            // 1. Obtener datos correlacionados (estabilidad con GPS)
            // #region agent log - Data correlation start
            debugLogBefore(
                'EventDetectorWithGPS.ts:129',
                'Data correlation',
                { sessionId },
                'B'
            );
            // #endregion

            const correlationResult = await dataCorrelationService.correlacionarSesion(sessionId);
            
            // ✅ CORRECCIÓN: Validar que el resultado de correlación tenga las propiedades esperadas
            if (!correlationResult || !correlationResult.estabilidadConGPS || !correlationResult.gpsConRotativo) {
                const errorMsg = `Error en correlación de datos: resultado inválido para sesión ${sessionId}`;
                logger.error(errorMsg, { correlationResult });
                throw new Error(errorMsg);
            }
            
            const { estabilidadConGPS, gpsConRotativo, estabilidadSinGPS = [] } = correlationResult;

            // ✅ Detección automática de sensor anómalo (solo si no hay override manual)
            if (sensorAnomalyMitigation !== 'never' && siSmoothingWindow === 1 && Array.isArray(estabilidadConGPS) && estabilidadConGPS.length > 0) {
                if (sensorAnomalyMitigation === 'always') {
                    siSmoothingWindow = 7;
                    logger.info(
                        `[SensorAnomaly] mitigation=always → reconstrucción SI (ax/ay/az) + EMA(7) para sesión ${sessionId}`
                    );
                } else if (detectSensorAnomaly(estabilidadConGPS as unknown as StabilityMeasurementLike[])) {
                    siSmoothingWindow = 7;
                    logger.info(
                        `[SensorAnomaly] anomalía detectada → reconstrucción SI (ax/ay/az) + EMA(7) para sesión ${sessionId}`
                    );
                }
            }

            // ✅ CORRECCIÓN: Validar que estabilidadConGPS sea un array
            if (!Array.isArray(estabilidadConGPS)) {
                const errorMsg = `Error en correlación de datos: estabilidadConGPS no es un array para sesión ${sessionId}`;
                logger.error(errorMsg, { tipo: typeof estabilidadConGPS, valor: estabilidadConGPS });
                throw new Error(errorMsg);
            }
            
            // ✅ CORRECCIÓN: Validar que gpsConRotativo sea un array
            if (!Array.isArray(gpsConRotativo)) {
                const errorMsg = `Error en correlación de datos: gpsConRotativo no es un array para sesión ${sessionId}`;
                logger.error(errorMsg, { tipo: typeof gpsConRotativo, valor: gpsConRotativo });
                throw new Error(errorMsg);
            }
            
            // #region agent log - Rotativo map creation
            debugLogBefore(
                'EventDetectorWithGPS.ts:150',
                'Rotativo map creation',
                {
                    gpsConRotativoCount: gpsConRotativo.length
                },
                'B1'
            );
            // #endregion

            // Crear mapa de estado rotativo por timestamp para correlación rápida
            const rotativoMap = new Map<number, boolean>();
            let rotativoOnCount = 0;
            gpsConRotativo.forEach(gps => {
                const timeKey = gps.timestamp.getTime();
                rotativoMap.set(timeKey, gps.rotativoOn);
                if (gps.rotativoOn) rotativoOnCount++;
            });

            // #region agent log - Rotativo map result
            debugLogAfter(
                'EventDetectorWithGPS.ts:155',
                'Rotativo map creation',
                {
                    rotativoMapSize: rotativoMap.size,
                    rotativoOnCount,
                    rotativoOnPercentage: (rotativoOnCount / gpsConRotativo.length * 100).toFixed(1) + '%'
                },
                'B1'
            );
            // #endregion

            // #region agent log - Data correlation result
            debugLogAfter(
                'EventDetectorWithGPS.ts:157',
                'Data correlation',
                {
                    estabilidadConGPSCount: estabilidadConGPS.length,
                    gpsConRotativoCount: gpsConRotativo.length,
                    rotativoMapSize: rotativoMap.size
                },
                'B'
            );
            // #endregion

            if (estabilidadConGPS.length === 0) {
                // #region agent log - No data branch
                debugLogBranch(
                    'EventDetectorWithGPS.ts:131',
                    'No stability data',
                    { sessionId },
                    'B'
                );
                // #endregion

                logger.info(`No hay datos de estabilidad para sesión ${sessionId}`);
                return { total: 0, guardados: 0 };
            }

            // ✅ DIAGNÓSTICO: Calcular estadísticas de SI y aceleraciones para detectar problemas
            const siValues = estabilidadConGPS.map(m => m.si).filter(si => !isNaN(si) && isFinite(si));
            const axValues = estabilidadConGPS.map(m => m.ax).filter(ax => !isNaN(ax) && isFinite(ax));
            const ayValues = estabilidadConGPS.map(m => m.ay).filter(ay => !isNaN(ay) && isFinite(ay));
            const azValues = estabilidadConGPS.map(m => m.az).filter(az => !isNaN(az) && isFinite(az));

            if (siValues.length > 0) {
                const siSorted = [...siValues].sort((a, b) => a - b);
                const siStats = {
                    min: siSorted[0],
                    max: siSorted[siSorted.length - 1],
                    mean: siValues.reduce((a, b) => a + b, 0) / siValues.length,
                    median: siSorted[Math.floor(siSorted.length / 2)],
                    below50: siValues.filter(si => si < 0.50).length,
                    below35: siValues.filter(si => si < 0.35).length,
                    below20: siValues.filter(si => si < 0.20).length,
                    total: siValues.length,
                    porcentajeBelow50: ((siValues.filter(si => si < 0.50).length / siValues.length) * 100).toFixed(2) + '%'
                };

                const accelStats = {
                    ax: {
                        min: Math.min(...axValues),
                        max: Math.max(...axValues),
                        mean: axValues.reduce((a, b) => a + b, 0) / axValues.length,
                        absMax: Math.max(...axValues.map(Math.abs))
                    },
                    ay: {
                        min: Math.min(...ayValues),
                        max: Math.max(...ayValues),
                        mean: ayValues.reduce((a, b) => a + b, 0) / ayValues.length,
                        absMax: Math.max(...ayValues.map(Math.abs))
                    },
                    az: {
                        min: Math.min(...azValues),
                        max: Math.max(...azValues),
                        mean: azValues.reduce((a, b) => a + b, 0) / azValues.length,
                        absMax: Math.max(...azValues.map(Math.abs)),
                        // ✅ CRÍTICO: az debería estar cerca de 9.81 m/s² en reposo
                        diferenciaGravedad: Math.abs(azValues.reduce((a, b) => a + b, 0) / azValues.length - 9.81)
                    }
                };

                // ✅ MEJORADO: Logging más detallado con valores formateados
                logger.info(`📊 [DIAGNÓSTICO SI] Estadísticas para sesión ${sessionId.substring(0, 8)}...:`, {
                    si: {
                        min: siStats.min.toFixed(4),
                        max: siStats.max.toFixed(4),
                        mean: siStats.mean.toFixed(4),
                        median: siStats.median.toFixed(4),
                        below50: siStats.below50,
                        below35: siStats.below35,
                        below20: siStats.below20,
                        total: siStats.total,
                        porcentajeBelow50: siStats.porcentajeBelow50
                    },
                    aceleraciones: {
                        ax: {
                            min: accelStats.ax.min.toFixed(3),
                            max: accelStats.ax.max.toFixed(3),
                            mean: accelStats.ax.mean.toFixed(3),
                            absMax: accelStats.ax.absMax.toFixed(3)
                        },
                        ay: {
                            min: accelStats.ay.min.toFixed(3),
                            max: accelStats.ay.max.toFixed(3),
                            mean: accelStats.ay.mean.toFixed(3),
                            absMax: accelStats.ay.absMax.toFixed(3)
                        },
                        az: {
                            min: accelStats.az.min.toFixed(3),
                            max: accelStats.az.max.toFixed(3),
                            mean: accelStats.az.mean.toFixed(3),
                            absMax: accelStats.az.absMax.toFixed(3),
                            diferenciaGravedad: accelStats.az.diferenciaGravedad.toFixed(3),
                            esperado: '9.81 m/s²'
                        }
                    },
                    advertencia: siStats.porcentajeBelow50 === '100.00%' 
                        ? '⚠️ TODAS las mediciones tienen SI < 0.50 - posible error de escala o datos anómalos'
                        : siStats.porcentajeBelow50 > '90%'
                        ? '⚠️ Más del 90% de mediciones tienen SI < 0.50 - revisar validación de escala'
                        : null
                });

                // ✅ ALERTA: Si az promedio está muy alejado de 9.81, puede haber error de escala
                if (accelStats.az.diferenciaGravedad > 3.0) {
                    logger.warn(`⚠️ [DIAGNÓSTICO] az promedio (${accelStats.az.mean.toFixed(2)} m/s²) muy alejado de gravedad (9.81 m/s²). Diferencia: ${accelStats.az.diferenciaGravedad.toFixed(2)} m/s². Posible error de escala no detectado.`);
                }

                // ✅ ALERTA: Si más del 95% de mediciones tienen SI < 0.50, es muy sospechoso
                if (siStats.porcentajeBelow50 === '100.00%') {
                    logger.warn(`⚠️ [DIAGNÓSTICO] TODAS las mediciones tienen SI < 0.50. Esto es muy inusual. Posibles causas: error de escala, datos corruptos, o vehículo en condiciones extremas.`);
                } else if (parseFloat(siStats.porcentajeBelow50) > 95) {
                    logger.warn(`⚠️ [DIAGNÓSTICO] Más del 95% de mediciones tienen SI < 0.50 (${siStats.porcentajeBelow50}). Revisar validación de escala y datos.`);
                }
            }

            const eventos: EventoDetectado[] = [];

            // ✅ Corrección sensor anómalo:
            //   1) filtrar |roll| imposible (>1000°)
            //   2) reconstruir SI desde ax/ay/az (elimina saturaciones por roll corrupto)
            //   3) suavizado EMA sobre el SI ya corregido
            // Solo activo cuando siSmoothingWindow > 1 (anomalía detectada o mitigation='always').
            // Sensores limpios siguen el camino directo (else) sin transformación.
            const datosParaEpisodios = siSmoothingWindow > 1
                ? applySISmoothing(
                    reconstructSIFromAccelerometers(
                        filterRollImpossible(estabilidadConGPS as unknown as StabilityMeasurementLike[])
                    ),
                    siSmoothingWindow
                  )
                : estabilidadConGPS as unknown as StabilityMeasurementLike[];

            // ✅ FASE 2: Construir episodios por continuidad (Event-Based) usando lente
            const episodios = buildEpisodes(datosParaEpisodios, lens);

            const minSamples = ((lensConfig?.rules as Record<string, unknown> | undefined)?.minSamples ?? DEFAULT_MIN_SAMPLES) as number;
            const episodiosFiltrados = episodios.filter(e => e.samples.length >= minSamples);
            const descartados = episodios.length - episodiosFiltrados.length;
            if (descartados > 0) {
                logger.debug(`Episodios filtrados por minSamples (${minSamples}): ${descartados} descartados (${episodios.length} → ${episodiosFiltrados.length})`);
            }

            logger.info(`📊 Episodios detectados: ${episodiosFiltrados.length} episodios válidos (${episodios.length} total, ${descartados} descartados por <${minSamples} muestras)`);

            // Procesar cada episodio (generar un solo evento por episodio)
            for (const episodio of episodiosFiltrados) {
                if (episodio.samples.length === 0) continue;

                // Seleccionar la muestra representativa (la que tiene el SI mínimo)
                const muestraRepresentativa = episodio.samples.find(s => 
                    s.timestamp.getTime() === episodio.siMinTs.getTime()
                ) || episodio.samples[0];

                const muestra = muestraRepresentativa.muestra;
                const siValidation = muestraRepresentativa.siValidation;
                
                // ✅ CLASIFICACIÓN DE SEVERIDAD basada en SI mínimo del episodio
                const severidad = classifySeverityFromSI(episodio.siMin);
                
                if (!severidad) {
                    // No debería pasar, pero por seguridad
                    continue;
                }

                // ✅ Calcular dirección y métricas adicionales de la muestra representativa
                const turnDirection = calcularDireccionManiobra(n(muestra.ax), n(muestra.roll), n(muestra.ay));
                const angularVelocity = Math.sqrt(
                    Math.pow(n(muestra.gx), 2) +
                    Math.pow(n(muestra.gy), 2) +
                    Math.pow(n(muestra.gz), 2)
                );

                // Clasificación descriptiva basada en ventana de datos del episodio
                const window = episodio.samples.map(s => s.muestra);

                const descriptiveClassification = classifyEventDescriptively({
                    ay: window.map(m => n(m.ay)),
                    // FIX FÍSICO 2026-04-23: alimentar con el yaw rate validado (gy), no gz.
                    yawRate: window.map(m => n(m[DYNAMIC_ROTATION_AXIS])),
                    roll: window.map(m => m.roll || 0),
                    duration: window.length
                });

                // ✅ FASE 2: Detectar TODOS los tipos posibles de TODAS las muestras del episodio
                const todosLosTipos: string[] = [];
                const siValuesMap = new Map<string, number>(); // Para resolver contradicciones
                
                for (const sample of episodio.samples) {
                    const m = sample.muestra;
                    const dir = calcularDireccionManiobra(n(m.ax), n(m.roll), n(m.ay));
                    const tiposMuestra = detectarTiposEvento(m, dir, descriptiveClassification);
                    todosLosTipos.push(...tiposMuestra);
                    
                    // Guardar SI por tipo para resolver contradicciones
                    for (const tipo of tiposMuestra) {
                        if (!siValuesMap.has(tipo) || sample.si < (siValuesMap.get(tipo) || Infinity)) {
                            siValuesMap.set(tipo, sample.si);
                        }
                    }
                }

                // ✅ FASE 2: Canonicalizar tipos (elimina redundancias y contradicciones)
                const tiposCanonicos = canonicalizeTypes(todosLosTipos, siValuesMap);
                const tipoPrimary = pickPrimaryType(tiposCanonicos);
                
                // ✅ FASE 2: Múltiples tipos canónicos separados por coma (compatibilidad con frontend)
                const tipoFinal = tiposCanonicos.length > 0 
                    ? tiposCanonicos.join(',') 
                    : 'ESTABILIDAD_BAJA';
                
                // ✅ FASE 2: Calcular dedupeKey para idempotencia
                const dedupeKey = crypto.createHash('sha1')
                    .update(`${sessionId}${episodio.startTs.getTime()}${episodio.endTs.getTime()}${tipoPrimary}${DETECTOR_VERSION}`)
                    .digest('hex');

                // #region agent log - Event creation
                debugLog({
                    location: 'EventDetectorWithGPS.ts:297',
                    message: 'Event created (episode-based)',
                    data: {
                        tipo: tipoFinal,
                        tipoPrimary,
                        severidad,
                        siMin: episodio.siMin,
                        siAvg: episodio.siAvg,
                        episodeDuration: episodio.endTs.getTime() - episodio.startTs.getTime(),
                        tiposDetectados: todosLosTipos.length,
                        tiposCanonicos: tiposCanonicos.length,
                        samplesCount: episodio.samples.length,
                        detectorVersion: DETECTOR_VERSION
                    },
                    hypothesisId: 'D'
                });
                // #endregion

                // ✅ PLASMA: Calcular proximidad GPS y confianza
                // Buscar GPS más cercano al timestamp del evento para obtener información de calidad
                let gpsProximitySeconds: number | null = null;
                let gpsSatellites: number | null = null;
                let gpsHdop: number | null = null;
                
                if (muestra.lat && muestra.lon) {
                    // Buscar GPS más cercano en gpsConRotativo
                    const eventTime = episodio.startTs.getTime();
                    let closestGPS: { timestamp: Date; [key: string]: unknown } | null = null;
                    let minTimeDiff = Infinity;

                    for (const gps of gpsConRotativo) {
                        const gpsTime = gps.timestamp.getTime();
                        const timeDiff = Math.abs(gpsTime - eventTime);
                        if (timeDiff < minTimeDiff && timeDiff <= 30 * 1000) { // Ventana de 30s
                            minTimeDiff = timeDiff;
                            closestGPS = gps as unknown as { timestamp: Date; [key: string]: unknown };
                        }
                    }
                    
                    if (closestGPS) {
                        gpsProximitySeconds = minTimeDiff / 1000;
                        // Obtener satélites y HDOP del GPS original (necesitamos consultar BD)
                        // Por ahora usamos valores por defecto, se puede mejorar consultando BD
                        gpsSatellites = null; // Se puede obtener de BD si es necesario
                        gpsHdop = null; // Se puede obtener de BD si es necesario
                    }
                }
                
                // Calcular confianza del evento
                const eventConfidence = calculateEventConfidence(
                    {
                        timestamp: episodio.startTs,
                        tipo: tipoFinal,
                        severidad,
                        lat: muestra.lat,
                        lon: muestra.lon,
                        speed: muestra.speed,
                        interpolatedGPS: muestra.interpolatedGPS
                    } as EventoDetectado,
                    gpsQuality,
                    gpsProximitySeconds,
                    siValidation.si_clamped !== null && siValidation.si_clamped !== undefined ? 'validated' : 'raw',
                    gpsSatellites,
                    gpsHdop
                );

                // ✅ FASE 2: Crear evento con timestamp de inicio del episodio
                eventos.push({
                    timestamp: episodio.startTs,
                    tipo: tipoFinal,
                    severidad,
                    lat: muestra.lat ?? null,
                    lon: muestra.lon ?? null,
                    speed: muestra.speed ?? null,
                    interpolatedGPS: muestra.interpolatedGPS ?? false,
                    dedupeKey: dedupeKey, // ✅ Campo para constraint único
                    confidence: eventConfidence, // ✅ PLASMA: Confianza calculada
                    lensId: lens.id, // ✅ PLASMA: Lente usado para detección
                    rotativoState: (() => {
                        // Buscar estado del rotativo más cercano al timestamp del evento
                        const eventTime = muestra.timestamp.getTime();
                        let closestRotativoState = 0; // Default: apagado
                        let minTimeDiff = Infinity;
                        
                        // Buscar en el mapa de rotativo (usando Array.from para compatibilidad)
                        Array.from(rotativoMap.entries()).forEach(([timeKey, rotativoOn]) => {
                            const timeDiff = Math.abs(timeKey - eventTime);
                            if (timeDiff < minTimeDiff && timeDiff < 5000) { // Máximo 5 segundos de diferencia
                                minTimeDiff = timeDiff;
                                closestRotativoState = rotativoOn ? 1 : 0;
                            }
                        });
                        
                        // #region agent log - Rotativo state lookup (solo si encuentra o es crítico)
                        if (minTimeDiff < Infinity && (closestRotativoState === 1 || minTimeDiff > 1000)) {
                            debugLog({
                                location: 'EventDetectorWithGPS.ts:333',
                                message: 'Rotativo state lookup',
                                data: {
                                    eventTime: new Date(eventTime).toISOString(),
                                    closestRotativoState,
                                    minTimeDiffMs: minTimeDiff,
                                    found: minTimeDiff < 5000
                                },
                                hypothesisId: 'B2'
                            });
                        }
                        // #endregion
                        
                        return closestRotativoState;
                    })(),
                    // ✅ NUEVOS CAMPOS
                    turnDirection,
                    lateralAccel: n(muestra.ax),
                    longitudinalAccel: n(muestra.ay),
                    verticalAccel: n(muestra.az),
                    angularVelocity,
                    valores: {
                        // ✅ FASE 0: Incluir SI validado
                        ...formatSIForStorage(siValidation),
                        ax: n(muestra.ax),
                        ay: n(muestra.ay),
                        az: n(muestra.az),
                        gx: n(muestra.gx),
                        gy: n(muestra.gy),
                        gz: n(muestra.gz),
                        roll: n(muestra.roll),
                        pitch: n(muestra.pitch),
                        yaw: n(muestra.yaw),
                        accmag: n(muestra.accmag as number | null | undefined)
                    },
                    // ✅ MEJORADO: Clasificación descriptiva en details (JSON) con información específica por tipo
                    details: {
                        ...formatSIForStorage(siValidation),
                        ax: muestra.ax,
                        ay: muestra.ay,
                        az: muestra.az,
                        gx: muestra.gx,
                        gy: muestra.gy,
                        gz: muestra.gz,
                        roll: muestra.roll,
                        pitch: muestra.pitch,
                        yaw: muestra.yaw,
                        accmag: muestra.accmag,
                        descriptiveClassification: {
                            type: descriptiveClassification.type,
                            description: descriptiveClassification.description,
                            confidence: descriptiveClassification.confidence
                        },
                        // ✅ FASE 2: Información rica del episodio en details
                        episodeStartTs: episodio.startTs.getTime(),
                        episodeEndTs: episodio.endTs.getTime(),
                        siMin: episodio.siMin,
                        siMinTs: episodio.siMinTs.getTime(),
                        siAvg: episodio.siAvg,
                        types: tiposCanonicos, // Array estructurado de tipos canónicos
                        typePrimary: tipoPrimary, // Tipo principal para orden/filtros
                        samplesCount: episodio.samples.length,
                        windowStrategy: 'episode', // Estrategia de agrupación
                        detectorVersion: DETECTOR_VERSION,
                        dedupeKey: dedupeKey, // Clave de deduplicación
                        tipos_detectados_total: todosLosTipos.length, // Compatibilidad
                        
                        // ✅ NUEVO: Información específica por tipo de evento
                        eventSpecifics: (() => {
                            const specifics: Record<string, unknown> = {
                                turn_direction: turnDirection,
                                speed: muestra.speed,
                                rotativo_on: rotativoMap.get(muestra.timestamp.getTime()) || false,
                                angular_velocity: angularVelocity,
                                lateral_accel: muestra.ax,
                                longitudinal_accel: muestra.ay,
                                vertical_accel: muestra.az
                            };

                            // ✅ CATEGORIZACIÓN PRINCIPAL SEGÚN FIRMWARE
                            // VUELCO_FRONTAL (SI > SIF) - Firmware línea 1914
                            if (tipoFinal === 'VUELCO_FRONTAL' || tipoFinal === 'VUELCO_FRONTAL_CRITICO') {
                                specifics.vuelco_frontal = {
                                    sif: muestra.sif, // Índice de estabilidad frontal
                                    si: muestra.si, // Índice de estabilidad general
                                    pitch: muestra.pitch, // Inclinación frontal
                                    longitudinal_accel: muestra.ay, // Aceleración longitudinal
                                    vertical_accel: muestra.az, // Aceleración vertical
                                    diferencia_si_sif: muestra.sif != null ? n(muestra.si) - n(muestra.sif) : null,
                                    riesgo: muestra.sif != null && n(muestra.sif) < 0.17 ? 'critico' : 'alto',
                                    prioridad: 'frontal', // SI > SIF → frontal prioritario
                                    tipo_leds: 'centrales' // LEDs centrales según firmware
                                };
                            }

                            // ✅ VUELCO_LATERAL_DERECHA (SI < SIF && ax > 0) - Firmware línea 1980
                            if (tipoFinal === 'VUELCO_LATERAL_DERECHA') {
                                specifics.vuelco_lateral_derecha = {
                                    si: muestra.si,
                                    sif: muestra.sif,
                                    ax: muestra.ax, // Positivo → inclinación derecha
                                    roll: muestra.roll, // Inclinación lateral
                                    gx: muestra.gx, // Velocidad angular lateral
                                    gy: muestra.gy, // Velocidad angular de roll
                                    lateral_accel: muestra.ax,
                                    angular_velocity: angularVelocity,
                                    diferencia_si_sif: muestra.sif != null ? n(muestra.si) - n(muestra.sif) : null,
                                    tipo_leds: 'izquierda_derecha', // LEDs 0→10 según firmware
                                    lado_riesgo: 'derecha' // Riesgo de vuelco a la derecha
                                };
                            }

                            // ✅ VUELCO_LATERAL_IZQUIERDA (SI < SIF && ax < 0) - Firmware línea 2258
                            if (tipoFinal === 'VUELCO_LATERAL_IZQUIERDA') {
                                specifics.vuelco_lateral_izquierda = {
                                    si: muestra.si,
                                    sif: muestra.sif,
                                    ax: muestra.ax, // Negativo → inclinación izquierda
                                    roll: muestra.roll, // Inclinación lateral
                                    gx: muestra.gx, // Velocidad angular lateral
                                    gy: muestra.gy, // Velocidad angular de roll
                                    lateral_accel: muestra.ax,
                                    angular_velocity: angularVelocity,
                                    diferencia_si_sif: muestra.sif != null ? n(muestra.si) - n(muestra.sif) : null,
                                    tipo_leds: 'derecha_izquierda', // LEDs 10→0 según firmware
                                    lado_riesgo: 'izquierda' // Riesgo de vuelco a la izquierda
                                };
                            }

                            // ✅ DERIVA_PELIGROSA: Agregar detalles de deriva
                            if (tipoFinal.startsWith('DERIVA_PELIGROSA')) {
                                specifics.deriva = {
                                    gx: muestra.gx, // Velocidad angular lateral
                                    gy: muestra.gy, // Velocidad angular de roll
                                    gz: muestra.gz, // Velocidad angular vertical
                                    roll: muestra.roll, // Inclinación lateral
                                    angular_velocity: angularVelocity, // Velocidad angular total
                                    magnitud: Math.abs(n(muestra.gx)) > 60 ? 'extrema' :
                                             Math.abs(n(muestra.gx)) > 50 ? 'severa' : 'moderada',
                                    direccion: n(muestra.ax) > 0 ? 'derecha' : n(muestra.ax) < 0 ? 'izquierda' : 'indeterminada'
                                };
                            }

                            // ✅ ACELERACION / FRENADA: Agregar detalles de aceleración/frenada
                            if (tipoFinal.startsWith('ACELERACION')) {
                                const esSevera = tipoFinal.includes('SEVERA');
                                specifics.aceleracion = {
                                    longitudinal_accel: muestra.ay,
                                    vertical_accel: muestra.az,
                                    pitch: muestra.pitch, // Inclinación hacia atrás en aceleración
                                    magnitud: esSevera ? 'severa' : 'fuerte',
                                    umbral_superado: Math.abs(n(muestra.ay)) - 3.0 // Cuánto supera el umbral
                                };
                            }

                            if (tipoFinal.startsWith('FRENADA')) {
                                const esSevera = tipoFinal.includes('SEVERA');
                                specifics.frenada = {
                                    longitudinal_accel: muestra.ay, // Negativo en frenada
                                    vertical_accel: muestra.az,
                                    pitch: muestra.pitch, // Inclinación hacia adelante en frenada
                                    magnitud: esSevera ? 'severa' : 'brusca',
                                    umbral_superado: Math.abs(n(muestra.ay)) - 3.0, // Cuánto supera el umbral
                                    con_emergencia: rotativoMap.get(muestra.timestamp.getTime()) || false
                                };
                            }

                            // ✅ ZONA_INESTABLE: Agregar detalles de inestabilidad
                            if (tipoFinal === 'ZONA_INESTABLE') {
                                specifics.inestabilidad = {
                                    gz: muestra.gz, // Alta variación vertical
                                    angular_velocity: angularVelocity,
                                    roll: muestra.roll,
                                    pitch: muestra.pitch,
                                    variacion_total: Math.sqrt(
                                        Math.pow(n(muestra.gx), 2) +
                                        Math.pow(n(muestra.gy), 2) +
                                        Math.pow(n(muestra.gz), 2)
                                    )
                                };
                            }

                            // ✅ RIESGO_VUELCO: Agregar detalles de riesgo de vuelco
                            if (tipoFinal === 'RIESGO_VUELCO') {
                                specifics.riesgo_vuelco = {
                                    si: muestra.si,
                                    roll: muestra.roll,
                                    gx: muestra.gx,
                                    gy: muestra.gy,
                                    lateral_accel: muestra.ax,
                                    angular_velocity: angularVelocity,
                                    inclinacion: Math.abs(n(muestra.roll)) > 15 ? 'extrema' :
                                                Math.abs(n(muestra.roll)) > 10 ? 'alta' : 'moderada'
                                };
                            }

                            // ✅ VUELCO_INMINENTE: Agregar detalles de vuelco inminente
                            if (tipoFinal === 'VUELCO_INMINENTE') {
                                specifics.vuelco_inminente = {
                                    si: muestra.si,
                                    roll: muestra.roll,
                                    gx: muestra.gx,
                                    lateral_accel: muestra.ax,
                                    angular_velocity: angularVelocity,
                                    critico: n(muestra.si) < 0.05 ? 'extremo' : 'alto'
                                };
                            }

                            return specifics;
                        })()
                    } as Record<string, unknown>
                });
            }

            // ✅ FASE 2: Procesar muestras sin GPS (misma corrección que con GPS)
            //   1) filtrar |roll| imposible  2) reconstruir SI  3) EMA
            const datosSinGPSParaEpisodios = siSmoothingWindow > 1
                ? applySISmoothing(
                    reconstructSIFromAccelerometers(
                        filterRollImpossible(estabilidadSinGPS as unknown as StabilityMeasurementLike[])
                    ),
                    siSmoothingWindow
                  )
                : estabilidadSinGPS as unknown as StabilityMeasurementLike[];
            const episodiosSinGPSRaw = buildEpisodes(datosSinGPSParaEpisodios, lens);
            const episodiosSinGPS = episodiosSinGPSRaw.filter(e => e.samples.length >= minSamples);
            
            logger.info(`📊 Episodios sin GPS detectados: ${episodiosSinGPS.length} episodios válidos (${episodiosSinGPSRaw.length} total, ${episodiosSinGPSRaw.length - episodiosSinGPS.length} descartados por <${minSamples} muestras)`);

            // Procesar cada episodio sin GPS
            for (const episodio of episodiosSinGPS) {
                if (episodio.samples.length === 0) continue;

                // Seleccionar la muestra representativa (la que tiene el SI mínimo)
                const muestraRepresentativa = episodio.samples.find(s => 
                    s.timestamp.getTime() === episodio.siMinTs.getTime()
                ) || episodio.samples[0];

                const muestra = muestraRepresentativa.muestra;
                const siValidation = muestraRepresentativa.siValidation;
                
                // ✅ PLASMA: CLASIFICACIÓN DE SEVERIDAD usando umbrales del lente
                const severidad = classifySeverityWithLens(episodio.siMin, lensConfig);
                
                if (!severidad) {
                    continue;
                }

                // ✅ Calcular dirección y métricas adicionales
                const turnDirection = calcularDireccionManiobra(n(muestra.ax), n(muestra.roll), n(muestra.ay));
                const angularVelocity = Math.sqrt(
                    Math.pow(n(muestra.gx), 2) +
                    Math.pow(n(muestra.gy), 2) +
                    Math.pow(n(muestra.gz), 2)
                );

                // Clasificación descriptiva basada en ventana de datos del episodio
                const window = episodio.samples.map(s => s.muestra);

                const descriptiveClassification = classifyEventDescriptively({
                    ay: window.map(m => n(m.ay)),
                    // FIX FÍSICO 2026-04-23: alimentar con el yaw rate validado (gy), no gz.
                    yawRate: window.map(m => n(m[DYNAMIC_ROTATION_AXIS])),
                    roll: window.map(m => m.roll || 0),
                    duration: window.length
                });

                // ✅ FASE 2: Detectar TODOS los tipos posibles de TODAS las muestras del episodio
                const todosLosTipos: string[] = [];
                const siValuesMap = new Map<string, number>(); // Para resolver contradicciones
                
                for (const sample of episodio.samples) {
                    const m = sample.muestra;
                    const dir = calcularDireccionManiobra(n(m.ax), n(m.roll), n(m.ay));
                    const tiposMuestra = detectarTiposEvento(m, dir, descriptiveClassification);
                    todosLosTipos.push(...tiposMuestra);
                    
                    // Guardar SI por tipo para resolver contradicciones
                    for (const tipo of tiposMuestra) {
                        if (!siValuesMap.has(tipo) || sample.si < (siValuesMap.get(tipo) || Infinity)) {
                            siValuesMap.set(tipo, sample.si);
                        }
                    }
                }

                // ✅ FASE 2: Canonicalizar tipos (elimina redundancias y contradicciones)
                const tiposCanonicos = canonicalizeTypes(todosLosTipos, siValuesMap);
                const tipoPrimary = pickPrimaryType(tiposCanonicos);
                
                // ✅ FASE 2: Múltiples tipos canónicos separados por coma
                const tipoFinal = tiposCanonicos.length > 0 
                    ? tiposCanonicos.join(',') 
                    : 'ESTABILIDAD_BAJA';

                // ✅ FASE 2: Calcular dedupeKey para idempotencia
                const dedupeKey = crypto.createHash('sha1')
                    .update(`${sessionId}${episodio.startTs.getTime()}${episodio.endTs.getTime()}${tipoPrimary}${DETECTOR_VERSION}`)
                    .digest('hex');

                // ✅ PLASMA: Calcular confianza para evento sin GPS
                const eventConfidenceSinGPS = calculateEventConfidence(
                    {
                        timestamp: episodio.startTs,
                        tipo: tipoFinal,
                        severidad,
                        lat: null,
                        lon: null,
                        speed: null,
                        interpolatedGPS: false
                    } as EventoDetectado,
                    gpsQuality,
                    null, // Sin GPS, no hay proximidad
                    siValidation.si_clamped !== null && siValidation.si_clamped !== undefined ? 'validated' : 'raw',
                    null,
                    null
                );

                // ✅ OPCIÓN A: Priorizar con GPS — no guardar evento sin GPS si ya existe uno con GPS en ±30s
                const tsEvento = episodio.startTs.getTime();
                const tieneEventoConGPSCercano = eventos.some(
                    (e) =>
                        e.lat != null &&
                        e.lon != null &&
                        Math.abs((e.timestamp?.getTime() ?? 0) - tsEvento) <= OVERLAP_PRIORITIZE_GPS_MS
                );
                if (tieneEventoConGPSCercano) {
                    logger.debug(
                        `[PRIORIZAR GPS] Omitiendo evento sin GPS (${episodio.startTs.toISOString()}) — ya existe evento con coordenadas en ±30s`
                    );
                    continue; // Omitir evento sin GPS: ya hay uno con coordenadas en ventana
                }

                // Crear evento sin GPS (lat/lon/speed = null)
                eventos.push({
                    timestamp: episodio.startTs,
                    tipo: tipoFinal,
                    severidad,
                    lat: null, // ✅ NUEVO: Sin GPS
                    lon: null, // ✅ NUEVO: Sin GPS
                    speed: null, // ✅ NUEVO: Sin GPS
                    interpolatedGPS: false,
                    dedupeKey: dedupeKey, // ✅ Campo para constraint único
                    confidence: eventConfidenceSinGPS, // ✅ PLASMA: Confianza calculada (más baja sin GPS)
                    lensId: lens.id, // ✅ PLASMA: Lente usado para detección
                    rotativoState: (() => {
                        // Buscar estado del rotativo más cercano al timestamp del evento
                        const eventTime = muestra.timestamp.getTime();
                        let closestRotativoState = 0;
                        let minTimeDiff = Infinity;
                        
                        Array.from(rotativoMap.entries()).forEach(([timeKey, rotativoOn]) => {
                            const timeDiff = Math.abs(timeKey - eventTime);
                            if (timeDiff < minTimeDiff && timeDiff < 5000) {
                                minTimeDiff = timeDiff;
                                closestRotativoState = rotativoOn ? 1 : 0;
                            }
                        });
                        
                        return closestRotativoState;
                    })(),
                    turnDirection,
                    lateralAccel: n(muestra.ax),
                    longitudinalAccel: n(muestra.ay),
                    verticalAccel: n(muestra.az),
                    angularVelocity,
                    valores: {
                        ...formatSIForStorage(siValidation),
                        ax: n(muestra.ax),
                        ay: n(muestra.ay),
                        az: n(muestra.az),
                        gx: n(muestra.gx),
                        gy: n(muestra.gy),
                        gz: n(muestra.gz),
                        roll: n(muestra.roll),
                        pitch: n(muestra.pitch),
                        yaw: n(muestra.yaw),
                        accmag: n(muestra.accmag as number | null | undefined)
                    },
                    details: {
                        ...formatSIForStorage(siValidation),
                        ax: muestra.ax,
                        ay: muestra.ay,
                        az: muestra.az,
                        gx: muestra.gx,
                        gy: muestra.gy,
                        gz: muestra.gz,
                        roll: muestra.roll,
                        pitch: muestra.pitch,
                        yaw: muestra.yaw,
                        accmag: muestra.accmag,
                        descriptiveClassification: {
                            type: descriptiveClassification.type,
                            description: descriptiveClassification.description,
                            confidence: descriptiveClassification.confidence
                        },
                        eventSpecifics: {
                            turn_direction: turnDirection,
                            speed: null, // Sin GPS
                            rotativo_on: rotativoMap.get(muestra.timestamp.getTime()) || false,
                            angular_velocity: angularVelocity,
                            lateral_accel: muestra.ax,
                            longitudinal_accel: muestra.ay,
                            vertical_accel: muestra.az,
                            gps_available: false // ✅ NUEVO: Indicar que no hay GPS
                        },
                        // ✅ FASE 2: Información rica del episodio en details
                        episodeStartTs: episodio.startTs.getTime(),
                        episodeEndTs: episodio.endTs.getTime(),
                        siMin: episodio.siMin,
                        siMinTs: episodio.siMinTs.getTime(),
                        siAvg: episodio.siAvg,
                        types: tiposCanonicos, // Array estructurado de tipos canónicos
                        typePrimary: tipoPrimary, // Tipo principal para orden/filtros
                        samplesCount: episodio.samples.length,
                        windowStrategy: 'episode', // Estrategia de agrupación
                        detectorVersion: DETECTOR_VERSION,
                        dedupeKey: dedupeKey, // Clave de deduplicación
                        tipos_detectados_total: todosLosTipos.length, // Compatibilidad
                        si_raw: siValidation.si_raw,
                        si_clamped: siValidation.si_clamped,
                        sif: muestra.sif
                    } as Record<string, unknown>
                });
            }

            // ✅ MEJORADO: Logging más detallado de eventos detectados (incluye eventos con y sin GPS)
            const eventosPorSeveridad = eventos.reduce((acc, e) => {
                acc[e.severidad] = (acc[e.severidad] || 0) + 1;
                return acc;
            }, {} as Record<string, number>);
            
            const eventosConGPS = eventos.filter(e => e.lat != null && e.lon != null).length;
            const eventosSinGPS = eventos.filter(e => e.lat == null || e.lon == null).length;
            
            logger.info(`📊 [EVENTOS ESTABILIDAD] Sesión ${sessionId.substring(0, 8)}...:`, {
                eventos_detectados: eventos.length,
                eventos_con_gps: eventosConGPS,
                eventos_sin_gps: eventosSinGPS,
                muestras_analizadas: estabilidadConGPS.length,
                muestras_sin_gps: estabilidadSinGPS.length,
                ratio: eventos.length > 0 ? (eventos.length / (estabilidadConGPS.length + estabilidadSinGPS.length) * 100).toFixed(2) + '%' : '0%',
                por_severidad: eventosPorSeveridad,
                tipos_unicos: [...new Set(eventos.map(e => e.tipo))].slice(0, 5),
                advertencia: eventos.length > 0 && (eventos.length / (estabilidadConGPS.length + estabilidadSinGPS.length)) > 0.9
                    ? '⚠️ Más del 90% de mediciones generaron eventos - revisar validación de SI y escala'
                    : null
            });

            // ✅ PLASMA: Auditar detección de eventos (antes de guardar)
            const averageConfidence = eventos.length > 0 
                ? eventos.reduce((sum, e) => sum + (e.confidence || 0), 0) / eventos.length 
                : 1.0;
            
            logAudit({
                decision: AuditDecisionTypes.DETECT_EVENT,
                who: 'SYSTEM',
                what: {
                    sessionId,
                    eventsDetected: eventos.length,
                    eventsBySeverity: eventosPorSeveridad,
                    eventsWithGPS: eventosConGPS,
                    eventsWithoutGPS: eventosSinGPS,
                    averageConfidence: averageConfidence,
                    lensId: lens.id,
                    lensName: lens.name,
                    lensVersion: lens.version
                },
                why: `Detected ${eventos.length} events using ${lens.name} v${lens.version}`,
                confidence: eventos.length > 0 ? averageConfidence : 1.0,
                organizationId: session?.organizationId,
                sessionId
            }).catch(err => {
                logger.debug(`Error en auditoría de detección: ${err.message}`);
            });

            // #region agent log - Events detected summary
            debugLogAfter(
                'EventDetectorWithGPS.ts:331',
                'Event detection loop',
                {
                    eventosDetectados: eventos.length,
                    muestrasAnalizadas: estabilidadConGPS.length,
                    ratio: eventos.length / estabilidadConGPS.length
                },
                'C'
            );
            // #endregion

            // 3. Guardar eventos en BD
            // #region agent log - Database save start
            debugLogBefore(
                'EventDetectorWithGPS.ts:334',
                'Database save',
                { eventosCount: eventos.length },
                'E'
            );
            // #endregion

            // ══════════════════════════════════════════════════════════════
            // EVENTO COMPUESTO (RIESGO_COMPUESTO_DE_VUELCO) — shadow/live
            // Se evalúa sobre los primarios ya canonicalizados a la taxonomía
            // final (pasaron por canonicalizeTypes arriba). En 'shadow' solo
            // loggea; en 'live' agregaría el evento sintético a `eventos`
            // antes del save. La activación live se decide cambiando
            // COMPOUND_DETECTION.MODE en config/eventDetection.ts.
            // ══════════════════════════════════════════════════════════════
            try {
                // Cada evento persistido puede llevar múltiples tipos colapsados
                // por `canonicalizeTypes` (ordenados por severidad). Si tomáramos
                // solo el primero, siempre veríamos la familia más severa y el
                // criterio "≥2 familias en ventana" jamás dispararía aunque el
                // evento YA reúna múltiples. Expandimos a N entries (una por tipo).
                const primariesForCompound: Array<{ type: string; timestamp: number }> = [];
                for (const e of eventos) {
                    const ts = e.timestamp.getTime();
                    const types = String(e.tipo).split(',').map(t => t.trim()).filter(Boolean);
                    for (const t of types) primariesForCompound.push({ type: t, timestamp: ts });
                }
                const timelineForCompound = estabilidadConGPS.map(m => ({
                    timestamp: m.timestamp.getTime(),
                    si: typeof m.si === 'number' ? m.si : undefined,
                    roll: typeof m.roll === 'number' ? m.roll : undefined,
                }));
                // Iteramos sobre eventos ORIGINALES (no sobre la expansión) para
                // emitir como máximo un shadow-fire por evento. Como pivote usamos
                // el tipo de mayor severidad del evento (el primer literal, ya
                // ordenado por canonicalizeTypes).
                const shadowFires: number[] = [];
                for (let i = 0; i < eventos.length; i++) {
                    const primaryType = String(eventos[i].tipo).split(',')[0].trim();
                    if (!primaryType) continue;
                    const res = runCompoundEvaluation(
                        { type: primaryType, timestamp: eventos[i].timestamp.getTime() },
                        primariesForCompound,
                        { timeline: timelineForCompound },
                        { sessionId },
                    );
                    if (res.fired) shadowFires.push(i);
                }
                if (shadowFires.length > 0 && COMPOUND_DETECTION.MODE === 'shadow') {
                    logger.info('compound-shadow-summary', {
                        sessionId,
                        firedCount: shadowFires.length,
                        eventosEvaluated: eventos.length,
                        expandedPrimaries: primariesForCompound.length,
                    });
                }
                // NOTA: en 'live' acá se agregaría un evento sintético a
                // `eventos` por cada shadowFire (dedupeado por ventana) —
                // bloqueado deliberadamente hasta validar la regla v1.
            } catch (compoundError) {
                // El compound detector NUNCA debe romper el pipeline principal.
                logger.warn('compound-eval-error (non-fatal)', {
                    sessionId,
                    error: compoundError instanceof Error ? compoundError.message : String(compoundError),
                });
            }

            let guardados = 0;
            const eventosGuardados: Array<{ timestamp: Date; lat: number | null; lon: number | null }> = [];

            for (const evento of eventos) {
                try {
                    // #region agent log - Individual event save
                    debugLogBefore(
                        'EventDetectorWithGPS.ts:339',
                        'Individual event upsert',
                        {
                            tipo: evento.tipo,
                            severidad: evento.severidad,
                            timestamp: evento.timestamp.toISOString()
                        },
                        'E'
                    );
                    // #endregion

                    // ✅ FASE 2: Usar INSERT con ON CONFLICT usando dedupeKey para idempotencia
                    // Esto evita completamente los logs de Prisma sobre errores P2002
                    try {
                        // Usar $executeRaw con ON CONFLICT basado en dedupeKey
                        await prisma.$executeRaw`
                            INSERT INTO stability_events (
                                id, session_id, timestamp, type, severity, lat, lon, speed,
                                "interpolatedGPS", "rotativoState", "keyType", details,
                                turn_direction, lateral_accel, longitudinal_accel, vertical_accel, angular_velocity,
                                "dedupeKey", confidence, "lensId"
                            )
                            VALUES (
                                (gen_random_uuid())::text,
                                ${sessionId}::uuid,
                                ${evento.timestamp}::timestamptz,
                                ${evento.tipo},
                                ${evento.severidad},
                                ${evento.lat},
                                ${evento.lon},
                                ${evento.speed},
                                ${evento.interpolatedGPS ?? false},
                                ${evento.rotativoState ?? 0},
                                ${evento.keyType ?? null},
                                ${JSON.stringify(evento.details || evento.valores)}::jsonb,
                                ${evento.turnDirection ?? null},
                                ${evento.lateralAccel ?? null},
                                ${evento.longitudinalAccel ?? null},
                                ${evento.verticalAccel ?? null},
                                ${evento.angularVelocity ?? null},
                                ${evento.dedupeKey ?? null},
                                ${evento.confidence ?? null},
                                ${evento.lensId ?? null}
                            )
                            ON CONFLICT (session_id, "dedupeKey") 
                            DO UPDATE SET
                                severity = EXCLUDED.severity,
                                lat = EXCLUDED.lat,
                                lon = EXCLUDED.lon,
                                speed = EXCLUDED.speed,
                                "interpolatedGPS" = EXCLUDED."interpolatedGPS",
                                "rotativoState" = EXCLUDED."rotativoState",
                                "keyType" = EXCLUDED."keyType",
                                details = EXCLUDED.details,
                                turn_direction = EXCLUDED.turn_direction,
                                lateral_accel = EXCLUDED.lateral_accel,
                                longitudinal_accel = EXCLUDED.longitudinal_accel,
                                vertical_accel = EXCLUDED.vertical_accel,
                                angular_velocity = EXCLUDED.angular_velocity,
                                confidence = EXCLUDED.confidence,
                                "lensId" = EXCLUDED."lensId"
                        `;
                        
                        // Guardar referencia para poblar geog después
                        if (evento.lat != null && evento.lon != null) {
                            eventosGuardados.push({
                                timestamp: evento.timestamp,
                                lat: evento.lat,
                                lon: evento.lon
                        });
                        }
                    } catch (error: unknown) {
                        // Si es error de duplicado (P2002), ignorar (idempotencia)
                        // Nota: Con ON CONFLICT esto no debería ocurrir, pero lo mantenemos por seguridad
                        const prismaError = error as { code?: string };
                        if (prismaError.code === 'P2002') {
                            logger.debug(`Evento duplicado omitido (P2002): ${evento.tipo} en ${evento.timestamp.toISOString()} para sesión ${sessionId.substring(0, 8)}...`);
                            continue;
                        }
                        // Otro error, lanzar
                        throw error;
                    }
                    guardados++;

                    // #region agent log - Event saved successfully
                    debugLogAfter(
                        'EventDetectorWithGPS.ts:418',
                        'Individual event upsert',
                        { success: true },
                        'E'
                    );
                    // #endregion
                } catch (error: unknown) {
                    // #region agent log - Event save error
                    debugLogError(
                        'EventDetectorWithGPS.ts:419',
                        error as Error,
                        {
                            tipo: evento.tipo,
                            severidad: evento.severidad
                        },
                        'E'
                    );
                    // #endregion

                    logger.error(`Error guardando evento: ${error instanceof Error ? error.message : String(error)}`);
                }
            }

            // ✅ DIAGNÓSTICO: Calcular estadísticas finales de eventos guardados
            const porcentajeGuardados = eventos.length > 0 
                ? ((guardados / eventos.length) * 100).toFixed(2) + '%'
                : '0%';
            const totalMuestras = estabilidadConGPS.length + estabilidadSinGPS.length;
            const porcentajeDeMediciones = totalMuestras > 0
                ? ((guardados / totalMuestras) * 100).toFixed(2) + '%'
                : '0%';
            
            const eventosGuardadosConGPS = eventosGuardados.length;
            const eventosGuardadosSinGPS = guardados - eventosGuardadosConGPS;

            logger.info(`📊 [EVENTOS ESTABILIDAD] Sesión ${sessionId.substring(0, 8)}...:`, {
                total_detectados: eventos.length,
                total_guardados: guardados,
                eventos_con_gps: eventosGuardadosConGPS,
                eventos_sin_gps: eventosGuardadosSinGPS,
                porcentaje_guardados: porcentajeGuardados,
                porcentaje_muestras_con_evento: porcentajeDeMediciones,
                eventos_descartados: eventos.length - guardados,
                total_muestras: totalMuestras,
                muestras_con_gps: estabilidadConGPS.length,
                muestras_sin_gps: estabilidadSinGPS.length,
                advertencia: guardados > 0 && (guardados / totalMuestras) > 0.9
                    ? '⚠️ Más del 90% de las mediciones generaron eventos guardados. Esto es muy inusual.'
                    : null
            });

            // ✅ NUEVO: Poblar geog explícitamente para eventos con lat/lon válidos
            // El trigger debería hacerlo, pero lo hacemos explícito para asegurar
            if (eventosGuardados.length > 0) {
                try {
                    await prisma.$executeRaw`
                        UPDATE stability_events
                        SET geog = ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography
                        WHERE session_id = ${sessionId}
                          AND lat IS NOT NULL
                          AND lon IS NOT NULL
                          AND lat != 0
                          AND lon != 0
                          AND lat BETWEEN -90 AND 90
                          AND lon BETWEEN -180 AND 180
                          AND geog IS NULL
                    `;
                    logger.debug(`   ✅ Geog poblado para eventos de sesión ${sessionId}`);
                } catch (error: unknown) {
                    // Si falla, no es crítico (el trigger debería hacerlo)
                    logger.debug(`   ⚠️ Error poblando geog en eventos (no crítico): ${error instanceof Error ? error.message : String(error)}`);
                }
            }

            // #region agent log - Database save complete
            debugLogAfter(
                'EventDetectorWithGPS.ts:424',
                'Database save',
                {
                    guardados,
                    total: eventos.length,
                    successRate: guardados / eventos.length
                },
                'E'
            );
            // #endregion

            debugLogExit(
                'EventDetectorWithGPS.ts',
                'detectarYGuardarEventos',
                {
                    total: eventos.length,
                    guardados
                },
                'A'
            );
            // #endregion

            return { total: eventos.length, guardados };

        } catch (error: unknown) {
            // #region agent log - Critical error
            debugLogError(
                'EventDetectorWithGPS.ts:428',
                error as Error,
                { sessionId },
                'A'
            );
            // #endregion

            // ✅ MEJORA: Logging más detallado del error
            const errorObj = error as { message?: string; stack?: string; constructor?: { name?: string }; code?: string };
            const errorMessage = errorObj?.message || String(error);
            const errorStack = errorObj?.stack || 'No stack trace available';
            
            logger.error(`❌ Error en detectarYGuardarEventos para sesión ${sessionId}:`, {
                message: errorMessage,
                stack: errorStack,
                errorType: errorObj?.constructor?.name || typeof error,
                errorCode: errorObj?.code,
                sessionId: sessionId.substring(0, 8) + '...'
            });
            
            // ✅ MEJORA: Lanzar error con contexto adicional
            const enhancedError = new Error(`Error generando eventos para sesión ${sessionId}: ${errorMessage}`);
            (enhancedError as Error & { originalError?: unknown; sessionId?: string }).originalError = error;
            (enhancedError as Error & { originalError?: unknown; sessionId?: string }).sessionId = sessionId;
            throw enhancedError;
        }
    }

    /**
     * Detecta eventos para múltiples sesiones en paralelo
     */
    async detectarEventosMultiples(sessionIds: string[]): Promise<Map<string, { total: number; guardados: number }>> {
        logger.info(`Detectando eventos para ${sessionIds.length} sesiones en paralelo`);

        const resultados = new Map<string, { total: number; guardados: number }>();

        const promesas = sessionIds.map(async (sessionId) => {
            try {
                const resultado = await this.detectarYGuardarEventos(sessionId);
                resultados.set(sessionId, resultado);
            } catch (error: unknown) {
                logger.error(`Error detectando eventos para sesión ${sessionId}`, { error: error instanceof Error ? error.message : String(error) });
                resultados.set(sessionId, { total: 0, guardados: 0 });
            }
        });

        await Promise.all(promesas);

        logger.info(`Detección múltiple completada: ${resultados.size} sesiones procesadas`);

        return resultados;
    }
}

export const eventDetectorWithGPS = new EventDetectorWithGPS();

