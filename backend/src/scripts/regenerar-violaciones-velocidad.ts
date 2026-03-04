/**
 * 🔄 SCRIPT DE REGENERACIÓN DE VIOLACIONES DE VELOCIDAD
 *
 * Regenera violaciones de velocidad para todas las sesiones existentes
 * o para una organización específica.
 *
 * Uso:
 *   npx tsx src/scripts/regenerar-violaciones-velocidad.ts [organizationId] [--truncate]
 *   npx tsx src/scripts/regenerar-violaciones-velocidad.ts --audit-session <sessionId>
 *
 * --truncate       Vacía speed_violations al inicio (libera espacio en disco)
 * --concurrency N  Procesa N sesiones en paralelo (default: 2)
 * --skip-spatial   Omite consultas OSM espaciales (solo wayIds; evita bloqueos en road_speed_limits)
 * --audit-session  Procesa solo esa sesión y guarda payload completo en backend/audit/
 */

import * as fs from 'fs';
import * as path from 'path';
import { prisma } from '../lib/prisma';
import {
    agruparPorEpisodios,
    ANALYSIS_VERSION,
    computeConfidenceAndReview,
    computeConfirmationStatusAndReasons,
    detectarEpisodiosSesion,
    detectarExcesosSesion,
    excesoToPointAuditRecord,
    type EpisodioExceso
} from '../services/speedAnalyzer';
import { mapGeofencesToCheck, puntoDentroAlgunaGeocerca, type GeofenceCheck } from '../utils/geofencePointCheck';
import { logger } from '../utils/logger';
import './regenerar-env'; // PRIMERO: carga .env y ajusta pool Prisma (connection_limit=5, connect_timeout=30)

async function cargarGeocercasParaOrg(organizationId: string) {
    const geofences = await prisma.geofence.findMany({
        where: { organizationId, enabled: true },
        select: { type: true, geometryCenter: true, geometryRadius: true, geometry: true }
    });
    return mapGeofencesToCheck(geofences);
}

async function regenerarViolacionesVelocidad(
    organizationId?: string,
    truncateFirst = false,
    maxSessions?: number,
    concurrency = 2,
    skipSpatial = false,
    episodeOptions?: { minDurationSeconds?: number; minPoints?: number },
    fromDate?: Date
) {
    logger.info('🔄 Iniciando regeneración de violaciones de velocidad...');

    try {
        // FUSE: abortar si BD está vacía (evitar ejecución accidental tras wipe)
        const [orgCount, sessionCount] = await Promise.all([
            prisma.organization.count(),
            prisma.session.count()
        ]);
        logger.info(`📊 Recuento pre-ejecución: ${orgCount} organizaciones, ${sessionCount} sesiones`);
        if (orgCount === 0 || sessionCount === 0) {
            logger.error('❌ FUSE: Abortando. Organization.count=0 o Session.count=0. Posible BD vacía por cascada.');
            throw new Error('FUSE: BD vacía (Organizations=0 o Sessions=0). No ejecutar regeneración.');
        }

        if (truncateFirst) {
            const countBefore = await prisma.speedViolation.count();
            logger.info(`🗑️ Truncando speed_violations (${countBefore} registros actuales, libera espacio en disco)...`);
            await prisma.$executeRawUnsafe('TRUNCATE speed_violations RESTART IDENTITY');
            logger.info('✅ Tabla truncada');
        }

        const whereClause: any = {};
        if (organizationId) {
            whereClause.organizationId = organizationId;
            logger.info(`📋 Filtrando por organización: ${organizationId}`);
        }
        if (fromDate) {
            whereClause.startTime = { gte: fromDate };
            logger.info(`📅 Filtrando sesiones desde: ${fromDate.toISOString().split('T')[0]}`);
        }

        const allSessions = await prisma.session.findMany({
            where: whereClause,
            select: {
                id: true,
                vehicleId: true,
                organizationId: true,
                startTime: true
            },
            orderBy: { startTime: 'desc' }
        });

        const sessions = maxSessions != null ? allSessions.slice(0, maxSessions) : allSessions;
        if (maxSessions != null) {
            logger.info(`📊 Encontradas ${allSessions.length} sesiones, procesando ${sessions.length} (--limit ${maxSessions})`);
        } else {
            logger.info(`📊 Encontradas ${sessions.length} sesiones para procesar`);
        }

        if (sessions.length === 0) {
            logger.warn('⚠️ No se encontraron sesiones para procesar');
            return;
        }

        if (skipSpatial) {
            logger.info('⏭️ Modo --skip-spatial: omitiendo consultas OSM espaciales (solo wayIds)');
        }

        const globalMetrics = {
            byLimitSource: {} as Record<string, number>,
            byConfirmationStatus: {} as Record<string, number>,
            byReasonCode: {} as Record<string, number>,
            byReasonCodeRejected: {} as Record<string, number>,
            bySeverity: {} as Record<string, number>,
            dudosa: 0,
            speedLimit20: 0,
            corridorConflictsDetected: 0
        };
        const globalDiagnostics = {
            puntosCanonicalValhalla: 0,
            puntosCanonicalDefaultByRoadClass: 0,
            puntosCanonicalOsm: 0,
            puntosCanonicalDefault: 0,
            puntosOverrideApplied: 0,
            matchTypeMatched: 0,
            matchTypeInterpolated: 0,
            matchTypeExtrapolated: 0,
            matchDist0_15: 0,
            matchDist15_30: 0,
            matchDist30_50: 0,
            matchDistOver50: 0,
            sesionesConDiagnostico: 0
        };
        const rejectedSamples: Array<{
            sessionId: string;
            timestamp: Date;
            hdop?: number | null;
            satellites?: number | null;
            matchDistance?: number | null;
            matchType?: string | null;
            ruleApplied?: string;
            limitSource?: string;
            roadClass?: string | null;
        }> = [];
        const MAX_REJECTED_SAMPLES = 20;
        let promotedBySegmentConsistency = 0;

        const geocercasCache = new Map<string, GeofenceCheck[]>();

        type SessionResult = {
            violations: number;
            descartadas: number;
            hasViolations: boolean;
            valhallaFailed: boolean;
            error?: string;
            metrics: { byLimitSource: Record<string, number>; byConfirmationStatus?: Record<string, number>; byReasonCode?: Record<string, number>; byReasonCodeRejected?: Record<string, number>; bySeverity?: Record<string, number>; promotedBySegmentConsistency?: number; corridorConflictsDetected?: number; dudosa: number; speedLimit20: number };
            rejectedSamples?: Array<{ sessionId: string; timestamp: Date; hdop?: number | null; satellites?: number | null; matchDistance?: number | null; matchType?: string | null; ruleApplied?: string; limitSource?: string; roadClass?: string | null }>;
            sessionDiagnostics?: import('../services/speedAnalyzer').SessionDiagnostics;
        };

        async function processSession(
            session: { id: string; vehicleId: string; organizationId: string; startTime: Date },
            index: number
        ): Promise<SessionResult> {
            const progress = `[${index + 1}/${sessions.length}]`;
            try {
                const { episodios, noEvidencePoints, valhallaFailed, sessionDiagnostics } = await detectarEpisodiosSesion(session.id, undefined, undefined, {
                    skipSpatialFetch: skipSpatial,
                    minDurationSeconds: episodeOptions?.minDurationSeconds,
                    minPoints: episodeOptions?.minPoints
                });

                if (index < 3 || episodios.length > 0) {
                    logger.debug(`[${progress}] Sesión ${session.id}: ${episodios.length} episodios, valhallaFailed=${valhallaFailed}`);
                }

                if (valhallaFailed && episodios.length === 0) {
                    return {
                        violations: 0,
                        descartadas: 0,
                        hasViolations: false,
                        valhallaFailed: true,
                        metrics: { byLimitSource: {}, byConfirmationStatus: {}, byReasonCode: {}, byReasonCodeRejected: {}, bySeverity: {}, promotedBySegmentConsistency: 0, corridorConflictsDetected: 0, dudosa: 0, speedLimit20: 0 },
                        rejectedSamples: [],
                        sessionDiagnostics: undefined
                    };
                }

                if (episodios.length > 0 || noEvidencePoints.length > 0) {
                    if (!geocercasCache.has(session.organizationId)) {
                        geocercasCache.set(session.organizationId, await cargarGeocercasParaOrg(session.organizationId));
                    }
                    const geocercas = geocercasCache.get(session.organizationId)!;

                    const speedViolationsData: any[] = [];
                    let descartadasPorGeocerca = 0;
                    const CHUNK_SIZE = 2000;
                    const metrics = {
                        byLimitSource: {} as Record<string, number>,
                        byConfirmationStatus: {} as Record<string, number>,
                        byReasonCode: {} as Record<string, number>,
                        byReasonCodeRejected: {} as Record<string, number>,
                        bySeverity: {} as Record<string, number>,
                        promotedBySegmentConsistency: 0,
                        corridorConflictsDetected: 0,
                        dudosa: 0,
                        speedLimit20: 0
                    };
                    const sessionRejectedSamples: Array<{ sessionId: string; timestamp: Date; hdop?: number | null; satellites?: number | null; matchDistance?: number | null; matchType?: string | null; ruleApplied?: string; limitSource?: string; roadClass?: string | null }> = [];
                    let gravesLogged = 0;
                    const MAX_GRAVE_LOGS = 5;

                    for (const episodio of episodios as EpisodioExceso[]) {
                        const dentro = puntoDentroAlgunaGeocerca(episodio.lat, episodio.lon, geocercas);
                        if (dentro) {
                            descartadasPorGeocerca++;
                            continue;
                        }

                        if (episodio.severidad === 'GRAVE' && gravesLogged < MAX_GRAVE_LOGS) {
                            gravesLogged++;
                            logger.debug(`[GRAVE ${gravesLogged}] Episodio diagnóstico`, {
                                sessionId: session.id,
                                wayIdDominant: episodio.episodeWayIdDominant,
                                episodeConsistentPoints: episodio.episodeConsistentPoints,
                                saltosViaEnVentana: episodio.saltosViaEnVentana,
                                top3Spatial: episodio.decision?.spatialCandidates?.slice(0, 3).map(s => ({ limit: s.speedLimit, distM: s.distM, roadType: s.roadType })),
                                valhallaEdge: episodio.decision?.valhallaSnippet ? { limit: episodio.decision.valhallaSnippet.speed_limit, matchDistance: episodio.decision.valhallaSnippet.matchDistance, roadClass: episodio.decision.valhallaSnippet.road_class } : null,
                                matchQuality: episodio.matchQuality ? { matchType: episodio.matchQuality.matchType, matchDistance: episodio.matchQuality.matchDistance } : null
                            });
                        }

                        const { confidenceScore, reviewStatus } = computeConfidenceAndReview(episodio);
                        const { confirmationStatus, reasonCodes, promotedBySegmentConsistency: promoted } = computeConfirmationStatusAndReasons(episodio);
                        if (promoted) metrics.promotedBySegmentConsistency = (metrics.promotedBySegmentConsistency ?? 0) + 1;
                        if (reasonCodes.includes('LIMIT_CONFLICT_WITH_CORRIDOR')) metrics.corridorConflictsDetected = (metrics.corridorConflictsDetected ?? 0) + 1;
                        for (const code of reasonCodes) {
                            metrics.byReasonCode[code] = (metrics.byReasonCode[code] || 0) + 1;
                            if (confirmationStatus === 'REJECTED') {
                                metrics.byReasonCodeRejected[code] = (metrics.byReasonCodeRejected[code] || 0) + 1;
                            }
                        }

                        // Plan PR4: Guardar todas las violaciones (CONFIRMED, NOT_CONFIRMED, REJECTED)
                        // KPIs/UX filtran por confirmationStatus = 'CONFIRMED'

                        // Normalizar: decision.source es canónico; limitSource legacy se mapea a osm_explicit
                        const rawSrc = episodio.decision?.source ?? episodio.limitSource ?? 'unknown';
                        const src = rawSrc === 'osm' ? 'osm_explicit' : rawSrc;
                        metrics.byLimitSource[src] = (metrics.byLimitSource[src] || 0) + 1;
                        metrics.byConfirmationStatus[confirmationStatus] = (metrics.byConfirmationStatus[confirmationStatus] || 0) + 1;
                        metrics.bySeverity[episodio.violationType] = (metrics.bySeverity[episodio.violationType] || 0) + 1;
                        if (reviewStatus === 'DUDOSA') metrics.dudosa++;
                        if (episodio.speedLimit === 20) metrics.speedLimit20++;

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
                                    : episodio.limitSource === 'heuristic'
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
                            rawOsmTags: (d?.rawOsmTags || d?.truckLimitDgt != null || d?.roadLimitReal != null || d?.roadLimitSource != null)
                                ? { ...(d?.rawOsmTags ?? {}), truckLimitDgt: d?.truckLimitDgt, roadLimitReal: d?.roadLimitReal, roadLimitSource: d?.roadLimitSource }
                                : undefined,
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
                        if (confirmationStatus === 'REJECTED' && sessionRejectedSamples.length < MAX_REJECTED_SAMPLES) {
                            sessionRejectedSamples.push({
                                sessionId: session.id,
                                timestamp: episodio.peakTime ?? episodio.startTime,
                                hdop: episodio.gpsHdop ?? undefined,
                                satellites: episodio.gpsNumSats ?? undefined,
                                matchDistance: episodio.matchQuality?.matchDistance ?? undefined,
                                matchType: episodio.matchQuality?.matchType ?? undefined,
                                ruleApplied: episodio.decision?.ruleApplied ?? undefined,
                                limitSource: episodio.decision?.source ?? episodio.limitSource ?? undefined,
                                roadClass: episodio.matchQuality?.roadClass ?? undefined
                            });
                        }
                    }

                    // NO_EVIDENCE: persistir como SPEED_EXCESS_NO_EVIDENCE (auditable, no sancionable)
                    for (const pt of noEvidencePoints) {
                        metrics.byConfirmationStatus['REJECTED'] = (metrics.byConfirmationStatus['REJECTED'] || 0) + 1;
                        metrics.byReasonCode['NO_EVIDENCE'] = (metrics.byReasonCode['NO_EVIDENCE'] || 0) + 1;
                        metrics.bySeverity['SPEED_EXCESS_NO_EVIDENCE'] = (metrics.bySeverity['SPEED_EXCESS_NO_EVIDENCE'] || 0) + 1;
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
                                _noEvidenceAudit: pt.auditContext ?? undefined,
                                hadWayIdResult: pt.auditContext?.hadWayIdResult,
                                hadOsmSpatialResult: pt.auditContext?.hadOsmSpatialResult,
                                osmSpatialSourceOsm: pt.auditContext?.osmSpatialSourceOsm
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
                        await prisma.speedViolation.deleteMany({
                            where: { sessionId: session.id }
                        }).catch(() => { });

                        // Inserción por chunks (evita payloads grandes)
                        for (let c = 0; c < speedViolationsData.length; c += CHUNK_SIZE) {
                            const chunk = speedViolationsData.slice(c, c + CHUNK_SIZE);
                            await prisma.speedViolation.createMany({ data: chunk });
                        }

                        const byStatus = metrics.byConfirmationStatus ?? {};
                        if (index < 5 || speedViolationsData.length > 10) {
                            logger.debug(`[${progress}] Persistidas ${speedViolationsData.length} violaciones`, {
                                CONFIRMED: byStatus.CONFIRMED ?? 0,
                                NOT_CONFIRMED: byStatus.NOT_CONFIRMED ?? 0,
                                REJECTED: byStatus.REJECTED ?? 0,
                                corridorConflictsDetected: metrics.corridorConflictsDetected,
                                promoted: metrics.promotedBySegmentConsistency
                            });
                        }

                        return {
                            violations: speedViolationsData.length,
                            descartadas: descartadasPorGeocerca,
                            hasViolations: true,
                            valhallaFailed: false,
                            metrics,
                            rejectedSamples: sessionRejectedSamples,
                            sessionDiagnostics
                        };
                    }
                    return {
                        violations: 0,
                        descartadas: descartadasPorGeocerca,
                        hasViolations: false,
                        valhallaFailed: false,
                        metrics,
                        rejectedSamples: [],
                        sessionDiagnostics
                    };
                }

                await prisma.speedViolation.deleteMany({
                    where: { sessionId: session.id }
                }).catch(() => { });

                return {
                    violations: 0,
                    descartadas: 0,
                    hasViolations: false,
                    valhallaFailed: false,
                    metrics: { byLimitSource: {}, byConfirmationStatus: {}, byReasonCode: {}, byReasonCodeRejected: {}, bySeverity: {}, promotedBySegmentConsistency: 0, corridorConflictsDetected: 0, dudosa: 0, speedLimit20: 0 },
                    rejectedSamples: [],
                    sessionDiagnostics
                };
            } catch (error: any) {
                const errorMsg = `Error procesando sesión ${session.id}: ${error.message}`;
                logger.error(`❌ ${progress} ${errorMsg}`);
                return {
                    violations: 0,
                    descartadas: 0,
                    hasViolations: false,
                    valhallaFailed: false,
                    error: errorMsg,
                    metrics: { byLimitSource: {}, byConfirmationStatus: {}, byReasonCode: {}, byReasonCodeRejected: {}, bySeverity: {}, promotedBySegmentConsistency: 0, corridorConflictsDetected: 0, dudosa: 0, speedLimit20: 0 },
                    rejectedSamples: [],
                    sessionDiagnostics: undefined
                };
            }
        }

        let totalCorridorConflictsDetected = 0;

        // Procesar sesiones en chunks con concurrencia
        let totalViolations = 0;
        let totalDescartadas = 0;
        let sesionesConViolaciones = 0;
        let sesionesSinViolaciones = 0;
        const erroresDetalle: string[] = [];

        for (let i = 0; i < sessions.length; i += concurrency) {
            const chunk = sessions.slice(i, i + concurrency);
            const results = await Promise.all(
                chunk.map((s, j) => processSession(s, i + j))
            );
            for (const r of results) {
                totalViolations += r.violations;
                totalDescartadas += r.descartadas;
                if (r.hasViolations) sesionesConViolaciones++;
                else sesionesSinViolaciones++;
                if (r.error) erroresDetalle.push(r.error);
                for (const [src, count] of Object.entries(r.metrics.byLimitSource)) {
                    globalMetrics.byLimitSource[src] = (globalMetrics.byLimitSource[src] || 0) + count;
                }
                globalMetrics.dudosa += r.metrics.dudosa;
                globalMetrics.speedLimit20 += r.metrics.speedLimit20;
                for (const [status, count] of Object.entries(r.metrics.byConfirmationStatus ?? {})) {
                    globalMetrics.byConfirmationStatus[status] = (globalMetrics.byConfirmationStatus[status] || 0) + count;
                }
                for (const [code, count] of Object.entries(r.metrics.byReasonCode ?? {})) {
                    globalMetrics.byReasonCode[code] = (globalMetrics.byReasonCode[code] || 0) + count;
                }
                for (const [code, count] of Object.entries(r.metrics.byReasonCodeRejected ?? {})) {
                    globalMetrics.byReasonCodeRejected[code] = (globalMetrics.byReasonCodeRejected[code] || 0) + count;
                }
                for (const s of r.rejectedSamples ?? []) {
                    if (rejectedSamples.length < MAX_REJECTED_SAMPLES) {
                        rejectedSamples.push(s);
                    }
                }
                promotedBySegmentConsistency += r.metrics.promotedBySegmentConsistency ?? 0;
                totalCorridorConflictsDetected += r.metrics.corridorConflictsDetected ?? 0;
                for (const [sev, count] of Object.entries(r.metrics.bySeverity ?? {})) {
                    globalMetrics.bySeverity[sev] = (globalMetrics.bySeverity[sev] || 0) + (count as number);
                }
                if (r.sessionDiagnostics) {
                    globalDiagnostics.puntosCanonicalValhalla += r.sessionDiagnostics.puntosCanonicalValhalla;
                    globalDiagnostics.puntosCanonicalDefaultByRoadClass += r.sessionDiagnostics.puntosCanonicalDefaultByRoadClass ?? 0;
                    globalDiagnostics.puntosCanonicalOsm += r.sessionDiagnostics.puntosCanonicalOsm;
                    globalDiagnostics.puntosCanonicalDefault += r.sessionDiagnostics.puntosCanonicalDefault;
                    globalDiagnostics.puntosOverrideApplied += r.sessionDiagnostics.puntosOverrideApplied;
                    globalDiagnostics.matchTypeMatched += r.sessionDiagnostics.matchTypeMatched;
                    globalDiagnostics.matchTypeInterpolated += r.sessionDiagnostics.matchTypeInterpolated;
                    globalDiagnostics.matchTypeExtrapolated += r.sessionDiagnostics.matchTypeExtrapolated;
                    globalDiagnostics.matchDist0_15 += r.sessionDiagnostics.matchDist0_15;
                    globalDiagnostics.matchDist15_30 += r.sessionDiagnostics.matchDist15_30;
                    globalDiagnostics.matchDist30_50 += r.sessionDiagnostics.matchDist30_50;
                    globalDiagnostics.matchDistOver50 += r.sessionDiagnostics.matchDistOver50;
                    globalDiagnostics.sesionesConDiagnostico++;
                }
            }
            if ((i + chunk.length) % 10 === 0 || i + chunk.length >= sessions.length) {
                logger.info(
                    `📊 Progreso: ${Math.min(i + chunk.length, sessions.length)}/${sessions.length} sesiones (${sesionesConViolaciones} con violaciones, ${totalViolations} total)`
                );
            }
        }

        const sesionesProcesadas = sesionesConViolaciones + sesionesSinViolaciones;
        const errores = erroresDetalle.length;

        logger.info('✅ Regeneración de violaciones de velocidad completada');
        logger.info('📊 RESUMEN:');
        logger.info(`   - Sesiones procesadas: ${sesionesProcesadas}`);
        logger.info(`   - Sesiones con violaciones: ${sesionesConViolaciones}`);
        logger.info(`   - Sesiones sin violaciones: ${sesionesSinViolaciones}`);
        logger.info(`   - Total violaciones guardadas: ${totalViolations}`);
        logger.info(`   - Violaciones descartadas (geocercas): ${totalDescartadas}`);
        logger.info(`   - Errores: ${errores}`);
        if (totalViolations > 0) {
            logger.info('📊 MÉTRICAS DE CALIDAD:');
            const pct = (n: number) => ((n / totalViolations) * 100).toFixed(1);
            for (const [src, count] of Object.entries(globalMetrics.byLimitSource).sort((a, b) => b[1] - a[1])) {
                logger.info(`   - limitSource=${src}: ${pct(count)}%`);
            }
            logger.info(`   - % DUDOSA: ${pct(globalMetrics.dudosa)}%`);
            logger.info(`   - % speedLimit=20: ${pct(globalMetrics.speedLimit20)}%`);
            if (Object.keys(globalMetrics.byConfirmationStatus).length > 0) {
                logger.info('📊 DISTRIBUCIÓN confirmationStatus:');
                for (const [status, count] of Object.entries(globalMetrics.byConfirmationStatus).sort((a, b) => b[1] - a[1])) {
                    logger.info(`   - ${status}: ${pct(count)}%`);
                }
            }
            logger.info(`   - promoted_by_segment_consistency: ${promotedBySegmentConsistency}`);
            logger.info(`   - corridor_conflicts_detected: ${totalCorridorConflictsDetected}`);
            if (Object.keys(globalMetrics.bySeverity).length > 0) {
                logger.info('📊 RATIO GRAVE/MODERADA/LEVE:');
                for (const [sev, count] of Object.entries(globalMetrics.bySeverity).sort((a, b) => b[1] - a[1])) {
                    logger.info(`   - ${sev}: ${pct(count)}%`);
                }
            }
            if (globalDiagnostics.sesionesConDiagnostico > 0) {
                const totalP = globalDiagnostics.puntosCanonicalValhalla + (globalDiagnostics.puntosCanonicalDefaultByRoadClass ?? 0) + globalDiagnostics.puntosCanonicalOsm + globalDiagnostics.puntosCanonicalDefault;
                const pctP = (n: number) => (totalP > 0 ? ((n / totalP) * 100).toFixed(1) : '0');
                const totalOverride = globalDiagnostics.puntosOverrideApplied;
                const totalPts = totalP || 1;
                logger.info('📊 DIAGNÓSTICO SESSION (Fase 0):');
                logger.info(`   - % canonical valhalla: ${pctP(globalDiagnostics.puntosCanonicalValhalla)}%`);
                logger.info(`   - % canonical default_by_roadClass (DGT): ${pctP(globalDiagnostics.puntosCanonicalDefaultByRoadClass ?? 0)}%`);
                logger.info(`   - % canonical osm: ${pctP(globalDiagnostics.puntosCanonicalOsm)}%`);
                logger.info(`   - % canonical default: ${pctP(globalDiagnostics.puntosCanonicalDefault)}%`);
                logger.info(`   - % viterbiContinuityOverride: ${((totalOverride / totalPts) * 100).toFixed(1)}% (Viterbi eligió fuente distinta al canonical por punto; no es min(truck,road))`);
                logger.info(`   - matchType: matched=${globalDiagnostics.matchTypeMatched} interpolated=${globalDiagnostics.matchTypeInterpolated} extrapolated=${globalDiagnostics.matchTypeExtrapolated}`);
                logger.info(`   - matchDistance: 0-15=${globalDiagnostics.matchDist0_15} 15-30=${globalDiagnostics.matchDist15_30} 30-50=${globalDiagnostics.matchDist30_50} >50=${globalDiagnostics.matchDistOver50}`);
                logger.info(`   - sesiones con diagnóstico: ${globalDiagnostics.sesionesConDiagnostico}`);
            }
            if (Object.keys(globalMetrics.byReasonCode).length > 0) {
                const topAll = Object.entries(globalMetrics.byReasonCode)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 10);
                logger.info('📊 TOP 10 reasonCodes (todos):');
                for (const [code, count] of topAll) {
                    logger.info(`   - ${code}: ${count}`);
                }
            }
            if (Object.keys(globalMetrics.byReasonCodeRejected).length > 0) {
                const topRejected = Object.entries(globalMetrics.byReasonCodeRejected)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 10);
                logger.info('📊 TOP 10 reasonCodes (solo REJECTED):');
                for (const [code, count] of topRejected) {
                    logger.info(`   - ${code}: ${count}`);
                }
            }
            if (rejectedSamples.length > 0) {
                const auditDir = path.join(__dirname, '../audit');
                if (!fs.existsSync(auditDir)) fs.mkdirSync(auditDir, { recursive: true });
                const samplePath = path.join(auditDir, `rejected-sample-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
                fs.writeFileSync(samplePath, JSON.stringify(rejectedSamples, null, 2), 'utf-8');
                logger.info(`📄 Sample REJECTED guardado: ${samplePath} (${rejectedSamples.length} registros)`);
            }
        }

        if (erroresDetalle.length > 0) {
            logger.warn('⚠️ Errores encontrados:');
            erroresDetalle.slice(0, 10).forEach((err) => logger.warn(`   - ${err}`));
            if (erroresDetalle.length > 10) {
                logger.warn(`   ... y ${erroresDetalle.length - 10} errores más`);
            }
        }
    } catch (error: any) {
        logger.error('❌ Error crítico en regeneración de violaciones:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

const args = process.argv.slice(2);
const auditSessionId = args.includes('--audit-session')
    ? args[args.indexOf('--audit-session') + 1]
    : undefined;
const limitIdx = args.indexOf('--limit');
const maxSessions = limitIdx >= 0 && args[limitIdx + 1] ? parseInt(args[limitIdx + 1], 10) : undefined;
const concurrencyIdx = args.indexOf('--concurrency');
const concurrency = concurrencyIdx >= 0 && args[concurrencyIdx + 1]
    ? Math.max(1, parseInt(args[concurrencyIdx + 1], 10))
    : 2;
const skipSpatial = args.includes('--skip-spatial');
const episodeMinDurationIdx = args.indexOf('--episode-min-duration');
const episodeMinDuration = episodeMinDurationIdx >= 0 && args[episodeMinDurationIdx + 1]
    ? parseInt(args[episodeMinDurationIdx + 1], 10) : undefined;
const episodeMinPointsIdx = args.indexOf('--episode-min-points');
const episodeMinPoints = episodeMinPointsIdx >= 0 && args[episodeMinPointsIdx + 1]
    ? parseInt(args[episodeMinPointsIdx + 1], 10) : undefined;
const episodeOptions =
    (episodeMinDuration != null || episodeMinPoints != null)
        ? { minDurationSeconds: episodeMinDuration, minPoints: episodeMinPoints }
        : undefined;
const fromDateIdx = args.indexOf('--from-date');
const fromDateStr = fromDateIdx >= 0 && args[fromDateIdx + 1] ? args[fromDateIdx + 1] : undefined;
const fromDate = fromDateStr ? (() => {
    const d = new Date(fromDateStr);
    d.setHours(0, 0, 0, 0);
    return isNaN(d.getTime()) ? undefined : d;
})() : undefined;

const skipArgs = new Set([
    '--truncate',
    '--audit-session',
    '--limit',
    '--concurrency',
    '--skip-spatial',
    '--episode-min-duration',
    '--episode-min-points',
    '--from-date',
    auditSessionId
].filter(Boolean));
if (limitIdx >= 0 && args[limitIdx + 1]) skipArgs.add(args[limitIdx + 1]);
if (concurrencyIdx >= 0 && args[concurrencyIdx + 1]) skipArgs.add(args[concurrencyIdx + 1]);
if (episodeMinDurationIdx >= 0 && args[episodeMinDurationIdx + 1]) skipArgs.add(args[episodeMinDurationIdx + 1]);
if (episodeMinPointsIdx >= 0 && args[episodeMinPointsIdx + 1]) skipArgs.add(args[episodeMinPointsIdx + 1]);
if (fromDateIdx >= 0 && args[fromDateIdx + 1]) skipArgs.add(args[fromDateIdx + 1]);
const organizationId = args.find((a) => !skipArgs.has(a) && !a.startsWith('--'));
const truncateFirst = args.includes('--truncate');

async function runAuditSession(sessionId: string): Promise<void> {
    const { getTraceAttributes } = await import('../services/MapMatchingService');
    const { excesos, valhallaFailed } = await detectarExcesosSesion(sessionId);
    const episodios = agruparPorEpisodios(excesos);

    const session = await prisma.session.findUnique({
        where: { id: sessionId },
        select: { id: true, vehicleId: true, organizationId: true, startTime: true }
    });
    if (!session) {
        logger.error(`Sesión ${sessionId} no encontrada`);
        process.exit(1);
    }

    const gpsRows = await prisma.$queryRawUnsafe<
        Array<{ latitude: number; longitude: number; timestamp: Date }>
    >(
        'SELECT latitude, longitude, timestamp FROM "GpsMeasurement" WHERE "sessionId" = $1 ORDER BY timestamp ASC',
        sessionId
    );
    const tracePoints = gpsRows.map((r) => ({ lat: r.latitude, lon: r.longitude }));
    const valhallaResponse = await getTraceAttributes(tracePoints);

    const auditDir = path.join(__dirname, '../audit');
    if (!fs.existsSync(auditDir)) fs.mkdirSync(auditDir, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const auditPath = path.join(auditDir, `${sessionId}-${timestamp}.json`);

    const auditPayload = {
        sessionId,
        vehicleId: session.vehicleId,
        organizationId: session.organizationId,
        startTime: session.startTime,
        auditTimestamp: new Date().toISOString(),
        valhallaFailed: valhallaFailed ?? false,
        payload: {
            tracePointsCount: tracePoints.length,
            tracePointsSample: tracePoints.slice(0, 5),
            valhallaResponse: valhallaResponse.valhallaFailed
                ? { errorStatus: valhallaResponse.errorStatus, errorBody: valhallaResponse.errorBody }
                : { resultsSample: valhallaResponse.results?.slice(0, 5) }
        },
        excesos: excesos.map((e) => ({
            lat: e.lat,
            lon: e.lon,
            timestamp: e.timestamp,
            velocidad: e.velocidad,
            limite: e.limite,
            exceso: e.exceso,
            limitSource: e.limitSource,
            wayId: e.wayId,
            decision: e.decision
        })),
        points: excesos.map((e) => excesoToPointAuditRecord(e)),
        episodios: episodios.map((ep) => {
            const { confirmationStatus, reasonCodes } = computeConfirmationStatusAndReasons(ep);
            return {
                lat: ep.lat,
                lon: ep.lon,
                startTime: ep.startTime,
                endTime: ep.endTime,
                speedLimit: ep.speedLimit,
                maxExcess: ep.maxExcess,
                limitSource: ep.limitSource,
                decision: ep.decision,
                confirmationStatus,
                reasonCodes
            };
        })
    };

    fs.writeFileSync(auditPath, JSON.stringify(auditPayload, null, 2), 'utf-8');
    logger.info(`✅ Audit guardado en ${auditPath}`);
}

if (auditSessionId) {
    runAuditSession(auditSessionId)
        .then(() => process.exit(0))
        .catch((err) => {
            logger.error('❌ Audit falló:', err);
            process.exit(1);
        });
} else if (organizationId && organizationId !== '--help' && organizationId !== '-h') {
    regenerarViolacionesVelocidad(organizationId, truncateFirst, maxSessions, concurrency, skipSpatial, episodeOptions, fromDate)
        .then(() => {
            logger.info('✅ Script completado exitosamente');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('❌ Script falló:', error);
            process.exit(1);
        });
} else if (args.includes('--help') || args.includes('-h')) {
    console.log(`
🔄 SCRIPT DE REGENERACIÓN DE VIOLACIONES DE VELOCIDAD

Uso:
  npx tsx src/scripts/regenerar-violaciones-velocidad.ts [organizationId] [--truncate] [--limit N] [--concurrency N] [--skip-spatial]
  npx tsx src/scripts/regenerar-violaciones-velocidad.ts --audit-session <sessionId>

  --truncate       Vacía speed_violations al inicio (libera espacio en disco)
  --limit N        Procesa solo las primeras N sesiones (útil para pruebas)
  --concurrency N  Sesiones en paralelo (default: 2, máx recomendado: 2-3 por pool DB)
  --skip-spatial   Omite consultas OSM espaciales (evita bloqueos en road_speed_limits)
  --episode-min-duration N  Duración mínima episodio en segundos (default: 8)
  --episode-min-points N    Mínimo puntos por episodio (default: 5)
  --from-date YYYY-MM-DD    Solo sesiones con startTime >= fecha
  --audit-session  Procesa solo esa sesión y guarda payload completo en backend/audit/

Ejemplos:
  npm run regenerar:violaciones -- --truncate
  npm run regenerar:violaciones -- a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26 --truncate
  npm run regenerar:violaciones -- 9d91c088-5941-40d7-8ff0-7bcd104fd563 --limit 10
  npm run regenerar:violaciones -- --audit-session abc-123-session-id
    `);
    process.exit(0);
} else {
    regenerarViolacionesVelocidad(undefined, truncateFirst, maxSessions, concurrency, skipSpatial, episodeOptions, fromDate)
        .then(() => {
            logger.info('✅ Script completado exitosamente');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('❌ Script falló:', error);
            process.exit(1);
        });
}
