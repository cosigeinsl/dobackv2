/**
 * 📦 REPOSITORIO DE KPIs
 * 
 * Todas las queries Prisma/SQL para KPIs.
 * El router NO debe tocar Prisma directamente.
 * 
 * @version 1.0 - Refactor Profundo 2026-01-05
 */

import { Prisma } from '@prisma/client';
import { prisma, withPrismaReconnect } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('KPIsRepository');

// ✅ CRÍTICO: Función helper para asegurar que prisma está disponible
async function safePrismaOperation<T>(
    operation: (prismaClient: typeof prisma) => Promise<T>
): Promise<T> {
    // Verificar que prisma está disponible
    if (!prisma) {
        logger.error('❌ Prisma client is undefined!');
        throw new Error('Prisma client is not initialized');
    }

    // Verificar que el modelo existe
    if (!prisma.operationalStateSegment) {
        logger.error('❌ Prisma model operationalStateSegment is undefined!');
        throw new Error('Prisma model operationalStateSegment is not available');
    }

    return withPrismaReconnect(() => operation(prisma));
}

export interface SessionsFilter {
    organizationId: string;
    vehicleIds?: string[];
    dateFrom?: Date;
    dateToExclusive?: Date;
}

export interface OperationalSegmentsFilter {
    sessionIds: string[];
    dateFrom?: Date;
    dateToExclusive?: Date;
}

export interface StabilityEventsFilter {
    organizationId: string;
    sessionIds?: string[];
    vehicleIds?: string[];
    dateFrom?: Date;
    dateToExclusive?: Date;
}

export class KPIsRepository {
    /**
     * Obtener sesiones básicas
     */
    async fetchSessions(filter: SessionsFilter): Promise<Array<{
        id: string;
        startTime: Date;
        endTime: Date | null;
        vehicleId: string;
    }>> {
        const where: {
            organizationId: string;
            type: { not: 'TRAINING' };
            vehicleId?: { in: string[] };
            startTime?: { gte: Date; lt: Date };
        } = {
            organizationId: filter.organizationId,
            type: { not: 'TRAINING' }
        };

        if (filter.vehicleIds && filter.vehicleIds.length > 0) {
            where.vehicleId = { in: filter.vehicleIds };
        }

        // ✅ CORRECCIÓN: Buscar sesiones por día de INICIO (no por solapamiento)
        // Las sesiones se agrupan por el día en que empiezan, no por el día en que están activas
        // Si una sesión empieza el día 7 y cruza al día 8, se cuenta como día 7 en todos lados
        if (filter.dateFrom && filter.dateToExclusive) {
            where.startTime = {
                gte: filter.dateFrom,
                lt: filter.dateToExclusive
            };
        }

        return withPrismaReconnect(() => prisma.session.findMany({
            where,
            select: { id: true, startTime: true, endTime: true, vehicleId: true }
        }));
    }

    /**
     * Obtener segmentos operacionales
     * 
     * ✅ CORRECCIÓN: Maneja correctamente segmentos con endTime: null (segmentos activos)
     * Un segmento se solapa con el rango si:
     * - startTime < dateToExclusive Y
     * - (endTime es null O endTime > dateFrom)
     */
    async fetchOperationalSegments(filter: OperationalSegmentsFilter): Promise<Array<{
        sessionId: string;
        clave: number;
        startTime: Date;
        endTime: Date | null;
        Session: { vehicleId: string } | null;
    }>> {
        // ✅ CORRECCIÓN: Usar consulta SQL raw para manejar correctamente endTime: null
        // Prisma no acepta { endTime: null } dentro de un OR, así que usamos SQL directo
        // TRUST CONTRACT: sessionIds MUST be pre-filtered by organizationId via fetchSessions().
        // This raw query trusts the caller to have scoped sessionIds to a single org.
        return safePrismaOperation(async (prismaClient) => {
            if (!prismaClient.operationalStateSegment) {
                throw new Error('operationalStateSegment model is not available in Prisma client');
            }

            if (filter.dateFrom && filter.dateToExclusive) {
                // ✅ CORRECCIÓN: Obtener TODOS los segmentos de las sesiones (jornada completa)
                // NO filtrar por fecha - las sesiones ya están filtradas por día de inicio
                // Esto permite mostrar la jornada completa aunque cruce medianoche
                const rawSegments = await prismaClient.$queryRaw<Array<{
                    sessionId: string;
                    clave: number;
                    startTime: Date;
                    endTime: Date | null;
                    vehicleId: string;
                }>>(Prisma.sql`
                    SELECT 
                        oss."sessionId",
                        oss.clave,
                        oss."startTime",
                        oss."endTime",
                        s."vehicleId"
                    FROM operational_state_segments oss
                    INNER JOIN "Session" s ON s.id = oss."sessionId"
                    WHERE oss."sessionId"::text = ANY(${filter.sessionIds}::text[])
                    ORDER BY oss."startTime" ASC
                `);

                // Mapear a la estructura esperada
                const segments = rawSegments.map(seg => ({
                    sessionId: seg.sessionId,
                    clave: seg.clave,
                    startTime: seg.startTime,
                    endTime: seg.endTime,
                    Session: seg.vehicleId ? { vehicleId: seg.vehicleId } : null
                }));

                // ✅ VALIDACIÓN: Log para debugging
                const segmentsWithNullEnd = segments.filter(s => s.endTime === null).length;
                const clave2Segments = segments.filter(s => s.clave === 2);
                const clave2TotalSeconds = clave2Segments.reduce((sum, s) => {
                    const endTime = s.endTime || new Date();
                    return sum + Math.floor((endTime.getTime() - s.startTime.getTime()) / 1000);
                }, 0);
                logger.info(`🔍 KPIsRepository - Segmentos obtenidos: total=${segments.length}, Clave2=${clave2Segments.length}, Clave2TotalSegundos=${clave2TotalSeconds}, sessionIds=${filter.sessionIds.length}`);
                clave2Segments.forEach((s, idx) => {
                    const endTime = s.endTime || new Date();
                    const duracion = Math.floor((endTime.getTime() - s.startTime.getTime()) / 1000);
                    logger.info(`  Clave2[${idx}]: sessionId=${s.sessionId}, start=${s.startTime.toISOString()}, end=${s.endTime?.toISOString() || 'NULL'}, duracion=${duracion}s`);
                });
                
                logger.info('🔍 KPIsRepository - Segmentos obtenidos (jornada completa):', {
                    totalSegmentos: segments.length,
                    segmentosConEndTimeNull: segmentsWithNullEnd,
                    segmentosClave2: clave2Segments.length,
                    clave2TotalSegundos: clave2TotalSeconds,
                    sessionIds: filter.sessionIds.length,
                    filtro: filter.dateFrom && filter.dateToExclusive ? {
                        dateFrom: filter.dateFrom.toISOString(),
                        dateToExclusive: filter.dateToExclusive.toISOString()
                    } : 'sin filtro de fecha'
                });

                return segments;
            } else {
                // Consulta sin filtro de fecha
                const rawSegments = await prismaClient.$queryRaw<Array<{
                    sessionId: string;
                    clave: number;
                    startTime: Date;
                    endTime: Date | null;
                    vehicleId: string;
                }>>(Prisma.sql`
                    SELECT 
                        oss."sessionId",
                        oss.clave,
                        oss."startTime",
                        oss."endTime",
                        s."vehicleId"
                    FROM operational_state_segments oss
                    INNER JOIN "Session" s ON s.id = oss."sessionId"
                    WHERE oss."sessionId"::text = ANY(${filter.sessionIds}::text[])
                    ORDER BY oss."startTime" ASC
                `);

                // Mapear a la estructura esperada
                return rawSegments.map(seg => ({
                    sessionId: seg.sessionId,
                    clave: seg.clave,
                    startTime: seg.startTime,
                    endTime: seg.endTime,
                    Session: seg.vehicleId ? { vehicleId: seg.vehicleId } : null
                }));
            }
        });
    }

    /**
     * Obtener segmentos operacionales para cálculo de emergencias (solo clave y startTime)
     * 
     * ✅ CORRECCIÓN: Maneja correctamente segmentos con endTime: null usando SQL raw
     */
    async fetchOperationalSegmentsForTransitions(filter: OperationalSegmentsFilter): Promise<Array<{
        clave: number;
        startTime: Date;
    }>> {
        return safePrismaOperation(async (prismaClient) => {
            if (!prismaClient.operationalStateSegment) {
                throw new Error('operationalStateSegment model is not available in Prisma client');
            }

            if (filter.dateFrom && filter.dateToExclusive) {
                // ✅ CORRECCIÓN: Usar Prisma.sql para consulta SQL segura con parámetros
                const rawSegments = await prismaClient.$queryRaw<Array<{
                    clave: number;
                    startTime: Date;
                }>>(Prisma.sql`
                    SELECT 
                        oss.clave,
                        oss."startTime"
                    FROM operational_state_segments oss
                    WHERE oss."sessionId"::text = ANY(${filter.sessionIds}::text[])
                    AND oss."startTime" < ${filter.dateToExclusive}
                    AND (oss."endTime" IS NULL OR oss."endTime" > ${filter.dateFrom})
                    ORDER BY oss."sessionId" ASC, oss."startTime" ASC
                `);

                return rawSegments;
            } else {
                // Consulta sin filtro de fecha
                const rawSegments = await prismaClient.$queryRaw<Array<{
                    clave: number;
                    startTime: Date;
                }>>(Prisma.sql`
                    SELECT 
                        oss.clave,
                        oss."startTime"
                    FROM operational_state_segments oss
                    WHERE oss."sessionId"::text = ANY(${filter.sessionIds}::text[])
                    ORDER BY oss."sessionId" ASC, oss."startTime" ASC
                `);

                return rawSegments;
            }
        });
    }

    /**
     * Obtener segmentos fuera de parque (claves 2, 3, 5) para cálculo de rotativo
     */
    async fetchSegmentsOutsidePark(sessionIds: string[]): Promise<Array<{
        sessionId: string;
        startTime: Date;
        endTime: Date | null;
    }>> {
        return safePrismaOperation(async (prismaClient) => {
            return prismaClient.operationalStateSegment.findMany({
                where: {
                    sessionId: { in: sessionIds },
                    clave: { in: [2, 3, 5] }
                },
                select: {
                    sessionId: true,
                    startTime: true,
                    endTime: true
                }
            });
        });
    }

    /**
     * Obtener muestras rotativo
     */
    async fetchRotativoMeasurements(sessionIds: string[]): Promise<Array<{
        sessionId: string;
        state: string;
        timestamp: Date;
    }>> {
        return withPrismaReconnect(() => prisma.rotativoMeasurement.findMany({
            where: { sessionId: { in: sessionIds } },
            orderBy: { timestamp: 'asc' },
            select: {
                sessionId: true,
                state: true,
                timestamp: true
            }
        }));
    }

    /**
     * Obtener puntos GPS
     */
    async fetchGpsPoints(params: {
        sessionIds: string[];
        organizationId: string;
        dateFrom?: Date;
        dateToExclusive?: Date;
    }): Promise<Array<{
        sessionId: string;
        timestamp: Date;
        latitude: number;
        longitude: number;
        speed: number | null;
        satellites: number | null;
    }>> {
        const where: {
            sessionId: { in: string[] };
            Session: { organizationId: string };
            timestamp?: { gte: Date; lt: Date };
        } = {
            sessionId: { in: params.sessionIds },
            Session: { organizationId: params.organizationId }
        };

        if (params.dateFrom && params.dateToExclusive) {
            where.timestamp = {
                gte: params.dateFrom,
                lt: params.dateToExclusive
            };
        }

        return withPrismaReconnect(() => prisma.gpsMeasurement.findMany({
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
            ]
        }));
    }

    /**
     * Obtener TODOS los eventos de estabilidad (sin deduplicar) para conteos exactos
     */
    async fetchStabilityEventsForCounts(filter: StabilityEventsFilter): Promise<Array<{
        session_id: string;
        bucket: Date;
        type: string | null;
        severity: string | null;
        raw_si: number | null;
        vehicle_identifier: string | null;
        vehicle_name: string | null;
        session_start: Date | null;
    }>> {
        const eventFilters: Prisma.Sql[] = [Prisma.sql`s."organizationId" = ${filter.organizationId}`];

        if (filter.dateFrom && filter.dateToExclusive) {
            eventFilters.push(Prisma.sql`se."timestamp" >= ${filter.dateFrom}`);
            eventFilters.push(Prisma.sql`se."timestamp" < ${filter.dateToExclusive}`);
        }

        if (filter.vehicleIds && filter.vehicleIds.length > 0) {
            const vehicleList = Prisma.join(filter.vehicleIds.map(id => Prisma.sql`${id}`), ', ');
            eventFilters.push(Prisma.sql`s."vehicleId" = ANY(ARRAY[${vehicleList}]::text[])`);
        }

        // ✅ CORRECCIÓN: Si hay filtros de fecha, NO filtrar por sessionIds
        // porque las sesiones pueden haber empezado antes del rango pero tener eventos dentro del rango
        // Solo usar sessionIds si NO hay filtros de fecha (para evitar eventos de sesiones fuera del rango)
        if (filter.sessionIds && filter.sessionIds.length > 0 && !filter.dateFrom && !filter.dateToExclusive) {
            const sessionList = Prisma.join(filter.sessionIds.map(id => Prisma.sql`${id}`), ', ');
            eventFilters.push(Prisma.sql`se."session_id" = ANY(ARRAY[${sessionList}]::text[])`);
        }

        const whereClauseSql = eventFilters.length > 0
            ? Prisma.join(eventFilters, ' AND ')
            : Prisma.sql`TRUE`;

        const eventsQuery = Prisma.sql`
            SELECT
                se."session_id",
                se."timestamp" AS bucket,
                se.type,
                se.severity,
                s."vehicleId",
                s."startTime" AS session_start,
                COALESCE(
                    NULLIF(se.details->>'si', '')::numeric,
                    NULLIF(se.details#>>'{valores,si}', '')::numeric
                ) AS raw_si,
                v.identifier AS vehicle_identifier,
                v.name AS vehicle_name,
                se.details->>'si' AS si_direct,
                se.details#>>'{valores,si}' AS si_valores
            FROM stability_events se
            JOIN "Session" s ON se."session_id" = s.id
            JOIN "Vehicle" v ON v.id = s."vehicleId"
            WHERE ${whereClauseSql}
            ORDER BY se."timestamp" DESC
        `;

        return prisma.$queryRaw(eventsQuery);
    }

    /**
     * Obtener eventos de estabilidad deduplicados (para listado detallado)
     */
    async fetchStabilityEventsDedup(filter: StabilityEventsFilter): Promise<Array<{
        session_id: string;
        bucket: Date;
        type: string | null;
        severity: string | null;
        raw_si: number | null;
        vehicle_identifier: string | null;
        vehicle_name: string | null;
        session_start: Date | null;
    }>> {
        const eventFilters: Prisma.Sql[] = [Prisma.sql`s."organizationId" = ${filter.organizationId}`];

        if (filter.dateFrom && filter.dateToExclusive) {
            eventFilters.push(Prisma.sql`se."timestamp" >= ${filter.dateFrom}`);
            eventFilters.push(Prisma.sql`se."timestamp" < ${filter.dateToExclusive}`);
        }

        if (filter.vehicleIds && filter.vehicleIds.length > 0) {
            const vehicleList = Prisma.join(filter.vehicleIds.map(id => Prisma.sql`${id}`), ', ');
            eventFilters.push(Prisma.sql`s."vehicleId" = ANY(ARRAY[${vehicleList}]::text[])`);
        }

        // ✅ CORRECCIÓN: Si hay filtros de fecha, NO filtrar por sessionIds
        // porque las sesiones pueden haber empezado antes del rango pero tener eventos dentro del rango
        // Solo usar sessionIds si NO hay filtros de fecha (para evitar eventos de sesiones fuera del rango)
        if (filter.sessionIds && filter.sessionIds.length > 0 && !filter.dateFrom && !filter.dateToExclusive) {
            const sessionList = Prisma.join(filter.sessionIds.map(id => Prisma.sql`${id}`), ', ');
            eventFilters.push(Prisma.sql`se."session_id" = ANY(ARRAY[${sessionList}]::text[])`);
        }

        const whereClauseSql = eventFilters.length > 0
            ? Prisma.join(eventFilters, ' AND ')
            : Prisma.sql`TRUE`;

        const dedupQuery = Prisma.sql`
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
                WHERE ${whereClauseSql}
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

        return prisma.$queryRaw(dedupQuery);
    }

    /**
     * Agregar SI promedio
     */
    async aggregateSI(sessionIds: string[]): Promise<{
        _avg: { si: number | null };
        _count: { si: number };
    }> {
        return withPrismaReconnect(() => prisma.stabilityMeasurement.aggregate({
            where: { sessionId: { in: sessionIds } },
            _avg: { si: true },
            _count: { si: true }
        }));
    }

    /**
     * Obtener conteos de mediciones por sesión (optimizado con groupBy, sin N+1)
     */
    async fetchMeasurementCountsBySession(sessionIds: string[]): Promise<Map<string, {
        gpsCount: number;
        stabilityCount: number;
        rotativoCount: number;
    }>> {
        const [gpsCounts, stabilityCounts, rotativoCounts] = await Promise.all([
            withPrismaReconnect(() => prisma.gpsMeasurement.groupBy({
                by: ['sessionId'],
                where: { sessionId: { in: sessionIds } },
                _count: { _all: true }
            })),
            withPrismaReconnect(() => prisma.stabilityMeasurement.groupBy({
                by: ['sessionId'],
                where: { sessionId: { in: sessionIds } },
                _count: { _all: true }
            })),
            withPrismaReconnect(() => prisma.rotativoMeasurement.groupBy({
                by: ['sessionId'],
                where: { sessionId: { in: sessionIds } },
                _count: { _all: true }
            }))
        ]);

        const result = new Map<string, { gpsCount: number; stabilityCount: number; rotativoCount: number }>();

        // Inicializar todas las sesiones con 0
        for (const sessionId of sessionIds) {
            result.set(sessionId, { gpsCount: 0, stabilityCount: 0, rotativoCount: 0 });
        }

        // Merge GPS counts
        for (const row of gpsCounts) {
            const existing = result.get(row.sessionId) || { gpsCount: 0, stabilityCount: 0, rotativoCount: 0 };
            existing.gpsCount = row._count._all;
            result.set(row.sessionId, existing);
        }

        // Merge Stability counts
        for (const row of stabilityCounts) {
            const existing = result.get(row.sessionId) || { gpsCount: 0, stabilityCount: 0, rotativoCount: 0 };
            existing.stabilityCount = row._count._all;
            result.set(row.sessionId, existing);
        }

        // Merge Rotativo counts
        for (const row of rotativoCounts) {
            const existing = result.get(row.sessionId) || { gpsCount: 0, stabilityCount: 0, rotativoCount: 0 };
            existing.rotativoCount = row._count._all;
            result.set(row.sessionId, existing);
        }

        return result;
    }

    /**
     * Obtener conteos de segmentos por clave (para /states)
     */
    async fetchSegmentCountsByClave(sessionIds: string[]): Promise<Map<number, number>> {
        const segmentCounts = await safePrismaOperation(async (prismaClient) => {
            return prismaClient.operationalStateSegment.groupBy({
                by: ['clave'],
                where: { sessionId: { in: sessionIds } },
                _count: { _all: true }
            });
        });

        const result = new Map<number, number>();
        for (const row of segmentCounts) {
            result.set(row.clave, row._count._all);
        }
        return result;
    }

    /**
     * Obtener KPIs precomputados
     */
    async fetchPrecomputedKPIs(params: {
        organizationId: string;
        vehicleIds?: string[];
        dateFrom: Date;
        dateToExclusive: Date;
    }): Promise<Array<{
        vehicleId: string;
        date: Date;
        tiempoEnParque: number | null;
        tiempoEnTaller: number | null;
        tiempoFueraParqueConRotativo: number | null;
        tiempoFueraParqueSinRotativo: number | null;
        tiempoEnParqueConRotativo: number | null;
        tiempoEnTallerConRotativo: number | null;
        clave2Minutes: number | null;
        clave5Minutes: number | null;
        timeInWorkshop: number | null;
        outOfParkMinutes: number | null;
        distanciaRecorrida: number | null;
        tiempoEnMovimiento: number | null;
        totalTiempo: number | null;
        eventosCriticos: number | null;
        eventosPeligrosos: number | null;
        eventosModerados: number | null;
        eventosLeves: number | null;
    }>> {
        const vehicleFilter = params.vehicleIds && params.vehicleIds.length > 0
            ? Array.from(new Set(params.vehicleIds))
            : undefined;

        return withPrismaReconnect(async () => {
            const rows = await prisma.advancedVehicleKPI.findMany({
                where: {
                    organizationId: params.organizationId,
                    date: {
                        gte: params.dateFrom,
                        lt: params.dateToExclusive
                    },
                    ...(vehicleFilter ? { vehicleId: { in: vehicleFilter } } : {}),
                    isValid: true
                },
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
            });
            return rows.map((r) => ({
                ...r,
                distanciaRecorrida: r.distanciaRecorrida ? Number(r.distanciaRecorrida) : 0
            }));
        });
    }
}

export const kpisRepository = new KPIsRepository();

