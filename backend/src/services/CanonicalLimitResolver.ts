/**
 * Resolución canónica de límites de velocidad.
 * Plan PR3: Árbol OSM explícito > Valhalla consistente > NO_EVIDENCE (sin sancionar).
 * Camiones: usar límites DGT por tipo de vía, no raw OSM/Valhalla.
 */

import { localSpeedLimitService, type SpeedLimitResult } from './LocalSpeedLimitService';
import { isLowRoadClass, isHighRoadClass, mapValhallaRoadClassToTipoVia } from '../config/valhallaRoadClassMap';
import { getSpeedLimitForRoadType } from '../config/speedLimits';
import type { LimitSource, LimitRule } from '../types/speedLimit';

export interface ValhallaInput {
    speedLimit: number | null;
    wayId: number | null;
    roadClass?: string | null;
    matchDistance?: number | null;
    matchType?: string | null;
}

export interface CanonicalLimitResult {
    speedLimit: number;
    roadType: string;
    source: LimitSource;
    ruleApplied: LimitRule;
    rawOsmTags?: { maxspeed?: number; road_type?: string; highway?: string; zone_maxspeed?: string };
}

/**
 * Regla de consistencia: Valhalla speed_limit pero road_class+speed inconsistentes
 * (ej. residential + 90 km/h) => no usar Valhalla.
 * Motorway/trunk con límite ≤70 => match erróneo (rampa, vía paralela, OSM incorrecto).
 * Exportado para alinear antiParallelRoad en speedAnalyzer con la misma lógica.
 */
export function isValhallaInconsistent(
    roadClass: string | null | undefined,
    observedSpeed: number,
    matchDistance: number | null,
    matchType: string | null,
    valhallaLimit?: number | null
): boolean {
    if (matchType === 'extrapolated') return true;
    if ((matchDistance ?? 0) > 30) return true;
    if (isLowRoadClass(roadClass) && observedSpeed > 70 && (matchDistance ?? 0) > 25) return true;
    // Autopista/autovía con límite bajo: probable match a rampa o vía paralela
    if (isHighRoadClass(roadClass) && (valhallaLimit ?? 0) > 0 && (valhallaLimit ?? 0) <= 70) return true;
    return false;
}

/**
 * Resuelve el límite de forma síncrona con datos pre-cargados (para loop en speedAnalyzer).
 * Si no hay evidencia OSM/Valhalla → NO_EVIDENCE (speedLimit: 0, no sancionar).
 * @param observedSpeed Velocidad observada (km/h) para regla anti-vía-paralela (low road + high speed).
 */
export function resolveCanonicalLimitSync(
    valhallaInput: ValhallaInput | null,
    wayIdResult: SpeedLimitResult | null,
    osmSpatialResult: SpeedLimitResult | null,
    observedSpeed: number = 0
): CanonicalLimitResult {
    const { speedLimit: valhallaLimit, roadClass, matchDistance, matchType } = valhallaInput ?? {};
    const valhallaRejected = valhallaInput && isValhallaInconsistent(
        roadClass,
        observedSpeed,
        matchDistance ?? null,
        matchType ?? null,
        valhallaLimit
    );

    // 1. Valhalla (si matchQuality aceptable y consistente): usar límites camión por road_class
    if (!valhallaRejected && valhallaLimit != null && valhallaLimit > 0) {
        const roadType = mapValhallaRoadClassToTipoVia(roadClass);
        const truckLimit = getSpeedLimitForRoadType(roadType);
        return {
            speedLimit: truckLimit,
            roadType,
            source: 'valhalla',
            ruleApplied: 'VALHALLA_EDGE_SPEED_LIMIT'
        };
    }

    // 2. OSM por wayId (pre-cargado en wayIdMap)
    if (wayIdResult) {
        return {
            speedLimit: wayIdResult.speedLimit,
            roadType: wayIdResult.roadType,
            source: 'osm_explicit',
            ruleApplied: 'OSM_FROM_VALHALLA_WAY',
            rawOsmTags: wayIdResult.rawOsmTags as CanonicalLimitResult['rawOsmTags']
        };
    }

    // 3. OSM espacial (pre-cargado)
    if (osmSpatialResult && osmSpatialResult.source === 'osm') {
        const ruleApplied: LimitRule = osmSpatialResult.rawOsmTags?.zone_maxspeed
            ? 'OSM_ZONE_MAXSPEED'
            : 'OSM_MAXSPEED_EXPLICIT';
        return {
            speedLimit: osmSpatialResult.speedLimit,
            roadType: osmSpatialResult.roadType,
            source: 'osm_explicit',
            ruleApplied,
            rawOsmTags: osmSpatialResult.rawOsmTags as CanonicalLimitResult['rawOsmTags']
        };
    }

    // 4. Sin evidencia → NO_EVIDENCE (no sancionar)
    return {
        speedLimit: 0,
        roadType: 'URBANA_2_CARRILES',
        source: 'default',
        ruleApplied: 'NO_EVIDENCE'
    };
}

export interface ResolveCanonicalLimitOptions {
    /** OSM espacial pre-cargado para evitar llamada async */
    osmSpatialResult?: SpeedLimitResult | null;
    /** Map wayId -> OSM result pre-cargado */
    wayIdMap?: Map<number, SpeedLimitResult>;
    /** Si true, permite heurística cuando no hay OSM (modo audit/info) */
    allowHeuristic?: boolean;
}

/**
 * Resuelve el límite siguiendo el árbol canónico (async, para llamadas legacy).
 * Con pre-loaded data evita llamadas async.
 */
export async function resolveCanonicalLimit(
    lat: number,
    lon: number,
    valhallaInput: ValhallaInput | null,
    observedSpeed: number,
    options?: ResolveCanonicalLimitOptions
): Promise<CanonicalLimitResult> {
    const { osmSpatialResult, wayIdMap, allowHeuristic = false } = options ?? {};
    const { speedLimit: valhallaLimit, wayId, roadClass, matchDistance, matchType } = valhallaInput ?? {};
    const valhallaRejected = valhallaInput && isValhallaInconsistent(
        roadClass,
        observedSpeed,
        matchDistance ?? null,
        matchType ?? null,
        valhallaLimit
    );

    // 1. Valhalla (si matchQuality aceptable y consistente): usar límites camión por road_class
    if (!valhallaRejected && valhallaLimit != null && valhallaLimit > 0) {
        const roadType = mapValhallaRoadClassToTipoVia(roadClass);
        const truckLimit = getSpeedLimitForRoadType(roadType);
        return {
            speedLimit: truckLimit,
            roadType,
            source: 'valhalla',
            ruleApplied: 'VALHALLA_EDGE_SPEED_LIMIT'
        };
    }

    // 2. OSM por wayId (pre-cargado o fetch)
    let wayIdResult: SpeedLimitResult | null = null;
    if (wayId != null) {
        wayIdResult = wayIdMap?.get(wayId) ?? await localSpeedLimitService.obtenerLimitePorWayId(wayId);
    }

    // 3. OSM espacial (pre-cargado o fetch)
    let osmResult: SpeedLimitResult | null = osmSpatialResult ?? await localSpeedLimitService.obtenerLimiteVelocidadOSM(lat, lon);

    if (wayIdResult) {
        return {
            speedLimit: wayIdResult.speedLimit,
            roadType: wayIdResult.roadType,
            source: 'osm_explicit',
            ruleApplied: 'OSM_FROM_VALHALLA_WAY',
            rawOsmTags: wayIdResult.rawOsmTags as CanonicalLimitResult['rawOsmTags']
        };
    }

    if (osmResult && osmResult.source === 'osm') {
        const ruleApplied: LimitRule = osmResult.rawOsmTags?.zone_maxspeed
            ? 'OSM_ZONE_MAXSPEED'
            : 'OSM_MAXSPEED_EXPLICIT';
        return {
            speedLimit: osmResult.speedLimit,
            roadType: osmResult.roadType,
            source: 'osm_explicit',
            ruleApplied,
            rawOsmTags: osmResult.rawOsmTags as CanonicalLimitResult['rawOsmTags']
        };
    }

    // 4. Heurística solo si permitido (modo audit/info)
    if (allowHeuristic && observedSpeed > 0) {
        const heuristic = localSpeedLimitService.obtenerLimiteVelocidadHeuristico(lat, lon, observedSpeed);
        return {
            speedLimit: heuristic.speedLimit,
            roadType: heuristic.roadType,
            source: 'heuristic',
            ruleApplied: 'INFERRED_FROM_VELOCITY'
        };
    }

    // 5. Sin evidencia → NO_EVIDENCE (no sancionar)
    return {
        speedLimit: 0,
        roadType: 'URBANA_2_CARRILES',
        source: 'default',
        ruleApplied: 'NO_EVIDENCE'
    };
}
