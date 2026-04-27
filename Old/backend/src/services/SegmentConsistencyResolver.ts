/**
 * Segment Consistency Resolver — Speed Engine v3.0
 * Resuelve conflictos wayId vs espacial usando evidencia geométrica y consistencia temporal.
 * Módulo puro (sin I/O), opera en memoria sobre arrays precargados.
 */

import type {
    SegmentCandidate,
    WindowConsistency,
    ConsistencyDecision,
    LimitRule
} from '../types/speedLimit';

/** Ventana temporal: ±20 puntos (~20 s a 1 Hz) */
export const WINDOW_SIZE = 20;

/** Ratio mínimo para considerar corredor dominante (70%) */
export const DOMINANT_RATIO_THRESHOLD = 0.7;

/** Mediana de matchDistance máxima para aplicar override (30 m, alineado con matchQuality.acceptable) */
export const MEDIAN_MATCH_DISTANCE_THRESHOLD_M = 30;

/** Coste por candidato para scoring unificado (Fase 1: valhalla_edge). Menor = mejor. */
export function candidateCost(c: SegmentCandidate | null | undefined): number {
    if (c == null) return 999;
    let cost = c.matchDistance ?? 999;
    if (c.matchType === 'extrapolated') cost += 100;
    else if (c.matchType === 'interpolated') cost += 15;
    return cost;
}

function median(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
        ? (sorted[mid - 1] + sorted[mid]) / 2
        : sorted[mid];
}

function modeSpeedLimit(candidates: SegmentCandidate[]): { limit: number; count: number } {
    const counts = new Map<number, number>();
    for (const c of candidates) {
        counts.set(c.speedLimit, (counts.get(c.speedLimit) ?? 0) + 1);
    }
    let maxCount = 0;
    let dominantLimit = 0;
    for (const [limit, count] of counts) {
        if (count > maxCount) {
            maxCount = count;
            dominantLimit = limit;
        }
    }
    return { limit: dominantLimit, count: maxCount };
}

function modeWayId(candidates: SegmentCandidate[]): number | null {
    const valid = candidates
        .map((c) => c.wayId)
        .filter((w): w is number => w != null && typeof w === 'number');
    if (valid.length === 0) return null;
    const counts = new Map<number, number>();
    for (const w of valid) {
        counts.set(w, (counts.get(w) ?? 0) + 1);
    }
    let maxCount = 0;
    let dominant = valid[0];
    for (const [w, count] of counts) {
        if (count > maxCount) {
            maxCount = count;
            dominant = w;
        }
    }
    return dominant;
}

function modeRoadClass(candidates: SegmentCandidate[]): string | null {
    const valid = candidates
        .map((c) => c.roadClass)
        .filter((r): r is string => r != null && r !== '');
    if (valid.length === 0) return null;
    const counts = new Map<string, number>();
    for (const r of valid) {
        counts.set(r, (counts.get(r) ?? 0) + 1);
    }
    let maxCount = 0;
    let dominant = valid[0];
    for (const [r, count] of counts) {
        if (count > maxCount) {
            maxCount = count;
            dominant = r;
        }
    }
    return dominant;
}

/**
 * Computa la consistencia del corredor en la ventana temporal.
 */
export function computeWindowConsistency(window: SegmentCandidate[]): WindowConsistency {
    if (window.length === 0) {
        return {
            dominantSpeedLimit: 0,
            dominantWayId: null,
            dominantRoadClass: null,
            dominantRatio: 0,
            medianMatchDistance: 0,
            pointCount: 0,
            hasConflict: false
        };
    }

    const { limit: dominantSpeedLimit, count: dominantCount } = modeSpeedLimit(window);
    const dominantRatio = dominantCount / window.length;
    const dominantCandidates = window.filter((c) => c.speedLimit === dominantSpeedLimit);
    const matchDistances = dominantCandidates
        .map((c) => c.matchDistance)
        .filter((d) => Number.isFinite(d));
    const medianMatchDistance = median(matchDistances);
    const uniqueLimits = new Set(window.map((c) => c.speedLimit));
    const hasConflict = uniqueLimits.size >= 2;

    return {
        dominantSpeedLimit,
        dominantWayId: modeWayId(window),
        dominantRoadClass: modeRoadClass(window),
        dominantRatio,
        medianMatchDistance,
        pointCount: window.length,
        hasConflict
    };
}

/**
 * Resuelve el límite por consistencia de segmento.
 * Si hay corredor dominante y el candidato natural es outlier, aplica override.
 */
export function resolveByConsistency(
    candidates: SegmentCandidate[],
    window: SegmentCandidate[]
): ConsistencyDecision {
    const windowConsistency = computeWindowConsistency(window);

    if (candidates.length === 0) {
        return {
            resolvedCandidate: {
                source: 'osm_spatial',
                speedLimit: 0,
                roadType: 'URBANA_2_CARRILES',
                matchDistance: 999,
                ruleApplied: 'NO_EVIDENCE' as LimitRule
            },
            overrideApplied: false,
            windowConsistency,
            candidatesConsidered: []
        };
    }

    if (candidates.length === 1) {
        return {
            resolvedCandidate: candidates[0],
            overrideApplied: false,
            windowConsistency,
            candidatesConsidered: candidates
        };
    }

    const naturalCandidate = candidates.reduce((best, c) =>
        candidateCost(c) < candidateCost(best) ? c : best
    );

    if (naturalCandidate.speedLimit === windowConsistency.dominantSpeedLimit) {
        return {
            resolvedCandidate: naturalCandidate,
            overrideApplied: false,
            windowConsistency,
            candidatesConsidered: candidates
        };
    }

    const spatialCandidates = candidates.filter((c) => c.source === 'osm_spatial');
    const dominantInSpatial = spatialCandidates.find(
        (c) => c.speedLimit === windowConsistency.dominantSpeedLimit
    );

    const dominantCloser = dominantInSpatial != null && candidateCost(dominantInSpatial) < candidateCost(naturalCandidate);
    const wayIdOutlier = (naturalCandidate.source === 'valhalla_way' || naturalCandidate.source === 'valhalla_edge') &&
        dominantInSpatial != null &&
        dominantInSpatial.matchDistance < 50;
    const canOverride =
        windowConsistency.dominantRatio >= DOMINANT_RATIO_THRESHOLD &&
        windowConsistency.medianMatchDistance <= MEDIAN_MATCH_DISTANCE_THRESHOLD_M &&
        dominantInSpatial != null &&
        (dominantCloser || wayIdOutlier);

    if (canOverride) {
        return {
            resolvedCandidate: dominantInSpatial,
            overrideApplied: true,
            overrideReason: 'SEGMENT_DOMINANCE_OVERRIDE',
            windowConsistency,
            candidatesConsidered: candidates
        };
    }

    return {
        resolvedCandidate: naturalCandidate,
        overrideApplied: false,
        windowConsistency,
        candidatesConsidered: candidates
    };
}
