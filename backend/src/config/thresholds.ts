/**
 * Configuración de thresholds y umbrales
 * 
 * Única fuente de verdad para todos los umbrales del sistema.
 * Todos los archivos deben importar desde aquí.
 */

// ============================================================================
// SIF (Stability Index Frontal)
// ============================================================================

export const SIF_THRESHOLDS = {
  /** Valor por debajo del cual hay riesgo crítico de vuelco frontal */
  CRITICAL: 0.17,
  
  /** Umbral para considerar estable */
  STABLE: 0.83,
} as const;

// ============================================================================
// SEVERIDAD DE EVENTOS DE ESTABILIDAD
// ============================================================================

export const SEVERITY_THRESHOLDS = {
  GRAVE: {
    max: 0.20, // SI < 0.20
    label: 'GRAVE',
  },
  MODERADA: {
    min: 0.20,
    max: 0.35, // 0.20 <= SI < 0.35
    label: 'MODERADA',
  },
  LEVE: {
    min: 0.35,
    max: 0.50, // 0.35 <= SI < 0.50
    label: 'LEVE',
  },
} as const;

// Alias para compatibilidad
export const MODERADA_MAX = SEVERITY_THRESHOLDS.MODERADA.max;
export const LEVE_MAX = SEVERITY_THRESHOLDS.LEVE.max;

// ============================================================================
// VELOCIDADES Y SALtos GPS
// ============================================================================

export const GPS_SPEEDS = {
  /** Velocidad máxima válida (km/h) - datos corruptos > 200 */
  MAX_VALID: 200,

  /**
   * Velocidad máxima realista para camión de bomberos (incluso en emergencia).
   * Por encima se considera glitch GPS o corrupción, se filtra en ingesta.
   * Detectado empíricamente en DOBACK024/16-abr con 16 lecturas entre 155 y 197 km/h.
   */
  MAX_VALID_FIRE_TRUCK: 150,
  
  /** Velocidad máxima razonable para interpolation (m/s) */
  MAX_REASONABLE_MS: 69.4, // ~250 km/h para emergencias
  
  /** Distancia máxima para considerar salto válido (metros) */
  MAX_JUMP_METERS: 100,
  
  /** Distancia máxima para interpolación (metros) */
  MAX_INTERPOLATION_METERS: 1000,
  
  /** Umbral para interpolar gaps (segundos) */
  GPS_INTERPOLATION_THRESHOLD: 30,
} as const;

// ============================================================================
// FRECUENCIAS DE MUESTREO
// ============================================================================

export const SAMPLE_INTERVALS = {
  /** Intervalo entre muestras de rotativo (segundos) */
  ROTATIVO: 15,
  
  /** Intervalo entre muestras GPS (aproximado, segundos) */
  GPS: 5,
  
  /** Frecuencia de estabilidad (Hz) */
  STABILITY_HZ: 10,
  
  /** Milisegundos por muestra de estabilidad */
  STABILITY_MS_PER_SAMPLE: 100,
} as const;

// ============================================================================
// GPS CALIDAD
// ============================================================================

export const GPS_QUALITY = {
  /** Mínimo de satélites para считаться válido */
  MIN_SATELLITES: 4,
  
  /** HDOP excelente (< 1.0) */
  HDOP_EXCELLENT: 1.0,
  
  /** HDOP bueno (< 2.0) */
  HDOP_GOOD: 2.0,
  
  /** HDOP aceptable (< 3.0) */
  HDOP_ACCEPTABLE: 3.0,
  
  /** HDOP malo (>= 5.0) */
  HDOP_POOR: 5.0,
  
  /** Porcentaje mínimo de cobertura GPS para alerta */
  MIN_COVERAGE_PERCENT: 50,
  
  /** Porcentaje crítico de cobertura GPS */
  CRITICAL_COVERAGE_PERCENT: 30,
} as const;

// ============================================================================
// GPS CALCULATION
// ============================================================================

export const GPS_CALCULATION = {
  /** Radio de la Tierra en metros */
  EARTH_RADIUS_METERS: 6371000,
  
  /** Radio de la Tierra en km */
  EARTH_RADIUS_KM: 6371,
  
  /** Intervalo de muestreo GPS (segundos) */
  SAMPLE_INTERVAL: 5,
} as const;

// ============================================================================
// ESTABILIDAD - PARÁMETROS FÍSICOS
// ============================================================================

export const STABILITY_PARAMS = {
  /** Factor de peso para inclinación frontal */
  K1: 1.15,
  
  /** Distancia entre ejes frontales (metros) */
  K4: 1.1,
  
  /** Altura centro de gravedad (metros) */
  H: 1.3,
  
  /** Factor de escala para convertir RAW → m/s² */
  ACCEL_SCALE_FACTOR: 100,
  
  /** Rango válido de accmag (mg) para validación */
  ACCMAG_MIN: 980,
  ACCMAG_MAX: 1030,
} as const;

// ============================================================================
// ÍNDICE DE ESTABILIDAD (KPIs sesión)
// ============================================================================

export const STABILITY_INDEX_KPIS = {
  EXCELENTE: 0.90,
  BUENA: 0.88,
  ACEPTABLE: 0.85,
} as const;

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Obtiene la severidad basada en el valor de SI
 */
export function getSeverity(si: number): string {
  if (si < SEVERITY_THRESHOLDS.GRAVE.max) {
    return SEVERITY_THRESHOLDS.GRAVE.label;
  }
  if (si < SEVERITY_THRESHOLDS.MODERADA.max) {
    return SEVERITY_THRESHOLDS.MODERADA.label;
  }
  if (si < SEVERITY_THRESHOLDS.LEVE.max) {
    return SEVERITY_THRESHOLDS.LEVE.label;
  }
  return 'NINGUNA'; // SI >= 0.50
}

/**
 * Obtiene la calificación de estabilidad basada en el promedio de SI
 */
export function getStabilityCalification(avgSI: number): {
  calificacion: string;
  estrellas: string;
} {
  if (avgSI >= STABILITY_INDEX_KPIS.EXCELENTE) {
    return { calificacion: 'EXCELENTE', estrellas: '⭐⭐⭐' };
  }
  if (avgSI >= STABILITY_INDEX_KPIS.BUENA) {
    return { calificacion: 'BUENA', estrellas: '⭐⭐' };
  }
  if (avgSI >= STABILITY_INDEX_KPIS.ACEPTABLE) {
    return { calificacion: 'ACEPTABLE', estrellas: '⭐' };
  }
  return { calificacion: 'MEJORABLE', estrellas: '-' };
}

/**
 * Valida si hay riesgo crítico de vuelco frontal basado en SIF
 */
export function isFrontalRolloverRisk(sif: number): boolean {
  return sif < SIF_THRESHOLDS.CRITICAL;
}
