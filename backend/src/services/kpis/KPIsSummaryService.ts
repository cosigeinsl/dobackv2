/**
 * 🎯 SERVICIO FACADE DE RESUMEN DE KPIs
 * 
 * Orquesta todos los servicios de KPIs para generar el resumen completo.
 * Este es el único punto de entrada para /summary.
 * 
 * @version 1.0 - Refactor Profundo 2026-01-05
 */

import { formatDuration, KPI_KEYS, KPI_STATE_NAMES, OperationalKey } from '../KPIsCalculatorService';
import { kpisRepository } from '../../repositories/KPIsRepository';
import { kpiTimelineService } from './KPITimelineService';
import { kpiActivityService } from './KPIActivityService';
import { kpiStabilityService } from './KPIStabilityService';
import { kpiQualityService } from './KPIQualityService';
import { kpisPrecomputedService } from './KPIsPrecomputedService';
import { createLogger } from '../../utils/logger';
import { debugLog, debugLogEntry, debugLogExit, debugLogBefore, debugLogAfter, debugLogBranch, debugLogError } from '../../utils/debugLogger';
import { logAudit, AuditDecisionTypes } from '../../services/AuditService';

const logger = createLogger('KPIsSummaryService');

export interface SummaryParams {
    organizationId: string;
    vehicleIds?: string[];
    dateFrom?: Date;
    dateToExclusive?: Date;
    sessionIds: string[];
}

export interface SummaryResult {
    states: {
        states: Array<{
            key: number;
            name: string;
            duration_seconds: number;
            duration_formatted: string;
            count: number;
        }>;
        total_time_seconds: number;
        total_time_formatted: string;
        time_outside_station: number;
        time_outside_formatted: string;
    };
    activity: {
        km_total: number;
        driving_hours: number;
        driving_hours_formatted: string;
        rotativo_on_seconds: number;
        rotativo_on_percentage: number;
        rotativo_on_formatted: string;
        emergency_departures: number;
        average_speed: number;
    };
    stability: {
        total_incidents: number;
        critical: number;
        moderate: number;
        light: number;
        por_tipo: Record<string, number>;
        eventos_detallados: {
            critical: any[];
            moderate: any[];
            light: any[];
        };
    };
    quality?: {
        indice_promedio: number;
        calificacion: string;
        estrellas: string;
        total_muestras: number;
    };
    metadata: {
        sesiones_analizadas: number;
        fecha_calculo: string;
        coverage_gap_seconds?: number;
        coverage_gap_formatted?: string;
        vehicles_con_gap?: Array<{
            vehicleId: string;
            gap_seconds: number;
            gap_formatted: string;
        }>;
    };
}

export class KPIsSummaryService {
    /**
     * Genera resumen completo de KPIs
     * Si KPI_USE_PRECOMPUTED=true, intenta usar KPIs precomputados primero (más rápido)
     */
    async getSummary(params: SummaryParams): Promise<SummaryResult> {
        // #region agent log - Entry point
        debugLogEntry(
            'KPIsSummaryService.ts',
            'getSummary',
            {
                organizationId: params.organizationId,
                vehicleIdsCount: params.vehicleIds?.length || 0,
                sessionIdsCount: params.sessionIds.length,
                hasDateFrom: !!params.dateFrom,
                hasDateToExclusive: !!params.dateToExclusive
            },
            'A'
        );
        // #endregion

        const { organizationId, vehicleIds, dateFrom, dateToExclusive, sessionIds } = params;

        if (sessionIds.length === 0) {
            // #region agent log - Empty sessions branch
            debugLogBranch(
                'KPIsSummaryService.ts:92',
                'Empty sessions',
                { sessionIdsCount: 0 },
                'A'
            );
            // #endregion
            return this.getEmptySummary();
        }

        // Intentar usar KPIs precomputados si está habilitado
        // ✅ CORRECCIÓN TEMPORAL: Deshabilitar KPIs precomputados para forzar cálculo desde sesiones
        // Esto asegura que siempre se usen los datos más recientes de la BD
        // TODO: Investigar por qué los KPIs precomputados tienen datos incorrectos
        const usePrecomputed = false; // Temporalmente deshabilitado para diagnóstico
        
        if (usePrecomputed && process.env.KPI_USE_PRECOMPUTED === 'true' && dateFrom && dateToExclusive) {
            // #region agent log - Precomputed KPIs check
            debugLogBefore(
                'KPIsSummaryService.ts:97',
                'Precomputed KPIs check',
                {
                    KPI_USE_PRECOMPUTED: process.env.KPI_USE_PRECOMPUTED,
                    hasDateFrom: !!dateFrom,
                    hasDateToExclusive: !!dateToExclusive
                },
                'B'
            );
            // #endregion

            const precomputed = await kpisPrecomputedService.getSummaryFromStoredKPIs(params);
            
            // #region agent log - Precomputed KPIs result
            debugLogAfter(
                'KPIsSummaryService.ts:98',
                'Precomputed KPIs check',
                {
                    found: !!precomputed
                },
                'B'
            );
            // #endregion

            if (precomputed) {
                // #region agent log - Using precomputed
                debugLogBranch(
                    'KPIsSummaryService.ts:99',
                    'Using precomputed KPIs',
                    { found: true },
                    'B'
                );
                // #endregion

                logger.info('⚡ Usando KPIs precomputados (más rápido)');
                return precomputed;
            }
            logger.debug('📦 No hay KPIs precomputados disponibles, calculando desde sesiones');
        } else {
            logger.info('📦 Calculando KPIs desde sesiones (precomputados deshabilitados temporalmente para diagnóstico)');
        }

        // 1. Calcular timeline (estados operacionales)
        // #region agent log - Timeline calculation start
        debugLogBefore(
            'KPIsSummaryService.ts:108',
            'Timeline calculation',
            {
                sessionIdsCount: sessionIds.length,
                vehicleIdsCount: vehicleIds?.length || 0
            },
            'C'
        );
        // #endregion

        logger.info('🔑 Calculando estados operacionales agregados', { sessionIdsCount: sessionIds.length });
        const timelineResult = await kpiTimelineService.getOperationalTimelineAggregation({
            organizationId,
            sessionIds,
            vehicleIds,
            dateFrom,
            dateToExclusive
        });

        const { durations, counts, totalGapSeconds, gapSecondsByVehicle, perDayTotals } = timelineResult;

        // ✅ LOG: Verificar tiempos calculados (formato legible)
        const formatDurationForLog = (seconds: number): string => {
            const totalMinutes = Math.floor(seconds / 60);
            const days = Math.floor(totalMinutes / (24 * 60));
            const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
            const minutes = totalMinutes % 60;
            return `${days}d:${hours.toString().padStart(2, '0')}h:${minutes.toString().padStart(2, '0')}m`;
        };
        
        logger.info('🔍 KPIsSummaryService - Tiempos calculados desde timeline', {
            clave0: `${durations[0]}s = ${formatDurationForLog(durations[0])}`,
            clave1: `${durations[1]}s = ${formatDurationForLog(durations[1])}`,
            clave2: `${durations[2]}s = ${formatDurationForLog(durations[2])}`,
            clave3: `${durations[3]}s = ${formatDurationForLog(durations[3])}`,
            clave5: `${durations[5]}s = ${formatDurationForLog(durations[5])}`,
            totalSeconds: timelineResult.totalSeconds,
            sessionIds: sessionIds.length,
            dateFrom: dateFrom?.toISOString(),
            dateToExclusive: dateToExclusive?.toISOString()
        });
        
        // ✅ LOG ADICIONAL: Console.log para ver en terminal
        console.log('🔍 KPIsSummaryService - Tiempos calculados:', {
            'Clave 0 (Taller)': `${durations[0]}s = ${formatDurationForLog(durations[0])}`,
            'Clave 1 (Parque)': `${durations[1]}s = ${formatDurationForLog(durations[1])}`,
            'Clave 2 (Emergencia)': `${durations[2]}s = ${formatDurationForLog(durations[2])}`,
            'Clave 3 (Incendio)': `${durations[3]}s = ${formatDurationForLog(durations[3])}`,
            'Clave 5 (Regreso)': `${durations[5]}s = ${formatDurationForLog(durations[5])}`,
            'Total': `${timelineResult.totalSeconds}s = ${formatDurationForLog(timelineResult.totalSeconds)}`
        });

        // #region agent log - Timeline calculation result
        debugLogAfter(
            'KPIsSummaryService.ts:116',
            'Timeline calculation',
            {
                totalSeconds: timelineResult.totalSeconds,
                totalGapSeconds,
                durationsKeys: Object.keys(durations),
                perDayTotalsCount: perDayTotals.length
            },
            'C'
        );
        // #endregion

        // Validar consistencia
        const sumOfAllKeys = Object.values(durations).reduce((sum, val) => sum + val, 0);
        const diff = Math.abs(sumOfAllKeys - timelineResult.totalSeconds);
        
        // #region agent log - Consistency validation
        debugLogBefore(
            'KPIsSummaryService.ts:119',
            'Consistency validation',
            {
                sumOfAllKeys,
                timelineTotal: timelineResult.totalSeconds
            },
            'D'
        );
        // #endregion

        if (diff > 1) {
            // #region agent log - Consistency error
            debugLogError(
                'KPIsSummaryService.ts:121',
                `Inconsistencia en suma de claves vs timeline total: diff=${diff}`,
                {
                    sumOfAllKeys,
                    timelineTotal: timelineResult.totalSeconds,
                    diff,
                    durations
                },
                'D'
            );
            // #endregion

            logger.warn('⚠️ Inconsistencia en suma de claves vs timeline total', {
                sumOfAllKeys,
                timelineTotal: timelineResult.totalSeconds,
                diff
            });
            
            // ✅ PLASMA: Auditar inconsistencia en cálculo de KPIs
            logAudit({
                decision: AuditDecisionTypes.CALCULATE_KPI,
                who: 'SYSTEM',
                what: {
                    organizationId,
                    sessionIds: sessionIds.length,
                    inconsistency: true,
                    diff,
                    sumOfAllKeys,
                    timelineTotal: timelineResult.totalSeconds,
                    durations: durations
                },
                why: `Inconsistency detected: diff = ${diff}s between sum of keys and timeline total`,
                confidence: 0.8, // Menor confianza si hay inconsistencia
                organizationId
            }).catch(err => {
                logger.debug(`Error en auditoría de KPIs: ${err.message}`);
            });
        } else {
            // ✅ PLASMA: Auditar cálculo exitoso de KPIs (solo si no hay inconsistencia)
            logAudit({
                decision: AuditDecisionTypes.CALCULATE_KPI,
                who: 'SYSTEM',
                what: {
                    organizationId,
                    sessionIds: sessionIds.length,
                    inconsistency: false,
                    sumOfAllKeys,
                    timelineTotal: timelineResult.totalSeconds,
                    diff
                },
                why: `KPIs calculated successfully with ${sessionIds.length} sessions`,
                confidence: 1.0,
                organizationId
            }).catch(err => {
                logger.debug(`Error en auditoría de KPIs: ${err.message}`);
            });
            // #region agent log - Consistency OK
            debugLogAfter(
                'KPIsSummaryService.ts:127',
                'Consistency validation',
                { diff, consistent: true },
                'D'
            );
            // #endregion
        }

        const totalTime = sumOfAllKeys;
        const timeOutside = durations[2] + durations[3] + durations[5];
        const movementSeconds = durations[2] + durations[5];

        // #region agent log - Time calculations
        debugLogAfter(
            'KPIsSummaryService.ts:129',
            'Time calculations',
            {
                totalTime,
                timeOutside,
                movementSeconds,
                durations: {
                    clave2: durations[2],
                    clave3: durations[3],
                    clave5: durations[5]
                }
            },
            'D'
        );
        // #endregion

        // Validar timeline diario
        perDayTotals.forEach(entry => {
            const expectedSeconds = (entry.dayEnd.getTime() - entry.dayStart.getTime()) / 1000;
            const coverageSeconds = entry.totalSeconds + entry.gapSeconds;
            const delta = Math.abs(expectedSeconds - coverageSeconds);
            const shouldWarn = entry.gapSeconds >= 600;
            
            // #region agent log - Daily timeline validation
            if (shouldWarn || process.env.KPI_TIMELINE_DEBUG === 'true') {
                debugLog({
                    location: 'KPIsSummaryService.ts:134',
                    message: 'Daily timeline validation',
                    data: {
                        vehicleId: entry.vehicleId,
                        day: entry.localLabel,
                        totalSeconds: entry.totalSeconds,
                        gapSeconds: entry.gapSeconds,
                        coverageSeconds,
                        expectedSeconds,
                        deltaSeconds: Math.round(delta),
                        shouldWarn
                    },
                    hypothesisId: 'E'
                });
            }
            // #endregion

            if (shouldWarn || process.env.KPI_TIMELINE_DEBUG === 'true') {
                const logLevel: 'warn' | 'debug' = shouldWarn ? 'warn' : 'debug';
                logger[logLevel]('🗓️ Validación diaria de timeline', {
                    vehicleId: entry.vehicleId,
                    day: entry.localLabel,
                    totalSeconds: entry.totalSeconds,
                    gapSeconds: entry.gapSeconds,
                    coverageSeconds,
                    expectedSeconds,
                    deltaSeconds: Math.round(delta)
                });
            }
        });

        // 2. Calcular actividad
        // #region agent log - Activity calculation start
        debugLogBefore(
            'KPIsSummaryService.ts:155',
            'Activity calculation',
            {
                sessionIdsCount: sessionIds.length,
                movementSeconds,
                timeOutside
            },
            'F'
        );
        // #endregion

        logger.info('📈 Calculando métricas de actividad');
        const activity = await kpiActivityService.computeActivity({
            organizationId,
            sessionIds,
            vehicleIds,
            dateFrom,
            dateToExclusive,
            durations,
            counts,
            movementSeconds,
            timeOutside
        });

        // #region agent log - Activity calculation result
        debugLogAfter(
            'KPIsSummaryService.ts:165',
            'Activity calculation',
            {
                kmTotal: activity.km_total,
                drivingHours: activity.driving_hours,
                rotativoOnSeconds: activity.rotativo_on_seconds,
                rotativoOnPercentage: activity.rotativo_on_percentage,
                emergencyDepartures: activity.emergency_departures,
                averageSpeed: activity.average_speed
            },
            'F'
        );
        // #endregion

        // 3. Calcular estabilidad
        // #region agent log - Stability calculation start
        debugLogBefore(
            'KPIsSummaryService.ts:169',
            'Stability calculation',
            {
                sessionIdsCount: sessionIds.length
            },
            'G'
        );
        // #endregion

        logger.info('⚖️ Calculando métricas de estabilidad');
        let stability;
        try {
            stability = await kpiStabilityService.computeStability({
                organizationId,
                sessionIds,
                vehicleIds,
                dateFrom,
                dateToExclusive
            });

            // #region agent log - Stability calculation result
            debugLogAfter(
                'KPIsSummaryService.ts:178',
                'Stability calculation',
                {
                    totalIncidents: stability.total_incidents,
                    critical: stability.critical,
                    moderate: stability.moderate,
                    light: stability.light,
                    tiposCount: Object.keys(stability.por_tipo).length
                },
                'G'
            );
            // #endregion
        } catch (e: any) {
            // #region agent log - Stability calculation error
            debugLogError(
                'KPIsSummaryService.ts:179',
                e,
                {
                    organizationId,
                    sessionIdsCount: sessionIds.length
                },
                'G'
            );
            // #endregion

            logger.error('❌ Error calculando métricas de estabilidad:', e);
            stability = {
                total_incidents: 0,
                critical: 0,
                moderate: 0,
                light: 0,
                por_tipo: {},
                eventos_detallados: {
                    critical: [],
                    moderate: [],
                    light: []
                }
            };
        }

        // 4. Calcular quality
        // #region agent log - Quality calculation start
        debugLogBefore(
            'KPIsSummaryService.ts:196',
            'Quality calculation',
            {
                sessionIdsCount: sessionIds.length
            },
            'H'
        );
        // #endregion

        logger.info('📊 Calculando quality metrics');
        let quality;
        try {
            quality = await kpiQualityService.computeQuality({ sessionIds });

            // #region agent log - Quality calculation result
            debugLogAfter(
                'KPIsSummaryService.ts:199',
                'Quality calculation',
                {
                    indicePromedio: quality.indice_promedio,
                    calificacion: quality.calificacion,
                    totalMuestras: quality.total_muestras
                },
                'H'
            );
            // #endregion
        } catch (e: any) {
            // #region agent log - Quality calculation error
            debugLogError(
                'KPIsSummaryService.ts:200',
                e,
                {
                    sessionIdsCount: sessionIds.length
                },
                'H'
            );
            // #endregion

            logger.error('❌ Error calculando quality metrics:', e);
            quality = {
                indice_promedio: 0,
                calificacion: 'N/A',
                estrellas: '',
                total_muestras: 0
            };
        }

        // 5. Construir respuesta
        // #region agent log - Summary construction start
        debugLogBefore(
            'KPIsSummaryService.ts:210',
            'Summary construction',
            {
                totalTime,
                timeOutside,
                kmTotal: activity.km_total,
                totalIncidents: stability.total_incidents
            },
            'I'
        );
        // #endregion

        const vehiclesWithGaps = Array.from(gapSecondsByVehicle.entries())
            .filter(([, seconds]) => seconds > 0)
            .map(([vehicleId, seconds]) => ({
                vehicleId,
                gap_seconds: seconds,
                gap_formatted: formatDuration(seconds)
            }));

        const summary: SummaryResult = {
            states: (() => {
                const statesArray = KPI_KEYS.map(clave => ({
                    key: clave,
                    name: KPI_STATE_NAMES[clave],
                    duration_seconds: durations[clave],
                    duration_formatted: formatDuration(durations[clave]),
                    count: counts[clave] || 0
                }));

                // ✅ VALIDACIÓN: Verificar que statesArray es un array y tiene la estructura correcta
                if (!Array.isArray(statesArray)) {
                    logger.error('❌ ERROR CRÍTICO: statesArray no es un array', { type: typeof statesArray });
                }
                if (statesArray.length !== KPI_KEYS.length) {
                    logger.warn('⚠️ ADVERTENCIA: statesArray tiene longitud incorrecta', {
                        esperado: KPI_KEYS.length,
                        actual: statesArray.length
                    });
                }

                // ✅ LOG: Verificar valores exactos que se devuelven
                logger.info('🔍 KPIsSummaryService - Estados que se devuelven al Panel:', {
                    estructura: 'states.states es un array',
                    longitud: statesArray.length,
                    claves: statesArray.map(s => s.key),
                    clave0: { segundos: durations[0], formateado: formatDuration(durations[0]), count: counts[0] || 0 },
                    clave1: { segundos: durations[1], formateado: formatDuration(durations[1]), count: counts[1] || 0 },
                    clave2: { segundos: durations[2], formateado: formatDuration(durations[2]), count: counts[2] || 0 },
                    clave3: { segundos: durations[3], formateado: formatDuration(durations[3]), count: counts[3] || 0 },
                    clave5: { segundos: durations[5], formateado: formatDuration(durations[5]), count: counts[5] || 0 },
                    total: { segundos: totalTime, formateado: formatDuration(totalTime) },
                    time_outside: { segundos: timeOutside, formateado: formatDuration(timeOutside) }
                });

                // ✅ VALIDACIÓN: Verificar que time_outside_station sea la suma de claves 2+3+5
                const calculatedTimeOutside = durations[2] + durations[3] + durations[5];
                if (Math.abs(timeOutside - calculatedTimeOutside) > 1) {
                    logger.warn('⚠️ ADVERTENCIA: time_outside_station no coincide con suma de claves 2+3+5', {
                        time_outside_station: timeOutside,
                        calculado: calculatedTimeOutside,
                        diferencia: Math.abs(timeOutside - calculatedTimeOutside)
                    });
                }

                return {
                    states: statesArray,
                    total_time_seconds: totalTime,
                    total_time_formatted: formatDuration(totalTime),
                    time_outside_station: timeOutside,
                    time_outside_formatted: formatDuration(timeOutside)
                };
            })(),
            activity,
            stability,
            quality,
            metadata: {
                sesiones_analizadas: sessionIds.length,
                fecha_calculo: new Date().toISOString(),
                coverage_gap_seconds: totalGapSeconds,
                coverage_gap_formatted: formatDuration(totalGapSeconds),
                vehicles_con_gap: vehiclesWithGaps
            }
        };

        // #region agent log - Summary construction result
        debugLogAfter(
            'KPIsSummaryService.ts:242',
            'Summary construction',
            {
                sesionesAnalizadas: summary.metadata.sesiones_analizadas,
                totalTimeSeconds: summary.states.total_time_seconds,
                kmTotal: summary.activity.km_total,
                totalIncidents: summary.stability.total_incidents,
                vehiclesWithGapsCount: vehiclesWithGaps.length
            },
            'I'
        );
        // #endregion

        logger.info('✅ Resumen de KPIs generado correctamente', {
            sesiones: sessionIds.length,
            totalTime,
            timeOutside,
            kmTotal: activity.km_total,
            totalIncidents: stability.total_incidents
        });

        // #region agent log - Function exit
        debugLogExit(
            'KPIsSummaryService.ts',
            'getSummary',
            {
                sesionesAnalizadas: sessionIds.length,
                totalTime,
                kmTotal: activity.km_total,
                totalIncidents: stability.total_incidents,
                indicePromedio: quality?.indice_promedio || 0
            },
            'A'
        );
        // #endregion

        return summary;
    }

    /**
     * Retorna resumen vacío cuando no hay sesiones
     */
    private getEmptySummary(): SummaryResult {
        return {
            states: {
                states: [],
                total_time_seconds: 0,
                total_time_formatted: '00:00:00',
                time_outside_station: 0,
                time_outside_formatted: '00:00:00'
            },
            activity: {
                km_total: 0,
                driving_hours: 0,
                driving_hours_formatted: '00:00:00',
                rotativo_on_seconds: 0,
                rotativo_on_percentage: 0,
                rotativo_on_formatted: '00:00:00',
                emergency_departures: 0,
                average_speed: 0
            },
            stability: {
                total_incidents: 0,
                critical: 0,
                moderate: 0,
                light: 0,
                por_tipo: {},
                eventos_detallados: {
                    critical: [],
                    moderate: [],
                    light: []
                }
            },
            metadata: {
                sesiones_analizadas: 0,
                fecha_calculo: new Date().toISOString()
            }
        };
    }
}

export const kpisSummaryService = new KPIsSummaryService();
