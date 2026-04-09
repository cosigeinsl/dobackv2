/**
 * ⚙️ CONFIGURACIÓN DEL SISTEMA DE UPLOAD
 * 
 * Este archivo permite configurar todas las reglas de procesamiento de archivos.
 * Ideal para testing y ajustes sin modificar código.
 */

export interface UploadConfigType {
    /** 📋 Archivos obligatorios para crear sesión */
    requiredFiles: {
        estabilidad: boolean;
        gps: boolean;
        rotativo: boolean;
    };

    /** ⏱️ Duración mínima de sesión (segundos) */
    minSessionDuration: number;

    /** ⏱️ Duración máxima de sesión (segundos, 0 = sin límite) */
    maxSessionDuration: number;

    /** 🚗 Vehículos permitidos ([] = todos) */
    allowedVehicles: string[];

    /** 🔗 Umbral de correlación temporal entre archivos (segundos) */
    correlationThresholdSeconds: number;

    /** ⏸️ Gap temporal para detectar nueva sesión (segundos) */
    sessionGapSeconds: number;

    /** 📊 Mediciones mínimas por sesión */
    minMeasurements: {
        estabilidad: number;
        gps: number;
        rotativo: number;
    };

    /** 🔄 Permitir sesiones sin GPS */
    allowNoGPS: boolean;

    /** 🗑️ Omitir sesiones duplicadas */
    skipDuplicates: boolean;

    /** 📅 Procesar solo fechas específicas ([] = todas) */
    allowedDates: string[]; // Formato: 'YYYY-MM-DD'
}

/**
 * ⚙️ CONFIGURACIÓN POR DEFECTO (PRODUCCIÓN)
 *
 * Normativa DobackSoft V3 — criterios de sesión válida:
 * - ESTABILIDAD: obligatorio (sensor core)
 * - GPS: obligatorio (sin ubicación no hay velocidad, distancia, geocercas, map-matching)
 * - ROTATIVO: opcional (no todos los vehículos lo tienen)
 * - Duración mínima: 120s (2 min) — una salida real nunca dura menos
 * - Mediciones mínimas: 100 estabilidad (~10s a 10Hz), 2 GPS (mínimo para distancia)
 */
export const UPLOAD_CONFIG: UploadConfigType = {
    requiredFiles: {
        estabilidad: true,
        gps: true,
        rotativo: false
    },

    minSessionDuration: 120,  // 2 minutos — filtra ruido, arranques accidentales, tests
    maxSessionDuration: 0,    // Sin límite

    allowedVehicles: [],

    correlationThresholdSeconds: 300,  // 5 min entre archivos del mismo grupo
    sessionGapSeconds: 300,            // 5 min gap = nueva sesión

    minMeasurements: {
        estabilidad: 100,  // ~10 segundos a 10Hz (piso razonable)
        gps: 12,           // ~1 min de cobertura GPS a 5s/muestra (50% de sesión de 2 min)
        rotativo: 0        // Opcional
    },

    allowNoGPS: false,
    skipDuplicates: true,
    allowedDates: []
};

/**
 * ⚙️ CONFIGURACIÓN PARA TESTING (GPS OBLIGATORIO)
 * 
 * AJUSTE: Duración mínima 280s (4m 40s) en lugar de 300s (5m)
 * para capturar sesiones "~ 5 min" del análisis real que son 4m 50s
 */
export const UPLOAD_CONFIG_TESTING: UploadConfigType = {
    requiredFiles: {
        estabilidad: true,
        gps: true,         // ✅ GPS OBLIGATORIO para testing
        rotativo: true
    },

    minSessionDuration: 230, // 3m 50s (captura todas las sesiones marcadas como "~ 5 min")
    maxSessionDuration: 0, // Sin límite (permite sesiones muy largas)

    allowedVehicles: [], // Todos los vehículos

    correlationThresholdSeconds: 300, // 5 minutos (GPS con arranque lento)
    sessionGapSeconds: 300,

    minMeasurements: {
        estabilidad: 10,
        gps: 0,
        rotativo: 10
    },

    allowNoGPS: false,
    skipDuplicates: true,
    allowedDates: [] // Todas las fechas
};

/**
 * ⚙️ CONFIGURACIÓN FLEXIBLE (ACEPTAR TODO)
 */
export const UPLOAD_CONFIG_PERMISSIVE: UploadConfigType = {
    requiredFiles: {
        estabilidad: false, // ✅ Nada es obligatorio
        gps: false,
        rotativo: false
    },

    minSessionDuration: 0,  // Sin mínimo
    maxSessionDuration: 0,  // Sin máximo

    allowedVehicles: [],

    correlationThresholdSeconds: 300, // 5 minutos (muy flexible)
    sessionGapSeconds: 600,          // 10 minutos

    minMeasurements: {
        estabilidad: 0,
        gps: 0,
        rotativo: 0
    },

    allowNoGPS: true,
    skipDuplicates: false, // ✅ Permitir duplicados
    allowedDates: []
};

/**
 * 🔧 Función para obtener la configuración activa
 * 
 * Usa variable de entorno UPLOAD_CONFIG_MODE:
 * - 'production' (default)
 * - 'testing'
 * - 'permissive'
 */
export function getUploadConfig(): UploadConfigType {
    const mode = process.env.UPLOAD_CONFIG_MODE || 'production';

    switch (mode) {
        case 'testing':
            return UPLOAD_CONFIG_TESTING;
        case 'permissive':
            return UPLOAD_CONFIG_PERMISSIVE;
        default:
            return UPLOAD_CONFIG;
    }
}

/**
 * 📋 Validar si un vehículo está permitido
 */
export function isVehicleAllowed(vehicleId: string, config: UploadConfigType): boolean {
    if (config.allowedVehicles.length === 0) return true;
    return config.allowedVehicles.includes(vehicleId);
}

/**
 * 📋 Validar si una fecha está permitida
 */
export function isDateAllowed(date: Date, config: UploadConfigType): boolean {
    if (config.allowedDates.length === 0) return true;
    const dateStr = date.toISOString().split('T')[0];
    return config.allowedDates.includes(dateStr);
}

/**
 * 📋 Validar duración de sesión
 */
export function isSessionDurationValid(durationSeconds: number, config: UploadConfigType): boolean {
    if (config.minSessionDuration > 0 && durationSeconds < config.minSessionDuration) {
        return false;
    }
    if (config.maxSessionDuration > 0 && durationSeconds > config.maxSessionDuration) {
        return false;
    }
    return true;
}

