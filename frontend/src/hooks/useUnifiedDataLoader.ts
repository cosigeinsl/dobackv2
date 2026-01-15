import { useEffect, useMemo } from 'react';
import { useQuery, UseQueryOptions } from '@tanstack/react-query';
import { useAuth } from '../contexts/AuthContext';
import { apiService } from '../services/api';
import {
    KPIData,
    loadKPIData,
    transformKPIDataToCompleteSummary,
    UnifiedDataOptions
} from '../services/unifiedDataService';
import { logger } from '../utils/logger';
import { useGlobalFilters } from './useGlobalFilters';

/**
 * Hook unificado para cargar datos de KPIs con React Query
 */
export function useKPIsData(options?: {
    enabled?: boolean;
    staleTime?: number;
    gcTime?: number;
}) {
    const { user } = useAuth();
    const { filters, getApiQuery, filterVersion, updateTrigger } = useGlobalFilters();

    const apiQuery = getApiQuery();
    const queryOptions: UnifiedDataOptions = {
        organizationId: user?.organizationId,
        startDate: apiQuery.startDate || apiQuery.from,
        endDate: apiQuery.endDate || apiQuery.to,
        vehicleIds: apiQuery['vehicleIds[]'] || (apiQuery.vehicleIds ? (Array.isArray(apiQuery.vehicleIds) ? apiQuery.vehicleIds : [apiQuery.vehicleIds]) : undefined)
    };

    const queryKey = ['kpis', 'unified', queryOptions, filterVersion, updateTrigger];

    const queryConfig: UseQueryOptions<KPIData, Error> = {
        queryKey,
        queryFn: async () => {
            logger.info('Cargando KPIs desde hook unificado', { queryOptions });
            return await loadKPIData(queryOptions);
        },
        enabled: options?.enabled !== false && !!user?.organizationId,
        staleTime: options?.staleTime ?? 60 * 1000, // 1 minuto por defecto
        gcTime: options?.gcTime ?? 5 * 60 * 1000, // 5 minutos por defecto
        retry: 2,
        retryDelay: 1000
    };

    const query = useQuery(queryConfig);

    // Transformar datos a formato CompleteSummary para compatibilidad
    const transformedData = query.data ? transformKPIDataToCompleteSummary(query.data) : undefined;

    return {
        ...query,
        data: transformedData,
        kpisData: query.data, // Datos en formato unificado
        kpis: transformedData // Alias para compatibilidad
    };
}

/**
 * Hook específico para datos de puntos negros
 * Carga clusters y ranking en paralelo
 */
export function useBlackSpotsData(options?: {
    enabled?: boolean;
    staleTime?: number;
    additionalParams?: Record<string, any>;
}) {
    const { user } = useAuth();
    const { getApiQuery, filterVersion, updateTrigger } = useGlobalFilters();

    const apiQuery = getApiQuery();

    // Construir parámetros de query base (SIN additionalParams para evitar duplicación)
    const baseParams: Record<string, any> = {
        organizationId: user?.organizationId,
        ...(apiQuery.startDate || apiQuery.from ? { startDate: apiQuery.startDate || apiQuery.from } : {}),
        ...(apiQuery.endDate || apiQuery.to ? { endDate: apiQuery.endDate || apiQuery.to } : {}),
        ...(apiQuery.vehicles
            ? { vehicleIds: apiQuery.vehicles.split(',') }
            : {})
    };

    const queryKey = ['blackSpots', 'unified', baseParams, options?.additionalParams, filterVersion, updateTrigger];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            logger.info('Cargando puntos negros desde hook unificado', { baseParams, additionalParams: options?.additionalParams });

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
                    const value = options.additionalParams![key];
                    if (value !== undefined && value !== null && value !== 'all') {
                        criticalPointsParams.append(key, String(value));
                    }
                });
            }

            // Construir parámetros para ranking (similar pero con limit)
            const rankingParams = new URLSearchParams(criticalPointsParams);
            rankingParams.append('limit', '15');
            // forceRefresh se añade en la llamada API para consistencia

            // ✅ DEBUG: Log de llamadas a hotspots
            logger.info('🔍 Calling hotspots APIs:', {
                criticalPoints: {
                    url: `/api/hotspots/critical-points?${criticalPointsParams.toString()}`,
                    params: Object.fromEntries(criticalPointsParams)
                },
                ranking: {
                    url: `/api/hotspots/ranking?${rankingParams.toString()}`,
                    params: Object.fromEntries(rankingParams)
                }
            });

            // Cargar ambos endpoints en paralelo (forceRefresh=true para debugging)
            const [clustersResponse, rankingResponse] = await Promise.all([
                apiService.get(`/api/hotspots/critical-points?${criticalPointsParams.toString()}&forceRefresh=true`),
                apiService.get(`/api/hotspots/ranking?${rankingParams.toString()}&forceRefresh=true`)
            ]);

            logger.info('🔍 Hotspots API responses:', {
                clusters: {
                    success: (clustersResponse as any).success,
                    dataLength: (clustersResponse as any).data?.clusters ? (clustersResponse as any).data.clusters.length : 'no clusters',
                    error: (clustersResponse as any).error || (clustersResponse as any).message
                },
                ranking: {
                    success: (rankingResponse as any).success,
                    dataLength: (rankingResponse as any).data?.ranking ? (rankingResponse as any).data.ranking.length : 'no ranking',
                    error: (rankingResponse as any).error || (rankingResponse as any).message,
                    rankingDataKeys: (rankingResponse as any).data ? Object.keys((rankingResponse as any).data) : 'no data keys'
                }
            });

            // Extraer datos de clusters
            let clustersData: any;
            if ((clustersResponse as any).success !== undefined) {
                const resp = clustersResponse as unknown as { success: boolean; data: any };
                if (resp.success && resp.data) {
                    // ✅ CORRECCIÓN: El backend retorna { success: true, data: { clusters: [...] } }
                    // resp.data es el objeto que contiene clusters, statistics, etc.
                    clustersData = resp.data;
                } else {
                    throw new Error('Invalid clusters response format');
                }
            } else {
                clustersData = clustersResponse as unknown as any;
            }

            // Extraer datos de ranking
            let rankingData: any;
            const rankingResponseData = rankingResponse as any;
            
            // 🔍 DEBUG: Ver estructura exacta de la respuesta
            logger.info('🔍 DEBUG - rankingResponse structure:', {
                hasSuccess: rankingResponseData?.success !== undefined,
                success: rankingResponseData?.success,
                hasData: !!rankingResponseData?.data,
                dataKeys: rankingResponseData?.data ? Object.keys(rankingResponseData.data) : 'no data',
                dataRanking: rankingResponseData?.data?.ranking,
                dataRankingLength: rankingResponseData?.data?.ranking?.length
            });
            
            if ((rankingResponse as any).success !== undefined) {
                const resp = rankingResponse as unknown as { success: boolean; data: any };
                if (resp.success && resp.data) {
                    // ✅ CORRECCIÓN: El backend retorna { success: true, data: { ranking: [...] } }
                    rankingData = resp.data;
                } else {
                    throw new Error('Invalid ranking response format');
                }
            } else {
                rankingData = rankingResponse as unknown as any;
            }

            // Extraer ranking de la respuesta
            const ranking = rankingData?.ranking || rankingResponseData?.data?.ranking || [];

            logger.info('🔍 HOTSPOTS DEBUG - Ranking extraction:', {
                rankingDataType: typeof rankingData,
                rankingDataKeys: rankingData ? Object.keys(rankingData) : 'null/undefined',
                rankingDataRanking: rankingData?.ranking,
                rankingDataRankingLength: rankingData?.ranking?.length,
                rankingResponseDataRanking: rankingResponseData?.data?.ranking,
                rankingResponseDataRankingLength: rankingResponseData?.data?.ranking?.length,
                finalRankingLength: ranking?.length,
                // 🔍 CRÍTICO: Ver estructura del primer elemento
                firstRankingItem: ranking?.[0],
                firstItemKeys: ranking?.[0] ? Object.keys(ranking[0]) : 'no item',
                firstItemLat: ranking?.[0]?.lat,
                firstItemLng: ranking?.[0]?.lng
            });

            // Debug logging
            logger.info('🔍 HOTSPOTS DEBUG - Processing response data:', {
                clustersDataType: typeof clustersData,
                clustersDataKeys: clustersData ? Object.keys(clustersData) : 'null/undefined',
                clustersDataClusters: clustersData?.clusters,
                clustersDataClustersLength: clustersData?.clusters?.length,
                rankingDataType: typeof rankingData,
                rankingDataKeys: rankingData ? Object.keys(rankingData) : 'null/undefined',
                rankingLength: ranking?.length
            });

            // ✅ CORRECCIÓN: Ahora clustersData es resp.data, así que clustersData.clusters es correcto
            const clustersArray = Array.isArray(clustersData?.clusters) ? clustersData.clusters : [];
            const rankingArray = Array.isArray(ranking) ? ranking : [];

            // ✅ FIX CRÍTICO: Si clustersArray está vacío, usar rankingArray para el mapa
            // El backend ahora devuelve todos los campos necesarios en el ranking
            const finalClustersForMap = clustersArray.length > 0 
                ? clustersArray 
                : rankingArray.map((rankItem: any) => ({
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

            logger.info('🔍 HOTSPOTS DEBUG - Final data extraction:', {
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
                totalEventsIncludingNoCoords: clustersData?.statistics?.totalEventsIncludingNoCoords ?? 0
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
        data: query.data || { clusters: [], ranking: [], statistics: null, apiTotals: null, eventsWithoutCoords: 0, totalEventsIncludingNoCoords: 0 },
        clusters: query.data?.clusters || [],
        ranking: query.data?.ranking || [],
        statistics: query.data?.statistics || null,
        apiTotals: query.data?.apiTotals || null,
        // ✅ MEJORA: Exponer eventos sin coordenadas
        eventsWithoutCoords: query.data?.eventsWithoutCoords || 0,
        totalEventsIncludingNoCoords: query.data?.totalEventsIncludingNoCoords || 0
    };
}

/**
 * Hook específico para datos de velocidad
 * Carga violaciones y zonas críticas en paralelo
 */
export function useSpeedData(options?: {
    enabled?: boolean;
    staleTime?: number;
    additionalParams?: Record<string, any>;
}) {
    const { user } = useAuth();
    const { getApiQuery, filterVersion, updateTrigger } = useGlobalFilters();

    const apiQuery = getApiQuery();

    // Construir parámetros de query base (SIN additionalParams para evitar duplicación)
    const baseParams: Record<string, any> = {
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
            logger.info('Cargando datos de velocidad desde hook unificado', { baseParams, additionalParams: options?.additionalParams });

            // Construir parámetros para violations (baseParams + additionalParams)
            const violationsParams = new URLSearchParams();
            
            // Agregar parámetros base
            Object.keys(baseParams).forEach(key => {
                const value = baseParams[key];
                if (value !== undefined && value !== null) {
                    violationsParams.append(key, String(value));
                }
            });

            // Agregar parámetros adicionales específicos (solo una vez, omitir 'all')
            if (options?.additionalParams) {
                Object.keys(options.additionalParams).forEach(key => {
                    const value = options.additionalParams![key];
                    if (value !== undefined && value !== null && value !== 'all') {
                        violationsParams.append(key, String(value));
                    }
                });
            }

            // Construir parámetros para critical-zones (mismos que violations)
            const zonesParams = new URLSearchParams(violationsParams);

            // ✅ DEBUG: Log de llamadas a speed
            logger.info('🔍 Calling speed APIs:', {
                violations: {
                    url: `/api/speed/violations?${violationsParams.toString()}`,
                    params: Object.fromEntries(violationsParams)
                },
                zones: {
                    url: `/api/speed/critical-zones?${zonesParams.toString()}`,
                    params: Object.fromEntries(zonesParams)
                }
            });

            // Cargar ambos endpoints en paralelo (forceRefresh=true para debugging)
            const [violationsResponse, zonesResponse] = await Promise.all([
                apiService.get(`/api/speed/violations?${violationsParams.toString()}&forceRefresh=true`),
                apiService.get(`/api/speed/critical-zones?${zonesParams.toString()}&forceRefresh=true`)
            ]);

            logger.info('🔍 Speed API responses:', {
                violations: {
                    success: (violationsResponse as any).success,
                    dataLength: (violationsResponse as any).data ? Array.isArray((violationsResponse as any).data) ? (violationsResponse as any).data.length : 'not array' : 'no data',
                    error: (violationsResponse as any).error || (violationsResponse as any).message
                },
                zones: {
                    success: (zonesResponse as any).success,
                    dataLength: (zonesResponse as any).data ? Array.isArray((zonesResponse as any).data) ? (zonesResponse as any).data.length : 'not array' : 'no data',
                    error: (zonesResponse as any).error || (zonesResponse as any).message
                }
            });

            // Extraer datos de violations
            let violationsData: any;
            if ((violationsResponse as any).success !== undefined) {
                const resp = violationsResponse as unknown as { success: boolean; data: any };
                if (resp.success && resp.data) {
                    violationsData = resp.data;
                } else {
                    throw new Error('Invalid violations response format');
                }
            } else {
                violationsData = violationsResponse as unknown as any;
            }

            // Extraer datos de zones
            let zonesData: any;
            if ((zonesResponse as any).success !== undefined) {
                const resp = zonesResponse as unknown as { success: boolean; data: any };
                if (resp.success && resp.data) {
                    const root: any = resp as any;
                    zonesData = (root.data && root.data.data) ? root.data.data : resp.data;
                } else {
                    throw new Error('Invalid zones response format');
                }
            } else {
                zonesData = zonesResponse as unknown as any;
            }

            // Extraer ranking de zonas críticas
            const zonesResponseData = zonesResponse as any;
            const ranking = zonesData?.ranking || zonesData?.data?.ranking || zonesResponseData?.data?.ranking || [];

            return {
                violations: violationsData.violations || [],
                stats: violationsData.stats || {},
                summary: violationsData.summary || {},
                criticalZones: Array.isArray(ranking) ? ranking : []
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
 * Hook específico para datos de sesiones con paginación
 */
export function useSessionsData(options?: {
    page?: number;
    limit?: number;
    enabled?: boolean;
    staleTime?: number;
    additionalParams?: Record<string, any>;
}) {
    const { user } = useAuth();
    const { getApiQuery, filterVersion, updateTrigger } = useGlobalFilters();

    const page = options?.page ?? 1;
    const limit = options?.limit ?? 50;
    const apiQuery = getApiQuery();


    // Construir parámetros de query
    const queryParams: Record<string, any> = {
        page: String(page),
        limit: String(limit),
        organizationId: user?.organizationId,
        // ✅ ESTANDARIZADO: Usar startDate/endDate para consistencia con otras APIs
        ...(apiQuery.startDate ? { startDate: apiQuery.startDate } : {}),
        ...(apiQuery.endDate ? { endDate: apiQuery.endDate } : {}),
        ...(apiQuery['vehicleIds[]'] && apiQuery['vehicleIds[]'].length > 0
            ? { vehicleId: apiQuery['vehicleIds[]'][0] } // Solo primer vehículo para compatibilidad
            : {}),
        ...(options?.additionalParams || {})
    };


    // ✅ CORRECCIÓN: Incluir organizationId explícitamente en queryKey para que React Query detecte cambios
    const queryKey = ['sessions', 'unified', user?.organizationId, queryParams, page, limit, filterVersion, updateTrigger];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            logger.info('Cargando sesiones desde hook unificado', { queryParams });

            const params = new URLSearchParams();
            Object.keys(queryParams).forEach(key => {
                const value = queryParams[key];
                if (value !== undefined && value !== null) {
                    params.append(key, String(value));
                }
            });

            const url = `/api/telemetry-v2/sessions?${params.toString()}`;
            logger.info('🔍 useSessionsData - URL de petición:', { 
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
            if (process.env.NODE_ENV === 'development') {
                logger.info('📥 useSessionsData - Respuesta recibida:', {
                    success: (response as any).success,
                    hasData: !!(response as any).data,
                    dataType: typeof (response as any).data,
                    dataIsArray: Array.isArray((response as any).data),
                    dataLength: Array.isArray((response as any).data) ? (response as any).data.length : 'N/A',
                    responseKeys: Object.keys(response),
                    pagination: (response as any).pagination,
                    fullResponse: JSON.stringify(response).substring(0, 500)
                });
            }

            // Extraer datos de la respuesta
            let data: any;
            if ((response as any).success !== undefined) {
                const resp = response as unknown as { success: boolean; data: any; pagination: any };
                if (resp.success) {
                    // ✅ CORRECCIÓN: Verificar que data sea un array
                    let sessionsArray: any[] = [];
                    
                    if (Array.isArray(resp.data)) {
                        // Caso 1: data es directamente un array
                        sessionsArray = resp.data;
                    } else if (resp.data && typeof resp.data === 'object') {
                        // Caso 2: data es un objeto, buscar array de sesiones dentro
                        if (Array.isArray(resp.data.sessions)) {
                            sessionsArray = resp.data.sessions;
                        } else if (Array.isArray(resp.data.data)) {
                            sessionsArray = resp.data.data;
                        } else {
                            // data es un objeto vacío o sin sesiones
                            if (process.env.NODE_ENV === 'development') {
                                logger.warn('⚠️ useSessionsData - data es un objeto sin array de sesiones:', {
                                    dataKeys: Object.keys(resp.data),
                                    dataType: typeof resp.data,
                                    isEmpty: Object.keys(resp.data).length === 0
                                });
                            }
                            sessionsArray = [];
                        }
                    }
                    
                    data = {
                        sessions: sessionsArray,
                        pagination: resp.pagination || null
                    };
                    
                    if (process.env.NODE_ENV === 'development') {
                        logger.info('✅ useSessionsData - Sesiones extraídas:', {
                            count: sessionsArray.length,
                            sample: sessionsArray.slice(0, 3).map((s: any) => ({
                                id: s.id || s.sessionId,
                                vehicleId: s.vehicleId,
                                startTime: s.startTime
                            }))
                        });
                    }
                } else {
                    logger.warn('⚠️ useSessionsData - Respuesta sin success:', {
                        success: resp.success,
                        hasData: !!resp.data
                    });
                    data = {
                        sessions: [],
                        pagination: null
                    };
                }
            } else {
                // Respuesta sin campo success
                data = response as unknown as { sessions: any[]; pagination: any };
                if (!Array.isArray(data.sessions)) {
                    data.sessions = [];
                }
                if (process.env.NODE_ENV === 'development') {
                    logger.info('✅ useSessionsData - Respuesta directa (sin success):', {
                        hasSessions: !!data.sessions,
                        sessionsCount: Array.isArray(data.sessions) ? data.sessions.length : 'N/A'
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
                const value = (query.data as any)[key];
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
                dataKeys: typeof query.data === 'object' ? Object.keys(query.data) : 'N/A',
                dataSample: typeof query.data === 'object' ? JSON.stringify(query.data).substring(0, 200) : query.data
            });
        }
        return [];
    }, [query.data]);

    return {
        ...query,
        data: sessionsData,
        pagination: query.data?.pagination || null,
        meta: query.data?.pagination || null,
        hasMore: query.data?.pagination?.hasMore || false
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
    const queryParams: Record<string, any> = {
        organizationId: user?.organizationId,
        ...(apiQuery.startDate || apiQuery.from ? { from: apiQuery.startDate || apiQuery.from } : {}),
        ...(apiQuery.endDate || apiQuery.to ? { to: apiQuery.endDate || apiQuery.to } : {})
    };

    // Agregar filtro de vehículos
    let vehicleIdsToUse: string[] | undefined;
    if (filters.vehicles && filters.vehicles.length > 0) {
        vehicleIdsToUse = filters.vehicles;
    } else if (selectedFireStation && vehicles.length > 0) {
        vehicleIdsToUse = vehicles.map((v: any) => v.id);
    }

    if (vehicleIdsToUse && vehicleIdsToUse.length > 0) {
        queryParams['vehicleIds[]'] = vehicleIdsToUse;
    }

    const queryKey = ['timeDistribution', 'unified', queryParams, filterVersion, updateTrigger];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            logger.info('Cargando distribución temporal desde hook unificado', { queryParams });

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
            let data: any;
            if ((response as any).success !== undefined) {
                const resp = response as unknown as { success: boolean; data: any };
                if (resp.success && resp.data) {
                    data = resp.data;
                } else {
                    throw new Error('Invalid response format');
                }
            } else {
                data = response as unknown as any;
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
    const queryParams: Record<string, any> = {
        organizationId: user?.organizationId,
        metric: String(metric),
        limit: String(limit),
        ...(apiQuery.startDate || apiQuery.from ? { startDate: apiQuery.startDate || apiQuery.from } : {}),
        ...(apiQuery.endDate || apiQuery.to ? { endDate: apiQuery.endDate || apiQuery.to } : {})
    };

    // Agregar filtros de vehículos
    if (apiQuery['vehicleIds[]'] && apiQuery['vehicleIds[]'].length > 0) {
        queryParams.vehicleIds = apiQuery['vehicleIds[]'].join(',');
    } else if (filters.vehicles && filters.vehicles.length > 0) {
        queryParams.vehicleIds = filters.vehicles.join(',');
    }

    const queryKey = ['sessionsRanking', 'unified', queryParams, metric, limit, filterVersion, updateTrigger];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            logger.info('Cargando ranking de sesiones desde hook unificado', { queryParams });

            const params = new URLSearchParams();
            Object.keys(queryParams).forEach(key => {
                const value = queryParams[key];
                if (value !== undefined && value !== null) {
                    params.append(key, String(value));
                }
            });

            const response = await apiService.get(`/api/sessions/ranking?${params.toString()}`);

            // Extraer datos de la respuesta
            let data: any;
            if ((response as any).success !== undefined) {
                const resp = response as unknown as { success: boolean; data: any };
                if (resp.success && resp.data) {
                    const root: any = resp as any;
                    data = (root.data && root.data.data) ? root.data.data : resp.data;
                } else {
                    throw new Error('Invalid response format');
                }
            } else {
                data = response as unknown as any;
            }

            const rankingData = data?.ranking || data?.data?.ranking || [];

            // Adaptar formato del ranking
            const adaptedRanking = rankingData.map((session: any) => ({
                ...session,
                isDaily: false,
                sessionDate: session.startTime ? new Date(session.startTime).toISOString().split('T')[0] : undefined,
                sessionId: session.sessionId || session.id,
                vehicleName: session.vehicleName || 'Vehículo',
                vehicleId: session.vehicleId
            }));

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

/**
 * Hook opcional para timeline operativo de sesiones
 * Usado en SessionsAndRoutesView para mostrar timeline con eventos
 */
export function useSessionsTimeline(options?: {
    sessionIds?: string[];
    enabled?: boolean;
    staleTime?: number;
}) {
    const { user } = useAuth();
    const { filterVersion, updateTrigger } = useGlobalFilters();
    const sessionIds = options?.sessionIds || [];

    // ✅ CORRECCIÓN: Calcular isEnabled basándose en sessionIds, ignorando options?.enabled si hay sessionIds
    // Si hay sessionIds, siempre habilitar la query (a menos que options?.enabled sea explícitamente false)
    const hasSessionIds = sessionIds.length > 0;
    const isEnabled = (options?.enabled !== false) && !!user?.organizationId && hasSessionIds;
    // ✅ Incluir hasSessionIds en queryKey para que React Query detecte cambios cuando sessionIds pasa de vacío a tener valores
    const queryKey = ['sessionsTimeline', 'unified', sessionIds.sort().join(','), isEnabled, hasSessionIds, filterVersion, updateTrigger];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            if (!sessionIds || sessionIds.length === 0) {
                logger.debug('⚠️ useSessionsTimeline: sessionIds vacío, retornando null');
                return null;
            }

            if (process.env.NODE_ENV === 'development') {
                logger.info('🔄 Cargando timeline operativo desde hook unificado', { 
                    sessionIdsCount: sessionIds.length,
                    sessionIds: sessionIds.slice(0, 5) // Primeros 5 para log
                });
            }

            const sessionIdsParam = sessionIds.join(',');
            const response = await apiService.get<any>(`/api/sessions/timeline?sessionIds=${sessionIdsParam}`, {
                timeout: 120000 // 2 minutos para timeline (puede tener muchos puntos GPS)
            });

            if (process.env.NODE_ENV === 'development') {
                logger.info('📥 Respuesta de timeline operativo recibida', {
                    success: response.success,
                    hasTimeline: !!response.timeline,
                    hasData: !!response.data,
                    responseKeys: Object.keys(response),
                    sessionIdsCount: sessionIds.length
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
        retry: 2,
        retryDelay: 1000
    });

    // ✅ DEBUG: Log del estado de la query (solo en desarrollo)
    // CORRECCIÓN: Eliminar queryKey de dependencias para evitar loop infinito
    useEffect(() => {
        if (process.env.NODE_ENV === 'development') {
            const calculatedEnabled = options?.enabled !== false && !!user?.organizationId && sessionIds.length > 0;
            logger.info('🔍 useSessionsTimeline query state', {
                enabled: isEnabled,
                calculatedEnabled,
                isLoading: query.isLoading,
                isFetching: query.isFetching,
                isError: query.isError,
                error: query.error,
                hasData: !!query.data,
                sessionIdsCount: sessionIds.length,
                sessionIds: sessionIds.slice(0, 5),
                organizationId: user?.organizationId,
                optionsEnabled: options?.enabled
            });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [query.isLoading, query.isFetching, query.isError, sessionIds.length, isEnabled]);

    return {
        ...query,
        timelineData: query.data || null
    };
}

/**
 * Hook opcional para ruta de una sesión individual
 * Usa cache local para evitar recargas innecesarias
 */
export function useSessionRoute(options?: {
    sessionId?: string;
    enabled?: boolean;
    staleTime?: number;
}) {
    const { user } = useAuth();
    const { filterVersion, updateTrigger } = useGlobalFilters();
    const sessionId = options?.sessionId;

    const queryKey = ['sessionRoute', 'unified', sessionId, filterVersion, updateTrigger];

    const query = useQuery({
        queryKey,
        queryFn: async () => {
            if (!sessionId) {
                return null;
            }

            logger.info('Cargando ruta de sesión desde hook unificado', { sessionId });

            const response = await apiService.get<any>(`/api/session-route/${sessionId}`);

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

            logger.info('Cargando reporte diario desde hook unificado', { vehicleId, date });

            const params = new URLSearchParams({
                vehicleId,
                date
            });

            const response = await apiService.get<any>(`/api/sessions/daily-report?${params.toString()}`, {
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

