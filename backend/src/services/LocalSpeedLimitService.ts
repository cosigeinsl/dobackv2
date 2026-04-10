/**
 * Servicio de límites de velocidad para camiones sin APIs externas.
 * 1. Consulta road_speed_limits (datos OSM Madrid)
 * 2. Si no hay match, usa heurística por velocidad observada
 */

import { Prisma } from '@prisma/client';
import { createLogger } from '../utils/logger';
import { prisma } from '../lib/prisma';
import {
    CAMION_SPEED_LIMITS,
    getSpeedLimitForRoadType,
    type RoadTypeCode
} from '../config/speedLimits';
import { config } from '../config/env';
import type { SpatialCandidate } from '../types/speedLimit';

const logger = createLogger('LocalSpeedLimit');

export interface SpeedLimitResult {
    lat: number;
    lon: number;
    speedLimit: number;
    roadType: string;
    source: 'osm' | 'heuristic' | 'default';
    timestamp: Date;
    /** Tags OSM crudos para auditoría (solo cuando source=osm) */
    rawOsmTags?: { maxspeed?: number | null; road_type?: string | null; highway?: string | null; zone_maxspeed?: string | null };
}

/** Radio primario: vía más cercana al punto (plan Speed Limit Auditable System) */
const SEARCH_RADIUS_PRIMARY_M = 50;
/** Radio secundario: si no hay match en primario, ampliar (evita perder autovías con geometría alejada) */
const SEARCH_RADIUS_SECONDARY_M = 150;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas (plan Speed Limit Auditable System)
const NULL_CACHE_TTL_MS = 5 * 60 * 1000; // 5 min para wayIds no encontrados (evita N consultas por sesión)
const BATCH_WAY_IDS_CHUNK_SIZE = 500;
const cache = new Map<string, { result: SpeedLimitResult; ts: number }>();
const osmOnlyCache = new Map<string, { result: SpeedLimitResult | null; ts: number }>(); // OSM-only: null = no match
const top3SpatialCache = new Map<string, { result: SpatialCandidate[]; ts: number }>(); // Speed Engine v3.0: top3 con dist_m
const nullWayIdCache = new Map<number, number>(); // wayId -> timestamp (evitar consultas repetidas)

/**
 * Mapea road_type, highway, zone_maxspeed o maxspeed de OSM a nuestro RoadTypeCode
 * Exportado para tests (plan Speed Limit Auditable System)
 */
export function mapToRoadTypeCode(
    roadType: string | null,
    maxspeed: number,
    highway?: string | null,
    zoneMaxspeed?: string | null
): RoadTypeCode {
    if (zoneMaxspeed === 'ES:urban' || zoneMaxspeed === 'ES:zone30') {
        return 'URBANA_1_CARRIL';
    }
    const rt = (roadType || highway || '').toUpperCase();
    if (rt.includes('AUTOPISTA') || rt.includes('AUTOVIA') || rt.includes('HIGHWAY') || rt === 'MOTORWAY' || rt === 'MOTORWAY_LINK') {
        return 'AUTOPISTA_AUTOVIA';
    }
    if (rt.includes('CONVENCIONAL') || rt.includes('INTERURBAN') || rt === 'PRIMARY' || rt === 'PRIMARY_LINK' || rt === 'TRUNK' || rt === 'TRUNK_LINK') {
        return 'CONVENCIONAL_INTERURBANO';
    }
    if (rt === 'SECONDARY' || rt === 'SECONDARY_LINK') {
        return maxspeed >= 70 ? 'CONVENCIONAL_INTERURBANO' : 'URBANA_2_CARRILES';
    }
    if (rt === 'TERTIARY' || rt === 'TERTIARY_LINK' || rt === 'RESIDENTIAL') {
        return 'URBANA_2_CARRILES';
    }
    if (rt === 'SERVICE' || rt.includes('PLATAFORMA') || rt.includes('LIVING_STREET')) {
        if (maxspeed >= 45 && maxspeed <= 55) return 'URBANA_2_CARRILES';
        if (maxspeed >= 25 && maxspeed <= 35) return 'URBANA_1_CARRIL';
        return 'PLATAFORMA_UNICA';
    }
    if (rt.includes('NO_PAVIMENT') || rt.includes('TRACK') || rt.includes('UNCLASSIFIED')) {
        return 'NO_PAVIMENTADA';
    }
    if (rt.includes('URBANA_1') || rt.includes('1_CARRIL')) {
        return 'URBANA_1_CARRIL';
    }

    // Inferir desde maxspeed
    if (maxspeed >= 90) return 'AUTOPISTA_AUTOVIA';
    if (maxspeed >= 70) return 'CONVENCIONAL_INTERURBANO';
    if (maxspeed >= 45 && maxspeed <= 69) return 'URBANA_2_CARRILES';
    if (maxspeed >= 25 && maxspeed <= 44) return 'URBANA_1_CARRIL';
    if (maxspeed >= 18 && maxspeed <= 24) return 'PLATAFORMA_UNICA';
    if (maxspeed > 0 && maxspeed < 18) return 'PLATAFORMA_UNICA';

    return 'CONVENCIONAL_INTERURBANO';
}

/**
 * Heurística por velocidad observada (fallback sin datos OSM)
 */
function inferRoadTypeFromVelocity(velocidad: number): RoadTypeCode {
    if (velocidad >= 95) return 'AUTOPISTA_AUTOVIA';
    if (velocidad >= 75) return 'CONVENCIONAL_INTERURBANO';
    if (velocidad >= 45) return 'URBANA_2_CARRILES';
    if (velocidad >= 25) return 'URBANA_1_CARRIL';
    if (velocidad >= 15) return 'PLATAFORMA_UNICA';
    return 'NO_PAVIMENTADA';
}

export class LocalSpeedLimitService {
    /**
     * Obtiene límite por OSM way_id (Valhalla edge matched).
     * Usado cuando Valhalla devuelve wayId pero no speed_limit.
     * Si la tabla road_speed_limits no tiene osm_way_id (esquema antiguo), devuelve null.
     */
    async obtenerLimitePorWayId(wayId: number): Promise<SpeedLimitResult | null> {
        const graphVersion = config.valhalla?.osmGraphVersion ?? '2026-02';
        const cacheKey = `${graphVersion}_wayId_${wayId}`;
        const cached = cache.get(cacheKey);
        if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
            return { ...cached.result, source: cached.result.source === 'osm' ? 'osm' : 'heuristic' };
        }
        const nullTs = nullWayIdCache.get(wayId);
        if (nullTs != null && Date.now() - nullTs < NULL_CACHE_TTL_MS) {
            return null;
        }

        try {
            const rows = await prisma.$queryRaw<
                Array<{ maxspeed: number; road_type: string | null; highway?: string | null; zone_maxspeed?: string | null }>
            >`
                SELECT maxspeed, road_type, highway, zone_maxspeed
                FROM road_speed_limits
                WHERE osm_way_id = ${wayId}
                LIMIT 1
            `;
            const row = rows[0];
            if (!row || !row.maxspeed || row.maxspeed <= 0) {
                nullWayIdCache.set(wayId, Date.now());
                return null;
            }

            const maxspeed = Number(row.maxspeed);
            const roadType = mapToRoadTypeCode(row.road_type, maxspeed, row.highway, row.zone_maxspeed);
            const speedLimit = getSpeedLimitForRoadType(roadType);
            const result: SpeedLimitResult = {
                lat: 0,
                lon: 0,
                speedLimit,
                roadType,
                source: 'osm',
                timestamp: new Date(),
                rawOsmTags: {
                    maxspeed,
                    road_type: row.road_type,
                    highway: row.highway ?? undefined,
                    zone_maxspeed: row.zone_maxspeed ?? undefined
                }
            };
            cache.set(cacheKey, { result, ts: Date.now() });
            return result;
        } catch {
            nullWayIdCache.set(wayId, Date.now());
            return null;
        }
    }

    /**
     * Obtiene límite por OSM espacial (road_speed_limits) únicamente.
     * Consulta ST_DWithin 50m, luego 150m. Sin default 50 ni heurística.
     * @returns SpeedLimitResult si hay match, null si no hay evidencia OSM.
     */
    async obtenerLimiteVelocidadOSM(lat: number, lon: number): Promise<SpeedLimitResult | null> {
        const graphVersion = config.valhalla?.osmGraphVersion ?? '2026-02';
        const cacheKey = `${graphVersion}_${lat.toFixed(4)}_${lon.toFixed(4)}_osm`;
        const cached = osmOnlyCache.get(cacheKey);
        if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
            return cached.result;
        }

        const result = await this.resolveLimitOSMOnly(lat, lon);
        osmOnlyCache.set(cacheKey, { result, ts: Date.now() });
        return result;
    }

    /**
     * Obtiene los 3 candidatos espaciales más cercanos con dist_m explícita.
     * Speed Engine v3.0: para SegmentConsistencyResolver (contraste wayId vs espacial).
     * Radio 150m, orden por distancia, LIMIT 3.
     */
    async obtenerTop3LimitesPorCelda(lat: number, lon: number): Promise<SpatialCandidate[]> {
        const graphVersion = config.valhalla?.osmGraphVersion ?? '2026-02';
        const cacheKey = `${graphVersion}_${lat.toFixed(4)}_${lon.toFixed(4)}_top3`;
        const cached = top3SpatialCache.get(cacheKey);
        if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
            return cached.result;
        }

        type OsmRow = {
            maxspeed: number;
            road_type: string | null;
            highway?: string | null;
            zone_maxspeed?: string | null;
            dist_m: number;
        };

        try {
            let rows: OsmRow[] = [];
            try {
                rows = await prisma.$queryRaw<OsmRow[]>`
                    SELECT maxspeed, road_type, highway, zone_maxspeed,
                        ST_Distance(
                            geom::geography,
                            ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography
                        )::double precision AS dist_m
                    FROM road_speed_limits
                    WHERE ST_DWithin(
                        geom::geography,
                        ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography,
                        ${SEARCH_RADIUS_SECONDARY_M}
                    )
                    ORDER BY dist_m ASC
                    LIMIT 3
                `;
            } catch (colErr: unknown) {
                const msg = colErr instanceof Error ? colErr.message : String(colErr);
                if (msg.includes('42703') || msg.includes('does not exist') || msg.includes('no existe')) {
                    rows = await prisma.$queryRaw<OsmRow[]>`
                        SELECT maxspeed, road_type,
                            ST_Distance(
                                geom::geography,
                                ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography
                            )::double precision AS dist_m
                        FROM road_speed_limits
                        WHERE ST_DWithin(
                            geom::geography,
                            ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography,
                            ${SEARCH_RADIUS_SECONDARY_M}
                        )
                        ORDER BY dist_m ASC
                        LIMIT 3
                    `;
                } else {
                    throw colErr;
                }
            }

            const candidates: SpatialCandidate[] = rows
                .filter((r) => r.maxspeed > 0)
                .map((r) => {
                    const maxspeed = Number(r.maxspeed);
                    const roadType = mapToRoadTypeCode(
                        r.road_type,
                        maxspeed,
                        r.highway ?? null,
                        r.zone_maxspeed ?? null
                    );
                    const speedLimit = getSpeedLimitForRoadType(roadType);
                    return {
                        maxspeed,
                        roadType,
                        speedLimit,
                        distM: Number(r.dist_m),
                        highway: r.highway ?? null,
                        zoneMaxspeed: r.zone_maxspeed ?? null,
                        rawOsmTags: {
                            maxspeed,
                            road_type: r.road_type,
                            highway: r.highway ?? undefined,
                            zone_maxspeed: r.zone_maxspeed ?? undefined
                        }
                    };
                });

            top3SpatialCache.set(cacheKey, { result: candidates, ts: Date.now() });
            return candidates;
        } catch (err) {
            logger.debug('Error consultando top3 road_speed_limits', {
                error: err instanceof Error ? err.message : String(err)
            });
            return [];
        }
    }

    /**
     * Batch: top K límites espaciales para múltiples puntos en una sola query.
     * Speed Engine v3.1: VALUES + LATERAL para reducir N consultas a 1.
     * @param points Array de {lat, lon}
     * @param K Límite por punto (default 3)
     * @param cap Máximo de puntos a procesar (default 200)
     */
    async obtenerTopKLimitesBatch(
        points: Array<{ lat: number; lon: number }>,
        K = 3,
        cap = 200
    ): Promise<Map<string, SpatialCandidate[]>> {
        const unique = Array.from(
            new Map(points.map((p) => [`${p.lat.toFixed(4)}_${p.lon.toFixed(4)}`, p])).values()
        ).slice(0, cap);
        if (unique.length === 0) return new Map();

        const graphVersion = config.valhalla?.osmGraphVersion ?? '2026-02';
        const result = new Map<string, SpatialCandidate[]>();

        type OsmRow = { idx: number; lat: number; lon: number; maxspeed: number; road_type: string | null; highway?: string | null; zone_maxspeed?: string | null; dist_m: number };

        try {
            // SECURITY: validate lat/lon are finite numbers before SQL interpolation
            // (PostgreSQL VALUES clause doesn't support $N parameterized placeholders)
            const sanitized = unique.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
            if (sanitized.length === 0) return result;

            const safeK = Math.max(1, Math.min(Number(K) || 3, 10));
            const idxArr = sanitized.map((_, i) => i);
            const latArr = sanitized.map((p) => Number(p.lat));
            const lonArr = sanitized.map((p) => Number(p.lon));
            const rows = await prisma.$queryRawUnsafe<OsmRow[]>(`
                SELECT p.idx, p.lat, p.lon, r.maxspeed, r.road_type, r.highway, r.zone_maxspeed,
                    ST_Distance(r.geom::geography, ST_SetSRID(ST_MakePoint(p.lon, p.lat), 4326)::geography)::double precision AS dist_m
                FROM unnest($1::int[], $2::float8[], $3::float8[]) AS p(idx, lat, lon)
                CROSS JOIN LATERAL (
                    SELECT maxspeed, road_type, highway, zone_maxspeed, geom
                    FROM road_speed_limits
                    WHERE ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint(p.lon, p.lat), 4326)::geography, $4)
                    ORDER BY geom <-> ST_SetSRID(ST_MakePoint(p.lon, p.lat), 4326)::geography
                    LIMIT $5
                ) r
            `, idxArr, latArr, lonArr, SEARCH_RADIUS_SECONDARY_M, safeK);

            for (const row of rows ?? []) {
                if (!row) continue;
                const key = `${Number(row.lat).toFixed(4)}_${Number(row.lon).toFixed(4)}`;
                const maxspeed = Number(row.maxspeed) || 0;
                const roadType = mapToRoadTypeCode(row.road_type, maxspeed, row.highway ?? null, row.zone_maxspeed ?? null);
                const speedLimit = getSpeedLimitForRoadType(roadType);
                const candidate: SpatialCandidate = {
                    maxspeed,
                    roadType,
                    speedLimit,
                    distM: Number(row.dist_m),
                    highway: row.highway ?? null,
                    zoneMaxspeed: row.zone_maxspeed ?? null,
                    rawOsmTags: {
                        maxspeed: maxspeed || undefined,
                        road_type: row.road_type,
                        highway: row.highway ?? undefined,
                        zone_maxspeed: row.zone_maxspeed ?? undefined
                    }
                };
                const existing = result.get(key) ?? [];
                existing.push(candidate);
                result.set(key, existing);
            }

            for (const p of unique) {
                const key = `${p.lat.toFixed(4)}_${p.lon.toFixed(4)}`;
                if (!result.has(key)) result.set(key, []);
                const cached = result.get(key)!;
                top3SpatialCache.set(`${graphVersion}_${key}_top3`, { result: cached, ts: Date.now() });
            }
        } catch (err) {
            logger.debug('Error batch topK road_speed_limits, fallback a consultas individuales', {
                error: err instanceof Error ? err.message : String(err)
            });
            for (const p of unique) {
                const key = `${p.lat.toFixed(4)}_${p.lon.toFixed(4)}`;
                const candidates = await this.obtenerTop3LimitesPorCelda(p.lat, p.lon);
                result.set(key, candidates);
            }
        }
        return result;
    }

    /**
     * Obtiene límite heurístico por velocidad observada.
     * Siempre source: 'heuristic'. No puede producir CONFIRMED (solo NOT_CONFIRMED).
     */
    obtenerLimiteVelocidadHeuristico(
        lat: number,
        lon: number,
        observedVelocity: number
    ): SpeedLimitResult {
        const roadType = inferRoadTypeFromVelocity(observedVelocity);
        const speedLimit = getSpeedLimitForRoadType(roadType);
        return {
            lat,
            lon,
            speedLimit,
            roadType,
            source: 'heuristic',
            timestamp: new Date()
        };
    }

    /**
     * Obtiene límites OSM por wayIds en batch (para speedAnalyzer).
     * Chunks de 500 wayIds. Retorna Map para lookup O(1).
     */
    async obtenerLimitesPorWayIds(wayIds: number[]): Promise<Map<number, SpeedLimitResult>> {
        const unique = [...new Set(wayIds.filter((id): id is number => id != null && id > 0))];
        const out = new Map<number, SpeedLimitResult>();
        const graphVersion = config.valhalla?.osmGraphVersion ?? '2026-02';

        for (let i = 0; i < unique.length; i += BATCH_WAY_IDS_CHUNK_SIZE) {
            const chunk = unique.slice(i, i + BATCH_WAY_IDS_CHUNK_SIZE);
            type OsmRow = {
                osm_way_id: bigint;
                maxspeed: number;
                road_type: string | null;
                highway?: string | null;
                zone_maxspeed?: string | null;
            };
            const wayIdList = chunk.map(id => Prisma.sql`${id}`);
            const rows = await prisma.$queryRaw<OsmRow[]>(Prisma.sql`
                SELECT osm_way_id, maxspeed, road_type, highway, zone_maxspeed
                FROM road_speed_limits
                WHERE osm_way_id = ANY(ARRAY[${Prisma.join(wayIdList, ', ')}]::bigint[])
            `);
            for (const row of rows) {
                if (!row || !row.maxspeed || row.maxspeed <= 0) continue;
                const wayId = Number(row.osm_way_id);
                const maxspeed = Number(row.maxspeed);
                const roadType = mapToRoadTypeCode(row.road_type, maxspeed, row.highway, row.zone_maxspeed);
                const speedLimit = getSpeedLimitForRoadType(roadType);
                const cacheKey = `${graphVersion}_wayId_${wayId}`;
                const result: SpeedLimitResult = {
                    lat: 0,
                    lon: 0,
                    speedLimit,
                    roadType,
                    source: 'osm',
                    timestamp: new Date(),
                    rawOsmTags: {
                        maxspeed,
                        road_type: row.road_type,
                        highway: row.highway ?? undefined,
                        zone_maxspeed: row.zone_maxspeed ?? undefined
                    }
                };
                cache.set(cacheKey, { result, ts: Date.now() });
                out.set(wayId, result);
            }
        }
        return out;
    }

    /**
     * @deprecated Usar obtenerLimiteVelocidadOSM + obtenerLimiteVelocidadHeuristico según flujo.
     * Mezcla OSM, heurística y default 50; mantener solo para llamadas legacy.
     */
    async obtenerLimiteVelocidad(
        lat: number,
        lon: number,
        observedVelocity?: number
    ): Promise<SpeedLimitResult> {
        // 4 decimales ≈11 m: más precisión (plan Speed Limit Auditable System)
        const graphVersion = config.valhalla?.osmGraphVersion ?? '2026-02';
        const cacheKey = `${graphVersion}_${lat.toFixed(4)}_${lon.toFixed(4)}`;
        const cached = cache.get(cacheKey);
        if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
            return { ...cached.result, source: cached.result.source === 'osm' ? 'osm' : 'heuristic' };
        }

        const result = await this.resolveLimit(lat, lon, observedVelocity);
        cache.set(cacheKey, { result, ts: Date.now() });
        return result;
    }

    /** Timeout por consulta espacial (evita bloqueos en regeneración masiva) */
    private static readonly SPATIAL_QUERY_TIMEOUT_MS = 5000;

    private async resolveLimitOSMOnly(lat: number, lon: number): Promise<SpeedLimitResult | null> {
        type OsmRow = { maxspeed: number; road_type: string | null; highway?: string | null; zone_maxspeed?: string | null };

        try {
            let rows: OsmRow[] = [];
            try {
                rows = await prisma.$transaction(async (tx) => {
                    await tx.$executeRawUnsafe(`SET LOCAL statement_timeout = '${LocalSpeedLimitService.SPATIAL_QUERY_TIMEOUT_MS}'`);
                    return tx.$queryRaw<OsmRow[]>`
                        SELECT maxspeed, road_type, highway, zone_maxspeed
                        FROM road_speed_limits
                        WHERE ST_DWithin(
                            geom::geography,
                            ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography,
                            ${SEARCH_RADIUS_PRIMARY_M}
                        )
                        ORDER BY ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography) ASC
                        LIMIT 1
                    `;
                });
            } catch (colErr: unknown) {
                const msg = colErr instanceof Error ? colErr.message : String(colErr);
                if (msg.includes('42703') || msg.includes('does not exist') || msg.includes('no existe')) {
                    rows = await prisma.$queryRaw<OsmRow[]>`
                        SELECT maxspeed, road_type
                        FROM road_speed_limits
                        WHERE ST_DWithin(
                            geom::geography,
                            ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography,
                            ${SEARCH_RADIUS_PRIMARY_M}
                        )
                        ORDER BY ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography) ASC
                        LIMIT 1
                    `;
                } else {
                    throw colErr;
                }
            }

            let row: OsmRow | null = rows[0] ?? null;
            if (!row && SEARCH_RADIUS_SECONDARY_M > SEARCH_RADIUS_PRIMARY_M) {
                try {
                    const rowsSecondary = await prisma.$queryRaw<OsmRow[]>`
                        SELECT maxspeed, road_type, highway, zone_maxspeed
                        FROM road_speed_limits
                        WHERE ST_DWithin(
                            geom::geography,
                            ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography,
                            ${SEARCH_RADIUS_SECONDARY_M}
                        )
                        ORDER BY ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography) ASC
                        LIMIT 1
                    `;
                    row = rowsSecondary[0] ?? null;
                } catch {
                    const rowsSecondary = await prisma.$queryRaw<OsmRow[]>`
                        SELECT maxspeed, road_type
                        FROM road_speed_limits
                        WHERE ST_DWithin(
                            geom::geography,
                            ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography,
                            ${SEARCH_RADIUS_SECONDARY_M}
                        )
                        ORDER BY ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography) ASC
                        LIMIT 1
                    `;
                    row = rowsSecondary[0] ?? null;
                }
            }

            if (row && row.maxspeed > 0) {
                const maxspeed = Number(row.maxspeed);
                const roadType = mapToRoadTypeCode(row.road_type, maxspeed, row.highway, row.zone_maxspeed);
                const speedLimit = getSpeedLimitForRoadType(roadType);
                return {
                    lat,
                    lon,
                    speedLimit,
                    roadType,
                    source: 'osm',
                    timestamp: new Date(),
                    rawOsmTags: {
                        maxspeed,
                        road_type: row.road_type,
                        highway: row.highway ?? undefined,
                        zone_maxspeed: row.zone_maxspeed ?? undefined
                    }
                };
            }
        } catch (err) {
            logger.debug('Error consultando road_speed_limits (OSM only)', {
                error: err instanceof Error ? err.message : String(err)
            });
        }
        return null;
    }

    private async resolveLimit(
        lat: number,
        lon: number,
        observedVelocity?: number
    ): Promise<SpeedLimitResult> {
        type OsmRow = { maxspeed: number; road_type: string | null; highway?: string | null; zone_maxspeed?: string | null };

        try {
            // Intento 1: esquema completo (highway, zone_maxspeed) - import OSM Madrid
            let rows: OsmRow[] = [];
            try {
                rows = await prisma.$queryRaw<OsmRow[]>`
                    SELECT maxspeed, road_type, highway, zone_maxspeed
                    FROM road_speed_limits
                    WHERE ST_DWithin(
                        geom::geography,
                        ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography,
                        ${SEARCH_RADIUS_PRIMARY_M}
                    )
                    ORDER BY ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography) ASC
                    LIMIT 1
                `;
            } catch (colErr: unknown) {
                // Fallback: esquema mínimo (solo maxspeed, road_type) - SpeedLimitCorrectionService
                const msg = colErr instanceof Error ? colErr.message : String(colErr);
                if (msg.includes('42703') || msg.includes('does not exist') || msg.includes('no existe')) {
                    rows = await prisma.$queryRaw<OsmRow[]>`
                        SELECT maxspeed, road_type
                        FROM road_speed_limits
                        WHERE ST_DWithin(
                            geom::geography,
                            ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography,
                            ${SEARCH_RADIUS_PRIMARY_M}
                        )
                        ORDER BY ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography) ASC
                        LIMIT 1
                    `;
                } else {
                    throw colErr;
                }
            }

            let row: OsmRow | null = rows[0] ?? null;
            if (!row && SEARCH_RADIUS_SECONDARY_M > SEARCH_RADIUS_PRIMARY_M) {
                try {
                    const rowsSecondary = await prisma.$queryRaw<OsmRow[]>`
                        SELECT maxspeed, road_type, highway, zone_maxspeed
                        FROM road_speed_limits
                        WHERE ST_DWithin(
                            geom::geography,
                            ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography,
                            ${SEARCH_RADIUS_SECONDARY_M}
                        )
                        ORDER BY ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography) ASC
                        LIMIT 1
                    `;
                    row = rowsSecondary[0] ?? null;
                } catch {
                    const rowsSecondary = await prisma.$queryRaw<OsmRow[]>`
                        SELECT maxspeed, road_type
                        FROM road_speed_limits
                        WHERE ST_DWithin(
                            geom::geography,
                            ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography,
                            ${SEARCH_RADIUS_SECONDARY_M}
                        )
                        ORDER BY ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography) ASC
                        LIMIT 1
                    `;
                    row = rowsSecondary[0] ?? null;
                }
            }

            if (row && row.maxspeed > 0) {
                const maxspeed = Number(row.maxspeed);
                const roadType = mapToRoadTypeCode(row.road_type, maxspeed, row.highway, row.zone_maxspeed);
                const speedLimit = getSpeedLimitForRoadType(roadType);
                logger.debug('Límite desde OSM', { lat, lon, roadType, speedLimit, maxspeed });
                return {
                    lat,
                    lon,
                    speedLimit,
                    roadType,
                    source: 'osm',
                    timestamp: new Date(),
                        rawOsmTags: {
                            maxspeed,
                            road_type: row.road_type,
                            highway: row.highway ?? undefined,
                            zone_maxspeed: row.zone_maxspeed ?? undefined
                        }
                };
            }
        } catch (err) {
            logger.debug('Error consultando road_speed_limits, usando heurística', {
                error: err instanceof Error ? err.message : String(err)
            });
        }

        if (observedVelocity != null && observedVelocity > 0) {
            const roadType = inferRoadTypeFromVelocity(observedVelocity);
            const speedLimit = getSpeedLimitForRoadType(roadType);
            return {
                lat,
                lon,
                speedLimit,
                roadType,
                source: 'heuristic',
                timestamp: new Date()
            };
        }

        return {
            lat,
            lon,
            speedLimit: CAMION_SPEED_LIMITS.URBANA_2_CARRILES,
            roadType: 'URBANA_2_CARRILES',
            source: 'default',
            timestamp: new Date()
        };
    }

    limpiarCache(): void {
        cache.clear();
        osmOnlyCache.clear();
        nullWayIdCache.clear();
        logger.info('Caché de límites de velocidad limpiada');
    }
}

export const localSpeedLimitService = new LocalSpeedLimitService();
