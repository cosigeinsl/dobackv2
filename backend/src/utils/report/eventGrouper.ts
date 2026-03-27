/**
 * Utilidad para agrupar eventos por tipo y severidad
 */

export interface GroupedEvent {
    type: string;
    severity: string;
    count: number;
    events: unknown[];
}

export interface EventGroups {
    stability: {
        grave: unknown[];
        moderada: unknown[];
        leve: unknown[];
        total: number;
    };
    speed: {
        grave: unknown[];
        moderada: unknown[];
        leve: unknown[];
        total: number;
    };
    geofence: {
        enter: unknown[];
        exit: unknown[];
        total: number;
    };
    operational: {
        byKey: Record<number, unknown[]>;
        total: number;
    };
}

/**
 * Agrupa eventos de estabilidad por severidad
 */
export function groupStabilityEventsBySeverity(events: unknown[]): EventGroups['stability'] {
    const grave: unknown[] = [];
    const moderada: unknown[] = [];
    const leve: unknown[] = [];

    events.forEach(event => {
        const ev = event as Record<string, unknown>;
        const severity = ((ev.severidad || ev.severity || '') as string).toUpperCase();
        if (severity === 'GRAVE' || severity === 'CRITICAL' || severity === 'HIGH') {
            grave.push(ev);
        } else if (severity === 'MODERADA' || severity === 'MODERATE' || severity === 'MEDIUM') {
            moderada.push(ev);
        } else {
            leve.push(ev);
        }
    });

    return {
        grave,
        moderada,
        leve,
        total: events.length
    };
}

/**
 * Agrupa violaciones de velocidad por tipo DGT
 */
export function groupSpeedViolationsByType(violations: unknown[]): EventGroups['speed'] {
    const grave: unknown[] = [];
    const moderada: unknown[] = [];
    const leve: unknown[] = [];

    violations.forEach(violation => {
        const v = violation as Record<string, unknown>;
        const violationType = ((v.violationType || v.tipo || 'leve') as string).toLowerCase();
        const excess = (v.exceso || v.excess || 0) as number;

        // Clasificar según normativa DGT
        if (excess > 20 || violationType === 'grave') {
            grave.push(v);
        } else if (excess > 10 || violationType === 'moderada' || violationType === 'moderate') {
            moderada.push(v);
        } else {
            leve.push(v);
        }
    });

    return {
        grave,
        moderada,
        leve,
        total: violations.length
    };
}

/**
 * Agrupa eventos de geocercas por tipo
 */
export function groupGeofenceEventsByType(events: unknown[]): EventGroups['geofence'] {
    const enter: unknown[] = [];
    const exit: unknown[] = [];

    events.forEach(event => {
        const e = event as Record<string, unknown>;
        const type = ((e.type || '') as string).toUpperCase();
        if (type === 'ENTER' || type === 'ENTRADA') {
            enter.push(e);
        } else if (type === 'EXIT' || type === 'SALIDA') {
            exit.push(e);
        }
    });

    return {
        enter,
        exit,
        total: events.length
    };
}

/**
 * Agrupa eventos operativos por clave
 */
export function groupOperationalEventsByKey(segments: unknown[]): EventGroups['operational'] {
    const byKey: Record<number, unknown[]> = {
        0: [],
        1: [],
        2: [],
        3: [],
        5: []
    };

    segments.forEach(segment => {
        const s = segment as Record<string, unknown>;
        const clave = (s.clave || s.key || 0) as number;
        if (byKey[clave] !== undefined) {
            byKey[clave].push(s);
        }
    });

    return {
        byKey,
        total: segments.length
    };
}

/**
 * Agrupa todos los eventos por tipo
 */
export function groupAllEvents(data: {
    stabilityEvents?: unknown[];
    speedViolations?: unknown[];
    geofenceEvents?: unknown[];
    operationalSegments?: unknown[];
}): EventGroups {
    return {
        stability: data.stabilityEvents
            ? groupStabilityEventsBySeverity(data.stabilityEvents)
            : { grave: [], moderada: [], leve: [], total: 0 },
        speed: data.speedViolations
            ? groupSpeedViolationsByType(data.speedViolations)
            : { grave: [], moderada: [], leve: [], total: 0 },
        geofence: data.geofenceEvents
            ? groupGeofenceEventsByType(data.geofenceEvents)
            : { enter: [], exit: [], total: 0 },
        operational: data.operationalSegments
            ? groupOperationalEventsByKey(data.operationalSegments)
            : { byKey: { 0: [], 1: [], 2: [], 3: [], 5: [] }, total: 0 }
    };
}
