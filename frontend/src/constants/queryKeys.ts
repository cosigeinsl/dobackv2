/**
 * Query key factory centralizado (T6-03).
 *
 * Convención:
 * - Hierarchical: ['domain', 'entity', id, ...extras]
 * - Siempre usar estos factories en lugar de strings literales para que
 *   `invalidateQueries({ queryKey: qk.vehicle.all })` invalide correctamente
 *   todas las queries relacionadas (list + detail + sub-resources).
 *
 * Si agregás un dominio nuevo, seguí el mismo patrón:
 * - `all` → key raíz para invalidación masiva
 * - `lists()` → queries de colección
 * - `list(filters)` → query específica
 * - `details()` → queries de detalle
 * - `detail(id)` → query específica de detalle
 */

export const vehicleKeys = {
    all: ['vehicle'] as const,
    lists: () => [...vehicleKeys.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) => [...vehicleKeys.lists(), filters] as const,
    details: () => [...vehicleKeys.all, 'detail'] as const,
    detail: (id: string) => [...vehicleKeys.details(), id] as const,
};

export const sessionKeys = {
    all: ['session'] as const,
    lists: () => [...sessionKeys.all, 'list'] as const,
    list: (filters?: Record<string, unknown>) => [...sessionKeys.lists(), filters] as const,
    byVehicle: (vehicleId: string) => [...sessionKeys.all, 'by-vehicle', vehicleId] as const,
    details: () => [...sessionKeys.all, 'detail'] as const,
    detail: (id: string) => [...sessionKeys.details(), id] as const,
    events: (sessionId: string) => [...sessionKeys.detail(sessionId), 'events'] as const,
};

export const telemetryKeys = {
    all: ['telemetry'] as const,
    sessions: (params?: Record<string, unknown>) => [...telemetryKeys.all, 'sessions', params] as const,
    sessionsAll: (params?: Record<string, unknown>) => [...telemetryKeys.all, 'sessions', 'all', params] as const,
    points: (sessionId: string, downsample?: number) => [...telemetryKeys.all, 'points', sessionId, downsample] as const,
    events: (filters?: Record<string, unknown>) => [...telemetryKeys.all, 'events', filters] as const,
    geofences: () => [...telemetryKeys.all, 'geofences'] as const,
};

export const trainingKeys = {
    all: ['training'] as const,
    students: () => [...trainingKeys.all, 'students'] as const,
    student: (studentId: string) => [...trainingKeys.all, 'student', studentId] as const,
    session: (sessionId: string) => [...trainingKeys.all, 'session', sessionId] as const,
    sessionEvents: (sessionId: string) => [...trainingKeys.session(sessionId), 'events'] as const,
    sessionAudit: (sessionId: string) => [...trainingKeys.session(sessionId), 'audit'] as const,
    sessionExam: (sessionId: string) => [...trainingKeys.session(sessionId), 'exam'] as const,
};

export const observabilityKeys = {
    all: ['observability'] as const,
    logs: (filters?: Record<string, unknown>) => [...observabilityKeys.all, 'logs', filters] as const,
    log: (logId: string) => [...observabilityKeys.all, 'log', logId] as const,
    metrics: (filters?: Record<string, unknown>) => [...observabilityKeys.all, 'metrics', filters] as const,
    systemMetrics: () => [...observabilityKeys.all, 'system-metrics'] as const,
};

export const stabilityKeys = {
    all: ['stability'] as const,
    events: (sessionId: string) => [...stabilityKeys.all, 'events', sessionId] as const,
};

/**
 * Agregado para importar todo desde un solo namespace si se prefiere:
 *   import { qk } from '@/constants/queryKeys';
 *   useQuery({ queryKey: qk.vehicle.detail(id), ... })
 */
export const qk = {
    vehicle: vehicleKeys,
    session: sessionKeys,
    telemetry: telemetryKeys,
    training: trainingKeys,
    observability: observabilityKeys,
    stability: stabilityKeys,
};
