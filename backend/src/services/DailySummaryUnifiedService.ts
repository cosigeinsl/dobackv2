/**
 * 📊 SERVICIO UNIFICADO DE RESUMEN DIARIO
 *
 * Fuente única de verdad para métricas diarias: km, horas, velocidad, estabilidad.
 * Usado por Panel (KPIs), Visor y Sesiones para garantizar consistencia.
 *
 * Criterios unificados:
 * - Distancia: calculateDistanceFromGPS (smoothing 0.6, zona Madrid)
 * - Duración: endTime - startTime (bruta por sesión)
 * - Velocidad promedio: distancia / (duración_en_horas)
 * - Estabilidad: resolveStabilitySeverityForEvent para todos (sin omitir)
 *
 * @version 1.0 - Plan unificación dashboard 2026-02-13
 */

import { prisma } from '../utils/db';
import { createLogger } from '../utils/logger';
import { calculateDistanceFromGPS } from '../utils/distanceCalculator';
import { resolveStabilitySeverityForEvent } from '../utils/severity';
import { getMadridDayBounds } from '../utils/dateFormatters';

const logger = createLogger('DailySummaryUnifiedService');

const GPS_TAKE_LIMIT = 200_000;

const getLocalDateKey = (date: Date): string => {
    const formatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Madrid',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
    return formatter.format(date);
};

export interface DailySummaryUnifiedParams {
    orgId: string;
    from?: string;
    to?: string;
    vehicleId?: string;
    vehicleIds?: string[];
    sessionIds?: string[];
}

export interface DailySummaryUnifiedEntry {
    vehicleId: string;
    vehicleName: string;
    vehicleIdentifier: string;
    date: string;
    sessionIds: string[];
    totalDistanceKm: number;
    totalDurationSeconds: number;
    avgSpeed: number;
    maxSpeed: number;
    totalEvents: number;
    severity: { grave: number; moderada: number; leve: number };
}

export interface DailySummaryUnifiedResult {
    summaries: DailySummaryUnifiedEntry[];
    /** Totales agregados para el rango (suma de todos los días/vehículos) */
    totals: {
        totalDistanceKm: number;
        totalDurationSeconds: number;
        avgSpeed: number;
        totalEvents: number;
        severity: { grave: number; moderada: number; leve: number };
    };
}

/**
 * Calcula resúmenes diarios unificados para Panel, Visor y Sesiones.
 */
export async function getDailySummaryUnified(
    params: DailySummaryUnifiedParams
): Promise<DailySummaryUnifiedResult> {
    const { orgId, from, to, vehicleId, vehicleIds, sessionIds: paramSessionIds } = params;

    // v15 FINDING-V15-PANEL-TRAINING: excluir TRAINING del panel/visor/daily-summary.
    const where: Record<string, unknown> = {
        organizationId: orgId,
        type: { not: 'TRAINING' }
    };

    if (vehicleId) {
        where.vehicleId = vehicleId;
    } else if (vehicleIds && vehicleIds.length > 0) {
        where.vehicleId = { in: vehicleIds };
    }

    if (from || to) {
        where.startTime = {};
        if (from) {
            (where.startTime as Record<string, Date>).gte = from.includes('T')
                ? new Date(from)
                : getMadridDayBounds(from).start;
        }
        if (to) {
            (where.startTime as Record<string, Date>).lte = to.includes('T')
                ? new Date(to)
                : getMadridDayBounds(to).end;
        }
    }

    if (paramSessionIds && paramSessionIds.length > 0) {
        where.id = { in: paramSessionIds };
    }

    // v15 T10-NEW-04: excluir sesiones TRAINING de los resúmenes diarios de flota.
    // Si el caller especifica type explícitamente (p. ej. el módulo de formación),
    // se respeta; en caso contrario se aplica el filtro operativo por defecto.
    if (!('type' in where)) {
        where.type = { not: 'TRAINING' };
    }

    const sessions = await prisma.session.findMany({
        where: where as object,
        include: {
            Vehicle: {
                select: {
                    id: true,
                    name: true,
                    identifier: true
                }
            }
        },
        orderBy: { startTime: 'asc' }
    });

    if (sessions.length === 0) {
        return {
            summaries: [],
            totals: {
                totalDistanceKm: 0,
                totalDurationSeconds: 0,
                avgSpeed: 0,
                totalEvents: 0,
                severity: { grave: 0, moderada: 0, leve: 0 }
            }
        };
    }

    const sessionIds = sessions.map((s) => s.id);

    type GpsRow = {
        sessionId: string;
        latitude: number | null;
        longitude: number | null;
        timestamp: Date;
        speed: number | null;
        satellites?: number | null;
    };

    const allGpsPoints = await prisma.gpsMeasurement.findMany({
        where: { sessionId: { in: sessionIds } },
        orderBy: [{ sessionId: 'asc' }, { timestamp: 'asc' }],
        select: {
            sessionId: true,
            latitude: true,
            longitude: true,
            timestamp: true,
            speed: true,
            satellites: true
        },
        take: GPS_TAKE_LIMIT
    }) as GpsRow[];

    const gpsBySession = new Map<string, GpsRow[]>();
    for (const p of allGpsPoints) {
        const list = gpsBySession.get(p.sessionId) || [];
        list.push(p);
        gpsBySession.set(p.sessionId, list);
    }

    const summaryMap = new Map<
        string,
        {
            vehicleId: string;
            vehicleName: string;
            vehicleIdentifier: string;
            date: string;
            sessionIds: string[];
            totalDistanceKm: number;
            totalDurationSeconds: number;
            totalEvents: number;
            severity: { grave: number; moderada: number; leve: number };
            maxSpeed: number;
        }
    >();

    for (const session of sessions) {
        const dateKey = getLocalDateKey(session.startTime);
        const summaryKey = `${session.vehicleId}_${dateKey}`;

        if (!summaryMap.has(summaryKey)) {
            summaryMap.set(summaryKey, {
                vehicleId: session.vehicleId,
                vehicleName: session.Vehicle?.name || 'Desconocido',
                vehicleIdentifier: session.Vehicle?.identifier || '',
                date: dateKey,
                sessionIds: [],
                totalDistanceKm: 0,
                totalDurationSeconds: 0,
                totalEvents: 0,
                severity: { grave: 0, moderada: 0, leve: 0 },
                maxSpeed: 0
            });
        }

        const summary = summaryMap.get(summaryKey)!;
        summary.sessionIds.push(session.id);

        const points = gpsBySession.get(session.id) || [];
        let sessionDistanceKm = 0;
        if (points.length > 1) {
            const distanceResult = calculateDistanceFromGPS(points as Parameters<typeof calculateDistanceFromGPS>[0], {
                enableSmoothing: true,
                smoothingAlpha: 0.6
            });
            sessionDistanceKm = distanceResult.totalDistanceKm;
        }

        const durationSeconds = session.endTime
            ? Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000)
            : 0;

        const validSpeeds = points
            .map((m) => m.speed)
            .filter((s): s is number => s !== null && s !== undefined);
        const maxSpeedMs = validSpeeds.length > 0 ? Math.max(...validSpeeds) : null;
        const maxSpeedKmh = maxSpeedMs !== null ? Math.round(maxSpeedMs * 3.6 * 100) / 100 : 0;

        summary.totalDistanceKm += Math.round(sessionDistanceKm * 100) / 100;
        summary.totalDurationSeconds += durationSeconds;
        summary.maxSpeed = Math.max(summary.maxSpeed, maxSpeedKmh);
    }

    const allEvents = await prisma.stability_events.findMany({
        where: { session_id: { in: sessionIds } },
        select: {
            session_id: true,
            severity: true,
            details: true
        }
    });

    for (const event of allEvents) {
        const session = sessions.find((s) => s.id === event.session_id);
        if (!session) continue;

        const dateKey = getLocalDateKey(session.startTime);
        const summaryKey = `${session.vehicleId}_${dateKey}`;
        const summary = summaryMap.get(summaryKey);
        if (!summary) continue;

        const details = event.details as Record<string, unknown> | null;
        const rawSi =
            (details?.si as number | undefined) ??
            ((details?.valores as Record<string, unknown>)?.si as number | undefined) ??
            null;

        const sev = resolveStabilitySeverityForEvent({
            severity: event.severity,
            details,
            type: null,
            raw_si: rawSi ?? undefined
        });

        summary.totalEvents++;
        summary.severity[sev]++;
    }

    const summaries: DailySummaryUnifiedEntry[] = Array.from(summaryMap.values()).map(
        (summary) => {
            const avgSpeed =
                summary.totalDurationSeconds > 0
                    ? Math.round(
                          (summary.totalDistanceKm / (summary.totalDurationSeconds / 3600)) * 100
                      ) / 100
                    : 0;
            return {
                vehicleId: summary.vehicleId,
                vehicleName: summary.vehicleName,
                vehicleIdentifier: summary.vehicleIdentifier,
                date: summary.date,
                sessionIds: summary.sessionIds,
                totalDistanceKm: summary.totalDistanceKm,
                totalDurationSeconds: summary.totalDurationSeconds,
                avgSpeed,
                maxSpeed: summary.maxSpeed,
                totalEvents: summary.totalEvents,
                severity: summary.severity
            };
        }
    );

    const totalsAcc = summaries.reduce(
        (acc, s) => {
            acc.totalDistanceKm += s.totalDistanceKm;
            acc.totalDurationSeconds += s.totalDurationSeconds;
            acc.totalEvents += s.totalEvents;
            acc.severity.grave += s.severity.grave;
            acc.severity.moderada += s.severity.moderada;
            acc.severity.leve += s.severity.leve;
            return acc;
        },
        {
            totalDistanceKm: 0,
            totalDurationSeconds: 0,
            totalEvents: 0,
            severity: { grave: 0, moderada: 0, leve: 0 }
        }
    );

    const totals = {
        ...totalsAcc,
        avgSpeed:
            totalsAcc.totalDurationSeconds > 0
                ? Math.round(
                      (totalsAcc.totalDistanceKm / (totalsAcc.totalDurationSeconds / 3600)) * 100
                  ) / 100
                : 0
    };

    logger.debug('DailySummaryUnifiedService computed', {
        sessionsCount: sessions.length,
        summariesCount: summaries.length,
        totalsKm: totals.totalDistanceKm,
        totalsDuration: totals.totalDurationSeconds
    });

    return { summaries, totals };
}
