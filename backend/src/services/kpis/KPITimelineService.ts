/**
 * 📅 SERVICIO DE TIMELINE DE KPIs
 * 
 * Calcula estados operacionales (claves 0-5) y timeline agregado.
 * Elimina duplicidad entre /summary y /states.
 * 
 * @version 1.0 - Refactor Profundo 2026-01-05
 */

import {
    OperationalKey,
    DurationMap,
    DayBoundary,
    RawSegmentRecord,
    TimelineSegmentEntry,
    FillDecision,
    KPI_CONTINUITY_TTL_SECONDS,
    KPI_DEFAULT_KEY,
    KPI_KEY_TTLS,
    KPI_KEYS,
    KPI_STATE_NAMES,
    KPI_TIME_ZONE,
    formatDuration,
    createEmptyDurationMap,
    clipDurationToRange,
    buildDayBoundaries as buildDayBoundariesFromService,
    buildTimelineAggregation as buildTimelineAggregationFromService,
    loadVehicleStates as loadVehicleStatesFromService
} from '../KPIsCalculatorService';
import { kpisRepository } from '../../repositories/KPIsRepository';
import { VehicleState, VehicleStateTracker } from '../VehicleStateTracker';
import { createLogger } from '../../utils/logger';

const logger = createLogger('KPITimelineService');

// Formatters locales para funciones de timezone
const kpiDateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: KPI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
});

const kpiDateTimeFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: KPI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
});

function getLocalDateString(date: Date): string {
    return kpiDateFormatter.format(date);
}

function getTimezoneOffsetMilliseconds(date: Date): number {
    const parts = kpiDateTimeFormatter.formatToParts(date);
    const map: Record<string, string> = {};
    for (const part of parts) {
        if (part.type !== 'literal') {
            map[part.type] = part.value;
        }
    }
    const year = Number(map.year);
    const month = Number(map.month);
    const day = Number(map.day);
    const hour = Number(map.hour);
    const minute = Number(map.minute);
    const second = Number(map.second);
    const asUtc = Date.UTC(year, month - 1, day, hour, minute, second);
    return asUtc - date.getTime();
}

function getUtcMidnightForLocalDate(localDate: string): Date {
    const [year, month, day] = localDate.split('-').map(Number);
    const approximateUtc = new Date(Date.UTC(year, month - 1, day));
    const offset = getTimezoneOffsetMilliseconds(approximateUtc);
    return new Date(approximateUtc.getTime() - offset);
}

function incrementLocalDate(localDate: string): string {
    const [year, month, day] = localDate.split('-').map(Number);
    const tentative = new Date(Date.UTC(year, month - 1, day, 12));
    tentative.setUTCDate(tentative.getUTCDate() + 1);
    return kpiDateFormatter.format(tentative);
}

function addLocalDays(utcDate: Date, days: number): Date {
    let local = getLocalDateString(utcDate);
    let result = utcDate;
    for (let i = 0; i < days; i++) {
        local = incrementLocalDate(local);
        result = getUtcMidnightForLocalDate(local);
    }
    return result;
}

function buildDayBoundaries(dateFrom?: Date, dateToExclusive?: Date): DayBoundary[] {
    if (!dateFrom || !dateToExclusive || dateFrom >= dateToExclusive) {
        return [];
    }

    const boundaries: DayBoundary[] = [];
    let cursor = getUtcMidnightForLocalDate(getLocalDateString(dateFrom));

    if (cursor < dateFrom) {
        cursor = dateFrom;
    }

    while (cursor < dateToExclusive) {
        const localLabel = getLocalDateString(cursor);
        let next = addLocalDays(cursor, 1);
        if (next <= cursor) {
            next = new Date(cursor.getTime() + 24 * 3600 * 1000);
        }
        const dayStart = cursor < dateFrom ? dateFrom : cursor;
        const dayEnd = next > dateToExclusive ? dateToExclusive : next;
        boundaries.push({ start: dayStart, end: dayEnd, localLabel });
        cursor = next;
    }

    return boundaries;
}

function isSegmentOverlapping(segment: RawSegmentRecord, start: Date, end: Date): boolean {
    const segStart = segment.startTime;
    const segEnd = segment.endTime ?? segment.startTime;
    return segStart < end && segEnd > start;
}

function clipSegmentToBoundary(segment: RawSegmentRecord, start: Date, end: Date): { start: Date; end: Date } | null {
    const segStart = segment.startTime > start ? segment.startTime : start;
    const segEndRaw = segment.endTime ?? segment.startTime;
    const segEnd = segEndRaw < end ? segEndRaw : end;
    if (segEnd <= segStart) {
        return null;
    }
    return { start: segStart, end: segEnd };
}

function determineFillKey(
    currentKey: OperationalKey | null,
    lastObservedAt: Date | null,
    gapStart: Date,
    ttlSeconds: number,
    defaultKey: OperationalKey
): FillDecision {
    if (currentKey === null || !lastObservedAt || lastObservedAt > gapStart) {
        return {
            key: defaultKey,
            isGap: true
        };
    }

    const diffSeconds = (gapStart.getTime() - lastObservedAt.getTime()) / 1000;
    const keySpecificTtl = KPI_KEY_TTLS[currentKey] ?? ttlSeconds;
    const ttlForKey = Math.min(ttlSeconds, keySpecificTtl);

    if (diffSeconds <= ttlForKey) {
        return {
            key: currentKey,
            isGap: false
        };
    }

    return {
        key: currentKey,
        isGap: true
    };
}

function loadVehicleStates(vehicleIds: string[]): Promise<Map<string, VehicleState>> {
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

function buildTimelineAggregation(params: {
    vehicles: string[];
    dayBoundaries: DayBoundary[];
    segmentsByVehicle: Map<string, RawSegmentRecord[]>;
    trackerStates: Map<string, VehicleState>;
    ttlSeconds: number;
    defaultKey: OperationalKey;
}): {
    durations: DurationMap;
    counts: DurationMap;
    totalSeconds: number;
    totalGapSeconds: number;
    gapSecondsByVehicle: Map<string, number>;
    perDayTotals: Array<{ vehicleId: string; dayStart: Date; dayEnd: Date; localLabel: string; totalSeconds: number; gapSeconds: number }>;
} {
    const { vehicles, dayBoundaries, segmentsByVehicle, ttlSeconds, defaultKey } = params;
    const durations = createEmptyDurationMap();
    const counts = createEmptyDurationMap();
    const perDayTotals: Array<{ vehicleId: string; dayStart: Date; dayEnd: Date; localLabel: string; totalSeconds: number; gapSeconds: number }> = [];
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

export interface TimelineParams {
    organizationId: string;
    sessionIds: string[];
    vehicleIds?: string[];
    dateFrom?: Date;
    dateToExclusive?: Date;
}

export interface TimelineResult {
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

export class KPITimelineService {
    /**
     * Calcula agregación completa de timeline operacional
     */
    async getOperationalTimelineAggregation(params: TimelineParams): Promise<TimelineResult> {
        const { organizationId, sessionIds, vehicleIds, dateFrom, dateToExclusive } = params;

        // Obtener segmentos operacionales
        const rawSegments = await kpisRepository.fetchOperationalSegments({
            sessionIds,
            dateFrom,
            dateToExclusive
        });

        // Construir mapas de segmentos por vehículo
        const segmentsByVehicle = new Map<string, RawSegmentRecord[]>();
        const vehiclesInRange = new Set<string>();

        for (const segment of rawSegments) {
            const vehicleId = segment.Session?.vehicleId;
            if (!vehicleId) continue;
            vehiclesInRange.add(vehicleId);
            if (!segmentsByVehicle.has(vehicleId)) {
                segmentsByVehicle.set(vehicleId, []);
            }
            segmentsByVehicle.get(vehicleId)!.push({
                vehicleId,
                sessionId: segment.sessionId,
                clave: segment.clave,
                startTime: segment.startTime,
                endTime: segment.endTime
            });
        }

        // Construir day boundaries
        let dayBoundaries = buildDayBoundaries(dateFrom, dateToExclusive);
        if (dayBoundaries.length === 0 && dateFrom && dateToExclusive) {
            dayBoundaries = [{
                start: dateFrom,
                end: dateToExclusive,
                localLabel: getLocalDateString(dateFrom)
            }];
        }

        // Cargar estados de vehículos
        const trackerStates = await loadVehicleStates(Array.from(vehiclesInRange));

        // Calcular agregación
        const timelineAggregation = buildTimelineAggregation({
            vehicles: Array.from(vehiclesInRange),
            dayBoundaries,
            segmentsByVehicle,
            trackerStates,
            ttlSeconds: KPI_CONTINUITY_TTL_SECONDS,
            defaultKey: KPI_DEFAULT_KEY
        });

        return timelineAggregation;
    }

    /**
     * Obtiene solo los estados (para endpoint /states)
     */
    async getStates(params: TimelineParams): Promise<{
        states: Array<{
            key: OperationalKey;
            name: string;
            duration_seconds: number;
            duration_formatted: string;
            count: number;
        }>;
        total_time_seconds: number;
        total_time_formatted: string;
        time_outside_station: number;
        time_outside_formatted: string;
    }> {
        const timelineResult = await this.getOperationalTimelineAggregation(params);
        const { durations, counts } = timelineResult;

        // Calcular totalTime como suma de todas las claves
        const sumOfAllKeys = KPI_KEYS.reduce((sum, clave) => sum + durations[clave], 0);
        const timelineTotal = timelineResult.totalSeconds;
        const diff = Math.abs(sumOfAllKeys - timelineTotal);
        if (diff > 1) {
            logger.warn('⚠️ Inconsistencia en suma de claves vs timeline total', {
                sumOfAllKeys,
                timelineTotal,
                diff
            });
        }
        const totalTime = sumOfAllKeys;
        const timeOutside = durations[2] + durations[3] + durations[5];

        return {
            states: KPI_KEYS.map(clave => ({
                key: clave,
                name: KPI_STATE_NAMES[clave],
                duration_seconds: durations[clave],
                duration_formatted: formatDuration(durations[clave]),
                count: counts[clave]
            })),
            total_time_seconds: totalTime,
            total_time_formatted: formatDuration(totalTime),
            time_outside_station: timeOutside,
            time_outside_formatted: formatDuration(timeOutside)
        };
    }
}

export const kpiTimelineService = new KPITimelineService();
