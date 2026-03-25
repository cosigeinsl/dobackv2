/**
 * Hooks unificados para carga de datos (KPIs, sesiones, timeline, rutas, estabilidad, daily report).
 * Plan de división: extraer por dominio a useUnifiedDataLoader/sessions.ts, daily.ts, stability.ts, kpis.ts
 * y reexportar desde este archivo para no romper imports.
 */
import { useQuery, UseQueryOptions } from '@tanstack/react-query';
import { useCallback, useEffect as _useEffect, useMemo, useRef } from 'react';
import { TelemetryAPI } from '../api/telemetry-v2';
import { SPEED_ENDPOINTS } from '../config/api';
import { useAuth } from '../contexts/AuthContext';
import { apiService } from '../services/api';
import type { ApiResponse } from '../types/api';
import {
    KPIData,
    loadKPIData,
    transformKPIDataToCompleteSummary,
    UnifiedDataOptions
} from '../services/unifiedDataService';
import { logger } from '../utils/logger';
import { useGlobalFilters } from './useGlobalFilters';

/**
 * Hook unificado para cargar datos de KPIs con React Query.
 * Carga normal usa caché del backend; use refetchWithForce() para refresco manual (Actualizar).
 */
export function useKPIsData(options?: {
    enabled?: boolean;
    staleTime?: number;
    gcTime?: number;
}) {
    const { user } = useAuth();
    const { filters: _filters, getApiQuery, filterVersion, updateTrigger } = useGlobalFilters();
    const forceNextRefetchRef = useRef(false);

    const apiQuery = getApiQuery();
    const vehicleIdsFromArray = apiQuery['vehicleIds[]'] as string[] | undefined;
    const vehicleIdsFromField = apiQuery.vehicleIds ? (Array.isArray(apiQuery.vehicleIds) ? apiQuery.vehicleIds as string[] : [apiQuery.vehicleIds as string]) : undefined;
    const vehicleIdsFromVehicles = apiQuery.vehicles ? (apiQuery.vehicles as string).split(',').map((s: string) => s.trim()).filter(Boolean) : undefined;
    const vehicleIds = vehicleIdsFromArray || vehicleIdsFromField || vehicleIdsFromVehicles;
    const queryOptions: UnifiedDataOptions = {
        organizationId: user?.organizationId ?? undefined,
        startDate: (apiQuery.startDate || apiQuery.from) as string | undefined,
        endDate: (apiQuery.endDate || apiQuery.to) as string | undefined,
        vehicleIds
    };
    const startDate = apiQuery.startDate || apiQuery.from;
    const endDate = apiQuery.endDate || apiQuery.to;
    const vehicleIdsStr = (vehicleIds ?? []).slice().sort().join(',');
    // Clave estable por valores (evita refetch en cada render por referencia nueva de queryOptions)
    const queryKey = useMemo(
        () => ['kpis', 'unified', startDate, endDate, vehicleIdsStr, filterVersion, updateTrigger],
        [startDate, endDate, vehicleIdsStr, filterVersion, updateTrigger]
    );

    const queryConfig: UseQueryOptions<KPIData, Error> = {
        queryKey,
        queryFn: async () => {
            const force = forceNextRefetchRef.current;
            if (force) {
                forceNextRefetchRef.current = false;
            }
            const optionsWithForce = { ...queryOptions, force };
            if (import.meta.env.DEV) logger.info('Cargando KPIs desde hook unificado', { queryOptions: optionsWithForce });
            return await loadKPIData(optionsWithForce);
        },
        enabled: options?.enabled !== false && !!user?.organizationId,
        staleTime: options?.staleTime ?? 60 * 1000, // 1 minuto por defecto
        gcTime: options?.gcTime ?? 5 * 60 * 1000, // 5 minutos por defecto
        retry: 2,
        retryDelay: 1000
    };

    const query = useQuery(queryConfig);

    const refetchWithForce = useCallback(() => {
        forceNextRefetchRef.current = true;
        return query.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- query.refetch stable
    }, [query.refetch]);

    // Transformar datos a formato CompleteSummary para compatibilidad
    const transformedData = query.data ? transformKPIDataToCompleteSummary(query.data) : undefined;

    return {
        ...query,
        data: transformedData,
        kpisData: query.data, // Datos en formato unificado
        kpis: transformedData, // Alias para compatibilidad
        refetchWithForce
    };
}

/**
 * Hook específico para datos de puntos negros
 * Carga clusters y ranking en paralelo
 */
export function useBlackSpotsData(options?: {
    enabled?: boolean;
    staleTime?: number;
    additionalParams?: Record<string, unknown>;
    /** Solo en refetch manual (ej. botón Actualizar); no enviar en carga normal para usar caché backend */
    forceRefresh?: boolean;
}) {
    const { user } = useAuth();
    const { getApiQuery, filterVersion, updateTrigger } = useGlobalFilters();

    const apiQuery = getApiQuery();

    // Construir parámetros de query base (SIN additionalParams para evitar duplicación)
    const baseParams: Record<string, unknown> = {
        organizationId: user?.organizationId,
        ...(apiQuery.startDate || apiQuery.from ? { startDate: apiQuery.startDate || apiQuery.from } : {}),
        ...(apiQuery.endDate || apiQuery.to ? { endDate: apiQuery.endDate || apiQuery.to } : {}),
        ...(apiQuery.vehicles
            ? { vehicleIds: (apiQuery.vehicles as string).split(',') }
            : {})
    };

    const queryKey = ['blackSpots', 'unified', baseParams, options?.additionalParams, options?.forceRefresh, filterVersion, updateTrigger];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            if (import.meta.env.DEV) logger.info('Cargando puntos negros desde hook unificado', { baseParams, additionalParams: options?.additionalParams });

            // Construir parámetros para critical-points (baseParams + additionalParams)
            const criticalPointsParams = new URLSearchParams();

            // Agregar parámetros base
            Object.keys(baseParams).forEach(key => {
                const value = baseParams[key];
                if (Array.isArray(value)) {
                    value.forEach(v => criticalPointsParams.append(key, String(v)));
                } else if (value !== undefined && value !== null) {
                    criticalPointsParams.append(key, String(value));
                }
            });

            // Agregar parámetros adicionales específicos (solo una vez)
            if (options?.additionalParams) {
                Object.keys(options.additionalParams).forEach(key => {
                    const value = options.additionalParams?.[key];
                    if (value !== undefined && value !== null && value !== 'all') {
                        criticalPointsParams.append(key, String(value));
                    }
                });
            }

            // Construir parámetros para ranking (similar pero con limit; más clusters para no cortar datos)
            const rankingParams = new URLSearchParams(criticalPointsParams);
            rankingParams.append('limit', '200');

            const forceRefresh = options?.forceRefresh === true;
            const summaryParams = new URLSearchParams(criticalPointsParams);
            summaryParams.append('limit', '200');
            const summarySuffix = forceRefresh ? '&forceRefresh=true' : '';

            // ✅ Bootstrap único: 1 request a /summary (clusters + ranking + statistics)
            try {
                const summaryUrl = `/api/hotspots/summary?${summaryParams.toString()}${summarySuffix}`;
                const summaryRaw = await apiService.get(summaryUrl) as { data?: Record<string, unknown> } | Record<string, unknown>;
                const summaryResponse = (summaryRaw?.data ?? summaryRaw) as Record<string, unknown>;
                if (summaryResponse && Array.isArray(summaryResponse.clusters)) {
                    const stats = (summaryResponse.statistics || {}) as Record<string, unknown>;
                    if (import.meta.env.DEV) logger.info('✅ Puntos negros desde GET /summary (1 request)', {
                        clustersCount: summaryResponse.clusters?.length ?? 0,
                        rankingCount: (summaryResponse.ranking as unknown[] | undefined)?.length ?? 0
                    });
                    return {
                        clusters: summaryResponse.clusters || [],
                        ranking: summaryResponse.ranking || [],
                        statistics: stats,
                        apiTotals: stats.totalEvents !== undefined ? { totalEvents: stats.totalEvents ?? 0, totalClusters: stats.totalClusters ?? 0 } : null,
                        eventsWithoutCoords: stats.eventsWithoutCoords ?? 0,
                        totalEventsIncludingNoCoords: stats.totalEventsIncludingNoCoords ?? stats.totalEvents ?? 0,
                        eventsWithoutCoordsList: summaryResponse.eventsWithoutCoordsList || []
                    };
                }
            } catch (summaryErr) {
                logger.warn('Summary fallback a critical-points + ranking', { error: summaryErr });
            }

            const criticalPointsSuffix = forceRefresh ? '&forceRefresh=true' : '';
            const rankingSuffix = forceRefresh ? '&forceRefresh=true&force=true' : '';

            // Fallback: 2 requests (critical-points + ranking)
            if (import.meta.env.DEV) logger.info('🔍 Calling hotspots APIs (fallback):', {
                criticalPoints: {
                    url: `/api/hotspots/critical-points?${criticalPointsParams.toString()}`,
                    params: Object.fromEntries(criticalPointsParams),
                    paramsArray: Array.from(criticalPointsParams.entries()),
                    hasOrganizationId: criticalPointsParams.has('organizationId'),
                    organizationId: criticalPointsParams.get('organizationId'),
                    hasStartDate: criticalPointsParams.has('startDate'),
                    startDate: criticalPointsParams.get('startDate'),
                    hasEndDate: criticalPointsParams.has('endDate'),
                    endDate: criticalPointsParams.get('endDate'),
                    hasVehicleIds: criticalPointsParams.has('vehicleIds'),
                    vehicleIds: criticalPointsParams.getAll('vehicleIds'),
                    allParams: Array.from(criticalPointsParams.entries()).reduce((acc, [key, value]) => {
                        if (acc[key]) {
                            acc[key] = Array.isArray(acc[key]) ? [...acc[key], value] : [acc[key], value];
                        } else {
                            acc[key] = value;
                        }
                        return acc;
                    }, {} as Record<string, unknown>)
                },
                ranking: {
                    url: `/api/hotspots/ranking?${rankingParams.toString()}`,
                    params: Object.fromEntries(rankingParams),
                    paramsArray: Array.from(rankingParams.entries())
                }
            });

            // Cargar ambos endpoints en paralelo (sin forceRefresh en carga normal para usar caché backend)
            let clustersResponse: unknown;
            let rankingResponse: unknown;

            try {
                const criticalPointsUrl = `/api/hotspots/critical-points?${criticalPointsParams.toString()}${criticalPointsSuffix}`;
                if (import.meta.env.DEV) logger.info('🚀 Iniciando petición critical-points', {
                    url: criticalPointsUrl,
                    params: Object.fromEntries(criticalPointsParams),
                    forceRefresh
                });

                const clustersPromise = apiService.get(criticalPointsUrl)
                    .then(response => {
                        if (import.meta.env.DEV) logger.info('✅ Critical-points response recibida en then', {
                            type: typeof response,
                            hasSuccess: 'success' in (response || {}),
                            success: (response as { success?: boolean })?.success,
                            keys: response ? Object.keys(response) : [],
                            isEmpty: response && typeof response === 'object' && Object.keys(response).length === 0,
                            responseValue: response
                        });
                        return response;
                    })
                    .catch(err => {
                        logger.error('❌ Error en critical-points API (catch)', {
                            error: err,
                            message: err?.message,
                            response: err?.response?.data,
                            status: err?.response?.status,
                            statusText: err?.response?.statusText,
                            url: criticalPointsUrl,
                            errorType: err?.constructor?.name,
                            errorStack: err?.stack?.substring(0, 500)
                        });
                        // Retornar objeto con estructura esperada pero vacío
                        return { success: false, error: err?.message || 'Error desconocido', data: null };
                    });

                const rankingPromise = apiService.get(`/api/hotspots/ranking?${rankingParams.toString()}${rankingSuffix}`)
                    .then(response => {
                        if (import.meta.env.DEV) logger.info('✅ Ranking response recibida', {
                            type: typeof response,
                            hasSuccess: 'success' in (response || {}),
                            success: (response as { success?: boolean })?.success,
                            keys: response ? Object.keys(response) : []
                        });
                        return response;
                    })
                    .catch(err => {
                        logger.error('❌ Error en ranking API', {
                            error: err,
                            message: err?.message,
                            response: err?.response?.data,
                            status: err?.response?.status,
                            statusText: err?.response?.statusText,
                            url: `/api/hotspots/ranking?${rankingParams.toString()}`
                        });
                        // Retornar objeto con estructura esperada pero vacío
                        return { success: false, error: err?.message || 'Error desconocido', data: null };
                    });

                [clustersResponse, rankingResponse] = await Promise.all([clustersPromise, rankingPromise]);
            } catch (error) {
                logger.error('❌ Error crítico cargando hotspots APIs', {
                    error,
                    message: error instanceof Error ? error.message : String(error),
                    stack: error instanceof Error ? error.stack : undefined
                });
                // Retornar estructura vacía pero válida
                clustersResponse = { success: false, error: 'Error crítico', data: null };
                rankingResponse = { success: false, error: 'Error crítico', data: null };
            }

            // 🔍 DEBUG CRÍTICO: Log completo de respuestas sin procesar
            const _clustersRespDebug = clustersResponse as ApiResponse<unknown> | null | undefined;
            const _rankingRespDebug = rankingResponse as ApiResponse<unknown> | null | undefined;
            if (import.meta.env.DEV) logger.info('🔍 Hotspots API responses RAW:', {
                clustersResponseType: typeof clustersResponse,
                clustersResponseKeys: _clustersRespDebug ? Object.keys(_clustersRespDebug) : 'null/undefined',
                clustersResponseSuccess: _clustersRespDebug?.success,
                clustersResponseHasData: !!_clustersRespDebug?.data,
                clustersResponseDataKeys: _clustersRespDebug?.data ? Object.keys(_clustersRespDebug.data as Record<string, unknown>) : 'no data',
                clustersResponseDataClusters: (_clustersRespDebug?.data as Record<string, unknown>)?.clusters,
                clustersResponseDataClustersLength: Array.isArray((_clustersRespDebug?.data as Record<string, unknown>)?.clusters) ? ((_clustersRespDebug!.data as Record<string, unknown>).clusters as unknown[]).length : 'not array',
                rankingResponseType: typeof rankingResponse,
                rankingResponseKeys: _rankingRespDebug ? Object.keys(_rankingRespDebug) : 'null/undefined',
                rankingResponseSuccess: _rankingRespDebug?.success,
                rankingResponseHasData: !!_rankingRespDebug?.data,
                rankingResponseDataKeys: _rankingRespDebug?.data ? Object.keys(_rankingRespDebug.data as Record<string, unknown>) : 'no data',
                rankingResponseDataRanking: (_rankingRespDebug?.data as Record<string, unknown>)?.ranking,
                rankingResponseDataRankingLength: Array.isArray((_rankingRespDebug?.data as Record<string, unknown>)?.ranking) ? ((_rankingRespDebug!.data as Record<string, unknown>).ranking as unknown[]).length : 'not array'
            });

            // Extraer datos de clusters
            let clustersData: { clusters: Record<string, unknown>[]; statistics: Record<string, unknown>; eventsWithoutCoords?: unknown[]; eventsWithoutCoordsList?: unknown[] } | undefined;
            const clustersResp = clustersResponse as ApiResponse<unknown> & Record<string, unknown>;

            // ✅ CORRECCIÓN: Verificar si la respuesta está vacía o es null/undefined
            if (!clustersResp || (typeof clustersResp === 'object' && Object.keys(clustersResp).length === 0)) {
                logger.warn('⚠️ Clusters response está vacío o es null', {
                    isNull: clustersResp === null,
                    isUndefined: clustersResp === undefined,
                    isEmpty: typeof clustersResp === 'object' && Object.keys(clustersResp).length === 0,
                    type: typeof clustersResp
                });
                clustersData = { clusters: [], statistics: {} as Record<string, unknown> };
            } else if (clustersResp?.success !== undefined) {
                // Formato: { success: true, data: { clusters: [...], statistics: {...} } }
                if (clustersResp.success && clustersResp.data) {
                    clustersData = clustersResp.data as unknown as typeof clustersData;
                    if (import.meta.env.DEV) logger.info('✅ Clusters data extraído (formato success/data)', {
                        hasClusters: !!clustersData!.clusters,
                        clustersLength: Array.isArray(clustersData!.clusters) ? clustersData!.clusters.length : 'not array',
                        hasStatistics: !!clustersData!.statistics
                    });
                } else if (!clustersResp.success) {
                    logger.warn('⚠️ Clusters response con success=false', {
                        error: clustersResp.error,
                        message: clustersResp.message,
                        details: clustersResp.details
                    });
                    clustersData = { clusters: [], statistics: {} as Record<string, unknown> };
                } else {
                    logger.warn('⚠️ Clusters response sin data', {
                        success: clustersResp.success,
                        keys: Object.keys(clustersResp),
                        hasData: !!clustersResp.data
                    });
                    clustersData = { clusters: [], statistics: {} as Record<string, unknown> };
                }
            } else if (clustersResp?.clusters !== undefined) {
                // Formato: { clusters: [...], statistics: {...} } (sin wrapper success/data)
                clustersData = clustersResp as unknown as typeof clustersData;
                if (import.meta.env.DEV) logger.info('✅ Clusters data extraído (formato directo)', {
                    hasClusters: !!clustersData!.clusters,
                    clustersLength: Array.isArray(clustersData!.clusters) ? clustersData!.clusters.length : 'not array'
                });
            } else {
                // Formato desconocido, intentar usar directamente
                logger.warn('⚠️ Formato de clusters response desconocido, usando directamente', {
                    keys: Object.keys(clustersResp || {}),
                    type: typeof clustersResp,
                    value: JSON.stringify(clustersResp).substring(0, 200)
                });
                clustersData = (clustersResp as unknown as typeof clustersData) || { clusters: [], statistics: {} as Record<string, unknown> };
            }

            // Extraer datos de ranking
            let rankingData: { ranking: Record<string, unknown>[]; statistics: Record<string, unknown> } | undefined;
            const rankingResp = rankingResponse as ApiResponse<unknown> & Record<string, unknown>;

            // ✅ CORRECCIÓN: Verificar múltiples formatos de respuesta
            if (rankingResp?.success !== undefined) {
                // Formato: { success: true, data: { ranking: [...], statistics: {...} } }
                if (rankingResp.success && rankingResp.data) {
                    rankingData = rankingResp.data as unknown as typeof rankingData;
                    if (import.meta.env.DEV) logger.info('✅ Ranking data extraído (formato success/data)', {
                        hasRanking: !!rankingData!.ranking,
                        rankingLength: Array.isArray(rankingData!.ranking) ? rankingData!.ranking.length : 'not array',
                        hasStatistics: !!rankingData!.statistics
                    });
                } else if (!rankingResp.success) {
                    logger.warn('⚠️ Ranking response con success=false', {
                        error: rankingResp.error,
                        message: rankingResp.message
                    });
                    rankingData = { ranking: [], statistics: {} as Record<string, unknown> };
                } else {
                    logger.warn('⚠️ Ranking response sin data', rankingResp);
                    rankingData = { ranking: [], statistics: {} as Record<string, unknown> };
                }
            } else if (rankingResp?.ranking !== undefined) {
                // Formato: { ranking: [...], statistics: {...} } (sin wrapper success/data)
                rankingData = rankingResp as unknown as typeof rankingData;
                if (import.meta.env.DEV) logger.info('✅ Ranking data extraído (formato directo)', {
                    hasRanking: !!rankingData!.ranking,
                    rankingLength: Array.isArray(rankingData!.ranking) ? rankingData!.ranking.length : 'not array'
                });
            } else {
                // Formato desconocido, intentar usar directamente
                logger.warn('⚠️ Formato de ranking response desconocido, usando directamente', {
                    keys: Object.keys(rankingResp || {}),
                    type: typeof rankingResp
                });
                rankingData = (rankingResp as unknown as typeof rankingData) || { ranking: [], statistics: {} as Record<string, unknown> };
            }

            // Extraer ranking de la respuesta (usar rankingData que ya está procesado)
            const ranking = Array.isArray(rankingData?.ranking) ? rankingData.ranking : [];

            if (import.meta.env.DEV) logger.info('🔍 HOTSPOTS DEBUG - Final extraction summary:', {
                clustersDataKeys: clustersData ? Object.keys(clustersData) : 'null/undefined',
                clustersArray: Array.isArray(clustersData?.clusters),
                clustersLength: Array.isArray(clustersData?.clusters) ? clustersData.clusters.length : 0,
                rankingDataKeys: rankingData ? Object.keys(rankingData) : 'null/undefined',
                rankingArray: Array.isArray(rankingData?.ranking),
                rankingLength: ranking.length,
                hasStatistics: !!(clustersData?.statistics || rankingData?.statistics),
                // 🔍 CRÍTICO: Ver estructura del primer elemento si existe
                firstRankingItem: ranking?.[0] ? {
                    keys: Object.keys(ranking[0]),
                    lat: ranking[0]?.lat,
                    lng: ranking[0]?.lng,
                    totalEvents: ranking[0]?.totalEvents,
                    frequency: ranking[0]?.frequency
                } : 'no items'
            });

            // ✅ CORRECCIÓN: Ahora clustersData es resp.data, así que clustersData.clusters es correcto
            const clustersArray = Array.isArray(clustersData?.clusters) ? clustersData.clusters : [];
            const rankingArray = Array.isArray(ranking) ? ranking : [];

            // ✅ FIX CRÍTICO: Si clustersArray está vacío, usar rankingArray para el mapa
            // El backend ahora devuelve todos los campos necesarios en el ranking
            const finalClustersForMap = clustersArray.length > 0
                ? clustersArray
                : rankingArray.map((rankItem: Record<string, unknown>) => ({
                    ...rankItem,
                    // ✅ Solo mapear si no existen ya en el backend
                    id: rankItem.id || `ranking_${rankItem.rank}`,
                    frequency: rankItem.frequency || rankItem.totalEvents || 0,
                    events: rankItem.events || [],
                    vehicleIds: rankItem.vehicleIds || [],
                    severity_counts: rankItem.severity_counts || {
                        grave: rankItem.grave || 0,
                        moderada: rankItem.moderada || 0,
                        leve: rankItem.leve || 0
                    }
                }));

            if (import.meta.env.DEV) logger.info('🔍 HOTSPOTS DEBUG - Final data extraction:', {
                clustersArrayLength: clustersArray.length,
                rankingArrayLength: rankingArray.length,
                finalClustersForMapLength: finalClustersForMap.length,
                statistics: clustersData?.statistics
            });

            return {
                clusters: finalClustersForMap,  // ✅ Usar ranking como fallback
                ranking: rankingArray,
                statistics: clustersData?.statistics || rankingData?.statistics || null,
                apiTotals: clustersData?.statistics ? {
                    totalEvents: clustersData.statistics.totalEvents ?? 0,
                    totalClusters: clustersData.statistics.totalClusters ?? 0
                } : null,
                // ✅ MEJORA: Incluir eventos sin coordenadas
                eventsWithoutCoords: clustersData?.statistics?.eventsWithoutCoords ?? 0,
                totalEventsIncludingNoCoords: clustersData?.statistics?.totalEventsIncludingNoCoords ?? 0,
                // ✅ MEJORA: Incluir lista de eventos sin coordenadas GPS válidas
                eventsWithoutCoordsList: clustersData?.eventsWithoutCoords || []
            };
        },
        enabled: options?.enabled !== false && !!user?.organizationId,
        staleTime: options?.staleTime ?? 120 * 1000, // 2 minutos por defecto
        gcTime: 5 * 60 * 1000, // 5 minutos por defecto
        retry: 2,
        retryDelay: 1000
    });

    return {
        ...query,
        data: query.data || { clusters: [], ranking: [], statistics: null, apiTotals: null, eventsWithoutCoords: 0, totalEventsIncludingNoCoords: 0, eventsWithoutCoordsList: [] },
        clusters: query.data?.clusters || [],
        ranking: query.data?.ranking || [],
        statistics: query.data?.statistics || null,
        apiTotals: query.data?.apiTotals || null,
        // ✅ MEJORA: Exponer eventos sin coordenadas
        eventsWithoutCoords: query.data?.eventsWithoutCoords || 0,
        totalEventsIncludingNoCoords: query.data?.totalEventsIncludingNoCoords || 0,
        // ✅ MEJORA: Exponer lista de eventos sin coordenadas GPS válidas
        eventsWithoutCoordsList: query.data?.eventsWithoutCoordsList || []
    };
}

/**
 * Hook específico para datos de velocidad
 * Una sola petición a GET /api/speed/summary (bootstrap: violations + stats + summary + criticalZones)
 */
export function useSpeedData(options?: {
    enabled?: boolean;
    staleTime?: number;
    additionalParams?: Record<string, unknown>;
}) {
    const { user } = useAuth();
    const { getApiQuery, filterVersion, updateTrigger } = useGlobalFilters();

    const apiQuery = getApiQuery();

    const baseParams: Record<string, unknown> = {
        organizationId: user?.organizationId,
        ...(apiQuery.startDate || apiQuery.from ? { startDate: apiQuery.startDate || apiQuery.from } : {}),
        ...(apiQuery.endDate || apiQuery.to ? { endDate: apiQuery.endDate || apiQuery.to } : {}),
        ...(apiQuery.vehicles
            ? { vehicleIds: apiQuery.vehicles }
            : {})
    };

    const queryKey = ['speed', 'unified', baseParams, options?.additionalParams, filterVersion, updateTrigger];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            if (import.meta.env.DEV) logger.info('Cargando datos de velocidad desde hook unificado (bootstrap)', { baseParams, additionalParams: options?.additionalParams });

            const params = new URLSearchParams();
            Object.keys(baseParams).forEach(key => {
                const value = baseParams[key];
                if (value !== undefined && value !== null) {
                    params.append(key, String(value));
                }
            });
            if (options?.additionalParams) {
                Object.keys(options.additionalParams).forEach(key => {
                    const value = options.additionalParams?.[key];
                    if (value !== undefined && value !== null && value !== 'all') {
                        params.append(key, String(value));
                    }
                });
            }

            const url = `${SPEED_ENDPOINTS.SUMMARY}?${params.toString()}`;
            if (import.meta.env.DEV) logger.info('🔍 Calling speed bootstrap:', { url, params: Object.fromEntries(params) });

            const speedTimeout = 180000;
            const response = await apiService.get(url, { timeout: speedTimeout });

            const resp = response as { success?: boolean; data?: Record<string, unknown>; error?: string; message?: string };
            if (resp.success !== undefined && !resp.success) {
                throw new Error(resp.error || resp.message || 'Invalid speed summary response');
            }
            const data = (resp.data ?? response) as Record<string, unknown>;
            const violations = data.violations ?? [];
            const stats = data.stats ?? {};
            const summary = data.summary ?? {};
            const criticalZones = Array.isArray(data.criticalZones) ? data.criticalZones : [];

            return {
                violations,
                stats,
                summary,
                criticalZones
            };
        },
        enabled: options?.enabled !== false && !!user?.organizationId,
        staleTime: options?.staleTime ?? 120 * 1000, // 2 minutos por defecto
        gcTime: 5 * 60 * 1000, // 5 minutos por defecto
        retry: 2,
        retryDelay: 1000
    });

    return {
        ...query,
        data: query.data || { violations: [], stats: {}, summary: {}, criticalZones: [] },
        violations: query.data?.violations || [],
        stats: query.data?.stats || {},
        summary: query.data?.summary || {},
        criticalZones: query.data?.criticalZones || []
    };
}

/**
 * Bootstrap del visor: sesiones + resúmenes diarios en una sola petición
 */
export function useVisorBootstrap(options?: {
    vehicleId?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
    enabled?: boolean;
    staleTime?: number;
}) {
    const { user } = useAuth();
    const vehicleId = options?.vehicleId;
    const from = options?.from;
    const to = options?.to ?? from;
    const page = options?.page ?? 1;
    const limit = options?.limit ?? 50;

    const queryKey = ['visor', 'bootstrap', user?.organizationId, vehicleId, from, to, page, limit];

    const query = useQuery({
        queryKey,
        queryFn: () => TelemetryAPI.getVisorBootstrap({ from, to, vehicleId, page, limit }),
        // enabled: requiere vehicleId y from; orgId lo aporta el backend desde el token (req.orgId)
        enabled: (options?.enabled !== false) && !!vehicleId && !!from,
        staleTime: options?.staleTime ?? 60 * 1000,
        gcTime: 5 * 60 * 1000,
        retry: 2,
        retryDelay: 1000
    });

    return {
        ...query,
        sessions: query.data?.sessions ?? [],
        pagination: query.data?.pagination ?? null,
        dailySummary: query.data?.dailySummary ?? []
    };
}

/**
 * Hook específico para datos de sesiones con paginación
 */
export function useSessionsData(options?: {
    page?: number;
    limit?: number;
    enabled?: boolean;
    staleTime?: number;
    additionalParams?: Record<string, unknown>;
}) {
    const { user } = useAuth();
    const { getApiQuery, filterVersion, updateTrigger } = useGlobalFilters();

    const page = options?.page ?? 1;
    const limit = options?.limit ?? 50;
    const apiQuery = getApiQuery();


    // Construir parámetros de query
    // ✅ Si hay additionalParams, usarlos directamente y sobrescribir filtros globales
    // Si no hay additionalParams, usar filtros globales
    const baseParams: Record<string, unknown> = {
        page: String(page),
        limit: String(limit),
        organizationId: user?.organizationId
    };

    const queryParams: Record<string, unknown> = options?.additionalParams
        ? {
            ...baseParams,
            ...options.additionalParams // ✅ additionalParams sobrescribe todo
        }
        : {
            ...baseParams,
            // ✅ ESTANDARIZADO: Usar startDate/endDate para consistencia con otras APIs
            ...(apiQuery.startDate ? { startDate: apiQuery.startDate } : {}),
            ...(apiQuery.endDate ? { endDate: apiQuery.endDate } : {}),
            ...((apiQuery['vehicleIds[]'] as string[] | undefined)?.length ?? 0 > 0
                ? { vehicleId: (apiQuery['vehicleIds[]'] as string[])[0] } // Solo primer vehículo para compatibilidad
                : {})
        };


    // ✅ CORRECCIÓN: Incluir organizationId explícitamente en queryKey para que React Query detecte cambios
    const queryKey = ['sessions', 'unified', user?.organizationId, queryParams, page, limit, filterVersion, updateTrigger];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            if (import.meta.env.DEV) logger.info('Cargando sesiones desde hook unificado', { queryParams });

            const params = new URLSearchParams();
            Object.keys(queryParams).forEach(key => {
                const value = queryParams[key];
                if (value !== undefined && value !== null) {
                    params.append(key, String(value));
                }
            });

            const url = `/api/telemetry-v2/sessions?${params.toString()}`;
            if (import.meta.env.DEV) logger.info('🔍 useSessionsData - URL de petición:', {
                url,
                queryParams,
                hasVehicleId: !!queryParams.vehicleId,
                vehicleId: queryParams.vehicleId,
                hasStartDate: !!queryParams.startDate,
                startDate: queryParams.startDate,
                hasEndDate: !!queryParams.endDate,
                endDate: queryParams.endDate
            });

            const response = await apiService.get(url);

            // ✅ DEBUG: Log detallado de la respuesta
            const resp = response as { success?: boolean; data?: unknown; pagination?: unknown };
            if (process.env.NODE_ENV === 'development') {
                logger.info('📥 useSessionsData - Respuesta recibida:', {
                    success: resp.success,
                    hasData: !!resp.data,
                    dataType: typeof resp.data,
                    dataIsArray: Array.isArray(resp.data),
                    dataLength: Array.isArray(resp.data) ? resp.data.length : 'N/A',
                    responseKeys: Object.keys(response),
                    pagination: resp.pagination,
                    fullResponse: JSON.stringify(response).substring(0, 500)
                });
            }

            // Extraer datos de la respuesta
            let data: { sessions?: unknown[]; pagination?: unknown } | undefined;
            if (resp.success !== undefined) {
                const respTyped = response as { success: boolean; data?: unknown; pagination?: unknown };
                if (respTyped.success) {
                    // ✅ CORRECCIÓN: Verificar que data sea un array
                    let sessionsArray: unknown[] = [];

                    if (Array.isArray(respTyped.data)) {
                        // Caso 1: data es directamente un array
                        sessionsArray = respTyped.data;
                    } else if (respTyped.data && typeof respTyped.data === 'object') {
                        const dataObj = respTyped.data as Record<string, unknown>;
                        // Caso 2: data es un objeto, buscar array de sesiones dentro
                        if (Array.isArray(dataObj.sessions)) {
                            sessionsArray = dataObj.sessions;
                        } else if (Array.isArray(dataObj.data)) {
                            sessionsArray = dataObj.data;
                        } else {
                            // data es un objeto vacío o sin sesiones
                            if (process.env.NODE_ENV === 'development') {
                                logger.warn('⚠️ useSessionsData - data es un objeto sin array de sesiones:', {
                                    dataKeys: Object.keys(dataObj),
                                    dataType: typeof respTyped.data,
                                    isEmpty: Object.keys(dataObj).length === 0
                                });
                            }
                            sessionsArray = [];
                        }
                    }

                    data = {
                        sessions: sessionsArray,
                        pagination: respTyped.pagination ?? null
                    };

                    if (process.env.NODE_ENV === 'development') {
                        logger.info('✅ useSessionsData - Sesiones extraídas:', {
                            count: sessionsArray.length,
                            sample: sessionsArray.slice(0, 3).map((s: unknown) => {
                                const item = s as Record<string, unknown>;
                                return { id: item.id ?? item.sessionId, vehicleId: item.vehicleId, startTime: item.startTime };
                            })
                        });
                    }
                } else {
                    logger.warn('⚠️ useSessionsData - Respuesta sin success:', {
                        success: respTyped.success,
                        hasData: !!respTyped.data
                    });
                    data = {
                        sessions: [],
                        pagination: null
                    };
                }
            } else {
                // Respuesta sin campo success
                const raw = response as { sessions?: unknown[]; pagination?: unknown };
                data = {
                    sessions: Array.isArray(raw.sessions) ? raw.sessions : [],
                    pagination: raw.pagination ?? null
                };
                if (process.env.NODE_ENV === 'development') {
                    logger.info('✅ useSessionsData - Respuesta directa (sin success):', {
                        hasSessions: !!data?.sessions,
                        sessionsCount: Array.isArray(data?.sessions) ? data!.sessions!.length : 'N/A'
                    });
                }
            }

            return data;
        },
        enabled: options?.enabled !== false && !!user?.organizationId,
        staleTime: options?.staleTime ?? 60 * 1000, // 1 minuto por defecto
        gcTime: 5 * 60 * 1000, // 5 minutos por defecto
        retry: 2,
        retryDelay: 1000
    });

    // ✅ Asegurar que data siempre sea un array
    const sessionsData = useMemo(() => {
        if (!query.data) {
            return [];
        }
        // Snapshot sin narrowing excesivo para uso en logs
        const queryDataRaw = query.data as Record<string, unknown>;

        // Caso 1: query.data tiene sessions (formato estándar)
        if ('sessions' in query.data && Array.isArray(query.data.sessions)) {
            return query.data.sessions;
        }

        // Caso 2: query.data es directamente un array
        if (Array.isArray(query.data)) {
            return query.data;
        }

        // Caso 3: query.data tiene data que es un array
        if ('data' in query.data) {
            if (Array.isArray(query.data.data)) {
                return query.data.data;
            }
            // Si data.data tiene sessions
            if (query.data.data && typeof query.data.data === 'object' && 'sessions' in query.data.data) {
                const nestedSessions = query.data.data.sessions;
                return Array.isArray(nestedSessions) ? nestedSessions : [];
            }
        }

        // Caso 4: query.data es un objeto con propiedades que podrían ser arrays de sesiones
        if (typeof query.data === 'object') {
            // Buscar cualquier propiedad que sea un array y tenga objetos con estructura de sesión
            for (const key in query.data) {
                const value = (query.data as Record<string, unknown>)[key];
                if (Array.isArray(value) && value.length > 0) {
                    // Verificar si parece ser un array de sesiones (tiene id o sessionId)
                    const firstItem = value[0];
                    if (firstItem && (firstItem.id || firstItem.sessionId || firstItem.vehicleId)) {
                        if (process.env.NODE_ENV === 'development') {
                            logger.debug(`✅ useSessionsData: Encontrado array de sesiones en propiedad "${key}"`);
                        }
                        return value;
                    }
                }
            }
        }

        // Si llegamos aquí, el formato no es reconocido
        // Solo loggear en desarrollo para no spamear en producción
        if (process.env.NODE_ENV === 'development') {
            logger.debug('⚠️ useSessionsData: Formato no reconocido, retornando array vacío', {
                dataType: typeof query.data,
                dataKeys: typeof queryDataRaw === 'object' ? Object.keys(queryDataRaw) : 'N/A',
                dataSample: typeof queryDataRaw === 'object' ? JSON.stringify(queryDataRaw).substring(0, 200) : String(queryDataRaw)
            });
        }
        return [];
    }, [query.data]);

    return {
        ...query,
        data: sessionsData,
        pagination: query.data?.pagination || null,
        meta: query.data?.pagination || null,
        hasMore: (query.data?.pagination as Record<string, unknown> | undefined)?.hasMore || false
    };
}

/**
 * Hook específico para distribución temporal de estados operacionales
 * Usado en KPIsTab para gráfica de evolución por día
 */
export function useTimeDistribution(options?: {
    enabled?: boolean;
    staleTime?: number;
}) {
    const { user } = useAuth();
    const { getApiQuery, filters, vehicles, selectedFireStation, filterVersion, updateTrigger } = useGlobalFilters();

    const apiQuery = getApiQuery();

    // Construir parámetros de query
    const queryParams: Record<string, unknown> = {
        organizationId: user?.organizationId,
        ...(apiQuery.startDate || apiQuery.from ? { from: apiQuery.startDate || apiQuery.from } : {}),
        ...(apiQuery.endDate || apiQuery.to ? { to: apiQuery.endDate || apiQuery.to } : {})
    };

    // Agregar filtro de vehículos
    let vehicleIdsToUse: string[] | undefined;
    if (filters.vehicles && filters.vehicles.length > 0) {
        vehicleIdsToUse = filters.vehicles;
    } else if (selectedFireStation && vehicles.length > 0) {
        vehicleIdsToUse = vehicles.map((v: { id?: string }) => v.id).filter((id): id is string => !!id);
    }

    if (vehicleIdsToUse && vehicleIdsToUse.length > 0) {
        queryParams['vehicleIds[]'] = vehicleIdsToUse;
    }

    const queryKey = ['timeDistribution', 'unified', queryParams, filterVersion, updateTrigger];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            if (import.meta.env.DEV) logger.info('Cargando distribución temporal desde hook unificado', { queryParams });

            const params = new URLSearchParams();
            Object.keys(queryParams).forEach(key => {
                const value = queryParams[key];
                if (Array.isArray(value)) {
                    value.forEach(v => params.append(key, String(v)));
                } else if (value !== undefined && value !== null) {
                    params.append(key, String(value));
                }
            });
            // ✅ UNIFICACIÓN: Usar servicio unificado para garantizar consistencia con KPIs
            params.append('unified', 'true');

            const response = await apiService.get(`/api/operational-keys/estados-summary?${params.toString()}`);

            // Extraer datos de la respuesta
            const resp = response as { success?: boolean; data?: { timeDistribution?: unknown[] } };
            let data: { timeDistribution?: unknown[] };
            if (resp.success !== undefined && resp.success && resp.data) {
                data = resp.data;
            } else if (resp.success === undefined) {
                data = (response as { timeDistribution?: unknown[] }) ?? { timeDistribution: [] };
            } else {
                throw new Error('Invalid response format');
            }

            return {
                timeDistribution: data.timeDistribution || []
            };
        },
        enabled: options?.enabled !== false && !!user?.organizationId,
        staleTime: options?.staleTime ?? 60 * 1000, // 1 minuto por defecto
        gcTime: 5 * 60 * 1000, // 5 minutos por defecto
        retry: 2,
        retryDelay: 1000
    });

    return {
        ...query,
        timeDistribution: query.data?.timeDistribution || []
    };
}

/**
 * Hook opcional para ranking de sesiones
 * Usado en SessionsAndRoutesView para mostrar ranking por métricas
 */
export function useSessionsRanking(options?: {
    metric?: 'events' | 'distance' | 'duration' | 'speed';
    limit?: number;
    enabled?: boolean;
    staleTime?: number;
}) {
    const { user } = useAuth();
    const { getApiQuery, filters, filterVersion, updateTrigger } = useGlobalFilters();

    const apiQuery = getApiQuery();
    const metric = options?.metric || 'events';
    const limit = options?.limit || 10;

    // Construir parámetros de query
    const queryParams: Record<string, unknown> = {
        organizationId: user?.organizationId,
        metric: String(metric),
        limit: String(limit),
        ...(apiQuery.startDate || apiQuery.from ? { startDate: apiQuery.startDate || apiQuery.from } : {}),
        ...(apiQuery.endDate || apiQuery.to ? { endDate: apiQuery.endDate || apiQuery.to } : {})
    };

    // Agregar filtros de vehículos
    const vehicleIdsArr = apiQuery['vehicleIds[]'] as string[] | undefined;
    if (vehicleIdsArr && vehicleIdsArr.length > 0) {
        queryParams.vehicleIds = vehicleIdsArr.join(',');
    } else if (filters.vehicles && filters.vehicles.length > 0) {
        queryParams.vehicleIds = filters.vehicles.join(',');
    }

    const queryKey = ['sessionsRanking', 'unified', queryParams, metric, limit, filterVersion, updateTrigger];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            if (import.meta.env.DEV) logger.info('Cargando ranking de sesiones desde hook unificado', { queryParams });

            const params = new URLSearchParams();
            Object.keys(queryParams).forEach(key => {
                const value = queryParams[key];
                if (value !== undefined && value !== null) {
                    params.append(key, String(value));
                }
            });

            const response = await apiService.get(`/api/sessions/ranking?${params.toString()}`);

            // Extraer datos de la respuesta
            const resp = response as { success?: boolean; data?: Record<string, unknown> };
            let data: Record<string, unknown>;
            if (resp.success !== undefined && resp.success && resp.data) {
                const nested = resp.data.data as Record<string, unknown> | undefined;
                data = (nested && nested.ranking) ? nested : resp.data;
            } else if (resp.success === undefined) {
                data = (response as unknown as Record<string, unknown>) ?? {};
            } else {
                throw new Error('Invalid response format');
            }

            const raw = data?.ranking ?? (data?.data as Record<string, unknown>)?.ranking;
            const rankingData = Array.isArray(raw) ? raw : [];

            // Adaptar formato del ranking
            const adaptedRanking = rankingData.map((session: unknown) => {
                const s = session as Record<string, unknown>;
                return {
                    ...s,
                    isDaily: false,
                    sessionDate: s.startTime ? new Date(String(s.startTime)).toISOString().split('T')[0] : undefined,
                    sessionId: s.sessionId ?? s.id,
                    vehicleName: s.vehicleName ?? 'Vehículo',
                    vehicleId: s.vehicleId
                };
            });

            return {
                ranking: adaptedRanking,
                total: data?.total || adaptedRanking.length,
                metric
            };
        },
        enabled: options?.enabled !== false && !!user?.organizationId,
        staleTime: options?.staleTime ?? 60 * 1000, // 1 minuto por defecto
        gcTime: 5 * 60 * 1000, // 5 minutos por defecto
        retry: 2,
        retryDelay: 1000
    });

    return {
        ...query,
        ranking: query.data?.ranking || [],
        total: query.data?.total || 0,
        metric: query.data?.metric || metric
    };
}

/** Payload que devuelve el backend en /api/sessions/timeline (datos en la raíz, no en .data) */
export interface SessionsTimelinePayload {
    success: boolean;
    timeline?: unknown[];
    segments?: unknown[];
    cached?: boolean;
    ruta?: {
        puntos?: unknown[];
        eventosEstabilidad?: unknown;
        eventosVelocidad?: unknown;
        eventosGeocerca?: unknown;
        geocercas?: unknown;
        bounds?: { north: number; south: number; east: number; west: number };
    };
    geofences?: unknown;
    siSeries?: unknown[];
    maxGapMsUsed?: number;
    officialMetrics?: unknown;
    stabilityEvents?: unknown[];
    speedViolations?: unknown[];
    geofenceEvents?: unknown[];
    data?: unknown;
}

const TIMELINE_BATCH_SIZE = 4;
const TIMELINE_MAX_PARALLEL_REQUESTS = 3;

const asArray = <T>(value: T[] | undefined): T[] => (Array.isArray(value) ? value : []);

const mergeTimelinePayloads = (payloads: SessionsTimelinePayload[]): SessionsTimelinePayload => {
    const mergedTimeline = payloads.flatMap(payload => asArray(payload.timeline));
    const mergedSegments = payloads.flatMap(payload => asArray(payload.segments));
    const mergedSiSeries = payloads.flatMap(payload => asArray(payload.siSeries));
    const mergedStabilityEvents = payloads.flatMap(payload => asArray(payload.stabilityEvents));
    const mergedSpeedViolations = payloads.flatMap(payload => asArray(payload.speedViolations));
    const mergedGeofenceEvents = payloads.flatMap(payload => asArray(payload.geofenceEvents));

    const firstWithRuta = payloads.find(payload => payload.ruta?.puntos && payload.ruta.puntos.length > 0);

    return {
        success: true,
        timeline: mergedTimeline,
        segments: mergedSegments,
        siSeries: mergedSiSeries,
        stabilityEvents: mergedStabilityEvents,
        speedViolations: mergedSpeedViolations,
        geofenceEvents: mergedGeofenceEvents,
        geofences: payloads.flatMap(payload => asArray(payload.geofences as unknown[])),
        maxGapMsUsed: payloads.reduce((max, payload) => Math.max(max, payload.maxGapMsUsed ?? 0), 0),
        officialMetrics: payloads.find(payload => payload.officialMetrics)?.officialMetrics,
        ruta: firstWithRuta?.ruta,
        cached: payloads.every(payload => payload.cached === true),
        data: payloads.find(payload => payload.data !== undefined)?.data
    };
};

/**
 * Hook opcional para timeline operativo de sesiones
 * Usado en SessionsAndRoutesView para mostrar timeline con eventos
 */
/** Severidad mínima para filtrar eventos: grave (solo graves), moderada (grave+moderada), leve (todos), all (sin filtrar) */
export type MinSeverityFilter = 'grave' | 'moderada' | 'leve' | 'all';

export function useSessionsTimeline(options?: {
    sessionIds?: string[];
    enabled?: boolean;
    staleTime?: number;
    /** Filtrar eventos por severidad mínima. moderada = solo GRAVE+MODERADA (recomendado para reducir ruido) */
    minSeverity?: MinSeverityFilter;
}) {
    const { user } = useAuth();
    const { filterVersion, updateTrigger } = useGlobalFilters();
    const sessionIds = options?.sessionIds || [];
    const minSeverity = options?.minSeverity ?? 'leve'; // Por defecto: todos (grave, moderada, leve)

    // ✅ CORRECCIÓN: Calcular isEnabled basándose en sessionIds, ignorando options?.enabled si hay sessionIds
    // Si hay sessionIds, siempre habilitar la query (a menos que options?.enabled sea explícitamente false)
    const hasSessionIds = sessionIds.length > 0;
    const isEnabled = (options?.enabled !== false) && !!user?.organizationId && hasSessionIds;
    // ✅ Incluir hasSessionIds en queryKey para que React Query detecte cambios cuando sessionIds pasa de vacío a tener valores
    const normalizedSessionIds = Array.from(new Set(sessionIds.map(id => id.trim()).filter(Boolean)));
    const sortedSessionIds = [...normalizedSessionIds].sort();
    const queryKey = ['sessionsTimeline', 'unified', sortedSessionIds.join(','), minSeverity, isEnabled, hasSessionIds, filterVersion, updateTrigger];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            if (!sortedSessionIds || sortedSessionIds.length === 0) {
                if (import.meta.env.DEV) logger.debug('⚠️ useSessionsTimeline: sessionIds vacío, retornando null');
                return null;
            }

            if (process.env.NODE_ENV === 'development') {
                logger.info('🔄 Cargando timeline operativo desde hook unificado', {
                    sessionIdsCount: sortedSessionIds.length,
                    sessionIds: sortedSessionIds.slice(0, 5) // Primeros 5 para log
                });
            }

            const timelineBatches: string[][] = [];
            for (let i = 0; i < sortedSessionIds.length; i += TIMELINE_BATCH_SIZE) {
                timelineBatches.push(sortedSessionIds.slice(i, i + TIMELINE_BATCH_SIZE));
            }

            if (process.env.NODE_ENV === 'development') {
                logger.info('🧩 Timeline batching aplicado', {
                    totalSessionIds: sortedSessionIds.length,
                    batchSize: TIMELINE_BATCH_SIZE,
                    batchCount: timelineBatches.length,
                    parallelRequests: TIMELINE_MAX_PARALLEL_REQUESTS
                });
            }

            const timelinePayloads: SessionsTimelinePayload[] = [];

            for (let i = 0; i < timelineBatches.length; i += TIMELINE_MAX_PARALLEL_REQUESTS) {
                const chunk = timelineBatches.slice(i, i + TIMELINE_MAX_PARALLEL_REQUESTS);
                const chunkResponses = await Promise.all(chunk.map(async (batchSessionIds) => {
                    const sessionIdsParam = batchSessionIds.join(',');
                    const raw = await apiService.get<SessionsTimelinePayload>(
                        `/api/sessions/timeline?sessionIds=${sessionIdsParam}&minSeverity=${encodeURIComponent(minSeverity)}`,
                        { timeout: 120000 } // 2 minutos para timeline (puede tener muchos puntos GPS)
                    );
                    const batchResponse = raw as unknown as SessionsTimelinePayload;

                    if (!batchResponse.success) {
                        throw new Error(`Batch de timeline sin éxito para sesiones: ${sessionIdsParam}`);
                    }

                    return batchResponse;
                }));

                timelinePayloads.push(...chunkResponses);
            }

            const response = mergeTimelinePayloads(timelinePayloads);

            if (process.env.NODE_ENV === 'development') {
                logger.info('📥 Respuesta de timeline operativo recibida', {
                    success: response.success,
                    hasTimeline: !!response.timeline,
                    hasData: !!response.data,
                    responseKeys: Object.keys(response),
                    sessionIdsCount: sortedSessionIds.length
                });
            }

            // ✅ CORRECCIÓN: El backend ahora envía los datos directamente en la raíz
            // Estructura: { success: true, timeline: [...], segments: [...], cached: false }
            if (response.success && response.timeline) {
                if (process.env.NODE_ENV === 'development') {
                    logger.info('✅ Timeline operativo cargado exitosamente', {
                        hasTimeline: !!response.timeline,
                        timelineLength: response.timeline?.length || 0,
                        hasSegments: !!response.segments,
                        segmentsLength: response.segments?.length || 0,
                        cached: response.cached
                    });
                }
                return response;  // Retornar response directamente (ya tiene timeline, segments, etc.)
            }

            if (process.env.NODE_ENV === 'development') {
                logger.warn('⚠️ Timeline operativo: respuesta sin datos válidos', {
                    success: response.success,
                    hasData: !!response.data,
                    hasTimeline: !!response.timeline,
                    responseKeys: Object.keys(response)
                });
            }
            return null;
        },
        enabled: isEnabled,
        staleTime: options?.staleTime ?? 60 * 1000, // 1 minuto por defecto
        gcTime: 5 * 60 * 1000, // 5 minutos por defecto
        retry: 1,
        retryDelay: 1000
    });

    // DEBUG: Log del estado de la query (solo en desarrollo, en cuerpo del hook para no silenciar exhaustive-deps)
    if (process.env.NODE_ENV === 'development') {
        const calculatedEnabled = options?.enabled !== false && !!user?.organizationId && sortedSessionIds.length > 0;
        logger.info('🔍 useSessionsTimeline query state', {
            enabled: isEnabled,
            calculatedEnabled,
            isLoading: query.isLoading,
            isFetching: query.isFetching,
            isError: query.isError,
            error: query.error,
            hasData: !!query.data,
            sessionIdsCount: sortedSessionIds.length,
            sessionIds: sortedSessionIds.slice(0, 5),
            organizationId: user?.organizationId,
            optionsEnabled: options?.enabled
        });
    }

    return {
        ...query,
        timelineData: query.data || null
    };
}

/**
 * Hook opcional para ruta de una sesión individual
 * ✅ ACTUALIZADO: Usa endpoint optimizado /route/overview para carga rápida
 * Usa cache local para evitar recargas innecesarias
 */
export function useSessionRoute(options?: {
    sessionId?: string;
    enabled?: boolean;
    staleTime?: number;
    useOverview?: boolean; // ✅ NUEVO: Si true, usa /route/overview (rápido), si false usa endpoint legacy
}) {
    const { user } = useAuth();
    const { filterVersion, updateTrigger } = useGlobalFilters();
    const sessionId = options?.sessionId;
    const useOverview = options?.useOverview !== false; // Por defecto usar overview

    const queryKey = ['sessionRoute', 'unified', sessionId, filterVersion, updateTrigger, useOverview ? 'overview' : 'legacy'];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            if (!sessionId) {
                return null;
            }

            if (import.meta.env.DEV) logger.info('Cargando ruta de sesión desde hook unificado', {
                sessionId,
                mode: useOverview ? 'overview (optimizado)' : 'legacy'
            });

            // ✅ NUEVO: Usar endpoint optimizado si está habilitado
            if (useOverview) {
                try {
                    const { TelemetryAPI } = await import('../api/telemetry-v2');
                    const overview = await TelemetryAPI.getRouteOverview(sessionId);

                    // Adaptar formato para compatibilidad con código existente
                    return {
                        route: overview.data.map(p => ({
                            lat: p.lat,
                            lng: p.lng,
                            speed: p.speed || 0,
                            timestamp: new Date(p.ts)
                        })),
                        mode: 'overview',
                        totalPoints: overview.totalPoints,
                        simplifiedPoints: overview.simplifiedPoints,
                        compressionRatio: overview.compressionRatio
                    };
                } catch (error) {
                    logger.warn('Error cargando ruta overview, fallback a legacy', { error, sessionId });
                    // Fallback a endpoint legacy si falla
                }
            }

            // Endpoint legacy (compatibilidad)
            const response = await apiService.get<{ success?: boolean; data?: unknown }>(`/api/session-route/${sessionId}`);

            if (response.success && response.data) {
                return response.data;
            }

            return null;
        },
        enabled: options?.enabled !== false && !!user?.organizationId && !!sessionId,
        staleTime: options?.staleTime ?? 5 * 60 * 1000, // 5 minutos por defecto (rutas no cambian)
        gcTime: 10 * 60 * 1000, // 10 minutos por defecto
        retry: 2,
        retryDelay: 1000
    });

    return {
        ...query,
        routeData: query.data || null
    };
}

/**
 * ✅ NUEVO: Hook para cargar ruta detallada por rango temporal
 * Útil para reproducir timeline con detalle completo
 */
export function useSessionRouteRange(options?: {
    sessionId?: string;
    from?: string; // ISO timestamp
    to?: string; // ISO timestamp
    enabled?: boolean;
    staleTime?: number;
}) {
    const { user } = useAuth();
    const sessionId = options?.sessionId;
    const from = options?.from;
    const to = options?.to;

    const queryKey = ['sessionRouteRange', sessionId, from, to];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            if (!sessionId || !from || !to) {
                return null;
            }

            if (import.meta.env.DEV) logger.info('Cargando ruta detallada por rango', { sessionId, from, to });

            const { TelemetryAPI } = await import('../api/telemetry-v2');
            const range = await TelemetryAPI.getRouteRange(sessionId, { from, to });

            // Adaptar formato para compatibilidad
            return {
                route: range.data.map(p => ({
                    lat: p.lat,
                    lng: p.lng,
                    speed: p.speed || 0,
                    timestamp: new Date(p.ts)
                })),
                mode: 'range',
                from: range.from,
                to: range.to,
                count: range.count
            };
        },
        enabled: options?.enabled !== false && !!user?.organizationId && !!sessionId && !!from && !!to,
        staleTime: options?.staleTime ?? 1 * 60 * 1000, // 1 minuto (rangos pueden cambiar)
        gcTime: 5 * 60 * 1000, // 5 minutos
        retry: 1,
        retryDelay: 500
    });

    return {
        ...query,
        routeData: query.data || null
    };
}

/**
 * ✅ NUEVO: Hook para obtener datos completos de estabilidad de una sesión
 * Usado en SessionsAndRoutesView para gráficas avanzadas
 */
export function useStabilityDataForSession(options?: {
    sessionId?: string;
    enabled?: boolean;
    staleTime?: number;
    limit?: number;
}) {
    const { user } = useAuth();
    const sessionId = options?.sessionId;
    const limit = options?.limit ?? 5000;

    const queryKey = ['stabilityData', 'session', sessionId, limit];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            if (!sessionId) {
                return null;
            }

            if (import.meta.env.DEV) logger.info('Cargando datos completos de estabilidad para sesión', { sessionId, limit });

            const { STABILITY_ENDPOINTS } = await import('../config/api');
            const url = `${STABILITY_ENDPOINTS.SESSION_DATA(sessionId)}?limit=${limit}`;

            const response = await apiService.get<{
                sessionId: string;
                vehicleId: string;
                vehicleName: string;
                startTime: string;
                endTime: string | null;
                measurements: Array<{
                    timestamp: string;
                    ax: number;
                    ay: number;
                    az: number;
                    gx: number;
                    gy: number;
                    gz: number;
                    roll: number;
                    pitch: number;
                    yaw: number;
                    si: number;
                    sif: number | null;
                    accmag: number;
                }>;
                gpsData: Array<{
                    timestamp: string;
                    latitude: number;
                    longitude: number;
                    altitude: number;
                    speed: number;
                    satellites: number;
                    heading: number;
                    accuracy: number;
                }>;
                events: Array<{
                    id: string;
                    timestamp: string;
                    lat: number;
                    lon: number;
                    type: string;
                    details: Record<string, unknown>;
                }>;
            }>(url);

            if (response.success && response.data) {
                return response.data;
            }

            return null;
        },
        enabled: options?.enabled !== false && !!user?.organizationId && !!sessionId,
        staleTime: options?.staleTime ?? 5 * 60 * 1000, // 5 minutos por defecto
        gcTime: 10 * 60 * 1000, // 10 minutos por defecto
        retry: 2,
        retryDelay: 1000
    });

    return {
        ...query,
        stabilityData: query.data || null
    };
}

type StabilityMeasurementItem = {
    timestamp: string;
    ax: number;
    ay: number;
    az: number;
    roll: number;
    pitch: number;
    yaw: number;
    [key: string]: unknown;
};

/**
 * Carga mediciones de estabilidad de varias sesiones y las une por timestamp.
 * Usado en vista avanzada para que el HUD 3D tenga datos de todas las sesiones del timeline.
 */
export function useStabilityMeasurementsForSessions(options?: {
    sessionIds?: string[];
    enabled?: boolean;
    limitPerSession?: number;
}) {
    const { user } = useAuth();
    const sessionIds = options?.sessionIds ?? [];
    const limitPerSession = options?.limitPerSession ?? 5000;

    const queryKey = ['stabilityMeasurements', 'sessions', sessionIds.slice().sort().join(','), limitPerSession];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            if (!sessionIds.length) {
                return { measurements: [] as StabilityMeasurementItem[] };
            }

            const { STABILITY_ENDPOINTS } = await import('../config/api');
            type SessionDataPayload = ApiResponse<{ measurements?: StabilityMeasurementItem[] }>;
            const responses = await Promise.all(
                sessionIds.map((id) =>
                    apiService.get<SessionDataPayload>(
                        `${STABILITY_ENDPOINTS.SESSION_DATA(id)}?limit=${limitPerSession}`
                    )
                )
            ) as unknown as SessionDataPayload[];

            const allMeasurements: StabilityMeasurementItem[] = [];
            for (const res of responses) {
                const measurements = res.data?.measurements;
                if (res.success && measurements?.length) {
                    allMeasurements.push(...measurements);
                }
            }
            allMeasurements.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

            return { measurements: allMeasurements };
        },
        enabled: options?.enabled !== false && !!user?.organizationId && sessionIds.length > 0,
        staleTime: 5 * 60 * 1000,
        gcTime: 10 * 60 * 1000,
        retry: 2,
        retryDelay: 1000
    });

    return {
        ...query,
        measurements: query.data?.measurements ?? [],
        isLoadingMeasurements: query.isLoading
    };
}

/**
 * Hook opcional para reporte diario
 * Usado en SessionsAndRoutesView para mostrar reportes diarios
 */
export function useDailyReport(options?: {
    vehicleId?: string;
    date?: string;
    enabled?: boolean;
    staleTime?: number;
}) {
    const { user } = useAuth();
    const { filterVersion, updateTrigger } = useGlobalFilters();
    const vehicleId = options?.vehicleId;
    const date = options?.date;

    const queryKey = ['dailyReport', 'unified', vehicleId, date, filterVersion, updateTrigger];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            if (!vehicleId || !date) {
                return null;
            }

            if (import.meta.env.DEV) logger.info('Cargando reporte diario desde hook unificado', { vehicleId, date });

            const params = new URLSearchParams({
                vehicleId,
                date
            });

            const response = await apiService.get<{ missions?: unknown[]; [key: string]: unknown }>(`/api/sessions/daily-report?${params.toString()}`, {
                timeout: 120000 // 2 minutos
            });

            if (response.success && response.data?.missions) {
                return {
                    missions: response.data.missions,
                    ...response.data
                };
            }

            return null;
        },
        enabled: options?.enabled !== false && !!user?.organizationId && !!vehicleId && !!date,
        staleTime: options?.staleTime ?? 2 * 60 * 1000, // 2 minutos por defecto
        gcTime: 5 * 60 * 1000, // 5 minutos por defecto
        retry: 1, // Solo 1 retry para reportes que pueden tardar
        retryDelay: 2000
    });

    return {
        ...query,
        missions: query.data?.missions || [],
        dailyReport: query.data || null,
        error: query.error ? (query.error instanceof Error ? query.error.message : String(query.error)) : null
    };
}
