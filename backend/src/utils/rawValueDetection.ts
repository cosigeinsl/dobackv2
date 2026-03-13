/**
 * Detección de valores RAW (LSB) sin convertir
 *
 * Basado en GENERADOR INFORMES (doback_conversion.py).
 * Detecta valores fuera de rangos físicos razonables que indican
 * que las señales están en formato crudo (LSB) sin convertir a unidades físicas.
 */

/** Rangos físicos razonables (en unidades convertidas) */
const PHYSICAL_RANGES = {
    /** ax, ay, az en m/s². Típico: -20 a 20. En mg (RAW): 0-4095 o similar */
    ax: { min: -25, max: 25 },
    ay: { min: -25, max: 25 },
    az: { min: 0, max: 30 },
    /** gx, gy, gz en °/s. Típico: -500 a 500. En LSB: 0-65535 */
    gx: { min: -600, max: 600 },
    gy: { min: -600, max: 600 },
    gz: { min: -600, max: 600 },
    /** roll, pitch, yaw en grados */
    roll: { min: -90, max: 90 },
    pitch: { min: -90, max: 90 },
    yaw: { min: -180, max: 360 },
    /** SI adimensional 0-1. Si viene en 0-100, ya se normaliza en parser */
    si: { min: 0, max: 1.1 }
} as const;

export interface RawDetectionResult {
    /** Si se detectaron valores en formato RAW */
    hasRawValues: boolean;
    /** Columnas afectadas */
    rawColumns: string[];
    /** Muestras con valores fuera de rango */
    outOfRangeCount: number;
    /** Total de muestras analizadas */
    totalSamples: number;
    /** Detalle por columna */
    byColumn: Record<string, { min: number; max: number; outOfRange: number }>;
}

/**
 * Detecta si los valores están en formato RAW (sin convertir).
 * Valores en mg (0-2000) en lugar de m/s² (-20 a 20) indican RAW.
 * Valores en LSB (0-4095, 0-65535) para giroscopio indican RAW.
 *
 * @param samples Muestras con ax, ay, az, gx, gy, gz, roll, pitch, si
 */
export function detectRawValues(samples: Array<Record<string, number>>): RawDetectionResult {
    const byColumn: Record<string, { min: number; max: number; outOfRange: number }> = {};
    const rawColumns: string[] = [];
    let outOfRangeTotal = 0;

    const keys = Object.keys(PHYSICAL_RANGES) as (keyof typeof PHYSICAL_RANGES)[];

    for (const key of keys) {
        const range = PHYSICAL_RANGES[key];
        let min = Infinity;
        let max = -Infinity;
        let outOfRange = 0;

        for (const s of samples) {
            const v = s[key];
            if (v === undefined || v === null) continue;
            min = Math.min(min, v);
            max = Math.max(max, v);
            if (v < range.min || v > range.max) {
                outOfRange++;
            }
        }

        if (min !== Infinity) {
            byColumn[key] = { min, max, outOfRange };
            if (outOfRange > 0) {
                rawColumns.push(key);
                outOfRangeTotal += outOfRange;
            }
        }
    }

    return {
        hasRawValues: rawColumns.length > 0,
        rawColumns,
        outOfRangeCount: outOfRangeTotal,
        totalSamples: samples.length,
        byColumn
    };
}

/**
 * Factores de conversión típicos para señales RAW.
 * Dependen del sensor/firmware; estos son valores por defecto.
 */
export const DEFAULT_RAW_CONVERSION_FACTORS: Record<string, number> = {
    /** mg → m/s²: dividir por 100 */
    ax: 100,
    ay: 100,
    az: 100,
    /** LSB → °/s. Típico 16-bit: 65536/360 o similar */
    gx: 100,
    gy: 100,
    gz: 100
};

/**
 * Convierte valores RAW a unidades físicas usando factores.
 *
 * @param value Valor crudo
 * @param factor Factor de conversión (ej: 100 para mg→m/s²)
 * @param offset Offset opcional
 */
export function convertRawValue(value: number, factor: number, offset: number = 0): number {
    return value / factor + offset;
}
