/**
 * Corrección de drift de roll
 *
 * Basado en GENERADOR INFORMES (app_doback_v2.py).
 * En sesiones largas, el sensor de inclinación puede derivar: el valor base cambia
 * aunque el vehículo esté recto. Esta utilidad detecta y corrige el drift.
 */

export interface DriftAnalysisResult {
    /** Si se detectó drift significativo (>= umbral) */
    hasDrift: boolean;
    /** Grados de drift estimados en la sesión */
    driftDegrees: number;
    /** Pendiente de la regresión lineal (grados por ms) */
    slopePerMs: number;
    /** Valor de roll en t=0 (inicio) */
    rollAtStart: number;
    /** Valor de roll en t=fin */
    rollAtEnd: number;
}

export interface RollSample {
    timestamp: number;
    roll: number;
}

const DEFAULT_DRIFT_THRESHOLD_DEG = 10;

/**
 * Analiza el drift de roll en una serie temporal.
 * Calcula regresión lineal roll vs tiempo y estima el drift total.
 *
 * @param samples Muestras con timestamp (ms) y roll (grados)
 * @param driftThresholdDeg Umbral en grados para considerar drift significativo
 */
export function analyzeRollDrift(
    samples: RollSample[],
    driftThresholdDeg: number = DEFAULT_DRIFT_THRESHOLD_DEG
): DriftAnalysisResult {
    if (samples.length < 10) {
        return {
            hasDrift: false,
            driftDegrees: 0,
            slopePerMs: 0,
            rollAtStart: samples[0]?.roll ?? 0,
            rollAtEnd: samples[samples.length - 1]?.roll ?? 0
        };
    }

    const t0 = samples[0].timestamp;
    const n = samples.length;
    let sumT = 0;
    let sumR = 0;
    let sumTR = 0;
    let sumT2 = 0;

    for (const s of samples) {
        const t = s.timestamp - t0;
        sumT += t;
        sumR += s.roll;
        sumTR += t * s.roll;
        sumT2 += t * t;
    }

    const denom = n * sumT2 - sumT * sumT;
    const slopePerMs = denom !== 0 ? (n * sumTR - sumT * sumR) / denom : 0;
    const intercept = (sumR - slopePerMs * sumT) / n;

    const rollAtStart = intercept;
    const durationMs = samples[n - 1].timestamp - t0;
    const rollAtEnd = intercept + slopePerMs * durationMs;
    const driftDegrees = Math.abs(rollAtEnd - rollAtStart);

    return {
        hasDrift: driftDegrees >= driftThresholdDeg,
        driftDegrees,
        slopePerMs,
        rollAtStart,
        rollAtEnd
    };
}

/**
 * Aplica corrección de drift a una serie de muestras de roll.
 * roll_corregido = roll - (drift_line - roll_r0)
 * donde drift_line = pendiente * (t - t0) + intercept
 *
 * @param samples Muestras con timestamp y roll (se modifica roll in-place si apply=true)
 * @param analysis Resultado de analyzeRollDrift
 * @param apply Si true, modifica samples; si false, retorna copia corregida
 */
export function applyDriftCorrection(
    samples: RollSample[],
    analysis: DriftAnalysisResult,
    apply: boolean = true
): RollSample[] {
    if (!analysis.hasDrift || samples.length === 0) {
        return samples;
    }

    const t0 = samples[0].timestamp;
    const result = apply ? samples : samples.map(s => ({ ...s, roll: s.roll }));

    for (const s of result) {
        const t = s.timestamp - t0;
        const driftLine = analysis.slopePerMs * t + analysis.rollAtStart;
        s.roll = s.roll - (driftLine - analysis.rollAtStart);
    }

    return result;
}
