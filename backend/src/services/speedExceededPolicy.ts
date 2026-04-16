/**
 * Política operativa de evaluación de velocidad por zona geofence interna.
 *
 * Regla: la velocidad solo se audita FUERA del recinto.
 * Dentro de parque / taller / zona_sensible aplica la operativa interna
 * de la flota (no la normativa de tráfico) y NO se genera violación.
 *
 * Cuando zone === 'fuera' se usa 80 km/h como fallback local. El límite
 * real por tipo de vía (DGT camiones) se calcula en speedAnalyzer con
 * Valhalla/OSM y llega al KPI calculator vía `speedViolations` persistidas.
 *
 * Cierra finding T10-03 (Audit v14-FULL).
 */

export type InternalZone = 'parque' | 'taller' | 'fuera' | 'zona_sensible';

export const FUERA_FALLBACK_LIMIT_KMH = 80;

export function isSpeedExceededForZone(speed: number, zone: InternalZone | string): boolean {
    if (zone !== 'fuera') return false;
    return speed > FUERA_FALLBACK_LIMIT_KMH;
}

export function speedExcessForZone(speed: number, zone: InternalZone | string): number {
    if (zone !== 'fuera') return 0;
    const excess = speed - FUERA_FALLBACK_LIMIT_KMH;
    return excess > 0 ? excess : 0;
}
