/**
 * 📈 SERVICIO DE ACTIVIDAD DE KPIs
 *
 * Calcula métricas de actividad: distancia, tiempo de conducción, rotativo, emergencias.
 * ✅ FASE 1: km_total, driving_hours, average_speed desde DailySummaryUnifiedService.
 *
 * @version 1.0 - Refactor Profundo 2026-01-05
 */

import { DurationMap, formatDuration } from '../KPIsCalculatorService';
import { getDailySummaryUnified } from '../DailySummaryUnifiedService';
import { kpisRepository } from '../../repositories/KPIsRepository';
import { calculateDistanceFromGPS } from '../../utils/distanceCalculator';
import { createLogger } from '../../utils/logger';

const logger = createLogger('KPIActivityService');

export interface ActivityParams {
    organizationId: string;
    sessionIds: string[];
    vehicleIds?: string[];
    dateFrom?: Date;
    dateToExclusive?: Date;
    durations: DurationMap; // Del timeline service
    counts: DurationMap; // Del timeline service (para fallback de emergencias)
    movementSeconds: number; // Claves 2 + 5
    timeOutside: number; // Claves 2 + 3 + 5
}

export interface ActivityResult {
    km_total: number;
    driving_hours: number;
    driving_hours_formatted: string;
    rotativo_on_seconds: number;
    rotativo_on_percentage: number;
    rotativo_on_formatted: string;
    emergency_departures: number;
    average_speed: number;
}

export class KPIActivityService {
    /**
     * Calcula métricas de actividad
     */
    async computeActivity(params: ActivityParams): Promise<ActivityResult> {
        const { organizationId, sessionIds, vehicleIds, dateFrom, dateToExclusive, durations, movementSeconds, timeOutside } = params;

        // 1. ✅ FASE 1: Métricas unificadas desde DailySummaryUnifiedService (Panel/Visor/Sesiones)
        let kmTotal = 0;
        let drivingSeconds = 0;
        let averageSpeed = 0;

        try {
            const { totals } = await getDailySummaryUnified({
                orgId: organizationId,
                vehicleIds,
                sessionIds
            });

            kmTotal = totals.totalDistanceKm;
            drivingSeconds = totals.totalDurationSeconds;
            averageSpeed = totals.avgSpeed;

            logger.info('✅ Métricas desde DailySummaryUnifiedService', {
                kmTotal: Math.round(kmTotal * 10) / 10,
                drivingSeconds,
                averageSpeed
            });
        } catch (unifiedError: unknown) {
            const err = unifiedError as { message?: string };
            logger.warn('⚠️ Error obteniendo DailySummaryUnified, usando fallback', {
                error: err?.message
            });
            drivingSeconds = timeOutside;
        }

        if (drivingSeconds <= 0) {
            drivingSeconds = timeOutside;
        }

        // 2. Fallback: calcular desde GPS si no hay distancia
        if (kmTotal <= 0) {
            try {
                const gpsPoints = await kpisRepository.fetchGpsPoints({
                    sessionIds,
                    organizationId,
                    dateFrom,
                    dateToExclusive
                });

                const MAX_POINTS_ALLOWED = 200_000;
                if (gpsPoints.length > MAX_POINTS_ALLOWED) {
                    logger.warn('Cálculo GPS abortado: demasiados puntos a procesar', {
                        puntos: gpsPoints.length,
                        limite: MAX_POINTS_ALLOWED
                    });
                } else {
                    const distanceResult = calculateDistanceFromGPS(gpsPoints, {
                        enableSmoothing: true,
                        smoothingAlpha: 0.6
                    });

                    kmTotal = distanceResult.totalDistanceKm;
                    logger.info('✅ Usando distancia calculada desde GPS con smoothing', {
                        kmTotal: Math.round(kmTotal * 10) / 10,
                        stats: distanceResult.stats
                    });
                }
            } catch (gpsError: unknown) {
                const gpsMsg = gpsError instanceof Error ? gpsError.message : String(gpsError);
                logger.warn('No se pudo calcular distancia desde GPS', { error: gpsMsg });
            }
        }

        // 3. Calcular rotativo desde muestras reales
        let rotativoSeconds = 0;
        try {
            const segmentosFueraParque = await kpisRepository.fetchSegmentsOutsidePark(sessionIds);
            const rotativoData = await kpisRepository.fetchRotativoMeasurements(sessionIds);

            const muestrasContadas = new Set<string>();
            let muestrasONFueraParque = 0;
            const ROTATIVO_SAMPLE_INTERVAL = 15;

            for (const muestra of rotativoData) {
                if (muestra.state !== '1' && muestra.state !== '2') continue;

                const muestraKey = `${muestra.sessionId}-${muestra.timestamp.getTime()}`;
                if (muestrasContadas.has(muestraKey)) continue;
                muestrasContadas.add(muestraKey);

                const estaFueraParque = segmentosFueraParque.some(seg => {
                    if (seg.sessionId !== muestra.sessionId) return false;
                    const muestraTime = muestra.timestamp.getTime();
                    const segStart = seg.startTime.getTime();
                    const segEnd = seg.endTime ? seg.endTime.getTime() : segStart;
                    return muestraTime > segStart && muestraTime < segEnd;
                });

                if (estaFueraParque) {
                    muestrasONFueraParque++;
                }
            }

            rotativoSeconds = muestrasONFueraParque * ROTATIVO_SAMPLE_INTERVAL;

            // Validar que no exceda tiempo fuera de parque
            const tiempoFueraParqueCalculado = durations[2] + durations[3] + durations[5];
            if (rotativoSeconds > tiempoFueraParqueCalculado && tiempoFueraParqueCalculado > 0) {
                logger.warn('⚠️ rotativoSeconds excede tiempoFueraParque, usando tiempo de segmentos como límite', {
                    rotativoSeconds,
                    tiempoFueraParqueCalculado
                });
                rotativoSeconds = Math.min(rotativoSeconds, tiempoFueraParqueCalculado);
            }

            logger.info('✅ Tiempo rotativo calculado desde muestras reales', {
                muestrasONFueraParque,
                rotativoSeconds,
                tiempoFueraParqueCalculado
            });
        } catch (rotativoError: unknown) {
            const rotativoMsg = rotativoError instanceof Error ? rotativoError.message : String(rotativoError);
            logger.warn('⚠️ Error calculando rotativo desde muestras, usando fallback de segmentos', {
                error: rotativoMsg
            });
            rotativoSeconds = durations[2] + durations[3];
        }

        // 4. Calcular salidas de emergencia por transición
        let emergencyDepartures = 0;
        try {
            const rawSegments = await kpisRepository.fetchOperationalSegmentsForTransitions({
                sessionIds,
                dateFrom,
                dateToExclusive
            });

            const sortedSegments = rawSegments.sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
            let previousClave: number | null = null;

            for (const seg of sortedSegments) {
                if (previousClave !== null && previousClave !== 2 && seg.clave === 2) {
                    emergencyDepartures++;
                }
                previousClave = seg.clave;
            }

            logger.info('✅ Salidas de emergencia calculadas por transición', { count: emergencyDepartures });
        } catch (transitionError: unknown) {
            const transitionMsg = transitionError instanceof Error ? transitionError.message : String(transitionError);
            logger.warn('⚠️ Error calculando salidas por transición, usando counts[2] como fallback', {
                error: transitionMsg
            });
            // Fallback: usar counts[2] si está disponible
            emergencyDepartures = params.counts[2] || 0;
        }

        // 5. Velocidad promedio: usar la del unified service si está disponible, si no calcular
        const speedSeconds = movementSeconds > 0 ? movementSeconds : drivingSeconds;
        const computedAverageSpeed = speedSeconds > 0 && kmTotal > 0
            ? kmTotal / (speedSeconds / 3600)
            : 0;
        const finalAverageSpeed = averageSpeed > 0 ? averageSpeed : computedAverageSpeed;

        const tiempoConRotativoSeg = durations[2] + durations[3];
        const tiempoFueraParque = tiempoConRotativoSeg + durations[5];
        const porcentajeSeg = tiempoFueraParque > 0
            ? Math.min(100, Math.max(0, (tiempoConRotativoSeg / tiempoFueraParque) * 100))
            : 0;

        let rotativoPercentage = porcentajeSeg;
        if (tiempoFueraParque > 0) {
            const sensorPercentage = (rotativoSeconds / tiempoFueraParque) * 100;
            if (Math.abs(sensorPercentage - porcentajeSeg) > 5) {
                logger.warn('⚠️ Discrepancia entre porcentaje de rotativo por muestras y por claves', {
                    sensorPercentage,
                    porcentajeSeg,
                    rotativoSeconds,
                    tiempoFueraParque
                });
            }
        }

        return {
            km_total: Math.round(kmTotal * 10) / 10,
            driving_hours: Math.round((drivingSeconds / 3600) * 10) / 10,
            driving_hours_formatted: formatDuration(drivingSeconds),
            rotativo_on_seconds: Math.round(rotativoSeconds),
            rotativo_on_percentage: Math.round(rotativoPercentage * 10) / 10,
            rotativo_on_formatted: formatDuration(rotativoSeconds),
            emergency_departures: emergencyDepartures,
            average_speed: Math.round(finalAverageSpeed * 10) / 10
        };
    }
}

export const kpiActivityService = new KPIActivityService();
