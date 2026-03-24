/**
 * Utilidades geográficas centralizadas
 * 
 * Única fuente de verdad para cálculos de distancia y geografía.
 * Todos los archivos deben importar Haversine desde aquí.
 */

import { GPS_CALCULATION } from '../config/thresholds';

// ============================================================================
// DISTANCIA (HAVERSINE)
// ============================================================================

/**
 * Calcula la distancia entre dos puntos GPS usando la fórmula de Haversine
 * 
 * @param lat1 Latitud del punto 1 (grados)
 * @param lon1 Longitud del punto 1 (grados)
 * @param lat2 Latitud del punto 2 (grados)
 * @param lon2 Longitud del punto 2 (grados)
 * @returns Distancia en metros
 * 
 * @example
 * const distance = haversineDistance(40.4168, -3.7038, 40.4170, -3.7040);
 * // Returns: ~26 metros
 */
export function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = GPS_CALCULATION.EARTH_RADIUS_METERS;
  
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  
  return R * c;
}

/**
 * Calcula la distancia entre dos puntos GPS y retorna en la unidad especificada
 * 
 * @param lat1 Latitud del punto 1 (grados)
 * @param lon1 Longitud del punto 1 (grados)
 * @param lat2 Latitud del punto 2 (grados)
 * @param lon2 Longitud del punto 2 (grados)
 * @param unit Unidad de retorno: 'm' (metros) o 'km' (kilómetros)
 * @returns Distancia en la unidad especificada
 */
export function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  unit: 'm' | 'km' = 'm'
): number {
  const distanceMeters = haversineDistance(lat1, lon1, lat2, lon2);
  
  if (unit === 'km') {
    return distanceMeters / 1000;
  }
  
  return distanceMeters;
}

/**
 * Alias para calculateDistance en kilómetros
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  return calculateDistance(lat1, lon1, lat2, lon2, 'km');
}

// ============================================================================
// HELPERS
// ============================================================================

/**
 * Convierte grados a radianes
 */
function toRadians(degrees: number): number {
  return degrees * (Math.PI / 180);
}

// ============================================================================
// SPEED CALCULATIONS
// ============================================================================

/**
 * Calcula la velocidad entre dos puntos GPS
 * 
 * @param lat1 Latitud punto 1
 * @param lon1 Longitud punto 1
 * @param lat2 Latitud punto 2
 * @param lon2 Longitud punto 2
 * @param timeMs Diferencia de tiempo en milisegundos
 * @returns Velocidad en km/h
 */
export function calculateSpeed(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  timeMs: number
): number {
  if (timeMs <= 0) return 0;
  
  const distanceMeters = haversineDistance(lat1, lon1, lat2, lon2);
  const timeHours = timeMs / (1000 * 60 * 60);
  
  if (timeHours === 0) return 0;
  
  return (distanceMeters / 1000) / timeHours; // km/h
}

// ============================================================================
// BEARING / DIRECCIÓN
// ============================================================================

/**
 * Calcula el bearing (dirección) entre dos puntos GPS
 * 
 * @param lat1 Latitud punto 1
 * @param lon1 Longitud punto 1
 * @param lat2 Latitud punto 2
 * @param lon2 Longitud punto 2
 * @returns Bearing en grados (0-360)
 */
export function calculateBearing(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLon = toRadians(lon2 - lon1);
  const lat1Rad = toRadians(lat1);
  const lat2Rad = toRadians(lat2);
  
  const y = Math.sin(dLon) * Math.cos(lat2Rad);
  const x =
    Math.cos(lat1Rad) * Math.sin(lat2Rad) -
    Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(dLon);
  
  const bearing = Math.atan2(y, x);
  
  // Convertir a grados y normalizar a 0-360
  return ((bearing * 180) / Math.PI + 360) % 360;
}

// ============================================================================
// BOUNDS CHECKING
// ============================================================================

import {
  isValidGlobalCoordinate,
  isValidCoordinate,
  isInSpain,
  isInMadrid,
  isValidForMadridKPIs,
  SPAIN_BOUNDS,
  MADRID_BOUNDS,
  GPS_VALIDATION,
} from '../config/geoBounds';

// Re-export para方便
export {
  isValidGlobalCoordinate,
  isValidCoordinate,
  isInSpain,
  isInMadrid,
  isValidForMadridKPIs,
  SPAIN_BOUNDS,
  MADRID_BOUNDS,
  GPS_VALIDATION,
};
