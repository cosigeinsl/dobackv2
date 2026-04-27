/**
 * 🚦 SERVICIO DE ANÁLISIS DE VELOCIDADES
 * Límites específicos para camiones de bomberos
 */

import { createLogger } from '../utils/logger';
import { localSpeedLimitService } from './LocalSpeedLimitService';
import { prisma } from '../lib/prisma';
import { SignalProcessingService, SmoothingMethod } from './SignalProcessingService';
import { getTraceAttributes } from './MapMatchingService';
import { config } from '../config/env';
import { computeGpsQuality } from '../utils/gpsQuality';
import { resolveCanonicalLimitSync, isValhallaInconsistent } from './CanonicalLimitResolver';
import { resolveByContinuity, type ViterbiPointAudit } from './ContinuityPathResolver';

/** Versión fija del motor de análisis (auditoría). Pipeline único Viterbi. SE3.2: NO_EVIDENCE persistido, OSM espacial por chunks. */
export const ANALYSIS_VERSION = 'SE3.2';
import { getSpeedLimitForRoadType } from '../config/speedLimits';
import { mapValhallaRoadClassToTipoVia, isHighRoadClass, isLowRoadClass } from '../config/valhallaRoadClassMap';
import { buildCorridors, assignCorridorToPoints, type TrajectoryPoint, type CorridorInfo } from './CorridorEngine';
import { haversineDistanceKm } from '../utils/geo';
import type { SpeedLimitDecision, LimitSource, LimitRule, PointAuditRecord, MatchQuality, ConfirmationStatus, ReasonCode, SegmentCandidate, SpatialCandidate } from '../types/speedLimit';

const logger = createLogger('SpeedAnalyzer');

// ============================================================================
// CONSTANTES - LÍMITES PARA CAMIONES
// ============================================================================

/** Límites para camiones (bomberos) - mismos con y sin rotativo */
export const LIMITES_CAMIONES = {
    AUTOPISTA_AUTOVIA: 90,
    CONVENCIONAL_INTERURBANO: 80,
    URBANA_2_CARRILES: 50,
    URBANA_1_CARRIL: 30,
    PLATAFORMA_UNICA: 20,
    NO_PAVIMENTADA: 30,
    // Compatibilidad con tipos legacy
    CARRETERA_ARCEN_PAVIMENTADO: 80,
    RESTO_VIAS_FUERA_POBLADO: 80,
    AUTOPISTA_URBANA: 90,
    CONVENCIONAL_SEPARACION_FISICA: 80,
    CONVENCIONAL_SIN_SEPARACION: 80,
    VIA_SIN_PAVIMENTAR: 30
};

// Sin tolerancia por emergencia: cualquier superación del límite es infracción
const TOLERANCIA_EMERGENCIA = 0;

// ============================================================================
// TIPOS
// ============================================================================

export type TipoVia = keyof typeof LIMITES_CAMIONES;

export interface ExcesoVelocidad {
    lat: number;
    lon: number;
    velocidad: number;
    limite: number;
    exceso: number;
    porcentajeExceso: number;
    tipoVia: TipoVia;
    rotativoOn: boolean;
    justificado: boolean;
    severidad: 'GRAVE' | 'MODERADA' | 'LEVE';
    timestamp: Date;
    vehicleId: string;
    sessionId: string;
    /** Origen del límite usado. Para auditoría ante reclamaciones. */
    limitSource?: 'osm' | 'heuristic' | 'default' | 'fallback' | 'valhalla' | 'default_by_roadClass' | 'road_class_default';
    /** OSM way_id del segmento (Valhalla edge) para auditoría y cache por tramo */
    wayId?: number | null;
    /** Decisión completa de límite para auditoría (plan Speed Limit Auditable System) */
    decision?: SpeedLimitDecision;
    /** Plan PR1: Calidad GPS y velocidad para auditoría */
    gpsQuality?: string;
    speedQuality?: 'VALID' | 'MISSING';
    gpsHdop?: number | null;
    gpsNumSats?: number | null;
    gpsFix?: string | null;
    /** Plan PR2: Calidad del match Valhalla */
    matchQuality?: MatchQuality;
    /** Plan PR2: Si regla anti-vía-paralela rechazó Valhalla */
    antiParallelRejected?: boolean;
}

/**
 * Episodio de exceso de velocidad: agrupa violaciones continuas
 */
export interface EpisodioExceso {
    // Identificación
    id: string; // Generado automáticamente
    vehicleId: string;
    sessionId: string;
    
    // Tiempo del episodio
    startTime: Date;
    endTime: Date;
    peakTime?: Date; // Timestamp del punto con máximo exceso (para UI "momento exacto")
    durationSeconds: number; // Duración en segundos (first-last)
    /** Duración conservadora: suma de intervalos entre puntos GPS consecutivos. Solo tiempo entre mediciones reales, sin interpolar. */
    durationConsecutiveIntervalsSeconds?: number;
    
    // Ubicación (del punto con máximo exceso)
    lat: number;
    lon: number;
    
    // Métricas del episodio
    maxExcess: number; // Máximo exceso en km/h
    maxSpeed: number; // Velocidad máxima durante el episodio
    avgExcess: number; // Exceso promedio
    avgSpeed: number; // Velocidad promedio
    speedLimit: number; // Límite de velocidad (del punto con máximo exceso)
    
    // Clasificación
    severidad: 'GRAVE' | 'MODERADA' | 'LEVE'; // Basada en el máximo exceso
    violationType: 'grave' | 'moderada' | 'leve'; // NormalizedSeverityLower, compatibilidad con frontend
    
    // Estado del vehículo
    rotativoOn: boolean; // Estado del rotativo (mayoría del episodio)
    tipoVia: TipoVia;
    
    // Estadísticas
    totalViolations: number; // Número de puntos GPS que excedieron el límite
    distanceKm: number; // Distancia recorrida durante el episodio (aproximada)
    /** Origen del límite (del punto con máximo exceso). Para auditoría. */
    limitSource?: 'osm' | 'heuristic' | 'default' | 'fallback' | 'valhalla' | 'default_by_roadClass' | 'road_class_default';
    /** OSM way_id del segmento (Valhalla edge) para auditoría y cache por tramo */
    osmWayId?: number | null;
    /** Decisión completa de límite para auditoría (plan Speed Limit Auditable System) */
    decision?: SpeedLimitDecision;
    /** Plan PR2: Calidad del match Valhalla (del punto con máximo exceso) */
    matchQuality?: MatchQuality;
    /** Plan PR1: Calidad GPS y velocidad (del punto con máximo exceso) */
    gpsQuality?: string;
    speedQuality?: 'VALID' | 'MISSING';
    gpsHdop?: number | null;
    gpsNumSats?: number | null;
    gpsFix?: string | null;
    /** Plan PR2: Si anti-paralela rechazó Valhalla */
    antiParallelRejected?: boolean;
    /** wayId más frecuente en el episodio (modo, ignorando null) */
    episodeWayIdDominant?: number | null;
    /** Puntos con wayIdDominant y matchType !== extrapolated */
    episodeConsistentPoints?: number;
    /** Mediana de matchDistance de validPoints */
    episodeMedianMatchDistance?: number | null;
    /** Número de cambios de wayId entre puntos consecutivos (diagnóstico GRAVE) */
    saltosViaEnVentana?: number;
}

/** Candidato para auditoría NO_EVIDENCE (valhalla_raw, valhalla_way, osm_spatial) */
export type NoEvidenceCandidateSnippet =
    | { source: 'osm_spatial'; speedLimit?: number; roadType?: string; distM?: number }
    | { source: 'valhalla_way'; speedLimit?: number; roadType?: string; matchDistance?: number }
    | { source: 'valhalla_raw'; roadClass?: string | null; speedLimit?: number | null; matchDistance?: number | null; matchType?: string | null };

/** Punto con exceso de velocidad pero sin evidencia de límite (NO_EVIDENCE). Persistir para auditoría, no sancionable. */
export interface NoEvidencePoint {
    lat: number;
    lon: number;
    speed: number;
    timestamp: Date;
    vehicleId: string;
    sessionId: string;
    rotativoOn: boolean;
    matchType?: string | null;
    matchDistance?: number | null;
    roadClass?: string | null;
    /** Candidatos disponibles (valhalla_raw, valhalla_way, osm_spatial) — al menos 1 cuando hay valhalla */
    candidatesSnippet?: NoEvidenceCandidateSnippet[];
    /** Contexto de auditoría para diagnóstico */
    auditContext?: {
        hadRoadClass: boolean;
        hadMatchQuality: boolean;
        valhallaSpeedLimitRaw: number | null;
        antiParallelRejected: boolean;
        derivedDefaultApplied: boolean;
        /** Diagnóstico: OSM wayId encontrado en road_speed_limits */
        hadWayIdResult?: boolean;
        /** Diagnóstico: OSM espacial (top3) con datos */
        hadOsmSpatialResult?: boolean;
        /** Diagnóstico: osmSpatialResult.source === 'osm' */
        osmSpatialSourceOsm?: boolean;
    };
}

/** Diagnóstico de sesión para instrumentación (Fase 0 Speed Engine v3.0) */
export interface SessionDiagnostics {
    puntosCanonicalValhalla: number;
    puntosCanonicalDefaultByRoadClass: number;
    puntosCanonicalRoadClassDefault: number;
    puntosCanonicalOsm: number;
    puntosCanonicalDefault: number;
    puntosOverrideApplied: number;
    matchTypeMatched: number;
    matchTypeInterpolated: number;
    matchTypeExtrapolated: number;
    matchTypeNull: number;
    matchDist0_15: number;
    matchDist15_30: number;
    matchDist30_50: number;
    matchDistOver50: number;
}

export type ReviewStatus = 'EVALUABLE' | 'DUDOSA' | 'DESCARTADA';

/** Modo (valor más frecuente) de un array, ignorando null/undefined */
function modeIgnoreNull<T>(arr: (T | null | undefined)[]): T | null {
    const counts = new Map<string, number>();
    for (const v of arr) {
        if (v == null) continue;
        const k = String(v);
        counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    if (counts.size === 0) return null;
    let maxCount = 0;
    let modeVal: T | null = null;
    for (const [k, c] of counts) {
        if (c > maxCount) {
            maxCount = c;
            modeVal = JSON.parse(k) as T;
        }
    }
    return modeVal;
}

/** Mediana de un array de números (ordena y toma el central) */
function median(values: number[]): number | null {
    const sorted = values.filter(v => Number.isFinite(v)).sort((a, b) => a - b);
    if (sorted.length === 0) return null;
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * Calcula confidenceScore y reviewStatus según docs/speed-limits-policy.md
 * Reglas anti-falsos-20: límite 20 km/h en calles que deberían ser 30/50 → DUDOSA
 */
export function computeConfidenceAndReview(episodio: EpisodioExceso): {
    confidenceScore: number;
    reviewStatus: ReviewStatus;
} {
    let sourceScore =
        episodio.limitSource === 'osm' || episodio.limitSource === 'valhalla' || episodio.limitSource === 'default_by_roadClass'
            ? 1.0
            : episodio.limitSource === 'road_class_default'
              ? 0.5
              : episodio.limitSource === 'heuristic'
                ? 0.5
                : 0.2;
    if (episodio.limitSource === 'heuristic') sourceScore -= 0.2;
    if (episodio.limitSource === 'default' || episodio.limitSource === 'fallback') sourceScore -= 0.4;
    if (episodio.decision?.plausible === false) sourceScore -= 0.5;
    sourceScore = Math.max(0, sourceScore);

    const temporalScore =
        episodio.durationSeconds >= 8 && episodio.totalViolations >= 5 ? 1.0 : 0.5;
    const viaScore = episodio.osmWayId != null ? 0.8 : 0.5;
    let confidenceScore = Math.round((0.4 * sourceScore + 0.3 * temporalScore + 0.3 * viaScore) * 100) / 100;

    const isSuspicious20 =
        episodio.speedLimit === 20 &&
        ((episodio.limitSource !== 'valhalla' && episodio.limitSource !== 'osm') ||
            episodio.durationSeconds < 12 ||
            episodio.totalViolations < 8);

    if (isSuspicious20 || episodio.decision?.plausible === false) {
        confidenceScore = Math.min(confidenceScore, 0.5);
    }

    let reviewStatus: ReviewStatus;
    if (episodio.maxExcess < 5 || confidenceScore < 0.4) {
        reviewStatus = 'DESCARTADA';
    } else if (isSuspicious20 || episodio.decision?.plausible === false || episodio.decision?.needsReview) {
        reviewStatus = 'DUDOSA';
    } else if (
        episodio.limitSource === 'default' ||
        episodio.limitSource === 'fallback' ||
        episodio.limitSource === 'road_class_default'
    ) {
        reviewStatus = 'DUDOSA';
    } else if (
        confidenceScore >= 0.7 &&
        episodio.durationSeconds >= 8 &&
        episodio.totalViolations >= 5
    ) {
        reviewStatus = 'EVALUABLE';
    } else {
        reviewStatus = 'DUDOSA';
    }
    return { confidenceScore, reviewStatus };
}

/** Input mínimo para computeConfirmationStatusAndReasons (episodio o exceso individual) */
type ConfirmationInput = Pick<
    EpisodioExceso,
    | 'decision'
    | 'limitSource'
    | 'matchQuality'
    | 'gpsQuality'
    | 'speedQuality'
    | 'antiParallelRejected'
    | 'episodeConsistentPoints'
    | 'episodeMedianMatchDistance'
    | 'saltosViaEnVentana'
    | 'tipoVia'
> & { speedLimit?: number; maxSpeed?: number };

/**
 * Plan PR4: Calcula confirmationStatus y reasonCodes de forma determinista y auditable.
 * CONFIRMED: source valhalla/osm_explicit, matchQuality.acceptable, gpsQuality != BAD, speedQuality = VALID
 * NOT_CONFIRMED: MATCH_EXTRAPOLATED, MATCH_DISTANCE_HIGH, FALLBACK_LIMIT, LIMIT_INFERRED_FROM_VELOCITY, o falta evidencia
 * REJECTED solo evidencia de invalidez: ANTI_PARALLEL_ROAD, GPS_QUALITY_BAD, SPEED_QUALITY_MISSING, NO_EVIDENCE
 */
export function computeConfirmationStatusAndReasons(episodio: ConfirmationInput): {
    confirmationStatus: ConfirmationStatus;
    reasonCodes: ReasonCode[];
    promotedBySegmentConsistency?: boolean;
} {
    const reasons: ReasonCode[] = [];

    if (episodio.antiParallelRejected) {
        reasons.push('ANTI_PARALLEL_ROAD');
    }
    if (episodio.gpsQuality === 'BAD') {
        reasons.push('GPS_QUALITY_BAD');
    }
    if (episodio.speedQuality === 'MISSING') {
        reasons.push('SPEED_QUALITY_MISSING');
    }
    if (episodio.matchQuality?.matchType === 'extrapolated') {
        reasons.push('MATCH_EXTRAPOLATED');
    }
    if (episodio.matchQuality && (episodio.matchQuality.matchDistance ?? 999) > 30) {
        reasons.push('MATCH_DISTANCE_HIGH');
    }
    const rawSrc = episodio.decision?.source ?? episodio.limitSource;
    const src = rawSrc === 'osm' ? 'osm_explicit' : rawSrc;
    const rule = episodio.decision?.ruleApplied;
    if (rule === 'NO_EVIDENCE') {
        reasons.push('NO_EVIDENCE');
    }
    if (src === 'default' || rule === 'FALLBACK_URBANA_50') {
        reasons.push('FALLBACK_LIMIT');
    }
    // road_class_default: límite estimado por tipo de vía — es evidencia, pero no exacta
    if (src === 'road_class_default' || rule === 'ROAD_CLASS_DEFAULT') {
        reasons.push('FALLBACK_LIMIT');
    }
    if (rule === 'INFERRED_FROM_VELOCITY') {
        reasons.push('LIMIT_INFERRED_FROM_VELOCITY');
    }
    if (episodio.decision?.corridorConflict) {
        reasons.push('LIMIT_CONFLICT_WITH_CORRIDOR');
    }
    const speedLimit = episodio.speedLimit ?? (episodio as ExcesoVelocidad).limite ?? 0;
    const maxSpeedForRule = episodio.maxSpeed ?? (episodio as ExcesoVelocidad).velocidad ?? 0;
    const highway = (episodio.decision?.rawOsmTags as { highway?: string } | undefined)?.highway ?? '';
    const hw = highway.toLowerCase();
    if (['path', 'footway', 'cycleway'].includes(hw) && maxSpeedForRule > 40) {
        reasons.push('ANTI_PARALLEL_ROAD');
    }
    const maxSpeed = maxSpeedForRule;
    const tipoVia = episodio.tipoVia;
    if ((tipoVia as string) === 'unknown') {
        reasons.push('MISSING_ROADTYPE');
    }
    if (speedLimit <= 0) {
        reasons.push('MISSING_LIMIT');
    }
    if ((episodio.saltosViaEnVentana ?? 0) >= 3) {
        reasons.push('CONTINUITY_WEAK');
    }
    // Viterbi audit: transición alta (saltos motorway↔residential) indica continuidad débil
    if ((episodio.decision?.viterbiAudit?.transitionCost ?? 0) >= 50) {
        if (!reasons.includes('CONTINUITY_WEAK')) reasons.push('CONTINUITY_WEAK');
    }
    // Viterbi audit: emissionCost alto indica candidato poco coherente
    if ((episodio.decision?.viterbiAudit?.emissionCost ?? 0) > 80) {
        if (!reasons.includes('MATCH_DISTANCE_HIGH')) reasons.push('MATCH_DISTANCE_HIGH');
    }
    if (speedLimit <= 30 && maxSpeed >= 70) {
        reasons.push('LIMIT_VELOCITY_MISMATCH');
    }

    if (reasons.some(r => ['ANTI_PARALLEL_ROAD', 'GPS_QUALITY_BAD', 'SPEED_QUALITY_MISSING', 'NO_EVIDENCE'].includes(r))) {
        return { confirmationStatus: 'REJECTED', reasonCodes: reasons };
    }

    const sourceOk = src === 'valhalla' || src === 'default_by_roadClass' || src === 'osm_explicit' || (src as string) === 'osm_zone';
    const matchOk = episodio.matchQuality?.acceptable === true;
    const gpsOk = episodio.gpsQuality !== 'BAD';
    const speedOk = episodio.speedQuality !== 'MISSING';
    const ruleOk = rule !== 'NO_EVIDENCE';
    const noCorridorConflict = !episodio.decision?.corridorConflict;
    const continuityOk = (episodio.saltosViaEnVentana ?? 0) < 3 && (episodio.decision?.viterbiAudit?.transitionCost ?? 0) < 50;
    const emissionOk = (episodio.decision?.viterbiAudit?.emissionCost ?? 0) <= 80;
    const noLimitVelocityMismatch = !(speedLimit <= 30 && maxSpeed >= 70);
    const roadTypeOk = (tipoVia as string) !== 'unknown';
    const limitOk = speedLimit > 0;

    if (sourceOk && matchOk && gpsOk && speedOk && ruleOk && noCorridorConflict && continuityOk && emissionOk && noLimitVelocityMismatch && roadTypeOk && limitOk) {
        return { confirmationStatus: 'CONFIRMED', reasonCodes: [] };
    }

    // Promoción por consistencia de tramo: MATCH_DISTANCE_HIGH → CONFIRMED si evidencia de segmento
    const canPromoteBySegment =
        rule !== 'NO_EVIDENCE' &&
        reasons.includes('MATCH_DISTANCE_HIGH') &&
        (episodio.episodeConsistentPoints ?? 0) >= 3 &&
        episodio.episodeMedianMatchDistance != null &&
        episodio.episodeMedianMatchDistance <= 40 &&
        episodio.gpsQuality !== 'BAD' &&
        roadTypeOk &&
        limitOk;
    if (canPromoteBySegment) {
        const promotedReasons = reasons.filter(r => r !== 'MATCH_DISTANCE_HIGH');
        return { confirmationStatus: 'CONFIRMED', reasonCodes: promotedReasons, promotedBySegmentConsistency: true };
    }

    return { confirmationStatus: 'NOT_CONFIRMED', reasonCodes: reasons };
}

/**
 * Calcula confidenceScore y reviewStatus para un punto (exceso individual).
 * Usado en auditoría por punto antes de agrupar en episodios.
 */
function computePointConfidenceAndReview(exceso: ExcesoVelocidad): {
    confidenceScore: number;
    reviewStatus: ReviewStatus;
} {
    let sourceScore =
        exceso.limitSource === 'osm' || exceso.limitSource === 'valhalla' || exceso.limitSource === 'default_by_roadClass'
            ? 1.0
            : exceso.limitSource === 'road_class_default'
              ? 0.5
              : exceso.limitSource === 'heuristic'
                ? 0.5
                : 0.2;
    if (exceso.limitSource === 'heuristic') sourceScore -= 0.2;
    if (exceso.limitSource === 'default' || exceso.limitSource === 'fallback') sourceScore -= 0.4;
    if (exceso.decision?.plausible === false) sourceScore -= 0.5;
    sourceScore = Math.max(0, sourceScore);

    const temporalScore = 0.5; // Punto único: sin duración
    const viaScore = exceso.wayId != null ? 0.8 : 0.5;
    let confidenceScore = Math.round((0.4 * sourceScore + 0.3 * temporalScore + 0.3 * viaScore) * 100) / 100;

    const isSuspicious20 =
        exceso.limite === 20 &&
        ((exceso.limitSource !== 'valhalla' && exceso.limitSource !== 'osm' && exceso.limitSource !== 'default_by_roadClass') ||
            exceso.decision?.plausible === false);

    if (isSuspicious20 || exceso.decision?.plausible === false) {
        confidenceScore = Math.min(confidenceScore, 0.5);
    }

    let reviewStatus: ReviewStatus;
    if (exceso.exceso < 5 || confidenceScore < 0.4) {
        reviewStatus = 'DESCARTADA';
    } else if (isSuspicious20 || exceso.decision?.plausible === false || exceso.decision?.needsReview) {
        reviewStatus = 'DUDOSA';
    } else if (exceso.limitSource === 'default' || exceso.limitSource === 'fallback' || exceso.limitSource === 'road_class_default') {
        reviewStatus = 'DUDOSA';
    } else {
        reviewStatus = 'EVALUABLE';
    }
    return { confidenceScore, reviewStatus };
}

/** Construye explicación corta para auditoría por punto */
function buildPointExplanation(decision: SpeedLimitDecision): string {
    if (decision.ruleApplied === 'MIN_TRUCK_AND_ROAD' && decision.truckLimitDgt != null && decision.roadLimitReal != null) {
        return `min(DGT=${decision.truckLimitDgt}, road=${decision.roadLimitReal})`;
    }
    if (decision.ruleApplied === 'TRUCK_ONLY_DGT' && decision.truckLimitDgt != null) {
        return `DGT truckLimit=${decision.truckLimitDgt} (sin roadLimit)`;
    }
    if (decision.source === 'valhalla') return 'Valhalla edge.speed_limit';
    if (decision.source === 'default_by_roadClass') return 'DGT por roadClass (Valhalla sin maxspeed)';
    if (decision.source === 'road_class_default') return `Estimado por road_class (sin maxspeed ni OSM): ${decision.valhallaSnippet?.road_class ?? 'desconocido'}`;
    if (decision.source === 'osm_explicit') {
        const ms = decision.rawOsmTags?.maxspeed;
        const hw = decision.rawOsmTags?.highway ?? decision.rawOsmTags?.road_type;
        return `OSM maxspeed=${ms ?? '?'} highway=${hw ?? '?'}`;
    }
    if (decision.source === 'heuristic') return 'Fallback heuristic';
    return 'Fallback default 50';
}

/** Convierte ExcesoVelocidad a PointAuditRecord para auditoría */
export function excesoToPointAuditRecord(exceso: ExcesoVelocidad): PointAuditRecord {
    const { confidenceScore, reviewStatus } = computePointConfidenceAndReview(exceso);
    const decision = exceso.decision;
    const source = (decision?.source ?? (exceso.limitSource === 'valhalla' ? 'valhalla' : exceso.limitSource === 'default_by_roadClass' ? 'default_by_roadClass' : exceso.limitSource === 'road_class_default' ? 'road_class_default' : exceso.limitSource === 'osm' ? 'osm_explicit' : 'default')) as LimitSource;
    const ruleApplied = (decision?.ruleApplied ?? 'FALLBACK_URBANA_50') as LimitRule;
    const rawOsmTags = decision?.rawOsmTags
        ? { ...decision.rawOsmTags, highway: decision.rawOsmTags.highway, zone_maxspeed: decision.rawOsmTags.zone_maxspeed }
        : undefined;
    const explanation = decision ? buildPointExplanation(decision) : 'Fallback default 50';

    return {
        lat: exceso.lat,
        lon: exceso.lon,
        timestamp: exceso.timestamp.toISOString(),
        limitSource: source,
        speedLimit: exceso.limite,
        confidenceScore,
        reviewStatus,
        wayId: exceso.wayId ?? null,
        roadClass: decision?.valhallaSnippet?.road_class ?? (rawOsmTags?.highway as string) ?? null,
        rawOsmTags: rawOsmTags as Record<string, unknown> | undefined,
        ruleApplied,
        explanation,
        gpsQuality: exceso.gpsQuality as PointAuditRecord['gpsQuality'],
        speedQuality: exceso.speedQuality,
        gpsHdop: exceso.gpsHdop ?? null,
        gpsNumSats: exceso.gpsNumSats ?? null,
        gpsFix: exceso.gpsFix ?? null,
        valhallaRoadClass: exceso.matchQuality?.roadClass ?? null
    };
}

// ============================================================================
// DETECCIÓN DE TIPO DE VÍA
// ============================================================================

/**
 * Determinar tipo de vía por velocidad observada (heurística conservadora)
 * Nota: Sustituir por integración con TomTom cuando esté disponible
 */
export function detectarTipoVia(velocidadObservada?: number): TipoVia {
    const v = Number(velocidadObservada) || 0;
    if (v >= 95) return 'AUTOPISTA_AUTOVIA';
    if (v >= 75) return 'CONVENCIONAL_INTERURBANO';
    if (v >= 45) return 'URBANA_2_CARRILES';
    if (v >= 25) return 'URBANA_1_CARRIL';
    if (v >= 15) return 'PLATAFORMA_UNICA';
    return 'NO_PAVIMENTADA';
}

// Resolver límite efectivo considerando rotativo y parque
export function resolverLimiteVelocidad(
    tipoVia: TipoVia,
    rotativoOn: boolean,
    inPark: boolean
): number {
    if (inPark) return 20; // km/h dentro del parque
    const base = LIMITES_CAMIONES[tipoVia];
    // rotativoOn no añade tolerancia: se aplica el límite base siempre
    return base;
}

// Validar velocidad (km/h)
export function esVelocidadValida(speed: number): boolean {
    if (!isFinite(speed)) return false;
    if (speed <= 0) return false;
    if (speed > 160) return false; // descartar outliers
    return true;
}

// Distancia euclídea aproximada en grados (para deduplicar localmente)
function distancia2(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const dlat = lat1 - lat2;
    const dlon = lon1 - lon2;
    return dlat * dlat + dlon * dlon;
}

// Distancia Haversine en km
/**
 * @deprecated Usar haversineDistanceKm de src/utils/geo.ts
 */
function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
    return haversineDistanceKm(lat1, lon1, lat2, lon2);
}

interface SpeedLimitCacheEntry {
    lat: number;
    lon: number;
    speedLimit: number;
    roadType: string;
    /** Origen del límite: osm, heuristic, default, fallback, valhalla, default_by_roadClass (DGT por roadClass) */
    limitSource: 'osm' | 'heuristic' | 'default' | 'fallback' | 'valhalla' | 'default_by_roadClass' | 'road_class_default';
    timestamp: number;
    rawOsmTags?: { maxspeed?: number | null; road_type?: string | null; highway?: string | null; zone_maxspeed?: string | null };
    truckLimitDgt?: number;
    roadLimitReal?: number | null;
    roadLimitSource?: 'wayId' | 'spatial' | 'valhalla' | null;
}

/** Valida plausibilidad del límite (plan Speed Limit Auditable System) */
export function isLimitPlausible(limit: number, roadClass: string, observedSpeed: number): boolean {
    if (limit < 20) return false;
    // roadClass debe ser highway crudo (living_street, residential, etc.) cuando venga de OSM
    const hw = (roadClass || '').toLowerCase();
    const allowedFor20 = ['living_street', 'pedestrian', 'path', 'service'].includes(hw);
    if (limit === 20 && !allowedFor20) return false;
    if (limit > 90 && (hw === 'residential' || hw === 'living_street')) return false;
    if (observedSpeed > 60 && limit === 20) return false;
    return true;
}

/**
 * Caso especial 20 km/h: solo permitir con evidencia explícita.
 * En primary/secondary/tertiary/residential sin maxspeed=20 → fallback 30.
 */
export function resolveLimit20WithEvidence(
    limit: number,
    rawOsmTags?: { maxspeed?: number; highway?: string; zone_maxspeed?: string },
    valhallaRoadClass?: string
): { finalLimit: number; plausible: boolean; needsReview: boolean; reason?: string } {
    if (limit !== 20) return { finalLimit: limit, plausible: true, needsReview: false };
    const highway = (rawOsmTags?.highway || valhallaRoadClass || '').toLowerCase();
    const maxspeed = rawOsmTags?.maxspeed;
    const zone = rawOsmTags?.zone_maxspeed || '';
    const hasExplicit20 = maxspeed === 20 || zone.includes('zone20');
    const allowedFor20 = ['living_street', 'pedestrian', 'path', 'service', 'platform'].includes(highway);
    if (hasExplicit20 || allowedFor20) return { finalLimit: 20, plausible: true, needsReview: false };
    if (['primary', 'secondary', 'tertiary', 'residential', 'unclassified'].includes(highway) && !hasExplicit20) {
        return { finalLimit: 30, plausible: false, needsReview: true, reason: 'limit20_rejected_fallback_30' };
    }
    return { finalLimit: 20, plausible: false, needsReview: true, reason: 'limit20_dubious_needs_review' };
}

/** Construye SpeedLimitDecision para auditoría (plan Speed Limit Auditable System) */
function buildSpeedLimitDecision(
    finalLimit: number,
    rawSource: 'osm' | 'heuristic' | 'default' | 'fallback' | 'valhalla' | 'default_by_roadClass' | 'road_class_default',
    valhallaResult: { speedLimit: number | null; wayId: number | null; roadClass?: string | null; matchDistance?: number | null; matchType?: string | null } | null,
    osmResult: { rawOsmTags?: { maxspeed?: number | null; road_type?: string | null; highway?: string | null; zone_maxspeed?: string | null }; truckLimitDgt?: number; roadLimitReal?: number | null; roadLimitSource?: 'wayId' | 'spatial' | 'valhalla' | null } | null,
    observedSpeed: number,
    ruleOverride?: LimitRule
): SpeedLimitDecision {
    let source: LimitSource;
    let ruleApplied: LimitRule;
    const valhallaSnippet = valhallaResult
        ? {
              wayId: valhallaResult.wayId ?? null,
              speed_limit: valhallaResult.speedLimit ?? null,
              road_class: valhallaResult.roadClass ?? null,
              matchDistance: valhallaResult.matchDistance ?? null
          }
        : undefined;
    const rawOsmTags = osmResult?.rawOsmTags;
    const rawOsmTagsForDecision = rawOsmTags
        ? {
              maxspeed: rawOsmTags.maxspeed,
              road_type: rawOsmTags.road_type,
              highway: rawOsmTags.highway,
              zone_maxspeed: rawOsmTags.zone_maxspeed,
              truckLimitDgt: (rawOsmTags as Record<string, unknown>).truckLimitDgt,
              roadLimitReal: (rawOsmTags as Record<string, unknown>).roadLimitReal,
              roadLimitSource: (rawOsmTags as Record<string, unknown>).roadLimitSource,
              hadWayIdResult: (rawOsmTags as Record<string, unknown>).hadWayIdResult,
              hadOsmSpatialResult: (rawOsmTags as Record<string, unknown>).hadOsmSpatialResult,
              osmSpatialSourceOsm: (rawOsmTags as Record<string, unknown>).osmSpatialSourceOsm
          }
        : undefined;

    // Usar ruleOverride si viene de CanonicalLimitResolver (Plan PR3)
    if (ruleOverride) {
        ruleApplied = ruleOverride;
        if (rawSource === 'valhalla') source = 'valhalla';
        else if (rawSource === 'default_by_roadClass') source = 'default_by_roadClass';
        else if (rawSource === 'road_class_default') source = 'road_class_default';
        else if (rawSource === 'osm') source = 'osm_explicit';
        else if (rawSource === 'heuristic') source = 'heuristic';
        else source = 'default';
    } else if (rawSource === 'road_class_default') {
        source = 'road_class_default';
        ruleApplied = 'ROAD_CLASS_DEFAULT';
    } else if (rawSource === 'valhalla' && (valhallaResult?.speedLimit == null || valhallaResult.speedLimit <= 0)) {
        source = 'default';
        ruleApplied = 'FALLBACK_URBANA_50';
    } else if (rawSource === 'valhalla') {
        source = 'valhalla';
        ruleApplied = 'VALHALLA_EDGE_SPEED_LIMIT';
    } else if (rawSource === 'default_by_roadClass') {
        source = 'default_by_roadClass';
        ruleApplied = 'VALHALLA_NO_SPEEDLIMIT_TAG';
    } else if (rawSource === 'osm') {
        source = 'osm_explicit';
        ruleApplied = valhallaResult?.wayId != null ? 'OSM_FROM_VALHALLA_WAY' : valhallaResult ? 'VALHALLA_NO_SPEEDLIMIT_TAG' : 'OSM_MAXSPEED_EXPLICIT';
    } else if (rawSource === 'heuristic') {
        source = 'heuristic';
        ruleApplied = valhallaResult ? 'VALHALLA_NO_SPEEDLIMIT_TAG' : 'INFERRED_FROM_VELOCITY';
    } else {
        source = 'default';
        ruleApplied = 'FALLBACK_URBANA_50';
    }

    // Usar highway (crudo OSM) cuando disponible para isLimitPlausible
    const roadClass = (valhallaResult?.roadClass as string) || (rawOsmTags?.highway as string) || (rawOsmTags?.road_type as string) || '';
    const plausible = isLimitPlausible(finalLimit, roadClass, observedSpeed);
    const matchExtrapolated = valhallaResult?.matchType === 'extrapolated';
    const matchFar = (valhallaResult?.matchDistance ?? 0) > 30;
    const needsReview = !plausible || source === 'default' || source === 'heuristic' || matchExtrapolated || matchFar;

    return {
        finalLimit,
        source,
        ruleApplied,
        truckLimitDgt: osmResult?.truckLimitDgt,
        roadLimitReal: osmResult?.roadLimitReal,
        roadLimitSource: osmResult?.roadLimitSource,
        rawOsmTags: rawOsmTagsForDecision,
        valhallaSnippet,
        plausible,
        needsReview
    };
}

const SPEED_LIMIT_CACHE_MAX_DISTANCE2 = Math.pow(0.005, 2); // ≈550 m (más hits en rutas)
const SPEED_LIMIT_CACHE_MAX_AGE_MS = 120_000; // 2 minutos

let lastSpeedLimitEntry: SpeedLimitCacheEntry | null = null;
let cacheHitCount = 0;
let cacheMissCount = 0;
let lastLogTime = 0;
const LOG_INTERVAL_MS = 5000; // Log cada 5 segundos

export async function obtenerLimiteVelocidadOptimizado(
    lat: number,
    lon: number,
    observedVelocity?: number
): Promise<SpeedLimitCacheEntry | null> {
    const now = Date.now();

    // Usar cache espacial siempre (observedVelocity solo afecta fallback heurístico)
    if (lastSpeedLimitEntry) {
        const age = now - lastSpeedLimitEntry.timestamp;
        const distanceSquared = distancia2(lat, lon, lastSpeedLimitEntry.lat, lastSpeedLimitEntry.lon);

        if (age <= SPEED_LIMIT_CACHE_MAX_AGE_MS && distanceSquared <= SPEED_LIMIT_CACHE_MAX_DISTANCE2) {
            cacheHitCount++;
            if (now - lastLogTime >= LOG_INTERVAL_MS) {
                logger.debug(`[SpeedAnalyzer] Cache hits: ${cacheHitCount}, misses: ${cacheMissCount}`, {
                    cacheHitRate: `${((cacheHitCount / (cacheHitCount + cacheMissCount)) * 100).toFixed(1)}%`
                });
                lastLogTime = now;
            }
            return lastSpeedLimitEntry;
        }
    }

    try {
        const info = await localSpeedLimitService.obtenerLimiteVelocidad(lat, lon, observedVelocity);
        const entry: SpeedLimitCacheEntry = {
            lat,
            lon,
            speedLimit: Number(info.speedLimit) || 0,
            roadType: info.roadType || 'unknown',
            limitSource: info.source as 'osm' | 'heuristic' | 'default',
            timestamp: now,
            rawOsmTags: info.rawOsmTags
        };
        lastSpeedLimitEntry = entry;
        cacheMissCount++;

        if (now - lastLogTime >= LOG_INTERVAL_MS) {
            logger.debug(`[SpeedAnalyzer] Límite obtenido`, {
                lat,
                lon,
                speedLimit: entry.speedLimit,
                source: info.source,
                cacheHits: cacheHitCount,
                cacheMisses: cacheMissCount
            });
            lastLogTime = now;
        }

        return entry;
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.debug('Error obteniendo límite de velocidad', { error: message });
        return null;
    }
}

// ============================================================================
// ANÁLISIS DE VELOCIDADES
// ============================================================================

/**
 * Detectar excesos de velocidad en una sesión
 * ✅ MEJORADO: Aplica suavizado de señales antes de detectar excesos
 */
export async function detectarExcesosSesion(
    sessionId: string,
    from?: Date | string,
    to?: Date | string,
    options?: {
        applySmoothing?: boolean;
        smoothingMethod?: SmoothingMethod;
        smoothingWindowSeconds?: number;
        /** Si true, omite consultas OSM espaciales (solo wayIds). Puntos sin wayId → NO_EVIDENCE. Útil para scripts de regeneración masiva. */
        skipSpatialFetch?: boolean;
        organizationId?: string;
    }
): Promise<{ excesos: ExcesoVelocidad[]; noEvidencePoints: NoEvidencePoint[]; valhallaFailed?: boolean; sessionDiagnostics?: SessionDiagnostics }> {

    const dateFrom = from ? new Date(from) : undefined;
    const dateTo = to ? new Date(to) : undefined;
    const {
        applySmoothing = true,
        smoothingMethod = 'mean',
        smoothingWindowSeconds = 1.0,
        skipSpatialFetch = false,
        organizationId
    } = options || {};

    // ✅ Evitar prisma.session / gpsMeasurement / rotativoMeasurement (cliente puede tener columna 'existe' desincronizada).
    // Cargar sesión y mediciones por SQL raw con solo columnas que existen en la BD.
    const sessionRows = organizationId
        ? await prisma.$queryRaw<Array<{ id: string; vehicleId: string }>>`
            SELECT id, "vehicleId" FROM "Session" WHERE id = ${sessionId} AND "organizationId" = ${organizationId} LIMIT 1
          `
        : await prisma.$queryRaw<Array<{ id: string; vehicleId: string }>>`
            SELECT id, "vehicleId" FROM "Session" WHERE id = ${sessionId} LIMIT 1
          `;
    const sessionRow = sessionRows[0] ?? null;
    if (!sessionRow) return { excesos: [], noEvidencePoints: [], sessionDiagnostics: undefined };

    type GpsRow = {
        id: string;
        latitude: number;
        longitude: number;
        speed: number;
        timestamp: Date;
        sessionId: string;
        hdop?: number | null;
        satellites?: number | null;
        fix?: string | null;
    };
    type RotativoRow = { id: string; sessionId: string; timestamp: Date; state: string };

    const gpsConditions = ['"sessionId" = $1'];
    const gpsParams: (string | Date)[] = [sessionId];
    if (dateFrom) {
        gpsConditions.push('"timestamp" >= $' + (gpsParams.length + 1));
        gpsParams.push(dateFrom);
    }
    if (dateTo) {
        gpsConditions.push('"timestamp" <= $' + (gpsParams.length + 1));
        gpsParams.push(dateTo);
    }
    if (organizationId) {
        gpsConditions.push(`EXISTS (SELECT 1 FROM "Session" s WHERE s.id = "GpsMeasurement"."sessionId" AND s."organizationId" = $${gpsParams.length + 1})`);
        gpsParams.push(organizationId);
    }
    const gpsWhereClause = gpsConditions.join(' AND ');

    const rotativoParams: string[] = [sessionId];
    const rotativoOrgCondition = organizationId
        ? ` AND EXISTS (SELECT 1 FROM "Session" s WHERE s.id = "RotativoMeasurement"."sessionId" AND s."organizationId" = $2)`
        : '';
    if (organizationId) rotativoParams.push(organizationId);

    const [gpsRows, rotativoRows] = await Promise.all([
        prisma.$queryRawUnsafe<GpsRow[]>(
            `SELECT id, latitude, longitude, speed, timestamp, "sessionId", hdop, satellites, fix FROM "GpsMeasurement" WHERE ${gpsWhereClause} ORDER BY "timestamp" ASC`,
            ...gpsParams
        ),
        prisma.$queryRawUnsafe<RotativoRow[]>(
            `SELECT id, "sessionId", timestamp, state FROM "RotativoMeasurement" WHERE "sessionId" = $1${rotativoOrgCondition} ORDER BY "timestamp" ASC`,
            ...rotativoParams
        )
    ]);

    const GpsMeasurement = gpsRows as GpsRow[];
    const RotativoMeasurement = rotativoRows as Array<{ id: string; sessionId: string; timestamp: Date; state: string }>;

    const session = {
        id: sessionRow.id,
        Vehicle: { id: sessionRow.vehicleId },
        GpsMeasurement,
        RotativoMeasurement
    };

    // Crear mapa de estado rotativo
    const rotativoMap = new Map<number, string>();
    session.RotativoMeasurement.forEach(r => {
        rotativoMap.set(r.timestamp.getTime(), r.state);
    });

    // Precomputar velocidades si faltan usando Haversine entre puntos consecutivos
    // Plan PR1: Haversine SOLO si puntos no BAD y dt razonable; si no, speedQuality=MISSING (no incluir)
    type SpeedDataItem = {
        timestamp: Date;
        speed: number;
        gps: GpsRow;
        gpsQuality: string;
        speedQuality: 'VALID' | 'MISSING';
        gpsHdop?: number | null;
        gpsNumSats?: number | null;
        gpsFix?: string | null;
    };
    const speedData: SpeedDataItem[] = [];

    for (let i = 0; i < session.GpsMeasurement.length; i++) {
        const gps = session.GpsMeasurement[i];
        const prev = i > 0 ? session.GpsMeasurement[i - 1] : null;
        const gpsQuality = computeGpsQuality(gps.hdop, gps.satellites, gps.fix);
        const prevGpsQuality = prev ? computeGpsQuality(prev.hdop, prev.satellites, prev.fix) : null;

        // Velocidad observada o calculada por Haversine SOLO si puntos no BAD y dt razonable
        let speed = Number(gps.speed) || 0;
        let speedQuality: 'VALID' | 'MISSING' = 'VALID';
        if (!esVelocidadValida(speed) && prev) {
            const dtSec = Math.max(0, Math.floor((gps.timestamp.getTime() - prev.timestamp.getTime()) / 1000));
            const canUseHaversine =
                gpsQuality !== 'BAD' &&
                prevGpsQuality !== 'BAD' &&
                dtSec > 0 &&
                dtSec <= 120 &&
                dtSec < 300; // salto GPS
            if (canUseHaversine) {
                const dKm = haversineKm(prev.latitude, prev.longitude, gps.latitude, gps.longitude);
                const calcKmh = dKm * (3600 / dtSec);
                if (isFinite(calcKmh)) speed = calcKmh;
            } else {
                speedQuality = 'MISSING';
            }
        }

        if (esVelocidadValida(speed) && speedQuality !== 'MISSING') {
            speedData.push({
                timestamp: gps.timestamp,
                speed,
                gps,
                gpsQuality,
                speedQuality,
                gpsHdop: gps.hdop ?? null,
                gpsNumSats: gps.satellites ?? null,
                gpsFix: gps.fix ?? null
            });
        }
    }

    // ✅ MEJORADO: Aplicar suavizado si está habilitado
    let processedSpeedData = speedData;
    if (applySmoothing && speedData.length > 3) {
        const signalData = speedData.map(d => ({
            timestamp: d.timestamp,
            speed: d.speed
        }));

        const smoothed = SignalProcessingService.applySmoothing(
            signalData,
            ['speed'],
            smoothingMethod,
            smoothingWindowSeconds,
            SignalProcessingService.estimateSamplingRate(signalData)
        );

        // Actualizar velocidades suavizadas
        processedSpeedData = speedData.map((d, idx) => {
            const smoothedItem = smoothed[idx];
            const speedVal = smoothedItem?.speed ?? d.speed;
            return {
                ...d,
                speed: typeof speedVal === 'number' ? speedVal : d.speed
            };
        });
    }

    const excesos: ExcesoVelocidad[] = [];
    const noEvidencePoints: NoEvidencePoint[] = [];
    let ultimoExceso: ExcesoVelocidad | null = null;

    /** Umbral mínimo de velocidad para persistir NO_EVIDENCE (auditoría). Por debajo no es exceso potencial. */
    const NO_EVIDENCE_SPEED_THRESHOLD_KMH = 50;

    // Contadores para diagnóstico
    let cntNoEvidenceSkip = 0;
    let cntInvalidSpeed = 0;
    let cntBelowThreshold = 0;
    let cntOutlier = 0;
    let cntAboveLimit = 0;

    // Histeresis (sticky limit): mantener límite anterior 5 s antes de aceptar cambio (evita flip-flops por matching)
    const HYSTERESIS_MS = 5000;
    let lastLimit: number | null = null;
    let lastLimitTimestamp = 0;
    let lastLimitSource: 'osm' | 'heuristic' | 'default' | 'fallback' | 'valhalla' | 'default_by_roadClass' | 'road_class_default' = 'fallback';
    let lastRuleApplied: LimitRule = 'FALLBACK_URBANA_50';
    let lastValhallaResult: { speedLimit: number | null; wayId: number | null; roadClass?: string | null; matchDistance?: number | null; matchType?: string | null } | null | undefined = null;
    let lastLimiteInfo: SpeedLimitCacheEntry | null | undefined = null;

    // Valhalla map-matching: obtener límites por trace (chunking con solape)
    const tracePoints = processedSpeedData.map((d) => ({
        lat: d.gps.latitude,
        lon: d.gps.longitude
    }));
    const valhallaResponse = await getTraceAttributes(tracePoints);
    const valhallaResults = valhallaResponse.results;
    const valhallaFailed = valhallaResponse.valhallaFailed ?? false;

    // Pre-cargar OSM por wayId (batch)
    const wayIds = [...new Set(
        (valhallaResults ?? []).map((r) => r?.wayId).filter((id): id is number => id != null && id > 0)
    )];
    logger.info('[SpeedAnalyzer] Valhalla ok, cargando OSM', { wayIds: wayIds.length });
    const wayIdMap = await localSpeedLimitService.obtenerLimitesPorWayIds(wayIds);
    logger.info('[SpeedAnalyzer] Batch wayIds ok', { hits: wayIdMap.size });

    // Pre-cargar OSM espacial top3 por celda (Speed Engine v3.2: chunks de 200 en toda la sesión)
    const spatialCache = new Map<string, SpatialCandidate[]>();
    const SPATIAL_CHUNK_SIZE = 200;
    if (!skipSpatialFetch && tracePoints.length > 0) {
        for (let offset = 0; offset < tracePoints.length; offset += SPATIAL_CHUNK_SIZE) {
            const chunk = tracePoints.slice(offset, offset + SPATIAL_CHUNK_SIZE);
            for (const [key, candidates] of await localSpeedLimitService.obtenerTopKLimitesBatch(chunk, 3, SPATIAL_CHUNK_SIZE)) {
                spatialCache.set(key, candidates);
            }
        }
        logger.info('[SpeedAnalyzer] OSM espacial ok (chunks)', { chunks: Math.ceil(tracePoints.length / SPATIAL_CHUNK_SIZE), celdasUnicas: spatialCache.size, totalPuntos: tracePoints.length });
    } else if (skipSpatialFetch && tracePoints.length > 0) {
        logger.info('[SpeedAnalyzer] OSM espacial omitido (--skip-spatial)', { puntos: tracePoints.length });
    }

    // Precomputar corredor dominante por punto (ventana deslizante) para filtro spatial estable
    const DOMINANT_WINDOW = 25;
    const dominantRoadClassPerPoint: (string | null)[] = [];
    for (let idx = 0; idx < processedSpeedData.length; idx++) {
        const start = Math.max(0, idx - DOMINANT_WINDOW);
        const end = Math.min(processedSpeedData.length, idx + DOMINANT_WINDOW + 1);
        const counts = new Map<string, number>();
        for (let i = start; i < end; i++) {
            const rc = valhallaResults?.[i]?.roadClass;
            if (rc && typeof rc === 'string') {
                const family = isHighRoadClass(rc) ? 'motorway' : isLowRoadClass(rc) ? 'low' : 'other';
                counts.set(family, (counts.get(family) ?? 0) + 1);
            }
        }
        let dominant: string | null = null;
        let maxCount = 0;
        for (const [family, c] of counts) {
            if (c > maxCount) {
                maxCount = c;
                dominant = family;
            }
        }
        dominantRoadClassPerPoint.push(dominant === 'motorway' ? 'motorway' : null);
    }

    // Prepass 1: canonical + candidates por punto (Speed Engine v3.0)
    type PerPointData = {
        canonical: import('./CanonicalLimitResolver').CanonicalLimitResult;
        candidates: SegmentCandidate[];
        spatialCandidates: SpatialCandidate[];
        effectiveCanonical?: import('./CanonicalLimitResolver').CanonicalLimitResult;
        consistencyDecision?: import('../types/speedLimit').ConsistencyDecision;
        corridorInfo?: CorridorInfo;
        viterbiAudit?: ViterbiPointAudit;
        /** Diagnóstico: OSM wayId encontrado en road_speed_limits */
        hadWayIdResult: boolean;
        /** Diagnóstico: OSM espacial (top3) con datos */
        hadOsmSpatialResult: boolean;
        /** Diagnóstico: osmSpatialResult.source === 'osm' (siempre true cuando hay datos) */
        osmSpatialSourceOsm: boolean;
    };
    const perPointData: PerPointData[] = [];
    for (let idx = 0; idx < processedSpeedData.length; idx++) {
        const dataPoint = processedSpeedData[idx];
        const gps = dataPoint.gps;
        const speed = dataPoint.speed;
        const valhallaResult = valhallaResults?.[idx];
        const antiParallelRoad = valhallaResult != null && isValhallaInconsistent(
            valhallaResult.roadClass ?? null,
            speed,
            valhallaResult.matchDistance ?? null,
            valhallaResult.matchType ?? null,
            valhallaResult.speedLimit ?? null
        );
        // Si Valhalla fue rechazado por anti-paralela, preservamos roadClass para el fallback
        // road_class_default (paso 3.5 del resolver). speedLimit=null para que no se use como límite real.
        const valhallaInput = antiParallelRoad
            ? (valhallaResult?.roadClass ? {
                speedLimit: null,
                wayId: null,
                roadClass: valhallaResult.roadClass,
                matchDistance: null,
                matchType: null
            } : null)
            : (valhallaResult ? {
                speedLimit: valhallaResult.speedLimit ?? null,
                wayId: valhallaResult.wayId ?? null,
                roadClass: valhallaResult.roadClass ?? null,
                matchDistance: valhallaResult.matchDistance ?? null,
                matchType: valhallaResult.matchType ?? null
            } : null);
        const wayIdResult = valhallaResult?.wayId != null ? wayIdMap.get(valhallaResult.wayId) ?? null : null;
        const cellKey = `${gps.latitude.toFixed(4)}_${gps.longitude.toFixed(4)}`;
        const top3 = spatialCache.get(cellKey) ?? [];
        // Filtro motorway/trunk: rechazar spatial con highway incompatible (vía paralela / servicio)
        const corridorIsMotorway = dominantRoadClassPerPoint[idx] === 'motorway';
        const SPATIAL_REJECT_HIGHWAY = ['path', 'footway', 'cycleway', 'track', 'service', 'residential', 'parking_aisle'];
        const filteredTop3 = corridorIsMotorway
            ? top3.filter((sp) => {
                  const hw = (sp.highway ?? sp.rawOsmTags?.highway ?? '').toLowerCase();
                  return !SPATIAL_REJECT_HIGHWAY.includes(hw);
              })
            : top3;
        // No fallback: si el filtro rechazó todo, no usar spatial (evitar path/footway en motorway)
        const effectiveTop3 = filteredTop3;
        const osmSpatialResult = effectiveTop3.length > 0
            ? {
                  lat: 0,
                  lon: 0,
                  speedLimit: effectiveTop3[0].speedLimit,
                  roadType: effectiveTop3[0].roadType,
                  source: 'osm' as const,
                  timestamp: new Date(),
                  rawOsmTags: effectiveTop3[0].rawOsmTags
              }
            : null;
        const canonical = resolveCanonicalLimitSync(valhallaInput, wayIdResult, osmSpatialResult, speed);

        const candidates: SegmentCandidate[] = [];
        const valhallaMatchOk = !antiParallelRoad && valhallaResult && valhallaResult.roadClass && (valhallaResult.matchDistance ?? 999) < 30 && valhallaResult.matchType !== 'extrapolated';
        if (valhallaMatchOk) {
            candidates.push({
                source: 'valhalla_edge',
                wayId: valhallaResult.wayId ?? null,
                roadClass: valhallaResult.roadClass ?? null,
                speedLimit: canonical.speedLimit,
                roadType: canonical.roadType,
                matchDistance: (valhallaResult.matchDistance ?? 999) as number,
                ruleApplied: canonical.ruleApplied,
                matchType: (valhallaResult.matchType as 'matched' | 'interpolated' | 'extrapolated') ?? null,
                truckLimitDgt: canonical.truckLimitDgt,
                roadLimitReal: canonical.roadLimitReal,
                roadLimitSource: canonical.roadLimitSource ?? null
            });
        }
        if (wayIdResult && valhallaResult?.wayId != null) {
            const truckLimit = getSpeedLimitForRoadType(wayIdResult.roadType as import('../config/speedLimits').RoadTypeCode);
            const roadLimit = (wayIdResult.rawOsmTags?.maxspeed ?? wayIdResult.speedLimit) > 0
                ? (wayIdResult.rawOsmTags?.maxspeed ?? wayIdResult.speedLimit)!
                : null;
            const finalLimit = roadLimit != null ? Math.min(truckLimit, roadLimit) : truckLimit;
            const ruleApplied: LimitRule = roadLimit != null ? 'MIN_TRUCK_AND_ROAD' : 'TRUCK_ONLY_DGT';
            candidates.push({
                source: 'valhalla_way',
                wayId: valhallaResult.wayId,
                roadClass: valhallaResult.roadClass ?? null,
                speedLimit: finalLimit,
                roadType: wayIdResult.roadType,
                matchDistance: (valhallaResult.matchDistance ?? 999) as number,
                ruleApplied,
                rawOsmTags: wayIdResult.rawOsmTags,
                truckLimitDgt: truckLimit,
                roadLimitReal: roadLimit,
                roadLimitSource: roadLimit != null ? 'wayId' : null
            });
        }
        for (const sp of effectiveTop3) {
            const truckLimit = getSpeedLimitForRoadType(sp.roadType as import('../config/speedLimits').RoadTypeCode);
            const roadLimit = (sp.maxspeed ?? sp.rawOsmTags?.maxspeed ?? sp.speedLimit) > 0
                ? (sp.maxspeed ?? sp.rawOsmTags?.maxspeed ?? sp.speedLimit)!
                : null;
            const finalLimit = roadLimit != null ? Math.min(truckLimit, roadLimit) : truckLimit;
            const ruleApplied: LimitRule = roadLimit != null ? 'MIN_TRUCK_AND_ROAD' : 'TRUCK_ONLY_DGT';
            candidates.push({
                source: 'osm_spatial',
                speedLimit: finalLimit,
                roadType: sp.roadType,
                matchDistance: sp.distM,
                ruleApplied,
                rawOsmTags: sp.rawOsmTags,
                truckLimitDgt: truckLimit,
                roadLimitReal: roadLimit,
                roadLimitSource: roadLimit != null ? 'spatial' : null
            });
        }
        perPointData.push({
            canonical,
            candidates,
            spatialCandidates: effectiveTop3,
            hadWayIdResult: wayIdResult != null,
            hadOsmSpatialResult: osmSpatialResult != null,
            osmSpatialSourceOsm: osmSpatialResult?.source === 'osm'
        });
    }

    // Prepass 2: Viterbi (ContinuityPathResolver) — motor único, siempre
    const continuityInput = perPointData.map((pd, idx) => ({
        speed: processedSpeedData[idx]?.speed ?? 0,
        candidates: pd.candidates
    }));
    const continuityResults = resolveByContinuity(continuityInput);
    for (let idx = 0; idx < perPointData.length; idx++) {
        const r = continuityResults[idx]!;
        const candidate = r.candidate;
        perPointData[idx]!.effectiveCanonical = {
            speedLimit: r.speedLimit,
            roadType: r.roadType,
            source: r.source,
            ruleApplied: r.ruleApplied,
            rawOsmTags: candidate.rawOsmTags as import('./CanonicalLimitResolver').CanonicalLimitResult['rawOsmTags'],
            truckLimitDgt: candidate.truckLimitDgt ?? perPointData[idx]!.canonical.truckLimitDgt,
            roadLimitReal: candidate.roadLimitReal ?? perPointData[idx]!.canonical.roadLimitReal,
            roadLimitSource: candidate.roadLimitSource ?? perPointData[idx]!.canonical.roadLimitSource
        };
        perPointData[idx]!.consistencyDecision = {
            resolvedCandidate: candidate,
            overrideApplied: r.source !== perPointData[idx]!.canonical.source,
            windowConsistency: { dominantSpeedLimit: 0, dominantWayId: null, dominantRoadClass: null, dominantRatio: 0, medianMatchDistance: 0, pointCount: 0, hasConflict: false },
            candidatesConsidered: perPointData[idx]!.candidates
        };
        perPointData[idx]!.viterbiAudit = r.audit;
    }
    const trajectoryPoints: TrajectoryPoint[] = perPointData.map((pd, idx) => {
        const dataPoint = processedSpeedData[idx];
        if (!dataPoint) {
            const fallback = processedSpeedData[0];
            if (!fallback) throw new Error('processedSpeedData empty');
            const effective = pd.effectiveCanonical ?? pd.canonical;
            return {
                idx,
                lat: fallback.gps.latitude,
                lon: fallback.gps.longitude,
                timestamp: fallback.gps.timestamp,
                speed: 0,
                wayId: valhallaResults?.[idx]?.wayId ?? null,
                roadClass: valhallaResults?.[idx]?.roadClass ?? null,
                effectiveCanonical: { speedLimit: effective.speedLimit, source: effective.source, ruleApplied: effective.ruleApplied }
            };
        }
        const gps = dataPoint.gps;
        const valhallaResult = valhallaResults?.[idx];
        const effective = pd.effectiveCanonical ?? pd.canonical;
        return {
            idx,
            lat: gps.latitude,
            lon: gps.longitude,
            timestamp: gps.timestamp,
            speed: dataPoint.speed,
            wayId: valhallaResult?.wayId ?? null,
            roadClass: valhallaResult?.roadClass ?? null,
            effectiveCanonical: {
                speedLimit: effective.speedLimit,
                source: effective.source,
                ruleApplied: effective.ruleApplied
            }
        };
    });
    const corridors = buildCorridors(trajectoryPoints);
    const corridorMap = assignCorridorToPoints(trajectoryPoints, corridors);
    for (let idx = 0; idx < perPointData.length; idx++) {
        perPointData[idx].corridorInfo = corridorMap.get(idx) ?? undefined;
    }

    // Procesar puntos con velocidades suavizadas
    for (let idx = 0; idx < processedSpeedData.length; idx++) {
        const dataPoint = processedSpeedData[idx];
        const gps = dataPoint.gps;
        const speed = dataPoint.speed;

        // Buscar estado de rotativo más cercano
        let rotativoOn = false;
        const timestampGPS = gps.timestamp.getTime();
        for (const [timestampRot, state] of Array.from(rotativoMap.entries())) {
            if (Math.abs(timestampRot - timestampGPS) < 30000) {
                rotativoOn = state === '1';
                break;
            }
        }
        const valhallaResult = valhallaResults?.[idx];
        const matchDistance = valhallaResult?.matchDistance ?? null;
        const matchType = (valhallaResult?.matchType as 'matched' | 'interpolated' | 'extrapolated') ?? null;
        const roadClass = valhallaResult?.roadClass ?? null;
        const matchQuality: MatchQuality = {
            matchDistance,
            matchType,
            roadClass,
            acceptable: (matchDistance ?? 999) < 30 && matchType !== 'extrapolated'
        };
        const antiParallelRoad = valhallaResult != null && isValhallaInconsistent(
            roadClass,
            speed,
            matchDistance ?? null,
            matchType ?? null,
            valhallaResult.speedLimit ?? null
        );

        const { effectiveCanonical, consistencyDecision, spatialCandidates, corridorInfo, viterbiAudit } = perPointData[idx]!;
        const canonicalForRest = effectiveCanonical!;

        // NO_EVIDENCE: persistir como evento auditable (no sancionable) si velocidad potencialmente excesiva
        if (canonicalForRest.ruleApplied === 'NO_EVIDENCE' || canonicalForRest.speedLimit === 0) {
            cntNoEvidenceSkip++;
            if (esVelocidadValida(speed) && speed >= NO_EVIDENCE_SPEED_THRESHOLD_KMH) {
                const pd = perPointData[idx]!;
                const candidates: NoEvidenceCandidateSnippet[] = [];
                for (const c of pd.candidates) {
                    if (c.source === 'valhalla_way') {
                        candidates.push({ source: 'valhalla_way', speedLimit: c.speedLimit, roadType: c.roadType, matchDistance: c.matchDistance });
                    } else if (c.source === 'osm_spatial') {
                        candidates.push({ source: 'osm_spatial', speedLimit: c.speedLimit, roadType: c.roadType, distM: c.matchDistance });
                    }
                }
                if (valhallaResult && candidates.every((x) => x.source !== 'valhalla_raw')) {
                    (candidates as NoEvidenceCandidateSnippet[]).push({
                        source: 'valhalla_raw',
                        roadClass: valhallaResult.roadClass ?? null,
                        speedLimit: valhallaResult.speedLimit ?? null,
                        matchDistance: valhallaResult.matchDistance ?? null,
                        matchType: valhallaResult.matchType ?? null
                    });
                }
                const hadMatchQuality = valhallaResult != null && (valhallaResult.matchDistance ?? 999) < 30 && valhallaResult.matchType !== 'extrapolated';
                const pdNoEv = perPointData[idx]!;
                noEvidencePoints.push({
                    lat: gps.latitude,
                    lon: gps.longitude,
                    speed,
                    timestamp: gps.timestamp,
                    vehicleId: sessionRow.vehicleId,
                    sessionId,
                    rotativoOn,
                    matchType: valhallaResult?.matchType ?? null,
                    matchDistance: valhallaResult?.matchDistance ?? null,
                    roadClass: valhallaResult?.roadClass ?? null,
                    candidatesSnippet: candidates,
                    auditContext: {
                        hadRoadClass: !!valhallaResult?.roadClass,
                        hadMatchQuality,
                        valhallaSpeedLimitRaw: valhallaResult?.speedLimit ?? null,
                        antiParallelRejected: antiParallelRoad,
                        derivedDefaultApplied: false,
                        hadWayIdResult: pdNoEv.hadWayIdResult,
                        hadOsmSpatialResult: pdNoEv.hadOsmSpatialResult,
                        osmSpatialSourceOsm: pdNoEv.osmSpatialSourceOsm
                    }
                });
            }
            continue;
        }

        // Corridor Engine: Viterbi ya decidió; corridorConflict solo marca para audit (no override)
        const rawLimit = canonicalForRest.speedLimit;
        const rawSource = canonicalForRest.source === 'valhalla' ? 'valhalla' : canonicalForRest.source === 'default_by_roadClass' ? 'default_by_roadClass' : canonicalForRest.source === 'road_class_default' ? 'road_class_default' : canonicalForRest.source === 'osm_explicit' || canonicalForRest.source === 'osm_zone' ? 'osm' : canonicalForRest.source === 'heuristic' ? 'heuristic' : 'fallback';
        const pd = perPointData[idx]!;
        const limiteInfo: SpeedLimitCacheEntry | null = {
            lat: gps.latitude,
            lon: gps.longitude,
            speedLimit: canonicalForRest.speedLimit,
            roadType: canonicalForRest.roadType,
            limitSource: rawSource,
            timestamp: Date.now(),
            rawOsmTags: {
                ...(canonicalForRest.rawOsmTags ?? {}),
                truckLimitDgt: canonicalForRest.truckLimitDgt,
                roadLimitReal: canonicalForRest.roadLimitReal,
                roadLimitSource: canonicalForRest.roadLimitSource,
                hadWayIdResult: pd.hadWayIdResult,
                hadOsmSpatialResult: pd.hadOsmSpatialResult,
                osmSpatialSourceOsm: pd.osmSpatialSourceOsm
            } as SpeedLimitCacheEntry['rawOsmTags'],
            truckLimitDgt: canonicalForRest.truckLimitDgt,
            roadLimitReal: canonicalForRest.roadLimitReal,
            roadLimitSource: canonicalForRest.roadLimitSource
        };

        // Aplicar histeresis: no aceptar cambio de límite hasta 5 s
        let limiteReal: number;
        let limitSource: 'osm' | 'heuristic' | 'default' | 'fallback' | 'valhalla' | 'default_by_roadClass' | 'road_class_default';
        let effectiveRuleApplied: LimitRule = canonicalForRest.ruleApplied;
        let effectiveValhallaResult: typeof valhallaResult | null | undefined = valhallaResult;
        let effectiveLimiteInfo: SpeedLimitCacheEntry | null | undefined = limiteInfo;
        if (lastLimit === null) {
            limiteReal = rawLimit;
            limitSource = rawSource;
            lastLimit = rawLimit;
            lastLimitTimestamp = timestampGPS;
            lastLimitSource = rawSource;
            lastRuleApplied = canonicalForRest.ruleApplied;
            lastValhallaResult = valhallaResult;
            lastLimiteInfo = limiteInfo;
        } else if (rawLimit === lastLimit) {
            limiteReal = rawLimit;
            limitSource = rawSource;
            lastLimitTimestamp = timestampGPS;
            lastRuleApplied = canonicalForRest.ruleApplied;
            lastValhallaResult = valhallaResult;
            lastLimiteInfo = limiteInfo;
        } else if (timestampGPS - lastLimitTimestamp >= HYSTERESIS_MS) {
            limiteReal = rawLimit;
            limitSource = rawSource;
            lastLimit = rawLimit;
            lastLimitTimestamp = timestampGPS;
            lastLimitSource = rawSource;
            lastRuleApplied = canonicalForRest.ruleApplied;
            lastValhallaResult = valhallaResult;
            lastLimiteInfo = limiteInfo;
        } else {
            limiteReal = lastLimit;
            limitSource = lastLimitSource;
            effectiveRuleApplied = lastRuleApplied;
            effectiveValhallaResult = lastValhallaResult;
            effectiveLimiteInfo = lastLimiteInfo;
        }

        // Caso especial 20 km/h: solo permitir con evidencia explícita
        let resolved20Override: { plausible: boolean; needsReview: boolean } | null = null;
        if (limiteReal === 20) {
            const resolved = resolveLimit20WithEvidence(
                limiteReal,
                effectiveLimiteInfo?.rawOsmTags
                    ? {
                          maxspeed: effectiveLimiteInfo.rawOsmTags.maxspeed ?? undefined,
                          highway: (effectiveLimiteInfo.rawOsmTags.highway as string) ?? undefined,
                          zone_maxspeed: (effectiveLimiteInfo.rawOsmTags.zone_maxspeed as string) ?? undefined
                      }
                    : undefined,
                effectiveValhallaResult?.roadClass ?? undefined
            );
            limiteReal = resolved.finalLimit;
            if (resolved.needsReview) resolved20Override = { plausible: resolved.plausible, needsReview: resolved.needsReview };
        }

        // Detectar exceso
        if (!esVelocidadValida(speed)) {
            cntInvalidSpeed++;
            continue;
        }

        // ✅ BUG FIX: Filtrar outliers de velocidad (picos aislados en cualquier contexto)
        // Un outlier es un pico de velocidad que no tiene contexto (puntos anteriores/posteriores con velocidades similares)
        // Usar idx directamente (evita findIndex O(n) por punto → O(n²) total)
        const esOutlier = (currentIdx: number): boolean => {
            if (speed < 50) return false; // Solo verificar picos altos
            
            // Verificar puntos anteriores (últimos 3 puntos, últimos ~10 segundos)
            let puntosAnterioresSimilares = 0;
            for (let j = Math.max(0, currentIdx - 3); j < currentIdx; j++) {
                const prevSpeed = processedSpeedData[j]?.speed || 0;
                // Si la velocidad anterior está dentro del 30% del pico, es similar
                if (prevSpeed > 0 && Math.abs(prevSpeed - speed) / speed < 0.3) {
                    puntosAnterioresSimilares++;
                }
            }
            
            // Verificar puntos posteriores (próximos 3 puntos, próximos ~10 segundos)
            let puntosPosterioresSimilares = 0;
            for (let j = currentIdx + 1; j < Math.min(processedSpeedData.length, currentIdx + 4); j++) {
                const nextSpeed = processedSpeedData[j]?.speed || 0;
                // Si la velocidad posterior está dentro del 30% del pico, es similar
                if (nextSpeed > 0 && Math.abs(nextSpeed - speed) / speed < 0.3) {
                    puntosPosterioresSimilares++;
                }
            }
            
            // Si NO hay al menos 1 punto anterior Y 1 posterior con velocidad similar, es un outlier
            // (pico aislado sin contexto)
            return puntosAnterioresSimilares === 0 || puntosPosterioresSimilares === 0;
        };

        // Crear exceso si velocidad válida y speed > límite. Outliers se marcan como needsReview (persistir NOT_CONFIRMED, no descartar).
        if (esVelocidadValida(speed) && speed > limiteReal) {
            const esOutlierPunto = esOutlier(idx);
            if (esOutlierPunto) cntOutlier++;
            const exceso = speed - limiteReal;
            // Tolerancia 5 km/h: no marcar por ruido de sensor/GPS (docs/speed-limits-policy.md)
            if (exceso < 5) {
                cntBelowThreshold++;
                continue;
            }
            cntAboveLimit++;
            const porcentajeExceso = (exceso / limiteReal) * 100;

            // Determinar severidad según normativa DGT
            let severidad: 'GRAVE' | 'MODERADA' | 'LEVE';
            if (exceso > 20) severidad = 'GRAVE';        // >20 km/h
            else if (exceso > 10) severidad = 'MODERADA'; // 10-20 km/h
            else severidad = 'LEVE';                      // 1-10 km/h

            // Justificado si es emergencia y exceso ≤20 km/h
            const justificado = rotativoOn && exceso <= TOLERANCIA_EMERGENCIA;

            let decision = buildSpeedLimitDecision(
                limiteReal,
                limitSource,
                effectiveValhallaResult
                    ? {
                          speedLimit: effectiveValhallaResult.speedLimit ?? null,
                          wayId: effectiveValhallaResult.wayId ?? null,
                          roadClass: effectiveValhallaResult.roadClass,
                          matchDistance: effectiveValhallaResult.matchDistance,
                          matchType: effectiveValhallaResult.matchType
                      }
                    : null,
                effectiveLimiteInfo ? { rawOsmTags: effectiveLimiteInfo.rawOsmTags, truckLimitDgt: effectiveLimiteInfo.truckLimitDgt, roadLimitReal: effectiveLimiteInfo.roadLimitReal, roadLimitSource: effectiveLimiteInfo.roadLimitSource } : null,
                speed,
                effectiveRuleApplied
            );
            if (resolved20Override) {
                decision = { ...decision, ...resolved20Override };
            }
            if (esOutlierPunto) {
                decision = { ...decision, needsReview: true };
            }
            decision = {
                ...decision,
                spatialCandidates: spatialCandidates.length > 0 ? spatialCandidates : undefined,
                windowConsistency: consistencyDecision?.windowConsistency?.pointCount ? consistencyDecision.windowConsistency : undefined,
                overrideApplied: consistencyDecision?.overrideApplied,
                corridorId: corridorInfo?.corridorId,
                corridorDominantLimit: corridorInfo?.corridorDominantLimit,
                corridorDominantSource: corridorInfo?.corridorDominantSource as LimitSource | undefined,
                corridorConflict: corridorInfo?.corridorConflict ? true : undefined,
                viterbiAudit: viterbiAudit ? { emissionCost: viterbiAudit.emissionCost, transitionCost: viterbiAudit.transitionCost, windowId: viterbiAudit.windowId } : undefined
            };
            const pointExceso: ExcesoVelocidad = {
                lat: gps.latitude,
                lon: gps.longitude,
                velocidad: speed,
                limite: limiteReal,
                exceso,
                porcentajeExceso,
                // tipoVia: usar canonical.roadType cuando source es osm/valhalla (evita inconsistencia límite vs tipo)
                tipoVia: (canonicalForRest.source === 'valhalla' || canonicalForRest.source === 'osm_explicit')
                    ? (canonicalForRest.roadType as TipoVia)
                    : detectarTipoVia(speed),
                rotativoOn,
                justificado,
                severidad,
                timestamp: gps.timestamp,
                vehicleId: session.Vehicle.id,
                sessionId: session.id,
                limitSource,
                wayId: effectiveValhallaResult?.wayId ?? undefined,
                decision,
                gpsQuality: dataPoint.gpsQuality,
                speedQuality: dataPoint.speedQuality,
                gpsHdop: dataPoint.gpsHdop ?? undefined,
                gpsNumSats: dataPoint.gpsNumSats ?? undefined,
                gpsFix: dataPoint.gpsFix ?? undefined,
                matchQuality,
                antiParallelRejected: antiParallelRoad
            };
            const { confidenceScore: pointConf, reviewStatus: pointReview } = computePointConfidenceAndReview(pointExceso);
            const explanation = buildPointExplanation(decision);
            if (config.valhalla.debug) {
                logger.debug('[SpeedResolver] Point', {
                    idx: idx + 1,
                    total: processedSpeedData.length,
                    lat: gps.latitude,
                    lon: gps.longitude,
                    timestamp: gps.timestamp.toISOString(),
                    limitSource: decision.source,
                    speedLimit: limiteReal,
                    confidenceScore: pointConf,
                    reviewStatus: pointReview,
                    wayId: effectiveValhallaResult?.wayId ?? null,
                    road_class: effectiveValhallaResult?.roadClass ?? effectiveLimiteInfo?.rawOsmTags?.highway ?? null,
                    rawOsmTags: effectiveLimiteInfo?.rawOsmTags,
                    rule: decision.ruleApplied,
                    plausible: decision.plausible,
                    explanation
                });
            }
            const nuevo: ExcesoVelocidad = { ...pointExceso };

            // Deduplicación: dentro de 3s y proximidad ~50m (≈5e-4 deg, usar cuadrado ~2.5e-7)
            if (
                ultimoExceso &&
                Math.abs(nuevo.timestamp.getTime() - ultimoExceso.timestamp.getTime()) <= 3000 &&
                distancia2(nuevo.lat, nuevo.lon, ultimoExceso.lat, ultimoExceso.lon) < 2.5e-7
            ) {
                if (nuevo.exceso > ultimoExceso.exceso) {
                    excesos[excesos.length - 1] = nuevo;
                    ultimoExceso = nuevo;
                }
            } else {
                excesos.push(nuevo);
                ultimoExceso = nuevo;
            }
        }
    }

    const corridorConflictsEnPuntos = perPointData.filter((p) => {
        const info = p.corridorInfo;
        return info?.corridorConflict && info.corridorDominantLimit > 0;
    }).length;
    const corridorConLimite = perPointData.filter((p) => {
        const info = p.corridorInfo;
        return info != null && info.corridorDominantLimit > 0;
    }).length;

    // Fase 0: Instrumentación diagnóstica (Speed Engine v3.0)
    const sessionDiagnostics: SessionDiagnostics = {
        puntosCanonicalValhalla: 0,
        puntosCanonicalDefaultByRoadClass: 0,
        puntosCanonicalRoadClassDefault: 0,
        puntosCanonicalOsm: 0,
        puntosCanonicalDefault: 0,
        puntosOverrideApplied: 0,
        matchTypeMatched: 0,
        matchTypeInterpolated: 0,
        matchTypeExtrapolated: 0,
        matchTypeNull: 0,
        matchDist0_15: 0,
        matchDist15_30: 0,
        matchDist30_50: 0,
        matchDistOver50: 0
    };
    for (let i = 0; i < perPointData.length; i++) {
        const pd = perPointData[i];
        const effective = pd.effectiveCanonical ?? pd.canonical;
        const src = effective.source;
        if (src === 'valhalla') sessionDiagnostics.puntosCanonicalValhalla++;
        else if (src === 'default_by_roadClass') sessionDiagnostics.puntosCanonicalDefaultByRoadClass++;
        else if (src === 'road_class_default') sessionDiagnostics.puntosCanonicalRoadClassDefault++;
        else if (src === 'osm_explicit' || src === 'osm_zone') sessionDiagnostics.puntosCanonicalOsm++;
        else sessionDiagnostics.puntosCanonicalDefault++;
        if (pd.consistencyDecision?.overrideApplied) sessionDiagnostics.puntosOverrideApplied++;

        const vr = valhallaResults?.[i];
        const mt = vr?.matchType ?? null;
        if (mt === 'matched') sessionDiagnostics.matchTypeMatched++;
        else if (mt === 'interpolated') sessionDiagnostics.matchTypeInterpolated++;
        else if (mt === 'extrapolated') sessionDiagnostics.matchTypeExtrapolated++;
        else sessionDiagnostics.matchTypeNull++;

        const md = vr?.matchDistance ?? null;
        if (md != null && Number.isFinite(md)) {
            if (md < 15) sessionDiagnostics.matchDist0_15++;
            else if (md < 30) sessionDiagnostics.matchDist15_30++;
            else if (md < 50) sessionDiagnostics.matchDist30_50++;
            else sessionDiagnostics.matchDistOver50++;
        }
    }

    logger.info('[SpeedAnalyzer] detectarExcesosSesion contadores', {
        sessionId,
        puntosTotales: processedSpeedData.length,
        puntosValidSpeed: processedSpeedData.filter(d => esVelocidadValida(d.speed)).length,
        noEvidenceSkip: cntNoEvidenceSkip,
        invalidSpeed: cntInvalidSpeed,
        belowThreshold5kmh: cntBelowThreshold,
        outlier: cntOutlier,
        excesosCreados: excesos.length,
        corridorConLimiteDominante: corridorConLimite,
        corridorConflictsEnPuntos,
        spatialCeldasConDatos: [...spatialCache.values()].filter(v => v.length > 0).length,
        skipSpatialFetch,
        puntosCanonicalValhalla: sessionDiagnostics.puntosCanonicalValhalla,
        puntosCanonicalDefaultByRoadClass: sessionDiagnostics.puntosCanonicalDefaultByRoadClass,
        puntosCanonicalRoadClassDefault: sessionDiagnostics.puntosCanonicalRoadClassDefault,
        puntosCanonicalOsm: sessionDiagnostics.puntosCanonicalOsm,
        puntosCanonicalDefault: sessionDiagnostics.puntosCanonicalDefault,
        puntosOverrideApplied: sessionDiagnostics.puntosOverrideApplied,
        matchType: { matched: sessionDiagnostics.matchTypeMatched, interpolated: sessionDiagnostics.matchTypeInterpolated, extrapolated: sessionDiagnostics.matchTypeExtrapolated },
        matchDistanceBuckets: { '0-15': sessionDiagnostics.matchDist0_15, '15-30': sessionDiagnostics.matchDist15_30, '30-50': sessionDiagnostics.matchDist30_50, '>50': sessionDiagnostics.matchDistOver50 }
    });

    return { excesos, noEvidencePoints, valhallaFailed: valhallaFailed || undefined, sessionDiagnostics };
}

/**
 * ✅ NUEVO: Procesa arrays de GPS para análisis de velocidad (para debug)
 * Usa exactamente la misma lógica que detectarExcesosSesion pero con datos en memoria
 */
export async function processGPSArrayForSpeedAnalysis(
    gpsPoints: Array<{ timestamp: Date; latitude: number | null; longitude: number | null; speed: number | null }>,
    rotativoPoints?: Array<{ timestamp: Date; state: string | number }>
): Promise<{
    velocidadMaxima: number;
    velocidadMedia: number;
    velocidadMediaEnMovimiento: number;
    distanciaTotal: number;
    tiempoEnMovimiento: number;
    tiempoParado: number;
    violaciones: Array<{
        timestamp: Date;
        velocidad: number;
        limite: number;
        exceso: number;
        tipoVia: TipoVia;
        lat: number;
        lon: number;
        tipo: 'EXCESO_LEVE' | 'EXCESO_MODERADO' | 'EXCESO_GRAVE';
        contexto?: {
            anterior?: {
                timestamp: string;
                velocidad: number;
                lat?: number;
                lon?: number;
            };
            posterior?: {
                timestamp: string;
                velocidad: number;
                lat?: number;
                lon?: number;
            };
        };
    }>;
    excesosLeves: number;
    excesosModerados: number;
    excesosGraves: number;
    limitesUsados: Record<string, number>;
    // ✅ NUEVO: Contexto de velocidad máxima para auditoría
    velocidadMaximaContexto?: {
        anterior?: {
            timestamp: string;
            velocidad: number;
            lat?: number;
            lon?: number;
        };
        posterior?: {
            timestamp: string;
            velocidad: number;
            lat?: number;
            lon?: number;
        };
    };
}> {
    const UMBRAL_MOVIMIENTO = 5; // km/h

    // Crear mapa de estado rotativo si está disponible
    const rotativoMap = new Map<number, number>();
    if (rotativoPoints) {
        for (const rot of rotativoPoints) {
            const normalizedState = rot.state === 'ON' || rot.state === '1' || Number(rot.state) === 1 ? 1 : 0;
            rotativoMap.set(rot.timestamp.getTime(), normalizedState);
        }
    }

    // Precomputar velocidades si faltan usando Haversine entre puntos consecutivos
    const speedData: Array<{ timestamp: Date; speed: number; gps: typeof gpsPoints[0] }> = [];

    for (let i = 0; i < gpsPoints.length; i++) {
        const gps = gpsPoints[i];
        const prev = i > 0 ? gpsPoints[i - 1] : null;

        // Velocidad observada o calculada
        let speed = Number(gps.speed) || 0;
        if (!esVelocidadValida(speed) && prev && prev.latitude && prev.longitude && gps.latitude && gps.longitude) {
            const dtSec = Math.max(0, Math.floor((gps.timestamp.getTime() - prev.timestamp.getTime()) / 1000));
            if (dtSec > 0 && dtSec <= 120) {
                const dKm = haversineKm(prev.latitude, prev.longitude, gps.latitude, gps.longitude);
                const calcKmh = dKm * (3600 / dtSec);
                if (isFinite(calcKmh)) speed = calcKmh;
            }
        }

        if (esVelocidadValida(speed) && gps.latitude && gps.longitude) {
            speedData.push({ timestamp: gps.timestamp, speed, gps });
        }
    }

    // Calcular estadísticas básicas
    let velocidadMaxima = 0;
    let velocidadMaximaIndex = -1; // ✅ NUEVO: Índice del punto con velocidad máxima para contexto
    let sumaVelocidad = 0;
    let sumaVelocidadMovimiento = 0;
    let countMovimiento = 0;
    let distanciaTotal = 0;
    let tiempoEnMovimiento = 0;
    let tiempoParado = 0;
    const limitesUsados: Record<string, number> = {};

    // ✅ MEJORADO: Verificar si la velocidad máxima es un outlier antes de reportarla
    const verificarOutlierVelocidad = (idx: number, speed: number): boolean => {
        if (speed < 50) return false; // Solo verificar velocidades altas
        
        let puntosAnterioresSimilares = 0;
        for (let j = Math.max(0, idx - 5); j < idx; j++) {
            const prevSpeed = speedData[j]?.speed || 0;
            if (prevSpeed > 0 && Math.abs(prevSpeed - speed) / speed < 0.3) {
                puntosAnterioresSimilares++;
            }
        }
        
        let puntosPosterioresSimilares = 0;
        for (let j = idx + 1; j < Math.min(speedData.length, idx + 6); j++) {
            const nextSpeed = speedData[j]?.speed || 0;
            if (nextSpeed > 0 && Math.abs(nextSpeed - speed) / speed < 0.3) {
                puntosPosterioresSimilares++;
            }
        }
        
        // Si NO hay al menos 2 puntos anteriores Y 2 posteriores con velocidad similar, es un outlier
        return puntosAnterioresSimilares < 2 || puntosPosterioresSimilares < 2;
    };

    for (let i = 0; i < speedData.length; i++) {
        const { speed, timestamp, gps } = speedData[i];
        const prev = i > 0 ? speedData[i - 1] : null;

        // ✅ MEJORADO: Velocidades - verificar si es outlier antes de considerar como máxima
        if (speed > velocidadMaxima) {
            // Solo considerar como máxima si no es un outlier obvio
            if (!verificarOutlierVelocidad(i, speed)) {
                velocidadMaxima = speed;
                velocidadMaximaIndex = i;
            }
        }
        sumaVelocidad += speed;

        if (speed > UMBRAL_MOVIMIENTO) {
            sumaVelocidadMovimiento += speed;
            countMovimiento++;
        }

        // Tiempo y distancia
        if (prev && gps.latitude && gps.longitude && prev.gps.latitude && prev.gps.longitude) {
            const deltaTime = (timestamp.getTime() - prev.timestamp.getTime()) / 1000;

            if (speed > UMBRAL_MOVIMIENTO) {
                tiempoEnMovimiento += deltaTime;
            } else {
                tiempoParado += deltaTime;
            }

            // Calcular distancia
            const dist = haversineKm(prev.gps.latitude, prev.gps.longitude, gps.latitude, gps.longitude);
            if (dist < 10) { // Filtrar saltos > 10km
                distanciaTotal += dist;
            }
        }
    }

    // Detectar excesos usando la misma lógica que detectarExcesosSesion
    const violaciones: Array<{
        timestamp: Date;
        velocidad: number;
        limite: number;
        exceso: number;
        tipoVia: TipoVia;
        lat: number;
        lon: number;
        tipo: 'EXCESO_LEVE' | 'EXCESO_MODERADO' | 'EXCESO_GRAVE';
        // ✅ NUEVO: Contexto de registros anteriores/posteriores para auditoría
        contexto?: {
            anterior?: {
                timestamp: string;
                velocidad: number;
                lat?: number;
                lon?: number;
            };
            posterior?: {
                timestamp: string;
                velocidad: number;
                lat?: number;
                lon?: number;
            };
        };
    }> = [];
    let ultimoExceso: typeof violaciones[0] | null = null;

    for (const { speed, timestamp, gps } of speedData) {
        if (!gps.latitude || !gps.longitude) continue;

        // Obtener estado rotativo
        const rotativoOn = rotativoMap.get(timestamp.getTime()) === 1;

        // Obtener límite de velocidad (OSM Madrid). Sin evidencia OSM → no sancionar (alineado con flujo principal NO_EVIDENCE)
        const limiteInfo = await obtenerLimiteVelocidadOptimizado(gps.latitude, gps.longitude, speed);
        if (!limiteInfo || limiteInfo.speedLimit <= 0) continue;
        const limiteReal = limiteInfo.speedLimit;

        const tipoVia = detectarTipoVia(speed);
        limitesUsados[tipoVia] = limiteReal;

        // Detectar outliers (misma lógica que producción)
        const esOutlier = (): boolean => {
            if (speed < 50) return false;
            const idx = speedData.findIndex(d => d.timestamp === timestamp);
            if (idx < 0) return false;

            let puntosAnterioresSimilares = 0;
            for (let j = Math.max(0, idx - 3); j < idx; j++) {
                const prevSpeed = speedData[j]?.speed || 0;
                if (prevSpeed > 0 && Math.abs(prevSpeed - speed) / speed < 0.3) {
                    puntosAnterioresSimilares++;
                }
            }

            let puntosPosterioresSimilares = 0;
            for (let j = idx + 1; j < Math.min(speedData.length, idx + 4); j++) {
                const nextSpeed = speedData[j]?.speed || 0;
                if (nextSpeed > 0 && Math.abs(nextSpeed - speed) / speed < 0.3) {
                    puntosPosterioresSimilares++;
                }
            }

            return puntosAnterioresSimilares === 0 || puntosPosterioresSimilares === 0;
        };

        // Detectar exceso
        if (esVelocidadValida(speed) && speed > limiteReal && !esOutlier()) {
            const exceso = speed - limiteReal;
            // Tolerancia 5 km/h: no marcar por ruido de sensor/GPS (docs/speed-limits-policy.md)
            if (exceso < 5) continue;
            const porcentajeExceso = (exceso / limiteReal) * 100;

            // Determinar severidad según normativa DGT
            let severidad: 'GRAVE' | 'MODERADA' | 'LEVE';
            if (exceso > 20) severidad = 'GRAVE';
            else if (exceso > 10) severidad = 'MODERADA';
            else severidad = 'LEVE';

            const tipo: 'EXCESO_LEVE' | 'EXCESO_MODERADO' | 'EXCESO_GRAVE' = 
                severidad === 'GRAVE' ? 'EXCESO_GRAVE' :
                severidad === 'MODERADA' ? 'EXCESO_MODERADO' : 'EXCESO_LEVE';

            // ✅ NUEVO: Agregar contexto de registros anteriores/posteriores
            const idx = speedData.findIndex(d => d.timestamp === timestamp);
            const contexto: { anterior?: { timestamp: string; velocidad: number; lat: number; lon: number }; posterior?: { timestamp: string; velocidad: number; lat: number; lon: number } } = {};
            
            if (idx >= 0) {
                // Buscar registro anterior (hasta 5 segundos antes)
                for (let j = idx - 1; j >= Math.max(0, idx - 10); j--) {
                    const prev = speedData[j];
                    const diffMs = Math.abs(prev.timestamp.getTime() - timestamp.getTime());
                    if (diffMs <= 5000 && diffMs > 0 && prev.gps.latitude != null && prev.gps.longitude != null) {
                        contexto.anterior = {
                            timestamp: prev.timestamp.toISOString(),
                            velocidad: Math.round(prev.speed * 10) / 10,
                            lat: prev.gps.latitude,
                            lon: prev.gps.longitude
                        };
                        break;
                    }
                }
                
                // Buscar registro posterior (hasta 5 segundos después)
                for (let j = idx + 1; j < Math.min(speedData.length, idx + 10); j++) {
                    const next = speedData[j];
                    const diffMs = Math.abs(next.timestamp.getTime() - timestamp.getTime());
                    if (diffMs <= 5000 && diffMs > 0 && next.gps.latitude != null && next.gps.longitude != null) {
                        contexto.posterior = {
                            timestamp: next.timestamp.toISOString(),
                            velocidad: Math.round(next.speed * 10) / 10,
                            lat: next.gps.latitude,
                            lon: next.gps.longitude
                        };
                        break;
                    }
                }
            }

            const nuevo = {
                timestamp,
                velocidad: Math.round(speed * 10) / 10,
                limite: limiteReal,
                exceso: Math.round(exceso * 10) / 10,
                tipoVia,
                lat: gps.latitude!,
                lon: gps.longitude!,
                tipo,
                contexto: Object.keys(contexto).length > 0 ? contexto : undefined
            };

            // Deduplicación: dentro de 3s y proximidad ~50m
            if (
                ultimoExceso &&
                Math.abs(nuevo.timestamp.getTime() - ultimoExceso.timestamp.getTime()) <= 3000 &&
                distancia2(nuevo.lat, nuevo.lon, ultimoExceso.lat, ultimoExceso.lon) < 2.5e-7
            ) {
                if (nuevo.exceso > ultimoExceso.exceso) {
                    violaciones[violaciones.length - 1] = nuevo;
                    ultimoExceso = nuevo;
                }
            } else {
                violaciones.push(nuevo);
                ultimoExceso = nuevo;
            }
        }
    }

    return {
        velocidadMaxima: Math.round(velocidadMaxima * 10) / 10,
        velocidadMedia: speedData.length > 0 ? Math.round(sumaVelocidad / speedData.length * 10) / 10 : 0,
        velocidadMediaEnMovimiento: countMovimiento > 0 ? Math.round(sumaVelocidadMovimiento / countMovimiento * 10) / 10 : 0,
        distanciaTotal: Math.round(distanciaTotal * 10) / 10,
        tiempoEnMovimiento: Math.round(tiempoEnMovimiento),
        tiempoParado: Math.round(tiempoParado),
        violaciones,
        excesosLeves: violaciones.filter(v => v.tipo === 'EXCESO_LEVE').length,
        excesosModerados: violaciones.filter(v => v.tipo === 'EXCESO_MODERADO').length,
        excesosGraves: violaciones.filter(v => v.tipo === 'EXCESO_GRAVE').length,
        limitesUsados
    };
}

// ============================================================================
// AGRUPACIÓN POR EPISODIOS
// ============================================================================

/** Umbrales mínimos para episodios evaluables (docs/speed-limits-policy.md) */
export const EPISODIO_MIN_DURACION_S = 8;
export const EPISODIO_MIN_PUNTOS = 5;

/**
 * Agrupa excesos de velocidad en episodios continuos
 * ✅ MEJORADO: Usa ventana temporal configurable y agrupa excesos cercanos
 * Un episodio es un conjunto de excesos sin pausa > timeWindow segundos
 * ✅ ACTUALIZADO: Filtra episodios con duración < 8s o puntos < 5 (reducir falsos positivos)
 */
export function agruparPorEpisodios(
    excesos: ExcesoVelocidad[],
    timeWindowSeconds: number = 10,
    options?: { minDurationSeconds?: number; minPoints?: number }
): EpisodioExceso[] {
    if (excesos.length === 0) {
        logger.debug('agruparPorEpisodios: No hay excesos para agrupar');
        return [];
    }

    const EPISODIO_PAUSA_MS = timeWindowSeconds * 1000; // Ventana temporal configurable
    const episodios: EpisodioExceso[] = [];
    
    logger.debug(`agruparPorEpisodios: Agrupando ${excesos.length} excesos en episodios con ventana de ${timeWindowSeconds}s...`);
    
    // Ordenar excesos por timestamp
    const excesosOrdenados = [...excesos].sort((a, b) => 
        a.timestamp.getTime() - b.timestamp.getTime()
    );
    
    logger.debug(`agruparPorEpisodios: Excesos ordenados, primer timestamp: ${excesosOrdenados[0]?.timestamp}, último: ${excesosOrdenados[excesosOrdenados.length - 1]?.timestamp}`);

    let episodioActual: ExcesoVelocidad[] = [];
    let episodioIndex = 0;

    for (let i = 0; i < excesosOrdenados.length; i++) {
        const exceso = excesosOrdenados[i];
        const prevExceso = i > 0 ? excesosOrdenados[i - 1] : null;

        // Si es el primer exceso o hay pausa > timeWindow, iniciar nuevo episodio
        if (!prevExceso || 
            (exceso.timestamp.getTime() - prevExceso.timestamp.getTime()) > EPISODIO_PAUSA_MS) {
            
            // Guardar episodio anterior si existe
            if (episodioActual.length > 0) {
                episodios.push(crearEpisodio(episodioActual, episodioIndex++));
            }
            
            // Iniciar nuevo episodio
            episodioActual = [exceso];
        } else {
            // Continuar episodio actual
            episodioActual.push(exceso);
        }
    }

    // Guardar último episodio
    if (episodioActual.length > 0) {
        episodios.push(crearEpisodio(episodioActual, episodioIndex));
    }

    const minDuration = options?.minDurationSeconds ?? EPISODIO_MIN_DURACION_S;
    const minPoints = options?.minPoints ?? EPISODIO_MIN_PUNTOS;
    const episodiosFiltrados = episodios.filter(
        (e) => e.durationSeconds >= minDuration && e.totalViolations >= minPoints
    );
    const filtrados = episodios.length - episodiosFiltrados.length;
    const conCorridorConflict = episodiosFiltrados.filter(e => e.decision?.corridorConflict).length;
    if (filtrados > 0) {
        logger.debug(`agruparPorEpisodios: Filtrados ${filtrados} episodios (duración < ${minDuration}s o puntos < ${minPoints})`);
    }
    logger.info(`agruparPorEpisodios: Agrupación completada. ${excesos.length} excesos → ${episodios.length} episodios → ${episodiosFiltrados.length} evaluables (corridorConflict: ${conCorridorConflict})`);
    
    return episodiosFiltrados;
}

/**
 * Crea un episodio a partir de un array de excesos
 */
function crearEpisodio(excesos: ExcesoVelocidad[], index: number): EpisodioExceso {
    if (excesos.length === 0) {
        throw new Error('No se puede crear un episodio sin excesos');
    }

    // Ordenar por timestamp
    const ordenados = [...excesos].sort((a, b) => 
        a.timestamp.getTime() - b.timestamp.getTime()
    );

    const startTime = ordenados[0].timestamp;
    const endTime = ordenados[ordenados.length - 1].timestamp;
    const durationSeconds = Math.round((endTime.getTime() - startTime.getTime()) / 1000);

    // Duración conservadora: suma de intervalos entre puntos consecutivos (solo tiempo entre mediciones reales)
    let durationConsecutiveIntervalsSeconds = 0;
    for (let i = 1; i < ordenados.length; i++) {
        durationConsecutiveIntervalsSeconds += (ordenados[i].timestamp.getTime() - ordenados[i - 1].timestamp.getTime()) / 1000;
    }
    durationConsecutiveIntervalsSeconds = Math.round(durationConsecutiveIntervalsSeconds);

    // Encontrar el exceso máximo: preferir puntos con speedQuality VALID para evitar REJECTED por pico sin velocidad fiable
    const validExcesos = ordenados.filter(e => e.speedQuality === 'VALID');
    const candidatos = validExcesos.length > 0 ? validExcesos : ordenados;
    const maxExceso = candidatos.reduce((max, e) => e.exceso > max.exceso ? e : max, candidatos[0]);
    
    // Calcular promedios
    const avgExcess = ordenados.reduce((sum, e) => sum + e.exceso, 0) / ordenados.length;
    const avgSpeed = ordenados.reduce((sum, e) => sum + e.velocidad, 0) / ordenados.length;
    const maxSpeed = Math.max(...ordenados.map(e => e.velocidad));

    // Calcular distancia aproximada (suma de distancias entre puntos consecutivos)
    let distanceKm = 0;
    for (let i = 1; i < ordenados.length; i++) {
        const prev = ordenados[i - 1];
        const curr = ordenados[i];
        distanceKm += haversineKm(prev.lat, prev.lon, curr.lat, curr.lon);
    }

    // Determinar estado del rotativo (mayoría del episodio)
    const rotativoOnCount = ordenados.filter(e => e.rotativoOn).length;
    const rotativoOn = rotativoOnCount > ordenados.length / 2;

    // Severidad basada en el máximo exceso
    let severidad: 'GRAVE' | 'MODERADA' | 'LEVE';
    let violationType: 'grave' | 'moderada' | 'leve';
    if (maxExceso.exceso > 20) {
        severidad = 'GRAVE';
        violationType = 'grave';
    } else if (maxExceso.exceso > 10) {
        severidad = 'MODERADA';
        violationType = 'moderada'; // ✅ CORRECCIÓN: 'moderada' no 'moderado'
    } else {
        severidad = 'LEVE';
        violationType = 'leve';
    }

    // Evidencia de consistencia de tramo (para promover MATCH_DISTANCE_HIGH → CONFIRMED)
    const wayIdDominant = modeIgnoreNull(ordenados.map(e => e.wayId ?? null));
    const validPoints = ordenados.filter(
        e => (e.wayId ?? null) === wayIdDominant && e.matchQuality?.matchType !== 'extrapolated'
    );
    const consistentPoints = validPoints.length;

    // Saltos de vía: cambios de wayId entre puntos consecutivos (diagnóstico GRAVE)
    let saltosViaEnVentana = 0;
    for (let k = 1; k < ordenados.length; k++) {
        const prevWay = ordenados[k - 1].wayId ?? null;
        const currWay = ordenados[k].wayId ?? null;
        if (prevWay !== currWay) saltosViaEnVentana++;
    }
    const matchDistances = validPoints
        .map(e => e.matchQuality?.matchDistance)
        .filter((d): d is number => d != null && Number.isFinite(d));
    const medianMatchDistance = median(matchDistances);

    // Generar ID único
    const id = `${maxExceso.vehicleId}-${maxExceso.sessionId}-${startTime.getTime()}-${index}`;

    return {
        id,
        vehicleId: maxExceso.vehicleId,
        sessionId: maxExceso.sessionId,
        startTime,
        endTime,
        peakTime: maxExceso.timestamp,
        durationSeconds,
        durationConsecutiveIntervalsSeconds,
        lat: maxExceso.lat,
        lon: maxExceso.lon,
        maxExcess: Math.round(maxExceso.exceso * 10) / 10,
        maxSpeed: Math.round(maxSpeed * 10) / 10,
        avgExcess: Math.round(avgExcess * 10) / 10,
        avgSpeed: Math.round(avgSpeed * 10) / 10,
        speedLimit: maxExceso.limite,
        severidad,
        violationType,
        rotativoOn,
        tipoVia: maxExceso.tipoVia,
        totalViolations: ordenados.length,
        distanceKm: Math.round(distanceKm * 100) / 100,
        limitSource: maxExceso.limitSource,
        osmWayId: maxExceso.wayId ?? null,
        decision: maxExceso.decision,
        matchQuality: maxExceso.matchQuality,
        gpsQuality: maxExceso.gpsQuality,
        speedQuality: maxExceso.speedQuality,
        gpsHdop: maxExceso.gpsHdop,
        gpsNumSats: maxExceso.gpsNumSats,
        gpsFix: maxExceso.gpsFix,
        antiParallelRejected: maxExceso.antiParallelRejected,
        episodeWayIdDominant: wayIdDominant,
        episodeConsistentPoints: consistentPoints,
        episodeMedianMatchDistance: medianMatchDistance,
        saltosViaEnVentana
    };
}

/**
 * Detectar excesos y agruparlos por episodios
 * Si Valhalla falló (400, etc.), valhallaFailed=true: no concluir "sin excesos"
 */
export async function detectarEpisodiosSesion(
    sessionId: string,
    from?: Date | string,
    to?: Date | string,
    options?: {
        skipSpatialFetch?: boolean;
        /** Duración mínima del episodio en segundos (default: 8) */
        minDurationSeconds?: number;
        /** Mínimo de puntos por episodio (default: 5) */
        minPoints?: number;
    }
): Promise<{ episodios: EpisodioExceso[]; noEvidencePoints: NoEvidencePoint[]; valhallaFailed?: boolean; sessionDiagnostics?: SessionDiagnostics }> {
    const { excesos, noEvidencePoints, valhallaFailed, sessionDiagnostics } = await detectarExcesosSesion(sessionId, from, to, options);
    const episodios = agruparPorEpisodios(excesos, 10, {
        minDurationSeconds: options?.minDurationSeconds,
        minPoints: options?.minPoints
    });
    return { episodios, noEvidencePoints, valhallaFailed, sessionDiagnostics };
}

/**
 * Analizar velocidades de múltiples sesiones
 */
export async function analizarVelocidades(sessionIds: string[], from?: Date | string, to?: Date | string): Promise<{
    excesos_totales: number;
    excesos_graves: number;
    excesos_justificados: number;
    velocidad_maxima: number;
    velocidad_promedio: number;
    excesos: ExcesoVelocidad[];
}> {
    const todosExcesos: ExcesoVelocidad[] = [];

    for (const sessionId of sessionIds) {
        const { excesos } = await detectarExcesosSesion(sessionId, from, to);
        todosExcesos.push(...excesos);
    }

    const excesosGraves = todosExcesos.filter(e => e.severidad === 'GRAVE').length;
    const excesosJustificados = todosExcesos.filter(e => e.justificado).length;

    // Calcular velocidades de todas las sesiones

    const gpsWhere: { sessionId: { in: string[] }; speed: { gt: number }; timestamp?: { gte: Date; lte: Date } } = {
        sessionId: { in: sessionIds },
        speed: { gt: 0 }
    };
    if (from && to) {
        gpsWhere.timestamp = { gte: new Date(from), lte: new Date(to) };
    }
    const gpsData = await prisma.gpsMeasurement.findMany({
        where: gpsWhere,
        select: { speed: true }
    });

    const velocidades = gpsData
        .map(g => Number(g.speed) || 0)
        .filter(s => esVelocidadValida(s));
    
    // ✅ FIX: Evitar stack overflow con arrays grandes usando reduce en lugar de Math.max(...array)
    const velocidadMaxima = velocidades.length > 0 
        ? velocidades.reduce((max, v) => Math.max(max, v), 0) 
        : 0;
    const velocidadPromedio = velocidades.length > 0
        ? velocidades.reduce((a, b) => a + b, 0) / velocidades.length
        : 0;

    return {
        excesos_totales: todosExcesos.length,
        excesos_graves: excesosGraves,
        excesos_justificados: excesosJustificados,
        velocidad_maxima: Math.round(velocidadMaxima * 10) / 10,
        velocidad_promedio: Math.round(velocidadPromedio * 10) / 10,
        excesos: todosExcesos
    };
}

// ============================================================================
// EXPORTAR
// ============================================================================

export const speedAnalyzer = {
    detectarExcesosSesion,  // ✅ Coma verificada
    detectarEpisodiosSesion, // Nueva función para episodios
    agruparPorEpisodios,     // Función de agrupación
    analizarVelocidades,     // ✅ Coma verificada
    LIMITES_CAMIONES,
    TOLERANCIA_EMERGENCIA
};

