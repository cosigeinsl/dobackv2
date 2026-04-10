/**
 * Tipos para el sistema de límites de velocidad auditable.
 * Plan: Speed Limit Auditable System (nivel producción)
 */

import type { GpsQualityLevel } from '../utils/gpsQuality';

export type { GpsQualityLevel };

export type LimitSource =
    | 'valhalla'
    | 'default_by_roadClass'
    | 'osm_explicit'
    | 'osm_zone'
    | 'heuristic'
    | 'road_class_default'
    | 'default';

export type LimitRule =
    | 'VALHALLA_EDGE_SPEED_LIMIT'
    | 'VALHALLA_NO_SPEEDLIMIT_TAG'
    | 'MIN_TRUCK_AND_ROAD'
    | 'TRUCK_ONLY_DGT'
    | 'OSM_MAXSPEED_EXPLICIT'
    | 'OSM_FROM_VALHALLA_WAY'
    | 'OSM_SPATIAL_OVERRIDE_WAY'
    | 'OSM_ZONE_MAXSPEED'
    | 'SEGMENT_DOMINANCE_OVERRIDE'
    | 'OSM_MAXSPEED_CONDITIONAL'
    | 'MAPTOROAD_FROM_HIGHWAY'
    | 'INFERRED_FROM_VELOCITY'
    | 'FALLBACK_URBANA_50'
    | 'ROAD_CLASS_DEFAULT'
    | 'NO_EVIDENCE';

/** Re-export for use in PointAuditRecord; canonical definition in speedAnalyzer for EpisodioExceso */
export type ReviewStatus = 'EVALUABLE' | 'DUDOSA' | 'DESCARTADA';

/** Plan PR4: Estado de confirmación determinista */
export type ConfirmationStatus = 'CONFIRMED' | 'NOT_CONFIRMED' | 'REJECTED';

/** Plan PR4: Códigos de razón para auditoría */
export type ReasonCode =
    | 'ANTI_PARALLEL_ROAD'
    | 'GPS_QUALITY_BAD'
    | 'SPEED_QUALITY_MISSING'
    | 'MATCH_EXTRAPOLATED'
    | 'MATCH_DISTANCE_HIGH'
    | 'FALLBACK_LIMIT'
    | 'LIMIT_INFERRED_FROM_VELOCITY'
    | 'NO_EVIDENCE'
    | 'SEGMENT_CONFLICT_UNRESOLVED'
    | 'LIMIT_CONFLICT_WITH_CORRIDOR'
    | 'CONTINUITY_WEAK'
    | 'LIMIT_VELOCITY_MISMATCH'
    | 'MISSING_ROADTYPE'
    | 'MISSING_LIMIT';

/** Plan PR1: Calidad velocidad para auditoría */
export type SpeedQualityLevel = 'VALID' | 'MISSING';

/** Raw OSM tags para auditoría */
export interface RawOsmTags {
    maxspeed?: number | null;
    road_type?: string | null;
    highway?: string | null;
    zone_maxspeed?: string | null;
}

/** Candidato espacial topK (OSM) con distancia explícita */
export interface SpatialCandidate {
    maxspeed: number;
    roadType: string;
    speedLimit: number;
    distM: number;
    highway?: string | null;
    zoneMaxspeed?: string | null;
    rawOsmTags?: RawOsmTags;
}

/** Candidato para SegmentConsistencyResolver (Valhalla edge, Valhalla way o OSM espacial) */
export interface SegmentCandidate {
    source: 'valhalla_edge' | 'valhalla_way' | 'osm_spatial';
    wayId?: number | null;
    roadClass?: string | null;
    speedLimit: number;
    roadType: string;
    matchDistance: number;
    ruleApplied: LimitRule;
    rawOsmTags?: RawOsmTags;
    /** matchType de Valhalla (para scoring valhalla_edge) */
    matchType?: 'matched' | 'interpolated' | 'extrapolated' | null;
    /** Auditoría: límite DGT por tipo de vía */
    truckLimitDgt?: number;
    /** Auditoría: límite real de la vía (OSM/Valhalla) cuando existe */
    roadLimitReal?: number | null;
    /** Origen de roadLimitReal: wayId | spatial | valhalla */
    roadLimitSource?: 'wayId' | 'spatial' | 'valhalla' | null;
}

/** Consistencia del corredor en ventana temporal */
export interface WindowConsistency {
    dominantSpeedLimit: number;
    dominantWayId: number | null;
    dominantRoadClass: string | null;
    dominantRatio: number;
    medianMatchDistance: number;
    pointCount: number;
    hasConflict: boolean;
}

/** Decisión del SegmentConsistencyResolver para auditoría */
export interface ConsistencyDecision {
    resolvedCandidate: SegmentCandidate;
    overrideApplied: boolean;
    overrideReason?: 'SEGMENT_DOMINANCE_OVERRIDE';
    windowConsistency: WindowConsistency;
    candidatesConsidered: SegmentCandidate[];
}

/** Plan PR2: Calidad del match Valhalla */
export interface MatchQuality {
    matchDistance: number | null;
    matchType: 'matched' | 'interpolated' | 'extrapolated' | null;
    roadClass: string | null;
    acceptable: boolean;
}

export interface PointAuditRecord {
    lat: number;
    lon: number;
    timestamp: string;
    limitSource: LimitSource;
    speedLimit: number;
    confidenceScore: number;
    reviewStatus: ReviewStatus;
    edgeId?: string | null;
    wayId?: number | null;
    roadClass?: string | null;
    rawOsmTags?: Record<string, unknown>;
    ruleApplied: LimitRule;
    explanation: string;
    /** Plan PR1: Calidad GPS (HDOP/NumSats/Fix) */
    gpsQuality?: GpsQualityLevel;
    speedQuality?: SpeedQualityLevel;
    gpsHdop?: number | null;
    gpsNumSats?: number | null;
    gpsFix?: string | null;
    /** Plan PR2: road_class raw de Valhalla */
    valhallaRoadClass?: string | null;
}

export interface SpeedLimitDecision {
    finalLimit: number;
    source: LimitSource;
    ruleApplied: LimitRule;
    truckLimitDgt?: number;
    roadLimitReal?: number | null;
    /** Origen de roadLimitReal: wayId | spatial | valhalla */
    roadLimitSource?: 'wayId' | 'spatial' | 'valhalla' | null;
    rawOsmTags?: {
        maxspeed?: number | null;
        road_type?: string | null;
        highway?: string | null;
        zone_maxspeed?: string | null;
        lanes?: number | null;
    };
    valhallaSnippet?: {
        wayId: number | null;
        speed_limit: number | null;
        road_class: string | null;
        matchDistance: number | null;
    };
    plausible: boolean;
    needsReview: boolean;
    /** Top3 candidatos espaciales con distancias (Speed Engine v3.0) */
    spatialCandidates?: SpatialCandidate[];
    /** Consistencia del corredor en ventana (Speed Engine v3.0) */
    windowConsistency?: WindowConsistency;
    /** Si se aplicó override por dominancia de segmento */
    overrideApplied?: boolean;
    /** Corridor Engine: ID del corredor asignado */
    corridorId?: string;
    /** Corridor Engine: límite dominante del corredor */
    corridorDominantLimit?: number;
    /** Corridor Engine: fuente del límite dominante */
    corridorDominantSource?: LimitSource;
    /** Corridor Engine: conflicto punto-corredor resuelto */
    corridorConflict?: boolean;
    /** Viterbi audit (Speed Engine v3.1): costes para confirmationStatus */
    viterbiAudit?: { emissionCost: number; transitionCost: number; windowId: string };
}

/** Metadata de auditoría del Viterbi (Speed Engine v3.1) */
export interface ViterbiAuditMetadata {
    emissionCost: number;
    transitionCost: number;
    windowId: string;
}
