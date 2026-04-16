/**
 * KPIs CALCULATOR SERVICE — Shared Types, Constants & Pure Utilities
 *
 * Rol: Módulo de utilidades compartidas para el sistema de KPIs del dashboard.
 * NO es un servicio de cálculo de KPIs avanzados por vehículo.
 *
 * Exporta:
 * - Tipos e interfaces del dominio (OperationalKey, DurationMap, DayBoundary...)
 * - Constantes operacionales (KPI_TIME_ZONE, KPI_KEYS, KPI_STATE_NAMES...)
 * - Funciones puras (formatDuration, clipDurationToRange, buildDayBoundaries...)
 * - calculateDailySummariesForKPIs — resúmenes de distancia/tiempo por día
 * - buildTimelineAggregation, buildDailyTimelineForVehicle — para timeline
 *
 * Usado por: kpis/KPITimelineService, kpis/KPIsSummaryService,
 *            kpis/KPIsPrecomputedService, kpis/KPIActivityService, kpis/index.ts
 * Para cálculo avanzado por vehículo/día ver: AdvancedKPICalculationService.ts
 *
 * @version 1.0 - Refactor Auditoría 2026-01-05
 */

import { Prisma } from '@prisma/client';
import { prisma, withPrismaReconnect } from '../lib/prisma';
import { createLogger } from '../utils/logger';
import { calculateDistanceFromGPS } from '../utils/distanceCalculator';
import { VehicleStateTracker, VehicleState } from './VehicleStateTracker';
import { haversineDistanceKm } from '../utils/geo';

const logger = createLogger('KPIsCalculatorService');

// ============================================================================
// TIPOS E INTERFACES
// ============================================================================

export type OperationalKey = 0 | 1 | 2 | 3 | 5;
export type DurationMap = Record<OperationalKey, number>;

export interface DayBoundary {
    start: Date;
    end: Date;
    localLabel: string;
}

export interface RawSegmentRecord {
    vehicleId: string;
    sessionId: string;
    clave: number;
    startTime: Date;
    endTime: Date | null;
}

export interface TimelineSegmentEntry {
    vehicleId: string;
    clave: OperationalKey;
    start: Date;
    end: Date;
    inferred: boolean;
    gap?: boolean;
}

export interface FillDecision {
    key: OperationalKey;
    isGap: boolean;
}

export interface DailySummary {
    totalDistanceKm: number;
    totalDurationSeconds: number;
}

export interface TimelineAggregationResult {
    durations: DurationMap;
    counts: DurationMap;
    totalSeconds: number;
    totalGapSeconds: number;
    gapSecondsByVehicle: Map<string, number>;
    perDayTotals: Array<{
        vehicleId: string;
        dayStart: Date;
        dayEnd: Date;
        localLabel: string;
        totalSeconds: number;
        gapSeconds: number;
    }>;
}

// ============================================================================
// CONSTANTES
// ============================================================================

export const KPI_TIME_ZONE = 'Europe/Madrid';
export const KPI_DEFAULT_KEY: OperationalKey = 1;
export const KPI_CONTINUITY_TTL_SECONDS = 2 * 3600; // 2 horas

export const KPI_KEY_TTLS: Partial<Record<OperationalKey, number>> = {
    0: 3 * 3600, // Taller máximo 3h
    2: 1 * 3600, // Emergencia máximo 1h
    3: 1 * 3600, // Siniestro máximo 1h
    5: 2 * 3600  // Fuera de parque sin rotativo máximo 2h
};

export const KPI_KEYS: ReadonlyArray<OperationalKey> = [0, 1, 2, 3, 5];

export const KPI_STATE_NAMES: Record<OperationalKey, string> = {
    0: 'Taller',
    1: 'Operativo en Parque',
    2: 'Salida en Emergencia',
    3: 'En Siniestro',
    5: 'Fuera de Parque sin Rotativo'
};

const kpiDateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: KPI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
});

// ============================================================================
// FUNCIONES DE UTILIDAD
// ============================================================================

export function createEmptyDurationMap(): DurationMap {
    return { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };
}

export function formatDuration(seconds: number): string {
    if (seconds < 0) seconds = 0;
    const totalMinutes = Math.floor(seconds / 60);
    const days = Math.floor(totalMinutes / (24 * 60));
    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
    const minutes = totalMinutes % 60;
    return `${days}d:${hours.toString().padStart(2, '0')}h:${minutes.toString().padStart(2, '0')}m`;
}

export function formatSeconds(seconds: number): string {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    return `${h}h ${m}m ${s}s`;
}

export function getLocalDateString(date: Date): string {
    return kpiDateFormatter.format(date);
}

export function clipDurationToRange(
    segmentStart: Date,
    segmentEnd: Date | null,
    rangeStart?: Date,
    rangeEndExclusive?: Date
): number {
    const safeEnd = segmentEnd ?? new Date();
    const startMs = segmentStart.getTime();
    const endMs = Math.max(safeEnd.getTime(), startMs);

    let clippedStart = startMs;
    let clippedEnd = endMs;

    if (rangeStart) {
        clippedStart = Math.max(clippedStart, rangeStart.getTime());
    }
    if (rangeEndExclusive) {
        clippedEnd = Math.min(clippedEnd, rangeEndExclusive.getTime());
    }

    const duration = clippedEnd - clippedStart;
    return duration > 0 ? duration / 1000 : 0;
}

export function isSegmentOverlapping(segment: RawSegmentRecord, start: Date, end: Date): boolean {
    const segEnd = segment.endTime ?? segment.startTime;
    return segment.startTime.getTime() < end.getTime() && segEnd.getTime() > start.getTime();
}

export function clipSegmentToBoundary(
    segment: RawSegmentRecord,
    start: Date,
    end: Date
): { start: Date; end: Date } | null {
    const segEnd = segment.endTime ?? segment.startTime;
    const clippedStart = new Date(Math.max(segment.startTime.getTime(), start.getTime()));
    const clippedEnd = new Date(Math.min(segEnd.getTime(), end.getTime()));
    if (clippedStart >= clippedEnd) return null;
    return { start: clippedStart, end: clippedEnd };
}

export function determineFillKey(
    currentKey: OperationalKey | null,
    observedAt: Date | null,
    cursor: Date,
    ttlSeconds: number,
    defaultKey: OperationalKey
): FillDecision {
    if (currentKey === null || observedAt === null) {
        return { key: defaultKey, isGap: true };
    }

    const elapsedSeconds = (cursor.getTime() - observedAt.getTime()) / 1000;
    const keyTtl = KPI_KEY_TTLS[currentKey] ?? ttlSeconds;

    if (elapsedSeconds > keyTtl) {
        return { key: defaultKey, isGap: true };
    }

    return { key: currentKey, isGap: false };
}

export function buildDayBoundaries(dateFrom?: Date, dateToExclusive?: Date): DayBoundary[] {
    if (!dateFrom || !dateToExclusive) return [];

    const boundaries: DayBoundary[] = [];
    const currentDate = new Date(dateFrom);
    currentDate.setHours(0, 0, 0, 0);

    while (currentDate < dateToExclusive) {
        const dayStart = new Date(currentDate);
        const dayEnd = new Date(currentDate);
        dayEnd.setDate(dayEnd.getDate() + 1);

        boundaries.push({
            start: dayStart,
            end: dayEnd > dateToExclusive ? dateToExclusive : dayEnd,
            localLabel: getLocalDateString(dayStart)
        });

        currentDate.setDate(currentDate.getDate() + 1);
    }

    return boundaries;
}

// ============================================================================
// FUNCIONES PRINCIPALES DE CÁLCULO
// ============================================================================

/**
 * Calcula resúmenes diarios de distancia y tiempo de conducción
 */
export async function calculateDailySummariesForKPIs(params: {
    organizationId: string;
    vehicleIds?: string[];
    dateFrom?: Date;
    dateToExclusive?: Date;
    sessionIds: string[];
}): Promise<DailySummary[]> {
    const { organizationId, vehicleIds, sessionIds } = params;

    if (sessionIds.length === 0) {
        return [];
    }

    const where: Prisma.SessionWhereInput = {
        id: { in: sessionIds },
        organizationId,
        type: { not: 'TRAINING' }
    };

    if (vehicleIds && vehicleIds.length > 0) {
        where.vehicleId = { in: vehicleIds };
    }

    const sessions = await withPrismaReconnect(() => prisma.session.findMany({
        where,
        select: {
            id: true,
            vehicleId: true,
            startTime: true,
            endTime: true
        },
        orderBy: { startTime: 'asc' }
    }));

    if (sessions.length === 0) {
        return [];
    }

    // BATCH: fetch GPS for ALL sessions in ONE query (fixes N+1 — audit A4-5)
    const allSessionIds = sessions.map(s => s.id);
    const allGpsPoints = await withPrismaReconnect(() => prisma.gpsMeasurement.findMany({
        where: { sessionId: { in: allSessionIds } },
        orderBy: { timestamp: 'asc' },
        select: {
            latitude: true,
            longitude: true,
            timestamp: true,
            speed: true,
            satellites: true,
            sessionId: true
        },
    }));

    // Group by sessionId in memory
    const gpsBySession = new Map<string, typeof allGpsPoints>();
    for (const pt of allGpsPoints) {
        if (!gpsBySession.has(pt.sessionId)) gpsBySession.set(pt.sessionId, []);
        gpsBySession.get(pt.sessionId)!.push(pt);
    }

    const sessionsWithMetrics = await Promise.all(sessions.map(async (session) => {
        let sessionDistanceKm = 0;
        let drivingSeconds = 0;

        const gpsPoints = (gpsBySession.get(session.id) || []).slice(0, 10000);

        if (gpsPoints.length > 1) {
            const distanceResult = calculateDistanceFromGPS(gpsPoints, {
                enableSmoothing: true,
                smoothingAlpha: 0.6
            });

            sessionDistanceKm = distanceResult.totalDistanceKm;

            // Calcular tiempo de conducción desde GPS
            const MOVING_THRESHOLD_KMH = 2;
            const MAX_REASONABLE_SPEED_KMH = 160;
            const MAX_POINT_GAP_SECONDS = 90;

            let previousPoint: typeof gpsPoints[number] | null = null;

            for (const point of gpsPoints) {
                if (!point || typeof point.latitude !== 'number' || typeof point.longitude !== 'number') {
                    continue;
                }

                // Coordenadas válidas: España (antes: hardcoded Madrid — audit A4-13)
                const coordsValid = point.latitude >= 36.0 && point.latitude <= 44.0 &&
                    point.longitude >= -10.0 && point.longitude <= 5.0 &&
                    point.latitude !== 0 && point.longitude !== 0;
                const satellitesCount = typeof point.satellites === 'number' ? point.satellites : null;
                const satellitesValid = satellitesCount === null || satellitesCount >= 4;
                const speedValid = !point.speed || point.speed <= MAX_REASONABLE_SPEED_KMH;

                if (!coordsValid || !satellitesValid || !speedValid) {
                    continue;
                }

                if (previousPoint) {
                    const deltaSeconds = Math.min(
                        MAX_POINT_GAP_SECONDS,
                        Math.max(0, Math.floor((point.timestamp.getTime() - previousPoint.timestamp.getTime()) / 1000))
                    );

                    if (deltaSeconds > 0) {
                        // @deprecated Usar haversineDistanceKm de src/utils/geo.ts
                        const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
                            return haversineDistanceKm(lat1, lon1, lat2, lon2);
                        };

                        const segmentKm = haversineKm(
                            previousPoint.latitude, previousPoint.longitude,
                            point.latitude, point.longitude
                        );

                        if (segmentKm <= 10) {
                            const segmentSpeed = deltaSeconds > 0 ? (segmentKm / (deltaSeconds / 3600)) : 0;
                            if (Number.isFinite(segmentSpeed) && segmentSpeed > 0) {
                                const clampedSpeed = Math.min(MAX_REASONABLE_SPEED_KMH, Math.max(0, segmentSpeed));
                                if (clampedSpeed >= MOVING_THRESHOLD_KMH) {
                                    drivingSeconds += deltaSeconds;
                                }
                            }
                        }
                    }
                }

                previousPoint = point;
            }

            if (drivingSeconds === 0 && session.endTime) {
                drivingSeconds = Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000);
            }
        } else {
            if (session.endTime) {
                drivingSeconds = Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000);
            }
        }

        const finalDrivingSeconds = drivingSeconds > 0
            ? drivingSeconds
            : (session.endTime
                ? Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000)
                : 0);

        return {
            sessionId: session.id,
            vehicleId: session.vehicleId,
            dateKey: session.startTime.toISOString().split('T')[0],
            distanceKm: Math.round(sessionDistanceKm * 100) / 100,
            durationSeconds: finalDrivingSeconds
        };
    }));

    const dailyMap = new Map<string, DailySummary>();

    for (const sessionData of sessionsWithMetrics) {
        if (!dailyMap.has(sessionData.dateKey)) {
            dailyMap.set(sessionData.dateKey, {
                totalDistanceKm: 0,
                totalDurationSeconds: 0
            });
        }

        const daily = dailyMap.get(sessionData.dateKey)!;
        daily.totalDistanceKm += sessionData.distanceKm;
        daily.totalDurationSeconds += sessionData.durationSeconds;
    }

    return Array.from(dailyMap.values());
}

/**
 * Carga estados de vehículos desde el tracker
 */
export function loadVehicleStates(vehicleIds: string[]): Promise<Map<string, VehicleState>> {
    return Promise.allSettled(vehicleIds.map(id => VehicleStateTracker.getState(id))).then(results => {
        const map = new Map<string, VehicleState>();
        results.forEach((result, index) => {
            const vehicleId = vehicleIds[index];
            if (result.status === 'fulfilled') {
                map.set(vehicleId, result.value);
            } else {
                logger.warn('⚠️ No se pudo cargar VehicleState', {
                    vehicleId,
                    error: result.reason?.message || result.reason
                });
            }
        });
        return map;
    });
}

/**
 * Construye timeline diario para un vehículo
 */
export function buildDailyTimelineForVehicle(params: {
    vehicleId: string;
    dayStart: Date;
    dayEnd: Date;
    segments: RawSegmentRecord[];
    initialKey: OperationalKey | null;
    lastObservedAt: Date | null;
    ttlSeconds: number;
    defaultKey: OperationalKey;
}): { timeline: TimelineSegmentEntry[]; lastKey: OperationalKey | null; lastObservedAt: Date | null } {
    const { vehicleId, dayStart, dayEnd, segments, initialKey, lastObservedAt, ttlSeconds, defaultKey } = params;
    
    const relevantSegments = segments
        .filter(segment => isSegmentOverlapping(segment, dayStart, dayEnd))
        .map(segment => ({ segment, clipped: clipSegmentToBoundary(segment, dayStart, dayEnd) }))
        .filter(entry => entry.clipped !== null)
        .sort((a, b) => a.clipped!.start.getTime() - b.clipped!.start.getTime());

    const timeline: TimelineSegmentEntry[] = [];
    let cursor = dayStart;
    let currentKey: OperationalKey | null = initialKey;
    let observedAt: Date | null = lastObservedAt;

    for (const entry of relevantSegments) {
        const { segment, clipped } = entry;
        if (!clipped) continue;
        const { start, end } = clipped;

        if (start > cursor) {
            const fillDecision = determineFillKey(currentKey, observedAt, cursor, ttlSeconds, defaultKey);
            timeline.push({
                vehicleId,
                clave: fillDecision.key,
                start: cursor,
                end: start,
                inferred: true,
                gap: fillDecision.isGap
            });
            if (fillDecision.isGap) {
                currentKey = null;
                observedAt = null;
            } else {
                currentKey = fillDecision.key;
            }
            cursor = start;
        }

        timeline.push({
            vehicleId,
            clave: (segment.clave === 4 ? 5 : segment.clave) as OperationalKey,
            start,
            end,
            inferred: false
        });
        cursor = end;
        currentKey = (segment.clave === 4 ? 5 : segment.clave) as OperationalKey;
        observedAt = end;
    }

    if (cursor < dayEnd) {
        const fillDecision = determineFillKey(currentKey, observedAt, cursor, ttlSeconds, defaultKey);
        timeline.push({
            vehicleId,
            clave: fillDecision.key,
            start: cursor,
            end: dayEnd,
            inferred: true,
            gap: fillDecision.isGap
        });
        if (fillDecision.isGap) {
            currentKey = null;
            observedAt = null;
        } else {
            currentKey = fillDecision.key;
        }
    }

    return {
        timeline,
        lastKey: currentKey,
        lastObservedAt: observedAt
    };
}

/**
 * Construye agregación de timeline para múltiples vehículos y días
 */
export function buildTimelineAggregation(params: {
    vehicles: string[];
    dayBoundaries: DayBoundary[];
    segmentsByVehicle: Map<string, RawSegmentRecord[]>;
    trackerStates: Map<string, VehicleState>;
    ttlSeconds: number;
    defaultKey: OperationalKey;
}): TimelineAggregationResult {
    const { vehicles, dayBoundaries, segmentsByVehicle, ttlSeconds, defaultKey } = params;
    const durations = createEmptyDurationMap();
    const counts = createEmptyDurationMap();
    const perDayTotals: TimelineAggregationResult['perDayTotals'] = [];
    let totalSeconds = 0;
    let totalGapSeconds = 0;
    const gapSecondsByVehicle = new Map<string, number>();

    for (const vehicleId of vehicles) {
        const vehicleSegments = (segmentsByVehicle.get(vehicleId) || [])
            .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

        if (vehicleSegments.length === 0) {
            for (const day of dayBoundaries) {
                const duration = (day.end.getTime() - day.start.getTime()) / 1000;
                if (duration <= 0) continue;
                totalGapSeconds += duration;
                gapSecondsByVehicle.set(vehicleId, (gapSecondsByVehicle.get(vehicleId) ?? 0) + duration);
                perDayTotals.push({
                    vehicleId,
                    dayStart: day.start,
                    dayEnd: day.end,
                    localLabel: day.localLabel,
                    totalSeconds: 0,
                    gapSeconds: duration
                });
            }
            continue;
        }

        for (const day of dayBoundaries) {
            const dayDurationSeconds = Math.max((day.end.getTime() - day.start.getTime()) / 1000, 0);
            let dayTotal = 0;
            let dayGapSeconds = dayDurationSeconds;

            for (const segment of vehicleSegments) {
                const segmentStart = segment.startTime;
                const segmentEnd = segment.endTime ?? segment.startTime;

                if (segmentEnd.getTime() <= day.start.getTime()) continue;
                if (segmentStart.getTime() >= day.end.getTime()) break;

                const segmentKey = segment.clave === 4 ? 5 : segment.clave;
                if (!KPI_KEYS.includes(segmentKey as OperationalKey)) continue;

                const duration = clipDurationToRange(segmentStart, segmentEnd, day.start, day.end);
                if (duration <= 0) continue;

                durations[segmentKey as OperationalKey] += duration;
                counts[segmentKey as OperationalKey] += 1;
                totalSeconds += duration;
                dayTotal += duration;
                dayGapSeconds = Math.max(dayGapSeconds - duration, 0);
            }

            totalGapSeconds += dayGapSeconds;
            gapSecondsByVehicle.set(vehicleId, (gapSecondsByVehicle.get(vehicleId) ?? 0) + dayGapSeconds);
            perDayTotals.push({
                vehicleId,
                dayStart: day.start,
                dayEnd: day.end,
                localLabel: day.localLabel,
                totalSeconds: dayTotal,
                gapSeconds: dayGapSeconds
            });
        }
    }

    return {
        durations,
        counts,
        totalSeconds,
        totalGapSeconds,
        gapSecondsByVehicle,
        perDayTotals
    };
}

/**
 * Mapea severidad a categorías simplificadas
 */
export function mapSeverity(severity?: string | null): 'critical' | 'moderate' | 'light' {
    if (!severity) return 'light';
    const normalized = severity.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    if (normalized.includes('cri') || normalized.includes('grav')) return 'critical';
    if (normalized.includes('mod')) return 'moderate';
    return 'light';
}

/**
 * Construye clave de cache para summary
 */
export function buildSummaryCacheKey(filters: {
    organizationId: string;
    from?: Date;
    to?: Date;
    vehicleIds?: string[];
}): string {
    const vehiclesPart = filters.vehicleIds && filters.vehicleIds.length > 0
        ? [...filters.vehicleIds].sort().join(',')
        : 'all-vehicles';

    return [
        filters.organizationId,
        filters.from ? filters.from.toISOString() : 'no-from',
        filters.to ? filters.to.toISOString() : 'no-to',
        vehiclesPart
    ].join('|');
}

// Exportar servicio como singleton
export const kpisCalculatorService = {
    calculateDailySummariesForKPIs,
    loadVehicleStates,
    buildDailyTimelineForVehicle,
    buildTimelineAggregation,
    buildDayBoundaries,
    buildSummaryCacheKey,
    mapSeverity,
    formatDuration,
    formatSeconds,
    createEmptyDurationMap,
    clipDurationToRange
};

export default kpisCalculatorService;

