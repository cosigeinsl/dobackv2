/**
 * Configuración de límites geográficos
 * 
 * Única fuente de verdad para validaciones de coordenadas GPS.
 * Todos los archivos del codebase deben importar desde aquí.
 */

export const EARTH_RADIUS_METERS = 6371000;
export const EARTH_RADIUS_KM = 6371;

// ============================================================================
// LÍMITES ESPAÑA
// ============================================================================

export const SPAIN_BOUNDS = {
  minLat: 36,
  maxLat: 44,
  minLon: -10,
  maxLon: 5,
  /** Altitud máxima válida en España (Mulhacén 3,478m + margen GPS) */
  maxAltitude: 3600,
} as const;

// ============================================================================
// LÍMITES COMUNIDAD DE MADRID (más estrictos para KPIs)
// ============================================================================

export const MADRID_BOUNDS = {
  minLat: 40.15,
  maxLat: 40.80,
  minLon: -4.10,
  maxLon: -3.30,
} as const;

// ============================================================================
// LÍMITES COMUNIDAD AMPLIADA (para scripts)
// ============================================================================

export const COMUNITY_MADRID_BOUNDS = {
  minLat: 35,
  maxLat: 45,
  minLon: -5,
  maxLon: -1,
} as const;

// ============================================================================
// VALIDACIONES GPS
// ============================================================================

export const GPS_VALIDATION = {
  // Rango válido global
  LAT_MIN: -90,
  LAT_MAX: 90,
  LON_MIN: -180,
  LON_MAX: 180,
  
  // Rango España
  SPAIN: SPAIN_BOUNDS,
  
  // Rango Madrid (más estricto para datos de producción)
  MADRID: MADRID_BOUNDS,
  
  // Rango Comunidad Madrid (para scripts de análisis)
  COMUNITY_MADRID: COMUNITY_MADRID_BOUNDS,
  
  // Coordenadas inválidas
  INVALID_COORDS: { lat: 0, lon: 0 },
  
  // Mínimo de satélites para считаться válido
  MIN_SATELLITES: 4,
} as const;

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Valida si una coordenada está dentro del rango global
 */
export function isValidGlobalCoordinate(lat: number, lon: number): boolean {
  return (
    lat >= GPS_VALIDATION.LAT_MIN &&
    lat <= GPS_VALIDATION.LAT_MAX &&
    lon >= GPS_VALIDATION.LON_MIN &&
    lon <= GPS_VALIDATION.LON_MAX &&
    lat !== 0 &&
    lon !== 0
  );
}

/**
 * Alias para isValidGlobalCoordinate - mantiene compatibilidad con código existente
 */
export const isValidCoordinate = isValidGlobalCoordinate;

/**
 * Valida si una coordenada está dentro de España
 */
export function isInSpain(lat: number, lon: number): boolean {
  return (
    lat >= SPAIN_BOUNDS.minLat &&
    lat <= SPAIN_BOUNDS.maxLat &&
    lon >= SPAIN_BOUNDS.minLon &&
    lon <= SPAIN_BOUNDS.maxLon
  );
}

/**
 * Valida si una coordenada está dentro de Madrid
 */
export function isInMadrid(lat: number, lon: number): boolean {
  return (
    lat >= MADRID_BOUNDS.minLat &&
    lat <= MADRID_BOUNDS.maxLat &&
    lon >= MADRID_BOUNDS.minLon &&
    lon <= MADRID_BOUNDS.maxLon
  );
}

/**
 * Valida si una coordenada es válida para KPIs de Madrid
 */
export function isValidForMadridKPIs(lat: number, lon: number): boolean {
  return (
    isValidGlobalCoordinate(lat, lon) &&
    isInMadrid(lat, lon) &&
    (lat !== 0 || lon !== 0)
  );
}
