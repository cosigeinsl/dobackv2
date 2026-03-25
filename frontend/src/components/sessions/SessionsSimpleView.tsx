/**
 * SessionsSimpleView - Versión Simple de Sesiones y Recorridos
 * 
 * Layout: Mapa izquierda (2/3), Ranking derecha (1/3)
 * Estructura igual a SpeedAnalysisTab y Puntos Negros
 * Usa GlobalFiltersBar y SelectedFiltersBar para unificar estética
 * 
 * @version 5.0
 * @date 2026-01-22
 */

import { MapIcon } from '@heroicons/react/24/outline';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import { FixedSizeList } from 'react-window';
import { SEVERITY_COLORS_SPEED, SEVERITY_COLORS_STABILITY } from '../../constants/severityColors';
import { useAuth } from '../../contexts/AuthContext';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { useRouteExportFunction } from '../../hooks/useRouteExportFunction';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';
import SelectedFiltersBar from '../filters/SelectedFiltersBar';
import RouteMapComponent from '../maps/RouteMapComponent';

interface Session {
    id: string;
    vehicleId: string;
    vehicleName: string;
    startTime: string;
    endTime: string;
    duration: string;
    distance: number;
    status: 'completed' | 'active' | 'interrupted';
    stabilityEventsCount: number;
    speedEventsCount: number;
    // Desglose por severidad
    stabilityBySeverity?: {
        grave: number;
        moderada: number;
        leve: number;
    };
    speedBySeverity?: {
        grave: number;
        moderada: number;
        leve: number;
    };
}

type SortOption = 'default' | 'duration' | 'distance' | 'stability' | 'speed';

const SESSIONS_PAGE_LIMIT = 50;

/** Ítem de lista devuelto por GET /api/sessions */
interface SessionListApiItem {
    id: string;
    vehicleId: string;
    startedAt?: string;
    startTime?: string;
    endedAt?: string;
    endTime?: string;
    status?: Session['status'];
    summary?: { durationMinutes?: number; km?: number };
}

interface SummaryBySessionRow {
    sessionId: string;
    vehicleId: string;
    stability: { totalEvents: number; grave: number; moderada: number; leve: number };
    speed: { total: number; grave: number; moderada: number; leve: number };
}

interface SessionsListApiEnvelope {
    success: boolean;
    data?: SessionListApiItem[];
    pagination?: { total: number };
}

interface StabilityEventRaw {
    id?: string;
    lat?: unknown;
    lng?: unknown;
    lon?: unknown;
    type?: string;
    severity?: string;
    timestamp?: string | Date;
}

interface SpeedViolationApiRow {
    id?: string;
    sessionId?: string;
    lat?: string | number;
    lng?: string | number;
    timestamp?: string;
    violationType?: string;
    severity?: string;
    speed?: number;
    speedLimit?: number;
    excess?: number;
    rotativoOn?: boolean;
    inPark?: boolean;
    roadType?: string;
}

interface RoutePointRow {
    lat: number;
    lng: number;
    speed?: number;
    timestamp?: Date | string;
}

interface SessionRoutePayload {
    route?: RoutePointRow[];
    events?: StabilityEventRaw[];
    stabilityEvents?: StabilityEventRaw[];
    session?: Record<string, unknown>;
    stats?: {
        validRoutePoints: number;
        validEvents: number;
        totalGpsPoints: number;
        totalEvents: number;
    };
}

type RouteMapEvent = {
    id: string;
    lat?: number;
    lng?: number;
    type: string;
    severity: string;
    timestamp: Date | string;
    eventType?: 'stability' | 'speed';
    speed?: number;
    speedLimit?: number;
    excess?: number;
    rotativoOn?: boolean;
    inPark?: boolean;
    roadType?: string;
    vehicleId?: string;
    vehicleName?: string;
} & Record<string, unknown>;

interface SessionsSimpleViewProps {
    /** Modo TV Wall: solo mapa fullscreen */
    tvWallMode?: boolean;
}

export const SessionsSimpleView: React.FC<SessionsSimpleViewProps> = ({ tvWallMode = false }) => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const listHeight = isMobile ? Math.min(400, typeof window !== 'undefined' ? window.innerHeight - 420 : 400) : 600;
    const { user: _user } = useAuth();
    const { filters, vehicles: _rawVehicles } = useGlobalFilters();
    const vehicles = _rawVehicles as Array<{ id: string; name?: string; identifier?: string; dobackId?: string; parkId?: string }>;
    const [selectedSessionId, setSelectedSessionId] = useState<string>('');
    const [page, setPage] = useState(1);
    const [sortBy, setSortBy] = useState<SortOption>('default');
    const [routeData, setRouteData] = useState<{
        route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
        events: RouteMapEvent[];
        session: Record<string, unknown>;
        stats: {
            validRoutePoints: number;
            validEvents: number;
            totalGpsPoints: number;
            totalEvents: number;
        };
    } | null>(null);
    const [loadingRoute, setLoadingRoute] = useState(false);

    // Mapa de vehículos para obtener nombres
    const vehicleMap = useMemo(() => {
        const map = new Map<string, string>();
        vehicles.forEach(v => {
            map.set(v.id, v.name || v.identifier || v.id);
        });
        return map;
    }, [vehicles]);

    // Formatear duración
    const formatDuration = (seconds: number): string => {
        if (!seconds || isNaN(seconds) || seconds < 0) return '00:00';
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    };

    const vehicleIds = filters.vehicles && filters.vehicles.length > 0 ? filters.vehicles : [];
    const startDate = filters.dateRange?.start;
    let endDate = filters.dateRange?.end;
    if (startDate && !endDate) endDate = startDate;
    const enabled = vehicleIds.length > 0 || !!startDate;

    const { data: sessionsData, isFetching: sessionsLoading } = useQuery({
        queryKey: ['sessions', 'simple', filters.dateRange?.start, filters.dateRange?.end, filters.vehicles, page, vehicleMap],
        queryFn: async (): Promise<{ sessions: Session[]; paginationTotal: number }> => {
            const start = startDate;
            const end = endDate;
            let queryParams = '';
            if (vehicleIds.length === 1) queryParams += `vehicleId=${vehicleIds[0]}`;
            else if (vehicleIds.length > 1) queryParams += `vehicleIds=${vehicleIds.join(',')}`;
            if (start) queryParams += `${queryParams ? '&' : ''}startDate=${start}`;
            if (end) queryParams += `${queryParams ? '&' : ''}endDate=${end}`;
            queryParams += `${queryParams ? '&' : ''}limit=${SESSIONS_PAGE_LIMIT}&page=${page}`;

            logger.info('🔍 Cargando sesiones:', { vehicleIds, start, end, page });
            const response = await apiService.get(`/api/sessions?${queryParams}`);

            if (!response.success || !response.data || !Array.isArray(response.data)) {
                return { sessions: [], paginationTotal: 0 };
            }

            const rawSessions = response.data as SessionListApiItem[];
            const listSessionIds = rawSessions.map((s) => s.id).filter(Boolean);

            let summaryBySession: Array<{ sessionId: string; vehicleId: string; stability: { totalEvents: number; grave: number; moderada: number; leve: number }; speed: { total: number; grave: number; moderada: number; leve: number } }> = [];
            if (listSessionIds.length > 0) {
                let from = start;
                let to = end;
                if (!from || !to) {
                    const dates = rawSessions
                        .map((s) => (s.startedAt || s.startTime) ? new Date(s.startedAt || s.startTime as string) : null)
                        .filter((d): d is Date => d != null && !isNaN(d.getTime()));
                    if (dates.length > 0) {
                        const min = new Date(Math.min(...dates.map(d => d.getTime())));
                        const max = new Date(Math.max(...dates.map(d => d.getTime())));
                        from = min.toISOString().split('T')[0];
                        to = max.toISOString().split('T')[0];
                    }
                }
                if (from && to) {
                    const summaryParams = new URLSearchParams();
                    summaryParams.set('sessionIds', listSessionIds.join(','));
                    if (vehicleIds.length === 1) summaryParams.set('vehicleIds', vehicleIds[0]);
                    else if (vehicleIds.length > 1) summaryParams.set('vehicleIds', vehicleIds.join(','));
                    summaryParams.set('startDate', from);
                    summaryParams.set('endDate', to);
                    const summaryRes = await apiService
                        .get<{ bySession: SummaryBySessionRow[] }>(
                            `/api/sessions/summary-by-session?${summaryParams.toString()}`
                        )
                        .catch(() => ({ success: false as const, data: undefined }));
                    if (summaryRes.success && summaryRes.data?.bySession) {
                        summaryBySession = summaryRes.data.bySession;
                    }
                }
            }

            const summaryMap = new Map(summaryBySession.map(s => [s.sessionId, s]));
            logger.info('📊 Resumen por sesión (estabilidad + velocidad):', { sessions: rawSessions.length, summaryEntries: summaryBySession.length });

            const sessionsWithEvents: Session[] = rawSessions.map((session) => {
                const startTime = session.startedAt || session.startTime;
                const endTime = session.endedAt || session.endTime;
                let durationSeconds = 0;
                if (session.summary?.durationMinutes) durationSeconds = session.summary.durationMinutes * 60;
                else if (startTime && endTime) {
                    const start = new Date(startTime);
                    const end = new Date(endTime);
                    if (!isNaN(start.getTime()) && !isNaN(end.getTime()) && end > start) {
                        durationSeconds = Math.floor((end.getTime() - start.getTime()) / 1000);
                    }
                }
                const vehicleName = vehicleMap.get(session.vehicleId) || `Vehículo ${session.vehicleId?.substring(0, 8) || 'N/A'}`;
                const summary = summaryMap.get(session.id);
                const stability = summary?.stability ?? { totalEvents: 0, grave: 0, moderada: 0, leve: 0 };
                const speed = summary?.speed ?? { total: 0, grave: 0, moderada: 0, leve: 0 };
                return {
                    id: session.id,
                    vehicleId: session.vehicleId,
                    vehicleName,
                    startTime: startTime || '',
                    endTime: endTime || '',
                    duration: formatDuration(durationSeconds),
                    distance: session.summary?.km ?? 0,
                    status: session.status || 'completed',
                    stabilityEventsCount: stability.totalEvents,
                    stabilityBySeverity: { grave: stability.grave, moderada: stability.moderada, leve: stability.leve },
                    speedEventsCount: speed.total,
                    speedBySeverity: { grave: speed.grave, moderada: speed.moderada, leve: speed.leve }
                };
            });

            const pagination = (response as SessionsListApiEnvelope).pagination;
            const paginationTotal = pagination ? Number(pagination.total) || 0 : sessionsWithEvents.length;
            return { sessions: sessionsWithEvents, paginationTotal };
        },
        enabled: enabled,
        staleTime: 60 * 1000,
        gcTime: 5 * 60 * 1000
    });

    // eslint-disable-next-line react-hooks/exhaustive-deps -- sessions derived from query
    const sessions = enabled ? (sessionsData?.sessions ?? []) : [];
    const paginationTotal = enabled ? (sessionsData?.paginationTotal ?? 0) : 0;

    const exportFunction = useRouteExportFunction();
    const { registerExportFunction, unregisterExportFunction, setIsExporting: setContextExporting } = usePDFExportContext();

    useEffect(() => {
        setPage(1);
    }, [filters.dateRange?.start, filters.dateRange?.end, filters.vehicles]);

    // Cargar datos de la ruta cuando cambie la sesión seleccionada
    useEffect(() => {
        const loadRouteData = async () => {
            if (!selectedSessionId) {
                setRouteData(null);
                return;
            }

            setLoadingRoute(true);
            try {
                const session = sessions.find(s => s.id === selectedSessionId);
                if (!session) {
                    setRouteData(null);
                    return;
                }

                // Cargar ruta y eventos de estabilidad
                const sessionDate = new Date(session.startTime).toISOString().split('T')[0];

                const [routeResponse, speedViolationsResponse] = await Promise.all([
                    apiService.get<{ success?: boolean; data?: SessionRoutePayload | { data?: SessionRoutePayload } }>(
                        `/api/session-route/${selectedSessionId}`
                    ),
                    apiService
                        .get<{ success: boolean; data?: { violations?: SpeedViolationApiRow[] } }>(
                            `/api/speed/violations?vehicleIds=${session.vehicleId}&startDate=${sessionDate}&endDate=${sessionDate}&limit=1000`
                        )
                        .catch(() => ({ success: false as const, data: undefined }))
                ]);

                const rr = routeResponse as {
                    success?: boolean;
                    data?: SessionRoutePayload | { data?: SessionRoutePayload } | null;
                };
                const outer = rr?.data ?? rr;
                const routeData: SessionRoutePayload =
                    outer && typeof outer === 'object' && 'data' in outer && (outer as { data?: SessionRoutePayload }).data != null
                        ? (outer as { data: SessionRoutePayload }).data
                        : (outer as SessionRoutePayload);
                const hasRouteData = routeData && (routeData.route || routeData.events);
                const payloadTop = outer as SessionRoutePayload;

                // Eventos: primero en nodo interno; si faltan, en el wrapper (API a veces pone events junto a data)
                const rawStability: StabilityEventRaw[] = Array.isArray(routeData?.events)
                    ? routeData.events
                    : Array.isArray(routeData?.stabilityEvents)
                        ? routeData.stabilityEvents
                        : Array.isArray(payloadTop?.events)
                            ? payloadTop.events
                            : [];

                logger.info('📊 session-route respuesta (estabilidad):', {
                    selectedSessionId,
                    responseKeys: routeResponse ? Object.keys(routeResponse) : [],
                    routeDataKeys: routeData ? Object.keys(routeData) : [],
                    rawStabilityLength: rawStability.length,
                    firstEventSample: rawStability[0] ? { lat: rawStability[0].lat, lng: rawStability[0].lng, lon: rawStability[0].lon, type: rawStability[0].type } : null
                });

                if (routeResponse?.success !== false && hasRouteData) {
                    // Incluir todos los eventos (con o sin coordenadas); el mapa solo dibuja los que tienen lat/lng
                    const allStabilityEvents: RouteMapEvent[] = rawStability.map((e: StabilityEventRaw) => ({
                        ...e,
                        id: String(e.id ?? ''),
                        type: e.type ?? 'STABILITY',
                        severity: e.severity ?? 'leve',
                        timestamp: e.timestamp ?? session.startTime,
                        lat: e.lat != null && !isNaN(Number(e.lat)) ? Number(e.lat) : undefined,
                        lng:
                            e.lng != null && !isNaN(Number(e.lng))
                                ? Number(e.lng)
                                : e.lon != null && !isNaN(Number(e.lon))
                                  ? Number(e.lon)
                                  : undefined,
                        eventType: 'stability' as const
                    }));
                    const stabilityEventsWithCoords = allStabilityEvents.filter((e) => e.lat != null && e.lng != null);

                    if (rawStability.length > 0 && stabilityEventsWithCoords.length === 0) {
                        logger.warn('⚠️ Eventos de estabilidad sin coordenadas válidas (no se mostrarán en el mapa):', {
                            selectedSessionId,
                            rawCount: rawStability.length,
                            sample: rawStability[0]
                        });
                    }

                    // Procesar eventos de velocidad
                    let speedEvents: RouteMapEvent[] = [];
                    if (speedViolationsResponse.success && speedViolationsResponse.data) {
                        const d = speedViolationsResponse.data as {
                            violations?: SpeedViolationApiRow[];
                            data?: { violations?: SpeedViolationApiRow[] };
                        };
                        const violations = d.violations ?? d.data?.violations ?? [];

                        logger.info('🔍 Excesos de velocidad recibidos:', {
                            total: violations.length,
                            conSessionId: violations.filter((v) => v.sessionId).length,
                            selectedSessionId
                        });

                        speedEvents = violations
                            .filter((v) => {
                                // Validar coordenadas
                                const hasValidCoords = v.lat && v.lng && !isNaN(parseFloat(String(v.lat))) && !isNaN(parseFloat(String(v.lng)));
                                if (!hasValidCoords) return false;

                                // Si el evento tiene sessionId, debe coincidir exactamente
                                if (v.sessionId) {
                                    return v.sessionId === selectedSessionId;
                                }

                                // Si no tiene sessionId, verificar que esté en el rango de tiempo de la sesión
                                if (session.startTime && session.endTime) {
                                    try {
                                        const eventTime = new Date(v.timestamp as string | number);
                                        const sessionStart = new Date(session.startTime);
                                        const sessionEnd = new Date(session.endTime);

                                        // Añadir un margen de 5 minutos antes y después para eventos cercanos
                                        const margin = 5 * 60 * 1000; // 5 minutos en ms

                                        return eventTime >= new Date(sessionStart.getTime() - margin) &&
                                            eventTime <= new Date(sessionEnd.getTime() + margin);
                                    } catch (e) {
                                        logger.warn('Error comparando tiempos para evento de velocidad:', e);
                                        return false;
                                    }
                                }

                                // Si no tenemos tiempos de sesión, incluir todas (el backend ya filtró por fecha/vehículo)
                                return true;
                            })
                            .map((v) => ({
                                id: v.id || `speed-${v.timestamp || Date.now()}`,
                                lat: parseFloat(String(v.lat)),
                                lng: parseFloat(String(v.lng)),
                                type: 'SPEED_VIOLATION',
                                severity: v.violationType || v.severity || 'leve',
                                timestamp: v.timestamp || session.startTime,
                                speed: v.speed || 0,
                                speedLimit: v.speedLimit || 0,
                                excess: v.excess || (v.speed && v.speedLimit ? v.speed - v.speedLimit : 0),
                                eventType: 'speed' as const,
                                rotativoOn: v.rotativoOn !== undefined ? v.rotativoOn : false,
                                inPark: v.inPark !== undefined ? v.inPark : false,
                                roadType: v.roadType || 'RESTO_VIAS_FUERA_POBLADO',
                                vehicleId: session.vehicleId,
                                vehicleName: session.vehicleName
                            }));

                        logger.info('✅ Eventos de velocidad procesados:', {
                            total: speedEvents.length,
                            conCoords: speedEvents.filter(e => e.lat && e.lng).length
                        });
                    }

                    logger.info('✅ Eventos cargados para mapa:', {
                        stability: allStabilityEvents.length,
                        speed: speedEvents.length,
                        total: allStabilityEvents.length + speedEvents.length,
                        speedEventsSample: speedEvents.slice(0, 3).map(e => ({
                            id: e.id,
                            lat: e.lat,
                            lng: e.lng,
                            eventType: e.eventType,
                            severity: e.severity,
                            speed: e.speed,
                            speedLimit: e.speedLimit
                        })),
                        stabilityEventsSample: allStabilityEvents.slice(0, 2).map((e: { id?: string; lat?: number; lng?: number; eventType?: string; severity?: string }) => ({
                            id: e.id,
                            lat: e.lat,
                            lng: e.lng,
                            eventType: e.eventType,
                            severity: e.severity
                        }))
                    });

                    const allEvents = [...allStabilityEvents, ...speedEvents];

                    logger.info('📊 Resumen final de eventos para mapa:', {
                        totalEvents: allEvents.length,
                        stability: allStabilityEvents.length,
                        speed: speedEvents.length,
                        eventsWithCoords: allEvents.filter(e => e.lat && e.lng).length,
                        speedEventsWithCoords: speedEvents.filter(e => e.lat && e.lng).length
                    });

                    setRouteData({
                        route: (routeData.route || []).map((p) => ({
                            lat: p.lat,
                            lng: p.lng,
                            speed: p.speed ?? 0,
                            timestamp: p.timestamp instanceof Date ? p.timestamp : new Date(p.timestamp ?? 0)
                        })),
                        events: allEvents,
                        session: (routeData.session ?? {}) as Record<string, unknown>,
                        stats: routeData.stats || {
                            validRoutePoints: 0,
                            validEvents: 0,
                            totalGpsPoints: 0,
                            totalEvents: 0
                        }
                    });
                } else {
                    setRouteData(null);
                }
            } catch (error) {
                logger.error('❌ Error cargando datos de ruta:', error);
                setRouteData(null);
            } finally {
                setLoadingRoute(false);
            }
        };

        loadRouteData();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sessions derived; selectedSessionId sufficient
    }, [selectedSessionId, sessions]);

    // Registrar función de exportación PDF para GlobalFiltersBar
    useEffect(() => {
        const handleExport = async () => {
            if (!routeData || !routeData.route || routeData.route.length === 0) {
                toast.error('Seleccione una sesión con ruta GPS para exportar a PDF.');
                return;
            }
            const session = sessions.find(s => s.id === selectedSessionId);
            if (!session) {
                toast.error('Sesión no encontrada. Recargue la página.');
                return;
            }
            setContextExporting(true);
            try {
                const durationParts = session.duration?.split(':') ?? ['0', '0'];
                const durationSeconds = (parseInt(durationParts[0], 10) || 0) * 3600 + (parseInt(durationParts[1], 10) || 0) * 60;
                const sessionForExport = {
                    ...session,
                    durationSeconds,
                    avgSpeed: routeData.route?.length
                        ? routeData.route.reduce((a, p) => a + (p.speed || 0), 0) / routeData.route.length
                        : 0,
                    maxSpeed: routeData.route?.length ? Math.max(...routeData.route.map((p) => p.speed || 0)) : 0
                };
                await exportFunction(sessionForExport, routeData, 'session', undefined, 'stability');
                logger.info('PDF de sesión exportado desde SessionsSimpleView');
            } catch (err: unknown) {
                logger.error('Error exportando PDF desde SessionsSimpleView', { error: err });
                toast.error(err instanceof Error ? err.message : 'Error al exportar PDF');
            } finally {
                setContextExporting(false);
            }
        };
        registerExportFunction(handleExport);
        return () => unregisterExportFunction();
    }, [routeData, selectedSessionId, sessions, exportFunction, registerExportFunction, unregisterExportFunction, setContextExporting]);

    // Sesiones del día seleccionado
    // Nota: El backend ya filtra por fecha cuando se pasa startDate en la query,
    // pero hacemos un filtrado adicional en el frontend para asegurar consistencia
    const daySessions = useMemo(() => {
        if (!filters.dateRange?.start) return [];

        // Normalizar la fecha del filtro (formato YYYY-MM-DD)
        const filterDate = filters.dateRange.start;

        return sessions.filter(s => {
            if (!s.startTime) return false;

            try {
                // Crear fecha desde startTime
                const sessionDateObj = new Date(s.startTime);

                // Verificar que la fecha sea válida
                if (isNaN(sessionDateObj.getTime())) {
                    logger.warn('Fecha inválida en sesión:', { sessionId: s.id, startTime: s.startTime });
                    return false;
                }

                // Obtener fecha en formato YYYY-MM-DD usando métodos locales para evitar problemas de timezone
                // Esto usa la hora local del navegador, que es más confiable para comparar días
                const year = sessionDateObj.getFullYear();
                const month = String(sessionDateObj.getMonth() + 1).padStart(2, '0');
                const day = String(sessionDateObj.getDate()).padStart(2, '0');
                const sessionDate = `${year}-${month}-${day}`;

                // También intentar con ISO string como fallback (por si acaso)
                const sessionDateISO = sessionDateObj.toISOString().split('T')[0];

                // Comparar con ambas formas para ser más robusto
                const matches = sessionDate === filterDate || sessionDateISO === filterDate;

                if (!matches) {
                    logger.debug('Sesión no coincide con fecha del filtro', {
                        sessionId: s.id,
                        sessionDate,
                        sessionDateISO,
                        filterDate,
                        startTime: s.startTime
                    });
                }

                return matches;
            } catch (error) {
                logger.warn('Error procesando fecha de sesión:', { sessionId: s.id, startTime: s.startTime, error });
                return false;
            }
        });
    }, [sessions, filters.dateRange?.start]);

    // TV Wall: auto-seleccionar primera sesión para mostrar mapa
    useEffect(() => {
        if (tvWallMode && daySessions.length > 0 && !selectedSessionId) {
            setSelectedSessionId(daySessions[0].id);
        }
    }, [tvWallMode, daySessions, selectedSessionId]);

    // Sesiones a mostrar en el ranking (filtradas por día si hay fecha seleccionada y ordenadas)
    const sessionsToDisplay = useMemo(() => {
        // Si hay fecha seleccionada, usar daySessions (filtradas); si daySessions queda vacío por timezone/formato, mostrar todas las sesiones
        let filtered: typeof sessions = sessions;
        if (filters.dateRange?.start) {
            filtered = daySessions.length > 0 ? daySessions : sessions;
        }

        // Aplicar ordenamiento
        const sorted = [...filtered].sort((a, b) => {
            switch (sortBy) {
                case 'duration': {
                    // Ordenar por duración (convertir HH:MM a minutos)
                    const aDuration = a.duration.split(':').reduce((acc, val, idx) => acc + (idx === 0 ? parseInt(val) * 60 : parseInt(val)), 0);
                    const bDuration = b.duration.split(':').reduce((acc, val, idx) => acc + (idx === 0 ? parseInt(val) * 60 : parseInt(val)), 0);
                    return bDuration - aDuration; // Mayor a menor
                }
                case 'distance':
                    return b.distance - a.distance; // Mayor a menor
                case 'stability':
                    return b.stabilityEventsCount - a.stabilityEventsCount; // Mayor a menor
                case 'speed':
                    return b.speedEventsCount - a.speedEventsCount; // Mayor a menor
                default:
                    // Orden por defecto: por fecha/hora (más reciente primero)
                    return new Date(b.startTime).getTime() - new Date(a.startTime).getTime();
            }
        });

        return sorted;
    }, [filters.dateRange?.start, daySessions, sessions, sortBy]);

    if (sessionsLoading) {
        if (tvWallMode) {
            return (
                <div className="flex h-full w-full items-center justify-center bg-slate-900 text-slate-400">
                    Cargando sesiones…
                </div>
            );
        }
        return (
            <div className="flex items-center justify-center h-screen" style={{ paddingTop: '100px' }}>
                <div className="flex flex-col items-center gap-4">
                    <CircularProgress size={50} thickness={4} sx={{ color: '#1976d2' }} />
                    <Typography variant="body1" sx={{ fontWeight: 500, color: '#333' }}>
                        Cargando sesiones...
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#666', fontSize: '0.75rem' }}>
                        Cargando datos… Esto puede tardar unos segundos.
                    </Typography>
                </div>
            </div>
        );
    }

    if (tvWallMode) {
        if (!routeData) {
            return (
                <div className="flex h-full w-full items-center justify-center bg-slate-900 text-slate-400">
                    Selecciona una sesión para ver el mapa
                </div>
            );
        }
        return (
            <div className="h-full w-full" data-tour="sesiones-mapa">
                <RouteMapComponent
                    center={routeData.route.length > 0 && routeData.route[0] ?
                        [routeData.route[0].lat, routeData.route[0].lng] :
                        [40.4168, -3.7038]
                    }
                    zoom={13}
                    height="100%"
                    route={routeData.route}
                    events={routeData.events}
                    vehicleName={(routeData.session?.vehicleName as string | undefined) || 'Vehículo'}
                />
            </div>
        );
    }

    return (
        <div className="min-h-full bg-slate-50 p-6">
            {/* Barra de filtros seleccionados */}
            <div className="mb-4" data-tour="sesiones-filters">
                <SelectedFiltersBar />
            </div>

            {/* Sesiones del día seleccionado */}
            {filters.dateRange?.start && daySessions.length > 0 && (
                <div className="mb-4">
                    <div className="rounded-lg border border-slate-100 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-slate-700">
                                Sesiones del día ({daySessions.length}):
                            </span>
                            {daySessions.map((session) => (
                                <button
                                    key={session.id}
                                    onClick={() => setSelectedSessionId(session.id)}
                                    className={`px-3 py-2.5 min-h-[44px] rounded-lg text-sm cursor-pointer transition-all ${selectedSessionId === session.id
                                        ? 'bg-blue-600 text-white font-semibold shadow-md'
                                        : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                                        }`}
                                >
                                    {new Date(session.startTime).toLocaleTimeString('es-ES', {
                                        hour: '2-digit',
                                        minute: '2-digit'
                                    })} - {session.duration}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Grid: Mapa izquierda (2/3), Ranking derecha (1/3) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:min-h-[600px]">
                {/* Mapa a la izquierda */}
                <div className="lg:col-span-2" data-tour="sesiones-mapa">
                    <div className="rounded-lg border border-slate-100 bg-white p-4 h-full flex flex-col shadow-[0_1px_3px_rgba(0,0,0,0.06)] min-h-[320px] lg:min-h-[600px]">
                        <div className="flex items-center gap-2 mb-3 px-4 py-3 rounded-t-lg text-white text-sm font-semibold uppercase tracking-wide" style={{ backgroundColor: '#1e3a8a' }}>
                            <MapIcon className="h-4 w-4 text-white" />
                            <h3 className="text-sm font-semibold uppercase tracking-wide text-white">
                                Mapa de Sesión
                            </h3>
                        </div>

                        {routeData?.stats?.totalEvents != null && routeData.stats.totalEvents > 0 && (routeData.events?.filter((e) => e.eventType === 'stability')?.length ?? 0) === 0 && (
                            <div className="mb-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm">
                                Hay {routeData.stats.totalEvents} evento(s) de estabilidad en esta sesión pero no se pudieron ubicar en el mapa (sin coordenadas GPS). Revisa los logs del backend.
                            </div>
                        )}

                        <div className="flex-1 min-h-0 relative min-h-[280px] lg:min-h-[500px]">
                            {loadingRoute ? (
                                <div className="flex items-center justify-center h-full">
                                    <div className="flex flex-col items-center gap-2">
                                        <CircularProgress size={40} thickness={4} sx={{ color: '#1976d2' }} />
                                        <Typography variant="body2" sx={{ color: '#666' }}>
                                            Cargando ruta...
                                        </Typography>
                                        <Typography variant="caption" sx={{ color: '#999', fontSize: '0.7rem' }}>
                                            Cargando datos… Esto puede tardar unos segundos.
                                        </Typography>
                                    </div>
                                </div>
                            ) : routeData ? (
                                <div className="h-full relative" style={{ minHeight: '500px' }}>
                                    <RouteMapComponent
                                        center={routeData.route.length > 0 && routeData.route[0] ?
                                            [routeData.route[0].lat, routeData.route[0].lng] :
                                            [40.4168, -3.7038]
                                        }
                                        zoom={13}
                                        height="100%"
                                        route={routeData.route}
                                        events={routeData.events}
                                        vehicleName={(routeData.session?.vehicleName as string | undefined) || 'Vehículo'}
                                    />

                                    {/* Leyenda abajo del mapa - Arreglada para que no se corte */}
                                    <div
                                        className="absolute bg-white rounded-lg shadow-lg p-3"
                                        style={{
                                            bottom: '20px',
                                            left: '20px',
                                            minWidth: '220px',
                                            maxWidth: '280px',
                                            border: '1px solid rgba(0,0,0,0.1)',
                                            zIndex: 1000,
                                            overflow: 'visible'
                                        }}
                                    >
                                        <Typography variant="caption" sx={{ fontWeight: 600, mb: 1.5, display: 'block', fontSize: '0.75rem', color: '#333' }}>
                                            Leyenda de Eventos
                                        </Typography>

                                        {/* Estabilidad - Colores unificados (leyenda = popups = pastillas) */}
                                        <div className="mb-2">
                                            <Typography variant="caption" sx={{ fontWeight: 600, color: SEVERITY_COLORS_STABILITY.grave.main, fontSize: '0.7rem', mb: 0.5, display: 'block' }}>
                                                🔴 Estabilidad
                                            </Typography>
                                            <div className="pl-2 space-y-0.5">
                                                <div className="flex items-center gap-1.5">
                                                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.grave.main }}></div>
                                                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#333' }}>Grave</Typography>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.moderada.main }}></div>
                                                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#333' }}>Moderada</Typography>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.leve.main }}></div>
                                                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#333' }}>Leve</Typography>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Velocidad - Colores unificados */}
                                        <div>
                                            <Typography variant="caption" sx={{ fontWeight: 600, color: SEVERITY_COLORS_SPEED.grave.main, fontSize: '0.7rem', mb: 0.5, display: 'block' }}>
                                                🔵 Velocidad
                                            </Typography>
                                            <div className="pl-2 space-y-0.5">
                                                <div className="flex items-center gap-1.5">
                                                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.grave.main }}></div>
                                                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#333' }}>Grave</Typography>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.moderada.main }}></div>
                                                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#333' }}>Moderada</Typography>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.leve.main }}></div>
                                                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: '#333' }}>Leve</Typography>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex items-center justify-center h-full">
                                    <div className="rounded-lg border border-slate-100 bg-white p-6 shadow-[0_1px_3px_rgba(0,0,0,0.06)] max-w-sm text-center">
                                        <MapIcon className="h-10 w-10 text-slate-400 mx-auto mb-3" />
                                        <p className="font-semibold text-slate-700 text-sm">
                                            {sessionsToDisplay.length > 0 ? 'Selecciona una sesión' : 'No hay sesiones para el período seleccionado'}
                                        </p>
                                        <p className="text-slate-500 text-xs mt-1">
                                            {sessionsToDisplay.length > 0 ? 'Elige una de la lista para ver el mapa y la ruta.' : 'Selecciona al menos un vehículo y un rango de fechas para ver el listado de sesiones.'}
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Ranking a la derecha */}
                <div className="lg:col-span-1" data-tour="sesiones-ranking">
                    <div className="rounded-lg border border-slate-100 bg-white p-4 h-full flex flex-col shadow-[0_1px_3px_rgba(0,0,0,0.06)] min-h-[280px] lg:min-h-[600px]">
                        <div className="mb-3 flex-shrink-0">
                            <h3 className="text-sm font-semibold uppercase tracking-wide text-white px-4 py-3 rounded-t-lg" style={{ backgroundColor: '#1e3a8a' }}>
                                🏁 Ranking de Sesiones
                            </h3>
                            {/* Selector de ordenamiento */}
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value as SortOption)}
                                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                style={{ fontSize: '0.75rem' }}
                            >
                                <option value="default">Orden: Por defecto (fecha)</option>
                                <option value="duration">Orden: Duración</option>
                                <option value="distance">Orden: Distancia</option>
                                <option value="stability">Orden: Eventos Estabilidad</option>
                                <option value="speed">Orden: Eventos Velocidad</option>
                            </select>
                        </div>

                        {sessionsToDisplay.length === 0 ? (
                            <div className="rounded-lg border border-slate-100 bg-white p-6 shadow-[0_1px_3px_rgba(0,0,0,0.06)] mx-2 text-center">
                                <MapIcon className="h-10 w-10 text-slate-400 mx-auto mb-3" />
                                <p className="font-semibold text-slate-700 text-sm">No hay sesiones para el período seleccionado</p>
                                <p className="text-slate-500 text-xs mt-1">Selecciona al menos un vehículo y un rango de fechas para ver el listado de sesiones.</p>
                            </div>
                        ) : (
                            <div style={{ flex: '1 1 auto', minHeight: 0 }}>
                                <FixedSizeList
                                    height={listHeight}
                                    itemCount={sessionsToDisplay.length}
                                    itemSize={138}
                                    width="100%"
                                    style={{ paddingRight: '8px' }}
                                >
                                    {({ index, style }) => {
                                        const session = sessionsToDisplay[index];
                                        const isSelected = selectedSessionId === session.id;

                                        return (
                                            <div style={{ ...style, padding: '0 8px 8px 0' }}>
                                                <div
                                                    className={`border rounded-lg p-2 cursor-pointer transition-all duration-200 ${isSelected
                                                        ? 'border-blue-500 bg-blue-50 shadow-md'
                                                        : 'border-slate-200 bg-white hover:shadow-md hover:border-blue-300 hover:-translate-y-0.5'
                                                        }`}
                                                    style={{ minHeight: '128px' }}
                                                    onClick={() => setSelectedSessionId(session.id)}
                                                >
                                                    <div className="flex items-start gap-2">
                                                        <div className={`text-xl font-bold flex-shrink-0 ${index === 0 ? 'text-yellow-500' :
                                                            index === 1 ? 'text-slate-400' :
                                                                index === 2 ? 'text-amber-600' :
                                                                    'text-slate-600'
                                                            }`}>
                                                            {index + 1}
                                                        </div>

                                                        <div className="flex-1 min-w-0">
                                                            <div className="font-semibold text-slate-800 mb-1 text-sm truncate" title={session.vehicleName}>
                                                                {session.vehicleName}
                                                            </div>

                                                            {/* Layout en 2 columnas para mejor uso del espacio */}
                                                            <div className="grid grid-cols-2 gap-x-3 gap-y-1 mb-1">
                                                                {/* Columna izquierda */}
                                                                <div className="flex justify-between items-center">
                                                                    <span className="text-slate-500 text-xs">📅 Fecha:</span>
                                                                    <span className="font-medium text-xs text-slate-700">
                                                                        {new Date(session.startTime).toLocaleDateString('es-ES', {
                                                                            day: '2-digit',
                                                                            month: '2-digit',
                                                                            year: 'numeric'
                                                                        })}
                                                                    </span>
                                                                </div>
                                                                <div className="flex justify-between items-center">
                                                                    <span className="text-slate-500 text-xs">🕐 Hora:</span>
                                                                    <span className="font-medium text-xs text-slate-700">
                                                                        {new Date(session.startTime).toLocaleTimeString('es-ES', {
                                                                            hour: '2-digit',
                                                                            minute: '2-digit'
                                                                        })}
                                                                    </span>
                                                                </div>
                                                                {/* Columna derecha */}
                                                                <div className="flex justify-between items-center">
                                                                    <span className="text-slate-500 text-xs">⏱️ Duración:</span>
                                                                    <span className="font-medium text-xs text-slate-700">{session.duration}</span>
                                                                </div>
                                                                <div className="flex justify-between items-center">
                                                                    <span className="text-slate-500 text-xs">📏 Distancia:</span>
                                                                    <span className="font-medium text-xs text-slate-700">{session.distance.toFixed(1)} km</span>
                                                                </div>
                                                            </div>

                                                            {/* Eventos diferenciados - Desglose por severidad con etiquetas leves, moderadas, graves */}
                                                            <div className="mt-1 pt-1 border-t border-slate-200">
                                                                <div className="grid grid-cols-2 gap-2">
                                                                    {/* Columna izquierda: Estabilidad */}
                                                                    <div className="flex items-center gap-1 flex-wrap">
                                                                        <span className="text-xs text-slate-500">🔴 Est:</span>
                                                                        {session.stabilityBySeverity ? (
                                                                            <>
                                                                                {session.stabilityBySeverity.grave > 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.grave.bg, color: SEVERITY_COLORS_STABILITY.grave.main, border: `1px solid ${SEVERITY_COLORS_STABILITY.grave.border}` }}>
                                                                                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.grave.main }}></div>
                                                                                        graves {session.stabilityBySeverity.grave}
                                                                                    </span>
                                                                                )}
                                                                                {session.stabilityBySeverity.moderada > 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.moderada.bg, color: SEVERITY_COLORS_STABILITY.moderada.main, border: `1px solid ${SEVERITY_COLORS_STABILITY.moderada.border}` }}>
                                                                                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.moderada.main }}></div>
                                                                                        moderadas {session.stabilityBySeverity.moderada}
                                                                                    </span>
                                                                                )}
                                                                                {session.stabilityBySeverity.leve > 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.leve.bg, color: SEVERITY_COLORS_STABILITY.leve.main, border: `1px solid ${SEVERITY_COLORS_STABILITY.leve.border}` }}>
                                                                                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_STABILITY.leve.main }}></div>
                                                                                        leves {session.stabilityBySeverity.leve}
                                                                                    </span>
                                                                                )}
                                                                                {session.stabilityEventsCount === 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs text-slate-500" style={{ backgroundColor: '#f9fafb', border: '1px solid #d1d5db', fontSize: '0.7rem' }}>
                                                                                        Sin
                                                                                    </span>
                                                                                )}
                                                                            </>
                                                                        ) : (
                                                                            <span className="px-1.5 py-0.5 rounded text-xs text-slate-500" style={{ backgroundColor: '#f9fafb', border: '1px solid #d1d5db' }}>
                                                                                {session.stabilityEventsCount || 0}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                    {/* Columna derecha: Velocidad */}
                                                                    <div className="flex items-center gap-1 flex-wrap">
                                                                        <span className="text-xs text-slate-500">🔵 Vel:</span>
                                                                        {session.speedBySeverity ? (
                                                                            <>
                                                                                {session.speedBySeverity.grave > 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_SPEED.grave.bg, color: SEVERITY_COLORS_SPEED.grave.main, border: `1px solid ${SEVERITY_COLORS_SPEED.grave.border}` }}>
                                                                                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.grave.main }}></div>
                                                                                        graves {session.speedBySeverity.grave}
                                                                                    </span>
                                                                                )}
                                                                                {session.speedBySeverity.moderada > 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_SPEED.moderada.bg, color: SEVERITY_COLORS_SPEED.moderada.main, border: `1px solid ${SEVERITY_COLORS_SPEED.moderada.border}` }}>
                                                                                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.moderada.main }}></div>
                                                                                        moderadas {session.speedBySeverity.moderada}
                                                                                    </span>
                                                                                )}
                                                                                {session.speedBySeverity.leve > 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs font-medium flex items-center gap-0.5" style={{ backgroundColor: SEVERITY_COLORS_SPEED.leve.bg, color: SEVERITY_COLORS_SPEED.leve.main, border: `1px solid ${SEVERITY_COLORS_SPEED.leve.border}` }}>
                                                                                        <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: SEVERITY_COLORS_SPEED.leve.main }}></div>
                                                                                        leves {session.speedBySeverity.leve}
                                                                                    </span>
                                                                                )}
                                                                                {session.speedEventsCount === 0 && (
                                                                                    <span className="px-1.5 py-0.5 rounded text-xs text-slate-500" style={{ backgroundColor: '#f9fafb', border: '1px solid #d1d5db', fontSize: '0.7rem' }}>
                                                                                        Sin
                                                                                    </span>
                                                                                )}
                                                                            </>
                                                                        ) : (
                                                                            <span className="px-1.5 py-0.5 rounded text-xs text-slate-500" style={{ backgroundColor: '#f9fafb', border: '1px solid #d1d5db' }}>
                                                                                {session.speedEventsCount || 0}
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    }}
                                </FixedSizeList>
                            </div>
                        )}

                        {paginationTotal > SESSIONS_PAGE_LIMIT && (
                            <div className="mt-2 pt-2 border-t border-slate-200 flex flex-col gap-2">
                                <Typography variant="caption" sx={{ fontSize: '0.75rem', color: '#64748b' }}>
                                    Mostrando {((page - 1) * SESSIONS_PAGE_LIMIT) + 1}-{Math.min(page * SESSIONS_PAGE_LIMIT, paginationTotal)} de {paginationTotal} sesiones
                                </Typography>
                                <div className="flex gap-2">
                                    <Button
                                        size="small"
                                        variant="outlined"
                                        disabled={page <= 1 || sessionsLoading}
                                        onClick={() => setPage(p => Math.max(1, p - 1))}
                                        sx={{ fontSize: '0.75rem', textTransform: 'none', minHeight: 44 }}
                                    >
                                        Anterior
                                    </Button>
                                    <Button
                                        size="small"
                                        variant="outlined"
                                        disabled={page * SESSIONS_PAGE_LIMIT >= paginationTotal || sessionsLoading}
                                        onClick={() => setPage(p => p + 1)}
                                        sx={{ fontSize: '0.75rem', textTransform: 'none', minHeight: 44 }}
                                    >
                                        Siguiente
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
