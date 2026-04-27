import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { haversineDistance } from '../utils/geo';
import { parseDateRangeForFilter } from '../utils/dateFormatters';
import { classifySeverityFromSILower, normalizeSeverityLower } from '../utils/severity';

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function normalizeVehicleIdsParam(raw: unknown): string[] | undefined {
    if (!raw) return undefined;
    const asArray = Array.isArray(raw) ? raw : [raw];
    const normalized = asArray
        .flatMap(value => value?.toString().split(',') ?? [])
        .map(id => id.trim())
        .filter(id => id && id.toLowerCase() !== 'all' && id.toLowerCase() !== 'undefined' && id.toLowerCase() !== 'null');
    const unique = Array.from(new Set(normalized));
    return unique.length > 0 ? unique : undefined;
}

export function mapSeverityFilter(filter?: string): string | undefined {
    if (!filter || filter === 'all') return undefined;
    const normalized = filter.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    if (normalized.startsWith('grav') || normalized.startsWith('crit')) return 'CRÍTICA';
    if (normalized.startsWith('mod')) return 'MODERADA';
    if (normalized.startsWith('lev')) return 'LEVE';
    return filter.toUpperCase();
}

export function buildHotspotCacheKey(
    type: 'critical' | 'ranking' | 'summary',
    params: {
        organizationId: string;
        from?: string;
        to?: string;
        severity?: string;
        rotativo?: string;
        vehicleIds?: string[];
        clusterRadius?: number;
        minFrequency?: number;
        mode?: string;
        limit?: number;
        turnDirection?: string;
        eventType?: string;
    }
): string {
    const sortedVehicles = params.vehicleIds ? [...params.vehicleIds].sort().join(',') : 'all-vehicles';
    const parts = [
        type,
        params.organizationId,
        params.from ?? 'no-from',
        params.to ?? 'no-to',
        sortedVehicles,
        params.severity ?? 'all',
        params.rotativo ?? 'all',
        params.clusterRadius !== undefined ? `r:${params.clusterRadius}` : 'r:default',
        params.minFrequency !== undefined ? `f:${params.minFrequency}` : 'f:default',
        params.mode ?? 'cluster',
        params.limit !== undefined ? `l:${params.limit}` : 'l:default',
        params.turnDirection ?? 'dir:all',
        params.eventType ?? 'type:all'
    ];
    return parts.join('|');
}

/** @deprecated Use haversineDistance from src/utils/geo.ts */
function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    return haversineDistance(lat1, lon1, lat2, lon2);
}

// ─── Clustering filters type ─────────────────────────────────────────────────

export interface HotspotFilters {
    from?: string;
    to?: string;
    vehicleIds?: string[];
    severity?: string;
    rotativo?: string;
    turnDirection?: string;
    eventType?: string;
}

// ─── Service ─────────────────────────────────────────────────────────────────

export class HotspotClusteringService {
    /**
     * FASE 2: Clustering nativo PostGIS con ST_ClusterDBSCAN
     * Reemplaza clustering O(n²) JavaScript con query eficiente en DB
     * Beneficio: O(n log n) performance, cálculo en PostgreSQL
     */
    async clusterEventsPostGIS(
        organizationId: string,
        radiusMeters: number = 20,
        minFrequency: number = 1,
        timeWindowSeconds: number = 10,
        filters: HotspotFilters = {}
    ): Promise<unknown[]> {
        const { from, to, vehicleIds, severity, rotativo, turnDirection, eventType } = filters;

        const fromNorm = from || to;
        const toNorm = to || from;
        const { dateFrom, dateToExclusive } = parseDateRangeForFilter(fromNorm, toNorm);
        const severityValue = mapSeverityFilter(severity);

        const conditions: Prisma.Sql[] = [
            Prisma.sql`(se.geog IS NOT NULL OR (se.lat != 0 AND se.lon != 0 AND se.lat IS NOT NULL AND se.lon IS NOT NULL))`,
            Prisma.sql`s."organizationId" = ${organizationId}`
        ];
        if (dateFrom) {
            conditions.push(Prisma.sql`se.timestamp >= ${dateFrom}`);
        }
        if (dateToExclusive) {
            conditions.push(Prisma.sql`se.timestamp < ${dateToExclusive}`);
        }
        if (vehicleIds && vehicleIds.length > 0) {
            const uniqueVehicleIds = Array.from(new Set(vehicleIds.filter(Boolean)));
            if (uniqueVehicleIds.length > 0) {
                const vehicleList = uniqueVehicleIds.map(id => Prisma.sql`${id}`);
                conditions.push(Prisma.sql`s."vehicleId" = ANY(ARRAY[${Prisma.join(vehicleList, ', ')}]::text[])`);
            }
        }
        if (severityValue) {
            conditions.push(Prisma.sql`UPPER(se.severity) = ${severityValue}`);
        }
        if (rotativo && rotativo !== 'all') {
            const rotativoValue = rotativo === 'on' ? 1 : 0;
            conditions.push(Prisma.sql`COALESCE(se."rotativoState", 0) = ${rotativoValue}`);
        }
        if (turnDirection &&
            turnDirection !== 'all' &&
            typeof turnDirection === 'string' &&
            turnDirection.trim().length > 0 &&
            turnDirection.trim() !== 'undefined' &&
            turnDirection.trim() !== 'null') {
            const safeValue = turnDirection.trim();
            conditions.push(Prisma.sql`se.turn_direction = ${safeValue}`);
        }
        if (eventType &&
            eventType !== 'all' &&
            typeof eventType === 'string' &&
            eventType.trim().length > 0 &&
            eventType.trim() !== 'undefined' &&
            eventType.trim() !== 'null') {
            const eventTypeValue = eventType.trim();
            const likePattern = `%${eventTypeValue}%`;
            conditions.push(Prisma.sql`se.type LIKE ${likePattern}`);
        }

        const safeRadiusMeters = Math.max(5, Math.min(2000, Number.isFinite(radiusMeters) ? radiusMeters : 30));
        const safeMinPoints = Math.max(1, Number.isFinite(minFrequency) ? Math.floor(minFrequency) : 1);
        const eventSampleLimit = 100;
        const clusterReturnLimit = 500;

        logger.debug('🔍 Ejecutando query PostGIS clusterEventsPostGIS', {
            radiusMeters: safeRadiusMeters,
            minPoints: safeMinPoints,
            eventSampleLimit,
            clusterReturnLimit
        });

        let clusteredEvents;
        try {
            const whereClause = Prisma.join(conditions, ' AND ');

            try {
                const countConditions: Prisma.Sql[] = [
                    Prisma.sql`(se.geog IS NOT NULL OR (se.lat != 0 AND se.lon != 0 AND se.lat IS NOT NULL AND se.lon IS NOT NULL))`,
                    Prisma.sql`s."organizationId" = ${organizationId}`
                ];
                if (dateFrom) {
                    countConditions.push(Prisma.sql`se.timestamp >= ${dateFrom}`);
                }
                if (dateToExclusive) {
                    countConditions.push(Prisma.sql`se.timestamp < ${dateToExclusive}`);
                }
                if (vehicleIds && vehicleIds.length > 0) {
                    const uniqueVehicleIds = Array.from(new Set(vehicleIds.filter(Boolean)));
                    if (uniqueVehicleIds.length > 0) {
                        const validVehicleIds = uniqueVehicleIds.filter(id =>
                            id && typeof id === 'string' && id.trim().length > 0
                        );
                        if (validVehicleIds.length > 0) {
                            const vehicleList = validVehicleIds.map(id => {
                                const safeId = String(id).trim();
                                return Prisma.sql`${safeId}`;
                            });
                            countConditions.push(Prisma.sql`s."vehicleId" = ANY(ARRAY[${Prisma.join(vehicleList, ', ')}]::text[])`);
                        } else {
                            logger.warn('⚠️ [DEBUG clusterEventsPostGIS] No hay vehicleIds válidos después de filtrar');
                        }
                    }
                }
                if (severityValue) {
                    countConditions.push(Prisma.sql`UPPER(se.severity) = ${severityValue}`);
                }
                if (rotativo && rotativo !== 'all') {
                    const rotativoValue = rotativo === 'on' ? 1 : 0;
                    countConditions.push(Prisma.sql`COALESCE(se."rotativoState", 0) = ${rotativoValue}`);
                }
                if (turnDirection &&
                    turnDirection !== 'all' &&
                    typeof turnDirection === 'string' &&
                    turnDirection.trim().length > 0 &&
                    turnDirection.trim() !== 'undefined' &&
                    turnDirection.trim() !== 'null') {
                    const safeValue = turnDirection.trim();
                    countConditions.push(Prisma.sql`se.turn_direction = ${safeValue}`);
                }
                if (eventType &&
                    eventType !== 'all' &&
                    typeof eventType === 'string' &&
                    eventType.trim().length > 0 &&
                    eventType.trim() !== 'undefined' &&
                    eventType.trim() !== 'null') {
                    const eventTypeValue = eventType.trim();
                    const likePattern = `%${eventTypeValue}%`;
                    countConditions.push(Prisma.sql`se.type LIKE ${likePattern}`);
                }

                const countWhereClause = Prisma.join(countConditions, ' AND ');

                const eventCount = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
                    SELECT COUNT(*)::bigint as count
                    FROM stability_events se
                    JOIN "Session" s ON se."session_id" = s.id
                    WHERE ${countWhereClause}
                `);

                const totalEventsInQuery = eventCount && eventCount.length > 0 ? Number(eventCount[0].count) : 0;

                logger.info('🔍 Eventos encontrados en clusterEventsPostGIS antes de clustering', {
                    totalEventsInQuery,
                    filters: {
                        organizationId,
                        dateFrom: dateFrom?.toISOString(),
                        dateToExclusive: dateToExclusive?.toISOString(),
                        vehicleIds,
                        severity,
                        rotativo,
                        turnDirection,
                        eventType
                    },
                    clusteringParams: {
                        radiusMeters: safeRadiusMeters,
                        minPoints: safeMinPoints,
                        clusterReturnLimit,
                        eventSampleLimit
                    }
                });

                if (totalEventsInQuery === 0) {
                    try {
                        const totalEventsNoCoordsFilter = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
                            SELECT COUNT(*)::bigint as count
                            FROM stability_events se
                            JOIN "Session" s ON se."session_id" = s.id
                            WHERE s."organizationId" = ${organizationId}
                            ${dateFrom ? Prisma.sql`AND se.timestamp >= ${dateFrom}` : Prisma.empty}
                            ${dateToExclusive ? Prisma.sql`AND se.timestamp < ${dateToExclusive}` : Prisma.empty}
                            ${vehicleIds && vehicleIds.length > 0 ? (() => {
                                const vehicleList = vehicleIds.filter(Boolean).map(id => Prisma.sql`${id}`);
                                return Prisma.sql`AND s."vehicleId" = ANY(ARRAY[${Prisma.join(vehicleList, ', ')}]::text[])`;
                            })() : Prisma.empty}
                        `);

                        const totalEventsAny = totalEventsNoCoordsFilter && totalEventsNoCoordsFilter.length > 0
                            ? Number(totalEventsNoCoordsFilter[0].count)
                            : 0;

                        const eventsWithCoords = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
                            SELECT COUNT(*)::bigint as count
                            FROM stability_events se
                            JOIN "Session" s ON se."session_id" = s.id
                            WHERE s."organizationId" = ${organizationId}
                            AND (se.geog IS NOT NULL OR (se.lat != 0 AND se.lon != 0 AND se.lat IS NOT NULL AND se.lon IS NOT NULL))
                            ${dateFrom ? Prisma.sql`AND se.timestamp >= ${dateFrom}` : Prisma.empty}
                            ${dateToExclusive ? Prisma.sql`AND se.timestamp < ${dateToExclusive}` : Prisma.empty}
                            ${vehicleIds && vehicleIds.length > 0 ? (() => {
                                const vehicleList = vehicleIds.filter(Boolean).map(id => Prisma.sql`${id}`);
                                return Prisma.sql`AND s."vehicleId" = ANY(ARRAY[${Prisma.join(vehicleList, ', ')}]::text[])`;
                            })() : Prisma.empty}
                        `);

                        const totalWithCoords = eventsWithCoords && eventsWithCoords.length > 0
                            ? Number(eventsWithCoords[0].count)
                            : 0;

                        logger.warn('⚠️ No se encontraron eventos en clusterEventsPostGIS con los filtros aplicados', {
                            organizationId,
                            dateFrom: dateFrom?.toISOString(),
                            dateToExclusive: dateToExclusive?.toISOString(),
                            vehicleIds,
                            severity,
                            rotativo,
                            totalEventsAny,
                            totalEventsWithCoords: totalWithCoords,
                            eventsWithoutCoords: totalEventsAny - totalWithCoords,
                            diagnostic: totalEventsAny === 0
                                ? 'No hay eventos en la base de datos para este rango de fechas'
                                : totalWithCoords === 0
                                ? 'Hay eventos pero ninguno tiene coordenadas válidas (lat/lon != 0)'
                                : 'Los eventos tienen coordenadas pero no cumplen otros filtros (severity, rotativo, etc.)'
                        });
                    } catch (diagError) {
                        logger.error('Error en diagnóstico de eventos', { error: diagError });
                    }
                }
            } catch (countError) {
                logger.error('❌ Error contando eventos en clusterEventsPostGIS', {
                    error: countError instanceof Error ? countError.message : String(countError),
                    stack: countError instanceof Error ? countError.stack?.split('\n').slice(0, 5) : undefined
                });
            }

            logger.debug('🔍 [DEBUG clusterEventsPostGIS] Ejecutando query de clustering PostGIS', {
                whereConditionsCount: conditions.length,
                radiusMeters: safeRadiusMeters,
                minPoints: safeMinPoints,
                clusterReturnLimit,
                eventSampleLimit
            });

            clusteredEvents = await prisma.$queryRaw<unknown[]>(Prisma.sql`
            WITH event_data AS (
                SELECT
                    se.id,
                    se.lat,
                    se.lon,
                    se.geog,
                    CASE
                        WHEN se.geog IS NOT NULL THEN ST_Transform(se.geog::geometry, 3857)
                        WHEN se.lat != 0 AND se.lon != 0 AND se.lat IS NOT NULL AND se.lon IS NOT NULL
                        THEN ST_Transform(ST_SetSRID(ST_MakePoint(se.lon, se.lat), 4326)::geometry, 3857)
                        ELSE NULL
                    END as geom_3857,
                    se.timestamp,
                    se.type,
                    se.details,
                    se."rotativoState",
                    se.severity,
                    se.speed,
                    se.turn_direction as "turnDirection",
                    se.lateral_accel as "lateralAccel",
                    se.longitudinal_accel as "longitudinalAccel",
                    se.vertical_accel as "verticalAccel",
                    se.angular_velocity as "angularVelocity",
                    s."vehicleId",
                    v.name as "vehicleName",
                    v.identifier as "vehicleIdentifier"
                FROM stability_events se
                JOIN "Session" s ON se."session_id" = s.id
                JOIN "Vehicle" v ON s."vehicleId" = v.id
                WHERE ${whereClause}
            ),
            clustered AS (
                SELECT
                    *,
                    ST_ClusterDBSCAN(geom_3857, ${safeRadiusMeters}::float8, ${safeMinPoints}::int) OVER () as cluster_id
                FROM event_data
                WHERE geom_3857 IS NOT NULL
            )
            SELECT
                base.cluster_id,
                base.lat,
                base.lng,
                string_to_array(base.event_ids, ',') as event_ids,
                base.frequency,
                base.last_occurrence,
                CASE
                    WHEN base.vehicle_ids IS NOT NULL AND base.vehicle_ids != ''
                    THEN string_to_array(base.vehicle_ids, ',')
                    ELSE ARRAY[]::text[]
                END as vehicle_ids,
                COALESCE(event_details.vehicle_names, ARRAY[]::text[]) as vehicle_names,
                base.grave_count,
                base.moderada_count,
                base.leve_count,
                COALESCE(event_details.events_json, jsonb_build_array()) as event_list
            FROM (
                SELECT
                    cluster_id,
                    COALESCE(
                        ST_Y(ST_Transform(ST_Centroid(ST_Collect(geom_3857) FILTER (WHERE geom_3857 IS NOT NULL)), 4326))::numeric(10, 7),
                        AVG(lat) FILTER (WHERE lat IS NOT NULL AND lat != 0)::numeric(10, 7)
                    ) as lat,
                    COALESCE(
                        ST_X(ST_Transform(ST_Centroid(ST_Collect(geom_3857) FILTER (WHERE geom_3857 IS NOT NULL)), 4326))::numeric(10, 7),
                        AVG(lon) FILTER (WHERE lon IS NOT NULL AND lon != 0)::numeric(10, 7)
                    ) as lng,
                    string_agg(DISTINCT id::text, ',') as event_ids,
                    COUNT(DISTINCT id) as frequency,
                    MAX(timestamp) as last_occurrence,
                    string_agg(DISTINCT "vehicleId"::text, ',') FILTER (WHERE "vehicleId" IS NOT NULL) as vehicle_ids,
                    SUM(CASE WHEN UPPER(COALESCE(severity, '')) IN ('CRÍTICA', 'CRITICA', 'GRAVE', 'G') THEN 1 ELSE 0 END)::int as grave_count,
                    SUM(CASE WHEN UPPER(COALESCE(severity, '')) IN ('MODERADA', 'MODERADO', 'M') THEN 1 ELSE 0 END)::int as moderada_count,
                    SUM(CASE WHEN UPPER(COALESCE(severity, '')) IN ('LEVE', 'L') OR severity IS NULL OR severity = '' THEN 1 ELSE 0 END)::int as leve_count
                FROM clustered
                WHERE cluster_id IS NOT NULL
                GROUP BY cluster_id
                HAVING COUNT(DISTINCT id) >= ${safeMinPoints}::int
                ORDER BY frequency DESC, last_occurrence DESC
                LIMIT ${clusterReturnLimit}::int
            ) as base
            LEFT JOIN LATERAL (
                SELECT
                    COALESCE(
                        array_agg(DISTINCT COALESCE("vehicleName", "vehicleIdentifier", "vehicleId")),
                        ARRAY[]::text[]
                    ) as vehicle_names,
                    (
                        SELECT jsonb_agg(
                            jsonb_build_object(
                                'id', sub.id,
                                'lat', sub.lat,
                                'lng', sub.lon,
                                'timestamp', sub.timestamp,
                                'severity', sub.severity,
                                'type', sub.type,
                                'rotativoState', sub."rotativoState",
                                'vehicleId', sub."vehicleId",
                                'vehicleName', sub."vehicleName",
                                'speed', sub.speed,
                                'details', COALESCE(sub.details, jsonb_build_object()),
                                'turnDirection', sub."turnDirection",
                                'lateralAccel', sub."lateralAccel",
                                'longitudinalAccel', sub."longitudinalAccel",
                                'verticalAccel', sub."verticalAccel",
                                'angularVelocity', sub."angularVelocity"
                            )
                        )
                        FROM (
                            SELECT
                                id,
                                lat,
                                lon,
                                timestamp,
                                severity,
                                type,
                                "rotativoState",
                                "vehicleId",
                                "vehicleName",
                                "vehicleIdentifier",
                                speed,
                                details,
                                "turnDirection",
                                "lateralAccel",
                                "longitudinalAccel",
                                "verticalAccel",
                                "angularVelocity"
                            FROM clustered
                            WHERE cluster_id = base.cluster_id
                            ORDER BY timestamp DESC
                            LIMIT ${eventSampleLimit}::int
                        ) as sub
                    ) as events_json
                FROM clustered
                WHERE cluster_id = base.cluster_id
            ) as event_details ON TRUE
            `);

            logger.info('📊 Resultados de clusterEventsPostGIS query', {
                clustersReturned: Array.isArray(clusteredEvents) ? clusteredEvents.length : 0,
                clustersSample: Array.isArray(clusteredEvents) && clusteredEvents.length > 0 ? clusteredEvents.slice(0, 3).map(c => ({
                    cluster_id: (c as Record<string, unknown>).cluster_id,
                    frequency: (c as Record<string, unknown>).frequency,
                    eventCount: Array.isArray((c as Record<string, unknown>).event_ids) ? ((c as Record<string, unknown>).event_ids as unknown[]).length : 0,
                    lat: (c as Record<string, unknown>).lat,
                    lng: (c as Record<string, unknown>).lng
                })) : []
            });

        } catch (sqlError: unknown) {
            const sqlErr = sqlError instanceof Error ? sqlError : new Error(String(sqlError));
            logger.error('❌ ERROR SQL en clusterEventsPostGIS:', {
                message: sqlErr.message,
                code: (sqlError as Record<string, unknown>).code,
                stack: sqlErr.stack?.split('\n').slice(0, 5),
                organizationId,
                dateFrom: dateFrom?.toISOString(),
                dateToExclusive: dateToExclusive?.toISOString(),
                vehicleIdsCount: vehicleIds?.length || 0
            });
            throw sqlError;
        }

        // Transformar a formato esperado por el endpoint
        const processedClusters = (clusteredEvents as Record<string, unknown>[]).map((cluster, idx) => {
            let dominantSeverity: 'grave' | 'moderada' | 'leve' = 'leve';
            if ((cluster.grave_count as number) > 0) dominantSeverity = 'grave';
            else if ((cluster.moderada_count as number) > 0) dominantSeverity = 'moderada';

            const rawEventsList = (cluster.event_list || []) as Record<string, unknown>[];
            const processedEventsList = rawEventsList.map((event: Record<string, unknown>) => {
                let details: Record<string, unknown> = {};
                const rawDetails = event.details;
                if (typeof rawDetails === 'string') {
                    try {
                        details = JSON.parse(rawDetails) as Record<string, unknown>;
                    } catch (_e) {
                        details = {};
                    }
                } else if (rawDetails && typeof rawDetails === 'object') {
                    details = rawDetails as Record<string, unknown>;
                }

                const detailsValores = details.valores as Record<string, unknown> | undefined;
                const detailsCan = details.can as Record<string, unknown> | undefined;

                let eventSpeed = event.speed ?? null;
                if (!eventSpeed || eventSpeed === 0) {
                    if (details.velocity !== undefined && details.velocity !== null) {
                        const velocityVal = Number(details.velocity);
                        if (Number.isFinite(velocityVal) && velocityVal > 0) {
                            eventSpeed = velocityVal;
                        }
                    }
                    if ((!eventSpeed || eventSpeed === 0) && detailsValores?.velocity !== undefined && detailsValores?.velocity !== null) {
                        const velocityVal = Number(detailsValores.velocity);
                        if (Number.isFinite(velocityVal) && velocityVal > 0) {
                            eventSpeed = velocityVal;
                        }
                    }
                    if ((!eventSpeed || eventSpeed === 0) && detailsCan?.vehicleSpeed !== undefined && detailsCan?.vehicleSpeed !== null) {
                        const vehicleSpeedVal = Number(detailsCan.vehicleSpeed);
                        if (Number.isFinite(vehicleSpeedVal) && vehicleSpeedVal > 0) {
                            eventSpeed = vehicleSpeedVal;
                        }
                    }
                }

                if (eventSpeed && (eventSpeed as number) > 0 && (eventSpeed as number) < 100) {
                    eventSpeed = (eventSpeed as number) * 3.6;
                }

                if (idx === 0 && rawEventsList.indexOf(event) === 0) {
                    logger.debug('🔍 Procesando velocidad del evento', {
                        eventId: event.id,
                        speedDirect: event.speed,
                        speedExtracted: eventSpeed,
                        detailsType: typeof event.details,
                        detailsIsUndefined: event.details === undefined,
                        detailsIsNull: event.details === null,
                        detailsRaw: event.details,
                        detailsParsed: details,
                        detailsVelocity: details?.velocity,
                        detallesValoresVelocity: detailsValores?.velocity,
                        detailsCanVehicleSpeed: detailsCan?.vehicleSpeed
                    });
                }

                return {
                    ...event,
                    severity: normalizeSeverityLower(event.severity as string),
                    speed: eventSpeed && (eventSpeed as number) > 0 ? eventSpeed : null,
                    details: details
                };
            });

            let temporalFrequency = 1;
            let groupedEvents: Record<string, unknown>[] = [];

            if (processedEventsList.length > 0 && timeWindowSeconds > 0) {
                const sortedEvents = [...(processedEventsList as Record<string, unknown>[])].sort((a, b) => {
                    const timeA = new Date((a.timestamp as string | Date | undefined) || (a.last_occurrence as string | Date | undefined) || 0).getTime();
                    const timeB = new Date((b.timestamp as string | Date | undefined) || (b.last_occurrence as string | Date | undefined) || 0).getTime();
                    return timeA - timeB;
                });

                const temporalWindows: Record<string, unknown>[][] = [];
                let currentWindow: Record<string, unknown>[] = [];
                let windowStart: number | null = null;

                for (const event of sortedEvents) {
                    const eventTime = new Date((event.timestamp as string | Date | undefined) || (event.last_occurrence as string | Date | undefined) || 0).getTime();

                    if (windowStart === null) {
                        windowStart = eventTime;
                        currentWindow = [event];
                    } else {
                        const timeDiff = (eventTime - windowStart) / 1000;
                        if (timeDiff <= timeWindowSeconds) {
                            currentWindow.push(event);
                        } else {
                            if (currentWindow.length > 0) {
                                temporalWindows.push(currentWindow);
                            }
                            currentWindow = [event];
                            windowStart = eventTime;
                        }
                    }
                }
                if (currentWindow.length > 0) {
                    temporalWindows.push(currentWindow);
                }

                const severityPriority: Record<string, number> = { grave: 3, moderada: 2, leve: 1 };

                groupedEvents = temporalWindows.map(window => {
                    let representativeEvent = window[0];
                    const repSeverity = normalizeSeverityLower(representativeEvent.severity as string);
                    let maxPriority = severityPriority[repSeverity] || 1;

                    for (const event of window) {
                        const eventSeverity = normalizeSeverityLower(event.severity as string);
                        const priority = severityPriority[eventSeverity] || 1;
                        if (priority > maxPriority) {
                            maxPriority = priority;
                            representativeEvent = event;
                        } else if (priority === maxPriority && event.severity === representativeEvent.severity) {
                            continue;
                        }
                    }

                    if (window.length > 1) {
                        representativeEvent = {
                            ...representativeEvent,
                            _groupedCount: window.length,
                            _groupedEvents: window.map(e => e.id || e.timestamp).filter(Boolean)
                        };
                    }

                    return representativeEvent;
                });

                temporalFrequency = temporalWindows.length;

                if (groupedEvents.length === 0 && processedEventsList.length > 0) {
                    logger.warn('Agrupación temporal resultó en 0 eventos, usando eventos originales', {
                        clusterId: cluster.cluster_id,
                        eventsCount: processedEventsList.length,
                        temporalWindows: temporalWindows.length
                    });
                    groupedEvents = processedEventsList as Record<string, unknown>[];
                    temporalFrequency = processedEventsList.length;
                }
            } else {
                groupedEvents = processedEventsList;
                temporalFrequency = parseInt(String(cluster.frequency)) || processedEventsList.length || 1;
            }

            const originalFrequency = parseInt(String(cluster.frequency)) || processedEventsList.length || 1;

            const latRaw = cluster.lat;
            const lngRaw = cluster.lng;
            const latNum = latRaw != null ? parseFloat(String(latRaw)) : NaN;
            const lngNum = lngRaw != null ? parseFloat(String(lngRaw)) : NaN;

            let finalLat = latNum;
            let finalLng = lngNum;

            if (!Number.isFinite(finalLat) || !Number.isFinite(finalLng)) {
                const firstValidEvent = groupedEvents.find((e: Record<string, unknown>) =>
                    e.lat != null && e.lng != null &&
                    Number.isFinite(Number(e.lat)) && Number.isFinite(Number(e.lng))
                );

                if (firstValidEvent) {
                    finalLat = Number(firstValidEvent.lat);
                    finalLng = Number(firstValidEvent.lng);
                    logger.warn(`⚠️ Cluster ${cluster.cluster_id} sin coordenadas válidas, usando primer evento como fallback`, {
                        clusterId: cluster.cluster_id,
                        originalLat: latRaw,
                        originalLng: lngRaw,
                        fallbackLat: finalLat,
                        fallbackLng: finalLng
                    });
                } else {
                    logger.error(`❌ Cluster ${cluster.cluster_id} sin coordenadas válidas y sin eventos con coordenadas`, {
                        clusterId: cluster.cluster_id,
                        eventsCount: groupedEvents.length,
                        firstEvent: groupedEvents[0]
                    });
                    finalLat = 40.4168;
                    finalLng = -3.7038;
                }
            }

            return {
                id: `postgis_cluster_${cluster.cluster_id || idx}`,
                lat: finalLat,
                lng: finalLng,
                location: `${finalLat.toFixed(4)}, ${finalLng.toFixed(4)}`,
                events: groupedEvents,
                severity_counts: {
                    grave: cluster.grave_count || 0,
                    moderada: cluster.moderada_count || 0,
                    leve: cluster.leve_count || 0
                },
                frequency: originalFrequency,
                temporalFrequency: temporalFrequency,
                vehicleIds: cluster.vehicle_ids || [],
                lastOccurrence: cluster.last_occurrence,
                dominantSeverity
            };
        });

        return processedClusters;
    }

    /**
     * JS O(n²) fallback clustering engine
     */
    clusterEvents(events: unknown[], radiusMeters: number = 20, timeWindowSeconds: number = 10): unknown[] {
        const normalizedEvents = events
            .map(event => {
                const ev = event as Record<string, unknown>;
                const lat = Number(ev.lat ?? ev.latitude);
                const lng = Number(ev.lng ?? ev.lon ?? ev.longitude);
                if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
                    return null;
                }
                return {
                    lat,
                    lng,
                    data: event
                };
            })
            .filter((value): value is { lat: number; lng: number; data: Record<string, unknown> } => value !== null);

        if (normalizedEvents.length === 0) {
            return [];
        }

        const cellSizeDegrees = Math.max(radiusMeters / 111_320, 0.0001);
        const neighborOffsets = [-1, 0, 1];
        const grid = new Map<string, number[]>();

        normalizedEvents.forEach((entry, index) => {
            const cellLat = Math.floor(entry.lat / cellSizeDegrees);
            const cellLng = Math.floor(entry.lng / cellSizeDegrees);
            const key = `${cellLat}:${cellLng}`;
            if (!grid.has(key)) {
                grid.set(key, []);
            }
            grid.get(key)!.push(index);
        });

        const visited = new Uint8Array(normalizedEvents.length);
        const clusters: Record<string, unknown>[] = [];

        const normalizeSeverity = (value: unknown): string => {
            const normalized = (value ?? 'leve').toString().toLowerCase();
            if (normalized.includes('grave') || normalized.includes('criti')) {
                return 'grave';
            }
            if (normalized.includes('moder')) {
                return 'moderada';
            }
            return 'leve';
        };

        for (let i = 0; i < normalizedEvents.length; i++) {
            if (visited[i]) continue;

            const stack: number[] = [i];
            const clusterIndices: number[] = [];
            visited[i] = 1;

            while (stack.length > 0) {
                const currentIndex = stack.pop()!;
                const current = normalizedEvents[currentIndex];
                clusterIndices.push(currentIndex);

                const cellLat = Math.floor(current.lat / cellSizeDegrees);
                const cellLng = Math.floor(current.lng / cellSizeDegrees);

                for (const deltaLat of neighborOffsets) {
                    for (const deltaLng of neighborOffsets) {
                        const neighborKey = `${cellLat + deltaLat}:${cellLng + deltaLng}`;
                        const neighborIndices = grid.get(neighborKey);
                        if (!neighborIndices) continue;

                        for (const neighborIndex of neighborIndices) {
                            if (visited[neighborIndex]) continue;
                            const neighbor = normalizedEvents[neighborIndex];
                            const distance = haversineDistanceMeters(
                                current.lat,
                                current.lng,
                                neighbor.lat,
                                neighbor.lng
                            );
                            if (distance <= radiusMeters) {
                                visited[neighborIndex] = 1;
                                stack.push(neighborIndex);
                            }
                        }
                    }
                }
            }

            if (clusterIndices.length === 0) continue;

            const processedEventsList = clusterIndices.map(idx => normalizedEvents[idx].data);
            const severityCounts = { grave: 0, moderada: 0, leve: 0 };
            const vehicleIdsSet = new Set<string>();
            let lastOccurrence: string | Date | undefined;
            let sumLat = 0;
            let sumLng = 0;

            clusterIndices.forEach(idx => {
                const entry = normalizedEvents[idx];
                const event = entry.data;
                sumLat += entry.lat;
                sumLng += entry.lng;

                const severity = normalizeSeverity(event.severity as string) as 'grave' | 'moderada' | 'leve';
                severityCounts[severity] += 1;

                if (event.vehicleId) {
                    vehicleIdsSet.add(event.vehicleId as string);
                }

                if (event.timestamp) {
                    const timestamp = new Date(event.timestamp as string | number).toISOString();
                    if (!lastOccurrence || new Date(timestamp).getTime() > new Date(lastOccurrence).getTime()) {
                        lastOccurrence = timestamp;
                    }
                }
            });

            let dominantSeverity: 'grave' | 'moderada' | 'leve' = 'leve';
            if (severityCounts.grave > 0) {
                dominantSeverity = 'grave';
            } else if (severityCounts.moderada > 0) {
                dominantSeverity = 'moderada';
            }

            const centroidLat = sumLat / clusterIndices.length;
            const centroidLng = sumLng / clusterIndices.length;

            let temporalFrequency = 1;
            let groupedEvents: Record<string, unknown>[] = [];

            if (processedEventsList.length > 0 && timeWindowSeconds > 0) {
                const sortedEvents = [...processedEventsList].sort((a, b) => {
                    const timeA = new Date((a.timestamp || a.last_occurrence || 0) as string | number).getTime();
                    const timeB = new Date((b.timestamp || b.last_occurrence || 0) as string | number).getTime();
                    return timeA - timeB;
                });

                const temporalWindows: Record<string, unknown>[][] = [];
                let currentWindow: Record<string, unknown>[] = [];
                let windowStart: number | null = null;

                for (const event of sortedEvents) {
                    const eventTime = new Date((event.timestamp || event.last_occurrence || 0) as string | number).getTime();

                    if (windowStart === null) {
                        windowStart = eventTime;
                        currentWindow = [event];
                    } else {
                        const timeDiff = (eventTime - windowStart) / 1000;
                        if (timeDiff <= timeWindowSeconds) {
                            currentWindow.push(event);
                        } else {
                            if (currentWindow.length > 0) {
                                temporalWindows.push(currentWindow);
                            }
                            currentWindow = [event];
                            windowStart = eventTime;
                        }
                    }
                }
                if (currentWindow.length > 0) {
                    temporalWindows.push(currentWindow);
                }

                const severityPriority: Record<string, number> = { grave: 3, moderada: 2, leve: 1 };

                groupedEvents = temporalWindows.map(window => {
                    let representativeEvent = window[0];
                    const repSeverity = normalizeSeverityLower(representativeEvent.severity as string);
                    let maxPriority = severityPriority[repSeverity] || 1;

                    for (const event of window) {
                        const eventSeverity = normalizeSeverityLower(event.severity as string);
                        const priority = severityPriority[eventSeverity] || 1;
                        if (priority > maxPriority) {
                            maxPriority = priority;
                            representativeEvent = event;
                        } else if (priority === maxPriority && event.severity === representativeEvent.severity) {
                            continue;
                        }
                    }

                    if (window.length > 1) {
                        representativeEvent = {
                            ...representativeEvent,
                            _groupedCount: window.length,
                            _groupedEvents: window.map(e => e.id || e.timestamp).filter(Boolean)
                        };
                    }

                    return representativeEvent;
                });

                temporalFrequency = temporalWindows.length;

                if (groupedEvents.length === 0 && processedEventsList.length > 0) {
                    logger.warn('Agrupación temporal resultó en 0 eventos, usando eventos originales', {
                        clusterIndex: clusters.length,
                        eventsCount: processedEventsList.length,
                        temporalWindows: temporalWindows.length
                    });
                    groupedEvents = processedEventsList as Record<string, unknown>[];
                    temporalFrequency = processedEventsList.length;
                }
            } else {
                groupedEvents = processedEventsList as Record<string, unknown>[];
                temporalFrequency = processedEventsList.length;
            }

            const originalFrequency = processedEventsList.length;

            clusters.push({
                id: `cluster_${clusters.length}`,
                lat: centroidLat,
                lng: centroidLng,
                location: `${centroidLat.toFixed(4)}, ${centroidLng.toFixed(4)}`,
                events: groupedEvents,
                severity_counts: severityCounts,
                frequency: originalFrequency,
                temporalFrequency: temporalFrequency,
                vehicleIds: Array.from(vehicleIdsSet),
                lastOccurrence,
                dominantSeverity
            });
        }

        return clusters;
    }

    /**
     * DEPRECATED: Fallback clustering JavaScript (solo para eventos sin geog)
     * Se mantiene por compatibilidad hasta migración geography completa
     */
    clusterEventsFallback(events: unknown[], radiusMeters: number = 20, timeWindowSeconds: number = 10): unknown[] {
        return this.clusterEvents(events, radiusMeters, timeWindowSeconds);
    }

    /**
     * Classify event severity from SI for fallback event processing
     */
    classifyEventSeverity(si: number, rawSeverity?: string | null): string {
        return classifySeverityFromSILower(si, rawSeverity ?? undefined) ?? 'leve';
    }
}

export const hotspotClusteringService = new HotspotClusteringService();
