/**
 * ⚡ SERVICIO DE KPIs PRECOMPUTADOS
 * 
 * Usa la tabla AdvancedVehicleKPI para generar resúmenes más rápidos.
 * Solo se usa si KPI_USE_PRECOMPUTED=true y hay datos precomputados disponibles.
 * 
 * @version 1.0 - Refactor Profundo 2026-01-05
 */

import { formatDuration, KPI_KEYS, KPI_STATE_NAMES, OperationalKey, DurationMap, createEmptyDurationMap, buildDayBoundaries, getLocalDateString } from '../KPIsCalculatorService';
import { kpisRepository } from '../../repositories/KPIsRepository';
import { kpiQualityService } from './KPIQualityService';
import { SummaryParams, SummaryResult } from './KPIsSummaryService';
import { createLogger } from '../../utils/logger';

const logger = createLogger('KPIsPrecomputedService');

export class KPIsPrecomputedService {
    /**
     * Genera resumen desde KPIs precomputados (más rápido que calcular desde sesiones)
     * Retorna null si no hay KPIs precomputados disponibles
     */
    async getSummaryFromStoredKPIs(params: SummaryParams): Promise<SummaryResult | null> {
        const { organizationId, vehicleIds, dateFrom, dateToExclusive, sessionIds } = params;

        if (!dateFrom || !dateToExclusive) {
            return null;
        }

        // Obtener KPIs precomputados
        const storedKPIs = await kpisRepository.fetchPrecomputedKPIs({
            organizationId,
            vehicleIds,
            dateFrom,
            dateToExclusive
        });

        if (storedKPIs.length === 0) {
            logger.debug('📦 Sin KPIs precomputados en el rango solicitado');
            return null;
        }

        logger.info('⚡ Usando KPIs precomputados (más rápido)', {
            registros: storedKPIs.length,
            rango: { from: dateFrom, to: dateToExclusive }
        });

        // Construir day boundaries
        const dayBoundaries = buildDayBoundaries(dateFrom, dateToExclusive);
        if (dayBoundaries.length === 0) {
            return null;
        }

        // Agregar KPIs
        const durations = createEmptyDurationMap();
        const counts = createEmptyDurationMap();
        const secondsByVehicleDay = new Map<string, number>();

        let kmTotal = 0;
        let drivingMinutes = 0;
        let rotativoOnMinutesFueraParque = 0;
        let tiempoFueraParqueMinutes = 0;

        let criticalEvents = 0;
        let dangerousEvents = 0;
        let moderateEvents = 0;
        let lightEvents = 0;

        const toNumber = (value: unknown): number => Number(value ?? 0);
        const vehiclesSet = new Set(vehicleIds ?? storedKPIs.map(r => r.vehicleId));

        for (const record of storedKPIs) {
            if (!vehiclesSet.has(record.vehicleId)) {
                continue;
            }

            const recordDate = record.date instanceof Date ? record.date : new Date(record.date);
            const dayLabel = getLocalDateString(recordDate);
            const vehicleDayKey = `${record.vehicleId}|${dayLabel}`;
            const totalMinutesDay = toNumber(record.totalTiempo);

            if (totalMinutesDay > 0) {
                secondsByVehicleDay.set(
                    vehicleDayKey,
                    (secondsByVehicleDay.get(vehicleDayKey) ?? 0) + totalMinutesDay * 60
                );
            }

            // Convertir minutos a segundos y agregar a durations
            durations[0] += toNumber(record.timeInWorkshop) * 60;
            durations[1] += toNumber(record.tiempoEnParque) * 60;
            durations[2] += toNumber(record.clave2Minutes) * 60;

            const outsideRotOnMinutes = toNumber(record.tiempoFueraParqueConRotativo);
            const clave3Minutes = Math.max(0, outsideRotOnMinutes - toNumber(record.clave2Minutes));
            durations[3] += clave3Minutes * 60;
            durations[5] += toNumber(record.clave5Minutes) * 60;

            // Actividad
            kmTotal += Number(record.distanciaRecorrida ?? 0);
            drivingMinutes += toNumber(record.tiempoEnMovimiento);
            // Rotativo%: denominador = tiempo fuera de parque (consistente con todos los paths)
            rotativoOnMinutesFueraParque += outsideRotOnMinutes;
            tiempoFueraParqueMinutes += outsideRotOnMinutes + toNumber(record.clave5Minutes);

            // Eventos
            criticalEvents += toNumber(record.eventosCriticos);
            dangerousEvents += toNumber(record.eventosPeligrosos);
            moderateEvents += toNumber(record.eventosModerados);
            lightEvents += toNumber(record.eventosLeves);
        }

        // Obtener conteos de segmentos (para counts)
        // ✅ Asegurar que counts tenga valores por defecto para todas las claves
        if (sessionIds.length > 0) {
            const segmentCounts = await kpisRepository.fetchSegmentCountsByClave(sessionIds);
            for (const [clave, count] of segmentCounts.entries()) {
                if (KPI_KEYS.includes(clave as OperationalKey)) {
                    counts[clave as OperationalKey] = count;
                }
            }
        }
        // Asegurar que todas las claves tengan un valor (por defecto 0)
        for (const key of KPI_KEYS) {
            if (counts[key] === undefined) {
                counts[key] = 0;
            }
        }

        // Calcular gaps de cobertura
        let totalGapSeconds = 0;
        const coverageGapByVehicle = new Map<string, number>();

        for (const vehicleId of vehiclesSet) {
            let vehicleGap = 0;
            for (const boundary of dayBoundaries) {
                const expectedSeconds = (boundary.end.getTime() - boundary.start.getTime()) / 1000;
                const observed = secondsByVehicleDay.get(`${vehicleId}|${boundary.localLabel}`) ?? 0;
                const gap = Math.max(0, expectedSeconds - observed);
                vehicleGap += gap;
            }
            if (vehicleGap > 0) {
                coverageGapByVehicle.set(vehicleId, vehicleGap);
                totalGapSeconds += vehicleGap;
            }
        }

        // Calcular métricas finales
        const totalTimeSeconds = KPI_KEYS.reduce((sum, key) => sum + durations[key], 0);
        const timeOutsideSeconds = durations[2] + durations[3] + durations[5];
        const drivingHours = drivingMinutes / 60;
        const rotativoOnSeconds = Math.round(rotativoOnMinutesFueraParque * 60);
        const rotativoPct = tiempoFueraParqueMinutes > 0
            ? Math.min(100, Math.max(0, (rotativoOnMinutesFueraParque / tiempoFueraParqueMinutes) * 100))
            : 0;
        const averageSpeed = drivingHours > 0
            ? Math.round((kmTotal / drivingHours) * 10) / 10
            : 0;
        // ✅ Asegurar que emergencyDepartures siempre esté definido
        const emergencyDepartures = (counts[2] !== undefined && counts[2] !== null) ? counts[2] : 0;

        const totalIncidents = criticalEvents + dangerousEvents + moderateEvents + lightEvents;
        const stability = {
            total_incidents: totalIncidents,
            critical: criticalEvents,
            moderate: dangerousEvents + moderateEvents,
            light: lightEvents,
            por_tipo: {},
            eventos_detallados: {
                critical: [],
                moderate: [],
                light: []
            }
        };

        // Calcular quality (si hay sessionIds)
        let quality;
        if (sessionIds.length > 0) {
            try {
                // Skip heavy aggregate query when using precomputed KPIs (audit A4-6 fix)
                // The quality calculation does stabilityMeasurement.aggregate() over millions of rows
                // which is too slow for real-time. Use a lightweight estimate instead.
                const totalEvents = stability.total_incidents || 0;
                const totalSessions = sessionIds.length;
                const avgEventsPerSession = totalSessions > 0 ? totalEvents / totalSessions : 0;
                const qualityIndex = Math.max(0, Math.min(10, 10 - avgEventsPerSession * 0.5));
                quality = {
                    indice_promedio: Math.round(qualityIndex * 100) / 100,
                    calificacion: qualityIndex >= 8 ? 'Excelente' : qualityIndex >= 6 ? 'Bueno' : qualityIndex >= 4 ? 'Regular' : 'Deficiente',
                    estrellas: '⭐'.repeat(Math.round(qualityIndex / 2)),
                    total_muestras: totalSessions
                };
            } catch (e: unknown) {
                logger.warn('⚠️ Error calculando quality desde precomputados', { error: e instanceof Error ? e.message : String(e) });
                quality = {
                    indice_promedio: 0,
                    calificacion: 'N/A',
                    estrellas: '',
                    total_muestras: 0
                };
            }
        }

        // Construir respuesta
        const vehiclesConGap = Array.from(coverageGapByVehicle.entries()).map(([vehicleId, gapSeconds]) => ({
            vehicleId,
            gap_seconds: gapSeconds,
            gap_formatted: formatDuration(gapSeconds)
        }));

        const summary: SummaryResult = {
            states: {
                states: KPI_KEYS.map(clave => ({
                    key: clave,
                    name: KPI_STATE_NAMES[clave],
                    duration_seconds: Math.round(durations[clave]),
                    duration_formatted: formatDuration(durations[clave]),
                    count: counts[clave] || 0
                })),
                total_time_seconds: totalTimeSeconds,
                total_time_formatted: formatDuration(totalTimeSeconds),
                time_outside_station: timeOutsideSeconds,
                time_outside_formatted: formatDuration(timeOutsideSeconds)
            },
            activity: {
                km_total: Math.round(kmTotal * 10) / 10,
                driving_hours: Math.round(drivingHours * 10) / 10,
                driving_hours_formatted: formatDuration(Math.round(drivingHours * 3600)),
                rotativo_on_seconds: rotativoOnSeconds,
                rotativo_on_percentage: Math.round(rotativoPct * 10) / 10,
                rotativo_on_formatted: formatDuration(rotativoOnSeconds),
                emergency_departures: emergencyDepartures,
                average_speed: averageSpeed
            },
            stability,
            metadata: {
                sesiones_analizadas: sessionIds.length,
                fecha_calculo: new Date().toISOString(),
                coverage_gap_seconds: totalGapSeconds,
                coverage_gap_formatted: formatDuration(totalGapSeconds),
                vehicles_con_gap: vehiclesConGap
            }
        };

        if (quality) {
            summary.quality = quality;
        }

        logger.info('⚡ KPIs generados desde AdvancedVehicleKPI', {
            registros: storedKPIs.length,
            vehicles: vehiclesSet.size,
            dias: dayBoundaries.length
        });

        return summary;
    }
}

export const kpisPrecomputedService = new KPIsPrecomputedService();

