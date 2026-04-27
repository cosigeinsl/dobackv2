/**
 * ✅ CORRECCIÓN P1: Política unificada de límites para generación de PDFs
 * 
 * Define límites consistentes para evitar PDFs demasiado grandes o lentos de generar.
 * Todos los servicios de generación de PDFs deben usar estas constantes.
 */

/**
 * Límites para eventos en PDFs
 */
export const PDF_EVENT_LIMITS = {
    /** Máximo de eventos a recuperar de la base de datos para un PDF */
    MAX_EVENTS_FROM_DB: 1000,
    
    /** Máximo de eventos a mostrar en tablas del PDF */
    MAX_EVENTS_IN_TABLE: 100,
    
    /** Máximo de eventos de muestra en resúmenes */
    MAX_SAMPLE_EVENTS: 10,
} as const;

/**
 * Límites para sesiones en PDFs
 */
export const PDF_SESSION_LIMITS = {
    /** Máximo de sesiones a recuperar de la base de datos para un PDF */
    MAX_SESSIONS_FROM_DB: 500,
    
    /** Máximo de sesiones a mostrar en tablas del PDF */
    MAX_SESSIONS_IN_TABLE: 50,
    
    /** Máximo de sesiones de muestra en resúmenes */
    MAX_SAMPLE_SESSIONS: 10,
} as const;

/**
 * Límites para violaciones de velocidad en PDFs
 */
export const PDF_SPEED_VIOLATION_LIMITS = {
    /** Máximo de violaciones a mostrar en tablas del PDF */
    MAX_VIOLATIONS_IN_TABLE: 100,
    
    /** Máximo de violaciones de muestra en resúmenes */
    MAX_SAMPLE_VIOLATIONS: 20,
} as const;

/**
 * Límites para puntos negros en PDFs
 */
export const PDF_BLACKSPOT_LIMITS = {
    /** Máximo de puntos negros a mostrar en tablas del PDF */
    MAX_BLACKSPOTS_IN_TABLE: 50,
    
    /** Máximo de puntos negros de muestra en resúmenes */
    MAX_SAMPLE_BLACKSPOTS: 10,
} as const;

/**
 * Límites para vehículos en PDFs
 */
export const PDF_VEHICLE_LIMITS = {
    /** Máximo de vehículos a mostrar en rankings */
    MAX_VEHICLES_IN_RANKING: 5,
    
    /** Máximo de vehículos de muestra en resúmenes */
    MAX_SAMPLE_VEHICLES: 10,
} as const;

/**
 * Límites para claves operacionales en PDFs
 */
export const PDF_OPERATIONAL_KEY_LIMITS = {
    /** Máximo de claves a mostrar en tablas del PDF */
    MAX_KEYS_IN_TABLE: 20,
    
    /** Máximo de claves recientes a mostrar */
    MAX_RECENT_KEYS: 10,
} as const;

/**
 * Límites para tablas en PDFs
 */
export const PDF_TABLE_LIMITS = {
    /** Máximo de filas en una tabla del PDF */
    MAX_ROWS_IN_TABLE: 50,
    
    /** Máximo de columnas en una tabla del PDF */
    MAX_COLUMNS_IN_TABLE: 10,
} as const;

/**
 * Límites generales para PDFs
 */
export const PDF_GENERAL_LIMITS = {
    /** Tamaño máximo de texto en celdas de tabla (caracteres) */
    MAX_TEXT_LENGTH_IN_CELL: 50,
    
    /** Tamaño máximo de ubicación en tablas (caracteres) */
    MAX_LOCATION_LENGTH: 45,
    
    /** Tamaño máximo de tipo de evento en tablas (caracteres) */
    MAX_EVENT_TYPE_LENGTH: 18,
} as const;

/**
 * Obtiene el límite apropiado según el tipo de dato
 */
export function getPDFLimit(type: keyof typeof PDF_EVENT_LIMITS | keyof typeof PDF_SESSION_LIMITS | keyof typeof PDF_SPEED_VIOLATION_LIMITS | keyof typeof PDF_BLACKSPOT_LIMITS | keyof typeof PDF_VEHICLE_LIMITS | keyof typeof PDF_OPERATIONAL_KEY_LIMITS | keyof typeof PDF_TABLE_LIMITS | keyof typeof PDF_GENERAL_LIMITS): number {
    const allLimits = {
        ...PDF_EVENT_LIMITS,
        ...PDF_SESSION_LIMITS,
        ...PDF_SPEED_VIOLATION_LIMITS,
        ...PDF_BLACKSPOT_LIMITS,
        ...PDF_VEHICLE_LIMITS,
        ...PDF_OPERATIONAL_KEY_LIMITS,
        ...PDF_TABLE_LIMITS,
        ...PDF_GENERAL_LIMITS,
    };
    
    return allLimits[type as keyof typeof allLimits] || 100;
}

