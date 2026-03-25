import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { KPI_ENDPOINTS, STABILITY_ENDPOINTS, TELEMETRY_ENDPOINTS } from '../config/api';
import { apiService } from '../services/api';
import type { FiltersApiQuery } from '../types/filters';
import { logger } from '../utils/logger';
import { useGlobalFilters } from './useGlobalFilters';

interface UseFilteredDataOptions {
    endpoint: string;
    queryKey: string;
    enabled?: boolean;
    refetchInterval?: number;
    onError?: (error: unknown) => void;
}

/** Serialización estable para query string (soporta `vehicleIds` como array). */
function buildFilteredQueryString(params: FiltersApiQuery): string {
    const parts: string[] = [];
    const keys = Object.keys(params).sort() as (keyof FiltersApiQuery)[];
    for (const key of keys) {
        const val = params[key];
        if (val === undefined || val === null) continue;
        const k = String(key);
        if (Array.isArray(val)) {
            val.forEach((v) => {
                parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`);
            });
        } else {
            parts.push(`${encodeURIComponent(k)}=${encodeURIComponent(String(val))}`);
        }
    }
    return parts.length > 0 ? `?${parts.join('&')}` : '';
}


export const useFilteredData = <T = unknown>(options: UseFilteredDataOptions) => {
    const { endpoint, queryKey, enabled = true, refetchInterval, onError } = options;
    const { getApiQuery, hasActiveFilters } = useGlobalFilters();

    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [data, setData] = useState<T | null>(null);

    // Memoizar query params para evitar cambios innecesarios en queryKey
    // Usar JSON.stringify para comparación estable y evitar referencias de objeto nuevas
    const apiQueryString = useMemo(() => {
        try {
            const query = getApiQuery();
            const sortedQuery = Object.keys(query)
                .sort()
                .reduce<Record<string, string | string[] | undefined>>((acc, key) => {
                    const k = key as keyof FiltersApiQuery;
                    acc[key] = query[k] as string | string[] | undefined;
                    return acc;
                }, {});
            return JSON.stringify(sortedQuery);
        } catch (error) {
            logger.error('Error serializing API query:', error);
            return '';
        }
    }, [getApiQuery]);

    // Función para hacer la petición con filtros
    const fetchData = useCallback(async (): Promise<T> => {
        const queryParams = getApiQuery();
        logger.info(`🔍 Fetching filtered data from ${endpoint}:`, {
            endpoint,
            queryParams,
            url: `${endpoint}${buildFilteredQueryString(queryParams)}`
        });

        const response = await apiService.get(endpoint, { params: queryParams });

        logger.info(`🔍 ${endpoint} response:`, {
            success: response.success,
            dataLength: response.data ? (Array.isArray(response.data) ? response.data.length : typeof response.data === 'object' ? Object.keys(response.data).length : 'not array/object') : 'no data',
            error: response.error || response.message
        });

        if (response.success) {
            return response.data as T;
        } else {
            throw new Error(response.message || 'Error fetching data');
        }
    }, [endpoint, getApiQuery]);

    // React Query para cache y refetch automático
    const queryResult = useQuery<T>({
        queryKey: [queryKey, apiQueryString],
        queryFn: fetchData,
        enabled,
        refetchInterval,
        staleTime: 30000, // 30 segundos
        gcTime: 300000, // 5 minutos
    });

    // Actualizar estado local cuando cambie el resultado de React Query
    useEffect(() => {
        if (queryResult.data !== undefined) {
            setData(queryResult.data);
        }
        if (queryResult.error) {
            const errorMessage = queryResult.error instanceof Error ? queryResult.error.message : String(queryResult.error);
            setError(errorMessage);

            if (onError) {
                const err = queryResult.error instanceof Error ? queryResult.error : new Error(String(queryResult.error));
                onError(err);
            }
        }
        setIsLoading(queryResult.isLoading);
    }, [queryResult.data, queryResult.error, queryResult.isLoading, onError]);

    // Función para refetch manual
    const refetch = useCallback(() => {
        return queryResult.refetch();
    }, [queryResult]);

    return {
        data,
        isLoading: isLoading || queryResult.isLoading,
        error,
        refetch,
        hasActiveFilters,
        isStale: queryResult.isStale,
        lastUpdated: queryResult.dataUpdatedAt
    };
};

// Hook específico para datos del dashboard
export const useFilteredDashboardData = (enabled = true) => {
    return useFilteredData({
        endpoint: KPI_ENDPOINTS.SUMMARY,
        queryKey: 'dashboard-data',
        enabled,
        refetchInterval: enabled ? 60000 : undefined, // Refetch cada minuto solo si está habilitado
        onError: (error) => {
            logger.error('Error loading dashboard data:', error);
        }
    });
};

// Hook específico para datos de telemetría
export const useFilteredTelemetryData = () => {
    return useFilteredData({
        endpoint: TELEMETRY_ENDPOINTS.DATA,
        queryKey: 'telemetry-data',
        refetchInterval: 30000, // Refetch cada 30 segundos
        onError: (error) => {
            logger.error('Error loading telemetry data:', error);
        }
    });
};

// Hook específico para datos de estabilidad
export const useFilteredStabilityData = () => {
    return useFilteredData({
        endpoint: STABILITY_ENDPOINTS.SESSIONS,
        queryKey: 'stability-data',
        refetchInterval: 60000, // Refetch cada minuto
        onError: (error) => {
            logger.error('Error loading stability data:', error);
        }
    });
};

// Hook específico para eventos
export const useFilteredEventsData = () => {
    return useFilteredData({
        endpoint: TELEMETRY_ENDPOINTS.EVENTS,
        queryKey: 'events-data',
        refetchInterval: 30000, // Refetch cada 30 segundos
        onError: (error) => {
            logger.error('Error loading events data:', error);
        }
    });
};

// Hook específico para KPIs
export const useFilteredKPIData = () => {
    return useFilteredData({
        endpoint: KPI_ENDPOINTS.ADVANCED,
        queryKey: 'kpi-data',
        refetchInterval: 120000, // Refetch cada 2 minutos
        onError: (error) => {
            logger.error('Error loading KPI data:', error);
        }
    });
};
