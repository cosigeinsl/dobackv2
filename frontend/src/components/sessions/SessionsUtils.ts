/**
 * Utilidades y helpers para SessionsAndRoutesView
 * Extrae lógica reutilizable para reducir la complejidad del componente principal
 */

import { logger } from '../../utils/logger';

/** Entrada típica de API/listado antes de normalizar */
export interface RawSessionLike {
    id?: string;
    sessionId?: string;
    vehicleId?: string;
    vehicleName?: string;
    startTime?: string;
    endTime?: string;
    startDateIso?: string;
    endDateIso?: string;
    dateKey?: string;
    duration?: string;
    durationSeconds?: number;
    distance?: number;
    status?: string;
    route?: unknown;
    events?: unknown;
    avgSpeed?: number;
    maxSpeed?: number;
}

/** Evento de mapa tras normalizar lat/lng/timestamp */
export type NormalizedMapEvent = Record<string, unknown> & {
    lat: number;
    lng: number;
    timestamp: Date | null;
};

/**
 * Interfaz de sesión normalizada
 */
export interface Session {
    id: string;
    vehicleId: string;
    vehicleName: string;
    startTime: string;
    endTime: string;
    startDateIso: string;
    endDateIso: string;
    dateKey: string;
    duration: string;
    durationSeconds: number;
    distance: number;
    status: 'completed' | 'active' | 'interrupted';
    route: unknown[];
    events: unknown[];
    avgSpeed: number;
    maxSpeed: number;
}

/**
 * Interfaz de resumen diario
 */
export interface DailySummary {
    vehicleId: string;
    vehicleName: string;
    date: string;
    displayDate: string;
    sessionIds: string[];
    totalDistanceKm: number;
    totalDurationSeconds: number;
    totalEvents: number;
    severity: {
        grave: number;
        moderada: number;
        leve: number;
    };
    avgSpeed: number;
    maxSpeed: number;
}

function toSessionStatus(v: string | undefined): Session['status'] {
    if (v === 'active' || v === 'interrupted') return v;
    return 'completed';
}

/**
 * Normaliza datos de sesión del backend al formato del frontend
 */
export const normalizeSessionData = (s: RawSessionLike): Session => ({
    id: s.id || s.sessionId || '',
    vehicleId: s.vehicleId ?? '',
    vehicleName: s.vehicleName || 'Vehículo',
    startTime: s.startTime ?? '',
    endTime: s.endTime ?? '',
    startDateIso: s.startDateIso || (s.startTime ? new Date(s.startTime).toISOString().split('T')[0] : ''),
    endDateIso: s.endDateIso || (s.endTime ? new Date(s.endTime).toISOString().split('T')[0] : ''),
    dateKey: s.dateKey || (s.startTime ? new Date(s.startTime).toISOString().split('T')[0] : ''),
    duration: s.duration || '00:00:00',
    durationSeconds: s.durationSeconds || 0,
    distance: s.distance || 0,
    status: toSessionStatus(s.status),
    route: Array.isArray(s.route) ? s.route : [],
    events: Array.isArray(s.events) ? s.events : [],
    avgSpeed: s.avgSpeed || 0,
    maxSpeed: s.maxSpeed || 0
});

/**
 * Determina el estado de una sesión
 */
export const getSessionStatus = (session: Pick<Session, 'status'> | { status?: string }): Session['status'] => {
    if (session.status === 'completed') return 'completed';
    if (session.status === 'active') return 'active';
    return 'interrupted';
};

/**
 * Calcula la velocidad máxima real de una ruta (filtrando valores anómalos)
 */
export const calculateRealMaxSpeed = (route: Array<{ speed: number }>): number => {
    if (!route || route.length === 0) {
        return 0;
    }
    
    let maxSpeed = 0;
    for (const point of route) {
        if (point.speed && point.speed > 0 && point.speed < 200) { // Filtrar velocidades > 200 km/h
            maxSpeed = Math.max(maxSpeed, point.speed);
        }
    }
    return maxSpeed;
};

/**
 * Genera un hash de resúmenes diarios para detectar cambios
 */
export const generateDailySummariesHash = (dailySummaries: DailySummary[]): string => {
    if (!dailySummaries || dailySummaries.length === 0) return '';
    return dailySummaries
        .map(s => `${s.vehicleId}-${s.date}-${s.sessionIds?.join(',') || ''}`)
        .sort()
        .join('|');
};

function readCoord(obj: Record<string, unknown>, keys: string[]): number | undefined {
    for (const k of keys) {
        const v = obj[k];
        if (typeof v === 'number' && !Number.isNaN(v)) return v;
    }
    return undefined;
}

/**
 * Normaliza eventos de mapa agregados
 */
export const normalizeMapEvents = (events: unknown[]): NormalizedMapEvent[] => {
    if (!Array.isArray(events)) return [];

    return events
        .map((raw): NormalizedMapEvent | null => {
            if (!raw || typeof raw !== 'object') return null;
            const event = raw as Record<string, unknown>;
            const lat = readCoord(event, ['lat', 'latitude']);
            const lng = readCoord(event, ['lng', 'lon', 'longitude']);
            if (lat === undefined || lng === undefined) return null;
            const tsRaw = event.timestamp;
            return {
                ...event,
                lat,
                lng,
                timestamp: tsRaw != null ? new Date(tsRaw as string | number | Date) : null
            };
        })
        .filter((e): e is NormalizedMapEvent => e !== null);
};

/**
 * Filtra sesiones por vehículo y día
 */
export const filterSessionsByVehicleAndDay = (
    sessions: Session[],
    vehicleId: string | null,
    day: string | null
): Session[] => {
    if (!vehicleId || !day) return [];
    
    return sessions.filter(s => 
        s.vehicleId === vehicleId && s.dateKey === day
    );
};

/**
 * Obtiene los IDs de sesiones para el timeline
 */
export const getTimelineSessionIds = (
    sessions: Session[],
    vehicleId: string | null,
    day: string | null
): string[] => {
    const filteredSessions = filterSessionsByVehicleAndDay(sessions, vehicleId, day);
    return filteredSessions.map(s => s.id);
};

/**
 * Genera clave única para identificar un día de sesión
 */
export const generateSessionDayIdentifier = (
    vehicleId: string | null,
    day: string | null
): string => {
    if (!vehicleId || !day) return '';
    return `${vehicleId}-${day}`;
};

/**
 * Valida si una fecha está dentro del rango permitido
 */
export const isDateValid = (dateStr: string, maxDate: string = new Date().toISOString().split('T')[0]): boolean => {
    if (!dateStr) return false;
    try {
        const date = new Date(dateStr);
        const max = new Date(maxDate);
        return date <= max && !isNaN(date.getTime());
    } catch {
        return false;
    }
};

/**
 * Obtiene el resumen diario actual basado en filtros
 */
export const getCurrentDailySummary = (
    dailySummaries: DailySummary[],
    vehicleId: string | null,
    day: string | null
): DailySummary | null => {
    if (!vehicleId || !day || !dailySummaries || dailySummaries.length === 0) {
        return null;
    }
    
    return dailySummaries.find(summary =>
        summary.vehicleId === vehicleId && summary.date === day
    ) || null;
};

/**
 * Agrupa sesiones por fecha
 */
export const groupSessionsByDate = (sessions: Session[]): Record<string, Session[]> => {
    return sessions.reduce((acc, session) => {
        const date = session.dateKey || session.startDateIso;
        if (!acc[date]) {
            acc[date] = [];
        }
        acc[date].push(session);
        return acc;
    }, {} as Record<string, Session[]>);
};

/**
 * Log de debug para paginación y carga de sesiones
 */
export const logSessionsDebugInfo = (context: {
    sessions: Session[];
    page: number;
    hasMore?: boolean;
    selectedVehicleId?: string;
    selectedDay?: string;
}) => {
    if (process.env.NODE_ENV === 'development') {
        logger.debug('📊 Sessions Debug Info', {
            count: context.sessions.length,
            page: context.page,
            hasMore: context.hasMore,
            selectedVehicleId: context.selectedVehicleId,
            selectedDay: context.selectedDay,
            byDate: context.sessions.reduce((acc: Record<string, number>, s: Session) => {
                if (s.dateKey) acc[s.dateKey] = (acc[s.dateKey] || 0) + 1;
                return acc;
            }, {})
        });
    }
};
