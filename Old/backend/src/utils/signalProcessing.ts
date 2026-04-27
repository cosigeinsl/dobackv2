/**
 * Procesamiento de señales: resampleo y suavizado
 *
 * Basado en GENERADOR INFORMES (doback_processing.py).
 * - Resampleo uniforme a frecuencia configurable
 * - Suavizado: media móvil, mediana, EMA
 */

export interface TimestampedSample {
    timestamp: number;
    [key: string]: number;
}

export type SmoothingMethod = 'moving_average' | 'median' | 'ema';

/**
 * Resamplea una serie temporal a frecuencia uniforme.
 * Interpola linealmente entre puntos adyacentes.
 *
 * @param samples Muestras con timestamp (ms)
 * @param targetHz Frecuencia objetivo en Hz (ej: 10 = 100ms entre muestras)
 * @param valueKeys Claves numéricas a interpolar (ej: ['si', 'roll', 'ay'])
 */
export function resampleUniform<T extends TimestampedSample>(
    samples: T[],
    targetHz: number,
    valueKeys: (keyof T)[] = []
): T[] {
    if (samples.length < 2) return samples;

    const dtMs = 1000 / targetHz;
    const tStart = samples[0].timestamp;
    const tEnd = samples[samples.length - 1].timestamp;
    const result: T[] = [];
    let idx = 0;

    for (let t = tStart; t <= tEnd; t += dtMs) {
        while (idx < samples.length - 1 && samples[idx + 1].timestamp < t) {
            idx++;
        }

        const s0 = samples[idx];
        const s1 = samples[Math.min(idx + 1, samples.length - 1)];

        const span = s1.timestamp - s0.timestamp;
        const alpha = span > 0 ? (t - s0.timestamp) / span : 1;

        const interpolated: Record<string, number> = { timestamp: t };
        const keys = valueKeys.length > 0 ? valueKeys : (Object.keys(s0) as (keyof T)[]);

        for (const k of keys) {
            if (k === 'timestamp') continue;
            const v0 = s0[k];
            const v1 = s1[k];
            if (typeof v0 === 'number' && typeof v1 === 'number') {
                interpolated[k as string] = v0 + alpha * (v1 - v0);
            } else if (v0 !== undefined) {
                interpolated[k as string] = v0 as number;
            }
        }

        result.push(interpolated as T);
    }

    return result;
}

/**
 * Suavizado por media móvil
 */
function smoothMovingAverage(values: number[], windowSize: number): number[] {
    const half = Math.floor(windowSize / 2);
    const result: number[] = [];

    for (let i = 0; i < values.length; i++) {
        const start = Math.max(0, i - half);
        const end = Math.min(values.length, i + half + 1);
        let sum = 0;
        for (let j = start; j < end; j++) {
            sum += values[j];
        }
        result.push(sum / (end - start));
    }
    return result;
}

/**
 * Suavizado por mediana (robusto a outliers)
 */
function smoothMedian(values: number[], windowSize: number): number[] {
    const half = Math.floor(windowSize / 2);
    const result: number[] = [];

    for (let i = 0; i < values.length; i++) {
        const start = Math.max(0, i - half);
        const end = Math.min(values.length, i + half + 1);
        const window = values.slice(start, end).sort((a, b) => a - b);
        const mid = Math.floor(window.length / 2);
        result.push(window.length % 2 === 1 ? window[mid] : (window[mid - 1] + window[mid]) / 2);
    }
    return result;
}

/**
 * Suavizado por media móvil exponencial (EMA)
 * alpha = 2 / (windowSize + 1)
 */
function smoothEMA(values: number[], alpha: number): number[] {
    if (values.length === 0) return [];
    const result: number[] = [values[0]];
    for (let i = 1; i < values.length; i++) {
        result.push(alpha * values[i] + (1 - alpha) * result[i - 1]);
    }
    return result;
}

/**
 * Aplica suavizado a una serie de muestras.
 *
 * @param samples Muestras con timestamp y valores
 * @param key Clave numérica a suavizar
 * @param method Método: moving_average, median, ema
 * @param windowSize Tamaño de ventana (para moving_average y median). Para EMA: alpha = 2/(windowSize+1)
 */
export function smoothSignal<T extends TimestampedSample>(
    samples: T[],
    key: keyof T,
    method: SmoothingMethod = 'moving_average',
    windowSize: number = 5
): T[] {
    const values = samples.map(s => (s[key] as number) ?? 0);
    let smoothed: number[];

    switch (method) {
        case 'moving_average':
            smoothed = smoothMovingAverage(values, Math.max(1, windowSize));
            break;
        case 'median':
            smoothed = smoothMedian(values, Math.max(1, windowSize));
            break;
        case 'ema':
            const alpha = 2 / (Math.max(1, windowSize) + 1);
            smoothed = smoothEMA(values, alpha);
            break;
        default:
            smoothed = values;
    }

    return samples.map((s, i) => ({ ...s, [key]: smoothed[i] })) as T[];
}
