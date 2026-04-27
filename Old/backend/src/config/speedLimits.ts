/**
 * Límites de velocidad para camiones (bomberos) en España.
 * Aplican con y sin rotativo según normativa DGT.
 */

export const CAMION_SPEED_LIMITS = {
    /** Autopistas y autovías (interurbano) */
    AUTOPISTA_AUTOVIA: 90,
    /** Carreteras convencionales (interurbano) */
    CONVENCIONAL_INTERURBANO: 80,
    /** Vías urbanas (≥ 2 carriles por sentido) */
    URBANA_2_CARRILES: 50,
    /** Vías urbanas (1 carril por sentido) */
    URBANA_1_CARRIL: 30,
    /** Plataforma única urbana */
    PLATAFORMA_UNICA: 20,
    /** Vías no pavimentadas */
    NO_PAVIMENTADA: 30,
} as const;

export type RoadTypeCode = keyof typeof CAMION_SPEED_LIMITS;

/** Obtiene el límite en km/h para un tipo de vía */
export function getSpeedLimitForRoadType(roadType: RoadTypeCode): number {
    return CAMION_SPEED_LIMITS[roadType];
}
