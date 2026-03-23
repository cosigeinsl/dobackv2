/**
 * Funciones de transformación compartidas para datos de KPIs
 * Centraliza la lógica de transformación entre diferentes formatos
 */

import { 
    CompleteSummary, 
    ActivityMetrics, 
    StatesSummary, 
    StabilityMetrics, 
    QualityMetrics,
    StateInterval
} from '../services/kpiService';
import { KPIData } from '../services/unifiedDataService';

/** Fila de claves operativas desde API (nombres en español o inglés) */
interface OperationalKeyInput {
    key?: number;
    clave?: number;
    name?: string;
    duration_seconds?: number;
    duracion_segundos?: number;
    duration_formatted?: string;
    count?: number;
    ocurrencias?: number;
}

/**
 * Transforma KPIData (formato unificado) a CompleteSummary (formato esperado por componentes)
 */
export function transformKPIDataToCompleteSummary(kpiData: KPIData | null | undefined): CompleteSummary | null {
    if (!kpiData) {
        return null;
    }

    return {
        states: kpiData.states || getEmptyStatesSummary(),
        activity: kpiData.activity || getEmptyActivityMetrics(),
        stability: kpiData.stability || getEmptyStabilityMetrics(),
        quality: kpiData.quality
    };
}

/**
 * Transforma operationalKeys a formato StatesSummary
 */
export function transformOperationalKeys(operationalKeys: unknown): StatesSummary | undefined {
    if (!operationalKeys || !Array.isArray(operationalKeys)) {
        return undefined;
    }

    const rows = operationalKeys as OperationalKeyInput[];
    const states: StateInterval[] = rows.map((key) => ({
        key: key.key ?? key.clave ?? 0,
        name: key.name || `Clave ${key.key ?? key.clave ?? 0}`,
        duration_seconds: key.duration_seconds ?? key.duracion_segundos ?? 0,
        duration_formatted: key.duration_formatted ?? formatDuration(key.duration_seconds ?? key.duracion_segundos ?? 0),
        count: key.count ?? key.ocurrencias ?? 0
    }));

    const total_time_seconds = states.reduce((sum, state) => sum + state.duration_seconds, 0);
    const time_outside_station = states
        .filter(s => s.key === 2 || s.key === 5)
        .reduce((sum, state) => sum + state.duration_seconds, 0);

    return {
        states,
        total_time_seconds,
        total_time_formatted: formatDuration(total_time_seconds),
        time_outside_station,
        time_outside_formatted: formatDuration(time_outside_station)
    };
}

/**
 * Extrae métricas de actividad de KPIData
 */
export function transformActivity(kpiData: KPIData | null | undefined): ActivityMetrics | undefined {
    if (!kpiData?.activity) {
        return undefined;
    }

    return {
        km_total: kpiData.activity.km_total || 0,
        driving_hours: kpiData.activity.driving_hours || 0,
        driving_hours_formatted: kpiData.activity.driving_hours_formatted || formatDuration(kpiData.activity.driving_hours * 3600),
        rotativo_on_seconds: kpiData.activity.rotativo_on_seconds || 0,
        rotativo_on_percentage: kpiData.activity.rotativo_on_percentage || 0,
        rotativo_on_formatted: kpiData.activity.rotativo_on_formatted || formatDuration(kpiData.activity.rotativo_on_seconds || 0),
        emergency_departures: kpiData.activity.emergency_departures || 0
    };
}

/**
 * Extrae métricas de estabilidad de KPIData
 */
export function transformStability(kpiData: KPIData | null | undefined): StabilityMetrics | undefined {
    if (!kpiData?.stability) {
        return undefined;
    }

    return {
        total_incidents: kpiData.stability.total_incidents || 0,
        critical: kpiData.stability.critical || 0,
        moderate: kpiData.stability.moderate || 0,
        light: kpiData.stability.light || 0,
        por_tipo: kpiData.stability.por_tipo,
        eventos_detallados: kpiData.stability.eventos_detallados
    };
}

/**
 * Extrae métricas de calidad de KPIData
 */
export function transformQuality(kpiData: KPIData | null | undefined): QualityMetrics | undefined {
    if (!kpiData?.quality) {
        return undefined;
    }

    return {
        indice_promedio: kpiData.quality.indice_promedio || 0,
        calificacion: kpiData.quality.calificacion || 'N/A',
        estrellas: kpiData.quality.estrellas || '',
        total_muestras: kpiData.quality.total_muestras || 0
    };
}

/**
 * Crea función getStateDuration basada en states
 */
export function createGetStateDuration(states: StatesSummary | undefined): (key: number) => string {
    return (key: number): string => {
        if (!states?.states) return '00:00:00';
        const state = states.states.find(s => s.key === key);
        return state?.duration_formatted || '00:00:00';
    };
}

/**
 * Obtiene un StatesSummary vacío
 */
function getEmptyStatesSummary(): StatesSummary {
    return {
        states: [],
        total_time_seconds: 0,
        total_time_formatted: '00:00:00',
        time_outside_station: 0,
        time_outside_formatted: '00:00:00'
    };
}

/**
 * Obtiene un ActivityMetrics vacío
 */
function getEmptyActivityMetrics(): ActivityMetrics {
    return {
        km_total: 0,
        driving_hours: 0,
        driving_hours_formatted: '00:00:00',
        rotativo_on_seconds: 0,
        rotativo_on_percentage: 0,
        rotativo_on_formatted: '00:00:00',
        emergency_departures: 0
    };
}

/**
 * Obtiene un StabilityMetrics vacío
 */
function getEmptyStabilityMetrics(): StabilityMetrics {
    return {
        total_incidents: 0,
        critical: 0,
        moderate: 0,
        light: 0
    };
}

/**
 * Normaliza violaciones de velocidad del backend al formato del frontend
 * Filtra y valida que las violaciones tengan un tipo válido
 */
export function normalizeBackendViolations<T extends { violationType: string }>(
    violations: T[]
): Array<T & { violationType: 'grave' | 'moderada' | 'leve' }> {
    return violations
        .filter(violation =>
            violation.violationType === 'grave' ||
            violation.violationType === 'moderada' ||
            violation.violationType === 'leve'
        )
        .map(violation => ({
            ...violation,
            // Mantener 'moderada' sin conversión y asegurar tipo correcto
            violationType: violation.violationType as 'grave' | 'moderada' | 'leve'
        }));
}

/**
 * Formatea duración en segundos a formato HH:MM:SS
 */
function formatDuration(seconds: number): string {
    if (!Number.isFinite(seconds) || seconds < 0) {
        return '00:00:00';
    }

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

