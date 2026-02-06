import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { unifiedCacheMiddleware } from '../middleware/optimization';
import { requireOrg } from '../middleware/requireOrg';
import { mapDataCache } from '../services/CacheService';
import { tomtomSpeedLimitsService } from '../services/TomTomSpeedLimitsService';
import { logger } from '../utils/logger';
import {
    classifySeverityFromSILower,
    normalizeSeverityLower,
    SEVERITY_THRESHOLDS
} from '../utils/severity';
import { sendSuccess, sendError, sendValidationError } from '../utils/apiResponse';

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
        // ✅ NUEVO: Filtros adicionales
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
        // ✅ NUEVO
        params.turnDirection ?? 'dir:all',
        params.eventType ?? 'type:all'
    ];
    return parts.join('|');
}

async function clusterEventsPostGIS(
    organizationId: string,
    radiusMeters: number = 20,
    minFrequency: number = 1,
    timeWindowSeconds: number = 10,
    filters: {
        from?: string;
        to?: string;
        vehicleIds?: string[];
        severity?: string;
        rotativo?: string;
        // ✅ NUEVO: Filtros por dirección y tipo de evento
        turnDirection?: string;
        eventType?: string;
    } = {}
): Promise<any[]> {
    const { from, to, vehicleIds, severity, rotativo, turnDirection, eventType } = filters;

    const fromDate = toDateOrUndefined(from);
    const toDate = toDateOrUndefined(to);
    const severityValue = mapSeverityFilter(severity);

    // ✅ CORRECCIÓN CRÍTICA: Aceptar eventos con coordenadas válidas (lat/lon) aunque no tengan geog
    // Muchos eventos tienen lat/lon pero no tienen geog poblado
    const conditions: Prisma.Sql[] = [
        Prisma.sql`(se.geog IS NOT NULL OR (se.lat != 0 AND se.lon != 0 AND se.lat IS NOT NULL AND se.lon IS NOT NULL))`,
        Prisma.sql`s."organizationId" = ${organizationId}`
    ];
    if (fromDate) {
        conditions.push(Prisma.sql`se.timestamp >= ${fromDate}`);
    }
    if (toDate) {
        // Incluir todo el día fin: usar inicio del día siguiente como límite (igual que critical-points)
        const endOfDayExclusive = new Date(toDate.getTime());
        endOfDayExclusive.setDate(endOfDayExclusive.getDate() + 1);
        conditions.push(Prisma.sql`se.timestamp <= ${endOfDayExclusive}`);
    }
    if (vehicleIds && vehicleIds.length > 0) {
        const uniqueVehicleIds = Array.from(new Set(vehicleIds.filter(Boolean)));
        if (uniqueVehicleIds.length > 0) {
            // ✅ CORRECCIÓN: Usar Prisma.join directamente dentro de Prisma.sql (patrón de UnifiedMetricsService)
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
    
    // ✅ NUEVO: Filtro por dirección de curva
    // Solo agregar si es un string válido (no undefined, null, 'all', o objeto)
    if (turnDirection && 
        turnDirection !== 'all' && 
        typeof turnDirection === 'string' &&
        turnDirection.trim().length > 0 &&
        turnDirection.trim() !== 'undefined' &&
        turnDirection.trim() !== 'null') {
        const safeValue = turnDirection.trim();
        conditions.push(Prisma.sql`se.turn_direction = ${safeValue}`);
    }
    
    // ✅ NUEVO: Filtro por tipo de evento específico
    // Solo agregar si es un string válido (no undefined, null, 'all', o objeto)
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
    // ✅ Límites: más clusters y más eventos por cluster para no cortar datos (alineado con BBDD)
    const eventSampleLimit = 100; // Eventos por cluster (antes 50)
    const clusterReturnLimit = 500; // Clusters máximos devueltos (antes 250)

    // Query PostGIS con ST_ClusterDBSCAN
    logger.debug('🔍 Ejecutando query PostGIS clusterEventsPostGIS', {
        radiusMeters: safeRadiusMeters,
        minPoints: safeMinPoints,
        eventSampleLimit,
        clusterReturnLimit
    });
    
    let clusteredEvents;
    try {
        // ✅ CORRECCIÓN CRÍTICA: Usar las condiciones ya construidas arriba (líneas 116-167)
        // Construir whereClause usando Prisma.sql para alineación correcta de parámetros
        const whereClause = Prisma.join(conditions, ' AND ');
        
        // ✅ DEBUG: Logging del whereClause antes de ejecutar
        logger.info('🔍 [DEBUG clusterEventsPostGIS] WHERE clause construido', {
            whereConditionsCount: conditions.length,
            organizationId,
            fromDate: fromDate?.toISOString(),
            toDate: toDate?.toISOString(),
            vehicleIdsCount: vehicleIds?.length || 0,
            vehicleIds: vehicleIds,
            severityValue,
            rotativo,
            turnDirection,
            eventType
        });
        
            // ✅ DEBUG: Contar eventos que cumplen los filtros antes de clustering
            // ✅ CORRECCIÓN: Usar Prisma.sql para construir la query de conteo correctamente
            try {
            // ✅ DEBUG: Logging de todos los valores antes de construir condiciones
            logger.info('🔍 [DEBUG clusterEventsPostGIS] Valores de entrada', {
                organizationId,
                organizationIdType: typeof organizationId,
                fromDate: fromDate?.toISOString(),
                fromDateType: typeof fromDate,
                fromDateIsDate: fromDate instanceof Date,
                toDate: toDate?.toISOString(),
                toDateType: typeof toDate,
                toDateIsDate: toDate instanceof Date,
                vehicleIds,
                vehicleIdsType: typeof vehicleIds,
                vehicleIdsIsArray: Array.isArray(vehicleIds),
                vehicleIdsLength: Array.isArray(vehicleIds) ? vehicleIds.length : 'N/A',
                vehicleIdsSample: Array.isArray(vehicleIds) ? vehicleIds.slice(0, 3) : vehicleIds,
                vehicleIdsTypes: Array.isArray(vehicleIds) ? vehicleIds.map(id => typeof id) : 'N/A',
                severityValue,
                severityValueType: typeof severityValue,
                rotativo,
                rotativoType: typeof rotativo
            });
            
            // ✅ CORRECCIÓN CRÍTICA: Aceptar eventos con coordenadas válidas (lat/lon) aunque no tengan geog
            const countConditions: Prisma.Sql[] = [
                Prisma.sql`(se.geog IS NOT NULL OR (se.lat != 0 AND se.lon != 0 AND se.lat IS NOT NULL AND se.lon IS NOT NULL))`,
                Prisma.sql`s."organizationId" = ${organizationId}`
            ];
            
            logger.info('🔍 [DEBUG clusterEventsPostGIS] Condiciones iniciales agregadas', {
                countConditionsLength: countConditions.length
            });
            
            if (fromDate) {
                logger.info('✅ [DEBUG clusterEventsPostGIS] Agregando condición fromDate', { fromDate: fromDate.toISOString() });
                countConditions.push(Prisma.sql`se.timestamp >= ${fromDate}`);
            }
            if (toDate) {
                const inclusiveTo = new Date(toDate.getTime());
                logger.info('✅ [DEBUG clusterEventsPostGIS] Agregando condición toDate', { inclusiveTo: inclusiveTo.toISOString() });
                countConditions.push(Prisma.sql`se.timestamp <= ${inclusiveTo}`);
            }
            if (vehicleIds && vehicleIds.length > 0) {
                const uniqueVehicleIds = Array.from(new Set(vehicleIds.filter(Boolean)));
                if (uniqueVehicleIds.length > 0) {
                    logger.info('✅ [DEBUG clusterEventsPostGIS] Agregando condición vehicleIds', { 
                        uniqueVehicleIdsCount: uniqueVehicleIds.length,
                        uniqueVehicleIds: uniqueVehicleIds,
                        uniqueVehicleIdsTypes: uniqueVehicleIds.map(id => typeof id),
                        uniqueVehicleIdsSample: uniqueVehicleIds.slice(0, 3)
                    });
                    // ✅ Asegurar que todos los IDs sean strings válidos
                    const validVehicleIds = uniqueVehicleIds.filter(id => 
                        id && typeof id === 'string' && id.trim().length > 0
                    );
                    if (validVehicleIds.length > 0) {
                        // ✅ CORRECCIÓN: Usar Prisma.join directamente dentro de Prisma.sql (como en UnifiedMetricsService)
                        const vehicleList = validVehicleIds.map(id => {
                            const safeId = String(id).trim();
                            logger.info('🔍 [DEBUG clusterEventsPostGIS] Creando placeholder para vehicleId', { 
                                originalId: id, 
                                originalIdType: typeof id,
                                safeId, 
                                safeIdType: typeof safeId
                            });
                            return Prisma.sql`${safeId}`;
                        });
                        logger.info('✅ [DEBUG clusterEventsPostGIS] vehicleList creado', { 
                            vehicleListLength: vehicleList.length,
                            vehicleListTypes: vehicleList.map(v => typeof v)
                        });
                        // ✅ CORRECCIÓN CRÍTICA: Usar Prisma.join con string separador ', ' (no Prisma.sql)
                        // Este es el patrón que funciona en UnifiedMetricsService.ts (línea 283)
                        countConditions.push(Prisma.sql`s."vehicleId" = ANY(ARRAY[${Prisma.join(vehicleList, ', ')}]::text[])`);
                    } else {
                        logger.warn('⚠️ [DEBUG clusterEventsPostGIS] No hay vehicleIds válidos después de filtrar');
                    }
                }
            }
            if (severityValue) {
                logger.info('✅ [DEBUG clusterEventsPostGIS] Agregando condición severityValue', { 
                    severityValue, 
                    severityValueType: typeof severityValue 
                });
                countConditions.push(Prisma.sql`UPPER(se.severity) = ${severityValue}`);
            }
            if (rotativo && rotativo !== 'all') {
                const rotativoValue = rotativo === 'on' ? 1 : 0;
                logger.info('✅ [DEBUG clusterEventsPostGIS] Agregando condición rotativo', { 
                    rotativo, 
                    rotativoValue, 
                    rotativoValueType: typeof rotativoValue 
                });
                countConditions.push(Prisma.sql`COALESCE(se."rotativoState", 0) = ${rotativoValue}`);
            }
            // ✅ DEBUG: Logging detallado antes de agregar condiciones
            logger.info('🔍 [DEBUG] Valores de filtros antes de construir query', {
                turnDirection,
                turnDirectionType: typeof turnDirection,
                turnDirectionIsString: typeof turnDirection === 'string',
                eventType,
                eventTypeType: typeof eventType,
                eventTypeIsString: typeof eventType === 'string',
                countConditionsLength: countConditions.length
            });
            
            // Solo agregar si es un string válido (no undefined, null, 'all', o objeto)
            if (turnDirection && 
                turnDirection !== 'all' && 
                typeof turnDirection === 'string' &&
                turnDirection.trim().length > 0 &&
                turnDirection.trim() !== 'undefined' &&
                turnDirection.trim() !== 'null') {
                const safeValue = turnDirection.trim();
                logger.info('✅ [DEBUG] Agregando condición turnDirection', { safeValue, safeValueType: typeof safeValue });
                countConditions.push(Prisma.sql`se.turn_direction = ${safeValue}`);
            } else {
                logger.info('⏭️ [DEBUG] Omitiendo turnDirection', { 
                    reason: !turnDirection ? 'undefined/null' : 
                            turnDirection === 'all' ? 'es all' : 
                            typeof turnDirection !== 'string' ? `tipo inválido: ${typeof turnDirection}` : 
                            'otro'
                });
            }
            if (eventType && 
                eventType !== 'all' && 
                typeof eventType === 'string' &&
                eventType.trim().length > 0 &&
                eventType.trim() !== 'undefined' &&
                eventType.trim() !== 'null') {
                const eventTypeValue = eventType.trim();
                const likePattern = `%${eventTypeValue}%`;
                logger.info('✅ [DEBUG] Agregando condición eventType', { 
                    eventTypeValue, 
                    likePattern, 
                    likePatternType: typeof likePattern 
                });
                countConditions.push(Prisma.sql`se.type LIKE ${likePattern}`);
            } else {
                logger.info('⏭️ [DEBUG] Omitiendo eventType', { 
                    reason: !eventType ? 'undefined/null' : 
                            eventType === 'all' ? 'es all' : 
                            typeof eventType !== 'string' ? `tipo inválido: ${typeof eventType}` : 
                            'otro'
                });
            }
            
            logger.info('🔍 [DEBUG] Condiciones finales antes de join', {
                countConditionsLength: countConditions.length,
                countConditionsTypes: countConditions.map((c, i) => ({
                    index: i,
                    type: typeof c,
                    isPrismaSql: c instanceof Object && 'strings' in c
                }))
            });
            
            // ✅ CORRECCIÓN CRÍTICA: Usar string separador ' AND ' en lugar de Prisma.sql
            // Prisma.join() con Prisma.sql como separador no se serializa correctamente cuando se interpola
            const countWhereClause = Prisma.join(countConditions, ' AND ');
            
            logger.info('🔍 [DEBUG] countWhereClause construido', {
                countWhereClauseType: typeof countWhereClause,
                isPrismaSql: countWhereClause instanceof Object && 'strings' in countWhereClause,
                countWhereClauseKeys: countWhereClause instanceof Object ? Object.keys(countWhereClause) : 'N/A',
                countConditionsCount: countConditions.length,
                countConditionsDetails: countConditions.map((c, i) => {
                    const details: any = {
                        index: i,
                        type: typeof c,
                        constructor: c?.constructor?.name,
                        hasStrings: c instanceof Object && 'strings' in c,
                        hasValues: c instanceof Object && 'values' in c
                    };
                    // ✅ Inspeccionar los valores dentro de cada Prisma.Sql
                    if (c instanceof Object && 'values' in c) {
                        try {
                            const values = (c as any).values || [];
                            details.valuesCount = values.length;
                            details.valuesDetails = values.map((v: any, vi: number) => {
                                const valueDetails: any = {
                                    index: vi,
                                    type: typeof v,
                                    isDate: v instanceof Date,
                                    isObject: typeof v === 'object' && v !== null && !(v instanceof Date),
                                    constructor: v?.constructor?.name
                                };
                                // Mostrar el valor de forma segura
                                if (typeof v === 'string') {
                                    valueDetails.value = v.substring(0, 100);
                                } else if (v instanceof Date) {
                                    valueDetails.value = v.toISOString();
                                } else if (typeof v === 'number' || typeof v === 'boolean') {
                                    valueDetails.value = v;
                                } else if (typeof v === 'object' && v !== null) {
                                    valueDetails.value = '[OBJECT]';
                                    valueDetails.objectKeys = Object.keys(v);
                                } else {
                                    valueDetails.value = String(v).substring(0, 100);
                                }
                                return valueDetails;
                            });
                        } catch (e) {
                            details.valuesError = String(e);
                        }
                    }
                    return details;
                })
            });
            
            // ✅ DEBUG: Intentar serializar la query para ver qué se está pasando
            try {
                logger.info('🔍 [DEBUG] Intentando construir query SQL completa');
                const testQuery = Prisma.sql`
                    SELECT COUNT(*)::bigint as count
                    FROM stability_events se
                    JOIN "Session" s ON se."session_id" = s.id
                    WHERE ${countWhereClause}
                `;
                logger.info('✅ [DEBUG] Query SQL construida exitosamente', {
                    queryType: typeof testQuery,
                    queryKeys: testQuery instanceof Object ? Object.keys(testQuery) : 'N/A',
                    queryHasStrings: testQuery instanceof Object && 'strings' in testQuery,
                    queryHasValues: testQuery instanceof Object && 'values' in testQuery,
                    queryValuesCount: testQuery instanceof Object && 'values' in testQuery ? (testQuery as any).values?.length : 'N/A',
                    queryValuesTypes: testQuery instanceof Object && 'values' in testQuery ? 
                        (testQuery as any).values?.map((v: any) => ({
                            type: typeof v,
                            isDate: v instanceof Date,
                            isObject: typeof v === 'object' && v !== null && !(v instanceof Date),
                            constructor: v?.constructor?.name,
                            value: typeof v === 'string' ? v.substring(0, 50) : 
                                   v instanceof Date ? v.toISOString() : 
                                   typeof v === 'object' && v !== null ? '[OBJECT]' : 
                                   String(v).substring(0, 50)
                        })) : 'N/A'
                });
            } catch (queryError) {
                logger.error('❌ [DEBUG] Error construyendo query SQL', {
                    error: queryError instanceof Error ? queryError.message : String(queryError),
                    stack: queryError instanceof Error ? queryError.stack : undefined
                });
            }
            
            // ✅ DEBUG: Inspeccionar los valores exactos que se pasarán a la query
            if (countWhereClause instanceof Object && 'values' in countWhereClause) {
                const clauseValues = (countWhereClause as any).values || [];
                logger.info('🔍 [DEBUG] Valores en countWhereClause antes de ejecutar', {
                    valuesCount: clauseValues.length,
                    valuesDetails: clauseValues.map((v: any, i: number) => {
                        const details: any = {
                            index: i,
                            type: typeof v,
                            isDate: v instanceof Date,
                            isObject: typeof v === 'object' && v !== null && !(v instanceof Date),
                            constructor: v?.constructor?.name
                        };
                        if (v instanceof Date) {
                            details.value = v.toISOString();
                        } else if (typeof v === 'string') {
                            details.value = v.substring(0, 100);
                        } else if (typeof v === 'number' || typeof v === 'boolean') {
                            details.value = v;
                        } else if (typeof v === 'object' && v !== null) {
                            details.value = '[OBJECT]';
                            details.objectKeys = Object.keys(v);
                            details.objectString = String(v).substring(0, 200);
                        } else {
                            details.value = String(v).substring(0, 100);
                        }
                        return details;
                    })
                });
            }
            
            logger.info('🔍 [DEBUG] Ejecutando query con prisma.$queryRaw');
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
                    fromDate: fromDate?.toISOString(),
                    toDate: toDate?.toISOString(),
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
                // ✅ DIAGNÓSTICO: Verificar si hay eventos sin filtros de coordenadas
                try {
                    const totalEventsNoCoordsFilter = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
                        SELECT COUNT(*)::bigint as count
                        FROM stability_events se
                        JOIN "Session" s ON se."session_id" = s.id
                        WHERE s."organizationId" = ${organizationId}
                        ${fromDate ? Prisma.sql`AND se.timestamp >= ${fromDate}` : Prisma.empty}
                        ${toDate ? Prisma.sql`AND se.timestamp <= ${new Date(toDate.getTime())}` : Prisma.empty}
                        ${vehicleIds && vehicleIds.length > 0 ? (() => {
                            const vehicleList = vehicleIds.filter(Boolean).map(id => Prisma.sql`${id}`);
                            return Prisma.sql`AND s."vehicleId" = ANY(ARRAY[${Prisma.join(vehicleList, ', ')}]::text[])`;
                        })() : Prisma.empty}
                    `);
                    
                    const totalEventsAny = totalEventsNoCoordsFilter && totalEventsNoCoordsFilter.length > 0 
                        ? Number(totalEventsNoCoordsFilter[0].count) 
                        : 0;
                    
                    // ✅ CORRECCIÓN: Verificar eventos con coordenadas válidas (lat/lon) aunque no tengan geog
                    const eventsWithCoords = await prisma.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
                        SELECT COUNT(*)::bigint as count
                        FROM stability_events se
                        JOIN "Session" s ON se."session_id" = s.id
                        WHERE s."organizationId" = ${organizationId}
                        AND (se.geog IS NOT NULL OR (se.lat != 0 AND se.lon != 0 AND se.lat IS NOT NULL AND se.lon IS NOT NULL))
                        ${fromDate ? Prisma.sql`AND se.timestamp >= ${fromDate}` : Prisma.empty}
                        ${toDate ? Prisma.sql`AND se.timestamp <= ${new Date(toDate.getTime())}` : Prisma.empty}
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
                        fromDate: fromDate?.toISOString(),
                        toDate: toDate?.toISOString(),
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
        
        // ✅ DEBUG: Logging antes de ejecutar la query de clustering
        logger.info('🔍 [DEBUG clusterEventsPostGIS] Ejecutando query de clustering PostGIS', {
            whereConditionsCount: conditions.length,
            radiusMeters: safeRadiusMeters,
            minPoints: safeMinPoints,
            clusterReturnLimit,
            eventSampleLimit
        });
        
        // ✅ CORRECCIÓN CRÍTICA: Usar Prisma.sql en lugar de $queryRawUnsafe para alineación correcta de parámetros
        clusteredEvents = await prisma.$queryRaw<any>(Prisma.sql`
        WITH event_data AS (
            SELECT 
                se.id,
                se.lat,
                se.lon,
                se.geog,
                -- ✅ CORRECCIÓN CRÍTICA: Crear geog desde lat/lon si no existe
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
                -- ✅ CORRECCIÓN CRÍTICA: Usar geom_3857 que ya está creado (incluye fallback a lat/lon)
                -- Transformar de vuelta a 4326 para obtener lat/lng en grados decimales
                -- ✅ FIX: Filtrar NULLs antes de ST_Collect y usar promedio de lat/lon como fallback
                COALESCE(
                    ST_Y(ST_Transform(ST_Centroid(ST_Collect(geom_3857) FILTER (WHERE geom_3857 IS NOT NULL)), 4326))::numeric(10, 7),
                    -- Fallback: calcular promedio de lat directamente si ST_Collect falla
                    AVG(lat) FILTER (WHERE lat IS NOT NULL AND lat != 0)::numeric(10, 7)
                ) as lat,
                COALESCE(
                    ST_X(ST_Transform(ST_Centroid(ST_Collect(geom_3857) FILTER (WHERE geom_3857 IS NOT NULL)), 4326))::numeric(10, 7),
                    -- Fallback: calcular promedio de lon directamente si ST_Collect falla
                    AVG(lon) FILTER (WHERE lon IS NOT NULL AND lon != 0)::numeric(10, 7)
                ) as lng,
                string_agg(DISTINCT id::text, ',') as event_ids,
                -- ✅ NOTA: La frecuencia temporal se calcula en post-procesamiento JavaScript
                -- Aquí solo contamos todos los eventos del cluster espacial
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
        
        // ✅ DEBUG: Log después de ejecutar la query
        logger.info('📊 Resultados de clusterEventsPostGIS query', {
            clustersReturned: Array.isArray(clusteredEvents) ? clusteredEvents.length : 0,
            clustersSample: Array.isArray(clusteredEvents) && clusteredEvents.length > 0 ? clusteredEvents.slice(0, 3).map(c => ({
                cluster_id: c.cluster_id,
                frequency: c.frequency,
                eventCount: Array.isArray(c.event_ids) ? c.event_ids.length : 0,
                lat: c.lat,
                lng: c.lng
            })) : []
        });
        
    } catch (sqlError: any) {
        logger.error('❌ ERROR SQL en clusterEventsPostGIS:', {
            message: sqlError.message,
            code: sqlError.code,
            stack: sqlError.stack?.split('\n').slice(0, 5),
            organizationId,
            fromDate: fromDate?.toISOString(),
            toDate: toDate?.toISOString(),
            vehicleIdsCount: vehicleIds?.length || 0
        });
        throw sqlError;
    }

    // Transformar a formato esperado por el endpoint
    const processedClusters = clusteredEvents.map((cluster, idx) => {
        // Determinar severidad dominante
        let dominantSeverity: 'grave' | 'moderada' | 'leve' = 'leve';
        if (cluster.grave_count > 0) dominantSeverity = 'grave';
        else if (cluster.moderada_count > 0) dominantSeverity = 'moderada';

        // ✅ FIX TDZ: Procesar eventos del cluster primero
        const rawEventsList = cluster.event_list || [];
        const processedEventsList = rawEventsList.map((event: any) => {
            // ✅ CORRECCIÓN: Parsear details PRIMERO (siempre, no solo si no hay velocidad)
            let details = event.details;
            if (typeof details === 'string') {
                try {
                    details = JSON.parse(details);
                } catch (e) {
                    details = {};
                }
            }
            details = details || {};

            // ✅ CORRECCIÓN: Extraer velocidad del evento si no está en el campo directo
            let eventSpeed = event.speed ?? null;

            // ✅ Si speed es null o 0, intentar extraer de details
            if (!eventSpeed || eventSpeed === 0) {
                // 1. Intentar desde details.velocity
                if (details.velocity !== undefined && details.velocity !== null) {
                    const velocityVal = Number(details.velocity);
                    if (Number.isFinite(velocityVal) && velocityVal > 0) {
                        eventSpeed = velocityVal;
                    }
                }

                // 2. Intentar desde details.valores.velocity
                if ((!eventSpeed || eventSpeed === 0) && details.valores?.velocity !== undefined && details.valores?.velocity !== null) {
                    const velocityVal = Number(details.valores.velocity);
                    if (Number.isFinite(velocityVal) && velocityVal > 0) {
                        eventSpeed = velocityVal;
                    }
                }

                // 3. Intentar desde details.can.vehicleSpeed
                if ((!eventSpeed || eventSpeed === 0) && details.can?.vehicleSpeed !== undefined && details.can?.vehicleSpeed !== null) {
                    const vehicleSpeedVal = Number(details.can.vehicleSpeed);
                    if (Number.isFinite(vehicleSpeedVal) && vehicleSpeedVal > 0) {
                        eventSpeed = vehicleSpeedVal;
                    }
                }
            }

            // ✅ Si la velocidad es < 100, puede estar en m/s, convertir a km/h
            if (eventSpeed && eventSpeed > 0 && eventSpeed < 100) {
                eventSpeed = eventSpeed * 3.6;
            }

            // ✅ Logging para depuración (solo para el primer evento del primer cluster)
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
                    detallesValoresVelocity: details?.valores?.velocity,
                    detailsCanVehicleSpeed: details?.can?.vehicleSpeed
                });
            }

            // ✅ Añadir velocidad al evento si se encontró, y SIEMPRE preservar details parseado
            return {
                ...event,
                severity: normalizeSeverityLower(event.severity),
                speed: eventSpeed && eventSpeed > 0 ? eventSpeed : null,
                details: details  // ✅ CRÍTICO: Usar details parseado, no event.details
            };
        });

        // ✅ AGRUPACIÓN TEMPORAL MEJORADA: Agrupar eventos que ocurren en el mismo momento
        // Si múltiples eventos ocurren dentro de una ventana temporal (timeWindowSeconds),
        // se consideran como un solo evento y solo se devuelve el evento representativo (más severo)
        let temporalFrequency = 1;
        let groupedEvents: any[] = [];

        if (processedEventsList.length > 0 && timeWindowSeconds > 0) {
            // Ordenar eventos por timestamp
            const sortedEvents = [...processedEventsList].sort((a, b) => {
                const timeA = new Date(a.timestamp || a.last_occurrence || 0).getTime();
                const timeB = new Date(b.timestamp || b.last_occurrence || 0).getTime();
                return timeA - timeB;
            });

            // Agrupar eventos en ventanas temporales
            const temporalWindows: any[][] = [];
            let currentWindow: any[] = [];
            let windowStart: number | null = null;

            for (const event of sortedEvents) {
                const eventTime = new Date(event.timestamp || event.last_occurrence || 0).getTime();

                if (windowStart === null) {
                    // Primer evento de la ventana
                    windowStart = eventTime;
                    currentWindow = [event];
                } else {
                    const timeDiff = (eventTime - windowStart) / 1000; // Diferencia en segundos

                    if (timeDiff <= timeWindowSeconds) {
                        // Evento dentro de la ventana temporal actual
                        currentWindow.push(event);
                    } else {
                        // Nuevo evento fuera de la ventana, finalizar ventana actual e iniciar nueva
                        if (currentWindow.length > 0) {
                            temporalWindows.push(currentWindow);
                        }
                        currentWindow = [event];
                        windowStart = eventTime;
                    }
                }
            }

            // Agregar última ventana
            if (currentWindow.length > 0) {
                temporalWindows.push(currentWindow);
            }

            // Para cada ventana temporal, seleccionar el evento representativo (más severo)
            // Orden de severidad: grave > moderada > leve
            const severityPriority: Record<string, number> = { grave: 3, moderada: 2, leve: 1 };

            groupedEvents = temporalWindows.map(window => {
                // Encontrar el evento más severo de la ventana
                let representativeEvent = window[0];
                const repSeverity = normalizeSeverityLower(representativeEvent.severity);
                let maxPriority = severityPriority[repSeverity] || 1;

                for (const event of window) {
                    const eventSeverity = normalizeSeverityLower(event.severity);
                    const priority = severityPriority[eventSeverity] || 1;
                    if (priority > maxPriority) {
                        maxPriority = priority;
                        representativeEvent = event;
                    } else if (priority === maxPriority && event.severity === representativeEvent.severity) {
                        // Si misma severidad, usar el primero (timestamp más temprano)
                        // ya que están ordenados por timestamp
                        continue;
                    }
                }

                // Si hay múltiples eventos en la ventana, añadir metadata sobre cuántos se agruparon
                if (window.length > 1) {
                    representativeEvent = {
                        ...representativeEvent,
                        _groupedCount: window.length,
                        _groupedEvents: window.map(e => e.id || e.timestamp).filter(Boolean)
                    };
                }

                return representativeEvent;
            });

            // La frecuencia es el número de ventanas temporales únicas
            temporalFrequency = temporalWindows.length;

            // ✅ Verificación de seguridad: asegurar que siempre haya eventos agrupados
            if (groupedEvents.length === 0 && processedEventsList.length > 0) {
                logger.warn('Agrupación temporal resultó en 0 eventos, usando eventos originales', {
                    clusterId: cluster.cluster_id,
                    eventsCount: processedEventsList.length,
                    temporalWindows: temporalWindows.length
                });
                groupedEvents = processedEventsList;
                temporalFrequency = processedEventsList.length;
            }
        } else {
            // Sin agrupación temporal, usar eventos originales
            groupedEvents = processedEventsList;
            temporalFrequency = parseInt(cluster.frequency) || processedEventsList.length || 1;
        }

        // ✅ IMPORTANTE: Mantener frecuencia original para filtros, pero usar frecuencia temporal para display
        // La frecuencia original es la cantidad de eventos espaciales del cluster
        const originalFrequency = parseInt(cluster.frequency) || processedEventsList.length || 1;

        // ✅ CORRECCIÓN CRÍTICA: Validar y procesar coordenadas correctamente
        const latRaw = cluster.lat;
        const lngRaw = cluster.lng;
        const latNum = latRaw != null ? parseFloat(String(latRaw)) : NaN;
        const lngNum = lngRaw != null ? parseFloat(String(lngRaw)) : NaN;
        
        // ✅ Si las coordenadas del cluster son inválidas, usar el primer evento válido como fallback
        let finalLat = latNum;
        let finalLng = lngNum;
        
        if (!Number.isFinite(finalLat) || !Number.isFinite(finalLng)) {
            // Buscar el primer evento con coordenadas válidas
            const firstValidEvent = groupedEvents.find((e: any) => 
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
                // Usar coordenadas por defecto (centro de España) como último recurso
                finalLat = 40.4168;
                finalLng = -3.7038;
            }
        }

        return {
            id: `postgis_cluster_${cluster.cluster_id || idx}`,
            lat: finalLat,
            lng: finalLng,
            location: `${finalLat.toFixed(4)}, ${finalLng.toFixed(4)}`,
            events: groupedEvents, // ✅ Devolver solo eventos agrupados temporalmente
            severity_counts: {
                grave: cluster.grave_count || 0,
                moderada: cluster.moderada_count || 0,
                leve: cluster.leve_count || 0
            },
            frequency: originalFrequency, // ✅ Usar frecuencia original para filtros (minFrequency)
            temporalFrequency: temporalFrequency, // ✅ Frecuencia temporal agrupada para display
            vehicleIds: cluster.vehicle_ids || [],
            lastOccurrence: cluster.last_occurrence,
            dominantSeverity
        };
    });

    return processedClusters;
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

function clusterEvents(events: any[], radiusMeters: number = 20, timeWindowSeconds: number = 10): any[] {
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

        // ✅ AGRUPACIÓN TEMPORAL MEJORADA: Agrupar eventos que ocurren en el mismo momento
        // Si múltiples eventos ocurren dentro de una ventana temporal (timeWindowSeconds),
        // se consideran como un solo evento y solo se devuelve el evento representativo (más severo)
        let temporalFrequency = 1;
        let groupedEvents: any[] = [];

        if (processedEventsList.length > 0 && timeWindowSeconds > 0) {
            // Ordenar eventos por timestamp
            const sortedEvents = [...processedEventsList].sort((a, b) => {
                const timeA = new Date(a.timestamp || a.last_occurrence || 0).getTime();
                const timeB = new Date(b.timestamp || b.last_occurrence || 0).getTime();
                return timeA - timeB;
            });

            // Agrupar eventos en ventanas temporales
            const temporalWindows: any[][] = [];
            let currentWindow: any[] = [];
            let windowStart: number | null = null;

            for (const event of sortedEvents) {
                const eventTime = new Date(event.timestamp || event.last_occurrence || 0).getTime();

                if (windowStart === null) {
                    // Primer evento de la ventana
                    windowStart = eventTime;
                    currentWindow = [event];
                } else {
                    const timeDiff = (eventTime - windowStart) / 1000; // Diferencia en segundos

                    if (timeDiff <= timeWindowSeconds) {
                        // Evento dentro de la ventana temporal actual
                        currentWindow.push(event);
                    } else {
                        // Nuevo evento fuera de la ventana, finalizar ventana actual e iniciar nueva
                        if (currentWindow.length > 0) {
                            temporalWindows.push(currentWindow);
                        }
                        currentWindow = [event];
                        windowStart = eventTime;
                    }
                }
            }

            // Agregar última ventana
            if (currentWindow.length > 0) {
                temporalWindows.push(currentWindow);
            }

            // Para cada ventana temporal, seleccionar el evento representativo (más severo)
            // Orden de severidad: grave > moderada > leve
            const severityPriority: Record<string, number> = { grave: 3, moderada: 2, leve: 1 };

            groupedEvents = temporalWindows.map(window => {
                // Encontrar el evento más severo de la ventana
                let representativeEvent = window[0];
                const repSeverity = normalizeSeverityLower(representativeEvent.severity);
                let maxPriority = severityPriority[repSeverity] || 1;

                for (const event of window) {
                    const eventSeverity = normalizeSeverityLower(event.severity);
                    const priority = severityPriority[eventSeverity] || 1;
                    if (priority > maxPriority) {
                        maxPriority = priority;
                        representativeEvent = event;
                    } else if (priority === maxPriority && event.severity === representativeEvent.severity) {
                        // Si misma severidad, usar el primero (timestamp más temprano)
                        // ya que están ordenados por timestamp
                        continue;
                    }
                }

                // Si hay múltiples eventos en la ventana, añadir metadata sobre cuántos se agruparon
                if (window.length > 1) {
                    representativeEvent = {
                        ...representativeEvent,
                        _groupedCount: window.length,
                        _groupedEvents: window.map(e => e.id || e.timestamp).filter(Boolean)
                    };
                }

                return representativeEvent;
            });

            // La frecuencia es el número de ventanas temporales únicas
            temporalFrequency = temporalWindows.length;

            // ✅ Verificación de seguridad: asegurar que siempre haya eventos agrupados
            if (groupedEvents.length === 0 && processedEventsList.length > 0) {
                logger.warn('Agrupación temporal resultó en 0 eventos, usando eventos originales', {
                    clusterIndex: clusters.length,
                    eventsCount: processedEventsList.length,
                    temporalWindows: temporalWindows.length
                });
                groupedEvents = processedEventsList;
                temporalFrequency = processedEventsList.length;
            }
        } else {
            // Sin agrupación temporal, usar eventos originales
            groupedEvents = processedEventsList;
            temporalFrequency = processedEventsList.length;
        }

        // ✅ IMPORTANTE: Mantener frecuencia original para filtros, pero usar frecuencia temporal para display
        // La frecuencia original es la cantidad de eventos espaciales del cluster
        const originalFrequency = processedEventsList.length;

        clusters.push({
            id: `cluster_${clusters.length}`,
            lat: centroidLat,
            lng: centroidLng,
            location: `${centroidLat.toFixed(4)}, ${centroidLng.toFixed(4)}`,
            events: groupedEvents, // ✅ Devolver solo eventos agrupados temporalmente
            severity_counts: severityCounts,
            frequency: originalFrequency, // ✅ Usar frecuencia original para filtros (minFrequency)
            temporalFrequency: temporalFrequency, // ✅ Frecuencia temporal agrupada para display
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
function clusterEventsFallback(events: any[], radiusMeters: number = 20, timeWindowSeconds: number = 10): any[] {
    return clusterEvents(events, radiusMeters, timeWindowSeconds);
}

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
        const organizationId = (req as any).orgId || (req as any).user?.organizationId;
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
            mode,
            // ✅ NUEVO: Incluir en cache key
            turnDirection: turnDirectionFilter,
            eventType: eventTypeFilter
        });

        if (!forceRefresh) {
            const cached = mapDataCache.get<{ success: boolean; data: any }>(cacheKey);
            if (cached) {
                logger.info('✅ [critical-points] Cache hit', { 
                    cacheKey,
                    cachedType: typeof cached,
                    cachedKeys: cached ? Object.keys(cached) : [],
                    cachedIsEmpty: cached && typeof cached === 'object' && Object.keys(cached).length === 0,
                    cachedSuccess: (cached as any)?.success,
                    cachedHasData: !!(cached as any)?.data
                });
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

        let filteredClusters: any[] = [];
        let eventosProcesados: any[] = [];

        // ✅ CORRECCIÓN: Contar eventos totales que cumplen con los filtros (excepto minFrequency) ANTES del clustering
        let totalEventsBeforeClustering = 0;
        let totalEventsBySeverity = { grave: 0, moderada: 0, leve: 0 };
        let eventsWithoutCoords = 0; // ✅ MEJORA: Contador de eventos sin coordenadas
        let eventsWithoutCoordsList: any[] = []; // ✅ MEJORA: Lista de eventos sin coordenadas GPS válidas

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
            // ✅ DEBUG: Logging detallado antes de agregar condiciones
            logger.info('🔍 [DEBUG critical-points] Valores de filtros antes de construir query', {
                turnDirectionFilter,
                turnDirectionFilterType: typeof turnDirectionFilter,
                turnDirectionFilterIsString: typeof turnDirectionFilter === 'string',
                eventTypeFilter,
                eventTypeFilterType: typeof eventTypeFilter,
                eventTypeFilterIsString: typeof eventTypeFilter === 'string',
                countConditionsLength: countConditions.length
            });
            
            // ✅ CORRECCIÓN: Incluir filtros de dirección y tipo de evento para consistencia con clustering
            // ✅ Validar que sean strings válidos antes de usar en Prisma.sql
            // Solo agregar condiciones si los valores son strings válidos y no 'all'
            if (turnDirectionFilter && 
                turnDirectionFilter !== 'all' && 
                typeof turnDirectionFilter === 'string' &&
                turnDirectionFilter.trim().length > 0 &&
                turnDirectionFilter.trim() !== 'undefined' &&
                turnDirectionFilter.trim() !== 'null') {
                const safeValue = turnDirectionFilter.trim();
                logger.info('✅ [DEBUG critical-points] Agregando condición turnDirection', { safeValue, safeValueType: typeof safeValue });
                countConditions.push(Prisma.sql`se.turn_direction = ${safeValue}`);
            } else {
                logger.info('⏭️ [DEBUG critical-points] Omitiendo turnDirection', { 
                    reason: !turnDirectionFilter ? 'undefined/null' : 
                            turnDirectionFilter === 'all' ? 'es all' : 
                            typeof turnDirectionFilter !== 'string' ? `tipo inválido: ${typeof turnDirectionFilter}` : 
                            'otro'
                });
            }
            if (eventTypeFilter && 
                eventTypeFilter !== 'all' && 
                typeof eventTypeFilter === 'string' &&
                eventTypeFilter.trim().length > 0 &&
                eventTypeFilter.trim() !== 'undefined' &&
                eventTypeFilter.trim() !== 'null') {
                const eventTypeValue = eventTypeFilter.trim();
                const safePattern = `%${eventTypeValue}%`;
                logger.info('✅ [DEBUG critical-points] Agregando condición eventType', { 
                    eventTypeValue, 
                    safePattern, 
                    safePatternType: typeof safePattern 
                });
                countConditions.push(Prisma.sql`se.type LIKE ${safePattern}`);
            } else {
                logger.info('⏭️ [DEBUG critical-points] Omitiendo eventType', { 
                    reason: !eventTypeFilter ? 'undefined/null' : 
                            eventTypeFilter === 'all' ? 'es all' : 
                            typeof eventTypeFilter !== 'string' ? `tipo inválido: ${typeof eventTypeFilter}` : 
                            'otro'
                });
            }

            logger.info('🔍 [DEBUG critical-points] Condiciones finales antes de join', {
                countConditionsLength: countConditions.length,
                countConditionsTypes: countConditions.map((c, i) => ({
                    index: i,
                    type: typeof c,
                    isPrismaSql: c instanceof Object && 'strings' in c
                }))
            });

            // ✅ CORRECCIÓN CRÍTICA: Usar string separador ' AND ' en lugar de Prisma.sql
            // Prisma.join() con Prisma.sql como separador no se serializa correctamente cuando se interpola
            const countWhereClause = Prisma.join(countConditions, ' AND ');
            
            logger.info('🔍 [DEBUG critical-points] countWhereClause construido', {
                countWhereClauseType: typeof countWhereClause,
                isPrismaSql: countWhereClause instanceof Object && 'strings' in countWhereClause
            });

            // ✅ DEBUG: Inspeccionar los valores exactos que se pasarán a la query
            if (countWhereClause instanceof Object && 'values' in countWhereClause) {
                const clauseValues = (countWhereClause as any).values || [];
                logger.info('🔍 [DEBUG] Valores en countWhereClause antes de ejecutar', {
                    valuesCount: clauseValues.length,
                    valuesDetails: clauseValues.map((v: any, i: number) => {
                        const details: any = {
                            index: i,
                            type: typeof v,
                            isDate: v instanceof Date,
                            isObject: typeof v === 'object' && v !== null && !(v instanceof Date),
                            constructor: v?.constructor?.name
                        };
                        if (v instanceof Date) {
                            details.value = v.toISOString();
                        } else if (typeof v === 'string') {
                            details.value = v.substring(0, 100);
                        } else if (typeof v === 'number' || typeof v === 'boolean') {
                            details.value = v;
                        } else if (typeof v === 'object' && v !== null) {
                            details.value = '[OBJECT]';
                            details.objectKeys = Object.keys(v);
                            details.objectString = String(v).substring(0, 200);
                        } else {
                            details.value = String(v).substring(0, 100);
                        }
                        return details;
                    })
                });
            }
            
            logger.info('🔍 [DEBUG] Ejecutando query con prisma.$queryRaw', {
                countConditionsCount: countConditions.length,
                countWhereClauseKeys: countWhereClause instanceof Object ? Object.keys(countWhereClause) : [],
                organizationId,
                dateFrom: dateFrom?.toISOString(),
                dateToExclusive: dateToExclusive?.toISOString(),
                uniqueVehicleIdsCount: uniqueVehicleIds.length,
                severityValue,
                rotativoFilter,
                turnDirectionFilter,
                eventTypeFilter
            });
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
                                        ) <= ${SEVERITY_THRESHOLDS.GRAVE_MAX} THEN 'grave'
                                        WHEN COALESCE(
                                            NULLIF(se.details->>'si', '')::numeric,
                                            NULLIF(se.details->'valores'->>'si', '')::numeric
                                        ) <= ${SEVERITY_THRESHOLDS.MODERADA_MAX} THEN 'moderada'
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

            logger.info('🔍 [DEBUG] Resultado de eventCounts query', {
                eventCountsType: typeof eventCounts,
                eventCountsIsArray: Array.isArray(eventCounts),
                eventCountsLength: Array.isArray(eventCounts) ? eventCounts.length : 'N/A',
                eventCountsRaw: eventCounts,
                eventCountsFirst: Array.isArray(eventCounts) && eventCounts.length > 0 ? eventCounts[0] : null
            });

            if (eventCounts && eventCounts.length > 0) {
                totalEventsBeforeClustering = Number(eventCounts[0].total);
                logger.info('✅ [DEBUG] totalEventsBeforeClustering asignado', {
                    totalEventsBeforeClustering,
                    rawTotal: eventCounts[0].total,
                    rawTotalType: typeof eventCounts[0].total
                });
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
                        details: any;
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
                        let details: any = {};
                        if (e.details) {
                            if (typeof e.details === 'string') {
                                try {
                                    details = JSON.parse(e.details);
                                } catch (parseError) {
                                    details = {};
                                }
                            } else if (typeof e.details === 'object') {
                                details = e.details;
                            }
                        }

                        const valores = details.valores || {};
                        const si = details.si ?? valores.si ?? 0;
                        const roll = details.roll ?? valores.roll ?? 0;
                        let ay = details.ay ?? valores.ay ?? 0;
                        const ax = details.ax ?? valores.ax ?? 0;
                        const az = details.az ?? valores.az ?? 0;
                        let gx = details.gx ?? valores.gx ?? 0;
                        const gy = details.gy ?? valores.gy ?? 0;
                        const gz = details.gz ?? valores.gz ?? 0;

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
                        let speed = e.speed ?? details.velocity ?? valores.velocity ?? valores.speed ?? 0;

                        // Rotativo
                        const canData = details.can || {};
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
                filteredClusters = await clusterEventsPostGIS(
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
                );
                const clustersBeforeFilter = filteredClusters.length;
                filteredClusters = filteredClusters.filter(cluster => cluster.frequency >= minFrequency);
                eventosProcesados = filteredClusters.flatMap(cluster => Array.isArray(cluster.event_list) ? cluster.event_list : []);
                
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
                    const details = e.details as any || {};
                    const si = details.valores?.si ?? details.si ?? 0;

                    // ✅ CORRECCIÓN: Extraer velocidad del evento (puede estar en e.speed o details.velocity)
                    // ✅ NO usar || 0 porque convierte null en 0, usar ?? null
                    let eventSpeed: number | null = e.speed ?? null;
                    if (!eventSpeed || eventSpeed === 0) {
                        eventSpeed = details.velocity ?? details.valores?.velocity ?? null;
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
                            const limitInfo = await tomtomSpeedLimitsService.obtenerLimiteVelocidad(e.lat, e.lon);
                            speedLimit = limitInfo.speedLimit || 0;

                            // ✅ Si no hay límite de TomTom, usar fallback según tipo de vía
                            if (!speedLimit || speedLimit <= 0) {
                                // Detectar tipo de vía por velocidad
                                const inPark = false; // TODO: implementar detección de parque
                                let roadType: 'urban' | 'interurban' | 'highway' = 'urban';
                                if (eventSpeed > 100) roadType = 'highway';
                                else if (eventSpeed > 70) roadType = 'interurban';

                                // Límites DGT para vehículos de emergencia
                                const rotativoOn = e.rotativoState === 1;
                                if (inPark) {
                                    speedLimit = 20;
                                } else if (rotativoOn) {
                                    speedLimit = roadType === 'highway' ? 140 : roadType === 'interurban' ? 120 : 80;
                                } else {
                                    speedLimit = roadType === 'highway' ? 120 : roadType === 'interurban' ? 90 : 50;
                                }
                            }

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
                            ? `Índice crítico <= ${SEVERITY_THRESHOLDS.GRAVE_MAX * 100}% (${(si * 100).toFixed(1)}%). Riesgo muy alto de vuelco.`
                            : 'Evento grave según clasificación.';
                    } else if (severity === 'moderada') {
                        category = '🟡 Moderado';
                        categoryDescription = si && !isNaN(si) && si > 0
                            ? `Índice entre ${SEVERITY_THRESHOLDS.GRAVE_MAX * 100}-${SEVERITY_THRESHOLDS.MODERADA_MAX * 100}% (${(si * 100).toFixed(1)}%). Requiere atención.`
                            : 'Evento moderado según clasificación.';
                    } else {
                        category = '🟢 Leve';
                        categoryDescription = si && !isNaN(si) && si > 0
                            ? `Índice > ${SEVERITY_THRESHOLDS.MODERADA_MAX * 100}% (${(si * 100).toFixed(1)}%). Evento de bajo riesgo.`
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

                const clusters = clusterEventsFallback(filteredEvents, clusterRadius, timeWindowSeconds);
                filteredClusters = clusters.filter(cluster => cluster.frequency >= minFrequency);
                eventosProcesados = filteredEvents;
            }
        }

        if (mode === 'single' && filteredClusters.length > 0) {
            const singleEvents: any[] = [];
            filteredClusters.forEach(cluster => {
                cluster.event_list.forEach((e: any, idx: number) => {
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
                    const details = (e.details as any) || {};
                    const si = details.valores?.si ?? details.si ?? 0;
                    const severity = classifySeverityFromSILower(si, (e as any).severity);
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

                const clusters = clusterEventsFallback(filteredEvents, Math.max(20, clusterRadius), timeWindowSeconds);
                filteredClusters = clusters.filter((c: any) => (c.frequency || 0) >= minFrequency);
                eventosProcesados = filteredClusters.flatMap((c: any) => c.events || []);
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

                const clustersVel = clusterEvents(eventosVel, Math.max(20, clusterRadius), timeWindowSeconds);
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

        // ✅ CORRECCIÓN: Usar el total de eventos ANTES del clustering para las estadísticas
        // Esto muestra el total real de eventos que cumplen con los filtros, no solo los que forman clusters
        const totalEventsForStats = totalEventsBeforeClustering > 0 ? totalEventsBeforeClustering : totalEventos;

        // ✅ CORRECCIÓN: Calcular estadísticas desde eventos procesados si no hay datos previos
        let severityStatsForResponse = totalEventsBeforeClustering > 0 ? totalEventsBySeverity : {
            grave: eventosProcesados.filter(e => {
                const sev = (e.severity || '').toLowerCase().trim();
                return sev === 'grave' || sev === 'crítica' || sev === 'critica';
            }).length,
            moderada: eventosProcesados.filter(e => {
                const sev = (e.severity || '').toLowerCase().trim();
                return sev === 'moderada' || sev === 'moderado';
            }).length,
            leve: eventosProcesados.filter(e => {
                const sev = (e.severity || '').toLowerCase().trim();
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
            const sev = (e.severity || '').toLowerCase().trim();
            return sev === 'grave' || sev === 'crítica' || sev === 'critica';
        });
        const eventosModerada = eventosProcesados.filter(e => {
            const sev = (e.severity || '').toLowerCase().trim();
            return sev === 'moderada' || sev === 'moderado';
        });
        const eventosLeve = eventosProcesados.filter(e => {
            const sev = (e.severity || '').toLowerCase().trim();
            return sev === 'leve' || sev === '' || !e.severity;
        });

        const siGrave = eventosGrave.map(e => e.si).filter(si => si !== undefined && !isNaN(si) && si > 0);
        const siModerada = eventosModerada.map(e => e.si).filter(si => si !== undefined && !isNaN(si) && si > 0);
        const siLeve = eventosLeve.map(e => e.si).filter(si => si !== undefined && !isNaN(si) && si > 0);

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
                id: e.id?.substring(0, 8) || 'N/A',
                severity: e.severity,
                severityLower: (e.severity || '').toLowerCase().trim(),
                si: e.si,
                siPercent: e.si ? (e.si * 100).toFixed(1) + '%' : 'N/A',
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
        const organizationId = (req as any).orgId || (req as any).user?.organizationId;
        
        // 🔍 LOGGING DIAGNÓSTICO: Capturar usuario y parámetros
        const userInfo = {
            userId: (req as any).user?.id,
            email: (req as any).user?.email,
            role: (req as any).user?.role,
            organizationId: (req as any).user?.organizationId,
            orgIdFromMiddleware: (req as any).orgId,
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

        let clusters: any[] = [];
        let clustersFromCache = false;
        let statisticsFromCriticalCache: { totalEvents?: number; totalClusters?: number; grave?: number; moderada?: number; leve?: number } | null = null;
        // Declarado en scope del handler para evitar ReferenceError si se referencia fuera del bloque
        let cachedCritical: { success: boolean; data: any } | null = null;

        if (!forceRefresh) {
            cachedCritical = await mapDataCache.get<{ success: boolean; data: any }>(criticalPointsCacheKey);
            if (cachedCritical && cachedCritical.data && cachedCritical.data.clusters && Array.isArray(cachedCritical.data.clusters)) {
                clusters = cachedCritical.data.clusters;
                clustersFromCache = true;
                if (cachedCritical.data.statistics) {
                    statisticsFromCriticalCache = cachedCritical.data.statistics;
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
        } else {
            logger.debug('[Hotspots] Force refresh activado en ranking, ignorando cache de critical-points', { cacheKey: criticalPointsCacheKey });
        }

        if (!clustersFromCache) {
            try {
                // ✅ Usar exactamente la misma función que critical-points
                clusters = await clusterEventsPostGIS(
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
                );

                logger.info(`Ranking con PostGIS: ${clusters.length} clusters encontrados`);
                
                // ✅ Si PostGIS devolvió 0 clusters pero SÍ hay eventos: usar clustering JS (mismo fallback que critical-points)
                if (clusters.length === 0) {
                    try {
                        // Contar eventos primero para verificar si hay datos
                        const dateFrom = startDate ? new Date(startDate) : undefined;
                        const dateToExclusive = endDate ? (() => {
                            const date = new Date(endDate);
                            date.setDate(date.getDate() + 1);
                            return date;
                        })() : undefined;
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
                            countConditionsRanking.push(Prisma.sql`se.timestamp <= ${dateToExclusive}`);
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
                                    ...(dateToExclusive ? { timestamp: { lte: dateToExclusive } } : {}),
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
                                const details = (e.details as any) || {};
                                const si = details.valores?.si ?? details.si ?? 0;
                                const severity = classifySeverityFromSILower(si, (e as any).severity);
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

                            const clustersJS = clusterEventsFallback(filteredEventsRanking, Math.max(20, clusterRadius), timeWindowSeconds);
                            clusters = clustersJS.filter((c: any) => (c.frequency || 0) >= minFrequency);
                            logger.info(`Ranking: Clustering JS generó ${clusters.length} zonas`, { eventos: filteredEventsRanking.length });
                        }
                    } catch (fallbackErr) {
                        logger.warn('[Hotspots] Error en fallback de clustering JS para ranking', { error: fallbackErr });
                    }
                }
            } catch (postgisError: any) {
                logger.error('Error en PostGIS clustering para ranking:', {
                    message: postgisError.message,
                    code: postgisError.code,
                    stack: postgisError.stack?.split('\n').slice(0, 10).join('\n')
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
                const grave = eventList.filter((e: any) => {
                    const sev = e.severity?.toLowerCase() || 'leve';
                    return sev === 'grave' || sev === 'crítica';
                }).length;
                const moderada = eventList.filter((e: any) => {
                    const sev = e.severity?.toLowerCase() || 'leve';
                    return sev === 'moderada';
                }).length;
                const leve = eventList.filter((e: any) => {
                    const sev = e.severity?.toLowerCase() || 'leve';
                    return sev === 'leve' && sev !== 'grave' && sev !== 'moderada';
                }).length;

                cluster.severity_counts = {
                    grave,
                    moderada,
                    leve
                };
            }

            // ✅ CORRECCIÓN CRÍTICA: frequency es el total de eventos (ej: 13)
            // severity_counts debe sumar exactamente frequency
            const totalEventsInCluster = cluster.frequency || 0;
            let graveCount = cluster.severity_counts?.grave || 0;
            let moderadaCount = cluster.severity_counts?.moderada || 0;
            let leveCount = cluster.severity_counts?.leve || 0;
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
            const eventCount = cluster.totalEvents || cluster.frequency || 0;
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
            const aTotal = a.totalEvents || a.frequency || 0;
            const bTotal = b.totalEvents || b.frequency || 0;
            const aWeight = aTotal * (severityWeight[a.dominantSeverity || 'leve'] || 1);
            const bWeight = bTotal * (severityWeight[b.dominantSeverity || 'leve'] || 1);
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
            const rankingItem = {
                rank: index + 1,
                location: cluster.location || `${cluster.lat?.toFixed(4) || '0.0000'}, ${cluster.lng?.toFixed(4) || '0.0000'}`,
                totalEvents: cluster.totalEvents || cluster.frequency || 0,
                grave: cluster.severity_counts?.grave || 0,
                moderada: cluster.severity_counts?.moderada || 0,
                leve: cluster.severity_counts?.leve || 0,
                lat: cluster.lat,
                lng: cluster.lng,
                lastOccurrence: cluster.lastOccurrence,
                dominantSeverity: cluster.dominantSeverity || 'leve',
                // ✅ NUEVO: Incluir eventos y vehicleIds para el mapa
                events: cluster.events || [],
                vehicleIds: cluster.vehicleIds || [],
                id: cluster.id,
                frequency: cluster.frequency || cluster.totalEvents || 0,
                severity_counts: cluster.severity_counts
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
            totalEvents = statisticsFromCriticalCache.totalEvents || 0;
            totalGrave = statisticsFromCriticalCache.grave || 0;
            totalModerada = statisticsFromCriticalCache.moderada || 0;
            totalLeve = statisticsFromCriticalCache.leve || 0;
            logger.info('✅ Usando estadísticas desde cache de critical-points', {
                totalEvents,
                totalGrave,
                totalModerada,
                totalLeve
            });
        } else {
            // Fallback: sumar eventos de todos los clusters (no solo del ranking)
            totalEvents = clusters.reduce((sum, cluster) => sum + (cluster.totalEvents || cluster.frequency || 0), 0);
            totalGrave = clusters.reduce((sum, cluster) => sum + (cluster.severity_counts?.grave || 0), 0);
            totalModerada = clusters.reduce((sum, cluster) => sum + (cluster.severity_counts?.moderada || 0), 0);
            totalLeve = clusters.reduce((sum, cluster) => sum + (cluster.severity_counts?.leve || 0), 0);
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
        const organizationId = (req as any).orgId || (req as any).user?.organizationId;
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
            const cached = await mapDataCache.get<{ clusters: any[]; ranking: any[]; statistics: any }>(cacheKey);
            if (cached && Array.isArray(cached.clusters)) {
                logger.info('[Hotspots] summary cache hit', { cacheKey, clustersCount: cached.clusters?.length ?? 0 });
                logger.info('[Hotspots] summary timing', { elapsedMs: Date.now() - t0Summary, source: 'cache' });
                return sendSuccess(res, cached);
            }
        }

        const clusters = await clusterEventsPostGIS(organizationId, clusterRadius, minFrequency, timeWindowSeconds, {
            from,
            to,
            vehicleIds,
            severity: severityFilter !== 'all' ? severityFilter : undefined,
            rotativo: rotativoFilter,
            turnDirection: turnDirectionFilter !== 'all' ? turnDirectionFilter : undefined,
            eventType: eventTypeFilter !== 'all' ? eventTypeFilter : undefined
        });

        const normalizedClusters = clusters.map((cluster: any) => {
            const eventList = cluster.event_list || cluster.events || [];
            if (!cluster.severity_counts && eventList.length > 0) {
                const grave = eventList.filter((e: any) => /grave|crítica|critica/i.test(String(e.severity || ''))).length;
                const moderada = eventList.filter((e: any) => /moderada|moderado/i.test(String(e.severity || ''))).length;
                const leve = Math.max(0, (cluster.frequency || 0) - grave - moderada);
                cluster.severity_counts = { grave, moderada, leve };
            }
            cluster.totalEvents = cluster.frequency || cluster.totalEvents || 0;
            return cluster;
        });

        const totalEvents = normalizedClusters.reduce((sum: number, c: any) => sum + (c.totalEvents || c.frequency || 0), 0);
        const totalGrave = normalizedClusters.reduce((sum: number, c: any) => sum + (c.severity_counts?.grave || 0), 0);
        const totalModerada = normalizedClusters.reduce((sum: number, c: any) => sum + (c.severity_counts?.moderada || 0), 0);
        const totalLeve = normalizedClusters.reduce((sum: number, c: any) => sum + (c.severity_counts?.leve || 0), 0);

        const statistics = {
            totalEvents,
            totalClusters: normalizedClusters.length,
            grave: totalGrave,
            moderada: totalModerada,
            leve: totalLeve,
            eventsWithoutCoords: 0,
            totalEventsIncludingNoCoords: totalEvents
        };

        const sortedByFrequency = [...normalizedClusters].sort((a: any, b: any) => (b.totalEvents || b.frequency || 0) - (a.totalEvents || a.frequency || 0));
        const ranking = sortedByFrequency.slice(0, limit).map((cluster: any, idx: number) => ({
            rank: idx + 1,
            id: cluster.id,
            lat: cluster.lat,
            lng: cluster.lng,
            totalEvents: cluster.totalEvents || cluster.frequency || 0,
            frequency: cluster.frequency || cluster.totalEvents || 0,
            grave: cluster.severity_counts?.grave ?? 0,
            moderada: cluster.severity_counts?.moderada ?? 0,
            leve: cluster.severity_counts?.leve ?? 0,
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
