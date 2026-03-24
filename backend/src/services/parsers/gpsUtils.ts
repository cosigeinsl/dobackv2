/**
 * 📍 UTILIDADES GPS
 * 
 * Funciones para validación y cálculos GPS.
 * 
 * NOTA: Las funciones principales están ahora centralizadas en:
 * - src/utils/geo.ts (Haversine, calculateDistance)
 * - src/config/geoBounds.ts (validaciones de coordenadas)
 * 
 * Este archivo mantiene las funciones legacy para compatibilidad.
 * Migrar a las nuevas funciones cuando sea posible.
 * 
 * @version 1.1 (legacy)
 * @date 2025-10-11
 */

import { 
    haversineDistance as geoHaversineDistance,
    isValidCoordinate as geoIsValidCoordinate,
    isInSpain as geoIsInSpain 
} from '../../utils/geo';

// ============================================================================
// LEGACY FUNCTIONS - Usar src/utils/geo.ts en su lugar
// ============================================================================

/**
 * @deprecated Usar haversineDistance de src/utils/geo.ts
 */
export const haversineDistance = geoHaversineDistance;

/**
 * @deprecated Usar isValidCoordinate de src/config/geoBounds.ts
 */
export function isValidCoordinate(lat: number, lon: number): boolean {
    return geoIsValidCoordinate(lat, lon);
}

/**
 * @deprecated Usar isInSpain de src/config/geoBounds.ts
 */
export function isInSpain(lat: number, lon: number): boolean {
    return geoIsInSpain(lat, lon);
}

