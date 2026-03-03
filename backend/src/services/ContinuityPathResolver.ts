/**
 * Continuity Path Resolver — Speed Engine v3.1 (unified)
 * Resuelve la secuencia óptima de candidatos por continuidad global (Viterbi).
 * Penaliza saltos erráticos entre vías paralelas (motorway ↔ residential).
 * SIEMPRE es el resolver único; no hay modo alternativo.
 */

import type { SegmentCandidate, LimitRule, LimitSource } from '../types/speedLimit';
import { candidateCost } from './SegmentConsistencyResolver';
import { isLowRoadClass, isHighRoadClass } from '../config/valhallaRoadClassMap';

/** Ventana para Viterbi (puntos) */
export const VITERBI_WINDOW = 80;
/** Stride entre ventanas (solapamiento) */
export const VITERBI_STRIDE = 25;

/** Puntos para rolling median de velocidad sostenida (~30 s a 1 Hz) */
const ROLLING_MEDIAN_POINTS = 30;

/** Entrada por punto: candidatos y velocidad observada */
export interface PointCandidatesInput {
    speed: number;
    candidates: SegmentCandidate[];
}

/** Metadata de auditoría por punto */
export interface ViterbiPointAudit {
    emissionCost: number;
    transitionCost: number;
    windowId: string;
}

/** Resultado de resolución por punto */
export interface ResolvedPoint {
    candidate: SegmentCandidate;
    source: LimitSource;
    ruleApplied: LimitRule;
    speedLimit: number;
    roadType: string;
    /** Metadata para auditoría y confirmationStatus */
    audit?: ViterbiPointAudit;
}

function median(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
        ? (sorted[mid - 1]! + sorted[mid]!) / 2
        : sorted[mid]!;
}

/** Rolling median de velocidad sostenida para punto idx */
function rollingMedianSpeed(points: PointCandidatesInput[], idx: number): number {
    const start = Math.max(0, idx - ROLLING_MEDIAN_POINTS);
    const end = idx + 1;
    const speeds = points.slice(start, end).map((p) => p.speed).filter((s) => Number.isFinite(s) && s >= 0);
    return median(speeds);
}

/** Coste de transición entre candidatos. Penaliza oscilaciones 90→30→90. */
function transitionCost(
    prevPrev: SegmentCandidate | null,
    prev: SegmentCandidate,
    curr: SegmentCandidate
): number {
    const prevWay = prev.wayId ?? null;
    const currWay = curr.wayId ?? null;
    const prevRc = prev.roadClass ?? '';
    const currRc = curr.roadClass ?? '';

    if (prevWay === currWay && prevWay != null) {
        // Oscilación: prevPrev y prev ambos altos, curr bajo
        if (prevPrev != null) {
            const prevPrevHigh = prevPrev.speedLimit >= 70;
            const prevHigh = prev.speedLimit >= 70;
            const currLow = curr.speedLimit <= 40;
            if (prevPrevHigh && prevHigh && currLow) return 40;
        }
        return 0;
    }
    if (prevRc === currRc && prevRc) return 2;

    const prevHigh = isHighRoadClass(prevRc);
    const prevLow = isLowRoadClass(prevRc);
    const currHigh = isHighRoadClass(currRc);
    const currLow = isLowRoadClass(currRc);

    if (prevHigh && currHigh) return 5;
    if (prevLow && currLow) return 5;
    if (prevHigh && currLow) return 80;
    if (prevLow && currHigh) return 80;
    return 15;
}

/** Coste de emisión: penaliza límite incoherente con velocidad sostenida; premia tags explícitos. */
function emissionCost(
    c: SegmentCandidate,
    speed: number,
    rollingMedian: number
): number {
    let cost = candidateCost(c);

    // Penalizar incoherencia física: velocidad sostenida alta vs límite residencial bajo
    if (rollingMedian >= 70 && c.speedLimit <= 30 && (c.source === 'valhalla_edge' || c.source === 'valhalla_way')) {
        cost += 80;
    }
    if (rollingMedian >= 70 && c.speedLimit <= 50 && isLowRoadClass(c.roadClass)) {
        cost += 40;
    }

    // Fallback si no hay rolling median: usar speed puntual
    if (rollingMedian < 10 && speed >= 70 && c.speedLimit <= 30 && (c.source === 'valhalla_edge' || c.source === 'valhalla_way')) {
        cost += 60;
    }
    if (rollingMedian < 10 && speed >= 70 && c.speedLimit <= 50 && isLowRoadClass(c.roadClass)) {
        cost += 40;
    }

    // Preferir tags explícitos OSM vs defaults/heurísticos
    if (c.rawOsmTags?.maxspeed != null && typeof c.rawOsmTags.maxspeed === 'number' && c.rawOsmTags.maxspeed > 0) {
        cost = Math.max(0, cost - 10);
    }

    return cost;
}

/** Resultado interno de Viterbi: path + costes por punto */
interface ViterbiWindowResult {
    path: number[];
    emissionCosts: number[];
    transitionCosts: number[];
}

/** Viterbi en una ventana: devuelve camino óptimo y costes para auditoría */
function viterbiWindow(
    points: PointCandidatesInput[],
    windowStart: number,
    windowEnd: number
): ViterbiWindowResult {
    const n = windowEnd - windowStart;
    const emissionCosts: number[] = new Array(n).fill(0);
    const transitionCosts: number[] = new Array(n).fill(0);

    if (n === 0) return { path: [], emissionCosts, transitionCosts };

    const bestPath: number[] = new Array(n);
    const path: number[][] = [];
    const dp: number[][] = [];

    for (let i = 0; i < n; i++) {
        const pt = points[windowStart + i]!;
        const k = pt.candidates.length;
        const rollingMed = rollingMedianSpeed(points, windowStart + i);

        if (k === 0) {
            bestPath[i] = 0;
            dp[i] = [Infinity];
            path[i] = [0];
            continue;
        }

        dp[i] = new Array(k).fill(Infinity);
        path[i] = new Array(k).fill(-1);

        for (let j = 0; j < k; j++) {
            const cand = pt.candidates[j];
            if (!cand) continue;
            const emit = emissionCost(cand, pt.speed, rollingMed);
            if (i === 0) {
                dp[i]![j] = emit;
            } else {
                let minPrev = Infinity;
                let bestPrev = 0;
                const prevPt = points[windowStart + i - 1]!;
                const prevPrevPt = i >= 2 ? points[windowStart + i - 2]! : null;

                if (prevPt.candidates.length === 0) {
                    dp[i]!.fill(Infinity);
                    path[i]!.fill(0);
                } else for (let pj = 0; pj < prevPt.candidates.length; pj++) {
                    const prevCand = prevPt.candidates[pj]!;
                    const currCand = pt.candidates[j]!;
                    const prevPrevCand =
                        prevPrevPt != null && path[i - 1]![pj]! >= 0
                            ? prevPrevPt.candidates[path[i - 1]![pj]!] ?? null
                            : null;
                    const trans = transitionCost(prevPrevCand, prevCand, currCand);
                    const total = dp[i - 1]![pj]! + trans + emit;
                    if (total < minPrev) {
                        minPrev = total;
                        bestPrev = pj;
                    }
                }
                dp[i]![j] = minPrev;
                path[i]![j] = bestPrev;
            }
        }
    }

    let lastBest = 0;
    let minLast = Infinity;
    for (let j = 0; j < (dp[n - 1]?.length ?? 0); j++) {
        if ((dp[n - 1]![j] ?? Infinity) < minLast) {
            minLast = dp[n - 1]![j] ?? Infinity;
            lastBest = j;
        }
    }

    bestPath[n - 1] = lastBest;
    for (let i = n - 2; i >= 0; i--) {
        const nextPath = path[i + 1];
        const nextIdx = bestPath[i + 1] ?? 0;
        bestPath[i] = (nextPath && nextPath[nextIdx] != null && nextPath[nextIdx]! >= 0) ? nextPath[nextIdx]! : 0;
    }

    // Calcular costes de auditoría a partir del path final
    for (let i = 0; i < n; i++) {
        const pt = points[windowStart + i]!;
        const candIdx = bestPath[i] ?? 0;
        const cand = pt.candidates[candIdx];
        if (!cand) {
            emissionCosts[i] = 0;
            if (i > 0) transitionCosts[i] = 0;
            continue;
        }
        const rollingMed = rollingMedianSpeed(points, windowStart + i);
        emissionCosts[i] = emissionCost(cand, pt.speed, rollingMed);

        if (i > 0) {
            const prevPt = points[windowStart + i - 1]!;
            const prevCandIdx = bestPath[i - 1] ?? 0;
            const prevPrevPt = i >= 2 ? points[windowStart + i - 2]! : null;
            const prevPrevCand =
                prevPrevPt != null
                    ? prevPrevPt.candidates[bestPath[i - 2] ?? 0] ?? null
                    : null;
            const prevCand = prevPt.candidates[prevCandIdx] ?? null;
            const currCand = pt.candidates[candIdx] ?? null;
            transitionCosts[i] = prevCand && currCand ? transitionCost(prevPrevCand, prevCand, currCand) : 0;
        }
    }

    return { path: bestPath, emissionCosts, transitionCosts };
}

/** Margen para considerar punto "central" en ventana (evitar bordes) */
const CENTRAL_MARGIN = 20;

/** Resuelve la secuencia óptima de candidatos por continuidad global */
export function resolveByContinuity(points: PointCandidatesInput[]): ResolvedPoint[] {
    const result: ResolvedPoint[] = new Array(points.length);
    const windowResults: Array<{
        start: number;
        end: number;
        path: number[];
        emissionCosts: number[];
        transitionCosts: number[];
        windowId: string;
    }> = [];

    for (let start = 0; start < points.length; start += VITERBI_STRIDE) {
        const end = Math.min(start + VITERBI_WINDOW, points.length);
        if (end <= start) continue;
        const windowId = `w${start}_${end}`;
        const { path, emissionCosts, transitionCosts } = viterbiWindow(points, start, end);
        windowResults.push({
            start,
            end,
            path,
            emissionCosts,
            transitionCosts,
            windowId
        });
    }

    for (let idx = 0; idx < points.length; idx++) {
        const pt = points[idx]!;
        if (pt.candidates.length === 0) {
            result[idx] = {
                candidate: {
                    source: 'osm_spatial',
                    speedLimit: 0,
                    roadType: 'URBANA_2_CARRILES',
                    matchDistance: 999,
                    ruleApplied: 'NO_EVIDENCE'
                },
                source: 'default',
                ruleApplied: 'NO_EVIDENCE',
                speedLimit: 0,
                roadType: 'URBANA_2_CARRILES',
                audit: { emissionCost: 0, transitionCost: 0, windowId: '' }
            };
            continue;
        }

        let best: SegmentCandidate;
        let bestWindow: (typeof windowResults)[0] | null = null;
        let bestDistToCenter = Infinity;

        for (const w of windowResults) {
            if (idx < w.start || idx >= w.end) continue;
            if (idx < w.start + CENTRAL_MARGIN || idx >= w.end - CENTRAL_MARGIN) continue;
            const center = w.start + Math.floor((w.end - w.start) / 2);
            const d = Math.abs(idx - center);
            if (d < bestDistToCenter) {
                bestDistToCenter = d;
                bestWindow = w;
            }
        }

        if (bestWindow != null) {
            const localI = idx - bestWindow.start;
            const candIdx = bestWindow.path[localI] ?? 0;
            best = pt.candidates[candIdx] ?? pt.candidates.reduce((a, b) => (candidateCost(a) <= candidateCost(b) ? a : b));
        } else {
            best = pt.candidates.reduce((a, b) => (candidateCost(a) <= candidateCost(b) ? a : b));
        }

        const source: LimitSource =
            best.source === 'valhalla_edge'
                ? (best.ruleApplied === 'VALHALLA_NO_SPEEDLIMIT_TAG' || best.ruleApplied === 'TRUCK_ONLY_DGT' ? 'default_by_roadClass' : 'valhalla')
                : best.source === 'valhalla_way'
                  ? 'osm_explicit'
                  : best.source === 'osm_spatial'
                    ? 'osm_explicit'
                    : 'default';

        const audit: ViterbiPointAudit | undefined =
            bestWindow != null
                ? {
                      emissionCost: bestWindow.emissionCosts[idx - bestWindow.start] ?? 0,
                      transitionCost: bestWindow.transitionCosts[idx - bestWindow.start] ?? 0,
                      windowId: bestWindow.windowId
                  }
                : undefined;

        result[idx] = {
            candidate: best,
            source,
            ruleApplied: best.ruleApplied,
            speedLimit: best.speedLimit,
            roadType: best.roadType,
            audit
        };
    }

    return result;
}
