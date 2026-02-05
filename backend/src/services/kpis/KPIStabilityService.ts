/**
 * ⚖️ SERVICIO DE ESTABILIDAD DE KPIs
 * 
 * Calcula métricas de estabilidad: eventos críticos, moderados, leves.
 * Incluye buildFallbackSiMap para eventos sin SI válido.
 * 
 * @version 1.0 - Refactor Profundo 2026-01-05
 */

import { prisma, withPrismaReconnect } from '../../lib/prisma';
import { kpisRepository } from '../../repositories/KPIsRepository';
import { normalizeSI } from '../../utils/severity';
import { createLogger } from '../../utils/logger';

const logger = createLogger('KPIStabilityService');

function makeFallbackKey(sessionId: string, timestamp: Date): string {
    return `${sessionId}|${timestamp.getTime()}`;
}

async function buildFallbackSiMap(
    events: Array<{ session_id: string; bucket: Date; raw_si: number | null }>
): Promise<Map<string, number>> {
    const fallbackMap = new Map<string, number>();

    const eventsNeedingFallback = events.filter(event => {
        const normalized = normalizeSI(event.raw_si);
        return normalized === null || normalized === 0;
    });

    if (eventsNeedingFallback.length === 0) {
        return fallbackMap;
    }

    const grouped = new Map<string, Date[]>();
    for (const event of eventsNeedingFallback) {
        if (!grouped.has(event.session_id)) {
            grouped.set(event.session_id, []);
        }
        grouped.get(event.session_id)!.push(event.bucket);
    }

    for (const [sessionId, buckets] of grouped.entries()) {
        if (buckets.length === 0) continue;

        const timestampsMs = buckets.map(bucket => bucket.getTime());
        const minWindow = Math.min(...timestampsMs) - 30_000;
        const maxWindow = Math.max(...timestampsMs) + 30_000;

        const measurements = await withPrismaReconnect(() => prisma.stabilityMeasurement.findMany({
            where: {
                sessionId,
                timestamp: {
                    gte: new Date(minWindow),
                    lte: new Date(maxWindow)
                }
            },
            select: {
                timestamp: true,
                si: true
            },
            orderBy: {
                timestamp: 'asc'
            }
        }));

        if (measurements.length === 0) continue;

        for (const bucket of buckets) {
            let closestSi: number | null = null;
            let closestDiff = Number.POSITIVE_INFINITY;

            for (const measurement of measurements) {
                const normalizedMeasurement = normalizeSI(measurement.si);
                if (normalizedMeasurement === null || normalizedMeasurement === 0) continue;

                const diff = Math.abs(measurement.timestamp.getTime() - bucket.getTime());
                if (diff < closestDiff) {
                    closestDiff = diff;
                    closestSi = normalizedMeasurement;
                    if (diff === 0) break;
                }
            }

            if (closestSi !== null) {
                fallbackMap.set(makeFallbackKey(sessionId, bucket), closestSi);
            }
        }
    }

    return fallbackMap;
}

function getReadableType(type?: string | null, typeMap?: Record<string, string>): string {
    if (!type) return 'SIN_TIPO';
    const normalized = typeMap?.[type] || type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    return normalized;
}

export interface StabilityParams {
    organizationId: string;
    sessionIds: string[];
    vehicleIds?: string[];
    dateFrom?: Date;
    dateToExclusive?: Date;
}

/** Element type of eventos_detallados.critical/moderate/light */
export interface EventDetail {
    session_id: string;
    vehicle_identifier: string;
    vehicle_name: string;
    session_date: Date | null;
    tipo: string;
    si: number;
    timestamp: Date;
}

export interface StabilityResult {
    total_incidents: number;
    critical: number;
    moderate: number;
    light: number;
    por_tipo: Record<string, number>;
    eventos_detallados: {
        critical: EventDetail[];
        moderate: EventDetail[];
        light: EventDetail[];
    };
}

export class KPIStabilityService {
    /**
     * Calcula métricas de estabilidad
     */
    async computeStability(params: StabilityParams): Promise<StabilityResult> {
        const { organizationId, sessionIds, vehicleIds, dateFrom, dateToExclusive } = params;

        const typeMap: Record<string, string> = {
            'dangerous_drift': 'Derrape Peligroso',
            'rollover_risk': 'Riesgo de Vuelco',
            'hard_braking': 'Frenada Brusca',
            'sharp_turn': 'Giro Brusco',
            'excessive_acceleration': 'Aceleración Excesiva',
            'high_lateral_g': 'Fuerza Lateral Alta',
            'stability_loss': 'Pérdida de Estabilidad'
        };

        // Obtener TODOS los eventos (sin deduplicar) para conteos exactos
        const allEvents = await kpisRepository.fetchStabilityEventsForCounts({
            organizationId,
            sessionIds,
            vehicleIds,
            dateFrom,
            dateToExclusive
        });

        logger.info('🔍 Eventos obtenidos para cálculo de estabilidad', {
            totalEvents: allEvents.length,
            sampleEvents: allEvents.slice(0, 10).map(e => ({
                raw_si: e.raw_si,
                severity: e.severity,
                type: e.type,
                bucket: e.bucket.toISOString()
            }))
        });

        const fallbackSiMap = await buildFallbackSiMap(allEvents);

        const eventsByType: Record<string, number> = {};
        const eventsBySeverity: { critical: EventDetail[]; moderate: EventDetail[]; light: EventDetail[] } = {
            critical: [],
            moderate: [],
            light: []
        };
        const severityCounters = {
            critical: 0,
            moderate: 0,
            light: 0
        };
        const MAX_EVENTS_PER_SEVERITY = Number.MAX_SAFE_INTEGER;

        let totalIncidents = 0;
        let critical = 0;
        let moderate = 0;
        let light = 0;
        let skippedForMissingSi = 0;

        // Contar TODOS los eventos (sin deduplicación) para KPIs exactos
        let debugCriticalCount = 0;
        let debugModerateCount = 0;
        let debugLightCount = 0;
        const debugCriticalSIs: Array<{ raw: number | null; normalized: number }> = [];
        const debugModerateSIs: Array<{ raw: number | null; normalized: number }> = [];
        const debugLightSIs: Array<{ raw: number | null; normalized: number }> = [];
        const debugSkippedSIs: Array<{ raw: number | null; normalized: number | null; reason: string }> = [];

        for (const event of allEvents) {
            const rawSi = event.raw_si;
            let normalizedSi = normalizeSI(rawSi);

            if (normalizedSi === null || normalizedSi === 0) {
                const fallbackValue = fallbackSiMap.get(makeFallbackKey(event.session_id, event.bucket));
                if (fallbackValue !== undefined) {
                    normalizedSi = fallbackValue;
                }
            }

            if (normalizedSi === null || normalizedSi === 0) {
                debugSkippedSIs.push({ raw: rawSi, normalized: normalizedSi, reason: 'SI inválido o cero' });
                logger.warn('⚠️ Evento sin SI válido, se omite en métricas', {
                    sessionId: event.session_id,
                    bucket: event.bucket.toISOString(),
                    rawSi: rawSi,
                    normalizedSi: normalizedSi
                });
                skippedForMissingSi += 1;
                continue;
            }

            if (normalizedSi >= 0.50) {
                debugSkippedSIs.push({ raw: rawSi, normalized: normalizedSi, reason: 'SI >= 0.50 (fuera de rango)' });
                continue; // Fuera de rango: no debería contarse como incidencia
            }

            totalIncidents += 1;

            // ✅ DEBUG: Log detallado para eventos que deberían ser críticos pero no lo son
            const bucketKey = normalizedSi < 0.20 ? 'critical' : normalizedSi < 0.35 ? 'moderate' : 'light';
            
            if (rawSi !== null && rawSi < 0.20 && bucketKey !== 'critical') {
                logger.error('🚨 ERROR: Evento con SI raw < 0.20 pero clasificado como NO crítico', {
                    rawSi,
                    normalizedSi,
                    bucketKey,
                    sessionId: event.session_id,
                    bucket: event.bucket.toISOString()
                });
            }

            if (bucketKey === 'critical') {
                critical += 1;
                debugCriticalCount++;
                debugCriticalSIs.push({ raw: rawSi, normalized: normalizedSi });
            } else if (bucketKey === 'moderate') {
                moderate += 1;
                debugModerateCount++;
                debugModerateSIs.push({ raw: rawSi, normalized: normalizedSi });
            } else {
                light += 1;
                debugLightCount++;
                debugLightSIs.push({ raw: rawSi, normalized: normalizedSi });
            }

            const typeReadable = getReadableType(event.type, typeMap);
            eventsByType[typeReadable] = (eventsByType[typeReadable] || 0) + 1;

            if (severityCounters[bucketKey] < MAX_EVENTS_PER_SEVERITY) {
                eventsBySeverity[bucketKey].push({
                    session_id: event.session_id,
                    vehicle_identifier: event.vehicle_identifier || 'N/A',
                    vehicle_name: event.vehicle_name || '',
                    session_date: event.session_start,
                    tipo: typeReadable,
                    si: Number(normalizedSi.toFixed(3)),
                    timestamp: event.bucket
                });
                severityCounters[bucketKey] += 1;
            }
        }

        logger.info('✅ Estabilidad calculada correctamente', {
            totalIncidents,
            critical,
            moderate,
            light,
            eventosSinIndice: skippedForMissingSi,
            debug: {
                criticalCount: debugCriticalCount,
                moderateCount: debugModerateCount,
                lightCount: debugLightCount,
                criticalSIsSample: debugCriticalSIs.slice(0, 10),
                moderateSIsSample: debugModerateSIs.slice(0, 10),
                lightSIsSample: debugLightSIs.slice(0, 10),
                skippedSIsSample: debugSkippedSIs.slice(0, 10),
                totalEventsProcessed: allEvents.length,
                totalEventsWithValidSI: totalIncidents + debugSkippedSIs.filter(s => s.reason === 'SI >= 0.50 (fuera de rango)').length
            }
        });

        return {
            total_incidents: totalIncidents,
            critical,
            moderate,
            light,
            por_tipo: eventsByType,
            eventos_detallados: eventsBySeverity
        };
    }
}

export const kpiStabilityService = new KPIStabilityService();
