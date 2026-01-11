/**
 * 📊 UTILIDADES DE TIEMPO PARA KPIs
 * 
 * Funciones extraídas de kpis.ts para mejor mantenibilidad.
 * 
 * @version 1.0 - Refactor Auditoría 2026-01-05
 */

// ============================================================================
// CONSTANTES
// ============================================================================

export const KPI_TIME_ZONE = 'Europe/Madrid';
export const KPI_CONTINUITY_TTL_SECONDS = 2 * 3600; // 2 horas máximas de continuidad sin muestras

export type OperationalKey = 0 | 1 | 2 | 3 | 5;

export const KPI_DEFAULT_KEY: OperationalKey = 1;

export const KPI_KEY_TTLS: Partial<Record<OperationalKey, number>> = {
    0: 3 * 3600, // Clave 0 (taller) máximo 3h
    2: 1 * 3600, // Clave 2 (emergencia) máximo 1h
    3: 1 * 3600, // Clave 3 (siniestro) máximo 1h
    5: 2 * 3600  // Clave 5 (fuera de parque sin rotativo) máximo 2h
};

export const KPI_KEYS: ReadonlyArray<OperationalKey> = [0, 1, 2, 3, 5];

export const KPI_STATE_NAMES: Record<OperationalKey, string> = {
    0: 'Taller',
    1: 'Operativo en Parque',
    2: 'Salida en Emergencia',
    3: 'En Siniestro',
    5: 'Fuera de Parque sin Rotativo'
};

// ============================================================================
// FORMATTERS
// ============================================================================

export const kpiDateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: KPI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
});

export const kpiDateTimeFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: KPI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
});

// ============================================================================
// INTERFACES
// ============================================================================

export interface DayBoundary {
    start: Date;
    end: Date;
    localLabel: string;
}

export type DurationMap = Record<OperationalKey, number>;

export interface RawSegmentRecord {
    vehicleId: string;
    sessionId: string;
    clave: number;
    startTime: Date;
    endTime: Date | null;
}

export interface TimelineSegmentEntry {
    vehicleId: string;
    clave: OperationalKey;
    start: Date;
    end: Date;
    inferred: boolean;
    gap?: boolean;
}

export interface FillDecision {
    key: OperationalKey;
    isGap: boolean;
}

// ============================================================================
// FUNCIONES DE UTILIDAD
// ============================================================================

/**
 * Formatea una duración en segundos a formato "Xd:XXh:XXm"
 */
export function formatDuration(seconds: number): string {
    if (seconds < 0) seconds = 0;
    const totalMinutes = Math.floor(seconds / 60);
    const days = Math.floor(totalMinutes / (24 * 60));
    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
    const minutes = totalMinutes % 60;
    return `${days}d:${hours.toString().padStart(2, '0')}h:${minutes.toString().padStart(2, '0')}m`;
}

/**
 * Crea un mapa de duraciones vacío con todas las claves inicializadas a 0
 */
export function createEmptyDurationMap(): DurationMap {
    return { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };
}

/**
 * Recorta la duración de un segmento para que encaje dentro de un rango de fechas
 */
export function clipDurationToRange(
    segmentStart: Date,
    segmentEnd: Date | null,
    rangeStart?: Date,
    rangeEndExclusive?: Date
): number {
    const safeEnd = segmentEnd ?? new Date();
    const startMs = segmentStart.getTime();
    const endMs = Math.max(safeEnd.getTime(), startMs);

    let clippedStart = startMs;
    let clippedEnd = endMs;

    if (rangeStart) {
        clippedStart = Math.max(clippedStart, rangeStart.getTime());
    }
    if (rangeEndExclusive) {
        clippedEnd = Math.min(clippedEnd, rangeEndExclusive.getTime());
    }

    const duration = clippedEnd - clippedStart;
    return duration > 0 ? duration / 1000 : 0;
}

/**
 * Obtiene la fecha local como string YYYY-MM-DD en zona horaria de KPIs
 */
export function getLocalDateString(date: Date): string {
    return kpiDateFormatter.format(date);
}

/**
 * Calcula distancia Haversine entre dos puntos en metros
 */
export function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000; // Radio de la Tierra en metros
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

/**
 * Mapea severidad a categorías simplificadas
 */
export function mapSeverity(severity?: string | null): 'critical' | 'moderate' | 'light' {
    if (!severity) return 'light';
    const normalized = severity.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    if (normalized.includes('cri') || normalized.includes('grav')) return 'critical';
    if (normalized.includes('mod')) return 'moderate';
    return 'light';
}

/**
 * Obtiene tipo legible para eventos
 */
export function getReadableType(type?: string | null, typeMap?: Record<string, string>): string {
    if (!type) return 'SIN_TIPO';
    const normalized = typeMap?.[type] || type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    return normalized;
}

/**
 * Construye la clave de cache para un summary de KPIs
 */
export function buildSummaryCacheKey(filters: { 
    organizationId: string; 
    from?: Date; 
    to?: Date; 
    vehicleIds?: string[] 
}): string {
    const vehiclesPart = filters.vehicleIds && filters.vehicleIds.length > 0
        ? [...filters.vehicleIds].sort().join(',')
        : 'all-vehicles';

    return [
        filters.organizationId,
        filters.from ? filters.from.toISOString() : 'no-from',
        filters.to ? filters.to.toISOString() : 'no-to',
        vehiclesPart
    ].join('|');
}

/**
 * Construye los límites de días para agregación
 */
export function buildDayBoundaries(
    rangeStart?: Date,
    rangeEndExclusive?: Date
): DayBoundary[] {
    if (!rangeStart || !rangeEndExclusive) return [];
    
    const boundaries: DayBoundary[] = [];
    const currentDate = new Date(rangeStart);
    
    // Alinear al inicio del día en zona horaria local
    currentDate.setHours(0, 0, 0, 0);
    
    while (currentDate < rangeEndExclusive) {
        const dayStart = new Date(currentDate);
        const dayEnd = new Date(currentDate);
        dayEnd.setDate(dayEnd.getDate() + 1);
        
        boundaries.push({
            start: dayStart,
            end: dayEnd > rangeEndExclusive ? rangeEndExclusive : dayEnd,
            localLabel: getLocalDateString(dayStart)
        });
        
        currentDate.setDate(currentDate.getDate() + 1);
    }
    
    return boundaries;
}
