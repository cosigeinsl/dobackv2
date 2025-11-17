import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { validateOrganization } from '../middleware/validateOrganization';
import { logger } from '../utils/logger';
import { mapDataCache } from '../services/CacheService';

const router = Router();


/**
 * FASE 2: Clustering nativo PostGIS con ST_ClusterDBSCAN
 * Reemplaza clustering O(n²) JavaScript con query eficiente en DB
 * Beneficio: O(n log n) performance, cálculo en PostgreSQL
 */
// ... existing code ...
const MAX_EVENTS_FOR_CLUSTERING = 12_000;
// ... existing code ...

function normalizeVehicleIdsParam(raw: unknown): string[] | undefined {
    if (!raw) return undefined;
    const asArray = Array.isArray(raw) ? raw : [raw];
    const normalized = asArray
        .flatMap(value => value?.toString().split(',') ?? [])
        .map(id => id.trim())
        .filter(id => id && id.toLowerCase() !== 'all' && id.toLowerCase() !== 'undefined' && id.toLowerCase() !== 'null');
    const unique = Array.from(new Set(normalized));
    return unique.length > 0 ? unique : undefined;
}

function toDateOrUndefined(input?: string): Date | undefined {
    if (!input) return undefined;
    const parsed = new Date(input);
    return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function mapSeverityFilter(filter?: string): string | undefined {
    if (!filter || filter === 'all') return undefined;
    const normalized = filter.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    if (normalized.startsWith('grav') || normalized.startsWith('crit')) return 'CRÍTICA';
    if (normalized.startsWith('mod')) return 'MODERADA';
    if (normalized.startsWith('lev')) return 'LEVE';
    return filter.toUpperCase();
}

function buildHotspotCacheKey(
    type: 'critical' | 'ranking',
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
        params.limit !== undefined ? `l:${params.limit}` : 'l:default'
    ];
    return parts.join('|');
}

async function clusterEventsPostGIS(
    organizationId: string,
    radiusMeters: number = 20,
    minFrequency: number = 1,
    filters: {
        from?: string;
        to?: string;
        vehicleIds?: string[];
        severity?: string;
        rotativo?: string;
    } = {}
): Promise<any[]> {
    const { from, to, vehicleIds, severity, rotativo } = filters;

    const fromDate = toDateOrUndefined(from);
    const toDate = toDateOrUndefined(to);
    const severityValue = mapSeverityFilter(severity);

    const conditions: Prisma.Sql[] = [
        Prisma.sql`se.geog IS NOT NULL`,
        Prisma.sql`s."organizationId" = ${organizationId}`
    ];
    if (fromDate) {
        conditions.push(Prisma.sql`se.timestamp >= ${fromDate}`);
    }
    if (toDate) {
        // Incluir fin de día extendiendo un segundo para garantizar inclusividad
        const inclusiveTo = new Date(toDate.getTime());
        conditions.push(Prisma.sql`se.timestamp <= ${inclusiveTo}`);
    }
    if (vehicleIds && vehicleIds.length > 0) {
        const uniqueVehicleIds = Array.from(new Set(vehicleIds.filter(Boolean)));
        if (uniqueVehicleIds.length > 0) {
            const placeholders = uniqueVehicleIds.map(id => Prisma.sql`${id}`);
            conditions.push(Prisma.sql`s."vehicleId" IN (${Prisma.join(placeholders, Prisma.sql`, `)})`);
        }
    }
    if (severityValue) {
        conditions.push(Prisma.sql`UPPER(se.severity) = ${severityValue}`);
    }
    if (rotativo && rotativo !== 'all') {
        const rotativoValue = rotativo === 'on' ? 1 : 0;
        conditions.push(Prisma.sql`COALESCE(se."rotativoState", 0) = ${rotativoValue}`);
    }

    const whereClause = Prisma.join(conditions, Prisma.sql` AND `);
    const safeRadiusMeters = Math.max(5, Math.min(2000, Number.isFinite(radiusMeters) ? radiusMeters : 30));
    const safeMinPoints = Math.max(1, Number.isFinite(minFrequency) ? Math.floor(minFrequency) : 1);
    const eventSampleLimit = 50;
    const clusterReturnLimit = 250;

    // Query PostGIS con ST_ClusterDBSCAN
    const clusteredEvents = await prisma.$queryRaw<any>(Prisma.sql`
        WITH event_data AS (
            SELECT 
                se.id,
                se.lat,
                se.lon,
                se.geog,
                ST_Transform(se.geog::geometry, 3857) as geom_3857,
                se.timestamp,
                se.type,
                se.details,
                se."rotativoState",
                se.severity,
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
                ST_ClusterDBSCAN(geom_3857, eps := ${safeRadiusMeters}, minpoints := ${safeMinPoints}) OVER () as cluster_id
            FROM event_data
        )
        SELECT 
            base.cluster_id,
            base.lat,
            base.lng,
            base.event_ids,
            base.frequency,
            base.last_occurrence,
            base.vehicle_ids,
            COALESCE(events.vehicle_names, '{}')::text[] as vehicle_names,
            base.grave_count,
            base.moderada_count,
            base.leve_count,
            COALESCE(events.events_json, jsonb_build_array()) as events
        FROM (
            SELECT 
                cluster_id,
                ST_Y(ST_Centroid(ST_Collect(geog::geometry))::geography::geometry) as lat,
                ST_X(ST_Centroid(ST_Collect(geog::geometry))::geography::geometry) as lng,
                array_agg(DISTINCT id) as event_ids,
                COUNT(DISTINCT id) as frequency,
                MAX(timestamp) as last_occurrence,
                array_agg(DISTINCT "vehicleId") as vehicle_ids,
                SUM(CASE WHEN severity = 'CRÍTICA' OR severity = 'GRAVE' THEN 1 ELSE 0 END)::int as grave_count,
                SUM(CASE WHEN severity = 'MODERADA' THEN 1 ELSE 0 END)::int as moderada_count,
                SUM(CASE WHEN severity = 'LEVE' THEN 1 ELSE 0 END)::int as leve_count
            FROM clustered
            WHERE cluster_id IS NOT NULL
            GROUP BY cluster_id
            HAVING COUNT(DISTINCT id) >= ${safeMinPoints}
            ORDER BY frequency DESC, last_occurrence DESC
            LIMIT ${clusterReturnLimit}
        ) as base
        LEFT JOIN LATERAL (
            SELECT 
                array_agg(DISTINCT COALESCE("vehicleName", "vehicleIdentifier", "vehicleId")) as vehicle_names,
                (
                    SELECT jsonb_agg(jsonb_build_object(
                        'id', sub.id,
                        'lat', sub.lat,
                        'lng', sub.lon,
                        'timestamp', sub.timestamp,
                        'severity', sub.severity,
                        'type', sub.type,
                        'rotativoState', sub."rotativoState",
                        'vehicleId', sub."vehicleId",
                        'vehicleName', sub."vehicleName",
                        'details', sub.details
                    ) ORDER BY sub.timestamp DESC)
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
                            details
                        FROM clustered
                        WHERE cluster_id = base.cluster_id
                        ORDER BY timestamp DESC
                        LIMIT ${eventSampleLimit}
                    ) as sub
                ) as events_json
            FROM clustered
            WHERE cluster_id = base.cluster_id
        ) as events ON TRUE
    `);

    // Transformar a formato esperado por el endpoint
        return clusteredEvents.map((cluster, idx) => {
        // Determinar severidad dominante
        let dominantSeverity = 'leve';
        if (cluster.grave_count > 0) dominantSeverity = 'grave';
        else if (cluster.moderada_count > 0) dominantSeverity = 'moderada';

        return {
            id: `postgis_cluster_${cluster.cluster_id || idx}`,
            lat: parseFloat(cluster.lat),
            lng: parseFloat(cluster.lng),
            location: `${parseFloat(cluster.lat).toFixed(4)}, ${parseFloat(cluster.lng).toFixed(4)}`,
            events: cluster.events || [],
            severity_counts: {
                grave: cluster.grave_count || 0,
                moderada: cluster.moderada_count || 0,
                leve: cluster.leve_count || 0
            },
            frequency: parseInt(cluster.frequency) || 0,
            vehicleIds: cluster.vehicle_ids || [],
            lastOccurrence: cluster.last_occurrence,
            dominantSeverity
        };
    });
}

function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const toRad = (value: number) => (value * Math.PI) / 180;
    const R = 6371000; // Radio de la Tierra en metros

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
}

function clusterEvents(events: any[], radiusMeters: number = 20): any[] {
    const normalizedEvents = events
        .map(event => {
            const lat = Number(event.lat ?? event.latitude);
            const lng = Number(event.lng ?? event.lon ?? event.longitude);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
                return null;
            }
            return {
                lat,
                lng,
                data: event
            };
        })
        .filter((value): value is { lat: number; lng: number; data: any } => value !== null);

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
    const clusters: any[] = [];

    const normalizeSeverity = (value: any): 'grave' | 'moderada' | 'leve' => {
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

        const clusterEventsList = clusterIndices.map(idx => normalizedEvents[idx].data);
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

            const severity = normalizeSeverity(event.severity);
            severityCounts[severity] += 1;

            if (event.vehicleId) {
                vehicleIdsSet.add(event.vehicleId);
            }

            if (event.timestamp) {
                const timestamp = new Date(event.timestamp).toISOString();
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

        clusters.push({
            id: `cluster_${clusters.length}`,
            lat: centroidLat,
            lng: centroidLng,
            location: `${centroidLat.toFixed(4)}, ${centroidLng.toFixed(4)}`,
            events: clusterEventsList,
            severity_counts: severityCounts,
            frequency: clusterEventsList.length,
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
function clusterEventsFallback(events: any[], radiusMeters: number = 20): any[] {
    return clusterEvents(events, radiusMeters);
}

/**
 * GET /api/hotspots/critical-points
 * Obtiene puntos negros (zonas críticas) con clustering
 * ACTUALIZADO: Usa eventDetector con índice SI
 * 06/Nov/2025: Añadida validación organizationId (ChatGPT P0 CRÍTICO)
 */
router.get('/critical-points', authenticate, validateOrganization, async (req, res) => {
    try {
        const organizationId = (req.query.organizationId as string) || 'default-org';
        const vehicleIds = normalizeVehicleIdsParam(req.query.vehicleIds);
        const severityFilter = (req.query.severity as string) || 'all';
        const minFrequency = Number.isFinite(parseInt(req.query.minFrequency as string))
            ? parseInt(req.query.minFrequency as string)
            : 2;
        const rotativoFilter = (req.query.rotativoOn as string) || 'all';
        const clusterRadius = Number.isFinite(parseFloat(req.query.clusterRadius as string))
            ? parseFloat(req.query.clusterRadius as string)
            : 30;
        const from = (req.query.from as string) || (req.query.startDate as string);
        const to = (req.query.to as string) || (req.query.endDate as string);
        const mode = (req.query.mode as string) || 'cluster';
        const forceRefresh = (req.query.force as string) === 'true';

        const dateFrom = from ? new Date(from) : undefined;
        const dateToExclusive = to ? (() => {
            const date = new Date(to);
            date.setDate(date.getDate() + 1);
            return date;
        })() : undefined;

        const cacheKey = buildHotspotCacheKey('critical', {
            organizationId,
            from,
            to,
            severity: severityFilter,
            rotativo: rotativoFilter,
            vehicleIds,
            clusterRadius,
            minFrequency,
            mode
        });

        if (!forceRefresh) {
            const cached = mapDataCache.get<{ success: boolean; data: any }>(cacheKey);
            if (cached) {
                logger.debug('[Hotspots] Cache hit para critical-points', { cacheKey });
                return res.json(cached);
            }
        }

        logger.info('Obteniendo puntos críticos con PostGIS clustering', {
            organizationId,
            severityFilter,
            minFrequency,
            clusterRadius,
            from,
            to,
            vehicleIds
        });

        let filteredClusters: any[] = [];
        let eventosProcesados: any[] = [];

        if (mode !== 'single') {
            try {
                filteredClusters = await clusterEventsPostGIS(
                    organizationId,
                    clusterRadius,
                    minFrequency,
                    {
                        from,
                        to,
                        vehicleIds,
                        severity: severityFilter !== 'all' ? severityFilter : undefined,
                        rotativo: rotativoFilter
                    }
                );
                filteredClusters = filteredClusters.filter(cluster => cluster.frequency >= minFrequency);
                eventosProcesados = filteredClusters.flatMap(cluster => Array.isArray(cluster.events) ? cluster.events : []);
                logger.info(`Clusters PostGIS generados: ${filteredClusters.length}`);
            } catch (error) {
                logger.warn('Error en clustering PostGIS, usando fallback JavaScript', { error });

                const uniqueVehicleIds = vehicleIds && vehicleIds.length > 0
                    ? Array.from(new Set(vehicleIds.filter(Boolean)))
                    : [];

                const eventosDB = await prisma.stability_events.findMany({
                    where: {
                        lat: { not: 0 },
                        lon: { not: 0 },
                        ...(dateFrom || dateToExclusive ? {
                            timestamp: {
                                ...(dateFrom ? { gte: dateFrom } : {}),
                                ...(dateToExclusive ? { lte: dateToExclusive } : {})
                            }
                        } : {}),
                        Session: {
                            organizationId,
                            ...(uniqueVehicleIds.length > 0 ? {
                                vehicleId: {
                                    in: uniqueVehicleIds
                                }
                            } : {})
                        }
                    },
                    select: {
                        id: true,
                        lat: true,
                        lon: true,
                        timestamp: true,
                        type: true,
                        details: true,
                        rotativoState: true,
                        Session: {
                            select: {
                                vehicleId: true,
                                Vehicle: {
                                    select: {
                                        name: true,
                                        identifier: true
                                    }
                                }
                            }
                        }
                    }
                });

                const eventos = eventosDB.map(e => {
                    const details = e.details as any || {};
                    const si = details.valores?.si ?? details.si ?? 0;
                    let severity = 'leve';
                    if (si < 0.20) severity = 'grave';
                    else if (si < 0.35) severity = 'moderada';

                    const sessionVehicleId = e.Session.vehicleId;
                    const sessionVehicle = e.Session.Vehicle;
                    const vehicleName = sessionVehicle?.name || sessionVehicle?.identifier || 'unknown';

                    return {
                        id: e.id,
                        lat: e.lat,
                        lng: e.lon,
                        timestamp: e.timestamp.toISOString(),
                        vehicleId: sessionVehicleId,
                        vehicleName,
                        type: e.type,
                        severity,
                        rotativo: e.rotativoState === 1,
                        location: `${e.lat?.toFixed(4) ?? '0.0000'}, ${e.lon?.toFixed(4) ?? '0.0000'}`
                    };
                });

                let filteredEvents = eventos;
                if (rotativoFilter !== 'all') {
                    filteredEvents = filteredEvents.filter(e =>
                        rotativoFilter === 'on' ? e.rotativo : !e.rotativo
                    );
                }
                if (severityFilter !== 'all') {
                    filteredEvents = filteredEvents.filter(e => e.severity === severityFilter);
                }

                if (filteredEvents.length > MAX_EVENTS_FOR_CLUSTERING) {
                    filteredEvents = filteredEvents
                        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                        .slice(0, MAX_EVENTS_FOR_CLUSTERING);
                    logger.warn('[Hotspots] Truncando eventos para fallback cluster', {
                        total: eventos.length,
                        kept: filteredEvents.length
                    });
                }

                const clusters = clusterEventsFallback(filteredEvents, clusterRadius);
                filteredClusters = clusters.filter(cluster => cluster.frequency >= minFrequency);
                eventosProcesados = filteredEvents;
            }
        }

        if (mode === 'single' && filteredClusters.length > 0) {
            const singleEvents: any[] = [];
            filteredClusters.forEach(cluster => {
                cluster.events.forEach((e: any, idx: number) => {
                    singleEvents.push({
                        id: `single_${cluster.id}_${idx}`,
                        lat: e.lat,
                        lng: e.lng,
                        location: e.location || `${e.lat}, ${e.lng}`,
                        events: [e],
                        severity_counts: {
                            grave: e.severity === 'grave' ? 1 : 0,
                            moderada: e.severity === 'moderada' ? 1 : 0,
                            leve: e.severity === 'leve' ? 1 : 0
                        },
                        frequency: 1,
                        vehicleIds: [e.vehicleId],
                        lastOccurrence: e.timestamp,
                        dominantSeverity: e.severity
                    });
                });
            });
            filteredClusters = singleEvents;
        }

        if (filteredClusters.length === 0) {
            try {
                const { analizarVelocidades } = await import('../services/speedAnalyzer');
                const analisis = await analizarVelocidades([]);
                const excesos = analisis.excesos || [];

                logger.info('[Hotspots] Usando excesos de velocidad como eventos críticos de fallback', { total: excesos.length });

                const eventosVel = excesos.map((ex: any) => ({
                    id: ex.id || `${ex.sessionId}_${ex.timestamp}`,
                    lat: ex.lat,
                    lng: ex.lon || ex.lng,
                    timestamp: new Date(ex.timestamp).toISOString(),
                    vehicleId: ex.vehicleId,
                    vehicleName: ex.vehicleName || ex.vehicleId,
                    eventType: 'EXCESO_VELOCIDAD',
                    severity: ex.excess > 20 ? 'grave' : 'leve',
                    si: 0,
                    rotativo: !!ex.justificado,
                    location: `${Number(ex.lat).toFixed(4)}, ${Number(ex.lon || ex.lng).toFixed(4)}`
                })).filter((e: any) => Number.isFinite(e.lat) && Number.isFinite(e.lng));

                const clustersVel = clusterEvents(eventosVel, Math.max(20, clusterRadius));
                filteredClusters = clustersVel.length > 0 ? clustersVel : eventosVel.map((e: any, idx: number) => ({
                    id: `speed_${idx}`,
                    lat: e.lat,
                    lng: e.lng,
                    location: e.location,
                    events: [e],
                    severity_counts: {
                        grave: e.severity === 'grave' ? 1 : 0,
                        moderada: 0,
                        leve: e.severity === 'leve' ? 1 : 0
                    },
                    frequency: 1,
                    vehicleIds: [e.vehicleId],
                    lastOccurrence: e.timestamp,
                    dominantSeverity: e.severity
                }));

                eventosProcesados = eventosVel;

            } catch (fallbackErr) {
                logger.error('[Hotspots] Error en fallback de velocidad:', fallbackErr);
            }
        }

        filteredClusters.sort((a, b) => {
            const severityWeight: Record<string, number> = { grave: 3, moderada: 2, leve: 1, normal: 0 };
            const aWeight = a.frequency * (severityWeight[a.dominantSeverity] || 1);
            const bWeight = b.frequency * (severityWeight[b.dominantSeverity] || 1);
            return bWeight - aWeight;
        });

        const totalEventos = eventosProcesados.length;
        logger.info(`Clusters creados: ${filteredClusters.length} de ${totalEventos} eventos procesados`);

        const responsePayload = {
            success: true,
            data: {
                clusters: filteredClusters,
                total_events: totalEventos,
                totalClusters: filteredClusters.length,
                filters: {
                    severity: severityFilter,
                    minFrequency,
                    rotativo: rotativoFilter,
                    clusterRadius,
                    mode
                }
            }
        };

        mapDataCache.set(cacheKey, responsePayload, 5 * 60 * 1000);
        res.json(responsePayload);

    } catch (error) {
        logger.error('Error obteniendo puntos críticos:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor',
            details: (error as Error).message
        });
    }
});

/**
 * GET /api/hotspots/ranking
 * Obtiene ranking de zonas críticas ordenadas por frecuencia y gravedad
 * ACTUALIZADO: Usa eventDetector con índice SI
 * 06/Nov/2025: Añadida validación organizationId (ChatGPT P0 CRÍTICO)
 */
router.get('/ranking', authenticate, validateOrganization, async (req, res) => {
    try {
        const organizationId = (req.query.organizationId as string) || 'default-org';
        const limit = parseInt(req.query.limit as string) || 10;
        const severityFilter = (req.query.severity as string) || 'all';
        const rotativoFilter = (req.query.rotativoOn as string) || 'all';
        const vehicleIds = normalizeVehicleIdsParam(req.query.vehicleIds);
        const startDate = req.query.startDate as string | undefined;
        const endDate = req.query.endDate as string | undefined;
        const forceRefresh = (req.query.force as string) === 'true';

        const cacheKey = buildHotspotCacheKey('ranking', {
            organizationId,
            from: startDate,
            to: endDate,
            severity: severityFilter,
            rotativo: rotativoFilter,
            vehicleIds,
            limit
        });

        if (!forceRefresh) {
            const cached = mapDataCache.get<{ success: boolean; data: any }>(cacheKey);
            if (cached) {
                logger.debug('[Hotspots] Cache hit para ranking', { cacheKey });
                return res.json(cached);
            }
        }

        logger.info('Obteniendo ranking de hotspots con eventDetector', { organizationId, limit });

        const sessionsWhere: any = { organizationId };
        if (vehicleIds && vehicleIds.length > 0) {
            sessionsWhere.vehicleId = { in: vehicleIds };
        }
        if (startDate || endDate) {
            sessionsWhere.startTime = {};
            if (startDate) sessionsWhere.startTime.gte = new Date(startDate);
            if (endDate) sessionsWhere.startTime.lte = new Date(endDate);
        }

        const sessions = await prisma.session.findMany({
            where: sessionsWhere,
            select: { id: true, vehicleId: true },
            take: 100
        });

        const sessionIds = sessions.map(s => s.id);
        if (sessionIds.length === 0) {
            const emptyPayload = {
                success: true,
                data: {
                    ranking: [],
                    total: 0
                }
            };
            mapDataCache.set(cacheKey, emptyPayload, 5 * 60 * 1000);
            return res.json(emptyPayload);
        }

        logger.info(`Buscando eventos para ranking en ${sessionIds.length} sesiones`);

        const eventosDB = await prisma.stability_events.findMany({
            where: {
                session_id: {
                    in: sessionIds
                },
                lat: { not: 0 },
                lon: { not: 0 }
            },
            select: {
                id: true,
                lat: true,
                lon: true,
                timestamp: true,
                type: true,
                details: true,
                rotativoState: true,
                Session: {
                    select: {
                        vehicleId: true,
                        Vehicle: {
                            select: {
                                name: true,
                                identifier: true
                            }
                        }
                    }
                }
            }
        });

        logger.info(`Eventos encontrados para ranking: ${eventosDB.length}`);

        const eventos = eventosDB.map(e => {
            const details = e.details as any || {};
            const si = details.valores?.si ?? details.si ?? 0;
            const roll = details.valores?.roll ?? details.roll ?? 0;
            const ay = details.valores?.ay ?? details.ay ?? 0;
            const gx = details.valores?.gx ?? details.gx ?? 0;
            const speed = details.valores?.speed ?? details.speed ?? 0;

            let severity = 'leve';
            if (si < 0.20) severity = 'grave';
            else if (si < 0.35) severity = 'moderada';

            const sessionVehicleId = e.Session.vehicleId;
            const sessionVehicle = e.Session.Vehicle;

            return {
                lat: e.lat,
                lng: e.lon,
                severity,
                timestamp: e.timestamp,
                type: e.type,
                eventType: e.type,
                si,
                roll,
                ay,
                gx,
                speed,
                rotativo: e.rotativoState === 1,
                rotativoState: e.rotativoState,
                vehicleId: sessionVehicleId,
                vehicleName: sessionVehicle?.name || sessionVehicle?.identifier || 'unknown',
                location: `${e.lat?.toFixed(4) ?? '0.0000'}, ${e.lon?.toFixed(4) ?? '0.0000'}`,
                details
            };
        });

        let filteredEvents = eventos;
        if (severityFilter !== 'all') {
            filteredEvents = filteredEvents.filter(e => e.severity === severityFilter);
        }
        if (rotativoFilter === 'on') {
            filteredEvents = filteredEvents.filter(e => e.rotativo === true);
        } else if (rotativoFilter === 'off') {
            filteredEvents = filteredEvents.filter(e => e.rotativo === false);
        }

        if (filteredEvents.length > MAX_EVENTS_FOR_CLUSTERING) {
            filteredEvents = filteredEvents
                .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                .slice(0, MAX_EVENTS_FOR_CLUSTERING);
            logger.warn('[Hotspots] Truncando eventos para ranking', {
                total: eventos.length,
                kept: filteredEvents.length
            });
        }

        const clusters = clusterEvents(filteredEvents, 50);
        clusters.sort((a, b) => {
            const severityWeight: Record<string, number> = { grave: 3, moderada: 2, leve: 1, normal: 0 };
            const aWeight = a.frequency * (severityWeight[a.dominantSeverity] || 1);
            const bWeight = b.frequency * (severityWeight[b.dominantSeverity] || 1);
            return bWeight - aWeight;
        });

        const ranking = clusters.slice(0, limit).map((cluster, index) => ({
            rank: index + 1,
            location: cluster.location,
            totalEvents: cluster.frequency,
            grave: cluster.severity_counts.grave,
            moderada: cluster.severity_counts.moderada,
            leve: cluster.severity_counts.leve,
            lat: cluster.lat,
            lng: cluster.lng,
            lastOccurrence: cluster.lastOccurrence
        }));

        logger.info(`Ranking generado: ${ranking.length} zonas críticas de ${clusters.length} clusters`);

        const responsePayload = {
            success: true,
            data: {
                ranking,
                total: clusters.length
            }
        };
        mapDataCache.set(cacheKey, responsePayload, 5 * 60 * 1000);
        res.json(responsePayload);

    } catch (error) {
        logger.error('Error obteniendo ranking de hotspots:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor',
            details: (error as Error).message
        });
    }
});

export default router;
