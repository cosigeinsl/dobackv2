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
        const { organizationId, vehicleIds, dateFrom, dateToExclusive, sessionIds } = params;

        if (sessionIds.length === 0) {
            return this.getEmptySummary();
        }

        // Intentar usar KPIs precomputados si está habilitado
        if (process.env.KPI_USE_PRECOMPUTED === 'true' && dateFrom && dateToExclusive) {
            const precomputed = await kpisPrecomputedService.getSummaryFromStoredKPIs(params);
            if (precomputed) {
                logger.info('⚡ Usando KPIs precomputados (más rápido)');
                return precomputed;
            }
            logger.debug('📦 No hay KPIs precomputados disponibles, calculando desde sesiones');
        }

        // 1. Calcular timeline (estados operacionales)
        logger.info('🔑 Calculando estados operacionales agregados', { sessionIdsCount: sessionIds.length });
        const timelineResult = await kpiTimelineService.getOperationalTimelineAggregation({
            organizationId,
            sessionIds,
            vehicleIds,
            dateFrom,
            dateToExclusive
        });

        const { durations, counts, totalGapSeconds, gapSecondsByVehicle, perDayTotals } = timelineResult;

        // Validar consistencia
        const sumOfAllKeys = Object.values(durations).reduce((sum, val) => sum + val, 0);
        const diff = Math.abs(sumOfAllKeys - timelineResult.totalSeconds);
        if (diff > 1) {
            logger.warn('⚠️ Inconsistencia en suma de claves vs timeline total', {
                sumOfAllKeys,
                timelineTotal: timelineResult.totalSeconds,
                diff
            });
        }

        const totalTime = sumOfAllKeys;
        const timeOutside = durations[2] + durations[3] + durations[5];
        const movementSeconds = durations[2] + durations[5];

        // Validar timeline diario
        perDayTotals.forEach(entry => {
            const expectedSeconds = (entry.dayEnd.getTime() - entry.dayStart.getTime()) / 1000;
            const coverageSeconds = entry.totalSeconds + entry.gapSeconds;
            const delta = Math.abs(expectedSeconds - coverageSeconds);
            const shouldWarn = entry.gapSeconds >= 600;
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

        // 3. Calcular estabilidad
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
        } catch (e: any) {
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
        logger.info('📊 Calculando quality metrics');
        let quality;
        try {
            quality = await kpiQualityService.computeQuality({ sessionIds });
        } catch (e: any) {
            logger.error('❌ Error calculando quality metrics:', e);
            quality = {
                indice_promedio: 0,
                calificacion: 'N/A',
                estrellas: '',
                total_muestras: 0
            };
        }

        // 5. Construir respuesta
        const vehiclesWithGaps = Array.from(gapSecondsByVehicle.entries())
            .filter(([, seconds]) => seconds > 0)
            .map(([vehicleId, seconds]) => ({
                vehicleId,
                gap_seconds: seconds,
                gap_formatted: formatDuration(seconds)
            }));

        const summary: SummaryResult = {
            states: {
                states: KPI_KEYS.map(clave => ({
                    key: clave,
                    name: KPI_STATE_NAMES[clave],
                    duration_seconds: durations[clave],
                    duration_formatted: formatDuration(durations[clave]),
                    count: counts[clave] || 0
                })),
                total_time_seconds: totalTime,
                total_time_formatted: formatDuration(totalTime),
                time_outside_station: timeOutside,
                time_outside_formatted: formatDuration(timeOutside)
            },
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

        logger.info('✅ Resumen de KPIs generado correctamente', {
            sesiones: sessionIds.length,
            totalTime,
            timeOutside,
            kmTotal: activity.km_total,
            totalIncidents: stability.total_incidents
        });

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
