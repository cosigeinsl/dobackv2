import { useState, useCallback, useEffect } from 'react';
import { apiService } from '../services/api';
import { SESSION_ENDPOINTS } from '../config/api';
import { logger } from '../utils/logger';

interface RouteData {
    route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
    events: Array<Record<string, unknown>>;
    session: SessionData;
    stats: {
        validRoutePoints: number;
        validEvents: number;
        totalGpsPoints: number;
        totalEvents: number;
        skippedJumps?: number;
        maxDistanceBetweenPoints?: number;
    };
}

interface SessionData {
    id?: string;
    vehicleId?: string;
    startTime?: string;
    endTime?: string;
}

interface RoutePointRaw {
    lat?: number;
    lng?: number;
    lon?: number;
    latitude?: number;
    longitude?: number;
    speed?: number;
    timestamp?: string | Date;
}

interface EventRaw {
    lat?: number;
    lng?: number;
    lon?: number;
    latitude?: number;
    longitude?: number;
    timestamp?: string | Date;
    [key: string]: unknown;
}

interface RouteResponseData {
    route?: RoutePointRaw[];
    events?: EventRaw[];
    session?: SessionData;
    stats?: {
        skippedJumps?: number;
        maxDistanceBetweenPoints?: number;
    };
}

interface UseSessionRouteDataResult {
    routeData: RouteData | null;
    loadingRoute: boolean;
    error: string | null;
    fetchRouteData: (sessionId: string, forceRefresh?: boolean) => Promise<void>;
    clearRouteData: () => void;
}

/**
 * Hook para gestionar la carga de datos de ruta de una sesión específica
 * Incluye caché en memoria para evitar peticiones duplicadas
 */
export const useSessionRouteData = (): UseSessionRouteDataResult => {
    const [routeData, setRouteData] = useState<RouteData | null>(null);
    const [loadingRoute, setLoadingRoute] = useState(false);
    const [error, setError] = useState<string | null>(null);
    
    // Cache simple en memoria (se limpia al desmontar el componente)
    const [cache] = useState<Map<string, RouteData>>(new Map());

    const fetchRouteData = useCallback(async (sessionId: string, forceRefresh = false) => {
        if (!sessionId) {
            logger.warn('useSessionRouteData: sessionId vacío');
            return;
        }

        // Verificar caché
        if (!forceRefresh && cache.has(sessionId)) {
            const cachedData = cache.get(sessionId);
            if (!cachedData) return;
            logger.debug('✅ useSessionRouteData: Usando datos de caché', { sessionId });
            setRouteData(cachedData);
            return;
        }

        setLoadingRoute(true);
        setError(null);

        try {
            logger.info('🔍 useSessionRouteData: Cargando ruta', { sessionId });

            const response = await apiService.get<RouteResponseData>(
                `${SESSION_ENDPOINTS.BY_ID}/${sessionId}/route`
            );

            if (!response?.data) {
                throw new Error('No se recibieron datos de la ruta');
            }

            const data = response.data;

            // Validar estructura
            if (!data.route || !Array.isArray(data.route)) {
                throw new Error('Formato de ruta inválido');
            }

            // Normalizar eventos
            const normalizedEvents = (data.events || []).map((event: EventRaw) => ({
                ...event,
                lat: event.lat || event.latitude,
                lng: event.lng || event.lon || event.longitude,
                timestamp: event.timestamp ? new Date(event.timestamp as string) : null
            })).filter((event: EventRaw) => event.lat && event.lng);

            // Normalizar ruta
            const normalizedRoute = data.route.map((point: RoutePointRaw) => ({
                lat: point.lat || point.latitude,
                lng: point.lng || point.lon || point.longitude,
                speed: point.speed || 0,
                timestamp: point.timestamp ? new Date(point.timestamp as string) : new Date()
            })).filter((point: RoutePointRaw) => point.lat && point.lng);

            const resultData: RouteData = {
                route: normalizedRoute,
                events: normalizedEvents,
                session: data.session || {},
                stats: {
                    validRoutePoints: normalizedRoute.length,
                    validEvents: normalizedEvents.length,
                    totalGpsPoints: data.route.length,
                    totalEvents: (data.events || []).length,
                    skippedJumps: data.stats?.skippedJumps,
                    maxDistanceBetweenPoints: data.stats?.maxDistanceBetweenPoints
                }
            };

            // Guardar en caché
            cache.set(sessionId, resultData);

            setRouteData(resultData);

            logger.info('✅ useSessionRouteData: Ruta cargada', {
                sessionId,
                routePoints: resultData.route.length,
                events: resultData.events.length
            });
        } catch (err: unknown) {
            const error = err as Error & { response?: { data?: { message?: string } }; message?: string };
            const errorMessage = error?.response?.data?.message || error?.message || 'Error al cargar ruta';
            logger.error('❌ useSessionRouteData: Error', { sessionId, error: errorMessage });
            setError(errorMessage);
            setRouteData(null);
        } finally {
            setLoadingRoute(false);
        }
    }, [cache]);

    const clearRouteData = useCallback(() => {
        setRouteData(null);
        setError(null);
        cache.clear();
    }, [cache]);

    // Cleanup al desmontar
    useEffect(() => {
        return () => {
            cache.clear();
        };
    }, [cache]);

    return {
        routeData,
        loadingRoute,
        error,
        fetchRouteData,
        clearRouteData
    };
};
