/**
 * 📊 REPOSITORIO DE KPIs
 * 
 * Centraliza TODAS las queries Prisma/SQL para KPIs.
 * El router y los servicios NO deben tocar Prisma directamente.
 * 
 * @version 1.0 - Refactor Auditoría 2026-01-05
 */

import { Prisma } from '@prisma/client';
import { prisma, withPrismaReconnect } from '../../../lib/prisma';
import { createLogger } from '../../../utils/logger';

const logger = createLogger('KPIsRepository');

// ============================================================================
// TIPOS
// ============================================================================

export interface SessionBasic {
    id: string;
    vehicleId: string;
    startTime: Date;
    endTime: Date | null;
}

export interface OperationalSegment {
    sessionId: string;
    vehicleId: string;
    clave: number;
    startTime: Date;
    endTime: Date | null;
}

export interface RotativoMeasurement {
    sessionId: string;
    timestamp: Date;
    state: string;
}

export interface GpsPoint {
    sessionId: string;
    timestamp: Date;
    latitude: number;
    longitude: number;
    speed: number | null;
    satellites: number | null;
}

export interface StabilityEventRaw {
    session_id: string;
    bucket: Date;
    type: string | null;
    severity: string | null;
    raw_si: number | null;
    vehicle_identifier: string | null;
    vehicle_name: string | null;
    session_start: Date | null;
}

export interface SIAggregate {
    avgSi: number | null;
    count: number;
}

export interface DateRange {
    from?: Date;
    toExclusive?: Date;
}

export interface KPIFilters {
    organizationId: string;
    vehicleIds?: string[];
    sessionIds?: string[];
    dateRange?: DateRange;
}

// ============================================================================
// REPOSITORIO
// ============================================================================

class KPIsRepository {
    /**
     * Obtiene sesiones básicas filtradas
     */
    async fetchSessions(filters: KPIFilters): Promise<SessionBasic[]> {
        const where: Record<string, unknown> = { organizationId: filters.organizationId };

        if (filters.vehicleIds?.length) {
            where.vehicleId = { in: filters.vehicleIds };
        }

        if (filters.dateRange?.from && filters.dateRange?.toExclusive) {
            where.startTime = {
                gte: filters.dateRange.from,
                lt: filters.dateRange.toExclusive
            };
        }

        const sessions = await withPrismaReconnect(() =>
            prisma.session.findMany({
                where,
                select: {
                    id: true,
                    vehicleId: true,
                    startTime: true,
                    endTime: true
                }
            })
        );

        logger.debug('fetchSessions', { count: sessions.length });
        return sessions;
    }

    /**
     * Obtiene segmentos operacionales con filtro de rango
     */
    async fetchOperationalSegments(
        sessionIds: string[],
        dateRange?: DateRange
    ): Promise<OperationalSegment[]> {
        if (sessionIds.length === 0) return [];

        const where: Record<string, unknown> = { sessionId: { in: sessionIds } };

        if (dateRange?.from && dateRange?.toExclusive) {
            where.AND = [
                { startTime: { lt: dateRange.toExclusive } },
                { endTime: { gt: dateRange.from } }
            ];
        }

        const segments = await withPrismaReconnect(() =>
            prisma.operationalStateSegment.findMany({
                where,
                select: {
                    sessionId: true,
                    clave: true,
                    startTime: true,
                    endTime: true,
                    Session: {
                        select: { vehicleId: true }
                    }
                }
            })
        );

        return segments.map(seg => ({
            sessionId: seg.sessionId,
            vehicleId: seg.Session?.vehicleId || '',
            clave: seg.clave,
            startTime: seg.startTime,
            endTime: seg.endTime
        }));
    }

    /**
     * Obtiene segmentos fuera de parque (claves 2, 3, 5)
     */
    async fetchOutsideParkSegments(sessionIds: string[]): Promise<Array<{
        sessionId: string;
        startTime: Date;
        endTime: Date | null;
    }>> {
        if (sessionIds.length === 0) return [];

        return withPrismaReconnect(() =>
            prisma.operationalStateSegment.findMany({
                where: {
                    sessionId: { in: sessionIds },
                    clave: { in: [2, 3, 5] }
                },
                select: {
                    sessionId: true,
                    startTime: true,
                    endTime: true
                }
            })
        );
    }

    /**
     * Obtiene mediciones de rotativo
     */
    async fetchRotativoMeasurements(sessionIds: string[]): Promise<RotativoMeasurement[]> {
        if (sessionIds.length === 0) return [];

        const measurements = await withPrismaReconnect(() =>
            prisma.rotativoMeasurement.findMany({
                where: { sessionId: { in: sessionIds } },
                orderBy: { timestamp: 'asc' },
                select: {
                    sessionId: true,
                    timestamp: true,
                    state: true
                }
            })
        );

        return measurements;
    }

    /**
     * Obtiene puntos GPS
     */
    async fetchGpsPoints(
        sessionIds: string[],
        organizationId: string,
        dateRange?: DateRange,
        limit: number = 200000
    ): Promise<GpsPoint[]> {
        if (sessionIds.length === 0) return [];

        const where: Record<string, unknown> = {
            sessionId: { in: sessionIds },
            Session: { organizationId }
        };

        if (dateRange?.from && dateRange?.toExclusive) {
            where.timestamp = {
                gte: dateRange.from,
                lt: dateRange.toExclusive
            };
        }

        const points = await withPrismaReconnect(() =>
            prisma.gpsMeasurement.findMany({
                where,
                select: {
                    sessionId: true,
                    timestamp: true,
                    latitude: true,
                    longitude: true,
                    speed: true,
                    satellites: true
                },
                orderBy: [
                    { sessionId: 'asc' },
                    { timestamp: 'asc' }
                ],
                take: limit
            })
        );

        return points;
    }

    /**
     * Obtiene eventos de estabilidad (sin deduplicar, para conteos exactos)
     */
    async fetchStabilityEventsForCounts(filters: KPIFilters): Promise<StabilityEventRaw[]> {
        const sqlFilters: Prisma.Sql[] = [
            Prisma.sql`s."organizationId" = ${filters.organizationId}`
        ];

        if (filters.dateRange?.from && filters.dateRange?.toExclusive) {
            sqlFilters.push(Prisma.sql`se."timestamp" >= ${filters.dateRange.from}`);
            sqlFilters.push(Prisma.sql`se."timestamp" < ${filters.dateRange.toExclusive}`);
        }

        if (filters.vehicleIds?.length) {
            const vehicleList = Prisma.join(filters.vehicleIds.map(id => Prisma.sql`${id}`), ', ');
            sqlFilters.push(Prisma.sql`s."vehicleId" = ANY(ARRAY[${vehicleList}]::text[])`);
        }

        // ✅ CORRECCIÓN: Si hay filtros de fecha, NO filtrar por sessionIds
        // porque las sesiones pueden haber empezado antes del rango pero tener eventos dentro del rango
        // Solo usar sessionIds si NO hay filtros de fecha (para evitar eventos de sesiones fuera del rango)
        if (filters.sessionIds?.length && !filters.dateRange?.from && !filters.dateRange?.toExclusive) {
            const sessionList = Prisma.join(filters.sessionIds.map(id => Prisma.sql`${id}`), ', ');
            sqlFilters.push(Prisma.sql`se."session_id" = ANY(ARRAY[${sessionList}]::text[])`);
        }

        const whereClause = Prisma.join(sqlFilters, ' AND ');

        const events = await prisma.$queryRaw<StabilityEventRaw[]>`
            SELECT
                se."session_id",
                se."timestamp" AS bucket,
                se.type,
                se.severity,
                COALESCE(
                    NULLIF(se.details->>'si', '')::numeric,
                    NULLIF(se.details#>>'{valores,si}', '')::numeric
                ) AS raw_si,
                v.identifier AS vehicle_identifier,
                v.name AS vehicle_name,
                s."startTime" AS session_start
            FROM stability_events se
            JOIN "Session" s ON se."session_id" = s.id
            JOIN "Vehicle" v ON v.id = s."vehicleId"
            WHERE ${whereClause}
            ORDER BY se."timestamp" DESC
        `;

        return events;
    }

    /**
     * Obtiene eventos de estabilidad deduplicados (para listado)
     */
    async fetchStabilityEventsDedup(filters: KPIFilters): Promise<StabilityEventRaw[]> {
        const sqlFilters: Prisma.Sql[] = [
            Prisma.sql`s."organizationId" = ${filters.organizationId}`
        ];

        if (filters.dateRange?.from && filters.dateRange?.toExclusive) {
            sqlFilters.push(Prisma.sql`se."timestamp" >= ${filters.dateRange.from}`);
            sqlFilters.push(Prisma.sql`se."timestamp" < ${filters.dateRange.toExclusive}`);
        }

        if (filters.vehicleIds?.length) {
            const vehicleList = Prisma.join(filters.vehicleIds.map(id => Prisma.sql`${id}`), ', ');
            sqlFilters.push(Prisma.sql`s."vehicleId" = ANY(ARRAY[${vehicleList}]::text[])`);
        }

        // ✅ CORRECCIÓN: Si hay filtros de fecha, NO filtrar por sessionIds
        // porque las sesiones pueden haber empezado antes del rango pero tener eventos dentro del rango
        // Solo usar sessionIds si NO hay filtros de fecha (para evitar eventos de sesiones fuera del rango)
        if (filters.sessionIds?.length && !filters.dateRange?.from && !filters.dateRange?.toExclusive) {
            const sessionList = Prisma.join(filters.sessionIds.map(id => Prisma.sql`${id}`), ', ');
            sqlFilters.push(Prisma.sql`se."session_id" = ANY(ARRAY[${sessionList}]::text[])`);
        }

        const whereClause = Prisma.join(sqlFilters, ' AND ');

        const events = await prisma.$queryRaw<StabilityEventRaw[]>`
            WITH base AS (
                SELECT
                    se."session_id",
                    se."timestamp",
                    se.type,
                    se.severity,
                    s."vehicleId",
                    s."startTime" AS session_start,
                    COALESCE(
                        NULLIF(se.details->>'si', '')::numeric,
                        NULLIF(se.details#>>'{valores,si}', '')::numeric
                    ) AS raw_si,
                    floor(EXTRACT(EPOCH FROM se."timestamp") / 10) AS bucket_key,
                    ROW_NUMBER() OVER (
                        PARTITION BY se."session_id", se.type, floor(EXTRACT(EPOCH FROM se."timestamp") / 10)
                        ORDER BY
                            CASE
                                WHEN se.severity ILIKE '%cri%' OR se.severity ILIKE '%grav%' THEN 1
                                WHEN se.severity ILIKE '%mod%' THEN 2
                                ELSE 3
                            END,
                            se."timestamp"
                    ) AS rn
                FROM stability_events se
                JOIN "Session" s ON se."session_id" = s.id
                WHERE ${whereClause}
            )
            SELECT
                b."session_id",
                to_timestamp(b.bucket_key * 10) AS bucket,
                b.type,
                b.severity,
                b.raw_si,
                v.identifier AS vehicle_identifier,
                v.name AS vehicle_name,
                b.session_start
            FROM base b
            JOIN "Vehicle" v ON v.id = b."vehicleId"
            WHERE b.rn = 1
            ORDER BY bucket DESC
        `;

        return events;
    }

    /**
     * Obtiene mediciones SI cercanas para fallback
     */
    async fetchSIMeasurementsForFallback(
        sessionId: string,
        minTime: Date,
        maxTime: Date
    ): Promise<Array<{ timestamp: Date; si: number | null }>> {
        return withPrismaReconnect(() =>
            prisma.stabilityMeasurement.findMany({
                where: {
                    sessionId,
                    timestamp: {
                        gte: minTime,
                        lte: maxTime
                    }
                },
                select: {
                    timestamp: true,
                    si: true
                },
                orderBy: { timestamp: 'asc' }
            })
        );
    }

    /**
     * Agrega SI promedio para sesiones
     */
    async aggregateSI(sessionIds: string[]): Promise<SIAggregate> {
        if (sessionIds.length === 0) {
            return { avgSi: null, count: 0 };
        }

        const result = await withPrismaReconnect(() =>
            prisma.stabilityMeasurement.aggregate({
                where: { sessionId: { in: sessionIds } },
                _avg: { si: true },
                _count: { si: true }
            })
        );

        return {
            avgSi: result._avg.si,
            count: result._count.si || 0
        };
    }

    /**
     * Cuenta mediciones por sesión (optimizado con groupBy)
     */
    async countMeasurementsBySession(sessionIds: string[]): Promise<Map<string, {
        gps: number;
        stability: number;
        rotativo: number;
    }>> {
        if (sessionIds.length === 0) {
            return new Map();
        }

        // Usar groupBy en lugar de N+1 queries
        const [gpsGroups, stabilityGroups, rotativoGroups] = await Promise.all([
            prisma.gpsMeasurement.groupBy({
                by: ['sessionId'],
                where: { sessionId: { in: sessionIds } },
                _count: { _all: true }
            }),
            prisma.stabilityMeasurement.groupBy({
                by: ['sessionId'],
                where: { sessionId: { in: sessionIds } },
                _count: { _all: true }
            }),
            prisma.rotativoMeasurement.groupBy({
                by: ['sessionId'],
                where: { sessionId: { in: sessionIds } },
                _count: { _all: true }
            })
        ]);

        const result = new Map<string, { gps: number; stability: number; rotativo: number }>();

        // Inicializar todas las sesiones
        for (const id of sessionIds) {
            result.set(id, { gps: 0, stability: 0, rotativo: 0 });
        }

        // Llenar con datos reales
        for (const g of gpsGroups) {
            const entry = result.get(g.sessionId);
            if (entry) entry.gps = g._count._all;
        }
        for (const g of stabilityGroups) {
            const entry = result.get(g.sessionId);
            if (entry) entry.stability = g._count._all;
        }
        for (const g of rotativoGroups) {
            const entry = result.get(g.sessionId);
            if (entry) entry.rotativo = g._count._all;
        }

        return result;
    }

    /**
     * Cuenta segmentos por clave
     */
    async countSegmentsByKey(sessionIds: string[]): Promise<Map<number, number>> {
        if (sessionIds.length === 0) {
            return new Map();
        }

        const groups = await withPrismaReconnect(() =>
            prisma.operationalStateSegment.groupBy({
                by: ['clave'],
                where: { sessionId: { in: sessionIds } },
                _count: { _all: true }
            })
        );

        const result = new Map<number, number>();
        for (const g of groups) {
            result.set(g.clave, g._count._all);
        }
        return result;
    }

    /**
     * Obtiene KPIs precomputados (AdvancedVehicleKPI)
     */
    async fetchPrecomputedKPIs(filters: KPIFilters): Promise<unknown[]> {
        if (!filters.dateRange?.from || !filters.dateRange?.toExclusive) {
            return [];
        }

        const where: Record<string, unknown> = {
            organizationId: filters.organizationId,
            date: {
                gte: filters.dateRange.from,
                lt: filters.dateRange.toExclusive
            },
            isValid: true
        };

        if (filters.vehicleIds?.length) {
            where.vehicleId = { in: filters.vehicleIds };
        }

        return withPrismaReconnect(() =>
            prisma.advancedVehicleKPI.findMany({
                where,
                select: {
                    vehicleId: true,
                    date: true,
                    tiempoEnParque: true,
                    tiempoEnTaller: true,
                    tiempoFueraParqueConRotativo: true,
                    tiempoFueraParqueSinRotativo: true,
                    tiempoEnParqueConRotativo: true,
                    tiempoEnTallerConRotativo: true,
                    clave2Minutes: true,
                    clave5Minutes: true,
                    timeInWorkshop: true,
                    outOfParkMinutes: true,
                    distanciaRecorrida: true,
                    tiempoEnMovimiento: true,
                    totalTiempo: true,
                    eventosCriticos: true,
                    eventosPeligrosos: true,
                    eventosModerados: true,
                    eventosLeves: true
                }
            })
        );
    }
}

export const kpisRepository = new KPIsRepository();
export default kpisRepository;

