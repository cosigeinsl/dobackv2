/**
 * Tipos compartidos para SessionsAndRoutesView y componentes relacionados.
 * T6-02 — extraídos aquí desde SessionsAndRoutesView.tsx para bajar LOC del archivo.
 */

/** Timeline del hook useSessionsTimeline (ruta PDF + puntos 3D). */
export type SessionsTimelineLike = {
    ruta?: {
        puntos?: Array<{ lat: number; lon?: number; lng?: number; timestamp?: string; speed?: number | null }>;
        eventosEstabilidad?: Array<Record<string, unknown>>;
        eventosVelocidad?: Array<Record<string, unknown>>;
    };
    timeline?: Array<{
        tMs?: number;
        timestamp?: string;
        speedKmh?: number;
        lat?: number;
        lon?: number;
        heading?: number;
        stability?: { lateralAccel?: number; longitudinalAccel?: number };
    }>;
    stabilityEvents?: Array<{ anchorIdx?: number; lateralAccel?: number; longitudinalAccel?: number }>;
};

export type DailyReportMissionSegment = {
    type: string;
    startTime: string;
    endTime: string;
    durationSeconds: number;
    startLocation?: string;
    endLocation?: string;
};

export type DailyReportMission = {
    sessionId?: string;
    vehicleName?: string;
    vehicleId?: string;
    startTime: string | Date;
    endTime: string | Date;
    totalDurationSeconds: number;
    totalDistanceMeters: number;
    timeline?: string[];
    notes?: string[];
    segments?: DailyReportMissionSegment[];
};


export interface RoutePoint {
    lat: number;
    lng: number;
    speed?: number;
    timestamp?: string | Date;
}

export interface SessionMapEvent {
    id?: string;
    lat?: number;
    lng?: number;
    type?: string;
    severity?: string;
    timestamp?: string | Date;
    eventType?: string;
    [key: string]: unknown;
}

/** Payload de ruta/sesión cargado desde API session-route */
export interface SessionRoutePayloadState {
    route: RoutePoint[];
    events: SessionMapEvent[];
    session?: Record<string, unknown>;
    stats?: Record<string, unknown>;
}

/** Fila mínima de lista de sesiones (API) */
export interface SessionListApiRow {
    id: string;
    sessionId?: string;
    vehicleId?: string;
    vehicleName?: string;
    Vehicle?: { name?: string };
    startTime?: string;
    startedAt?: string;
    endTime?: string;
    endedAt?: string;
    startDateIso?: string;
    endDateIso?: string;
    dateKey?: string;
    duration?: string;
    status?: 'completed' | 'active' | 'interrupted';
    summary?: { km?: number; durationMinutes?: number; durationSeconds?: number; distanceKm?: number; avgSpeed?: number; maxSpeed?: number; duration?: string };
    durationSeconds?: number;
    distance?: number;
    route?: RoutePoint[];
    events?: SessionMapEvent[];
    avgSpeed?: number;
    maxSpeed?: number;
}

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
    route: RoutePoint[];
    events: SessionMapEvent[];
    avgSpeed: number;
    maxSpeed: number;
}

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
