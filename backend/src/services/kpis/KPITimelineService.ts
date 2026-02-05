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
    // ✅ CORRECCIÓN: Para segmentos activos (endTime: null), usar el límite del rango
    const segEndRaw = segment.endTime ?? end;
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
    usarJornadaCompleta?: boolean; // ✅ Flag para indicar si usar jornada completa (no recortar)
}): {
    durations: DurationMap;
    counts: DurationMap;
    totalSeconds: number;
    totalGapSeconds: number;
    gapSecondsByVehicle: Map<string, number>;
    perDayTotals: Array<{ vehicleId: string; dayStart: Date; dayEnd: Date; localLabel: string; totalSeconds: number; gapSeconds: number }>;
} {
    const { vehicles, dayBoundaries, segmentsByVehicle, ttlSeconds, defaultKey, usarJornadaCompleta = false } = params;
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

        // ✅ CORRECCIÓN: Si usarJornadaCompleta, procesar TODOS los segmentos sin iterar por días
        if (usarJornadaCompleta && dayBoundaries.length > 0) {
            // Procesar todos los segmentos directamente sin filtrar por día
            const day = dayBoundaries[0]; // Usar el primer (y único) día boundary para logging
            let dayTotal = 0;

            logger.info('🔍 KPITimelineService - Procesando jornada completa (sin filtrar por día):', {
                vehicleId,
                totalSegmentos: vehicleSegments.length,
                segmentosClave2: vehicleSegments.filter(s => s.clave === 2).length,
                dayBoundary: {
                    start: day.start.toISOString(),
                    end: day.end.toISOString()
                }
            });

            for (const segment of vehicleSegments) {
                const segmentStart = segment.startTime;
                const segmentEnd = segment.endTime;

                const segmentKey = segment.clave === 4 ? 5 : segment.clave;
                if (!KPI_KEYS.includes(segmentKey as OperationalKey)) continue;

                // Jornada completa: usar duración completa del segmento sin recortar
                const segmentEndTime = segmentEnd || new Date();
                const duration = Math.max((segmentEndTime.getTime() - segmentStart.getTime()) / 1000, 0);

                if (duration <= 0) continue;

                // ✅ LOG: Segmento Clave 2 incluido
                if (segment.clave === 2) {
                    logger.info(`🔍 KPITimelineService - Clave2 incluido: vehicleId=${vehicleId}, start=${segmentStart.toISOString()}, end=${segmentEnd?.toISOString() || 'NULL'}, duration=${duration}s`);
                    logger.info('🔍 KPITimelineService - Segmento Clave 2 incluido (jornada completa):', {
                        vehicleId,
                        startTime: segmentStart.toISOString(),
                        endTime: segmentEnd?.toISOString() || 'NULL',
                        durationSegundos: duration
                    });
                }

                durations[segmentKey as OperationalKey] += duration;
                counts[segmentKey as OperationalKey] += 1;
                totalSeconds += duration;
                dayTotal += duration;
            }

            // Agregar totales para el día (jornada completa)
            perDayTotals.push({
                vehicleId,
                dayStart: day.start,
                dayEnd: day.end,
                localLabel: day.localLabel,
                totalSeconds: dayTotal,
                gapSeconds: 0
            });
        } else {
            // Comportamiento original: procesar por día con filtrado
            for (const day of dayBoundaries) {
                const dayDurationSeconds = Math.max((day.end.getTime() - day.start.getTime()) / 1000, 0);
                let dayTotal = 0;
                let dayGapSeconds = dayDurationSeconds;

                // ✅ LOG: Segmentos de Clave 2 para este vehículo y día
                const clave2SegmentsForDay = vehicleSegments.filter(s => s.clave === 2);

                for (const segment of vehicleSegments) {
                const segmentStart = segment.startTime;
                // ✅ CORRECCIÓN: Pasar null directamente a clipDurationToRange que lo maneja correctamente
                // Para segmentos activos (endTime: null), clipDurationToRange usa new Date() como límite
                const segmentEnd = segment.endTime;

                // ✅ CORRECCIÓN: Si usarJornadaCompleta, NO filtrar por solapamiento - incluir TODOS los segmentos
                if (!usarJornadaCompleta) {
                    // Verificar solapamiento: segmento se solapa si startTime < day.end y (endTime es null o endTime > day.start)
                    if (segmentEnd && segmentEnd.getTime() <= day.start.getTime()) {
                        // ✅ LOG: Segmento excluido porque termina antes del día
                        if (segment.clave === 2) {
                            logger.info('🔍 KPITimelineService - Segmento Clave 2 excluido (termina antes del día):', {
                                vehicleId,
                                startTime: segmentStart.toISOString(),
                                endTime: segmentEnd.toISOString(),
                                dayStart: day.start.toISOString(),
                                razon: 'endTime <= day.start'
                            });
                        }
                        continue;
                    }
                    if (segmentStart.getTime() >= day.end.getTime()) break;
                }

                const segmentKey = segment.clave === 4 ? 5 : segment.clave;
                if (!KPI_KEYS.includes(segmentKey as OperationalKey)) continue;

                // ✅ CORRECCIÓN: Si usarJornadaCompleta, NO recortar - usar duración completa del segmento
                let duration: number;
                if (usarJornadaCompleta) {
                    // Jornada completa: usar duración completa del segmento sin recortar
                    const segmentEndTime = segmentEnd || new Date();
                    duration = Math.max((segmentEndTime.getTime() - segmentStart.getTime()) / 1000, 0);
                } else {
                    // Recortar al día calendario (comportamiento original)
                    duration = clipDurationToRange(segmentStart, segmentEnd, day.start, day.end);
                }
                
                if (duration <= 0) {
                    // ✅ LOG: Segmento con duración 0
                    if (segment.clave === 2) {
                        logger.info('🔍 KPITimelineService - Segmento Clave 2 con duración 0:', {
                            vehicleId,
                            startTime: segmentStart.toISOString(),
                            endTime: segmentEnd?.toISOString() || 'NULL',
                            dayStart: day.start.toISOString(),
                            dayEnd: day.end.toISOString(),
                            durationCalculada: duration,
                            usarJornadaCompleta
                        });
                    }
                    continue;
                }

                // ✅ LOG: Segmento Clave 2 incluido
                if (segment.clave === 2) {
                    const duracionCompleta = segmentEnd 
                        ? Math.floor((segmentEnd.getTime() - segmentStart.getTime()) / 1000)
                        : Math.floor((new Date().getTime() - segmentStart.getTime()) / 1000);
                    logger.info('🔍 KPITimelineService - Segmento Clave 2 incluido:', {
                        vehicleId,
                        startTime: segmentStart.toISOString(),
                        endTime: segmentEnd?.toISOString() || 'NULL',
                        dayStart: day.start.toISOString(),
                        dayEnd: day.end.toISOString(),
                        duracionCompletaSegundos: duracionCompleta,
                        durationSegundosUsado: duration,
                        usarJornadaCompleta,
                        diferencia: usarJornadaCompleta ? 0 : (duracionCompleta - duration)
                    });
                }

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

/** Return type of getStates() */
export interface StatesResult {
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

        // ✅ LOG: Verificar segmentos obtenidos (especialmente Clave 2)
        const clave2Segments = rawSegments.filter(s => s.clave === 2);
        const clave2TotalSeconds = clave2Segments.reduce((sum, s) => {
            const endTime = s.endTime || new Date();
            return sum + Math.floor((endTime.getTime() - s.startTime.getTime()) / 1000);
        }, 0);
        logger.info('🔍 KPITimelineService - Segmentos obtenidos:', {
            totalSegmentos: rawSegments.length,
            vehiculos: Array.from(vehiclesInRange),
            segmentosClave2: clave2Segments.length,
            clave2TotalSegundos: clave2TotalSeconds,
            segmentosClave2Detalle: clave2Segments.map(s => {
                const endTime = s.endTime || new Date();
                const duracion = Math.floor((endTime.getTime() - s.startTime.getTime()) / 1000);
                return {
                    sessionId: s.sessionId,
                    startTime: s.startTime.toISOString(),
                    endTime: s.endTime?.toISOString() || 'NULL',
                    duracionSegundos: duracion
                };
            }),
            segmentosPorVehiculo: Array.from(segmentsByVehicle.entries()).map(([vid, segs]) => ({
                vehicleId: vid,
                cantidad: segs.length,
                claves: segs.map(s => s.clave),
                clave2Count: segs.filter(s => s.clave === 2).length
            }))
        });

        // ✅ CORRECCIÓN: Para mostrar jornada completa, NO usar day boundaries que recorten
        // En su lugar, procesar segmentos directamente sin recortar
        let dayBoundaries: DayBoundary[];
        let usarJornadaCompleta = false; // Flag para indicar que NO debemos recortar
        
        if (dateFrom && dateToExclusive) {
            // ✅ CORRECCIÓN: Para Panel de Control, mostrar JORNADA COMPLETA de sesiones que empezaron en el día
            // NO recortar al día calendario - si una sesión cruza medianoche, mostrar toda la jornada
            // Esto es consistente con cómo se guardan los datos (agrupados por día de inicio)
            if (rawSegments.length > 0) {
                // Calcular límites desde los segmentos (jornada completa)
                const minStart = new Date(Math.min(...rawSegments.map(s => s.startTime.getTime())));
                const maxEnd = new Date(Math.max(...rawSegments.map(s => (s.endTime || s.startTime).getTime())));
                
                dayBoundaries = [{
                    start: minStart,
                    end: maxEnd,
                    localLabel: getLocalDateString(dateFrom)
                }];
                usarJornadaCompleta = true; // ✅ NO recortar - usar duración completa
                
                logger.info('🔍 KPITimelineService - Mostrando jornada completa de sesiones del día:', {
                    diaConsultado: getLocalDateString(dateFrom),
                    start: minStart.toISOString(),
                    end: maxEnd.toISOString(),
                    localLabel: getLocalDateString(dateFrom),
                    usarJornadaCompleta: true
                });
            } else {
                // Si no hay segmentos, usar límites del día (fallback)
                dayBoundaries = [{
                    start: dateFrom,
                    end: dateToExclusive,
                    localLabel: getLocalDateString(dateFrom)
                }];
                usarJornadaCompleta = false; // Recortar al día
            }
        } else {
            // ✅ CORRECCIÓN: Si no hay filtros de fecha, crear límites desde las sesiones (jornada completa)
            // Esto permite mostrar la jornada operativa completa aunque cruce medianoche
            if (rawSegments.length > 0) {
                const minStart = new Date(Math.min(...rawSegments.map(s => s.startTime.getTime())));
                const maxEnd = new Date(Math.max(...rawSegments.map(s => (s.endTime || s.startTime).getTime())));
                
                dayBoundaries = [{
                    start: minStart,
                    end: maxEnd,
                    localLabel: getLocalDateString(minStart)
                }];
                usarJornadaCompleta = true; // ✅ NO recortar - usar duración completa
                
                logger.info('🔍 KPITimelineService - Sin filtros de fecha, usando límites de sesiones (jornada completa):', {
                    start: minStart.toISOString(),
                    end: maxEnd.toISOString(),
                    localLabel: getLocalDateString(minStart),
                    usarJornadaCompleta: true
                });
            } else {
                dayBoundaries = [];
            }
        }

        // ✅ LOG: Verificar day boundaries creados
        logger.info('🔍 KPITimelineService - Day boundaries creados:', {
            dateFrom: dateFrom?.toISOString(),
            dateToExclusive: dateToExclusive?.toISOString(),
            dayBoundaries: dayBoundaries.map(db => ({
                start: db.start.toISOString(),
                end: db.end.toISOString(),
                localLabel: db.localLabel,
                duration_seconds: (db.end.getTime() - db.start.getTime()) / 1000
            }))
        });

        // Cargar estados de vehículos
        const trackerStates = await loadVehicleStates(Array.from(vehiclesInRange));

        // Calcular agregación
        logger.info(`🔍 KPITimelineService - Llamando a buildTimelineAggregation: vehiculos=${Array.from(vehiclesInRange).length}, dayBoundaries=${dayBoundaries.length}, usarJornadaCompleta=${usarJornadaCompleta}, totalSegmentos=${rawSegments.length}`);
        
        const timelineAggregation = buildTimelineAggregation({
            vehicles: Array.from(vehiclesInRange),
            dayBoundaries,
            segmentsByVehicle,
            trackerStates,
            ttlSeconds: KPI_CONTINUITY_TTL_SECONDS,
            defaultKey: KPI_DEFAULT_KEY,
            usarJornadaCompleta: usarJornadaCompleta // ✅ Pasar flag para indicar si usar jornada completa
        });
        
        logger.info(`🔍 KPITimelineService - Resultado: Clave2=${timelineAggregation.durations[2] || 0}s, Total=${timelineAggregation.totalSeconds}s, usarJornadaCompleta=${usarJornadaCompleta}`);
        logger.info('🔍 KPITimelineService - Resultado de buildTimelineAggregation (objeto):', {
            clave2Segundos: timelineAggregation.durations[2] || 0,
            totalSegundos: timelineAggregation.totalSeconds,
            usarJornadaCompleta
        });

        return timelineAggregation;
    }

    /**
     * Obtiene solo los estados (para endpoint /states)
     */
    async getStates(params: TimelineParams): Promise<StatesResult> {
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

        const statesResult = {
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

        // ✅ LOG: Verificar qué se está devolviendo
        logger.info('🔍 KPITimelineService.getStates - Valores devueltos:', {
            states: statesResult.states.map(s => ({
                key: s.key,
                name: s.name,
                duration_seconds: s.duration_seconds,
                duration_formatted: s.duration_formatted
            })),
            total_time_seconds: statesResult.total_time_seconds,
            total_time_formatted: statesResult.total_time_formatted
        });

        return statesResult;
    }
}

export const kpiTimelineService = new KPITimelineService();
