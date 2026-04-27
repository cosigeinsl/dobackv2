/**
 * Servicio de map-matching con Valhalla.
 * Obtiene speed_limit y way_id por punto GPS usando trace_attributes.
 * docs/valhalla-setup.md
 */

import { createLogger } from '../utils/logger';
import { config } from '../config/env';

const logger = createLogger('MapMatching');

export interface TracePointResult {
    speedLimit: number | null;
    wayId: number | null;
    /** Para auditoría: clase de vía del edge Valhalla */
    roadClass?: string | null;
    /** Para auditoría: distancia del punto al edge (metros) */
    matchDistance?: number | null;
    /** matched | interpolated | extrapolated - extrapolated = baja confianza */
    matchType?: string | null;
}

export interface TraceAttributesResult {
    results: TracePointResult[] | null;
    valhallaFailed?: boolean;
    errorStatus?: number;
    errorBody?: string;
    errorPayload?: object;
}

const CHUNK_SIZE = 500;
const OVERLAP = 30;
const REQUEST_TIMEOUT_MS = 30_000;

function isValidCoord(lat: number, lon: number): boolean {
    return (
        Number.isFinite(lat) && Number.isFinite(lon) &&
        lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180
    );
}

/** Sanitiza puntos para Valhalla: reemplaza coordenadas inválidas (evita 400) */
function sanitizePoints(points: Array<{ lat: number; lon: number }>): Array<{ lat: number; lon: number }> {
    if (points.length < 2) return points;
    const out: Array<{ lat: number; lon: number }> = [];
    let lastValid = points.find((p) => isValidCoord(p.lat, p.lon)) ?? { lat: 40.4, lon: -3.7 };
    for (const p of points) {
        if (isValidCoord(p.lat, p.lon)) {
            lastValid = p;
            out.push(p);
        } else {
            out.push({ ...lastValid });
        }
    }
    return out;
}

/** Chunk con solape: [0-500], [470-970], [940-1440], ... */
interface ChunkSpec {
    startIdx: number;
    endIdx: number;
    points: Array<{ lat: number; lon: number }>;
}

/** Tipo raw de edge Valhalla para debug */
type ValhallaEdge = {
    speed_limit?: number;
    speed?: number;
    way_id?: number;
    id?: number;
    road_class?: string;
    [k: string]: unknown;
};

function buildChunks(points: Array<{ lat: number; lon: number }>): ChunkSpec[] {
    const chunks: ChunkSpec[] = [];
    const step = CHUNK_SIZE - OVERLAP;
    for (let start = 0; start < points.length; start += step) {
        const end = Math.min(start + CHUNK_SIZE, points.length) - 1;
        if (start > end) break;
        chunks.push({
            startIdx: start,
            endIdx: end,
            points: points.slice(start, end + 1)
        });
        if (end >= points.length - 1) break;
    }
    return chunks;
}

async function fetchWithRetry(url: string, options: RequestInit, maxRetries = 2): Promise<Response> {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const response = await fetch(url, options);
            if (response.ok || (response.status >= 400 && response.status < 500)) {
                return response; // Don't retry 4xx (client errors)
            }
            if (attempt < maxRetries) {
                await new Promise((r) => setTimeout(r, 1000));
                continue;
            }
            return response;
        } catch (error) {
            if (attempt >= maxRetries) throw error;
            await new Promise((r) => setTimeout(r, 1000));
        }
    }
    throw new Error('fetchWithRetry: unreachable');
}

async function fetchChunk(
    chunk: ChunkSpec,
    url: string
): Promise<{ chunk: ChunkSpec; edges: ValhallaEdge[]; matchedPoints: Array<{ edge_index?: number; distance_from_trace_point?: number; type?: string }> } | null> {
    const body = {
        shape: chunk.points.map((p) => ({ lat: p.lat, lon: p.lon })),
        costing: 'auto',
        shape_match: 'map_snap',
        gps_accuracy: 5,
        search_radius: 25,
        filters: {
            attributes: [
                'edge.speed_limit',
                'edge.way_id',
                'edge.road_class',
                'edge.speed',
                'edge.name',
                'edge.use',
                'matched.edge_index',
                'matched.distance_from_trace_point',
                'matched.type'
            ],
            action: 'include'
        }
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
        const res = await fetchWithRetry(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: controller.signal
        });
        clearTimeout(timeout);

        if (!res.ok) {
            const errorBody = await res.text();
            const errPreview = errorBody.slice(0, 500);
            logger.warn('Valhalla trace_attributes chunk error', {
                status: res.status,
                errorBody: errPreview,
                pointsCount: chunk.points.length,
                firstPoint: chunk.points[0],
                lastPoint: chunk.points[chunk.points.length - 1]
            });
            return null;
        }

        const data = (await res.json()) as {
            edges?: ValhallaEdge[];
            matched_points?: Array<{ edge_index?: number; distance_from_trace_point?: number; type?: string }>;
        };
        const edges = data.edges ?? [];
        const matchedPoints = data.matched_points ?? [];
        if (matchedPoints.length === 0) return null;
        return { chunk, edges, matchedPoints };
    } catch (err) {
        clearTimeout(timeout);
        throw err;
    }
}

function pickBestChunkForIndex(
    i: number,
    chunks: ChunkSpec[],
    chunkResults: Map<number, { edges: ValhallaEdge[]; matchedPoints: Array<{ edge_index?: number; distance_from_trace_point?: number; type?: string }> }>
): ChunkSpec | null {
    const candidates = chunks.filter((c) => i >= c.startIdx && i <= c.endIdx && chunkResults.has(c.startIdx));
    if (candidates.length === 0) return null;
    if (candidates.length === 1) return candidates[0];

    let best: ChunkSpec | null = null;
    let bestScore = -1;
    for (const c of candidates) {
        const localIdx = i - c.startIdx;
        const chunkSize = c.endIdx - c.startIdx + 1;
        const centeredness = 1 - Math.abs((localIdx / Math.max(1, chunkSize - 1)) - 0.5) * 2;
        const res = chunkResults.get(c.startIdx);
        const mp = res?.matchedPoints[localIdx];
        const dist = (mp?.distance_from_trace_point ?? 999) as number;
        const extrapolated = (mp as { type?: string })?.type === 'extrapolated' ? 1 : 0;
        const score = centeredness * 10 - dist - extrapolated * 5;
        if (score > bestScore) {
            bestScore = score;
            best = c;
        }
    }
    return best;
}

/**
 * Llama a Valhalla trace_attributes con chunking y solape.
 * Chunks: [0-500], [470-970], [940-1440], ... para evitar bordes extrapolated.
 * Si Valhalla falla (400, 500, etc.), devuelve valhallaFailed=true.
 */
export async function getTraceAttributes(
    points: Array<{ lat: number; lon: number }>
): Promise<TraceAttributesResult> {
    if (!config.valhalla.enabled || points.length < 2) {
        return { results: null };
    }

    const sanitized = sanitizePoints(points);
    const invalidCount = points.filter((p, i) => !isValidCoord(p.lat, p.lon)).length;
    if (invalidCount > 0) {
        logger.debug('Valhalla: puntos con coordenadas inválidas reemplazados', { invalidCount, total: points.length });
    }
    const chunks = buildChunks(sanitized);
    const url = `${config.valhalla.url}/trace_attributes`;

    if (config.valhalla.debug) {
        logger.info('[DEBUG_VALHALLA] Request (chunked)', { chunks: chunks.length, pointsCount: points.length });
    }

    const chunkResults = new Map<number, { edges: ValhallaEdge[]; matchedPoints: Array<{ edge_index?: number; distance_from_trace_point?: number; type?: string }> }>();
    let anyFailed = false;

    const globalAbort = AbortSignal.timeout(120_000);
    const settled = await Promise.allSettled(
        chunks.map((chunk) =>
            globalAbort.aborted
                ? Promise.reject(new Error('Global timeout exceeded'))
                : fetchChunk(chunk, url)
        )
    );

    for (let i = 0; i < settled.length; i++) {
        const result = settled[i];
        if (result.status === 'fulfilled' && result.value) {
            const res = result.value;
            chunkResults.set(res.chunk.startIdx, { edges: res.edges, matchedPoints: res.matchedPoints });
        } else {
            anyFailed = true;
            if (result.status === 'rejected') {
                logger.warn('Valhalla chunk rejected', { chunkIndex: i, reason: String(result.reason) });
            }
        }
    }

    if (chunkResults.size === 0) {
        return { results: null, valhallaFailed: true, errorBody: 'All chunks failed' };
    }

    const results: TracePointResult[] = new Array(points.length);
    for (let i = 0; i < points.length; i++) {
        const best = pickBestChunkForIndex(i, chunks, chunkResults);
        if (!best) {
            results[i] = { speedLimit: null, wayId: null, roadClass: null, matchDistance: null, matchType: null };
            continue;
        }
        const res = chunkResults.get(best.startIdx);
        if (!res) {
            results[i] = { speedLimit: null, wayId: null, roadClass: null, matchDistance: null, matchType: null };
            continue;
        }
        const localIdx = i - best.startIdx;
        const mp = res.matchedPoints[localIdx];
        const edgeIdx = mp?.edge_index;
        if (edgeIdx != null && res.edges[edgeIdx]) {
            const edge = res.edges[edgeIdx];
            results[i] = {
                speedLimit: edge.speed_limit ?? null,
                wayId: edge.way_id ?? null,
                roadClass: (edge.road_class as string) ?? null,
                matchDistance: (mp?.distance_from_trace_point as number) ?? null,
                matchType: (mp as { type?: string })?.type ?? null
            };
        } else {
            results[i] = { speedLimit: null, wayId: null, roadClass: null, matchDistance: null, matchType: null };
        }
    }

    const withLimit = results.filter((r) => r.speedLimit != null && r.speedLimit > 0).length;
    logger.debug('Valhalla trace_attributes (chunked)', { points: points.length, chunks: chunks.length, withLimit });

    if (config.valhalla.debug && results.length > 0) {
        const sample = results.slice(0, 5).map((r, i) => ({
            idx: i,
            wayId: r.wayId,
            speed_limit: r.speedLimit,
            matchDistance: r.matchDistance,
            matchType: r.matchType,
            limitSource: r.speedLimit != null && r.speedLimit > 0 ? 'VALHALLA_SPEED_LIMIT' : 'MISSING_OR_ZERO'
        }));
        logger.info('[DEBUG_VALHALLA] Response sample', { withLimit, sample });
    }

    return {
        results,
        valhallaFailed: anyFailed && chunkResults.size < chunks.length
    };
}

/**
 * Comprueba si Valhalla está disponible.
 */
export async function isValhallaAvailable(): Promise<boolean> {
    if (!config.valhalla.enabled) return false;
    try {
        const res = await fetch(`${config.valhalla.url}/status`, { signal: AbortSignal.timeout(2000) });
        return res.ok;
    } catch {
        return false;
    }
}
