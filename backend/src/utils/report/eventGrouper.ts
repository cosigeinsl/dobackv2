/**
 * Utilidad para agrupar eventos por tipo y severidad
 */

export interface GroupedEvent {
    type: string;
    severity: string;
    count: number;
    events: any[];
}

export interface EventGroups {
    stability: {
        grave: any[];
        moderada: any[];
        leve: any[];
        total: number;
    };
    speed: {
        grave: any[];
        moderada: any[];
        leve: any[];
        total: number;
    };
    geofence: {
        enter: any[];
        exit: any[];
        total: number;
    };
    operational: {
        byKey: Record<number, any[]>;
        total: number;
    };
}

/**
 * Agrupa eventos de estabilidad por severidad
 */
export function groupStabilityEventsBySeverity(events: any[]): EventGroups['stability'] {
    const grave: any[] = [];
    const moderada: any[] = [];
    const leve: any[] = [];

    events.forEach(event => {
        const severity = (event.severidad || event.severity || '').toUpperCase();
        if (severity === 'GRAVE' || severity === 'CRITICAL' || severity === 'HIGH') {
            grave.push(event);
        } else if (severity === 'MODERADA' || severity === 'MODERATE' || severity === 'MEDIUM') {
            moderada.push(event);
        } else {
            leve.push(event);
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
export function groupSpeedViolationsByType(violations: any[]): EventGroups['speed'] {
    const grave: any[] = [];
    const moderada: any[] = [];
    const leve: any[] = [];

    violations.forEach(violation => {
        const violationType = (violation.violationType || violation.tipo || 'leve').toLowerCase();
        const excess = violation.exceso || violation.excess || 0;

        // Clasificar según normativa DGT
        if (excess > 20 || violationType === 'grave') {
            grave.push(violation);
        } else if (excess > 10 || violationType === 'moderada' || violationType === 'moderate') {
            moderada.push(violation);
        } else {
            leve.push(violation);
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
export function groupGeofenceEventsByType(events: any[]): EventGroups['geofence'] {
    const enter: any[] = [];
    const exit: any[] = [];

    events.forEach(event => {
        const type = (event.type || '').toUpperCase();
        if (type === 'ENTER' || type === 'ENTRADA') {
            enter.push(event);
        } else if (type === 'EXIT' || type === 'SALIDA') {
            exit.push(event);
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
export function groupOperationalEventsByKey(segments: any[]): EventGroups['operational'] {
    const byKey: Record<number, any[]> = {
        0: [],
        1: [],
        2: [],
        3: [],
        5: []
    };

    segments.forEach(segment => {
        const clave = segment.clave || segment.key || 0;
        if (byKey[clave] !== undefined) {
            byKey[clave].push(segment);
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
    stabilityEvents?: any[];
    speedViolations?: any[];
    geofenceEvents?: any[];
    operationalSegments?: any[];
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
