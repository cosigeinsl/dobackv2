/**
 * Post-procesador de violaciones de velocidad (motor avanzado)
 *
 * Procesa sesiones con el motor avanzado (episodios, ContinuityPathResolver, OSM)
 * para sobrescribir las violaciones básicas generadas por UploadPostProcessor.
 *
 * Usado por: IngestionService (tras ingesta automática)
 * Misma lógica que: regenerar-violaciones-velocidad.ts
 */

import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { mapGeofencesToCheck, puntoDentroAlgunaGeocerca } from '../utils/geofencePointCheck';
import { logger } from '../utils/logger';
import {
    ANALYSIS_VERSION,
    computeConfidenceAndReview,
    computeConfirmationStatusAndReasons,
    detectarEpisodiosSesion,
    type EpisodioExceso
} from './speedAnalyzer';

const CHUNK_SIZE = 2000;

async function cargarGeocercasParaOrg(organizationId: string) {
    const geofences = await prisma.geofence.findMany({
        where: { organizationId, enabled: true },
        select: { type: true, geometryCenter: true, geometryRadius: true, geometry: true }
    });
    return mapGeofencesToCheck(geofences);
}

export interface ProcessResult {
    totalViolations: number;
    sessionsProcessed: number;
    sessionsWithViolations: number;
    errors: string[];
}

export interface ProcessOptions {
    skipSpatial?: boolean;
    minDurationSeconds?: number;
    minPoints?: number;
}

/**
 * Procesa violaciones de velocidad con motor avanzado para las sesiones indicadas.
 * Sobrescribe las violaciones básicas existentes.
 */
export async function processSessionsWithAdvancedViolations(
    sessionIds: string[],
    options?: ProcessOptions
): Promise<ProcessResult> {
    const result: ProcessResult = {
        totalViolations: 0,
        sessionsProcessed: 0,
        sessionsWithViolations: 0,
        errors: []
    };

    if (sessionIds.length === 0) return result;

    const sessions = await prisma.session.findMany({
        where: { id: { in: sessionIds } },
        select: { id: true, vehicleId: true, organizationId: true, startTime: true }
    });

    if (sessions.length === 0) {
        logger.warn('[SpeedViolationPostProcessor] No se encontraron sesiones para procesar');
        return result;
    }

    const geocercasCache = new Map<string, Awaited<ReturnType<typeof cargarGeocercasParaOrg>>>();

    for (const session of sessions) {
        try {
            const { episodios, noEvidencePoints, valhallaFailed } = await detectarEpisodiosSesion(session.id, undefined, undefined, {
                skipSpatialFetch: options?.skipSpatial ?? false,
                minDurationSeconds: options?.minDurationSeconds,
                minPoints: options?.minPoints
            });

            if (valhallaFailed && episodios.length === 0 && noEvidencePoints.length === 0) {
                result.sessionsProcessed++;
                continue;
            }

            if (episodios.length === 0 && noEvidencePoints.length === 0) {
                await prisma.speedViolation.deleteMany({ where: { sessionId: session.id } }).catch(() => { });
                result.sessionsProcessed++;
                continue;
            }

            if (!geocercasCache.has(session.organizationId)) {
                geocercasCache.set(session.organizationId, await cargarGeocercasParaOrg(session.organizationId));
            }
            const geocercas = geocercasCache.get(session.organizationId)!;

            const speedViolationsData: Prisma.SpeedViolationCreateManyInput[] = [];
            for (const episodio of episodios as EpisodioExceso[]) {
                const dentro = puntoDentroAlgunaGeocerca(episodio.lat, episodio.lon, geocercas);
                if (dentro) continue;

                const { confidenceScore, reviewStatus } = computeConfidenceAndReview(episodio);
                const { confirmationStatus, reasonCodes } = computeConfirmationStatusAndReasons(episodio);
                const d = episodio.decision;

                speedViolationsData.push({
                    sessionId: session.id,
                    timestamp: episodio.peakTime ?? episodio.startTime,
                    lat: episodio.lat,
                    lon: episodio.lon,
                    speed: episodio.maxSpeed,
                    speedLimit: episodio.speedLimit,
                    excess: episodio.maxExcess,
                    violationType: episodio.violationType,
                    roadType: episodio.tipoVia || 'unknown',
                    rotativoOn: episodio.rotativoOn || false,
                    inPark: false,
                    vehicleId: session.vehicleId,
                    organizationId: session.organizationId,
                    confidence:
                        episodio.limitSource === 'osm' || episodio.limitSource === 'valhalla' || episodio.limitSource === 'default_by_roadClass'
                            ? 'high'
                            : episodio.limitSource === 'heuristic' || episodio.limitSource === 'road_class_default'
                                ? 'medium'
                                : 'low',
                    source: episodio.limitSource ?? 'unknown',
                    reviewStatus,
                    confidenceScore,
                    startTime: episodio.startTime,
                    endTime: episodio.endTime,
                    durationConsecutiveIntervalsSeconds: episodio.durationConsecutiveIntervalsSeconds ?? undefined,
                    osmWayId: episodio.osmWayId ?? undefined,
                    limitSource: d?.source ?? episodio.limitSource ?? undefined,
                    ruleApplied: d?.ruleApplied ?? undefined,
                    rawOsmTags: d?.rawOsmTags ?? undefined,
                    valhallaSnippet: d?.valhallaSnippet ?? undefined,
                    valhallaRoadClass: episodio.matchQuality?.roadClass ?? undefined,
                    matchDistance: episodio.matchQuality?.matchDistance ?? undefined,
                    matchType: episodio.matchQuality?.matchType ?? undefined,
                    gpsHdop: episodio.gpsHdop ?? undefined,
                    gpsNumSats: episodio.gpsNumSats ?? undefined,
                    gpsFix: episodio.gpsFix ?? undefined,
                    gpsQuality: episodio.gpsQuality ?? undefined,
                    speedQuality: episodio.speedQuality ?? undefined,
                    confirmationStatus,
                    reasonCodes: reasonCodes.length > 0 ? reasonCodes : undefined,
                    analysisVersion: ANALYSIS_VERSION
                });
            }

            for (const pt of noEvidencePoints) {
                speedViolationsData.push({
                    sessionId: session.id,
                    timestamp: pt.timestamp,
                    lat: pt.lat,
                    lon: pt.lon,
                    speed: pt.speed,
                    speedLimit: 0,
                    excess: 0,
                    violationType: 'SPEED_EXCESS_NO_EVIDENCE',
                    roadType: 'unknown',
                    rotativoOn: pt.rotativoOn,
                    inPark: false,
                    vehicleId: session.vehicleId,
                    organizationId: session.organizationId,
                    confidence: 'low',
                    source: 'unknown',
                    reviewStatus: 'DESCARTADA',
                    confidenceScore: 0,
                    startTime: pt.timestamp,
                    endTime: pt.timestamp,
                    limitSource: undefined,
                    ruleApplied: 'NO_EVIDENCE',
                    rawOsmTags: {
                        _noEvidenceCandidates: pt.candidatesSnippet ?? [],
                        _noEvidenceAudit: pt.auditContext ?? undefined
                    },
                    valhallaRoadClass: pt.roadClass ?? undefined,
                    matchDistance: pt.matchDistance ?? undefined,
                    matchType: pt.matchType ?? undefined,
                    confirmationStatus: 'REJECTED',
                    reasonCodes: ['NO_EVIDENCE'],
                    analysisVersion: ANALYSIS_VERSION
                });
            }

            if (speedViolationsData.length > 0) {
                await prisma.speedViolation.deleteMany({ where: { sessionId: session.id } }).catch(() => { });

                for (let c = 0; c < speedViolationsData.length; c += CHUNK_SIZE) {
                    const chunk = speedViolationsData.slice(c, c + CHUNK_SIZE);
                    await prisma.speedViolation.createMany({ data: chunk });
                }

                result.totalViolations += speedViolationsData.length;
                result.sessionsWithViolations++;
            }

            result.sessionsProcessed++;
        } catch (error: unknown) {
            const msg = `Sesión ${session.id}: ${error instanceof Error ? error.message : String(error)}`;
            logger.error(`[SpeedViolationPostProcessor] ${msg}`);
            result.errors.push(msg);
        }
    }

    if (result.sessionsWithViolations > 0) {
        logger.info(`[SpeedViolationPostProcessor] Motor avanzado: ${result.totalViolations} violaciones en ${result.sessionsWithViolations} sesiones`);
    }

    return result;
}
