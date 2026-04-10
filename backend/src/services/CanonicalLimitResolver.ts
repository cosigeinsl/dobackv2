/**
 * Resolución canónica de límites de velocidad.
 * Plan PR3: Árbol OSM explícito > Valhalla consistente > NO_EVIDENCE (sin sancionar).
 * Camiones: usar límites DGT por tipo de vía, no raw OSM/Valhalla.
 */

import { localSpeedLimitService, type SpeedLimitResult } from './LocalSpeedLimitService';
import { isLowRoadClass, isHighRoadClass, mapValhallaRoadClassToTipoVia } from '../config/valhallaRoadClassMap';
import { getSpeedLimitForRoadType, CAMION_SPEED_LIMITS, type RoadTypeCode } from '../config/speedLimits';
import type { LimitSource, LimitRule } from '../types/speedLimit';

/**
 * Límites por defecto para vehículos no camión según road_class de Valhalla/OSM.
 * Se usan como último recurso cuando Valhalla no devuelve maxspeed y la tabla OSM está vacía.
 * Valores conservadores basados en normativa DGT española.
 */
const ROAD_CLASS_DEFAULT_LIMITS: Record<string, number> = {
    motorway:          120,
    motorway_link:     80,
    trunk:             100,
    trunk_link:        80,
    primary:           90,
    primary_link:      70,
    secondary:         70,
    secondary_link:    70,
    tertiary:          50,
    tertiary_link:     50,
    residential:       30,
    living_street:     20,
    service:           20,
    unclassified:      50,
    track:             30,
    path:              20,
    footway:           20,
    cycleway:          20,
    pedestrian:        20,
};

/**
 * Devuelve el límite de velocidad por defecto según road_class.
 * Retorna null si road_class es desconocido o nulo.
 */
export function getDefaultLimitByRoadClass(roadClass: string | null | undefined): number | null {
    if (!roadClass || typeof roadClass !== 'string') return null;
    const rc = roadClass.toLowerCase().trim();
    // Búsqueda directa primero
    if (rc in ROAD_CLASS_DEFAULT_LIMITS) return ROAD_CLASS_DEFAULT_LIMITS[rc]!;
    // Búsqueda por substring (cubre variantes como "motorway_link", "trunk_link", etc.)
    for (const [key, limit] of Object.entries(ROAD_CLASS_DEFAULT_LIMITS)) {
        if (rc.includes(key)) return limit;
    }
    return null;
}

function truckLimitFromRoadType(roadType: string): number {
    return CAMION_SPEED_LIMITS[roadType as RoadTypeCode] ?? CAMION_SPEED_LIMITS.URBANA_2_CARRILES;
}

/** Distancia máxima (m) para confiar en match motorway/trunk y no rechazar por anti-parallel */
const ANTI_PARALLEL_TRUSTED_DIST_M = 30;

export interface ValhallaInput {
    speedLimit: number | null;
    wayId: number | null;
    roadClass?: string | null;
    matchDistance?: number | null;
    matchType?: string | null;
}

/** Origen de roadLimitReal para auditoría (prioridad: wayId > spatial > valhalla) */
export type RoadLimitSource = 'wayId' | 'spatial' | 'valhalla';

export interface CanonicalLimitResult {
    speedLimit: number;
    roadType: string;
    source: LimitSource;
    ruleApplied: LimitRule;
    rawOsmTags?: { maxspeed?: number; road_type?: string; highway?: string; zone_maxspeed?: string };
    truckLimitDgt?: number;
    roadLimitReal?: number | null;
    /** Origen de roadLimitReal (wayId > spatial > valhalla) */
    roadLimitSource?: RoadLimitSource | null;
}

/**
 * Regla de consistencia: Valhalla speed_limit pero road_class+speed inconsistentes
 * (ej. residential + 90 km/h) => no usar Valhalla.
 * EXCEPCIÓN: motorway/trunk/motorway_link/trunk_link + matched + dist<30 → confiar en el match,
 * no rechazar por anti-parallel (evita destruir evidencia válida con valhallaSpeedLimitRaw 60/70/100).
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
    // Excepción: alta confianza en motorway/trunk — no rechazar por anti-parallel
    if (isHighRoadClass(roadClass) && matchType === 'matched' && (matchDistance ?? 999) < ANTI_PARALLEL_TRUSTED_DIST_M) {
        return false;
    }
    if (isLowRoadClass(roadClass) && observedSpeed > 70 && (matchDistance ?? 0) > 25) return true;
    // Autopista/autovía con límite bajo: probable match a rampa o vía paralela (solo si match no es excelente)
    if (isHighRoadClass(roadClass) && (valhallaLimit ?? 0) > 0 && (valhallaLimit ?? 0) <= 70) return true;
    return false;
}

/**
 * Resuelve el límite de forma síncrona con datos pre-cargados (para loop en speedAnalyzer).
 * Regla definitiva: finalLimit = min(truckLimit, roadLimit) si roadLimit existe; si no, finalLimit = truckLimit.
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

    const valhallaMatchOk = !valhallaRejected && valhallaInput != null && roadClass && (matchDistance ?? 999) < 30 && matchType !== 'extrapolated';

    // 1. Valhalla path: truckLimit = DGT(roadType), roadLimit = wayId | spatial | valhalla (prioridad)
    // roadLimit = límite real de la vía (OSM maxspeed o Valhalla speed_limit), NO DGT
    const wayLimit = (wayIdResult?.rawOsmTags?.maxspeed ?? wayIdResult?.speedLimit ?? 0) > 0
        ? (wayIdResult!.rawOsmTags?.maxspeed ?? wayIdResult!.speedLimit)!
        : 0;
    const spatialLimit = (osmSpatialResult?.rawOsmTags?.maxspeed ?? osmSpatialResult?.speedLimit ?? 0) > 0
        ? (osmSpatialResult!.rawOsmTags?.maxspeed ?? osmSpatialResult!.speedLimit)!
        : 0;

    if (valhallaMatchOk) {
        const roadType = mapValhallaRoadClassToTipoVia(roadClass);
        const truckLimit = getSpeedLimitForRoadType(roadType);
        let roadLimit: number | null = null;
        let roadLimitSource: RoadLimitSource | null = null;
        if (wayLimit > 0) {
            roadLimit = wayLimit;
            roadLimitSource = 'wayId';
        } else if (spatialLimit > 0) {
            roadLimit = spatialLimit;
            roadLimitSource = 'spatial';
        } else if ((valhallaLimit ?? 0) > 0) {
            roadLimit = valhallaLimit ?? 0;
            roadLimitSource = 'valhalla';
        }
        const finalLimit = roadLimit != null ? Math.min(truckLimit, roadLimit) : truckLimit;
        const ruleApplied: LimitRule = roadLimit != null ? 'MIN_TRUCK_AND_ROAD' : 'TRUCK_ONLY_DGT';
        const source: LimitSource = (valhallaLimit ?? 0) > 0 ? 'valhalla' : 'default_by_roadClass';
        const rawOsmTags = (wayIdResult ?? osmSpatialResult)?.rawOsmTags as CanonicalLimitResult['rawOsmTags'] | undefined;
        return {
            speedLimit: finalLimit,
            roadType,
            source,
            ruleApplied,
            rawOsmTags,
            truckLimitDgt: truckLimit,
            roadLimitReal: roadLimit,
            roadLimitSource
        };
    }

    // 2. OSM por wayId: roadLimitSource = wayId (usar maxspeed OSM, no DGT)
    if (wayIdResult) {
        const truckLimit = truckLimitFromRoadType(wayIdResult.roadType);
        const roadLimit = (wayIdResult.rawOsmTags?.maxspeed ?? wayIdResult.speedLimit) > 0
            ? (wayIdResult.rawOsmTags?.maxspeed ?? wayIdResult.speedLimit)!
            : null;
        const finalLimit = roadLimit != null ? Math.min(truckLimit, roadLimit) : truckLimit;
        const ruleApplied: LimitRule = roadLimit != null ? 'MIN_TRUCK_AND_ROAD' : 'TRUCK_ONLY_DGT';
        return {
            speedLimit: finalLimit,
            roadType: wayIdResult.roadType,
            source: 'osm_explicit',
            ruleApplied,
            rawOsmTags: wayIdResult.rawOsmTags as CanonicalLimitResult['rawOsmTags'],
            truckLimitDgt: truckLimit,
            roadLimitReal: roadLimit,
            roadLimitSource: roadLimit != null ? 'wayId' : null
        };
    }

    // 3. OSM espacial: roadLimitSource = spatial (usar maxspeed OSM, no DGT)
    if (osmSpatialResult && osmSpatialResult.source === 'osm') {
        const truckLimit = truckLimitFromRoadType(osmSpatialResult.roadType);
        const roadLimit = (osmSpatialResult.rawOsmTags?.maxspeed ?? osmSpatialResult.speedLimit) > 0
            ? (osmSpatialResult.rawOsmTags?.maxspeed ?? osmSpatialResult.speedLimit)!
            : null;
        const finalLimit = roadLimit != null ? Math.min(truckLimit, roadLimit) : truckLimit;
        const ruleApplied: LimitRule = roadLimit != null ? 'MIN_TRUCK_AND_ROAD' : 'TRUCK_ONLY_DGT';
        return {
            speedLimit: finalLimit,
            roadType: osmSpatialResult.roadType,
            source: 'osm_explicit',
            ruleApplied,
            rawOsmTags: osmSpatialResult.rawOsmTags as CanonicalLimitResult['rawOsmTags'],
            truckLimitDgt: truckLimit,
            roadLimitReal: roadLimit,
            roadLimitSource: roadLimit != null ? 'spatial' : null
        };
    }

    // 3.5. Fallback road_class: si Valhalla devolvió road_class aunque sin maxspeed, o si el input
    // contenía road_class pero fue rechazado por anti-paralela (distancia/extrapolado), usamos
    // el road_class para asignar un límite por defecto conservador.
    // También cubre el caso Valhalla-caído con road_class en valhallaInput rechazado.
    const fallbackRoadClass = valhallaInput?.roadClass;
    if (fallbackRoadClass) {
        const defaultLimit = getDefaultLimitByRoadClass(fallbackRoadClass);
        if (defaultLimit != null) {
            const roadType = mapValhallaRoadClassToTipoVia(fallbackRoadClass);
            const truckLimit = getSpeedLimitForRoadType(roadType);
            // Aplicar min(truckLimit, defaultLimit): el límite DGT de camión puede ser menor al general
            const finalLimit = Math.min(truckLimit, defaultLimit);
            return {
                speedLimit: finalLimit,
                roadType,
                source: 'road_class_default' as LimitSource,
                ruleApplied: 'ROAD_CLASS_DEFAULT' as LimitRule,
                truckLimitDgt: truckLimit,
                roadLimitReal: defaultLimit,
                roadLimitSource: null
            };
        }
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

    let wayIdResult: SpeedLimitResult | null = null;
    if (wayId != null) {
        wayIdResult = wayIdMap?.get(wayId) ?? await localSpeedLimitService.obtenerLimitePorWayId(wayId);
    }
    let osmResult: SpeedLimitResult | null = osmSpatialResult ?? await localSpeedLimitService.obtenerLimiteVelocidadOSM(lat, lon);

    const valhallaMatchOk = !valhallaRejected && valhallaInput != null && roadClass && (matchDistance ?? 999) < 30 && matchType !== 'extrapolated';
    const wayLimitAsync = (wayIdResult?.rawOsmTags?.maxspeed ?? wayIdResult?.speedLimit ?? 0) > 0
        ? (wayIdResult!.rawOsmTags?.maxspeed ?? wayIdResult!.speedLimit)!
        : 0;
    const spatialLimitAsync = (osmResult?.rawOsmTags?.maxspeed ?? osmResult?.speedLimit ?? 0) > 0
        ? (osmResult!.rawOsmTags?.maxspeed ?? osmResult!.speedLimit)!
        : 0;
    if (valhallaMatchOk) {
        const roadType = mapValhallaRoadClassToTipoVia(roadClass);
        const truckLimit = getSpeedLimitForRoadType(roadType);
        let roadLimit: number | null = null;
        let roadLimitSource: RoadLimitSource | null = null;
        if (wayLimitAsync > 0) {
            roadLimit = wayLimitAsync;
            roadLimitSource = 'wayId';
        } else if (spatialLimitAsync > 0) {
            roadLimit = spatialLimitAsync;
            roadLimitSource = 'spatial';
        } else if ((valhallaLimit ?? 0) > 0) {
            roadLimit = valhallaLimit ?? 0;
            roadLimitSource = 'valhalla';
        }
        const finalLimit = roadLimit != null ? Math.min(truckLimit, roadLimit) : truckLimit;
        const ruleApplied: LimitRule = roadLimit != null ? 'MIN_TRUCK_AND_ROAD' : 'TRUCK_ONLY_DGT';
        const source: LimitSource = (valhallaLimit ?? 0) > 0 ? 'valhalla' : 'default_by_roadClass';
        const rawOsmTags = (wayIdResult ?? osmResult)?.rawOsmTags as CanonicalLimitResult['rawOsmTags'] | undefined;
        return {
            speedLimit: finalLimit,
            roadType,
            source,
            ruleApplied,
            rawOsmTags,
            truckLimitDgt: truckLimit,
            roadLimitReal: roadLimit,
            roadLimitSource
        };
    }

    if (wayIdResult) {
        const truckLimit = truckLimitFromRoadType(wayIdResult.roadType);
        const roadLimit = (wayIdResult.rawOsmTags?.maxspeed ?? wayIdResult.speedLimit) > 0
            ? (wayIdResult.rawOsmTags?.maxspeed ?? wayIdResult.speedLimit)!
            : null;
        const finalLimit = roadLimit != null ? Math.min(truckLimit, roadLimit) : truckLimit;
        const ruleApplied: LimitRule = roadLimit != null ? 'MIN_TRUCK_AND_ROAD' : 'TRUCK_ONLY_DGT';
        return {
            speedLimit: finalLimit,
            roadType: wayIdResult.roadType,
            source: 'osm_explicit',
            ruleApplied,
            rawOsmTags: wayIdResult.rawOsmTags as CanonicalLimitResult['rawOsmTags'],
            truckLimitDgt: truckLimit,
            roadLimitReal: roadLimit,
            roadLimitSource: roadLimit != null ? 'wayId' : null
        };
    }

    if (osmResult && osmResult.source === 'osm') {
        const truckLimit = truckLimitFromRoadType(osmResult.roadType);
        const roadLimit = (osmResult.rawOsmTags?.maxspeed ?? osmResult.speedLimit) > 0
            ? (osmResult.rawOsmTags?.maxspeed ?? osmResult.speedLimit)!
            : null;
        const finalLimit = roadLimit != null ? Math.min(truckLimit, roadLimit) : truckLimit;
        const ruleApplied: LimitRule = roadLimit != null ? 'MIN_TRUCK_AND_ROAD' : 'TRUCK_ONLY_DGT';
        return {
            speedLimit: finalLimit,
            roadType: osmResult.roadType,
            source: 'osm_explicit',
            ruleApplied,
            rawOsmTags: osmResult.rawOsmTags as CanonicalLimitResult['rawOsmTags'],
            truckLimitDgt: truckLimit,
            roadLimitReal: roadLimit,
            roadLimitSource: roadLimit != null ? 'spatial' : null
        };
    }

    // 3.5. Fallback road_class (igual que en resolveCanonicalLimitSync)
    const fallbackRoadClassAsync = valhallaInput?.roadClass;
    if (fallbackRoadClassAsync) {
        const defaultLimit = getDefaultLimitByRoadClass(fallbackRoadClassAsync);
        if (defaultLimit != null) {
            const roadType = mapValhallaRoadClassToTipoVia(fallbackRoadClassAsync);
            const truckLimit = getSpeedLimitForRoadType(roadType);
            const finalLimit = Math.min(truckLimit, defaultLimit);
            return {
                speedLimit: finalLimit,
                roadType,
                source: 'road_class_default' as LimitSource,
                ruleApplied: 'ROAD_CLASS_DEFAULT' as LimitRule,
                truckLimitDgt: truckLimit,
                roadLimitReal: defaultLimit,
                roadLimitSource: null
            };
        }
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
