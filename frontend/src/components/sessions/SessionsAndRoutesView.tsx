import { MapIcon } from '@heroicons/react/24/outline';
import {
    Route
} from '@mui/icons-material';
import {
    Box,
    LinearProgress,
    Typography,
    useTheme
} from '@mui/material';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SESSION_ENDPOINTS } from '../../config/api';
import { getOrganizationId } from '../../config/organization';
import { usePDFExportOptions } from '../../contexts/PDFExportOptionsContext';
import { useAuth } from '../../hooks/useAuth';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { usePDFExport } from '../../hooks/usePDFExport';
import { useTelemetryData } from '../../hooks/useTelemetryData';
import { apiService } from '../../services/api';
import { geocodingService } from '../../services/geocodingService';
import { logger } from '../../utils/logger';
import GlobalFiltersBar from '../filters/GlobalFiltersBar';
import RouteMapComponent from '../maps/RouteMapComponent';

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

// ✅ FASE 10.6: DailySummaryAccumulator eliminado - ya no se acumula nada en frontend

// Exportar función de exportación para uso desde el dashboard
export const useRouteExportFunction = () => {
    const { exportRouteReport, captureElementEnhanced } = usePDFExport();
    const { options: exportOptions } = usePDFExportOptions();

    return useCallback(async (selectedSession: any, routeData: any, viewMode?: 'session' | 'day', allSessions?: Session[]) => {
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

            // Si es modo día completo y se solicita mapa del día completo, capturar mapa más grande
            let fullDayMapImage: string | null = null;
            if (exportOptions?.includeFullDayMap) {
                try {
                    const fullDayMapElement = document.querySelector('.leaflet-container');
                    if (fullDayMapElement) {
                        const html2canvas = (await import('html2canvas')).default;
                        await new Promise(resolve => setTimeout(resolve, 2000)); // Esperar renderizado completo
                        const canvas = await html2canvas(fullDayMapElement as HTMLElement, {
                            scale: 3,
                            useCORS: true,
                            allowTaint: true,
                            backgroundColor: '#ffffff',
                            logging: false
                        });
                        fullDayMapImage = canvas.toDataURL('image/png');
                        logger.info('Mapa del día completo capturado exitosamente');
                    }
                } catch (error) {
                    logger.warn('Error capturando mapa del día completo', { error });
                }
            }

            // Preparar datos para el PDF con nombres reales y formato correcto
            // Si es modo día completo, usar los datos del día completo
            const isDailyMode = viewMode === 'day' && exportOptions?.includeFullDayMap;

            const exportData = {
                sessionId: selectedSession.id || `day-${selectedSession.vehicleId || 'unknown'}`,
                vehicleName: selectedSession.vehicleName || `Vehículo ${selectedSession.vehicleId || 'Desconocido'}`,
                startTime: selectedSession.startTime || (isDailyMode && allSessions && allSessions.length > 0
                    ? allSessions[0].startTime
                    : new Date().toISOString()),
                endTime: selectedSession.endTime || (isDailyMode && allSessions && allSessions.length > 0
                    ? allSessions[allSessions.length - 1].endTime
                    : new Date().toISOString()),
                duration: selectedSession.duration || (isDailyMode && allSessions && allSessions.length > 0
                    ? allSessions.reduce((total, s) => total + (parseInt(s.duration?.split(':')[0]) || 0) * 3600 +
                        (parseInt(s.duration?.split(':')[1]) || 0) * 60 + (parseInt(s.duration?.split(':')[2]) || 0), 0)
                    : '00:00:00'),
                distance: selectedSession.distance || (isDailyMode && allSessions && allSessions.length > 0
                    ? allSessions.reduce((total, s) => total + (s.distance || 0), 0)
                    : routeData.route.reduce((total: number, point: any) => total + (point.distance || 0), 0)),
                avgSpeed: selectedSession.avgSpeed || (isDailyMode && allSessions && allSessions.length > 0
                    ? allSessions.reduce((total, s) => total + (s.avgSpeed || 0), 0) / allSessions.length
                    : 0),
                maxSpeed: selectedSession.maxSpeed || (isDailyMode && allSessions && allSessions.length > 0
                    ? Math.max(...allSessions.map(s => s.maxSpeed || 0))
                    : 0),
                route: routeData.route.map((point: any) => ({
                    lat: point.lat,
                    lng: point.lng,
                    speed: point.speed,
                    timestamp: new Date(point.timestamp)
                })),
                events: eventsWithLocations,
                stats: {
                    validRoutePoints: routeData.stats?.validRoutePoints || routeData.route?.length || 0,
                    validEvents: routeData.stats?.validEvents || routeData.events?.length || 0,
                    totalGpsPoints: routeData.stats?.totalGpsPoints || routeData.route?.length || 0,
                    totalEvents: routeData.stats?.totalEvents || routeData.events?.length || 0
                },
                mapImage: (exportOptions?.includeFullDayMap && fullDayMapImage) ? fullDayMapImage : (mapImage || undefined),
                // Si se solicita análisis de sesiones, incluir información adicional
                ...(exportOptions?.includeSessionAnalysis && allSessions ? {
                    dailyMode: true,
                    totalSessions: allSessions.length,
                    sessionAnalyses: allSessions.map((session: Session, index: number) => ({
                        sessionId: session.id,
                        sessionNumber: index + 1,
                        startTime: session.startTime,
                        endTime: session.endTime,
                        duration: session.duration,
                        distance: session.distance,
                        avgSpeed: session.avgSpeed,
                        maxSpeed: session.maxSpeed,
                        eventsCount: session.events?.length || 0
                    }))
                } : {})
            };

            await exportRouteReport(exportData);

            logger.info('Recorrido exportado exitosamente');
        } catch (error) {
            logger.error('Error exportando recorrido', { error });
        }
    }, [captureElementEnhanced, exportRouteReport, exportOptions]);
};

interface SessionsAndRoutesViewProps {
    onSessionDataChange?: (session: any, routeData: any) => void;
}

export const SessionsAndRoutesView: React.FC<SessionsAndRoutesViewProps> = ({ onSessionDataChange }) => {
    const theme = useTheme();
    const { user } = useAuth();
    const { useAllSessions } = useTelemetryData();
    const exportFunction = useRouteExportFunction();  // ✅ Usar función de exportar
    const { filters, updateFilters } = useGlobalFilters();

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
    const viewMode: 'day' = 'day'; // Siempre modo día completo
    const [selectedDay, setSelectedDay] = useState<string>('');
    const [calendarDate, setCalendarDate] = useState<Date | null>(null);
    const [dailySummaries, setDailySummaries] = useState<DailySummary[]>([]);
    const [dailyMissions, setDailyMissions] = useState<any[]>([]);
    const [loadingDailyReport, setLoadingDailyReport] = useState(false);
    const [dailyReportError, setDailyReportError] = useState<string | null>(null);
    const [generatingAllReports, setGeneratingAllReports] = useState(false);
    const [reportGenerationProgress, setReportGenerationProgress] = useState<{
        current: number;
        total: number;
        currentDate: string;
    } | null>(null);

    // Estados para el ranking
    const [ranking, setRanking] = useState<any[]>([]);
    const [rankingMetric, setRankingMetric] = useState<'events' | 'distance' | 'duration' | 'speed'>('events');
    const [loadingRanking, setLoadingRanking] = useState(false);

    // Sincronizar filtros globales con el estado local
    useEffect(() => {
        // Cuando cambia el vehículo en los filtros globales, actualizar selectedVehicleId
        if (filters.vehicles && filters.vehicles.length > 0) {
            const firstVehicleId = filters.vehicles[0];
            if (firstVehicleId !== selectedVehicleId) {
                setSelectedVehicleId(firstVehicleId);
            }
        }
    }, [filters.vehicles, selectedVehicleId]);

    useEffect(() => {
        // Cuando cambia la fecha inicio en los filtros globales, actualizar selectedDay
        if (filters.dateRange?.start) {
            const dateKey = filters.dateRange.start;
            if (dateKey !== selectedDay) {
                setSelectedDay(dateKey);
                setSelectedSessionId('');
            }
        }
    }, [filters.dateRange?.start, selectedDay]);

    // Obtener TODAS las sesiones reales sin filtros (para auditoría y transparencia total)
    // ✅ RESTAURADO: Cargar todas las sesiones del vehículo sin filtro de fecha
    // Esto permite que el calendario muestre todos los días disponibles y el filtrado se hace en frontend
    const { data: sessionsData, isLoading: sessionsLoading } = useAllSessions({
        vehicleId: selectedVehicleId || undefined,
        // No filtrar por fecha aquí - cargar todas las sesiones del vehículo
        // El filtrado por día se hace en el frontend usando dateKey o sessionIds del dailySummary
        from: undefined,
        to: undefined
    });

    // ✅ Log de depuración
    useEffect(() => {
        if (sessionsData) {
            logger.info('Sesiones cargadas', {
                total: sessionsData.length,
                selectedVehicleId,
                selectedDay,
                byDate: sessionsData.reduce((acc: Record<string, number>, s: any) => {
                    const dateKey = s.startTime ? new Date(s.startTime).toISOString().split('T')[0] : '';
                    if (dateKey) acc[dateKey] = (acc[dateKey] || 0) + 1;
                    return acc;
                }, {})
            });
        }
    }, [sessionsData, selectedVehicleId, selectedDay]);

    // Calendario eliminado - ahora se usa GlobalFiltersBar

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

        // ✅ FASE 10: Usar endpoint de resúmenes diarios del backend
        // Elimina todos los cálculos de agregación del frontend
        const loadDailySummaries = async () => {
            try {
                // ✅ CORRECCIÓN: Cargar resúmenes diarios para todas las sesiones del vehículo
                // No limitar por fecha aquí para que el calendario muestre todos los días disponibles
                // Si hay sesiones procesadas, usar su rango de fechas, sino cargar sin filtro de fecha
                let from: string | undefined = undefined;
                let to: string | undefined = undefined;

                if (processedSessions.length > 0) {
                    const firstSession = processedSessions[0];
                    const lastSession = processedSessions[processedSessions.length - 1];

                    from = firstSession?.startDateIso ? firstSession.startDateIso.split('T')[0] : undefined;
                    to = lastSession?.startDateIso ? lastSession.startDateIso.split('T')[0] : undefined;
                }

                logger.info('Cargando resúmenes diarios', {
                    vehicleId: selectedVehicleId,
                    from,
                    to,
                    processedSessionsCount: processedSessions.length
                });

                // Obtener resúmenes diarios del backend
                const { TelemetryAPI } = await import('../../api/telemetry-v2');
                const backendSummaries = await TelemetryAPI.getDailySummary({
                    from,
                    to,
                    vehicleId: selectedVehicleId || undefined
                });

                logger.info('Resúmenes diarios cargados', {
                    count: backendSummaries.length,
                    dates: backendSummaries.map(s => s.date)
                });

                // Convertir a formato DailySummary
                const summaries: DailySummary[] = backendSummaries.map(summary => ({
                    vehicleId: summary.vehicleId,
                    vehicleName: summary.vehicleName,
                    date: summary.date,
                    displayDate: new Date(`${summary.date}T00:00:00`).toLocaleDateString('es-ES'),
                    sessionIds: summary.sessionIds,
                    totalDistanceKm: summary.totalDistanceKm, // ✅ Del backend
                    totalDurationSeconds: summary.totalDurationSeconds, // ✅ Del backend
                    totalEvents: summary.totalEvents, // ✅ Del backend
                    severity: summary.severity, // ✅ Del backend
                    avgSpeed: summary.avgSpeed, // ✅ Calculado correctamente en backend: distancia total / tiempo total
                    maxSpeed: summary.maxSpeed // ✅ Del backend
                })).sort((a, b) => {
                    if (a.date === b.date) {
                        return a.vehicleName.localeCompare(b.vehicleName);
                    }
                    return new Date(b.date).getTime() - new Date(a.date).getTime();
                });

                setDailySummaries(summaries);
            } catch (error) {
                // ✅ FASE 10.6: Fallback eliminado completamente
                // Si el backend falla, no calculamos nada en el frontend
                logger.error('Error cargando resúmenes diarios del backend', { error });
                setDailySummaries([]); // Mostrar lista vacía en lugar de calcular
            }
        };

        loadDailySummaries();
    }, [sessionsData, selectedVehicleId]);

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

    // Siempre modo día completo - no necesitamos sincronizar sesiones individuales

    useEffect(() => {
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
    }, [selectedVehicleId, dailySummaries, selectedDay]);

    useEffect(() => {
        if (!selectedVehicleId || !selectedDay) {
            setRouteData(null);
            return;
        }

        // ✅ CORRECCIÓN: Intentar usar sessionIds del dailySummary primero, luego fallback a dateKey
        const summary = dailySummaries.find(
            dailySummary => dailySummary.vehicleId === selectedVehicleId && dailySummary.date === selectedDay
        );

        let sessionsForDay: Session[] = [];

        // Intentar usar sessionIds del resumen diario si está disponible
        if (summary && summary.sessionIds && summary.sessionIds.length > 0) {
            logger.info('Usando sessionIds del resumen diario', {
                date: summary.date,
                sessionIds: summary.sessionIds.length,
                sessionIdsList: summary.sessionIds.slice(0, 5), // Solo primeros 5 para log
                allSessionIds: summary.sessionIds // ✅ Log completo para diagnóstico
            });

            // ✅ Log detallado de todas las sesiones disponibles
            logger.info('Sesiones disponibles para comparar', {
                totalSessions: sessions.length,
                sessionsForVehicle: sessions.filter(s => s.vehicleId === selectedVehicleId).length,
                availableSessionIds: sessions.filter(s => s.vehicleId === selectedVehicleId).map(s => s.id).slice(0, 10),
                summarySessionIds: summary.sessionIds
            });

            sessionsForDay = sessions.filter(session =>
                summary.sessionIds.includes(session.id) && session.vehicleId === selectedVehicleId
            );

            logger.info('Sesiones encontradas usando sessionIds del resumen', {
                sessionIdsFromSummary: summary.sessionIds.length,
                sessionsFound: sessionsForDay.length,
                foundIds: sessionsForDay.map(s => s.id).slice(0, 5),
                missingIds: summary.sessionIds.filter(id => !sessionsForDay.find(s => s.id === id)).slice(0, 10), // ✅ Mostrar más IDs faltantes
                // ✅ Comparación detallada
                comparison: summary.sessionIds.map(summaryId => ({
                    summaryId,
                    found: sessions.some(s => s.id === summaryId && s.vehicleId === selectedVehicleId),
                    sessionExists: sessions.some(s => s.id === summaryId),
                    vehicleMatches: sessions.filter(s => s.id === summaryId).map(s => s.vehicleId)
                })).slice(0, 5)
            });

            // ✅ Si no se encontraron sesiones con sessionIds, hacer fallback a dateKey
            if (sessionsForDay.length === 0) {
                logger.warn('⚠️ No se encontraron sesiones con sessionIds, usando fallback a dateKey', {
                    sessionIdsFromSummary: summary.sessionIds.length,
                    totalSessions: sessions.length,
                    sessionsForVehicle: sessions.filter(s => s.vehicleId === selectedVehicleId).length,
                    selectedDay,
                    // ✅ Log de ejemplo de IDs para comparar formato
                    exampleSummaryId: summary.sessionIds[0],
                    exampleSessionId: sessions.find(s => s.vehicleId === selectedVehicleId)?.id,
                    idsMatchFormat: summary.sessionIds.length > 0 && sessions.length > 0
                        ? summary.sessionIds[0] === sessions.find(s => s.vehicleId === selectedVehicleId)?.id
                        : false
                });

                sessionsForDay = sessions.filter(session => {
                    const matchesVehicle = session.vehicleId === selectedVehicleId;
                    const matchesDate = session.dateKey === selectedDay;
                    return matchesVehicle && matchesDate;
                });

                logger.info('✅ Fallback a dateKey completado', {
                    sessionsFound: sessionsForDay.length,
                    sessionIds: sessionsForDay.map(s => s.id)
                });
            }
        } else {
            // ✅ Fallback: Filtrar por dateKey si no hay resumen diario
            logger.info('No hay resumen diario disponible, usando filtro por dateKey', {
                selectedDay,
                selectedVehicleId,
                hasSummary: !!summary,
                dailySummariesCount: dailySummaries.length,
                dailySummariesDates: dailySummaries.map(s => s.date)
            });

            sessionsForDay = sessions.filter(session => {
                const matchesVehicle = session.vehicleId === selectedVehicleId;
                const matchesDate = session.dateKey === selectedDay;

                if (matchesVehicle && !matchesDate) {
                    logger.debug('Sesión con dateKey diferente', {
                        sessionId: session.id,
                        sessionDateKey: session.dateKey,
                        selectedDay,
                        vehicleId: session.vehicleId === selectedVehicleId
                    });
                }

                return matchesVehicle && matchesDate;
            });
        }

        logger.info('Filtrando sesiones por día', {
            selectedDay,
            selectedVehicleId,
            totalSessions: sessions.length,
            sessionsForVehicle: sessions.filter(s => s.vehicleId === selectedVehicleId).length,
            sessionsForDay: sessionsForDay.length,
            hasSummary: !!summary,
            sessionIds: sessionsForDay.map(s => s.id)
        });

        // ✅ CORRECCIÓN CRÍTICA: Si no se encontraron sesiones pero hay sessionIds en el resumen, usar esos IDs directamente
        if (sessionsForDay.length === 0 && summary && summary.sessionIds && summary.sessionIds.length > 0) {
            // ✅ Cambiado a debug para reducir ruido en consola - el fallback funciona correctamente
            logger.debug('No se encontraron sesiones en el array, pero hay sessionIds en el resumen. Usando sessionIds directamente', {
                selectedDay,
                selectedVehicleId,
                summarySessionIds: summary.sessionIds,
                totalSessions: sessions.length
            });

            // Crear sesiones "virtuales" solo con el ID para poder cargar las rutas
            sessionsForDay = summary.sessionIds.map(sessionId => ({
                id: sessionId,
                vehicleId: selectedVehicleId,
                vehicleName: summary.vehicleName || 'Vehículo',
                startTime: '',
                endTime: '',
                startDateIso: `${selectedDay}T00:00:00`,
                endDateIso: `${selectedDay}T23:59:59`,
                dateKey: selectedDay,
                duration: '0:00',
                durationSeconds: 0,
                distance: 0,
                status: 'completed' as const,
                route: [],
                events: [],
                avgSpeed: 0,
                maxSpeed: 0
            }));

            logger.info('✅ Sesiones virtuales creadas desde sessionIds del resumen', {
                sessionsCreated: sessionsForDay.length,
                sessionIds: sessionsForDay.map(s => s.id)
            });
        } else if (sessionsForDay.length === 0) {
            logger.warn('No se encontraron sesiones para el día seleccionado', {
                selectedDay,
                selectedVehicleId,
                hasSummary: !!summary,
                summarySessionIds: summary?.sessionIds || [],
                availableSessions: sessions.filter(s => s.vehicleId === selectedVehicleId).map(s => ({
                    id: s.id,
                    dateKey: s.dateKey,
                    vehicleId: s.vehicleId
                }))
            });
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

                logger.info('Cargando rutas diarias', {
                    selectedDay,
                    selectedVehicleId,
                    sessionsForDay: sessionsForDay.length,
                    sessionIds: sessionsForDay.map(s => s.id)
                });

                for (const session of sessionsForDay) {
                    let sessionData = sessionRouteCache.current.get(session.id);
                    if (!sessionData) {
                        logger.info(`Cargando ruta para sesión ${session.id}`, { session });
                        const response = await apiService.get<any>(`/api/session-route/${session.id}`);
                        if (!response.success || !response.data) {
                            logger.warn(`No se pudo cargar ruta para sesión ${session.id}`, { response });
                            continue;
                        }

                        // ✅ Log de puntos GPS recibidos
                        const routePoints = response.data.route || [];
                        logger.info(`Ruta cargada para sesión ${session.id}`, {
                            routePoints: routePoints.length,
                            events: (response.data.events || []).length,
                            stats: response.data.stats
                        });

                        const data = response.data as {
                            route?: any[];
                            events?: any[];
                            session?: any;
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

                logger.info('✅ Ruta diaria cargada exitosamente', {
                    routePoints: aggregatedRoute.length,
                    events: aggregatedEvents.length,
                    sessionsCount: sessionsForDay.length,
                    stats: aggregatedStats
                });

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
    }, [viewMode, selectedVehicleId, selectedDay, sessions, dailySummaries]); // ✅ CORRECCIÓN: Remover loadingRoute de dependencias para evitar loops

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

    const currentDailySummary = selectedVehicleId && selectedDay
        ? dailySummaries.find(summary => summary.vehicleId === selectedVehicleId && summary.date === selectedDay)
        : undefined;

    const exportContext = currentDailySummary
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

    const displayedRanking = dailyRanking;
    const isRankingLoading = false;

    // Calendario eliminado - se usa GlobalFiltersBar

    // Notificar cambios en los datos de la sesión al componente padre
    useEffect(() => {
        if (!routeData || !onSessionDataChange) {
            return;
        }

        if (currentDailySummary) {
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
                // Timeout aumentado para informe diario (puede tardar más por geocodificación)
                const response = await apiService.get<any>(`/api/sessions/daily-report?${params.toString()}`, {
                    timeout: 120000 // 2 minutos
                });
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
            <Box
                key={mission.sessionId || index}
                sx={{
                    mb: 3,
                    p: 2,
                    border: `1px solid ${theme.palette.divider}`,
                    borderRadius: 2,
                    backgroundColor: theme.palette.background.default
                }}
            >
                <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 0.5 }}>
                    Trayecto {index + 1} · {mission.vehicleName || mission.vehicleId}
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
                    <Box sx={{ mb: 1.5, pl: 1, borderLeft: `3px solid ${theme.palette.primary.main}` }}>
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
                            <Typography key={idx} variant="body2" sx={{ color: theme.palette.text.primary }}>
                                {line}
                            </Typography>
                        ))}
                    </Box>
                ) : (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        {mission.segments?.map((segment: any, segIndex: number) => (
                            <Box
                                key={segIndex}
                                sx={{
                                    p: 1.5,
                                    borderRadius: 2,
                                    backgroundColor: theme.palette.background.paper,
                                    border: `1px solid ${theme.palette.divider}`
                                }}
                            >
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

    // Función para generar reportes del mes - filtrada por el mes seleccionado en los filtros
    const generateMonthlyReports = useCallback(async () => {
        if (generatingAllReports || !selectedVehicleId) return;

        setGeneratingAllReports(true);

        // Obtener rango de fechas desde filtros
        const fromDate = filters.dateRange?.start ? new Date(filters.dateRange.start) : null;
        const toDate = filters.dateRange?.end ? new Date(filters.dateRange.end) : null;

        // Obtener días únicos desde dailySummaries o desde sesiones, filtrados por mes
        let daysToProcess: Array<{ date: string; displayDate: string; vehicleName: string }> = [];

        let summariesForVehicle = dailySummaries
            .filter(s => s.vehicleId === selectedVehicleId)
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        // Filtrar por rango de fechas si está disponible
        if (fromDate && toDate) {
            summariesForVehicle = summariesForVehicle.filter(s => {
                const date = new Date(s.date);
                return date >= fromDate && date <= toDate;
            });
        }

        if (summariesForVehicle.length > 0) {
            // Usar dailySummaries si están disponibles
            daysToProcess = summariesForVehicle.map(s => ({
                date: s.date,
                displayDate: s.displayDate,
                vehicleName: s.vehicleName
            }));
        } else {
            // Fallback: obtener días únicos desde sesiones
            let sessionsForVehicle = sessions.filter(s => s.vehicleId === selectedVehicleId);

            // Filtrar por rango de fechas si está disponible
            if (fromDate && toDate) {
                sessionsForVehicle = sessionsForVehicle.filter(s => {
                    if (!s.dateKey) return false;
                    const date = new Date(`${s.dateKey}T00:00:00`);
                    return date >= fromDate && date <= toDate;
                });
            }

            const uniqueDates = new Set<string>();
            sessionsForVehicle.forEach(s => {
                if (s.dateKey) {
                    uniqueDates.add(s.dateKey);
                }
            });

            const vehicleName = sessionsForVehicle[0]?.vehicleName || 'Vehículo';
            daysToProcess = Array.from(uniqueDates)
                .sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
                .map(date => ({
                    date,
                    displayDate: new Date(`${date}T00:00:00`).toLocaleDateString('es-ES'),
                    vehicleName
                }));
        }

        if (daysToProcess.length === 0) {
            logger.warn('No hay días disponibles para generar reportes en el rango seleccionado');
            setGeneratingAllReports(false);
            return;
        }

        setReportGenerationProgress({
            current: 0,
            total: daysToProcess.length,
            currentDate: ''
        });

        try {
            for (let i = 0; i < daysToProcess.length; i++) {
                const dayInfo = daysToProcess[i];
                setReportGenerationProgress({
                    current: i + 1,
                    total: daysToProcess.length,
                    currentDate: dayInfo.displayDate
                });

                // Obtener sesiones del día
                const sessionsForDay = sessions.filter(s =>
                    s.vehicleId === selectedVehicleId && s.dateKey === dayInfo.date
                );

                if (sessionsForDay.length === 0) {
                    logger.warn(`No hay sesiones para el día ${dayInfo.date}`);
                    continue;
                }

                // Cargar datos de ruta para el día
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
                        try {
                            const response = await apiService.get<any>(`/api/session-route/${session.id}`);
                            if (!response.success || !response.data) {
                                logger.warn(`No se pudo cargar ruta para sesión ${session.id}`);
                                continue;
                            }

                            const data = response.data as {
                                route?: any[];
                                events?: any[];
                                session?: any;
                                stats?: any;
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
                        } catch (error) {
                            logger.error(`Error cargando ruta para sesión ${session.id}`, { error });
                            continue;
                        }
                    }

                    aggregatedRoute.push(...sessionData.route);
                    aggregatedEvents.push(...sessionData.events);
                    aggregatedStats.validRoutePoints += sessionData.stats?.validRoutePoints || 0;
                    aggregatedStats.validEvents += sessionData.stats?.validEvents || 0;
                    aggregatedStats.totalGpsPoints += sessionData.stats?.totalGpsPoints || 0;
                    aggregatedStats.totalEvents += sessionData.stats?.totalEvents || 0;
                    aggregatedStats.skippedJumps += sessionData.stats?.skippedJumps || 0;
                    aggregatedStats.maxDistanceBetweenPoints = Math.max(
                        aggregatedStats.maxDistanceBetweenPoints,
                        sessionData.stats?.maxDistanceBetweenPoints || 0
                    );
                }

                // Obtener resumen del día si está disponible, sino calcular desde sesiones
                const summary = summariesForVehicle.find(s => s.date === dayInfo.date);
                const totalDurationSeconds = summary?.totalDurationSeconds ||
                    sessionsForDay.reduce((sum, s) => sum + (s.durationSeconds || 0), 0);
                const totalDistanceKm = summary?.totalDistanceKm ||
                    sessionsForDay.reduce((sum, s) => sum + (s.distance || 0), 0);
                const totalEvents = summary?.totalEvents ||
                    sessionsForDay.reduce((sum, s) => sum + (s.events?.length || 0), 0);
                const severity = summary?.severity || { grave: 0, moderada: 0, leve: 0 };
                const avgSpeed = summary?.avgSpeed || (totalDistanceKm > 0 && totalDurationSeconds > 0
                    ? (totalDistanceKm / (totalDurationSeconds / 3600)) : 0);
                const maxSpeed = summary?.maxSpeed ||
                    Math.max(...sessionsForDay.map(s => s.maxSpeed || 0), 0);

                // Crear contexto de exportación para el día
                const dayExportContext = {
                    id: `day-${selectedVehicleId}-${dayInfo.date}`,
                    vehicleId: selectedVehicleId,
                    vehicleName: `${dayInfo.vehicleName} - ${dayInfo.displayDate}`,
                    startTime: new Date(`${dayInfo.date}T00:00:00`).toISOString(),
                    endTime: new Date(`${dayInfo.date}T23:59:59`).toISOString(),
                    duration: formatDuration(totalDurationSeconds),
                    distance: Number(totalDistanceKm.toFixed(2)),
                    events: totalEvents,
                    severity: severity,
                    avgSpeed: Number(avgSpeed.toFixed(1)),
                    maxSpeed: maxSpeed
                };

                const dayRouteData = {
                    route: aggregatedRoute,
                    events: aggregatedEvents,
                    session: {
                        id: `day-${selectedVehicleId}-${dayInfo.date}`,
                        vehicleName: dayInfo.vehicleName,
                        vehicleId: selectedVehicleId,
                        startTime: new Date(`${dayInfo.date}T00:00:00`).toISOString(),
                        endTime: new Date(`${dayInfo.date}T23:59:59`).toISOString(),
                        sessionIds: sessionsForDay.map(s => s.id),
                        totalSessions: sessionsForDay.length,
                        date: dayInfo.date
                    },
                    stats: aggregatedStats
                };

                // Generar PDF para el día
                try {
                    await exportFunction(dayExportContext, dayRouteData, 'day', sessionsForDay);
                } catch (error) {
                    logger.error(`Error generando PDF para el día ${dayInfo.date}`, { error });
                    // Continuar con el siguiente día aunque falle uno
                }

                // Pequeña pausa entre reportes para no sobrecargar
                await new Promise(resolve => setTimeout(resolve, 500));
            }

            logger.info('Todos los reportes del mes generados exitosamente');
        } catch (error) {
            logger.error('Error generando reportes del mes', { error });
        } finally {
            setGeneratingAllReports(false);
            setReportGenerationProgress(null);
        }
    }, [generatingAllReports, selectedVehicleId, filters.dateRange?.start, filters.dateRange?.end, dailySummaries, sessions, exportFunction, formatDuration]);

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
        <div className="space-y-6 p-6" id="sesiones-tab-content">
            {/* Barra de filtros unificada */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
                <GlobalFiltersBar
                    hideEndDate={true}
                    hidePresets={true}
                    hideParks={false}
                    hidePDFButton={false}
                    position="relative"
                    singleVehicle={true}
                    onGenerateMonthlyReports={generateMonthlyReports}
                    generatingAllReports={generatingAllReports}
                    reportGenerationProgress={reportGenerationProgress}
                    selectedVehicleId={selectedVehicleId}
                    dailySummaries={dailySummaries}
                    sessions={sessions}
                />
            </div>

            {/* Botones Exportar PDF - Movidos a GlobalFiltersBar */}

            {/* Grid: Mapa + Ranking */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Mapa con ruta y eventos */}
                <div className="lg:col-span-2">
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
                        <div className="flex items-center gap-2 mb-3">
                            <MapIcon className="h-5 w-5 text-slate-600" />
                            <h3 className="text-base font-semibold text-slate-800">
                                Resumen diario · {currentDailySummary?.vehicleName || ''}
                            </h3>
                        </div>

                        {selectedVehicleId && selectedDay ? (
                            <div className="relative">
                                {/* Mapa real con datos GPS */}
                                <div 
                                    className="h-[600px] rounded-xl border border-slate-300 overflow-hidden"
                                    style={{ position: 'relative' }}
                                >
                                    {loadingRoute ? (
                                        <div className="h-full flex items-center justify-center">
                                            <div className="flex items-center gap-2">
                                                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-500"></div>
                                                <span className="text-slate-600">Cargando ruta diaria... {currentDailySummary?.displayDate || selectedDay}</span>
                                            </div>
                                        </div>
                                    ) : routeData ? (
                                        <RouteMapComponent
                                            key={`route-map-day-${selectedDay || 'map'}`}
                                            center={routeData.route.length > 0 && routeData.route[0] ?
                                                [routeData.route[0].lat, routeData.route[0].lng] :
                                                [40.4168, -3.7038]
                                            }
                                            zoom={13}
                                            height="100%"
                                            route={routeData.route}
                                            events={routeData.events}
                                            vehicleName={`${currentDailySummary?.vehicleName || selectedSession?.vehicleName || 'Vehículo'} (${currentDailySummary?.displayDate || selectedDay})`}
                                        />
                                    ) : (
                                        <div className="h-full bg-slate-100 flex items-center justify-center">
                                            <div className="flex flex-col items-center gap-2 text-slate-600 p-3">
                                                <Box sx={{ fontSize: 64 }}>
                                                    <Route />
                                                </Box>
                                                <h6 className="text-lg font-semibold">No hay datos GPS para este día</h6>
                                                <p className="text-sm text-center">
                                                    No se encontraron puntos GPS válidos para el día seleccionado.<br />
                                                    {selectedVehicleId && (
                                                        <>Vehículo: {sessions.find(s => s.vehicleId === selectedVehicleId)?.vehicleName || selectedVehicleId}<br /></>
                                                    )}
                                                    {selectedDay && (
                                                        <>Fecha: {new Date(`${selectedDay}T00:00:00`).toLocaleDateString('es-ES')}<br /></>
                                                    )}
                                                    {sessions.filter(s => s.vehicleId === selectedVehicleId && s.dateKey === selectedDay).length > 0 && (
                                                        <>Sesiones encontradas: {sessions.filter(s => s.vehicleId === selectedVehicleId && s.dateKey === selectedDay).length}<br /></>
                                                    )}
                                                </p>
                                                {sessions.filter(s => s.vehicleId === selectedVehicleId && s.dateKey === selectedDay).length === 0 && (
                                                    <p className="text-xs text-orange-600 mt-1">
                                                        💡 Sugerencia: Verifica que el vehículo tenga sesiones registradas para esta fecha
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <div className="h-[600px] flex items-center justify-center flex-col gap-2 text-slate-600">
                                <Box sx={{ fontSize: 64 }}>
                                    <Route />
                                </Box>
                                <h6 className="text-lg font-semibold">Selecciona un vehículo y un día</h6>
                                <p className="text-sm text-center">
                                    {selectedVehicleId
                                        ? 'No hay datos diarios disponibles para los filtros seleccionados'
                                        : 'Elige un vehículo para generar el resumen diario'}
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Panel de Ranking */}
                <div className="lg:col-span-1">
                    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
                        <h3 className="text-base font-semibold text-slate-800 mb-3">
                            🏆 Ranking de Días completos
                        </h3>

                        {/* Selector de métrica */}
                        <div className="mb-4">
                            <p className="text-xs text-slate-600 mb-2">Ordenar por:</p>
                            <div className="flex gap-2 flex-wrap">
                                {[
                                    { value: 'events', label: 'Eventos' },
                                    { value: 'distance', label: 'Distancia' },
                                    { value: 'duration', label: 'Duración' },
                                    { value: 'speed', label: 'Velocidad' }
                                ].map((metric) => (
                                    <button
                                        key={metric.value}
                                        onClick={() => setRankingMetric(metric.value as any)}
                                        className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${rankingMetric === metric.value
                                            ? 'bg-blue-500 text-white'
                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                            }`}
                                    >
                                        {metric.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Lista de ranking */}
                        {isRankingLoading ? (
                            <div className="flex justify-center p-3">
                                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-500"></div>
                            </div>
                        ) : (
                            <div className="space-y-3 max-h-[600px] overflow-y-auto">
                                {displayedRanking.map((session: any) => {
                                    const isDaily = Boolean(session.isDaily);
                                    const isSelected = isDaily && session.sessionDate === selectedDay && session.vehicleId === selectedVehicleId;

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
                                                logger.info('Clic en sesión del ranking', {
                                                    sessionId: session.sessionId,
                                                    vehicleId: session.vehicleId,
                                                    sessionDate: session.sessionDate,
                                                    isDaily
                                                });
                                                
                                                // Actualizar estados locales
                                                setSelectedVehicleId(session.vehicleId);
                                                if (isDaily) {
                                                    setSelectedDay(session.sessionDate);
                                                    setSelectedSessionId('');
                                                    
                                                    // ✅ CORRECCIÓN: Actualizar filtros globales para que se reflejen en GlobalFiltersBar
                                                    updateFilters({
                                                        vehicles: [session.vehicleId],
                                                        dateRange: {
                                                            start: session.sessionDate,
                                                            end: session.sessionDate
                                                        }
                                                    });
                                                    
                                                    logger.info('Filtros globales actualizados', {
                                                        vehicleId: session.vehicleId,
                                                        date: session.sessionDate
                                                    });
                                                } else {
                                                    // Si no es diario, también actualizar filtros
                                                    updateFilters({
                                                        vehicles: [session.vehicleId]
                                                    });
                                                }
                                            }}
                                            sx={{
                                                border: `1px solid ${theme.palette.divider}`,
                                                borderRadius: 2,
                                                p: 1.5,
                                                cursor: 'pointer',
                                                transition: 'all 0.2s',
                                                backgroundColor: isSelected
                                                    ? `${theme.palette.primary.main}14`
                                                    : theme.palette.background.paper,
                                                '&:hover': {
                                                    backgroundColor: theme.palette.action.hover,
                                                    boxShadow: theme.shadows[2]
                                                }
                                            }}
                                        >
                                            <Box sx={{ display: 'flex', alignItems: 'start', gap: 1.5 }}>
                                                {/* Ranking número */}
                                                <Typography
                                                    sx={{
                                                        fontSize: '1.5rem',
                                                        fontWeight: 'bold',
                                                        color: session.rank === 1
                                                            ? theme.palette.warning.main :
                                                            session.rank === 2
                                                                ? theme.palette.text.disabled :
                                                                session.rank === 3
                                                                    ? theme.palette.warning.dark :
                                                                    theme.palette.text.secondary,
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
                                                        <span style={{ fontWeight: 'bold', color: theme.palette.text.primary }}>{session.totalEvents ?? 0}</span>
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
                                                            <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded-lg text-xs font-medium">
                                                                🔴 {session.grave}
                                                            </span>
                                                        )}
                                                        {session.moderada > 0 && (
                                                            <span className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded-lg text-xs font-medium">
                                                                🟠 {session.moderada}
                                                            </span>
                                                        )}
                                                        {session.leve > 0 && (
                                                            <span className="px-2 py-0.5 bg-yellow-100 text-yellow-700 rounded-lg text-xs font-medium">
                                                                🟡 {session.leve}
                                                            </span>
                                                        )}
                                                    </Box>

                                                    {isDaily && (
                                                        <Box sx={{ mt: 1, fontSize: '0.7rem', color: theme.palette.text.secondary }}>
                                                            <span>{session.sessionsCount} sesiones en el día</span>
                                                        </Box>
                                                    )}
                                                </Box>
                                            </Box>
                                        </Box>
                                    );
                                })}

                                {displayedRanking.length === 0 && !isRankingLoading && (
                                    <p className="text-center text-slate-600 py-3 text-sm">
                                        No hay resúmenes diarios disponibles
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Reporte diario debajo del mapa y ranking */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
                <h3 className="text-base font-semibold text-slate-800 mb-3">
                    Informe diario
                </h3>
                {loadingDailyReport && (
                    <div className="flex items-center gap-2">
                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-500"></div>
                        <span className="text-slate-600">Generando reporte...</span>
                    </div>
                )}
                {dailyReportError && (
                    <p className="text-red-600 text-sm">{dailyReportError}</p>
                )}
                {!loadingDailyReport && !dailyReportError && dailyMissions.length === 0 && (
                    <p className="text-slate-600 text-sm">No se encontraron trayectos para este día.</p>
                )}
                {!loadingDailyReport && dailyMissions.length > 0 && (
                    <div className="space-y-4">
                        {dailyMissions.map((mission, idx) => renderMission(mission, idx))}

                        {/* Estadísticas de la Ruta al final del reporte */}
                        {routeData && (
                            <div className="mt-6 p-4 border border-slate-200 rounded-lg bg-slate-50">
                                <h4 className="text-base font-bold mb-3">📊 Estadísticas de la Ruta</h4>
                                <div className="space-y-2 text-sm">
                                    <p className="text-slate-600">📍 Puntos GPS válidos: {routeData.stats.validRoutePoints}</p>
                                    <p className="text-slate-600">⚠️ Eventos: {routeData.stats.validEvents}</p>
                                    {currentDailySummary && (
                                        <>
                                            <p className="text-slate-600">📆 Día: {currentDailySummary.displayDate}</p>
                                            <p className="text-slate-600">🚘 Sesiones incluidas: {currentDailySummary.sessionIds.length}</p>
                                            <p className="text-slate-600">📏 Distancia total: {currentDailySummary.totalDistanceKm.toFixed(1)} km</p>
                                            <p className="text-slate-600">⏱️ Duración acumulada: {formatDuration(currentDailySummary.totalDurationSeconds)}</p>
                                        </>
                                    )}
                                    {routeData.stats.skippedJumps !== undefined && routeData.stats.skippedJumps > 0 && (
                                        <p className="text-orange-600 font-bold">🚫 Saltos GPS filtrados: {routeData.stats.skippedJumps}</p>
                                    )}
                                    <p className="text-slate-600 mt-2">🚗 {routeData.session.vehicleName}</p>
                                    <p className="text-slate-600">📅 {routeData.session.startTime ? new Date(routeData.session.startTime).toLocaleDateString() : '--'}</p>
                                    {(routeData.stats.skippedJumps ?? 0) > 0 && (
                                        <p className="text-xs text-slate-500 mt-2 italic">
                                            ℹ️ Los puntos GPS con saltos &gt;{routeData.stats.maxDistanceBetweenPoints || 0}m fueron filtrados para mostrar una ruta realista
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
};