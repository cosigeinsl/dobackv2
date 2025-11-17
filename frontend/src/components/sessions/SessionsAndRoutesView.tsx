import {
    Route
} from '@mui/icons-material';
import {
    Box,
    Card,
    CardContent,
    LinearProgress,
    Typography
} from '@mui/material';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { PickersDay, PickersDayProps } from '@mui/x-date-pickers/PickersDay';
import { DocumentArrowDownIcon } from '@heroicons/react/24/outline';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { SESSION_ENDPOINTS } from '../../config/api';
import { getOrganizationId } from '../../config/organization';
import { useAuth } from '../../hooks/useAuth';
import { usePDFExport } from '../../hooks/usePDFExport';
import { useTelemetryData } from '../../hooks/useTelemetryData';
import { apiService } from '../../services/api';
import { geocodingService } from '../../services/geocodingService';
import { logger } from '../../utils/logger';
import RouteMapComponent from '../maps/RouteMapComponent';
import { VehicleSessionSelector } from '../selectors/VehicleSessionSelector';

interface Session {
    id: string;
    vehicleId: string;
    vehicleName: string;
    startTime: string;
    endTime: string;
    startDateIso: string;
    endDateIso: string;
    dateKey: string;
    duration: string;
    durationSeconds: number;
    distance: number;
    status: 'completed' | 'active' | 'interrupted';
    route: any[];
    events: any[];
    avgSpeed: number;
    maxSpeed: number;
}

interface DailySummary {
    vehicleId: string;
    vehicleName: string;
    date: string;
    displayDate: string;
    sessionIds: string[];
    totalDistanceKm: number;
    totalDurationSeconds: number;
    totalEvents: number;
    severity: {
        grave: number;
        moderada: number;
        leve: number;
    };
    avgSpeed: number;
    maxSpeed: number;
}

interface DailySummaryAccumulator extends Omit<DailySummary, 'avgSpeed'> {
    avgSpeedSum: number;
}

// Exportar función de exportación para uso desde el dashboard
export const useRouteExportFunction = () => {
    const { exportRouteReport, captureElementEnhanced } = usePDFExport();

    return useCallback(async (selectedSession: any, routeData: any) => {
        if (!selectedSession || !routeData) {
            logger.warn('No hay sesión o ruta seleccionada para exportar');
            return;
        }

        try {
            logger.info('Iniciando exportación de recorrido', { sessionId: selectedSession.id });

            // Capturar mapa usando html2canvas directamente sin modificar el DOM
            const mapElement = document.querySelector('.leaflet-container');
            let mapImage: string | null = null;

            if (mapElement) {
                try {
                    // Importar html2canvas dinámicamente
                    const html2canvas = (await import('html2canvas')).default;

                    // Esperar a que el mapa esté completamente renderizado
                    // Verificar que el mapa tenga contenido antes de capturar
                    let attempts = 0;
                    const maxAttempts = 10;

                    while (attempts < maxAttempts) {
                        // Verificar que el mapa tenga tiles cargados
                        const mapTiles = mapElement.querySelectorAll('.leaflet-tile');
                        const routeLine = mapElement.querySelector('.leaflet-interactive');

                        if (mapTiles.length > 0 && routeLine) {
                            logger.info('Mapa completamente renderizado', {
                                tiles: mapTiles.length,
                                hasRoute: !!routeLine,
                                attempt: attempts + 1
                            });
                            break;
                        }

                        logger.info(`Esperando renderizado del mapa... intento ${attempts + 1}/${maxAttempts}`);
                        await new Promise(resolve => setTimeout(resolve, 500));
                        attempts++;
                    }

                    // Esperar un poco más para asegurar que todo esté estable
                    await new Promise(resolve => setTimeout(resolve, 1000));

                    // Capturar el mapa directamente con html2canvas con configuración optimizada
                    const canvas = await html2canvas(mapElement as HTMLElement, {
                        scale: 2, // Reducir escala para mejor rendimiento
                        useCORS: true,
                        allowTaint: true,
                        backgroundColor: '#ffffff',
                        logging: false,
                        width: mapElement.clientWidth,
                        height: mapElement.clientHeight,
                        scrollX: 0,
                        scrollY: 0,
                        windowWidth: mapElement.clientWidth,
                        windowHeight: mapElement.clientHeight,
                        ignoreElements: (element) => {
                            // Ignorar elementos que pueden causar problemas
                            return element.classList.contains('leaflet-control') ||
                                element.classList.contains('leaflet-popup');
                        }
                    });

                    mapImage = canvas.toDataURL('image/png');
                    logger.info('Mapa capturado exitosamente');
                } catch (error) {
                    logger.warn('Error capturando mapa', { error });
                }
            }

            // Preparar eventos con geocodificación usando el servicio backend (TODOS los eventos)
            logger.info('Preparando eventos para exportación con geocodificación...', { totalEvents: routeData.events.length });

            // Procesar eventos en lotes para evitar sobrecarga
            const batchSize = 10;
            const eventsWithLocations = [];

            for (let i = 0; i < routeData.events.length; i += batchSize) {
                const batch = routeData.events.slice(i, i + batchSize);
                logger.info(`Procesando lote ${Math.floor(i / batchSize) + 1}/${Math.ceil(routeData.events.length / batchSize)}`, {
                    batchStart: i,
                    batchEnd: i + batch.length
                });

                const batchResults = await Promise.all(
                    batch.map(async (event: any) => {
                        try {
                            // Usar el servicio de geocodificación que funciona a través del backend
                            const location = await geocodingService.reverseGeocode(event.lat, event.lng);

                            // Mapear severidad (soporta múltiples formatos del backend)
                            const severityLower = (event.severity || '').toLowerCase();
                            let mappedSeverity = 'leve';
                            if (severityLower === 'grave' || severityLower === 'high' || severityLower === 'critical') {
                                mappedSeverity = 'grave';
                            } else if (severityLower === 'moderada' || severityLower === 'medium') {
                                mappedSeverity = 'moderada';
                            } else if (severityLower === 'leve' || severityLower === 'low') {
                                mappedSeverity = 'leve';
                            }

                            return {
                                id: event.id,
                                lat: event.lat,
                                lng: event.lng,
                                location: location,
                                type: event.type?.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (l: string) => l.toUpperCase()) || 'Evento',
                                severity: mappedSeverity,
                                timestamp: new Date(event.timestamp)
                            };
                        } catch (error) {
                            logger.warn('Error geocodificando evento', { error, event });

                            // Mapear severidad (soporta múltiples formatos del backend)
                            const severityLower = (event.severity || '').toLowerCase();
                            let mappedSeverity = 'leve';
                            if (severityLower === 'grave' || severityLower === 'high' || severityLower === 'critical') {
                                mappedSeverity = 'grave';
                            } else if (severityLower === 'moderada' || severityLower === 'medium') {
                                mappedSeverity = 'moderada';
                            } else if (severityLower === 'leve' || severityLower === 'low') {
                                mappedSeverity = 'leve';
                            }

                            return {
                                id: event.id,
                                lat: event.lat,
                                lng: event.lng,
                                location: `${event.lat.toFixed(4)}, ${event.lng.toFixed(4)}`,
                                type: event.type?.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (l: string) => l.toUpperCase()) || 'Evento',
                                severity: mappedSeverity,
                                timestamp: new Date(event.timestamp)
                            };
                        }
                    })
                );

                eventsWithLocations.push(...batchResults);

                // Pequeña pausa entre lotes para no sobrecargar el servicio
                if (i + batchSize < routeData.events.length) {
                    await new Promise(resolve => setTimeout(resolve, 500));
                }
            }

            logger.info('Geocodificación completada', { processedEvents: eventsWithLocations.length });

            // Preparar datos para el PDF con nombres reales y formato correcto
            const exportData = {
                sessionId: selectedSession.id,
                vehicleName: selectedSession.vehicleName || `Vehículo ${selectedSession.vehicleId}`,
                startTime: selectedSession.startTime,
                endTime: selectedSession.endTime,
                duration: selectedSession.duration,
                distance: selectedSession.distance,
                avgSpeed: selectedSession.avgSpeed,
                maxSpeed: selectedSession.maxSpeed,
                route: routeData.route.map((point: any) => ({
                    lat: point.lat,
                    lng: point.lng,
                    speed: point.speed,
                    timestamp: new Date(point.timestamp)
                })),
                events: eventsWithLocations,
                stats: {
                    validRoutePoints: routeData.stats.validRoutePoints,
                    validEvents: routeData.stats.validEvents,
                    totalGpsPoints: routeData.stats.totalGpsPoints,
                    totalEvents: routeData.stats.totalEvents
                },
                mapImage: mapImage || undefined
            };

            await exportRouteReport(exportData);

            logger.info('Recorrido exportado exitosamente');
        } catch (error) {
            logger.error('Error exportando recorrido', { error });
        }
    }, [captureElementEnhanced, exportRouteReport]);
};

interface SessionsAndRoutesViewProps {
    onSessionDataChange?: (session: any, routeData: any) => void;
}

export const SessionsAndRoutesView: React.FC<SessionsAndRoutesViewProps> = ({ onSessionDataChange }) => {
    const { user } = useAuth();
    const { useSessions } = useTelemetryData();
    const exportFunction = useRouteExportFunction();  // ✅ Usar función de exportar

    const sessionRouteCache = useRef<Map<string, {
        route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
        events: Array<{ id: string; lat: number; lng: number; type: string; severity: string; timestamp: Date }>;
        session: any;
        stats: any;
    }>>(new Map());

    const [sessions, setSessions] = useState<Session[]>([]);
    const [selectedSession, setSelectedSession] = useState<Session | null>(null);
    const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');
    const [selectedSessionId, setSelectedSessionId] = useState<string>('');
    const [routeData, setRouteData] = useState<{
        route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
        events: Array<{ id: string; lat: number; lng: number; type: string; severity: string; timestamp: Date }>;
        session: any;
        stats: {
            validRoutePoints: number;
            validEvents: number;
            totalGpsPoints: number;
            totalEvents: number;
            skippedJumps?: number;
            maxDistanceBetweenPoints?: number;
        };
    } | null>(null);
    const [loadingRoute, setLoadingRoute] = useState(false);
    const [viewMode, setViewMode] = useState<'session' | 'day'>('session');
    const [selectedDay, setSelectedDay] = useState<string>('');
    const [calendarDate, setCalendarDate] = useState<Date | null>(null);
    const [dailySummaries, setDailySummaries] = useState<DailySummary[]>([]);
    const [dailyMissions, setDailyMissions] = useState<any[]>([]);
    const [loadingDailyReport, setLoadingDailyReport] = useState(false);
    const [dailyReportError, setDailyReportError] = useState<string | null>(null);

    // Estados para el ranking
    const [ranking, setRanking] = useState<any[]>([]);
    const [rankingMetric, setRankingMetric] = useState<'events' | 'distance' | 'duration' | 'speed'>('events');
    const [loadingRanking, setLoadingRanking] = useState(false);

    // Ocultar barra de filtros globales (no necesaria aquí)
    useEffect(() => {
        const filtersBar = document.querySelector('[data-global-filters-bar="true"]') as HTMLElement
            || document.querySelector('div[style*="position: fixed"][style*="height: 78px"]') as HTMLElement | null;
        const container = filtersBar?.parentElement;
        const contentWrapper = container?.querySelector('div[style*="padding-top: 128px"]') as HTMLElement | null;
        const previousDisplay = filtersBar?.style.display;
        if (filtersBar) {
            filtersBar.dataset.globalFiltersBar = 'true';
            filtersBar.dataset.previousDisplay = previousDisplay || '';
            filtersBar.style.display = 'none';
        }
        if (contentWrapper) {
            contentWrapper.dataset.previousPaddingTop = contentWrapper.style.paddingTop || '';
            contentWrapper.dataset.previousMinHeight = contentWrapper.style.minHeight || '';
            contentWrapper.style.paddingTop = '24px';
            contentWrapper.style.minHeight = 'calc(100vh - 24px)';
        }
        return () => {
            if (filtersBar) {
                filtersBar.style.display = filtersBar.dataset.previousDisplay || '';
                delete filtersBar.dataset.previousDisplay;
            }
            if (contentWrapper) {
                contentWrapper.style.paddingTop = contentWrapper.dataset.previousPaddingTop || '';
                contentWrapper.style.minHeight = contentWrapper.dataset.previousMinHeight || '';
                delete contentWrapper.dataset.previousPaddingTop;
                delete contentWrapper.dataset.previousMinHeight;
            }
        };
    }, []);

    // Obtener sesiones reales
    const { data: sessionsData, isLoading: sessionsLoading } = useSessions({
        vehicleId: selectedVehicleId || undefined,
        limit: 500
    });

    const sessionDaysByVehicle = useMemo(() => {
        const map = new Map<string, Set<string>>();
        sessions.forEach((session) => {
            if (!session.dateKey) {
                return;
            }

            if (!map.has(session.vehicleId)) {
                map.set(session.vehicleId, new Set());
            }

            map.get(session.vehicleId)!.add(session.dateKey);
        });

        return map;
    }, [sessions]);

    const highlightedDaySet = useMemo(() => {
        if (selectedVehicleId && sessionDaysByVehicle.has(selectedVehicleId)) {
            return sessionDaysByVehicle.get(selectedVehicleId)!;
        }
        return new Set<string>();
    }, [selectedVehicleId, sessionDaysByVehicle]);

    const renderCalendarDay = useCallback(
        (day: Date, _value: Date | null, pickersDayProps: PickersDayProps<Date>) => {
            const dateKey = format(day, 'yyyy-MM-dd');
            const hasSessions = highlightedDaySet.has(dateKey);
            const isSelected = pickersDayProps.selected;

            return (
                <PickersDay
                    {...pickersDayProps}
                    disableMargin
                    sx={{
                        borderRadius: '8px',
                        ...(hasSessions && !isSelected
                            ? {
                                bgcolor: '#1D4ED8',
                                color: '#FFFFFF',
                                border: '1px solid #1E40AF',
                                fontWeight: 700,
                                '&:hover, &:focus': { bgcolor: '#1E40AF' }
                            }
                            : {}),
                        ...(hasSessions && isSelected
                            ? {
                                bgcolor: '#1E3A8A',
                                color: '#FFFFFF',
                                fontWeight: 700
                            }
                            : {})
                    }}
                />
            );
        },
        [highlightedDaySet]
    );

    const handleCalendarChange = useCallback(
        (value: Date | null) => {
            if (!value) {
                setCalendarDate(null);
                return;
            }

            const dateKey = format(value, 'yyyy-MM-dd');
            setCalendarDate(value);
            setViewMode('day');
            setSelectedDay(dateKey);
            setSelectedSessionId('');

            if (!selectedVehicleId) {
                const sessionForDay = sessions.find((session) => session.dateKey === dateKey);
                if (sessionForDay) {
                    setSelectedVehicleId(sessionForDay.vehicleId);
                }
            }
        },
        [selectedVehicleId, sessions, setSelectedSessionId]
    );

    // Cargar ranking de sesiones
    const loadRanking = useCallback(async () => {
        try {
            setLoadingRanking(true);
            logger.info('Cargando ranking de sesiones');

            const params = new URLSearchParams({
                organizationId: getOrganizationId(user?.organizationId),
                metric: rankingMetric,
                limit: '10'
            });

            if (selectedVehicleId) {
                params.append('vehicleIds', selectedVehicleId);
            }

            const response = await apiService.get<{ ranking: any[]; total: number }>(
                `${SESSION_ENDPOINTS.RANKING}?${params.toString()}`
            );

            if (response.success && response.data) {
                setRanking(response.data.ranking || []);
                logger.info(`Ranking cargado: ${response.data.ranking?.length || 0} sesiones`);
            }

        } catch (err) {
            logger.error('Error cargando ranking de sesiones:', err);
        } finally {
            setLoadingRanking(false);
        }
    }, [rankingMetric, selectedVehicleId]);

    useEffect(() => {
        loadRanking();
    }, [loadRanking]);

    // Procesar datos de sesiones
    useEffect(() => {
        if (!sessionsData || !Array.isArray(sessionsData)) {
            setSessions([]);
            setDailySummaries([]);
            return;
        }

        const processedSessions: Session[] = sessionsData.map((session: any) => {
            const startTimeRaw = session.startTime || session.startedAt;
            const endTimeRaw = session.endTime || session.endedAt;
            const startDateIso = startTimeRaw ? new Date(startTimeRaw).toISOString() : '';
            const endDateIso = endTimeRaw ? new Date(endTimeRaw).toISOString() : '';
            const dateKey = startDateIso ? startDateIso.split('T')[0] : '';
            const durationSeconds = typeof session.duration === 'number'
                ? session.duration
                : typeof session.durationSeconds === 'number'
                    ? session.durationSeconds
                    : typeof session.durationInSeconds === 'number'
                        ? session.durationInSeconds
                        : 0;
            const duration = session.durationString || formatDuration(durationSeconds);
            const distanceKm = parseFloat(session.distance) || parseFloat(session.summary?.km) || 0;
            const eventsArray: any[] = Array.isArray(session.events) ? session.events : [];

            return {
                id: session.id,
                vehicleId: session.vehicleId,
                vehicleName: session.vehicleName || session.vehicle?.name || `Vehículo ${session.vehicleId}`,
                startTime: startTimeRaw ? new Date(startTimeRaw).toLocaleString() : 'N/A',
                endTime: endTimeRaw ? new Date(endTimeRaw).toLocaleString() : 'N/A',
                startDateIso,
                endDateIso,
                dateKey,
                duration,
                durationSeconds,
                distance: distanceKm,
                status: getSessionStatus(session),
                route: session.route || [],
                events: eventsArray,
                avgSpeed: parseFloat(session.avgSpeed) || parseFloat(session.summary?.avgSpeed) || 0,
                maxSpeed: parseFloat(session.maxSpeed) || parseFloat(session.summary?.maxSpeed) || 0
            };
        });

        setSessions(processedSessions);

        const dailySummaryMap = new Map<string, DailySummaryAccumulator>();

        processedSessions.forEach((session) => {
            if (!session.dateKey) {
                return;
            }

            const summaryKey = `${session.vehicleId}_${session.dateKey}`;
            if (!dailySummaryMap.has(summaryKey)) {
                dailySummaryMap.set(summaryKey, {
                    vehicleId: session.vehicleId,
                    vehicleName: session.vehicleName,
                    date: session.dateKey,
                    displayDate: new Date(`${session.dateKey}T00:00:00`).toLocaleDateString('es-ES'),
                    sessionIds: [],
                    totalDistanceKm: 0,
                    totalDurationSeconds: 0,
                    totalEvents: 0,
                    severity: {
                        grave: 0,
                        moderada: 0,
                        leve: 0
                    },
                    avgSpeedSum: 0,
                    maxSpeed: 0
                });
            }

            const summary = dailySummaryMap.get(summaryKey);
            if (!summary) {
                return;
            }

            summary.sessionIds.push(session.id);
            summary.totalDistanceKm += session.distance;
            summary.totalDurationSeconds += session.durationSeconds;
            summary.totalEvents += session.events.length;
            summary.avgSpeedSum += session.avgSpeed;
            summary.maxSpeed = Math.max(summary.maxSpeed, session.maxSpeed);

            session.events.forEach((event: any) => {
                const severityLower = (event.severity || '').toString().toLowerCase();
                if (severityLower === 'grave' || severityLower === 'high' || severityLower === 'critical') {
                    summary.severity.grave += 1;
                } else if (severityLower === 'moderada' || severityLower === 'medium') {
                    summary.severity.moderada += 1;
                } else {
                    summary.severity.leve += 1;
                }
            });
        });

        const summaries: DailySummary[] = Array.from(dailySummaryMap.values())
            .map((summary) => {
                const sessionCount = summary.sessionIds.length || 1;
                return {
                    vehicleId: summary.vehicleId,
                    vehicleName: summary.vehicleName,
                    date: summary.date,
                    displayDate: summary.displayDate,
                    sessionIds: summary.sessionIds,
                    totalDistanceKm: summary.totalDistanceKm,
                    totalDurationSeconds: summary.totalDurationSeconds,
                    totalEvents: summary.totalEvents,
                    severity: summary.severity,
                    avgSpeed: summary.avgSpeedSum / sessionCount,
                    maxSpeed: summary.maxSpeed
                };
            })
            .sort((a, b) => {
                if (a.date === b.date) {
                    return a.vehicleName.localeCompare(b.vehicleName);
                }
                return new Date(b.date).getTime() - new Date(a.date).getTime();
            });

        setDailySummaries(summaries);
    }, [sessionsData]);

    const formatDuration = (seconds: number): string => {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
    };

    const getSessionStatus = (session: any): 'completed' | 'active' | 'interrupted' => {
        if (session.status === 'completed') return 'completed';
        if (session.status === 'active') return 'active';
        return 'interrupted';
    };

    // Sincronizar selectedSession cuando cambie selectedSessionId
    useEffect(() => {
        if (viewMode !== 'session') {
            if (selectedSession) {
                setSelectedSession(null);
            }
            return;
        }

        if (selectedSessionId && sessions.length > 0) {
            const foundSession = sessions.find(s => s.id === selectedSessionId);
            if (foundSession && (!selectedSession || selectedSession.id !== foundSession.id)) {
                setSelectedSession(foundSession);
            }
        } else if (!selectedSessionId && selectedSession) {
            setSelectedSession(null);
        }
    }, [selectedSessionId, sessions, selectedSession, viewMode]);

    // Cargar datos de la ruta cuando cambie la sesión seleccionada
    useEffect(() => {
        if (viewMode !== 'session') {
            setRouteData(null);
            return;
        }

        const loadRouteData = async () => {
            if (!selectedSessionId) {
                setRouteData(null);
                return;
            }

            const cached = sessionRouteCache.current.get(selectedSessionId);
            if (cached) {
                const normalizedRoute = cached.route?.map((point: any) => ({
                    ...point,
                    sessionId: point.sessionId || selectedSessionId
                })) || [];
                setRouteData({
                    ...cached,
                    route: normalizedRoute,
                    session: {
                        ...(cached.session || {}),
                        id: cached.session?.id || selectedSessionId
                    }
                });
                return;
            }

            setLoadingRoute(true);
            logger.info('Cargando datos de ruta', { selectedSessionId });
            try {
                const data = await apiService.get<any>(`/api/session-route/${selectedSessionId}`);
                logger.info('Respuesta del endpoint session-route', { data });
                if (data.success && data.data) {
                    const routeDataResponse = data.data as {
                        route?: any[];
                        events?: any[];
                        session?: any;
                        stats?: any;
                    };

                    // Asegurar que los datos tienen la estructura correcta
                    const sessionIdentifier = routeDataResponse.session?.id || selectedSessionId;

                    const formattedData = {
                        route: (routeDataResponse.route || []).map((point: any) => ({
                            lat: point.lat,
                            lng: point.lng,
                            speed: point.speed || 0,
                            timestamp: point.timestamp ? new Date(point.timestamp) : new Date(),
                            sessionId: sessionIdentifier
                        })),
                        events: (routeDataResponse.events || []).map((event: any) => ({
                            id: event.id,
                            lat: event.lat,
                            lng: event.lng,
                            type: event.type,
                            severity: event.severity,
                            timestamp: event.timestamp ? new Date(event.timestamp) : new Date()
                        })),
                        session: {
                            ...(routeDataResponse.session || {}),
                            id: sessionIdentifier
                        },
                        stats: {
                            validRoutePoints: routeDataResponse.stats?.validRoutePoints || 0,
                            validEvents: routeDataResponse.stats?.validEvents || 0,
                            totalGpsPoints: routeDataResponse.stats?.totalGpsPoints || 0,
                            totalEvents: routeDataResponse.stats?.totalEvents || 0,
                            skippedJumps: routeDataResponse.stats?.skippedJumps,
                            maxDistanceBetweenPoints: routeDataResponse.stats?.maxDistanceBetweenPoints
                        }
                    };

                    if (selectedSession) {
                        formattedData.session = {
                            ...formattedData.session,
                            vehicleId: formattedData.session?.vehicleId || selectedSession.vehicleId,
                            vehicleName: formattedData.session?.vehicleName || selectedSession.vehicleName || `Vehículo ${selectedSession.vehicleId}`,
                        };
                    }

                    sessionRouteCache.current.set(selectedSessionId, formattedData);
                    setRouteData(formattedData);
                    logger.info('Datos de ruta cargados exitosamente', {
                        routePoints: formattedData.route.length,
                        events: formattedData.events.length,
                        stats: formattedData.stats
                    });
                } else {
                    logger.warn('Respuesta del endpoint sin datos válidos', { data });
                    setRouteData(null);
                }
            } catch (error) {
                logger.error('Error cargando datos de ruta', { error });
                setRouteData(null);
            } finally {
                setLoadingRoute(false);
            }
        };

        loadRouteData();
    }, [selectedSessionId, viewMode]);

    useEffect(() => {
        if (viewMode !== 'day') {
            return;
        }

        if (!selectedVehicleId) {
            setSelectedDay('');
            setRouteData(null);
            return;
        }

        const summariesForVehicle = dailySummaries.filter(summary => summary.vehicleId === selectedVehicleId);
        if (summariesForVehicle.length === 0) {
            setSelectedDay('');
            setRouteData(null);
            return;
        }

        if (!selectedDay || !summariesForVehicle.some(summary => summary.date === selectedDay)) {
            setSelectedDay(summariesForVehicle[0].date);
        }
    }, [viewMode, selectedVehicleId, dailySummaries, selectedDay]);

    useEffect(() => {
        if (viewMode !== 'day') {
            return;
        }

        if (!selectedVehicleId || !selectedDay) {
            setRouteData(null);
            return;
        }

        const sessionsForDay = sessions.filter(
            session => session.vehicleId === selectedVehicleId && session.dateKey === selectedDay
        );

        if (sessionsForDay.length === 0) {
            setRouteData(null);
            return;
        }

        let cancelled = false;

        const loadDailyRoute = async () => {
            setLoadingRoute(true);
            setRouteData(null);
            try {
                const aggregatedRoute: Array<{ lat: number; lng: number; speed: number; timestamp: Date; sessionId?: string }> = [];
                const aggregatedEvents: Array<{ id: string; lat: number; lng: number; type: string; severity: string; timestamp: Date }> = [];
                const aggregatedStats = {
                    validRoutePoints: 0,
                    validEvents: 0,
                    totalGpsPoints: 0,
                    totalEvents: 0,
                    skippedJumps: 0,
                    maxDistanceBetweenPoints: 0
                };

                for (const session of sessionsForDay) {
                    let sessionData = sessionRouteCache.current.get(session.id);
                    if (!sessionData) {
                        const response = await apiService.get<any>(`/api/session-route/${session.id}`);
                        if (!response.success || !response.data) {
                            continue;
                        }

                        const data = response.data as {
                            route?: any[];
                            events?: any[];
                            stats?: {
                                validRoutePoints?: number;
                                validEvents?: number;
                                totalGpsPoints?: number;
                                totalEvents?: number;
                                skippedJumps?: number;
                                maxDistanceBetweenPoints?: number;
                            };
                        };

                        sessionData = {
                            route: (data.route || []).map((point: any) => ({
                                lat: point.lat,
                                lng: point.lng,
                                speed: point.speed || 0,
                                timestamp: point.timestamp ? new Date(point.timestamp) : new Date(),
                                sessionId: session.id
                            })),
                            events: (data.events || []).map((event: any) => ({
                                id: event.id,
                                lat: event.lat,
                                lng: event.lng,
                                type: event.type,
                                severity: event.severity,
                                timestamp: event.timestamp ? new Date(event.timestamp) : new Date()
                            })),
                            session: {
                                ...(data.session || {}),
                                id: data.session?.id || session.id
                            },
                            stats: {
                                validRoutePoints: data.stats?.validRoutePoints || 0,
                                validEvents: data.stats?.validEvents || 0,
                                totalGpsPoints: data.stats?.totalGpsPoints || (data.route?.length || 0),
                                totalEvents: data.stats?.totalEvents || (data.events?.length || 0),
                                skippedJumps: data.stats?.skippedJumps || 0,
                                maxDistanceBetweenPoints: data.stats?.maxDistanceBetweenPoints || 0
                            }
                        };

                        sessionRouteCache.current.set(session.id, sessionData);
                    }

                    const routePoints = sessionData.route.map((point: any) => ({
                        ...point,
                        sessionId: point.sessionId || session.id
                    }));
                    const events = sessionData.events;

                    aggregatedRoute.push(...routePoints);
                    aggregatedEvents.push(...events);

                    aggregatedStats.validRoutePoints += sessionData.stats?.validRoutePoints || routePoints.length;
                    aggregatedStats.validEvents += sessionData.stats?.validEvents || events.length;
                    aggregatedStats.totalGpsPoints += sessionData.stats?.totalGpsPoints || routePoints.length;
                    aggregatedStats.totalEvents += sessionData.stats?.totalEvents || events.length;
                    aggregatedStats.skippedJumps += sessionData.stats?.skippedJumps || 0;
                    aggregatedStats.maxDistanceBetweenPoints = Math.max(
                        aggregatedStats.maxDistanceBetweenPoints,
                        sessionData.stats?.maxDistanceBetweenPoints || 0
                    );

                    if (cancelled) {
                        return;
                    }
                }

                if (cancelled) {
                    return;
                }

                const summary = dailySummaries.find(
                    dailySummary => dailySummary.vehicleId === selectedVehicleId && dailySummary.date === selectedDay
                );

                setRouteData({
                    route: aggregatedRoute,
                    events: aggregatedEvents,
                    session: {
                        id: `day-${selectedVehicleId}-${selectedDay}`,
                        vehicleName: summary?.vehicleName || sessionsForDay[0].vehicleName,
                        vehicleId: selectedVehicleId,
                        startTime: new Date(`${selectedDay}T00:00:00`).toISOString(),
                        endTime: new Date(`${selectedDay}T23:59:59`).toISOString(),
                        sessionIds: sessionsForDay.map(session => session.id),
                        totalSessions: sessionsForDay.length,
                        date: selectedDay
                    },
                    stats: aggregatedStats
                });
            } catch (error) {
                logger.error('Error cargando ruta diaria', { error, selectedVehicleId, selectedDay });
                if (!cancelled) {
                    setRouteData(null);
                }
            } finally {
                if (!cancelled) {
                    setLoadingRoute(false);
                }
            }
        };

        loadDailyRoute();

        return () => {
            cancelled = true;
        };
    }, [viewMode, selectedVehicleId, selectedDay, sessions, dailySummaries, loadingRoute]);

    const dailyRanking = useMemo(() => {
        if (dailySummaries.length === 0) {
            return [];
        }

        const sortedSummaries = [...dailySummaries].sort((a, b) => {
            if (rankingMetric === 'events') {
                return b.totalEvents - a.totalEvents;
            }
            if (rankingMetric === 'distance') {
                return b.totalDistanceKm - a.totalDistanceKm;
            }
            if (rankingMetric === 'duration') {
                return b.totalDurationSeconds - a.totalDurationSeconds;
            }
            return b.avgSpeed - a.avgSpeed;
        });

        return sortedSummaries.map((summary, index) => ({
            rank: index + 1,
            sessionId: `day-${summary.vehicleId}-${summary.date}`,
            vehicleId: summary.vehicleId,
            vehicleName: summary.vehicleName,
            startTime: new Date(`${summary.date}T00:00:00`).toISOString(),
            totalEvents: summary.totalEvents,
            distance: Number(summary.totalDistanceKm.toFixed(2)),
            duration: formatDuration(summary.totalDurationSeconds),
            avgSpeed: Number(summary.avgSpeed.toFixed(1)),
            grave: summary.severity.grave,
            moderada: summary.severity.moderada,
            leve: summary.severity.leve,
            isDaily: true,
            sessionDate: summary.date,
            sessionsCount: summary.sessionIds.length
        }));
    }, [dailySummaries, rankingMetric]);

    const currentDailySummary = viewMode === 'day' && selectedVehicleId && selectedDay
        ? dailySummaries.find(summary => summary.vehicleId === selectedVehicleId && summary.date === selectedDay)
        : undefined;

    const exportContext = viewMode === 'session'
        ? selectedSession
        : currentDailySummary
            ? {
                id: `day-${currentDailySummary.vehicleId}-${currentDailySummary.date}`,
                vehicleId: currentDailySummary.vehicleId,
                vehicleName: `${currentDailySummary.vehicleName} - ${currentDailySummary.displayDate}`,
                startTime: new Date(`${currentDailySummary.date}T00:00:00`).toISOString(),
                endTime: new Date(`${currentDailySummary.date}T23:59:59`).toISOString(),
                duration: formatDuration(currentDailySummary.totalDurationSeconds),
                distance: Number(currentDailySummary.totalDistanceKm.toFixed(2)),
                status: 'completed',
                events: [],
                avgSpeed: Number(currentDailySummary.avgSpeed.toFixed(1)),
                maxSpeed: currentDailySummary.maxSpeed
            }
            : null;

    const displayedRanking = viewMode === 'session' ? ranking : dailyRanking;
    const isRankingLoading = viewMode === 'session' ? loadingRanking : false;

    useEffect(() => {
        if (!selectedDay) {
            setCalendarDate(null);
            return;
        }

        const parsedDate = new Date(`${selectedDay}T00:00:00`);
        if (!Number.isNaN(parsedDate.getTime())) {
            setCalendarDate(parsedDate);
        }
    }, [selectedDay]);

    // Notificar cambios en los datos de la sesión al componente padre
    useEffect(() => {
        if (!routeData || !onSessionDataChange) {
            return;
        }

        if (viewMode === 'session' && selectedSession) {
            onSessionDataChange(selectedSession, routeData);
        }

        if (viewMode === 'day' && currentDailySummary) {
            onSessionDataChange(
                {
                    id: `day-${currentDailySummary.vehicleId}-${currentDailySummary.date}`,
                    vehicleId: currentDailySummary.vehicleId,
                    vehicleName: currentDailySummary.vehicleName,
                    startTime: new Date(`${currentDailySummary.date}T00:00:00`).toISOString(),
                    endTime: new Date(`${currentDailySummary.date}T23:59:59`).toISOString(),
                    duration: formatDuration(currentDailySummary.totalDurationSeconds),
                    distance: Number(currentDailySummary.totalDistanceKm.toFixed(2)),
                    status: 'completed',
                    events: [],
                    avgSpeed: Number(currentDailySummary.avgSpeed.toFixed(1)),
                    maxSpeed: currentDailySummary.maxSpeed
                },
                routeData
            );
        }
    }, [selectedSession, routeData, onSessionDataChange, viewMode, currentDailySummary]);

    useEffect(() => {
        if (viewMode !== 'day') {
            setDailyMissions([]);
            setDailyReportError(null);
            setLoadingDailyReport(false);
            return;
        }

        if (!selectedVehicleId || !selectedDay) {
            setDailyMissions([]);
            setDailyReportError(null);
            return;
        }

        let isActive = true;

        const fetchDailyReport = async () => {
            try {
                setLoadingDailyReport(true);
                setDailyReportError(null);
                const params = new URLSearchParams({
                    vehicleId: selectedVehicleId,
                    date: selectedDay
                });
                const response = await apiService.get<any>(`/api/sessions/daily-report?${params.toString()}`);
                if (!isActive) {
                    return;
                }

                if (response.success && response.data?.missions) {
                    setDailyMissions(response.data.missions);
                    logger.info('Reporte diario cargado', {
                        missions: response.data.missions.length,
                        vehicleId: selectedVehicleId,
                        day: selectedDay
                    });
                } else {
                    setDailyMissions([]);
                    setDailyReportError('No se pudo generar el informe diario.');
                    logger.warn('Reporte diario vacío o inválido', {
                        response,
                        vehicleId: selectedVehicleId,
                        day: selectedDay
                    });
                }
            } catch (error) {
                if (!isActive) {
                    return;
                }
                setDailyMissions([]);
                setDailyReportError('Error obteniendo el informe diario.');
                logger.error('Error obteniendo reporte diario', { error });
            } finally {
                if (isActive) {
                    setLoadingDailyReport(false);
                }
            }
        };

        fetchDailyReport();

        return () => {
            isActive = false;
        };
    }, [viewMode, selectedVehicleId, selectedDay]);

    const formatTime = (dateString: string) => {
        const dateObj = new Date(dateString);
        return dateObj.toLocaleTimeString('es-ES', {
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const formatSegmentType = (segmentType: string) => {
        switch (segmentType) {
            case 'departure':
                return 'Salida';
            case 'arrival':
                return 'Llegada a emergencia';
            case 'transfer':
                return 'Traslado a otra emergencia';
            case 'return':
                return 'Regreso al parque';
            case 'idle':
                return 'Parada';
            default:
                return 'Segmento';
        }
    };

    const formatAddress = (address?: string) => {
        if (!address) {
            return 'Ubicación desconocida';
        }
        return address;
    };

    const renderMission = (mission: any, index: number) => {
        const timeline: string[] = mission.timeline ?? [];
        const [headline, ...events] = timeline;

        return (
            <Box key={mission.sessionId || index} sx={{ mb: 3, p: 2, border: '1px solid #E2E8F0', borderRadius: 2, backgroundColor: '#F8FAFC' }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 0.5 }}>
                    Misión {index + 1} · {mission.vehicleName || mission.vehicleId}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                    {new Date(mission.startTime).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} - {new Date(mission.endTime).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })} · {formatDuration(mission.totalDurationSeconds)} · {(mission.totalDistanceMeters / 1000).toFixed(2)} km
                </Typography>

                {headline && (
                    <Typography variant="body2" sx={{ fontWeight: '600', mb: 1 }}>
                        {headline}
                    </Typography>
                )}

                {mission.notes && mission.notes.length > 0 && (
                    <Box sx={{ mb: 1.5, pl: 1, borderLeft: '3px solid #3B82F6' }}>
                        {mission.notes.map((note: string, idx: number) => (
                            <Typography key={idx} variant="body2" color="text.secondary">
                                • {note}
                            </Typography>
                        ))}
                    </Box>
                )}

                {events.length > 0 ? (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                        {events.map((line, idx) => (
                            <Typography key={idx} variant="body2" sx={{ color: '#1F2937' }}>
                                {line}
                            </Typography>
                        ))}
                    </Box>
                ) : (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        {mission.segments?.map((segment: any, segIndex: number) => (
                            <Box key={segIndex} sx={{ p: 1.5, borderRadius: 2, backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0' }}>
                                <Typography variant="body2" sx={{ fontWeight: 'bold' }}>
                                    {formatSegmentType(segment.type)} · {formatTime(segment.startTime)} - {formatTime(segment.endTime)} ({formatDuration(segment.durationSeconds)})
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                    Desde {formatAddress(segment.startLocation)} → {formatAddress(segment.endLocation)}
                                </Typography>
                            </Box>
                        ))}
                    </Box>
                )}
            </Box>
        );
    };


    if (sessionsLoading) {
        return (
            <Box sx={{ p: 3 }}>
                <LinearProgress />
                <Typography variant="body2" sx={{ mt: 2 }}>
                    Cargando sesiones...
                </Typography>
            </Box>
        );
    }

    return (
        <Box sx={{ p: 1, height: '100vh', display: 'flex', flexDirection: 'column' }} id="sesiones-tab-content">
            {/* Barra superior con selectores y botón exportar */}
            <Box sx={{ mb: 1, flexShrink: 0, display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <button
                        onClick={() => {
                            setViewMode('session');
                            if (!selectedSessionId && sessions.length > 0) {
                                setSelectedSessionId(sessions[0].id);
                            }
                        }}
                        className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${viewMode === 'session'
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                    >
                        Modo sesión
                    </button>
                    <button
                        onClick={() => {
                            setViewMode('day');
                            setSelectedSessionId('');
                        }}
                        className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${viewMode === 'day'
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                    >
                        Modo día completo
                    </button>
                </Box>
                <Box
                    sx={{
                        flex: 1,
                        '& .vehicle-session-selector-grid .MuiGrid-container': {
                            margin: 0,
                            width: 'auto',
                            display: 'flex',
                            flexWrap: { xs: 'wrap', md: 'nowrap' },
                            gap: 1,
                            alignItems: 'center'
                        },
                        '& .vehicle-session-selector-grid .MuiGrid-item': {
                            paddingTop: 0,
                            paddingBottom: 0,
                            paddingLeft: 0,
                            paddingRight: 0,
                            flex: { xs: '1 1 100%', md: '0 0 auto' },
                            minWidth: { xs: '100%', md: 220 }
                        },
                        '& .vehicle-session-selector-grid .MuiGrid-item .MuiFormControl-root': {
                            minWidth: { md: 220 },
                            '& .MuiInputBase-root': {
                                height: 40
                            }
                        }
                    }}
                >
                    <VehicleSessionSelector
                        selectedVehicleId={selectedVehicleId}
                        selectedSessionId={selectedSessionId}
                        onVehicleChange={setSelectedVehicleId}
                        onSessionChange={setSelectedSessionId}
                        showSessionSelector={viewMode === 'session'}
                        className="vehicle-session-selector-grid"
                    />
                </Box>
                {selectedVehicleId && (
                    <LocalizationProvider dateAdapter={AdapterDateFns}>
                        <Box
                            sx={{
                                flexShrink: 0,
                                border: '1px solid #E2E8F0',
                                borderRadius: 2,
                                bgcolor: '#FFFFFF',
                                p: 1,
                                maxWidth: { xs: '100%', md: 320 },
                                boxShadow: '0 2px 6px rgba(15, 23, 42, 0.08)'
                            }}
                        >
                            <Typography variant="caption" sx={{ display: 'block', fontWeight: 600, mb: 1 }}>
                                Selecciona un día
                            </Typography>
                            <DateCalendar
                                value={calendarDate}
                                onChange={handleCalendarChange}
                                disableFuture
                                renderDay={renderCalendarDay}
                                sx={{
                                    '& .MuiDayCalendar-header': { justifyContent: 'space-between' },
                                    '& .MuiPickersDay-root': {
                                        fontSize: '0.85rem',
                                        borderRadius: '8px'
                                    }
                                }}
                            />
                        </Box>
                    </LocalizationProvider>
                )}
                {/* Botón Exportar PDF */}
                {exportContext && routeData && (
                    <button
                        onClick={() => exportFunction(exportContext, routeData)}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
                    >
                        <DocumentArrowDownIcon className="h-5 w-5" />
                        Exportar Recorrido PDF
                    </button>
                )}
            </Box>

            {/* Grid: Mapa + Ranking */}
            <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 1 }}>
                {/* Mapa con ruta y eventos */}
                <Box sx={{ height: '100%' }}>
                    <Card sx={{ height: '100%', boxShadow: 1 }}>
                        <CardContent sx={{ height: '100%', p: 0 }}>
                            {(
                                (viewMode === 'session' && (selectedSession || (selectedSessionId && sessions.length > 0))) ||
                                (viewMode === 'day' && selectedVehicleId && selectedDay)
                            ) ? (
                                <Box sx={{ height: '100%', position: 'relative' }}>
                                    {/* Header con título */}
                                    <Box sx={{ p: 1, pb: 0.5 }}>
                                        <Typography variant="h6" sx={{ fontSize: '1rem' }}>
                                            {viewMode === 'session'
                                                ? `Ruta de ${selectedSession?.vehicleName || 'Sesión seleccionada'}`
                                                : `Resumen diario · ${currentDailySummary?.vehicleName || ''}`}
                                        </Typography>
                                    </Box>

                                    {/* Mapa real con datos GPS */}
                                    <Box sx={{ height: 'calc(100vh - 150px)', position: 'relative' }}>
                                        {loadingRoute ? (
                                            <Box sx={{
                                                height: '100%',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center'
                                            }}>
                                                <LinearProgress sx={{ width: '50%' }} />
                                                <Typography variant="body2" sx={{ ml: 2 }}>
                                                    {viewMode === 'session'
                                                        ? `Cargando ruta... Sesión: ${selectedSessionId}`
                                                        : `Cargando ruta diaria... ${currentDailySummary?.displayDate || selectedDay}`}
                                                </Typography>
                                            </Box>
                                        ) : routeData ? (
                                            <>
                                                <RouteMapComponent
                                                    key={`route-map-${viewMode}-${selectedSessionId || selectedDay || 'map'}`}
                                                    center={routeData.route.length > 0 && routeData.route[0] ?
                                                        [routeData.route[0].lat, routeData.route[0].lng] :
                                                        [40.4168, -3.7038]
                                                    }
                                                    zoom={13}
                                                    height="100%"
                                                    route={routeData.route}
                                                    events={routeData.events}
                                                    vehicleName={
                                                        viewMode === 'session'
                                                            ? routeData.session.vehicleName
                                                            : `${routeData.session.vehicleName} (${currentDailySummary?.displayDate || selectedDay})`
                                                    }
                                                />
                                            </>
                                        ) : (
                                            <Box sx={{
                                                height: '100%',
                                                bgcolor: 'grey.100',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                position: 'relative',
                                                overflow: 'hidden'
                                            }}>
                                                {/* Placeholder para el mapa */}
                                                <Box sx={{
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    alignItems: 'center',
                                                    gap: 2,
                                                    color: 'text.secondary'
                                                }}>
                                                    <Route sx={{ fontSize: 64 }} />
                                                    <Typography variant="h6">
                                                        No hay datos de ruta disponibles
                                                    </Typography>
                                                    <Typography variant="body2" textAlign="center">
                                                        Esta sesión no contiene datos GPS válidos<br />
                                                        para mostrar en el mapa
                                                    </Typography>
                                                </Box>
                                            </Box>
                                        )}
                                    </Box>

                                    {/* Información de estadísticas */}
                                    {routeData && (
                                        <Box sx={{
                                            position: 'absolute',
                                            top: 60,
                                            left: 16,
                                            bgcolor: 'rgba(255,255,255,0.95)',
                                            p: 1.5,
                                            borderRadius: 2,
                                            zIndex: 1000,
                                            maxWidth: '300px',
                                            fontSize: '0.875rem',
                                            boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
                                        }}>
                                            <Typography variant="subtitle2" gutterBottom sx={{ fontWeight: 'bold' }}>
                                                📊 Estadísticas de la Ruta
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary">
                                                📍 Puntos GPS válidos: {routeData.stats.validRoutePoints}
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary">
                                                ⚠️ Eventos: {routeData.stats.validEvents}
                                            </Typography>
                                            {viewMode === 'day' && currentDailySummary && (
                                                <>
                                                    <Typography variant="body2" color="text.secondary">
                                                        📆 Día: {currentDailySummary.displayDate}
                                                    </Typography>
                                                    <Typography variant="body2" color="text.secondary">
                                                        🚘 Sesiones incluidas: {currentDailySummary.sessionIds.length}
                                                    </Typography>
                                                    <Typography variant="body2" color="text.secondary">
                                                        📏 Distancia total: {currentDailySummary.totalDistanceKm.toFixed(1)} km
                                                    </Typography>
                                                    <Typography variant="body2" color="text.secondary">
                                                        ⏱️ Duración acumulada: {formatDuration(currentDailySummary.totalDurationSeconds)}
                                                    </Typography>
                                                </>
                                            )}
                                            {routeData.stats.skippedJumps !== undefined && routeData.stats.skippedJumps > 0 && (
                                                <Typography variant="body2" color="warning.main" sx={{ fontWeight: 'bold' }}>
                                                    🚫 Saltos GPS filtrados: {routeData.stats.skippedJumps}
                                                </Typography>
                                            )}
                                            {routeData.stats.maxDistanceBetweenPoints !== undefined && (
                                                <Typography variant="body2" color="text.secondary" sx={{ fontSize: '0.75rem' }}>
                                                    📏 Dist. máx: {routeData.stats.maxDistanceBetweenPoints}m
                                                </Typography>
                                            )}
                                            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                                                🚗 {routeData.session.vehicleName}
                                            </Typography>
                                            <Typography variant="body2" color="text.secondary">
                                                📅 {routeData.session.startTime ? new Date(routeData.session.startTime).toLocaleDateString() : '--'}
                                            </Typography>
                                            {(routeData.stats.skippedJumps ?? 0) > 0 && (
                                                <Typography variant="caption" color="text.secondary" sx={{
                                                    display: 'block',
                                                    mt: 1,
                                                    fontSize: '0.7rem',
                                                    fontStyle: 'italic'
                                                }}>
                                                    ℹ️ Los puntos GPS con saltos &gt;{routeData.stats.maxDistanceBetweenPoints || 0}m fueron filtrados para mostrar una ruta realista
                                                </Typography>
                                            )}
                                        </Box>
                                    )}
                                </Box>
                            ) : (
                                <Box sx={{
                                    height: '100%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexDirection: 'column',
                                    gap: 2,
                                    color: 'text.secondary'
                                }}>
                                    <Route sx={{ fontSize: 64 }} />
                                    <Typography variant="h6">
                                        {viewMode === 'session'
                                            ? (sessions.length > 0 ? 'Selecciona una sesión' : 'No hay sesiones disponibles')
                                            : 'Selecciona un vehículo y un día'}
                                    </Typography>
                                    <Typography variant="body2" textAlign="center">
                                        {viewMode === 'session'
                                            ? (sessions.length > 0
                                                ? 'Elige un vehículo y una sesión para ver la ruta en el mapa'
                                                : 'No se encontraron sesiones para mostrar en el mapa')
                                            : (selectedVehicleId
                                                ? 'No hay datos diarios disponibles para los filtros seleccionados'
                                                : 'Elige un vehículo para generar el resumen diario')}
                                    </Typography>
                                    {viewMode === 'session' && sessions.length > 0 && (
                                        <Typography variant="caption" color="text.secondary">
                                            {sessions.length} sesiones disponibles
                                        </Typography>
                                    )}
                                </Box>
                            )}
                        </CardContent>
                    </Card>
                </Box>

                {viewMode === 'day' && (
                    <Box sx={{ gridColumn: '1 / -1', mt: 1 }}>
                        <Card sx={{ boxShadow: 1 }}>
                            <CardContent sx={{ p: 2, maxHeight: '30vh', overflow: 'auto' }}>
                                <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 1 }}>
                                    Informe diario
                                </Typography>
                                {loadingDailyReport && (
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        <LinearProgress sx={{ flex: 1 }} />
                                        <Typography variant="body2">Generando reporte...</Typography>
                                    </Box>
                                )}
                                {dailyReportError && (
                                    <Typography variant="body2" color="error">
                                        {dailyReportError}
                                    </Typography>
                                )}
                                {!loadingDailyReport && !dailyReportError && dailyMissions.length === 0 && (
                                    <Typography variant="body2" color="text.secondary">
                                        No se encontraron misiones para este día.
                                    </Typography>
                                )}
                                {!loadingDailyReport && dailyMissions.length > 0 && (
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                                        {dailyMissions.map((mission, idx) => renderMission(mission, idx))}
                                    </Box>
                                )}
                            </CardContent>
                        </Card>
                    </Box>
                )}

                {/* Panel de Ranking */}
                <Box sx={{ height: '100%', overflow: 'auto' }}>
                    <Card sx={{ height: '100%', boxShadow: 1, display: 'flex', flexDirection: 'column' }}>
                        <CardContent sx={{ p: 2, flex: 1, overflow: 'auto' }}>
                            <Typography variant="h6" sx={{ mb: 2, fontSize: '1rem', fontWeight: 'bold' }}>
                                🏆 Ranking de {viewMode === 'session' ? 'Sesiones' : 'Días completos'}
                            </Typography>

                            {/* Selector de métrica */}
                            <Box sx={{ mb: 2 }}>
                                <Typography variant="caption" sx={{ display: 'block', mb: 1, color: 'text.secondary' }}>
                                    Ordenar por:
                                </Typography>
                                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                    {[
                                        { value: 'events', label: 'Eventos' },
                                        { value: 'distance', label: 'Distancia' },
                                        { value: 'duration', label: 'Duración' },
                                        { value: 'speed', label: 'Velocidad' }
                                    ].map((metric) => (
                                        <button
                                            key={metric.value}
                                            onClick={() => setRankingMetric(metric.value as any)}
                                            style={{
                                                padding: '4px 12px',
                                                borderRadius: '6px',
                                                fontSize: '0.75rem',
                                                fontWeight: 500,
                                                border: 'none',
                                                cursor: 'pointer',
                                                backgroundColor: rankingMetric === metric.value ? '#3B82F6' : '#F1F5F9',
                                                color: rankingMetric === metric.value ? 'white' : '#64748B',
                                                transition: 'all 0.2s'
                                            }}
                                        >
                                            {metric.label}
                                        </button>
                                    ))}
                                </Box>
                            </Box>

                            {/* Lista de ranking */}
                            {isRankingLoading ? (
                                <Box sx={{ display: 'flex', justifyContent: 'center', p: 3 }}>
                                    <LinearProgress sx={{ width: '100%' }} />
                                </Box>
                            ) : (
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                                    {displayedRanking.map((session: any) => {
                                        const isDaily = Boolean(session.isDaily);
                                        const isSelected = viewMode === 'session'
                                            ? selectedSessionId === session.sessionId
                                            : isDaily && session.sessionDate === selectedDay && session.vehicleId === selectedVehicleId;

                                        const distanceValue = typeof session.distance === 'number'
                                            ? session.distance.toFixed(2)
                                            : session.distance ?? '--';

                                        const avgSpeedValue = typeof session.avgSpeed === 'number'
                                            ? session.avgSpeed.toFixed(1)
                                            : session.avgSpeed ?? '--';

                                        return (
                                            <Box
                                                key={session.sessionId}
                                                onClick={() => {
                                                    setSelectedVehicleId(session.vehicleId);
                                                    if (isDaily) {
                                                        setViewMode('day');
                                                        setSelectedDay(session.sessionDate);
                                                        setSelectedSessionId('');
                                                    } else {
                                                        setViewMode('session');
                                                        setSelectedSessionId(session.sessionId);
                                                    }
                                                }}
                                                sx={{
                                                    border: '1px solid #E2E8F0',
                                                    borderRadius: '8px',
                                                    p: 1.5,
                                                    cursor: 'pointer',
                                                    transition: 'all 0.2s',
                                                    backgroundColor: isSelected ? '#EFF6FF' : 'white',
                                                    '&:hover': {
                                                        backgroundColor: '#F8FAFC',
                                                        boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                                                    }
                                                }}
                                            >
                                                <Box sx={{ display: 'flex', alignItems: 'start', gap: 1.5 }}>
                                                    {/* Ranking número */}
                                                    <Typography
                                                        sx={{
                                                            fontSize: '1.5rem',
                                                            fontWeight: 'bold',
                                                            color: session.rank === 1 ? '#EAB308' :
                                                                session.rank === 2 ? '#94A3B8' :
                                                                    session.rank === 3 ? '#D97706' :
                                                                        '#64748B',
                                                            minWidth: '30px'
                                                        }}
                                                    >
                                                        {session.rank}
                                                    </Typography>

                                                    {/* Info de la sesión */}
                                                    <Box sx={{ flex: 1 }}>
                                                        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', fontSize: '0.875rem' }}>
                                                            {session.vehicleName}
                                                        </Typography>

                                                        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
                                                            {session.startTime ? new Date(session.startTime).toLocaleDateString('es-ES') : '--'}
                                                        </Typography>

                                                        {/* Métricas */}
                                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'text.secondary' }}>
                                                            <span>{isDaily ? 'Eventos totales del día:' : 'Total eventos:'}</span>
                                                            <span style={{ fontWeight: 'bold', color: '#1E293B' }}>{session.totalEvents ?? 0}</span>
                                                        </Box>

                                                        {rankingMetric === 'distance' && (
                                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'text.secondary' }}>
                                                                <span>Distancia:</span>
                                                                <span style={{ fontWeight: 'bold', color: '#1E293B' }}>{distanceValue} km</span>
                                                            </Box>
                                                        )}

                                                        {rankingMetric === 'duration' && session.duration && (
                                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'text.secondary' }}>
                                                                <span>Duración:</span>
                                                                <span style={{ fontWeight: 'bold', color: '#1E293B' }}>{session.duration}</span>
                                                            </Box>
                                                        )}

                                                        {rankingMetric === 'speed' && (
                                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'text.secondary' }}>
                                                                <span>Vel. promedio:</span>
                                                                <span style={{ fontWeight: 'bold', color: '#1E293B' }}>{avgSpeedValue} km/h</span>
                                                            </Box>
                                                        )}

                                                        {/* Eventos por severidad */}
                                                        <Box sx={{ display: 'flex', gap: 0.5, mt: 1 }}>
                                                            {session.grave > 0 && (
                                                                <span style={{
                                                                    padding: '2px 6px',
                                                                    backgroundColor: '#FEE2E2',
                                                                    color: '#B91C1C',
                                                                    borderRadius: '4px',
                                                                    fontSize: '0.65rem'
                                                                }}>
                                                                    🔴 {session.grave}
                                                                </span>
                                                            )}
                                                            {session.moderada > 0 && (
                                                                <span style={{
                                                                    padding: '2px 6px',
                                                                    backgroundColor: '#FED7AA',
                                                                    color: '#C2410C',
                                                                    borderRadius: '4px',
                                                                    fontSize: '0.65rem'
                                                                }}>
                                                                    🟠 {session.moderada}
                                                                </span>
                                                            )}
                                                            {session.leve > 0 && (
                                                                <span style={{
                                                                    padding: '2px 6px',
                                                                    backgroundColor: '#FEF3C7',
                                                                    color: '#A16207',
                                                                    borderRadius: '4px',
                                                                    fontSize: '0.65rem'
                                                                }}>
                                                                    🟡 {session.leve}
                                                                </span>
                                                            )}
                                                        </Box>

                                                        {isDaily && (
                                                            <Box sx={{ mt: 1, fontSize: '0.7rem', color: '#64748B' }}>
                                                                <span>{session.sessionsCount} sesiones en el día</span>
                                                            </Box>
                                                        )}
                                                    </Box>
                                                </Box>
                                            </Box>
                                        );
                                    })}

                                    {displayedRanking.length === 0 && !isRankingLoading && (
                                        <Typography variant="body2" sx={{ textAlign: 'center', color: 'text.secondary', py: 3 }}>
                                            {viewMode === 'session'
                                                ? 'No hay sesiones disponibles'
                                                : 'No hay resúmenes diarios disponibles'}
                                        </Typography>
                                    )}
                                </Box>
                            )}
                        </CardContent>
                    </Card>
                </Box>
            </Box>
        </Box>
    );
};