/**
 * Detector de eventos compuestos — RIESGO_COMPUESTO_DE_VUELCO (EVT-04).
 *
 * Evento de SÍNTESIS: no dispara por umbral instantáneo sino por
 * correlación temporal de señales primarias.
 *
 * REGLA v1 (provisional, CALIBRATION_STATUS.COMPOUND_RULE='provisional'):
 *   Dentro de una ventana de COMPOUND_DETECTION.WINDOW_SECONDS alrededor de
 *   un evento primario persistido, se dispara RIESGO_COMPUESTO_DE_VUELCO si
 *   coocurre al menos una de estas condiciones:
 *
 *     (C1) ≥ 2 familias primarias distintas detectadas en la ventana
 *     (C2) ≥ 1 familia primaria + tendencia negativa de SI
 *          (ΔSI ≤ -SI_NEGATIVE_DELTA entre extremos de la ventana)
 *     (C3) ≥ 1 familia primaria + roll creciente ROLL_RISING_SAMPLES
 *          muestras consecutivas
 *
 * SI nunca actúa como trigger único — solo refuerza una señal primaria ya
 * presente. Esto es EXPLÍCITAMENTE distinto al comportamiento legacy donde
 * SI gobernaba toda la cadena.
 *
 * MODO SHADOW (COMPOUND_DETECTION.MODE='shadow'):
 *   - `evaluateCompoundEvent` calcula el disparo igual que en live.
 *   - NO persiste el evento en BD.
 *   - Escribe un log estructurado `[compoundEventDetector] shadow-fire`
 *     con los primarios involucrados + métricas de la ventana, para poder
 *     validarlo contra datos reales antes de activar 'live'.
 *
 * TRANSICIÓN A LIVE:
 *   1. Validar con logs que los shadow-fires corresponden a situaciones
 *      reales de riesgo compuesto (revisar N sesiones de muestra).
 *   2. Cambiar MODE='live' en config/eventDetection.ts + bumpear
 *      CALIBRATION_VERSION.
 *   3. Desde ese commit, las emisiones persisten como evento primario
 *      sintético. Los shadow-fires previos NO se re-emiten.
 */

import { createLogger } from '../utils/logger';
import { COMPOUND_DETECTION, CALIBRATION_VERSION } from '../config/eventDetection';
import { getEventFamily } from './stabilityDetectionRules';

const logger = createLogger('compoundEventDetector');

// ═══════════════════════════════════════════════════════════════════════════
// Tipos
// ═══════════════════════════════════════════════════════════════════════════

/** Evento primario que entra al detector. Subconjunto mínimo de `StabilityEvent`. */
export interface PrimaryEventInput {
    /** ID del evento ya persistido (opcional si aún no se persistió). */
    id?: string;
    /** Tipo canónico emitido por el detector primario. */
    type: string;
    /** Momento del evento (epoch ms). */
    timestamp: number;
    /** SI en el momento del evento, si está disponible. */
    si?: number;
    /** Roll en el momento del evento (°), si está disponible. */
    roll?: number;
}

/** Serie temporal paralela (útil para detectar tendencias de SI/roll). */
export interface CompoundContext {
    /** Puntos ordenados cronológicamente con SI y roll de la sesión. */
    timeline: Array<{ timestamp: number; si?: number; roll?: number }>;
}

export interface CompoundEventResult {
    /** True si se dispara RIESGO_COMPUESTO_DE_VUELCO. */
    fired: boolean;
    /** Qué condición(es) dispararon. */
    triggers: Array<'multi_family' | 'si_worsening' | 'roll_rising'>;
    /** IDs/types de los primarios involucrados en la ventana. */
    primariesInWindow: Array<Pick<PrimaryEventInput, 'id' | 'type' | 'timestamp'>>;
    /** Timestamp central de la ventana (igual al del primario pivote). */
    pivotTimestamp: number;
    /** Métricas numéricas para trazabilidad. */
    metrics: {
        familiesInWindow: number;
        /** Cuántos timestamps distintos aparecen en la ventana (eventos físicos). */
        uniqueEventTimestamps: number;
        siDeltaInWindow: number | null;
        maxRollRisingRun: number;
    };
}

// ═══════════════════════════════════════════════════════════════════════════
// Evaluación
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Evalúa si un evento primario en `pivot` dispara RIESGO_COMPUESTO_DE_VUELCO
 * al correlacionarlo con sus vecinos temporales y la serie SI/roll.
 *
 * Siempre devuelve un resultado. El caller decide qué hacer con `fired` según
 * el modo (shadow/live).
 */
export function evaluateCompoundEvent(
    pivot: PrimaryEventInput,
    allPrimaries: PrimaryEventInput[],
    context: CompoundContext,
): CompoundEventResult {
    const windowMs = COMPOUND_DETECTION.WINDOW_SECONDS * 1000;
    const tMin = pivot.timestamp - windowMs;
    const tMax = pivot.timestamp + windowMs;

    // (a) Primarios dentro de la ventana (incluye el pivote).
    const primariesInWindow = allPrimaries.filter(
        p => p.timestamp >= tMin && p.timestamp <= tMax,
    );

    const families = new Set(
        primariesInWindow.map(p => getEventFamily(p.type)).filter(Boolean),
    );

    // Timestamps únicos de eventos en la ventana. C1 exige que la señal
    // multi-familia venga de AL MENOS 2 eventos físicamente separados en el
    // tiempo, no de un único episodio ya canonicalizado con múltiples tipos
    // (eso lo produce EventDetectorWithGPS internamente y no aporta evidencia
    // de correlación temporal).
    const uniqueTimestamps = new Set(primariesInWindow.map(p => p.timestamp));

    // (b) Tendencia de SI en la ventana: ΔSI = SI al cierre − SI al inicio.
    const timelineWindow = context.timeline.filter(
        p => p.timestamp >= tMin && p.timestamp <= tMax,
    );
    const siPoints = timelineWindow.filter(p => typeof p.si === 'number');
    const siDelta = siPoints.length >= 2
        ? (siPoints[siPoints.length - 1].si! - siPoints[0].si!)
        : null;
    const siWorsening = siDelta !== null && siDelta <= -COMPOUND_DETECTION.SI_NEGATIVE_DELTA;

    // (c) Roll creciente: mayor racha consecutiva de muestras con roll > prev roll.
    let maxRun = 0;
    let run = 0;
    let prevRoll: number | null = null;
    for (const p of timelineWindow) {
        if (typeof p.roll !== 'number') { run = 0; prevRoll = null; continue; }
        const cur = Math.abs(p.roll);
        if (prevRoll !== null && cur > prevRoll) {
            run++;
            if (run > maxRun) maxRun = run;
        } else {
            run = 1;
        }
        prevRoll = cur;
    }
    const rollRising = maxRun >= COMPOUND_DETECTION.ROLL_RISING_SAMPLES;

    // ── Condiciones ───────────────────────────────────────────────────────
    // C1: ≥2 familias Y ≥2 eventos distintos (coocurrencia temporal real).
    // C2 / C3: requieren al menos 1 familia Y evidencia temporal de deterioro
    // (SI bajando o roll creciendo).
    const triggers: CompoundEventResult['triggers'] = [];
    if (families.size >= 2 && uniqueTimestamps.size >= 2) triggers.push('multi_family');
    const hasAtLeastOneFamily = families.size >= 1;
    if (hasAtLeastOneFamily && siWorsening) triggers.push('si_worsening');
    if (hasAtLeastOneFamily && rollRising) triggers.push('roll_rising');

    const fired = triggers.length > 0;

    return {
        fired,
        triggers,
        primariesInWindow: primariesInWindow.map(p => ({
            id: p.id, type: p.type, timestamp: p.timestamp,
        })),
        pivotTimestamp: pivot.timestamp,
        metrics: {
            familiesInWindow: families.size,
            uniqueEventTimestamps: uniqueTimestamps.size,
            siDeltaInWindow: siDelta,
            maxRollRisingRun: maxRun,
        },
    };
}

/**
 * Envoltorio que respeta el modo del sistema. En shadow, loggea y devuelve
 * el resultado sin causar persistencia. En live, devuelve el resultado y el
 * caller decide persistir.
 *
 * Uso típico (desde `EventDetectorWithGPS` o pipeline similar):
 *   for (const primary of primariesEmitted) {
 *       const res = runCompoundEvaluation(primary, primariesEmitted, context, { sessionId });
 *       if (res.fired && COMPOUND_DETECTION.MODE === 'live') {
 *           // persistir RIESGO_COMPUESTO_DE_VUELCO como nuevo evento
 *       }
 *   }
 */
export function runCompoundEvaluation(
    pivot: PrimaryEventInput,
    allPrimaries: PrimaryEventInput[],
    context: CompoundContext,
    meta?: { sessionId?: string; vehicleId?: string },
): CompoundEventResult {
    const result = evaluateCompoundEvent(pivot, allPrimaries, context);

    if (result.fired) {
        const logPayload = {
            mode: COMPOUND_DETECTION.MODE,
            calibrationVersion: CALIBRATION_VERSION,
            pivotType: pivot.type,
            pivotTimestamp: new Date(pivot.timestamp).toISOString(),
            triggers: result.triggers,
            metrics: result.metrics,
            primariesInWindow: result.primariesInWindow.map(p => ({
                type: p.type,
                timestamp: new Date(p.timestamp).toISOString(),
            })),
            ...meta,
        };
        // Serializamos el payload dentro del message porque el transporte
        // Winston vigente no formatea metadata (`splat`) en stdout — los
        // operadores necesitan ver triggers/metrics/primarios en la línea
        // del log para poder validar shadow sin abrir un parser aparte.
        const tag = COMPOUND_DETECTION.MODE === 'shadow' ? '[shadow-fire]' : '[live-fire]';
        logger.info(`${tag} RIESGO_COMPUESTO_DE_VUELCO ${JSON.stringify(logPayload)}`);
    }

    return result;
}
