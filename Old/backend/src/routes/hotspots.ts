import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { unifiedCacheMiddleware } from '../middleware/optimization';
import { requireOrg } from '../middleware/requireOrg';
import { mapDataCache } from '../services/CacheService';
import { localSpeedLimitService } from '../services/LocalSpeedLimitService';
import { logger } from '../utils/logger';
import { parseDateRangeForFilter } from '../utils/dateFormatters';
import { AuthRequest } from '../middleware/authorization';
import {
    classifySeverityFromSILower,
    normalizeSeverityLower,
    SEVERITY_THRESHOLDS
} from '../utils/severity';
import { sendSuccess, sendError, sendValidationError } from '../utils/apiResponse';
import {
    hotspotClusteringService,
    normalizeVehicleIdsParam,
    mapSeverityFilter,
    buildHotspotCacheKey
} from '../services/HotspotClusteringService';

const router = Router();

const MAX_EVENTS_FOR_CLUSTERING = 12_000;


/**
 * GET /api/hotspots/critical-points
 * Obtiene puntos negros (zonas críticas) con clustering
 * ACTUALIZADO: Usa eventDetector con índice SI
 * 06/Nov/2025: Añadida validación organizationId (ChatGPT P0 CRÍTICO)
 */
router.get('/critical-points', authenticate, requireOrg, unifiedCacheMiddleware, async (req, res) => {
    const t0Critical = Date.now();
    try {
        // ✅ CORRECCIÓN P0: Usar organizationId validado por middleware (sin fallback)
        const organizationId = req.orgId;
        if (!organizationId) {
            logger.error('Organization ID no encontrado en /critical-points');
            return sendValidationError(res, 'Organization ID requerido');
        }
        const vehicleIds = normalizeVehicleIdsParam(req.query.vehicleIds);
        const severityFilter = (req.query.severity as string) || 'all';
        // ✅ CORRECCIÓN: Cambiar minFrequency por defecto a 1 para mostrar eventos individuales también
        const minFrequency = Number.isFinite(parseInt(req.query.minFrequency as string))
            ? parseInt(req.query.minFrequency as string)
            : 1;
        const rotativoFilter = (req.query.rotativoOn as string) || 'all';
        const clusterRadius = Number.isFinite(parseFloat(req.query.clusterRadius as string))
            ? parseFloat(req.query.clusterRadius as string)
            : 30;
        const timeWindowSeconds = Number.isFinite(parseFloat(req.query.timeWindowSeconds as string))
            ? parseFloat(req.query.timeWindowSeconds as string)
            : 10; // ✅ AGRUPACIÓN TEMPORAL: Ventana temporal por defecto de 10 segundos
        const from = (req.query.from as string) || (req.query.startDate as string);
        const to = (req.query.to as string) || (req.query.endDate as string);
        const mode = (req.query.mode as string) || 'cluster';
        // ✅ CORRECCIÓN: Leer forceRefresh correctamente (puede venir como force o forceRefresh)
        const forceRefresh = (req.query.forceRefresh as string) === 'true' || (req.query.force as string) === 'true';
        // ✅ NUEVO: Filtros de dirección y tipo de evento
        // ✅ Normalizar valores del query (pueden ser string o array en Express)
        // Asegurar que siempre sean strings válidos, nunca objetos
        const turnDirectionRaw = req.query.turnDirection;
        let turnDirectionFilter = 'all';
        if (turnDirectionRaw) {
            if (Array.isArray(turnDirectionRaw)) {
                const first = turnDirectionRaw[0];
                turnDirectionFilter = (typeof first === 'string' && first.trim().length > 0) ? first.trim() : 'all';
            } else if (typeof turnDirectionRaw === 'string' && turnDirectionRaw.trim().length > 0) {
                turnDirectionFilter = turnDirectionRaw.trim();
            }
        }
        const eventTypeRaw = req.query.eventType;
        let eventTypeFilter = 'all';
        if (eventTypeRaw) {
            if (Array.isArray(eventTypeRaw)) {
                const first = eventTypeRaw[0];
                eventTypeFilter = (typeof first === 'string' && first.trim().length > 0) ? first.trim() : 'all';
            } else if (typeof eventTypeRaw === 'string' && eventTypeRaw.trim().length > 0) {
                eventTypeFilter = eventTypeRaw.trim();
            }
        }
        
        // ✅ DEBUG: Log al inicio del endpoint
        logger.info('🔵 [critical-points] Endpoint iniciado', {
            organizationId,
            from,
            to,
            vehicleIds,
            severityFilter,
            minFrequency,
            clusterRadius,
            mode,
            forceRefresh,
            hasForceRefresh: !!req.query.forceRefresh,
            hasForce: !!req.query.force,
            queryKeys: Object.keys(req.query)
        });

        const fromNorm = from || to;
        const toNorm = to || from;
        const { dateFrom, dateToExclusive } = parseDateRangeForFilter(fromNorm, toNorm);

        const cacheKey = buildHotspotCacheKey('critical', {
            organizationId,
            from,
            to,
            severity: severityFilter,
            rotativo: rotativoFilter,
            vehicleIds,
            clusterRadius,
            minFrequency,
            mode,
            // ✅ NUEVO: Incluir en cache key
            turnDirection: turnDirectionFilter,
            eventType: eventTypeFilter
        });

        if (!forceRefresh) {
            const cached = mapDataCache.get<{ success: boolean; data: unknown }>(cacheKey);
            if (cached) {
                logger.info('✅ [critical-points] Cache hit', { cacheKey });
                return res.json(cached);
            } else {
                logger.debug('[Hotspots] Cache miss para critical-points', { cacheKey, forceRefresh });
            }
        } else {
            logger.debug('[Hotspots] Force refresh activado, ignorando cache', { cacheKey });
        }

        logger.info('🔵 Obteniendo puntos críticos con PostGIS clustering', {
            organizationId,
            severityFilter,
            minFrequency,
            clusterRadius,
            from,
            to,
            dateFrom: dateFrom?.toISOString(),
            dateToExclusive: dateToExclusive?.toISOString(),
            vehicleIds,
            vehicleIdsCount: vehicleIds?.length || 0,
            rotativoFilter,
            turnDirectionFilter,
            eventTypeFilter
        });

        let filteredClusters: Record<string, unknown>[] = [];
        let eventosProcesados: Record<string, unknown>[] = [];

        // ✅ CORRECCIÓN: Contar eventos totales que cumplen con los filtros (excepto minFrequency) ANTES del clustering
        let totalEventsBeforeClustering = 0;
        let totalEventsBySeverity = { grave: 0, moderada: 0, leve: 0 };
        let eventsWithoutCoords = 0; // ✅ MEJORA: Contador de eventos sin coordenadas
        let eventsWithoutCoordsList: unknown[] = []; // ✅ MEJORA: Lista de eventos sin coordenadas GPS válidas

        try {
            const uniqueVehicleIds = vehicleIds && vehicleIds.length > 0
                ? Array.from(new Set(vehicleIds.filter(Boolean)))
                : [];

            // ✅ Usar dateFrom y dateToExclusive ya definidas arriba (líneas 753-758)
            const severityValue = mapSeverityFilter(severityFilter);

            // ✅ CORRECCIÓN CRÍTICA: Usar la misma condición que clustering para consistencia
            // Aceptar eventos con geog IS NOT NULL O con lat/lon válidos
            const countConditions: Prisma.Sql[] = [
                Prisma.sql`(se.geog IS NOT NULL OR (se.lat != 0 AND se.lon != 0 AND se.lat IS NOT NULL AND se.lon IS NOT NULL))`,
                Prisma.sql`s."organizationId" = ${organizationId}`
            ];

            if (dateFrom) {
                countConditions.push(Prisma.sql`se.timestamp >= ${dateFrom}`);
            }
            if (dateToExclusive) {
                countConditions.push(Prisma.sql`se.timestamp <= ${dateToExclusive}`);
            }
            if (uniqueVehicleIds.length > 0) {
                // ✅ CORRECCIÓN CRÍTICA: Usar el mismo patrón que UnifiedMetricsService.ts (línea 283)
                // Usar Prisma.join con string separador ', ' (no Prisma.sql)
                const vehicleList = uniqueVehicleIds.map(id => Prisma.sql`${id}`);
                countConditions.push(Prisma.sql`s."vehicleId" = ANY(ARRAY[${Prisma.join(vehicleList, ', ')}]::text[])`);
            }
            if (severityValue) {
                countConditions.push(Prisma.sql`UPPER(se.severity) = ${severityValue}`);
            }
            if (rotativoFilter && rotativoFilter !== 'all') {
                const rotativoValue = rotativoFilter === 'on' ? 1 : 0;
                countConditions.push(Prisma.sql`COALESCE(se."rotativoState", 0) = ${rotativoValue}`);
            }
            // ✅ CORRECCIÓN CRÍTICA: Usar string separador ' AND ' en lugar de Prisma.sql
            const countWhereClause = Prisma.join(countConditions, ' AND ');

            // ✅ UNIFICADO: Contar eventos totales y por severidad usando SI como fuente primaria
            // Usa la misma lógica que KPIs para garantizar consistencia
            let eventCounts;
            try {
                eventCounts = await prisma.$queryRaw<Array<{
                    total: bigint;
                    grave: bigint;
                    moderada: bigint;
                    leve: bigint;
                }>>(Prisma.sql`
                    WITH events_with_classification AS (
                        SELECT 
                            se.id,
                            COALESCE(
                                NULLIF(se.details->>'si', '')::numeric,
                                NULLIF(se.details->'valores'->>'si', '')::numeric
                            ) as raw_si,
                            se.severity,
                            -- Clasificación unificada: SI primero, severity como fallback
                            CASE
                                -- SI válido entre 0 y 1
                                WHEN COALESCE(
                                    NULLIF(se.details->>'si', '')::numeric,
                                    NULLIF(se.details->'valores'->>'si', '')::numeric
                                ) IS NOT NULL 
                                AND COALESCE(
                                    NULLIF(se.details->>'si', '')::numeric,
                                    NULLIF(se.details->'valores'->>'si', '')::numeric
                                ) > 0 
                                AND COALESCE(
                                    NULLIF(se.details->>'si', '')::numeric,
                                    NULLIF(se.details->'valores'->>'si', '')::numeric
                                ) <= 1 THEN
                                    CASE
                                        WHEN COALESCE(
                                            NULLIF(se.details->>'si', '')::numeric,
                                            NULLIF(se.details->'valores'->>'si', '')::numeric
                                        ) <= ${SEVERITY_THRESHOLDS.GRAVE.max} THEN 'grave'
                                        WHEN COALESCE(
                                            NULLIF(se.details->>'si', '')::numeric,
                                            NULLIF(se.details->'valores'->>'si', '')::numeric
                                        ) <= ${SEVERITY_THRESHOLDS.MODERADA.max} THEN 'moderada'
                                        ELSE 'leve'
                                    END
                                -- Fallback: usar campo severity
                                WHEN UPPER(COALESCE(se.severity, '')) IN ('CRÍTICA', 'CRITICA', 'GRAVE', 'G', 'CRITICAL', 'HIGH') THEN 'grave'
                                WHEN UPPER(COALESCE(se.severity, '')) IN ('MODERADA', 'MODERADO', 'M', 'MODERATE', 'MEDIUM') THEN 'moderada'
                                ELSE 'leve'
                            END as classified_severity
                        FROM stability_events se
                        JOIN "Session" s ON se."session_id" = s.id
                        WHERE ${countWhereClause}
                    )
                    SELECT 
                        COUNT(*)::bigint as total,
                        SUM(CASE WHEN classified_severity = 'grave' THEN 1 ELSE 0 END)::bigint as grave,
                        SUM(CASE WHEN classified_severity = 'moderada' THEN 1 ELSE 0 END)::bigint as moderada,
                        SUM(CASE WHEN classified_severity = 'leve' THEN 1 ELSE 0 END)::bigint as leve
                    FROM events_with_classification
                `);
            } catch (queryError) {
                logger.error('❌ [DEBUG] Error ejecutando query de conteo de eventos', {
                    error: queryError instanceof Error ? queryError.message : String(queryError),
                    stack: queryError instanceof Error ? queryError.stack : undefined,
                    countConditionsCount: countConditions.length,
                    organizationId,
                    dateFrom: dateFrom?.toISOString(),
                    dateToExclusive: dateToExclusive?.toISOString()
                });
                throw queryError;
            }

            if (eventCounts && eventCounts.length > 0) {
                totalEventsBeforeClustering = Number(eventCounts[0].total);
                const graveCount = Number(eventCounts[0].grave);
                const moderadaCount = Number(eventCounts[0].moderada);
                const leveCount = Number(eventCounts[0].leve);
                const sumCounted = graveCount + moderadaCount + leveCount;
                const diferencia = totalEventsBeforeClustering - sumCounted;

                // ✅ CORRECCIÓN CRÍTICA: Si hay diferencia, los eventos sin severidad se cuentan como "leve"
                totalEventsBySeverity = {
                    grave: graveCount,
                    moderada: moderadaCount,
                    leve: leveCount + diferencia // Agregar eventos sin severidad a "leve"
                };

                logger.info('📊 Eventos totales antes del clustering (desde BD)', {
                    total: totalEventsBeforeClustering,
                    grave: graveCount,
                    moderada: moderadaCount,
                    leve: leveCount,
                    diferencia,
                    leveAjustado: totalEventsBySeverity.leve,
                    sum: totalEventsBySeverity.grave + totalEventsBySeverity.moderada + totalEventsBySeverity.leve
                });
            }

            // ✅ MEJORA: Contar eventos sin coordenadas válidas
            const uniqueVehicleIdsForNoCoords = vehicleIds && vehicleIds.length > 0
                ? Array.from(new Set(vehicleIds.filter(Boolean)))
                : [];

            const noCoordConditions: Prisma.Sql[] = [
                Prisma.sql`(se.lat IS NULL OR se.lon IS NULL OR (se.lat = 0 AND se.lon = 0) OR se.geog IS NULL)`,
                Prisma.sql`s."organizationId" = ${organizationId}`
            ];

            if (dateFrom) {
                noCoordConditions.push(Prisma.sql`se.timestamp >= ${dateFrom}`);
            }
            if (dateToExclusive) {
                noCoordConditions.push(Prisma.sql`se.timestamp <= ${dateToExclusive}`);
            }
            if (uniqueVehicleIdsForNoCoords.length > 0) {
                // ✅ CORRECCIÓN: Usar Prisma.join directamente dentro de Prisma.sql (patrón de UnifiedMetricsService)
                const vehicleList = uniqueVehicleIdsForNoCoords.map(id => Prisma.sql`${id}`);
                noCoordConditions.push(Prisma.sql`s."vehicleId" = ANY(ARRAY[${Prisma.join(vehicleList, ', ')}]::text[])`);
            }
            if (mapSeverityFilter(severityFilter)) {
                noCoordConditions.push(Prisma.sql`UPPER(se.severity) = ${mapSeverityFilter(severityFilter)}`);
            }
            if (rotativoFilter && rotativoFilter !== 'all') {
                const rotativoValue = rotativoFilter === 'on' ? 1 : 0;
                noCoordConditions.push(Prisma.sql`COALESCE(se."rotativoState", 0) = ${rotativoValue}`);
            }

            // ✅ CORRECCIÓN CRÍTICA: Usar string separador ' AND ' en lugar de Prisma.sql
            const noCoordWhereClause = Prisma.join(noCoordConditions, ' AND ');

            const noCoordCount = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
                SELECT COUNT(*)::bigint as count
                FROM stability_events se
                JOIN "Session" s ON se."session_id" = s.id
                WHERE ${noCoordWhereClause}
            `);

            eventsWithoutCoords = noCoordCount && noCoordCount.length > 0
                ? Number(noCoordCount[0].count)
                : 0;

            // ✅ MEJORA: Obtener eventos sin coordenadas para mostrar detalles (límite de 100 para no sobrecargar)
            if (eventsWithoutCoords > 0) {
                try {
                    const noCoordEventsRaw = await prisma.$queryRaw<Array<{
                        id: string;
                        session_id: string;
                        timestamp: Date;
                        type: string;
                        severity: string;
                        speed: number | null;
                        rotativoState: number | null;
                        details: unknown;
                        keyType: string | null;
                    }>>(Prisma.sql`
                        SELECT 
                            se.id,
                            se."session_id",
                            se.timestamp,
                            se.type,
                            se.severity,
                            se.speed,
                            se."rotativoState",
                            se.details,
                            se."keyType"
                        FROM stability_events se
                        JOIN "Session" s ON se."session_id" = s.id
                        WHERE ${noCoordWhereClause}
                        ORDER BY se.timestamp DESC
                        LIMIT 100
                    `);

                    // Mapear eventos sin coordenadas al mismo formato que los eventos con coordenadas
                    eventsWithoutCoordsList = await Promise.all(noCoordEventsRaw.map(async (e) => {
                        // Obtener información del vehículo desde la sesión
                        const session = await prisma.session.findUnique({
                            where: { id: e.session_id },
                            select: {
                                vehicleId: true,
                                Vehicle: {
                                    select: { name: true }
                                }
                            }
                        });

                        const vehicleName = session?.Vehicle?.name || session?.vehicleId || 'Desconocido';
                        const vehicleId = session?.vehicleId || '';

                        // Parsear details
                        let details: Record<string, unknown> = {};
                        if (e.details) {
                            if (typeof e.details === 'string') {
                                try {
                                    details = JSON.parse(e.details) as Record<string, unknown>;
                                } catch (parseError) {
                                    details = {};
                                }
                            } else if (typeof e.details === 'object') {
                                details = e.details as Record<string, unknown>;
                            }
                        }

                        const valores = (details.valores as Record<string, unknown>) || {};
                        const si = (details.si ?? valores.si ?? 0) as number;
                        const roll = (details.roll ?? valores.roll ?? 0) as number;
                        let ay = (details.ay ?? valores.ay ?? 0) as number;
                        const ax = (details.ax ?? valores.ax ?? 0) as number;
                        const az = (details.az ?? valores.az ?? 0) as number;
                        let gx = (details.gx ?? valores.gx ?? 0) as number;
                        const gy = (details.gy ?? valores.gy ?? 0) as number;
                        const gz = (details.gz ?? valores.gz ?? 0) as number;

                        // Convertir ay de m/s² a mm/s² si es necesario
                        if (ay !== 0 && Math.abs(ay) < 1000) {
                            ay = ay * 1000;
                        }

                        // Determinar severidad
                        const eventTypes = (e.type || '').toString().toUpperCase().split(',').map(t => t.trim());
                        let severity = 'leve';
                        const hasCriticalType = eventTypes.some(t =>
                            t === 'VUELCO_INMINENTE' ||
                            t === 'RIESGO_VUELCO' ||
                            t === 'DERIVA_PELIGROSA' ||
                            t === 'DANGEROUS_DRIFT' ||
                            t === 'ROLLOVER_IMMINENT' ||
                            t === 'ROLLOVER_RISK'
                        );
                        const hasModerateType = eventTypes.some(t =>
                            t === 'MANIOBRA_BRUSCA' ||
                            t === 'HARSH_MANEUVER' ||
                            t === 'ABRUPT_MANEUVER'
                        );

                        if (hasCriticalType) {
                            severity = 'grave';
                        } else if (hasModerateType) {
                            severity = 'moderada';
                        } else {
                            if (si <= 0.20) {
                                severity = 'grave';
                            } else if (si <= 0.35) {
                                severity = 'moderada';
                            } else if (si <= 0.50) {
                                severity = 'leve';
                            }
                        }
                        severity = normalizeSeverityLower(severity) || 'leve';

                        // Velocidad
                        let speed = e.speed ?? (details.velocity as number | undefined) ?? (valores.velocity as number | undefined) ?? (valores.speed as number | undefined) ?? 0;

                        // Rotativo
                        const canData = (details.can as Record<string, unknown>) || {};
                        const rotativoState = e.rotativoState ?? (details.rotativo ? 1 : canData.rotativo ? 1 : 0);

                        return {
                            id: e.id,
                            lat: null, // Sin coordenadas GPS válidas
                            lng: null,
                            type: e.type || 'unknown',
                            severity: severity,
                            timestamp: e.timestamp.toISOString(),
                            vehicleId: vehicleId,
                            vehicleName: vehicleName,
                            si: si,
                            roll: roll,
                            ay: ay,
                            ax: ax,
                            az: az,
                            gx: gx,
                            gy: gy,
                            gz: gz,
                            speed: speed,
                            rotativoState: rotativoState,
                            details: details,
                            hasValidCoordinates: false // Flag para identificar eventos sin GPS
                        };
                    }));
                } catch (error) {
                    logger.error('Error obteniendo eventos sin coordenadas', { error });
                }
            }

            // ✅ DEBUG: Log detallado de eventos encontrados
            logger.info('📊 Eventos encontrados antes del clustering', {
                totalEventsWithCoords: totalEventsBeforeClustering,
                eventsWithoutCoords,
                totalEventsIncludingNoCoords: totalEventsBeforeClustering + eventsWithoutCoords,
                eventsBySeverity: totalEventsBySeverity,
                filters: {
                    organizationId,
                    dateFrom: dateFrom?.toISOString(),
                    dateToExclusive: dateToExclusive?.toISOString(),
                    vehicleIds: uniqueVehicleIds,
                    severityFilter,
                    rotativoFilter,
                    minFrequency,
                    clusterRadius
                }
            });

            if (eventsWithoutCoords > 0) {
                logger.warn(`⚠️ ${eventsWithoutCoords} eventos sin coordenadas válidas (no aparecen en el mapa)`, {
                    eventsWithoutCoords,
                    totalEventsWithCoords: totalEventsBeforeClustering,
                    percentage: totalEventsBeforeClustering > 0
                        ? ((eventsWithoutCoords / (totalEventsBeforeClustering + eventsWithoutCoords)) * 100).toFixed(1) + '%'
                        : '0%'
                });
            }

            // ✅ DEBUG: Si no hay eventos, log detallado
            if (totalEventsBeforeClustering === 0) {
                logger.warn('⚠️ No se encontraron eventos con coordenadas válidas', {
                    organizationId,
                    dateFrom: dateFrom?.toISOString(),
                    dateToExclusive: dateToExclusive?.toISOString(),
                    vehicleIds: uniqueVehicleIds,
                    severityFilter,
                    rotativoFilter,
                    eventsWithoutCoords
                });
            }
        } catch (countError) {
            logger.error('❌ Error contando eventos antes del clustering', { 
                error: countError instanceof Error ? countError.message : String(countError),
                stack: countError instanceof Error ? countError.stack : undefined
            });
        }

        if (mode !== 'single') {
            try {
                filteredClusters = (await hotspotClusteringService.clusterEventsPostGIS(
                    organizationId,
                    clusterRadius,
                    minFrequency,
                    timeWindowSeconds,
                    {
                        from,
                        to,
                        vehicleIds,
                        severity: severityFilter !== 'all' ? severityFilter : undefined,
                        rotativo: rotativoFilter,
                        // ✅ NUEVO: Filtros de dirección y tipo
                        turnDirection: turnDirectionFilter !== 'all' ? turnDirectionFilter : undefined,
                        eventType: eventTypeFilter !== 'all' ? eventTypeFilter : undefined
                    }
                )) as Record<string, unknown>[];
                const clustersBeforeFilter = filteredClusters.length;
                filteredClusters = filteredClusters.filter(cluster => (cluster.frequency as number) >= minFrequency);
                eventosProcesados = filteredClusters.flatMap(cluster => Array.isArray(cluster.event_list) ? cluster.event_list as Record<string, unknown>[] : []);
                
                // ✅ DEBUG: Log detallado de clustering
                logger.info('📊 Resultados del clustering PostGIS', {
                    clustersBeforeFilter,
                    clustersAfterMinFrequencyFilter: filteredClusters.length,
                    clustersFilteredOut: clustersBeforeFilter - filteredClusters.length,
                    minFrequency,
                    totalEventsInClusters: eventosProcesados.length,
                    clustersDetails: filteredClusters.slice(0, 5).map(c => ({
                        frequency: c.frequency,
                        eventCount: Array.isArray(c.event_list) ? c.event_list.length : 0,
                        lat: c.lat,
                        lng: c.lng
                    }))
                });

                if (filteredClusters.length === 0 && clustersBeforeFilter > 0) {
                    logger.warn('⚠️ Todos los clusters fueron filtrados por minFrequency', {
                        clustersBeforeFilter,
                        minFrequency,
                        clustersFrequencies: filteredClusters.map(c => c.frequency).slice(0, 10)
                    });
                }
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
                                ...(dateToExclusive ? { lt: dateToExclusive } : {})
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
                        speed: true,  // ✅ CRÍTICO: Incluir campo speed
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

                // ✅ CORRECCIÓN: Procesar eventos de forma asíncrona para obtener límites de velocidad
                const eventos = await Promise.all(eventosDB.map(async (e) => {
                    const details = (e.details as Record<string, unknown>) || {};
                    const detailsValores = (details.valores as Record<string, unknown>) || {};
                    const si = (detailsValores.si ?? details.si ?? 0) as number;

                    // ✅ CORRECCIÓN: Extraer velocidad del evento (puede estar en e.speed o details.velocity)
                    // ✅ NO usar || 0 porque convierte null en 0, usar ?? null
                    let eventSpeed: number | null = e.speed ?? null;
                    if (!eventSpeed || eventSpeed === 0) {
                        eventSpeed = (details.velocity as number | null) ?? (detailsValores.velocity as number | null) ?? null;
                    }
                    // ✅ Si la velocidad es < 100, puede estar en m/s, convertir a km/h
                    if (eventSpeed && eventSpeed > 0 && eventSpeed < 100) {
                        eventSpeed = eventSpeed * 3.6;
                    }

                    // ✅ CORRECCIÓN: Obtener límite de velocidad para esta ubicación
                    let speedLimit = 0;
                    let speedExcess = 0;
                    let speedViolationType: 'grave' | 'moderada' | 'leve' | null = null;

                    if (e.lat && e.lon && eventSpeed && eventSpeed > 0) {
                        try {
                            const limitInfo = await localSpeedLimitService.obtenerLimiteVelocidad(
                                e.lat,
                                e.lon,
                                eventSpeed
                            );
                            speedLimit = limitInfo.speedLimit || 0;

                            // ✅ Calcular exceso de velocidad
                            if (speedLimit > 0 && eventSpeed > speedLimit) {
                                speedExcess = eventSpeed - speedLimit;

                                // Clasificar según normativa DGT
                                if (speedExcess > 20) {
                                    speedViolationType = 'grave';
                                } else if (speedExcess > 10) {
                                    speedViolationType = 'moderada';
                                } else if (speedExcess > 0) {
                                    speedViolationType = 'leve';
                                }
                            }
                        } catch (error) {
                            logger.warn('Error obteniendo límite de velocidad para evento', {
                                eventId: e.id,
                                lat: e.lat,
                                lon: e.lon,
                                error: error instanceof Error ? error.message : error
                            });
                        }
                    }

                    // ✅ UNIFICADO: Usar función de clasificación centralizada
                    // Usa la misma lógica que KPIs para garantizar consistencia
                    const severity = classifySeverityFromSILower(si, (e as { severity?: string }).severity);

                    // Generar categoría visual basada en severidad clasificada
                    let category = '🟢 Leve';
                    let categoryDescription = 'Evento de bajo riesgo';

                    if (severity === 'grave') {
                        category = '🔴 Grave';
                        categoryDescription = si && !isNaN(si) && si > 0
                            ? `Índice crítico <= ${SEVERITY_THRESHOLDS.GRAVE.max * 100}% (${(si * 100).toFixed(1)}%). Riesgo muy alto de vuelco.`
                            : 'Evento grave según clasificación.';
                    } else if (severity === 'moderada') {
                        category = '🟡 Moderado';
                        categoryDescription = si && !isNaN(si) && si > 0
                            ? `Índice entre ${SEVERITY_THRESHOLDS.GRAVE.max * 100}-${SEVERITY_THRESHOLDS.MODERADA.max * 100}% (${(si * 100).toFixed(1)}%). Requiere atención.`
                            : 'Evento moderado según clasificación.';
                    } else {
                        category = '🟢 Leve';
                        categoryDescription = si && !isNaN(si) && si > 0
                            ? `Índice > ${SEVERITY_THRESHOLDS.MODERADA.max * 100}% (${(si * 100).toFixed(1)}%). Evento de bajo riesgo.`
                            : 'Evento leve según clasificación.';
                    }

                    const sessionVehicleId = e.Session.vehicleId;
                    const sessionVehicle = e.Session.Vehicle;
                    const vehicleName = sessionVehicle?.name || sessionVehicle?.identifier || 'unknown';

                    const severityOriginal = (e as { displayData?: { severity?: string }; details?: Record<string, unknown> }).displayData?.severity ?? (e as { details?: { severity?: string } }).details?.severity;
                    // ✅ LOG CRÍTICO: Verificar clasificación de severidad
                    if (severity !== 'leve' && severity !== 'moderada' && severity !== 'grave') {
                        logger.warn('⚠️ Severidad inesperada detectada', {
                            eventId: e.id,
                            severity,
                            si,
                            category,
                            severityOriginal: severityOriginal
                        });
                    }

                    // ✅ LOG DETALLADO: Muestra distribución de SI por severidad (solo primeros 20 eventos)
                    if (eventosProcesados.length < 20) {
                        logger.debug('🔍 Clasificación de evento', {
                            eventId: e.id,
                            si,
                            severity,
                            category,
                            severityOriginal: severityOriginal,
                            siPercent: si ? (si * 100).toFixed(1) + '%' : 'N/A'
                        });
                    }

                    return {
                        id: e.id,
                        lat: e.lat,
                        lng: e.lon,
                        timestamp: e.timestamp.toISOString(),
                        vehicleId: sessionVehicleId,
                        vehicleName,
                        type: e.type,
                        severity,
                        category, // ✅ NUEVO: Categoría mejorada
                        categoryDescription, // ✅ NUEVO: Descripción de categoría
                        rotativo: e.rotativoState === 1,
                        location: `${e.lat?.toFixed(4) ?? '0.0000'}, ${e.lon?.toFixed(4) ?? '0.0000'}`,
                        si: si, // ✅ NUEVO: Incluir SI para análisis posterior
                        // ✅ CORRECCIÓN: Incluir información de velocidad y violación
                        speed: eventSpeed && eventSpeed > 0 ? eventSpeed : null,  // ✅ Devolver null en lugar de 0
                        speedLimit: speedLimit,
                        speedExcess: speedExcess,
                        speedViolationType: speedViolationType,
                        hasSpeedViolation: speedViolationType !== null
                    };
                }));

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

                const clusters = hotspotClusteringService.clusterEventsFallback(filteredEvents, clusterRadius, timeWindowSeconds) as Record<string, unknown>[];
                filteredClusters = clusters.filter(cluster => (cluster.frequency as number) >= minFrequency);
                eventosProcesados = filteredEvents;
            }
        }

        if (mode === 'single' && filteredClusters.length > 0) {
            const singleEvents: Record<string, unknown>[] = [];
            filteredClusters.forEach(cluster => {
                ((cluster.event_list as Record<string, unknown>[]) || []).forEach((e: Record<string, unknown>, idx: number) => {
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

        // ✅ Si PostGIS devolvió 0 clusters pero SÍ hay eventos de estabilidad: agrupar con clustering JS (clusterEventsFallback)
        // para obtener un ranking real de zonas, no una lista plana de eventos.
        if (filteredClusters.length === 0 && totalEventsBeforeClustering > 0) {
            try {
                const uniqueVehicleIdsFallback = vehicleIds && vehicleIds.length > 0
                    ? Array.from(new Set(vehicleIds.filter(Boolean)))
                    : [];
                const severityVal = mapSeverityFilter(severityFilter);
                const severityIn: string[] | undefined = severityVal
                    ? (severityFilter === 'grave' ? ['CRÍTICA', 'CRITICA', 'GRAVE', 'G'] : severityFilter === 'moderada' ? ['MODERADA', 'MODERADO', 'M'] : severityFilter === 'leve' ? ['LEVE', 'L'] : [severityVal])
                    : undefined;

                const eventosDB = await prisma.stability_events.findMany({
                    where: {
                        lat: { not: 0 },
                        lon: { not: 0 },
                        ...(dateFrom ? { timestamp: { gte: dateFrom } } : {}),
                        ...(dateToExclusive ? { timestamp: { lte: dateToExclusive } } : {}),
                        ...(severityIn && severityIn.length > 0 ? { severity: { in: severityIn } } : {}),
                        ...(rotativoFilter === 'on' ? { rotativoState: 1 } : rotativoFilter === 'off' ? { rotativoState: 0 } : {}),
                        ...(turnDirectionFilter !== 'all' ? { turn_direction: turnDirectionFilter } : {}),
                        ...(eventTypeFilter !== 'all' ? { type: { contains: eventTypeFilter, mode: 'insensitive' as const } } : {}),
                        Session: {
                            organizationId,
                            ...(uniqueVehicleIdsFallback.length > 0 ? { vehicleId: { in: uniqueVehicleIdsFallback } } : {})
                        }
                    },
                    select: {
                        id: true, lat: true, lon: true, timestamp: true, type: true, details: true,
                        severity: true, rotativoState: true, turn_direction: true, speed: true,
                        Session: { select: { vehicleId: true, Vehicle: { select: { name: true, identifier: true } } } }
                    },
                    take: MAX_EVENTS_FOR_CLUSTERING,
                    orderBy: { timestamp: 'desc' }
                });

                const eventos = eventosDB.map((e) => {
                    const details = (e.details as Record<string, unknown>) || {};
                    const detailsValores2 = (details.valores as Record<string, unknown>) || {};
                    const si = (detailsValores2.si ?? details.si ?? 0) as number;
                    const severity = classifySeverityFromSILower(si, (e as Record<string, unknown>).severity as string | undefined);
                    const vehicleName = e.Session?.Vehicle?.name || e.Session?.Vehicle?.identifier || 'unknown';
                    return {
                        id: e.id,
                        lat: e.lat,
                        lng: e.lon,
                        lon: e.lon,
                        timestamp: e.timestamp instanceof Date ? e.timestamp.toISOString() : String(e.timestamp),
                        type: e.type,
                        severity,
                        vehicleId: e.Session.vehicleId,
                        vehicleName,
                        turnDirection: e.turn_direction,
                        speed: e.speed,
                        details,
                        rotativo: e.rotativoState === 1,
                        location: `${Number(e.lat).toFixed(4)}, ${Number(e.lon).toFixed(4)}`
                    };
                });

                let filteredEvents = eventos;
                if (rotativoFilter !== 'all') {
                    filteredEvents = filteredEvents.filter(e => rotativoFilter === 'on' ? e.rotativo : !e.rotativo);
                }
                if (severityFilter !== 'all') {
                    filteredEvents = filteredEvents.filter(e => e.severity === severityFilter);
                }
                if (filteredEvents.length > MAX_EVENTS_FOR_CLUSTERING) {
                    filteredEvents = filteredEvents
                        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                        .slice(0, MAX_EVENTS_FOR_CLUSTERING);
                    logger.warn('[Hotspots] Truncando eventos para fallback clustering', { total: eventos.length, kept: filteredEvents.length });
                }

                const clusters = hotspotClusteringService.clusterEventsFallback(filteredEvents, Math.max(20, clusterRadius), timeWindowSeconds) as Record<string, unknown>[];
                filteredClusters = clusters.filter((c: Record<string, unknown>) => ((c.frequency as number) || 0) >= minFrequency);
                eventosProcesados = filteredClusters.flatMap((c: Record<string, unknown>) => (c.events as Record<string, unknown>[]) || []);
                logger.info('[Hotspots] Clustering JS (fallback): zonas agrupadas por proximidad', { clusters: filteredClusters.length, eventos: eventosProcesados.length });
            } catch (err) {
                logger.warn('[Hotspots] Error en fallback de clustering JS sobre eventos de estabilidad', { error: err });
            }
        }

        // Fallback a excesos de velocidad solo si siguen sin clusters
        if (filteredClusters.length === 0) {
            try {
                const { analizarVelocidades } = await import('../services/speedAnalyzer');
                const analisis = await analizarVelocidades([]);
                const excesos = analisis.excesos || [];

                logger.info('[Hotspots] Usando excesos de velocidad como eventos críticos de fallback', { total: excesos.length });

                const eventosVel = (excesos as unknown as Record<string, unknown>[]).map((ex: Record<string, unknown>) => ({
                    id: ex.id || `${ex.sessionId}_${ex.timestamp}`,
                    lat: ex.lat,
                    lng: ex.lon || ex.lng,
                    timestamp: new Date(ex.timestamp as string | number).toISOString(),
                    vehicleId: ex.vehicleId,
                    vehicleName: ex.vehicleName || ex.vehicleId,
                    eventType: 'EXCESO_VELOCIDAD',
                    severity: (ex.excess as number) > 20 ? 'grave' : 'leve',
                    si: 0,
                    rotativo: !!ex.justificado,
                    location: `${Number(ex.lat).toFixed(4)}, ${Number(ex.lon || ex.lng).toFixed(4)}`
                })).filter((e: Record<string, unknown>) => Number.isFinite(e.lat) && Number.isFinite(e.lng));

                const clustersVel = hotspotClusteringService.clusterEvents(eventosVel, Math.max(20, clusterRadius), timeWindowSeconds) as Record<string, unknown>[];
                filteredClusters = clustersVel.length > 0 ? clustersVel : eventosVel.map((e: Record<string, unknown>, idx: number) => ({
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
            const aWeight = (a.frequency as number) * (severityWeight[a.dominantSeverity as string] || 1);
            const bWeight = (b.frequency as number) * (severityWeight[b.dominantSeverity as string] || 1);
            return bWeight - aWeight;
        });

        const totalEventos = eventosProcesados.length;
        logger.info(`Clusters creados: ${filteredClusters.length} de ${totalEventos} eventos procesados`);

        // ✅ CORRECCIÓN: Usar el total de eventos ANTES del clustering para las estadísticas
        // Esto muestra el total real de eventos que cumplen con los filtros, no solo los que forman clusters
        const totalEventsForStats = totalEventsBeforeClustering > 0 ? totalEventsBeforeClustering : totalEventos;

        // ✅ CORRECCIÓN: Calcular estadísticas desde eventos procesados si no hay datos previos
        let severityStatsForResponse = totalEventsBeforeClustering > 0 ? totalEventsBySeverity : {
            grave: eventosProcesados.filter(e => {
                const sev = ((e.severity as string) || '').toLowerCase().trim();
                return sev === 'grave' || sev === 'crítica' || sev === 'critica';
            }).length,
            moderada: eventosProcesados.filter(e => {
                const sev = ((e.severity as string) || '').toLowerCase().trim();
                return sev === 'moderada' || sev === 'moderado';
            }).length,
            leve: eventosProcesados.filter(e => {
                const sev = ((e.severity as string) || '').toLowerCase().trim();
                return sev === 'leve' || sev === '' || !e.severity;
            }).length
        };

        // ✅ CORRECCIÓN CRÍTICA: Ajustar estadísticas si no suman el total
        let statsSum = severityStatsForResponse.grave + severityStatsForResponse.moderada + severityStatsForResponse.leve;
        const diferenciaStats = totalEventsForStats - statsSum;

        if (diferenciaStats > 0) {
            // Si hay diferencia, los eventos sin clasificar se cuentan como "leve"
            severityStatsForResponse.leve += diferenciaStats;
            statsSum = severityStatsForResponse.grave + severityStatsForResponse.moderada + severityStatsForResponse.leve;
            logger.warn('⚠️ Ajustando estadísticas: eventos sin severidad clasificados como "leve"', {
                diferencia: diferenciaStats,
                leveAntes: severityStatsForResponse.leve - diferenciaStats,
                leveDespues: severityStatsForResponse.leve
            });
        }

        // ✅ LOG CRÍTICO: Verificar que las estadísticas sumen correctamente
        const eventosGrave = eventosProcesados.filter(e => {
            const sev = ((e.severity as string) || '').toLowerCase().trim();
            return sev === 'grave' || sev === 'crítica' || sev === 'critica';
        });
        const eventosModerada = eventosProcesados.filter(e => {
            const sev = ((e.severity as string) || '').toLowerCase().trim();
            return sev === 'moderada' || sev === 'moderado';
        });
        const eventosLeve = eventosProcesados.filter(e => {
            const sev = ((e.severity as string) || '').toLowerCase().trim();
            return sev === 'leve' || sev === '' || !e.severity;
        });

        const siGrave = eventosGrave.map(e => e.si as number).filter(si => si !== undefined && !isNaN(si) && si > 0);
        const siModerada = eventosModerada.map(e => e.si as number).filter(si => si !== undefined && !isNaN(si) && si > 0);
        const siLeve = eventosLeve.map(e => e.si as number).filter(si => si !== undefined && !isNaN(si) && si > 0);

        logger.info('📊 Estadísticas de severidad calculadas (desde eventos procesados)', {
            grave: severityStatsForResponse.grave,
            moderada: severityStatsForResponse.moderada,
            leve: severityStatsForResponse.leve,
            total: totalEventsForStats,
            sum: statsSum,
            diferencia: totalEventsForStats - statsSum,
            eventosProcesadosTotal: eventosProcesados.length,
            distribucionSI: {
                grave: siGrave.length > 0 ? {
                    min: Math.min(...siGrave),
                    max: Math.max(...siGrave),
                    avg: siGrave.reduce((a, b) => a + b, 0) / siGrave.length,
                    count: siGrave.length
                } : null,
                moderada: siModerada.length > 0 ? {
                    min: Math.min(...siModerada),
                    max: Math.max(...siModerada),
                    avg: siModerada.reduce((a, b) => a + b, 0) / siModerada.length,
                    count: siModerada.length
                } : null,
                leve: siLeve.length > 0 ? {
                    min: Math.min(...siLeve),
                    max: Math.max(...siLeve),
                    avg: siLeve.reduce((a, b) => a + b, 0) / siLeve.length,
                    count: siLeve.length
                } : null
            },
            eventosProcesadosSample: eventosProcesados.slice(0, 20).map(e => ({
                id: (e.id as string | undefined)?.substring(0, 8) || 'N/A',
                severity: e.severity,
                severityLower: ((e.severity as string) || '').toLowerCase().trim(),
                si: e.si,
                siPercent: e.si ? ((e.si as number) * 100).toFixed(1) + '%' : 'N/A',
                category: e.category || 'N/A'
            }))
        });

        const responsePayload = {
            success: true,
            data: {
                clusters: filteredClusters,
                total_events: totalEventsForStats, // ✅ Total de eventos que cumplen filtros (no solo los que forman clusters)
                totalClusters: filteredClusters.length,
                // ✅ CORRECCIÓN: Incluir estadísticas por severidad del total de eventos
                statistics: {
                    totalEvents: totalEventsForStats,
                    totalClusters: filteredClusters.length,
                    grave: severityStatsForResponse.grave,
                    moderada: severityStatsForResponse.moderada,
                    leve: severityStatsForResponse.leve,
                    // ✅ MEJORA: Incluir eventos sin coordenadas para transparencia
                    eventsWithoutCoords,
                    totalEventsIncludingNoCoords: totalEventsForStats + eventsWithoutCoords
                },
                // ✅ MEJORA: Incluir lista de eventos sin coordenadas GPS válidas (máximo 100)
                eventsWithoutCoords: eventsWithoutCoordsList,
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
        
        // ✅ DEBUG: Log antes de enviar respuesta
        logger.info('📤 Enviando respuesta critical-points', {
            success: responsePayload.success,
            hasData: !!responsePayload.data,
            clustersCount: responsePayload.data?.clusters?.length || 0,
            totalEvents: responsePayload.data?.total_events || 0,
            totalClusters: responsePayload.data?.totalClusters || 0,
            hasStatistics: !!responsePayload.data?.statistics,
            responsePayloadKeys: Object.keys(responsePayload),
            responsePayloadDataKeys: responsePayload.data ? Object.keys(responsePayload.data) : [],
            responsePayloadStringified: JSON.stringify(responsePayload).substring(0, 500),
            responsePayloadType: typeof responsePayload,
            responsePayloadIsEmpty: typeof responsePayload === 'object' && Object.keys(responsePayload).length === 0
        });
        
        // ✅ CORRECCIÓN: Verificar que responsePayload no esté vacío antes de enviar
        if (!responsePayload || (typeof responsePayload === 'object' && Object.keys(responsePayload).length === 0)) {
            logger.error('❌ [critical-points] responsePayload está vacío antes de enviar', {
                responsePayload,
                cacheKey
            });
            return sendError(res, 'Error interno: respuesta vacía', 500, 'EMPTY_RESPONSE');
        }
        
        // ✅ CORRECCIÓN P1: Usar formato estandarizado
        try {
            logger.info('[Hotspots] critical-points timing', { elapsedMs: Date.now() - t0Critical, clustersCount: responsePayload.data?.clusters?.length ?? 0 });
            if (responsePayload.success && responsePayload.data) {
                sendSuccess(res, responsePayload.data);
            } else {
                sendSuccess(res, responsePayload);
            }
        } catch (jsonError) {
            logger.error('❌ [critical-points] Error al serializar JSON', {
                error: jsonError instanceof Error ? jsonError.message : String(jsonError),
                responsePayload: JSON.stringify(responsePayload).substring(0, 500)
            });
            return sendError(res, 'Error serializando respuesta', 500, 'SERIALIZATION_ERROR');
        }

    } catch (error) {
        logger.error('Error obteniendo puntos críticos:', error);
        sendError(res, (error as Error).message || 'Error interno del servidor', 500, 'CRITICAL_POINTS_ERROR');
    }
});

/**
 * GET /api/hotspots/ranking
 * Obtiene ranking de zonas críticas ordenadas por frecuencia y gravedad
 * ACTUALIZADO: Usa eventDetector con índice SI
 * 06/Nov/2025: Añadida validación organizationId (ChatGPT P0 CRÍTICO)
 */
router.get('/ranking', authenticate, requireOrg, unifiedCacheMiddleware, async (req, res) => {
    const t0Ranking = Date.now();
    try {
        // ✅ CORRECCIÓN P0: Usar organizationId validado por middleware (sin fallback)
        const organizationId = req.orgId;

        // 🔍 LOGGING DIAGNÓSTICO: Capturar usuario y parámetros
        const userInfo = {
            userId: (req as AuthRequest).user?.id,
            email: (req as AuthRequest).user?.email,
            role: (req as AuthRequest).user?.role,
            organizationId: (req as AuthRequest).user?.organizationId,
            orgIdFromMiddleware: req.orgId,
            finalOrgId: organizationId
        };
        logger.info('🔍 [DIAGNÓSTICO] Petición /ranking recibida', {
            ...userInfo,
            queryParams: req.query,
            timestamp: new Date().toISOString()
        });
        
        if (!organizationId) {
            logger.error('Organization ID no encontrado en /ranking');
            return sendValidationError(res, 'Organization ID requerido');
        }
        const limit = Math.min(500, Math.max(1, parseInt(req.query.limit as string) || 100));
        const severityFilter = (req.query.severity as string) || 'all';
        const rotativoFilter = (req.query.rotativoOn as string) || 'all';
        const vehicleIds = normalizeVehicleIdsParam(req.query.vehicleIds);
        const startDate = req.query.startDate as string | undefined;
        const endDate = req.query.endDate as string | undefined;
        const forceRefresh = (req.query.force as string) === 'true' || (req.query.forceRefresh as string) === 'true';
        // ✅ NUEVO: Filtros de dirección y tipo de evento
        // ✅ Normalizar valores del query (pueden ser string o array en Express)
        // Asegurar que siempre sean strings válidos, nunca objetos
        const turnDirectionRaw = req.query.turnDirection;
        let turnDirectionFilter = 'all';
        if (turnDirectionRaw) {
            if (Array.isArray(turnDirectionRaw)) {
                const first = turnDirectionRaw[0];
                turnDirectionFilter = (typeof first === 'string' && first.trim().length > 0) ? first.trim() : 'all';
            } else if (typeof turnDirectionRaw === 'string' && turnDirectionRaw.trim().length > 0) {
                turnDirectionFilter = turnDirectionRaw.trim();
            }
        }
        const eventTypeRaw = req.query.eventType;
        let eventTypeFilter = 'all';
        if (eventTypeRaw) {
            if (Array.isArray(eventTypeRaw)) {
                const first = eventTypeRaw[0];
                eventTypeFilter = (typeof first === 'string' && first.trim().length > 0) ? first.trim() : 'all';
            } else if (typeof eventTypeRaw === 'string' && eventTypeRaw.trim().length > 0) {
                eventTypeFilter = eventTypeRaw.trim();
            }
        }

        // ✅ CORRECCIÓN CRÍTICA: Reutilizar clusters de critical-points directamente desde cache
        // Esto asegura que el ranking muestre exactamente los mismos clusters que el mapa
        logger.info('Obteniendo ranking de hotspots - reutilizando clusters de critical-points', { organizationId, limit });

        // ✅ Usar los mismos parámetros que critical-points
        const minFrequency = Number.isFinite(parseInt(req.query.minFrequency as string))
            ? parseInt(req.query.minFrequency as string)
            : 1;
        const clusterRadius = Number.isFinite(parseFloat(req.query.clusterRadius as string))
            ? parseFloat(req.query.clusterRadius as string)
            : 30;
        const timeWindowSeconds = 10;
        const from = startDate;
        const to = endDate;

        const cacheKey = buildHotspotCacheKey('ranking', {
            organizationId,
            from: startDate,
            to: endDate,
            severity: severityFilter,
            rotativo: rotativoFilter,
            vehicleIds,
            limit,
            // ✅ NUEVO
            turnDirection: turnDirectionFilter,
            eventType: eventTypeFilter
        });

        // ✅ Intentar obtener clusters desde cache de critical-points primero
        const criticalPointsCacheKey = buildHotspotCacheKey('critical', {
            organizationId,
            from,
            to,
            severity: severityFilter,
            rotativo: rotativoFilter,
            vehicleIds,
            clusterRadius,
            minFrequency,
            mode: 'cluster',
            // ✅ NUEVO
            turnDirection: turnDirectionFilter,
            eventType: eventTypeFilter
        });

        let clusters: Record<string, unknown>[] = [];
        let clustersFromCache = false;
        let statisticsFromCriticalCache: { totalEvents?: number; totalClusters?: number; grave?: number; moderada?: number; leve?: number } | null = null;
        // Declarado en scope del handler para evitar ReferenceError si se referencia fuera del bloque
        let cachedCritical: { success: boolean; data: unknown } | null = null;

        if (!forceRefresh) {
            cachedCritical = await mapDataCache.get<{ success: boolean; data: unknown }>(criticalPointsCacheKey);
            if (cachedCritical && cachedCritical.data) {
                const cData = cachedCritical.data as Record<string, unknown>;
                if (cData.clusters && Array.isArray(cData.clusters)) {
                    clusters = cData.clusters as Record<string, unknown>[];
                    clustersFromCache = true;
                    if (cData.statistics) {
                        statisticsFromCriticalCache = cData.statistics as unknown as typeof statisticsFromCriticalCache;
                    }
                    logger.info(`✅ Reutilizando ${clusters.length} clusters desde cache de critical-points`, {
                        cacheKey: criticalPointsCacheKey,
                        clustersCount: clusters.length,
                        firstCluster: clusters[0] ? {
                            id: clusters[0].id,
                            frequency: clusters[0].frequency,
                            totalEvents: clusters[0].totalEvents || clusters[0].frequency
                        } : null
                    });
                }
            }
        } else {
            logger.debug('[Hotspots] Force refresh activado en ranking, ignorando cache de critical-points', { cacheKey: criticalPointsCacheKey });
        }

        if (!clustersFromCache) {
            try {
                // ✅ Usar exactamente la misma función que critical-points
                clusters = (await hotspotClusteringService.clusterEventsPostGIS(
                    organizationId,
                    clusterRadius,
                    minFrequency,
                    timeWindowSeconds,
                    {
                        from: startDate,
                        to: endDate,
                        vehicleIds,
                        severity: severityFilter !== 'all' ? severityFilter : undefined,
                        rotativo: rotativoFilter,
                        // ✅ NUEVO: Filtros de dirección y tipo
                        turnDirection: turnDirectionFilter !== 'all' ? turnDirectionFilter : undefined,
                        eventType: eventTypeFilter !== 'all' ? eventTypeFilter : undefined
                    }
                )) as Record<string, unknown>[];

                logger.info(`Ranking con PostGIS: ${clusters.length} clusters encontrados`);
                
                // ✅ Si PostGIS devolvió 0 clusters pero SÍ hay eventos: usar clustering JS (mismo fallback que critical-points)
                if (clusters.length === 0) {
                    try {
                        const startNorm = startDate || endDate;
                        const endNorm = endDate || startDate;
                        const { dateFrom, dateToExclusive } = parseDateRangeForFilter(startNorm, endNorm);
                        const uniqueVehicleIdsRanking = vehicleIds && vehicleIds.length > 0
                            ? Array.from(new Set(vehicleIds.filter(Boolean)))
                            : [];
                        const severityValRanking = mapSeverityFilter(severityFilter);
                        const severityInRanking: string[] | undefined = severityValRanking
                            ? (severityFilter === 'grave' ? ['CRÍTICA', 'CRITICA', 'GRAVE', 'G'] : severityFilter === 'moderada' ? ['MODERADA', 'MODERADO', 'M'] : severityFilter === 'leve' ? ['LEVE', 'L'] : [severityValRanking])
                            : undefined;

                        const countConditionsRanking: Prisma.Sql[] = [
                            Prisma.sql`(se.geog IS NOT NULL OR (se.lat != 0 AND se.lon != 0 AND se.lat IS NOT NULL AND se.lon IS NOT NULL))`,
                            Prisma.sql`s."organizationId" = ${organizationId}`
                        ];
                        if (dateFrom) {
                            countConditionsRanking.push(Prisma.sql`se.timestamp >= ${dateFrom}`);
                        }
                        if (dateToExclusive) {
                            countConditionsRanking.push(Prisma.sql`se.timestamp < ${dateToExclusive}`);
                        }
                        if (uniqueVehicleIdsRanking.length > 0) {
                            const vehicleListRanking = uniqueVehicleIdsRanking.map(id => Prisma.sql`${id}`);
                            countConditionsRanking.push(Prisma.sql`s."vehicleId" = ANY(ARRAY[${Prisma.join(vehicleListRanking, ', ')}]::text[])`);
                        }
                        if (severityValRanking) {
                            countConditionsRanking.push(Prisma.sql`UPPER(se.severity) = ${severityValRanking}`);
                        }
                        if (rotativoFilter && rotativoFilter !== 'all') {
                            const rotativoValue = rotativoFilter === 'on' ? 1 : 0;
                            countConditionsRanking.push(Prisma.sql`COALESCE(se."rotativoState", 0) = ${rotativoValue}`);
                        }
                        if (turnDirectionFilter && turnDirectionFilter !== 'all') {
                            countConditionsRanking.push(Prisma.sql`se.turn_direction = ${turnDirectionFilter}`);
                        }
                        if (eventTypeFilter && eventTypeFilter !== 'all') {
                            const likePattern = `%${eventTypeFilter}%`;
                            countConditionsRanking.push(Prisma.sql`se.type LIKE ${likePattern}`);
                        }
                        
                        const countWhereClauseRanking = Prisma.join(countConditionsRanking, ' AND ');
                        const eventCountRanking = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
                            SELECT COUNT(*)::bigint as count
                            FROM stability_events se
                            JOIN "Session" s ON se."session_id" = s.id
                            WHERE ${countWhereClauseRanking}
                        `);
                        const totalEventsRanking = eventCountRanking && eventCountRanking.length > 0 ? Number(eventCountRanking[0].count) : 0;
                        
                        if (totalEventsRanking > 0) {
                            logger.info(`Ranking: PostGIS devolvió 0 clusters pero hay ${totalEventsRanking} eventos, usando clustering JS`);
                            
                            const eventosDBRanking = await prisma.stability_events.findMany({
                                where: {
                                    lat: { not: 0 },
                                    lon: { not: 0 },
                                    ...(dateFrom ? { timestamp: { gte: dateFrom } } : {}),
                                    ...(dateToExclusive ? { timestamp: { lt: dateToExclusive } } : {}),
                                    ...(severityInRanking && severityInRanking.length > 0 ? { severity: { in: severityInRanking } } : {}),
                                    ...(rotativoFilter === 'on' ? { rotativoState: 1 } : rotativoFilter === 'off' ? { rotativoState: 0 } : {}),
                                    ...(turnDirectionFilter !== 'all' ? { turn_direction: turnDirectionFilter } : {}),
                                    ...(eventTypeFilter !== 'all' ? { type: { contains: eventTypeFilter, mode: 'insensitive' as const } } : {}),
                                    Session: {
                                        organizationId,
                                        ...(uniqueVehicleIdsRanking.length > 0 ? { vehicleId: { in: uniqueVehicleIdsRanking } } : {})
                                    }
                                },
                                select: {
                                    id: true, lat: true, lon: true, timestamp: true, type: true, details: true,
                                    severity: true, rotativoState: true, turn_direction: true, speed: true,
                                    Session: { select: { vehicleId: true, Vehicle: { select: { name: true, identifier: true } } } }
                                },
                                take: MAX_EVENTS_FOR_CLUSTERING,
                                orderBy: { timestamp: 'desc' }
                            });

                            const eventosRanking = eventosDBRanking.map((e) => {
                                const details = (e.details as Record<string, unknown>) || {};
                                const detailsValores = (details.valores as Record<string, unknown>) || {};
                                const si = (detailsValores.si ?? details.si ?? 0) as number;
                                const severity = classifySeverityFromSILower(si, (e as Record<string, unknown>).severity as string | undefined);
                                const vehicleName = e.Session?.Vehicle?.name || e.Session?.Vehicle?.identifier || 'unknown';
                                return {
                                    id: e.id,
                                    lat: e.lat,
                                    lng: e.lon,
                                    lon: e.lon,
                                    timestamp: e.timestamp instanceof Date ? e.timestamp.toISOString() : String(e.timestamp),
                                    type: e.type,
                                    severity,
                                    vehicleId: e.Session.vehicleId,
                                    vehicleName,
                                    turnDirection: e.turn_direction,
                                    speed: e.speed,
                                    details,
                                    rotativo: e.rotativoState === 1,
                                    location: `${Number(e.lat).toFixed(4)}, ${Number(e.lon).toFixed(4)}`
                                };
                            });

                            let filteredEventsRanking = eventosRanking;
                            if (rotativoFilter !== 'all') {
                                filteredEventsRanking = filteredEventsRanking.filter(e => rotativoFilter === 'on' ? e.rotativo : !e.rotativo);
                            }
                            if (severityFilter !== 'all') {
                                filteredEventsRanking = filteredEventsRanking.filter(e => e.severity === severityFilter);
                            }
                            if (filteredEventsRanking.length > MAX_EVENTS_FOR_CLUSTERING) {
                                filteredEventsRanking = filteredEventsRanking
                                    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                                    .slice(0, MAX_EVENTS_FOR_CLUSTERING);
                            }

                            const clustersJS = hotspotClusteringService.clusterEventsFallback(filteredEventsRanking, Math.max(20, clusterRadius), timeWindowSeconds) as Record<string, unknown>[];
                            clusters = clustersJS.filter((c: Record<string, unknown>) => ((c.frequency as number) || 0) >= minFrequency);
                            logger.info(`Ranking: Clustering JS generó ${clusters.length} zonas`, { eventos: filteredEventsRanking.length });
                        }
                    } catch (fallbackErr) {
                        logger.warn('[Hotspots] Error en fallback de clustering JS para ranking', { error: fallbackErr });
                    }
                }
            } catch (postgisError: unknown) {
                const pgErr = postgisError instanceof Error ? postgisError : new Error(String(postgisError));
                logger.error('Error en PostGIS clustering para ranking:', {
                    message: pgErr.message,
                    code: (postgisError as Record<string, unknown>).code,
                    stack: pgErr.stack?.split('\n').slice(0, 10).join('\n')
                });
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
        }

        // ✅ Asegurar que todos los clusters tengan severity_counts correctos ANTES de filtrar
        // ✅ CORRECCIÓN: Normalizar event_list/events para compatibilidad entre PostGIS y clustering JS
        clusters = clusters.map(cluster => {
            // Normalizar: PostGIS usa event_list, clustering JS usa events
            const eventList = cluster.event_list || cluster.events || [];
            if (!cluster.event_list && cluster.events) {
                cluster.event_list = cluster.events;
            }
            
            // Si no tiene severity_counts, calcularlo desde los eventos
            if (!cluster.severity_counts && eventList && Array.isArray(eventList) && eventList.length > 0) {
                const grave = eventList.filter((e: Record<string, unknown>) => {
                    const sev = ((e.severity as string) || '').toLowerCase() || 'leve';
                    return sev === 'grave' || sev === 'crítica';
                }).length;
                const moderada = eventList.filter((e: Record<string, unknown>) => {
                    const sev = ((e.severity as string) || '').toLowerCase() || 'leve';
                    return sev === 'moderada';
                }).length;
                const leve = eventList.filter((e: Record<string, unknown>) => {
                    const sev = ((e.severity as string) || '').toLowerCase() || 'leve';
                    return sev === 'leve';
                }).length;

                cluster.severity_counts = {
                    grave,
                    moderada,
                    leve
                };
            }

            // ✅ CORRECCIÓN CRÍTICA: frequency es el total de eventos (ej: 13)
            // severity_counts debe sumar exactamente frequency
            const totalEventsInCluster = (cluster.frequency as number) || 0;
            const sc = cluster.severity_counts as Record<string, number> | undefined;
            let graveCount = sc?.grave || 0;
            let moderadaCount = sc?.moderada || 0;
            let leveCount = sc?.leve || 0;
            const currentSum = graveCount + moderadaCount + leveCount;

            // ✅ Si los conteos NO suman el total, ajustar proporcionalmente
            if (currentSum !== totalEventsInCluster && totalEventsInCluster > 0) {
                if (currentSum > 0) {
                    // Mantener proporciones pero escalar al total
                    const graveRatio = graveCount / currentSum;
                    const moderadaRatio = moderadaCount / currentSum;

                    graveCount = Math.round(totalEventsInCluster * graveRatio);
                    moderadaCount = Math.round(totalEventsInCluster * moderadaRatio);
                    leveCount = totalEventsInCluster - graveCount - moderadaCount;
                } else {
                    // Si no hay conteos, asumir todos leves
                    leveCount = totalEventsInCluster;
                }

                cluster.severity_counts = {
                    grave: graveCount,
                    moderada: moderadaCount,
                    leve: leveCount
                };
            }

            cluster.totalEvents = totalEventsInCluster;

            return cluster;
        });

        // ✅ Aplicar filtro de minFrequency DESPUÉS de calcular totalEvents
        const clustersBeforeFilter = clusters.length;
        clusters = clusters.filter(cluster => {
            const eventCount = (cluster.totalEvents as number) || (cluster.frequency as number) || 0;
            const passes = eventCount >= minFrequency;
            if (!passes && clustersBeforeFilter > 0) {
                logger.debug('Cluster filtrado por minFrequency', {
                    clusterId: cluster.id,
                    eventCount,
                    minFrequency,
                    frequency: cluster.frequency,
                    totalEvents: cluster.totalEvents
                });
            }
            return passes;
        });
        logger.info(`Clusters después de filtrar por minFrequency (${minFrequency}): ${clusters.length} de ${clustersBeforeFilter}`, {
            minFrequency,
            clustersBefore: clustersBeforeFilter,
            clustersAfter: clusters.length,
            sampleCluster: clusters[0] ? {
                frequency: clusters[0].frequency,
                totalEvents: clusters[0].totalEvents,
                severity_counts: clusters[0].severity_counts
            } : null
        });

        // Ordenar por frecuencia y severidad
        clusters.sort((a, b) => {
            const severityWeight: Record<string, number> = { grave: 3, moderada: 2, leve: 1, normal: 0 };
            const aTotal = (a.totalEvents as number) || (a.frequency as number) || 0;
            const bTotal = (b.totalEvents as number) || (b.frequency as number) || 0;
            const aWeight = aTotal * (severityWeight[(a.dominantSeverity as string) || 'leve'] || 1);
            const bWeight = bTotal * (severityWeight[(b.dominantSeverity as string) || 'leve'] || 1);
            if (bWeight !== aWeight) return bWeight - aWeight;
            return bTotal - aTotal;
        });

        // ✅ LOG CRÍTICO: Ver qué pasa antes del map
        logger.info('🔍 ANTES DE GENERAR RANKING:', {
            clustersCount: clusters.length,
            limit,
            clustersToSlice: clusters.slice(0, limit).length,
            firstCluster: clusters[0] ? {
                id: clusters[0].id,
                frequency: clusters[0].frequency,
                totalEvents: clusters[0].totalEvents,
                location: clusters[0].location,
                lat: clusters[0].lat,
                lng: clusters[0].lng,
                hasLocation: !!clusters[0].location,
                hasLatLng: !!(clusters[0].lat && clusters[0].lng)
            } : null
        });

        const clustersForRanking = clusters.slice(0, limit);
        logger.info('🔍 CLUSTERS PARA RANKING:', {
            count: clustersForRanking.length,
            clusters: clustersForRanking.map(c => ({
                id: c.id,
                frequency: c.frequency,
                totalEvents: c.totalEvents,
                location: c.location,
                lat: c.lat,
                lng: c.lng
            }))
        });

        const ranking = clustersForRanking.map((cluster, index) => {
            const clusterLat = cluster.lat as number | undefined;
            const clusterLng = cluster.lng as number | undefined;
            const clusterSC = cluster.severity_counts as Record<string, number> | undefined;
            const rankingItem = {
                rank: index + 1,
                location: cluster.location || `${clusterLat?.toFixed(4) || '0.0000'}, ${clusterLng?.toFixed(4) || '0.0000'}`,
                totalEvents: (cluster.totalEvents as number) || (cluster.frequency as number) || 0,
                grave: clusterSC?.grave || 0,
                moderada: clusterSC?.moderada || 0,
                leve: clusterSC?.leve || 0,
                lat: clusterLat,
                lng: clusterLng,
                lastOccurrence: cluster.lastOccurrence,
                dominantSeverity: cluster.dominantSeverity || 'leve',
                // ✅ NUEVO: Incluir eventos y vehicleIds para el mapa
                events: cluster.events || [],
                vehicleIds: cluster.vehicleIds || [],
                id: cluster.id,
                frequency: (cluster.frequency as number) || (cluster.totalEvents as number) || 0,
                severity_counts: clusterSC
            };

            logger.debug(`Ranking item ${index + 1}:`, rankingItem);
            return rankingItem;
        });

        logger.info('🔍 RANKING GENERADO:', {
            rankingLength: ranking.length,
            ranking: ranking.slice(0, 3)
        });

        logger.info(`Ranking generado: ${ranking.length} zonas críticas de ${clusters.length} clusters`, {
            clustersCount: clusters.length,
            rankingCount: ranking.length,
            minFrequency,
            limit,
            firstCluster: clusters[0] ? {
                id: clusters[0].id,
                frequency: clusters[0].frequency,
                totalEvents: clusters[0].totalEvents,
                severity_counts: clusters[0].severity_counts,
                location: clusters[0].location,
                lat: clusters[0].lat,
                lng: clusters[0].lng
            } : null,
            firstRanking: ranking[0] ? {
                rank: ranking[0].rank,
                totalEvents: ranking[0].totalEvents,
                location: ranking[0].location,
                grave: ranking[0].grave,
                moderada: ranking[0].moderada,
                leve: ranking[0].leve
            } : null,
            allRanking: ranking.map(r => ({
                rank: r.rank,
                totalEvents: r.totalEvents,
                location: r.location
            }))
        });

        // ✅ LOG CRÍTICO: Si hay clusters pero no ranking, investigar
        if (clusters.length > 0 && ranking.length === 0) {
            logger.error('❌ ERROR CRÍTICO: Hay clusters pero el ranking está vacío', {
                clustersCount: clusters.length,
                rankingLength: ranking.length,
                limit,
                clustersBeforeSlice: clusters.length,
                clustersAfterSlice: clusters.slice(0, limit).length,
                clusters: clusters.map((c, idx) => ({
                    index: idx,
                    id: c.id,
                    frequency: c.frequency,
                    totalEvents: c.totalEvents,
                    hasLocation: !!c.location,
                    location: c.location,
                    hasLatLng: !!(c.lat && c.lng),
                    lat: c.lat,
                    lng: c.lng,
                    severity_counts: c.severity_counts
                })),
                rankingBeforeMap: clusters.slice(0, limit).length,
                firstClusterForRanking: clusters[0] ? {
                    frequency: clusters[0].frequency,
                    totalEvents: clusters[0].totalEvents,
                    location: clusters[0].location,
                    lat: clusters[0].lat,
                    lng: clusters[0].lng
                } : null
            });
        }

        // ✅ LOG CRÍTICO FINAL: Ver qué se está devolviendo
        logger.info('📤 Enviando respuesta de ranking', {
            rankingLength: ranking.length,
            clustersLength: clusters.length,
            limit,
            firstRankingItem: ranking[0] || null,
            responsePayload: {
                success: true,
                data: {
                    ranking: ranking.slice(0, 3), // Solo primeros 3 para log
                    total: clusters.length
                }
            }
        });

        // ✅ CORRECCIÓN P1: Calcular estadísticas agregadas en el backend (evitar cálculos redundantes en frontend)
        // ✅ CORRECCIÓN CRÍTICA: Usar totalEvents del cache de critical-points si está disponible
        // Esto muestra el total real de eventos que cumplen con los filtros, no solo los del ranking
        let totalEvents = 0;
        let totalGrave = 0;
        let totalModerada = 0;
        let totalLeve = 0;
        
        if (statisticsFromCriticalCache) {
            const stats = statisticsFromCriticalCache as { totalEvents?: number; grave?: number; moderada?: number; leve?: number };
            totalEvents = stats.totalEvents || 0;
            totalGrave = stats.grave || 0;
            totalModerada = stats.moderada || 0;
            totalLeve = stats.leve || 0;
            logger.info('✅ Usando estadísticas desde cache de critical-points', {
                totalEvents,
                totalGrave,
                totalModerada,
                totalLeve
            });
        } else {
            // Fallback: sumar eventos de todos los clusters (no solo del ranking)
            totalEvents = clusters.reduce((sum, cluster) => sum + ((cluster.totalEvents as number) || (cluster.frequency as number) || 0), 0);
            totalGrave = clusters.reduce((sum, cluster) => sum + (((cluster.severity_counts as Record<string, number>)?.grave) || 0), 0);
            totalModerada = clusters.reduce((sum, cluster) => sum + (((cluster.severity_counts as Record<string, number>)?.moderada) || 0), 0);
            totalLeve = clusters.reduce((sum, cluster) => sum + (((cluster.severity_counts as Record<string, number>)?.leve) || 0), 0);
            logger.info('⚠️ Calculando estadísticas desde clusters (fallback)', {
                totalEvents,
                totalGrave,
                totalModerada,
                totalLeve,
                clustersCount: clusters.length
            });
        }
        
        const totalClusters = clusters.length; // Total de clusters, no solo los del ranking

        const responsePayload = {
            success: true,
            data: {
                ranking,
                total: clusters.length,
                // ✅ CORRECCIÓN P1: Incluir estadísticas agregadas para evitar cálculos en frontend
                statistics: {
                    totalEvents,
                    totalClusters,
                    grave: totalGrave,
                    moderada: totalModerada,
                    leve: totalLeve
                },
                filters: {
                    severity: severityFilter,
                    minFrequency,
                    rotativo: rotativoFilter,
                    clusterRadius,
                    limit
                }
            }
        };
        mapDataCache.set(cacheKey, responsePayload, 5 * 60 * 1000);
        // ✅ CORRECCIÓN P1: Usar formato estandarizado
        logger.info('[Hotspots] ranking timing', { elapsedMs: Date.now() - t0Ranking, rankingCount: responsePayload.data?.ranking?.length ?? 0 });
        if (responsePayload.success && responsePayload.data) {
            sendSuccess(res, responsePayload.data);
        } else {
            sendSuccess(res, responsePayload);
        }

    } catch (error) {
        logger.error('Error obteniendo ranking de hotspots:', error);
        sendError(res, (error as Error).message || 'Error interno del servidor', 500, 'RANKING_ERROR');
    }
});

/**
 * GET /api/hotspots/summary
 * Bootstrap único: devuelve clusters + ranking + statistics en una respuesta.
 * Reduce a 1 request en lugar de critical-points + ranking.
 */
router.get('/summary', authenticate, requireOrg, unifiedCacheMiddleware, async (req, res) => {
    const t0Summary = Date.now();
    try {
        const organizationId = req.orgId;
        if (!organizationId) {
            return sendValidationError(res, 'Organization ID requerido');
        }
        const vehicleIds = normalizeVehicleIdsParam(req.query.vehicleIds);
        const severityFilter = (req.query.severity as string) || 'all';
        const minFrequency = Number.isFinite(parseInt(req.query.minFrequency as string)) ? parseInt(req.query.minFrequency as string) : 1;
        const rotativoFilter = (req.query.rotativoOn as string) || 'all';
        const clusterRadius = Number.isFinite(parseFloat(req.query.clusterRadius as string)) ? parseFloat(req.query.clusterRadius as string) : 30;
        const timeWindowSeconds = 10;
        const from = (req.query.from as string) || (req.query.startDate as string);
        const to = (req.query.to as string) || (req.query.endDate as string);
        const limit = Math.min(500, Math.max(1, parseInt(req.query.limit as string) || 200));
        const forceRefresh = (req.query.force as string) === 'true' || (req.query.forceRefresh as string) === 'true';

        let turnDirectionFilter = 'all';
        const turnDirectionRaw = req.query.turnDirection;
        if (turnDirectionRaw) {
            const first = Array.isArray(turnDirectionRaw) ? turnDirectionRaw[0] : turnDirectionRaw;
            turnDirectionFilter = (typeof first === 'string' && first.trim().length > 0) ? first.trim() : 'all';
        }
        let eventTypeFilter = 'all';
        const eventTypeRaw = req.query.eventType;
        if (eventTypeRaw) {
            const first = Array.isArray(eventTypeRaw) ? eventTypeRaw[0] : eventTypeRaw;
            eventTypeFilter = (typeof first === 'string' && first.trim().length > 0) ? first.trim() : 'all';
        }

        const cacheKey = buildHotspotCacheKey('summary', {
            organizationId,
            from,
            to,
            severity: severityFilter,
            rotativo: rotativoFilter,
            vehicleIds,
            clusterRadius,
            minFrequency,
            mode: 'cluster',
            limit,
            turnDirection: turnDirectionFilter,
            eventType: eventTypeFilter
        });

        if (!forceRefresh) {
            const cached = await mapDataCache.get<{ clusters: unknown[]; ranking: unknown[]; statistics: unknown }>(cacheKey);
            if (cached && Array.isArray(cached.clusters)) {
                logger.info('[Hotspots] summary cache hit', { cacheKey, clustersCount: cached.clusters?.length ?? 0 });
                logger.info('[Hotspots] summary timing', { elapsedMs: Date.now() - t0Summary, source: 'cache' });
                return sendSuccess(res, cached);
            }
        }

        const clusters = (await hotspotClusteringService.clusterEventsPostGIS(organizationId, clusterRadius, minFrequency, timeWindowSeconds, {
            from,
            to,
            vehicleIds,
            severity: severityFilter !== 'all' ? severityFilter : undefined,
            rotativo: rotativoFilter,
            turnDirection: turnDirectionFilter !== 'all' ? turnDirectionFilter : undefined,
            eventType: eventTypeFilter !== 'all' ? eventTypeFilter : undefined
        })) as Record<string, unknown>[];

        const normalizedClusters = clusters.map((cluster: Record<string, unknown>) => {
            const eventList = (cluster.event_list || cluster.events || []) as Record<string, unknown>[];
            if (!cluster.severity_counts && eventList.length > 0) {
                const grave = eventList.filter((e: Record<string, unknown>) => /grave|crítica|critica/i.test(String(e.severity || ''))).length;
                const moderada = eventList.filter((e: Record<string, unknown>) => /moderada|moderado/i.test(String(e.severity || ''))).length;
                const leve = Math.max(0, ((cluster.frequency as number) || 0) - grave - moderada);
                cluster.severity_counts = { grave, moderada, leve };
            }
            cluster.totalEvents = cluster.frequency || cluster.totalEvents || 0;
            return cluster;
        });

        const totalEvents = normalizedClusters.reduce((sum: number, c: Record<string, unknown>) => sum + ((c.totalEvents as number) || (c.frequency as number) || 0), 0);
        const totalGrave = normalizedClusters.reduce((sum: number, c: Record<string, unknown>) => sum + (((c.severity_counts as Record<string, number>)?.grave) || 0), 0);
        const totalModerada = normalizedClusters.reduce((sum: number, c: Record<string, unknown>) => sum + (((c.severity_counts as Record<string, number>)?.moderada) || 0), 0);
        const totalLeve = normalizedClusters.reduce((sum: number, c: Record<string, unknown>) => sum + (((c.severity_counts as Record<string, number>)?.leve) || 0), 0);

        const statistics = {
            totalEvents,
            totalClusters: normalizedClusters.length,
            grave: totalGrave,
            moderada: totalModerada,
            leve: totalLeve,
            eventsWithoutCoords: 0,
            totalEventsIncludingNoCoords: totalEvents
        };

        const sortedByFrequency = [...normalizedClusters].sort((a: Record<string, unknown>, b: Record<string, unknown>) => ((b.totalEvents as number) || (b.frequency as number) || 0) - ((a.totalEvents as number) || (a.frequency as number) || 0));
        const ranking = sortedByFrequency.slice(0, limit).map((cluster: Record<string, unknown>, idx: number) => ({
            rank: idx + 1,
            id: cluster.id,
            lat: cluster.lat,
            lng: cluster.lng,
            totalEvents: cluster.totalEvents || cluster.frequency || 0,
            frequency: cluster.frequency || cluster.totalEvents || 0,
            grave: ((cluster.severity_counts as Record<string, number>)?.grave) ?? 0,
            moderada: ((cluster.severity_counts as Record<string, number>)?.moderada) ?? 0,
            leve: ((cluster.severity_counts as Record<string, number>)?.leve) ?? 0,
            severity_counts: cluster.severity_counts,
            dominantSeverity: cluster.dominantSeverity,
            events: cluster.event_list || cluster.events || [],
            vehicleIds: cluster.vehicleIds || [],
            location: cluster.location
        }));

        const payload = { clusters: normalizedClusters, ranking, statistics };
        mapDataCache.set(cacheKey, payload, 5 * 60 * 1000);
        logger.info('[Hotspots] summary timing', { elapsedMs: Date.now() - t0Summary, clustersCount: normalizedClusters.length, rankingCount: ranking.length });
        sendSuccess(res, payload);
    } catch (error) {
        logger.error('Error obteniendo summary de hotspots:', error);
        sendError(res, (error as Error).message || 'Error interno del servidor', 500, 'HOTSPOTS_SUMMARY_ERROR');
    }
});

export default router;
