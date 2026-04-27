import { SIF_THRESHOLDS } from '../config/thresholds';

/**
 * Calculador de SIF (Índice de Estabilidad Frontal)
 * 
 * Basado en firmware Doback (línea 1841-1858):
 * - phi1F = abs(atan(ay / az)) - Ángulo frontal actual
 * - phi1critF = atan((k4 / 2) / h) - Ángulo crítico frontal
 * - SIF = 1 - k1 * (phi1F / phi1critF)
 * 
 * Parámetros por defecto del firmware:
 * - k1 = 1.15 (factor de peso para inclinación frontal)
 * - k4 = 1100mm = 1.1m (distancia entre ejes frontal)
 * - h = 1300mm = 1.3m (altura centro de gravedad)
 * 
 * Interpretación:
 * - SIF = 1.0 → Estable (sin riesgo de vuelco frontal)
 * - SIF = 0.0 → Vuelco frontal inminente
 * - SIF < 0.17 → Riesgo crítico (según firmware línea 1955)
 */

export interface SIFCalculationParams {
    /** Aceleración longitudinal (ay) en m/s² */
    ay: number;
    /** Aceleración vertical (az) en m/s² */
    az: number;
    /** Factor de peso k1 (default: 1.15) */
    k1?: number;
    /** Distancia entre ejes frontal k4 en metros (default: 1.1m = 1100mm) */
    k4?: number;
    /** Altura centro de gravedad h en metros (default: 1.3m = 1300mm) */
    h?: number;
}

export interface SIFCalculationResult {
    /** Índice de Estabilidad Frontal (0-1) */
    sif: number;
    /** Ángulo frontal actual en radianes */
    phi1F: number;
    /** Ángulo frontal actual en grados */
    phi1FDegrees: number;
    /** Ángulo crítico frontal en radianes */
    phi1critF: number;
    /** Ángulo crítico frontal en grados */
    phi1critFDegrees: number;
}

/**
 * Calcula el SIF (Índice de Estabilidad Frontal)
 * 
 * @param params Parámetros de cálculo
 * @returns Resultado del cálculo de SIF
 */
export function calculateSIF(params: SIFCalculationParams): SIFCalculationResult | null {
    const { ay, az, k1 = 1.15, k4 = 1.1, h = 1.3 } = params;

    // Validar que az no sea cero (división por cero)
    if (Math.abs(az) < 0.01) {
        return null; // az demasiado pequeño, no se puede calcular
    }

    // Calcular ángulo frontal actual (phi1F)
    // phi1F = abs(atan(ay / az))
    const phi1F = Math.abs(Math.atan(ay / az));
    const phi1FDegrees = (phi1F * 180) / Math.PI;

    // Calcular ángulo crítico frontal (phi1critF)
    // phi1critF = atan((k4 / 2) / h)
    const phi1critF = Math.atan((k4 / 2) / h);
    const phi1critFDegrees = (phi1critF * 180) / Math.PI;

    // Calcular SIF
    // SIF = 1 - k1 * (phi1F / phi1critF)
    const sif = 1 - k1 * (phi1F / phi1critF);

    // Clamp SIF a rango [0, 1] (similar a SI)
    const sifClamped = Math.max(0, Math.min(1, sif));

    return {
        sif: sifClamped,
        phi1F,
        phi1FDegrees,
        phi1critF,
        phi1critFDegrees
    };
}

/**
 * Determina si hay riesgo de vuelco frontal basado en SIF
 * 
 * @param sif Índice de Estabilidad Frontal
 * @returns true si hay riesgo crítico (SIF < SIF_THRESHOLDS.CRITICAL)
 */
export function isFrontalRolloverRisk(sif: number): boolean {
    return sif < SIF_THRESHOLDS.CRITICAL;
}
