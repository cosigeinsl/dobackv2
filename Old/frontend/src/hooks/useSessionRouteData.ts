import { useState, useCallback, useEffect } from 'react';
import { apiService } from '../services/api';
import { SESSION_ENDPOINTS } from '../config/api';
import { logger } from '../utils/logger';

interface SessionRoutePointRaw {
    lat?: number;
    latitude?: number;
    lng?: number;
    lon?: number;
    longitude?: number;
    speed?: number;
    timestamp?: string | number | Date;
}

interface SessionRouteEventRaw extends Record<string, unknown> {
    lat?: number;
    latitude?: number;
    lng?: number;
    lon?: number;
    longitude?: number;
    timestamp?: string | number | Date;
}

interface SessionRouteApiPayload {
    route: SessionRoutePointRaw[];
    events?: SessionRouteEventRaw[];
    session?: Record<string, unknown>;
    stats?: {
        skippedJumps?: number;
        maxDistanceBetweenPoints?: number;
    };
}

export interface NormalizedRouteEvent extends Record<string, unknown> {
    lat: number;
    lng: number;
    timestamp: Date | null;
}

/** Datos de ruta normalizados tras `fetchRouteData` (exportado para vistas que enlazan sesión + ruta). */
export interface RouteData {
    route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
    events: NormalizedRouteEvent[];
    session: Record<string, unknown>;
    stats: {
        validRoutePoints: number;
        validEvents: number;
        totalGpsPoints: number;
        totalEvents: number;
        skippedJumps?: number;
        maxDistanceBetweenPoints?: number;
    };
}

function parseSessionRoutePayload(response: unknown): SessionRouteApiPayload | null {
    if (!response || typeof response !== 'object') return null;
    const o = response as Record<string, unknown>;
    if (Array.isArray(o.route)) {
        return o as unknown as SessionRouteApiPayload;
    }
    const inner = o.data;
    if (inner && typeof inner === 'object' && Array.isArray((inner as SessionRouteApiPayload).route)) {
        return inner as SessionRouteApiPayload;
    }
    return null;
}

function routeErrorMessage(err: unknown): string {
    if (typeof err === 'object' && err !== null) {
        const e = err as {
            response?: { data?: { message?: string } };
            message?: string;
        };
        if (e.response?.data?.message) return String(e.response.data.message);
        if (e.message) return e.message;
    }
    if (err instanceof Error) return err.message;
    return 'Error al cargar ruta';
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

            const response = await apiService.get<unknown>(
                `${SESSION_ENDPOINTS.BY_ID}/${sessionId}/route`
            );

            const data = parseSessionRoutePayload(response);
            if (!data) {
                throw new Error('No se recibieron datos de la ruta');
            }

            // Validar estructura
            if (!data.route || !Array.isArray(data.route)) {
                throw new Error('Formato de ruta inválido');
            }

            // Normalizar eventos
            const normalizedEvents = (data.events || [])
                .map((event): NormalizedRouteEvent | null => {
                    const lat = event.lat ?? event.latitude;
                    const lng = event.lng ?? event.lon ?? event.longitude;
                    if (lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) {
                        return null;
                    }
                    return {
                        ...event,
                        lat,
                        lng,
                        timestamp: event.timestamp ? new Date(event.timestamp) : null
                    };
                })
                .filter((event): event is NormalizedRouteEvent => event !== null);

            // Normalizar ruta
            const normalizedRoute = data.route
                .map((point) => {
                    const lat = point.lat ?? point.latitude;
                    const lng = point.lng ?? point.lon ?? point.longitude;
                    if (lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) {
                        return null;
                    }
                    return {
                        lat,
                        lng,
                        speed: point.speed || 0,
                        timestamp: point.timestamp ? new Date(point.timestamp) : new Date()
                    };
                })
                .filter((p): p is RouteData['route'][number] => p !== null);

            const resultData: RouteData = {
                route: normalizedRoute,
                events: normalizedEvents,
                session: (data.session && typeof data.session === 'object' ? data.session : {}) as Record<
                    string,
                    unknown
                >,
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
            const errorMessage = routeErrorMessage(err);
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
