import { logger } from '../utils/logger';
/**
 * FASE 0: Unidades Canónicas y Constantes
 * 
 * PRINCIPIO: Backend SIEMPRE trabaja en m/s² para aceleraciones
 * - Conversión a "g" solo para logs/UI
 * - Umbrales definidos en m/s² primero
 * - Evita confusión "az > 1.5" (¿es g o m/s²?)
 * 
 * DECISIÓN TÉCNICA:
 * - Firmware: mg
 * - Parser: mg / 100 = m/s²
 * - BD: m/s²
 * - Detectores: m/s² (conversión a g explícita si necesaria)
 */

/**
 * Unidades canónicas del sistema
 */
export const CANONICAL_UNITS = {
    ACCEL: 'm/s²',   // Aceleraciones (ax, ay, az)
    GYRO: '°/s',     // Velocidades angulares (gx, gy, gz)
    ANGLE: '°',      // Ángulos (roll, pitch, yaw)
    SI: '[0,1]',     // Stability Index (adimensional)
    SPEED: 'km/h'    // Velocidad
} as const;

/**
 * Constante gravitacional estándar
 */
export const G_MS2 = 9.81; // m/s²

/**
 * UMBRALES DE IMPACTO (Fase 3A: Baches)
 * Definidos en m/s² (unidad canónica)
 * 
 * @example
 * ```typescript
 * if (Math.abs(az) > IMPACT_THRESHOLDS_MS2.LEVE) {
 *     const azGs = Math.abs(az) / G_MS2;  // Conversión para logs
 *     logger.info(`Impacto detectado: ${azGs.toFixed(2)}g`);
 * }
 * ```
 */
export const IMPACT_THRESHOLDS_MS2 = {
    LEVE: 14.7,      // 1.5g en m/s²
    MODERADO: 19.6,  // 2.0g en m/s²
    SEVERO: 24.5     // 2.5g en m/s²
} as const;

/**
 * UMBRALES DE IMPACTO en "g" (solo para referencia/logs)
 * NO usar para comparaciones, usar IMPACT_THRESHOLDS_MS2
 */
export const IMPACT_THRESHOLDS_G = {
    LEVE: 1.5,
    MODERADO: 2.0,
    SEVERO: 2.5
} as const;

/**
 * UMBRALES DE ACELERACIÓN LATERAL (Fase 1: turnDirection)
 * En m/s²
 */
export const LATERAL_ACCEL_THRESHOLDS_MS2 = {
    MIN_TURN: 0.5,     // Mínimo para considerar giro
    MIN_FRONTAL: 2.0   // Mínimo para considerar frenada/aceleración frontal
} as const;

/**
 * UMBRALES DE PENDIENTE (Fase 2: Pitch)
 * En grados
 */
export const SLOPE_THRESHOLDS_DEG = {
    PRONUNCIADA: 12,        // |pitch| > 12° → subida/bajada pronunciada
    BAJADA_PELIGROSA: -8,   // pitch < -8° + frenada → peligroso
    FRENADA_FUERTE: -3.0    // ay < -3.0 m/s² → frenada fuerte
} as const;

/**
 * Convierte aceleración de m/s² a g
 * 
 * @param accelMs2 - Aceleración en m/s²
 * @returns Aceleración en g
 * 
 * @example
 * ```typescript
 * const azMs2 = 19.6;
 * const azG = toGs(azMs2);  // 2.0g
 * ```
 */
export function toGs(accelMs2: number): number {
    return accelMs2 / G_MS2;
}

/**
 * Convierte aceleración de g a m/s²
 * 
 * @param accelG - Aceleración en g
 * @returns Aceleración en m/s²
 * 
 * @example
 * ```typescript
 * const threshold = fromGs(1.5);  // 14.7 m/s²
 * if (Math.abs(az) > threshold) { ... }
 * ```
 */
export function fromGs(accelG: number): number {
    return accelG * G_MS2;
}

/**
 * Formatea aceleración para logs
 * Muestra en m/s² (canónico) y g (legible)
 * 
 * @example
 * ```typescript
 * formatAccel(19.6)  // "19.6 m/s² (2.0g)"
 * ```
 */
export function formatAccel(accelMs2: number): string {
    const gs = toGs(accelMs2);
    return `${accelMs2.toFixed(1)} m/s² (${gs.toFixed(2)}g)`;
}
