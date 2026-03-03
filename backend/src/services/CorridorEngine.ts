/**
 * Corridor Engine — Speed Engine v3.0
 * Capa de continuidad topológica: construye corredores por wayId/roadClass/heading/persistencia,
 * estabiliza el límite dominante por corredor y resuelve conflictos punto-corredor.
 * Módulo puro (sin I/O), opera en memoria sobre arrays precargados.
 */

import type { LimitSource } from '../types/speedLimit';

/** Distancia mínima para considerar corredor estable (metros) */
export const MIN_CORRIDOR_DISTANCE_M = 200;

/** Tiempo mínimo para considerar corredor estable (segundos) */
export const MIN_CORRIDOR_TIME_S = 20;

/** Tolerancia de heading entre puntos consecutivos (grados) */
export const HEADING_TOLERANCE_DEG = 30;

/** Diferencia mínima km/h para considerar conflicto punto-corredor */
export const CONFLICT_THRESHOLD_KMH = 30;

/** Velocidad mínima para considerar dinámica de vía principal (km/h) */
export const SPEED_FOR_MAIN_ROAD_KMH = 60;

/** Giro real: cambio de heading persistente (grados) */
export const TURN_HEADING_THRESHOLD_DEG = 45;

/** Puntos mínimos para considerar giro persistente */
export const TURN_PERSISTENCE_POINTS = 5;

/** Puntos mínimos para transición de corredor */
export const TRANSITION_MIN_POINTS = 10;

/** Metros mínimos para transición de corredor */
export const TRANSITION_MIN_METERS = 150;

// Road class families (alineado con valhallaRoadClassMap)
const MOTORWAY_CLASSES = ['motorway', 'trunk', 'motorway_link', 'trunk_link'];
const CONVENCIONAL_CLASSES = ['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link'];
const URBANA_1_CLASSES = ['residential', 'living_street', 'service', 'pedestrian', 'footway', 'cycleway'];
const NO_PAVIMENTADA_CLASSES = ['unclassified', 'track', 'path', 'bridleway'];

function getRoadClassFamily(rc: string | null | undefined): string {
    if (!rc || typeof rc !== 'string') return 'other';
    const r = rc.toLowerCase().trim();
    if (MOTORWAY_CLASSES.some((c) => r.includes(c))) return 'motorway';
    if (CONVENCIONAL_CLASSES.some((c) => r.includes(c))) return 'convencional';
    if (URBANA_1_CLASSES.some((c) => r.includes(c))) return 'urbana';
    if (NO_PAVIMENTADA_CLASSES.some((c) => r.includes(c))) return 'no_pavimentada';
    return 'other';
}

/** Dos road_class son compatibles si pertenecen a la misma familia (motorway_link ↔ motorway, etc.) */
export function roadClassCompatible(a: string | null | undefined, b: string | null | undefined): boolean {
    if (!a && !b) return true;
    if (!a || !b) return false;
    return getRoadClassFamily(a) === getRoadClassFamily(b);
}

/** wayIds compatibles: mismo wayId o roadClass compatible (enlaces de misma infraestructura) */
export function wayIdCompatible(
    wayIdA: number | null | undefined,
    wayIdB: number | null | undefined,
    roadClassA: string | null | undefined,
    roadClassB: string | null | undefined
): boolean {
    if (wayIdA == null && wayIdB == null) return true;
    if (wayIdA != null && wayIdB != null && wayIdA === wayIdB) return true;
    return roadClassCompatible(roadClassA, roadClassB);
}

/** Bearing entre dos puntos (grados 0-360) */
function bearingDeg(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLon = toRad(lon2 - lon1);
    const y = Math.sin(dLon) * Math.cos(toRad(lat2));
    const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
        Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
    let brng = Math.atan2(y, x) * (180 / Math.PI);
    if (brng < 0) brng += 360;
    return brng;
}

/** Diferencia angular mínima (0-180) */
function angularDiffDeg(a: number, b: number): number {
    let d = Math.abs(a - b);
    if (d > 180) d = 360 - d;
    return d;
}

/** Peso de fuente para moda ponderada (mayor = mejor) */
function sourceWeight(src: LimitSource | string): number {
    if (src === 'valhalla') return 3;
    if (src === 'osm_explicit' || src === 'osm_zone') return 2;
    if (src === 'heuristic') return 1;
    return 0;
}

export interface TrajectoryPoint {
    idx: number;
    lat: number;
    lon: number;
    timestamp: Date;
    speed: number;
    wayId: number | null;
    roadClass: string | null;
    effectiveCanonical: {
        speedLimit: number;
        source: LimitSource | string;
        ruleApplied: string;
    };
}

export interface Corridor {
    id: string;
    startIdx: number;
    endIdx: number;
    distanceM: number;
    durationS: number;
    dominantSpeedLimit: number;
    dominantSource: LimitSource | string;
    pointIndices: number[];
}

export interface CorridorInfo {
    corridorId: string;
    corridorDominantLimit: number;
    corridorDominantSource: LimitSource | string;
    corridorConflict: boolean;
}

/**
 * Construye corredores a partir de la trayectoria.
 * O(n) sobre puntos.
 */
export function buildCorridors(points: TrajectoryPoint[]): Corridor[] {
    if (points.length === 0) return [];

    const corridors: Corridor[] = [];
    let corridorStart = 0;
    let corridorPoints: number[] = [0];
    let distanceM = 0;
    let lastLat = points[0].lat;
    let lastLon = points[0].lon;
    let lastHeading: number | null = null;

    const haversineM = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
        const R = 6371000; // m
        const toRad = (deg: number) => (deg * Math.PI) / 180;
        const dLat = toRad(lat2 - lat1);
        const dLon = toRad(lon2 - lon1);
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    };

    const meetsPersistence = (dist: number, startIdx: number, endIdx: number): boolean => {
        const durationS = (points[endIdx].timestamp.getTime() - points[startIdx].timestamp.getTime()) / 1000;
        return dist >= MIN_CORRIDOR_DISTANCE_M || durationS >= MIN_CORRIDOR_TIME_S;
    };

    const flushCorridor = (endIdx: number) => {
        if (corridorPoints.length === 0) return;
        const dist = distanceM;
        const startIdx = corridorPoints[0];
        const endIdxActual = corridorPoints[corridorPoints.length - 1];
        if (meetsPersistence(dist, startIdx, endIdxActual)) {
            const durationS = (points[endIdxActual].timestamp.getTime() - points[startIdx].timestamp.getTime()) / 1000;
            const limitsWithSource = corridorPoints
                .map((i) => ({
                    limit: points[i].effectiveCanonical.speedLimit,
                    source: points[i].effectiveCanonical.source
                }))
                .filter((x) => x.limit > 0);
            const weighted = new Map<number, number>();
            for (const { limit, source } of limitsWithSource) {
                const w = sourceWeight(source);
                weighted.set(limit, (weighted.get(limit) ?? 0) + w);
            }
            let maxWeight = 0;
            let dominantLimit = 0;
            let dominantSource: LimitSource | string = 'default';
            for (const [limit, w] of weighted) {
                if (w > maxWeight) {
                    maxWeight = w;
                    dominantLimit = limit;
                    dominantSource = limitsWithSource.find((x) => x.limit === limit)?.source ?? 'default';
                }
            }
            if (dominantLimit === 0 && limitsWithSource.length > 0) {
                const mode = limitsWithSource.reduce((acc, x) => {
                    acc.set(x.limit, (acc.get(x.limit) ?? 0) + 1);
                    return acc;
                }, new Map<number, number>());
                let maxCount = 0;
                for (const [limit, count] of mode) {
                    if (count > maxCount) {
                        maxCount = count;
                        dominantLimit = limit;
                        dominantSource = limitsWithSource.find((x) => x.limit === limit)?.source ?? 'default';
                    }
                }
            }
            corridors.push({
                id: `corridor_${startIdx}_${endIdxActual}`,
                startIdx,
                endIdx: endIdxActual,
                distanceM: Math.round(dist * 10) / 10,
                durationS: Math.round(durationS * 10) / 10,
                dominantSpeedLimit: dominantLimit,
                dominantSource,
                pointIndices: [...corridorPoints]
            });
        }
    };

    for (let i = 1; i < points.length; i++) {
        const prev = points[i - 1];
        const curr = points[i];
        const d = haversineM(lastLat, lastLon, curr.lat, curr.lon);
        const h = bearingDeg(lastLat, lastLon, curr.lat, curr.lon);

        const wayOk = wayIdCompatible(prev.wayId, curr.wayId, prev.roadClass, curr.roadClass);
        const headingOk = lastHeading == null || angularDiffDeg(lastHeading, h) <= HEADING_TOLERANCE_DEG;

        if (wayOk && headingOk) {
            corridorPoints.push(i);
            distanceM += d;
        } else {
            flushCorridor(i - 1);
            corridorStart = i;
            corridorPoints = [i];
            distanceM = 0;
        }

        lastLat = curr.lat;
        lastLon = curr.lon;
        lastHeading = h;
    }

    flushCorridor(points.length - 1);

    return corridors;
}

/**
 * Asigna información de corredor a cada punto y detecta conflictos.
 * corridorConflict = true cuando: punto limit < corridor dominant (≥30 km/h), speed > 60, corredor con persistencia.
 */
export function assignCorridorToPoints(
    points: TrajectoryPoint[],
    corridors: Corridor[]
): Map<number, CorridorInfo> {
    const result = new Map<number, CorridorInfo>();

    const idxToCorridor = new Map<number, Corridor>();
    for (const c of corridors) {
        for (const idx of c.pointIndices) {
            idxToCorridor.set(idx, c);
        }
    }

    for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        const corridor = idxToCorridor.get(i);
        if (!corridor || corridor.dominantSpeedLimit <= 0) {
            result.set(i, {
                corridorId: '',
                corridorDominantLimit: 0,
                corridorDominantSource: 'default',
                corridorConflict: false
            });
            continue;
        }

        const pointLimit = pt.effectiveCanonical.speedLimit;
        const corridorLimit = corridor.dominantSpeedLimit;
        const diff = corridorLimit - pointLimit;
        const speedHigh = pt.speed >= SPEED_FOR_MAIN_ROAD_KMH;
        const conflict = diff >= CONFLICT_THRESHOLD_KMH && speedHigh && pointLimit > 0;

        result.set(i, {
            corridorId: corridor.id,
            corridorDominantLimit: corridorLimit,
            corridorDominantSource: corridor.dominantSource,
            corridorConflict: conflict
        });
    }

    return result;
}
