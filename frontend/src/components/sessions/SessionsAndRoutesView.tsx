import { MapIcon } from '@heroicons/react/24/outline';
import {
    Route
} from '@mui/icons-material';
import {
    Box,
    Button,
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
import EventsSummaryTab from './EventsSummaryTab';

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

                    // ✅ Capturar el mapa con mejor configuración para que se ajuste correctamente
                    const canvas = await html2canvas(mapElement as HTMLElement, {
                        scale: 2,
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
                        x: 0,
                        y: 0,
                        ignoreElements: (element) => {
                            // Ignorar elementos que pueden causar problemas
                            return element.classList.contains('leaflet-control') ||
                                element.classList.contains('leaflet-popup') ||
                                element.classList.contains('leaflet-zoom-animated');
                        },
                        onclone: (clonedDoc) => {
                            // Asegurar que el mapa clonado tenga el tamaño correcto
                            const clonedMap = clonedDoc.querySelector('.leaflet-container');
                            if (clonedMap) {
                                (clonedMap as HTMLElement).style.width = `${mapElement.clientWidth}px`;
                                (clonedMap as HTMLElement).style.height = `${mapElement.clientHeight}px`;
                            }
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

            // ✅ Formatear fechas correctamente (evitar problemas de zona horaria)
            const formatDateForExport = (dateStr: string | undefined, fallbackDate?: Date): string => {
                if (!dateStr) {
                    return fallbackDate ? fallbackDate.toISOString() : new Date().toISOString();
                }
                
                try {
                    // Si es formato YYYY-MM-DD, crear fecha en hora local
                    if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
                        const date = new Date(`${dateStr}T00:00:00`);
                        return date.toISOString();
                    }
                    
                    // Si ya es ISO, parsear y reformatear para evitar problemas UTC
                    const date = new Date(dateStr);
                    if (isNaN(date.getTime())) {
                        return fallbackDate ? fallbackDate.toISOString() : new Date().toISOString();
                    }
                    
                    return date.toISOString();
                } catch {
                    return fallbackDate ? fallbackDate.toISOString() : new Date().toISOString();
                }
            };
            
            const exportData = {
                sessionId: selectedSession.id || `day-${selectedSession.vehicleId || 'unknown'}`,
                vehicleName: selectedSession.vehicleName || `Vehículo ${selectedSession.vehicleId || 'Desconocido'}`,
                startTime: formatDateForExport(selectedSession.startTime, 
                    isDailyMode && allSessions && allSessions.length > 0
                        ? new Date(allSessions[0].startTime)
                        : undefined),
                endTime: formatDateForExport(selectedSession.endTime,
                    isDailyMode && allSessions && allSessions.length > 0
                        ? new Date(allSessions[allSessions.length - 1].endTime)
                        : undefined),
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
                // ✅ Filtrar velocidad máxima incorrecta (valores > 200 km/h son errores GPS)
                maxSpeed: (() => {
                    const rawMaxSpeed = selectedSession.maxSpeed || (isDailyMode && allSessions && allSessions.length > 0
                        ? Math.max(...allSessions.map(s => s.maxSpeed || 0))
                        : 0);
                    
                    // Si la velocidad máxima es > 200 km/h, calcular desde puntos GPS reales
                    if (rawMaxSpeed > 200 && routeData.route && routeData.route.length > 0) {
                        let realMaxSpeed = 0;
                        for (const point of routeData.route) {
                            if (point.speed && point.speed > 0 && point.speed < 200) {
                                realMaxSpeed = Math.max(realMaxSpeed, point.speed);
                            }
                        }
                        return realMaxSpeed > 0 ? realMaxSpeed : 0;
                    }
                    
                    return rawMaxSpeed > 0 && rawMaxSpeed < 200 ? rawMaxSpeed : 0;
                })(),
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

            logger.info('Llamando a exportRouteReport', {
                sessionId: exportData.sessionId,
                vehicleName: exportData.vehicleName,
                routePoints: exportData.route?.length || 0,
                eventsCount: exportData.events?.length || 0
            });

            await exportRouteReport(exportData);

            logger.info('Recorrido exportado exitosamente', { sessionId: exportData.sessionId });
        } catch (error) {
            logger.error('Error exportando recorrido', { 
                error: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? error.stack : undefined,
                sessionId: selectedSession?.id
            });
            // Re-lanzar el error para que se muestre al usuario
            throw error;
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
    const [eventsViewMode, setEventsViewMode] = useState<'map' | 'summary'>('map');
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
                                timestamp: event.timestamp ? new Date(event.timestamp) : new Date(),
                                // ✅ INCLUIR TODOS LOS VALORES DEL EVENTO
                                si: event.si,
                                roll: event.roll,
                                ay: event.ay,
                                ax: event.ax,
                                az: event.az,
                                gx: event.gx,
                                gy: event.gy,
                                gz: event.gz,
                                speed: event.speed,
                                rotativoState: event.rotativoState,
                                gpsTimeDiff: event.gpsTimeDiff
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

    // ✅ Log de depuración para verificar condiciones del botón
    useEffect(() => {
        console.log('🔍 Estado para botón PDF:', {
            selectedVehicleId,
            selectedDay,
            hasCurrentDailySummary: !!currentDailySummary,
            hasRouteData: !!routeData,
            dailySummariesCount: dailySummaries.length,
            routeDataPoints: routeData?.route?.length || 0,
            routeDataEvents: routeData?.events?.length || 0
        });
    }, [selectedVehicleId, selectedDay, currentDailySummary, routeData, dailySummaries.length]);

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
                
                logger.info('Solicitando reporte diario', {
                    vehicleId: selectedVehicleId,
                    date: selectedDay
                });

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
                    logger.info('Reporte diario cargado exitosamente', {
                        missions: response.data.missions.length,
                        vehicleId: selectedVehicleId,
                        day: selectedDay,
                        missionsWithTimeline: response.data.missions.filter((m: any) => m.timeline && m.timeline.length > 0).length
                    });
                } else {
                    setDailyMissions([]);
                    const errorMsg = response.error || 'No se pudo generar el informe diario.';
                    setDailyReportError(errorMsg);
                    logger.warn('Reporte diario vacío o inválido', {
                        response,
                        vehicleId: selectedVehicleId,
                        day: selectedDay,
                        hasData: !!response.data,
                        hasMissions: !!response.data?.missions,
                        missionsCount: response.data?.missions?.length || 0
                    });
                }
            } catch (error: any) {
                if (!isActive) {
                    return;
                }
                setDailyMissions([]);
                
                // Mejorar mensaje de error
                let errorMessage = 'Error obteniendo el informe diario.';
                if (error?.message) {
                    if (error.message.includes('timeout') || error.message.includes('Timeout')) {
                        errorMessage = 'El informe diario está tardando demasiado. Intenta de nuevo o verifica que haya datos para esta fecha.';
                    } else if (error.message.includes('Network') || error.message.includes('fetch')) {
                        errorMessage = 'Error de conexión. Verifica tu conexión a internet.';
                    } else {
                        errorMessage = `Error: ${error.message}`;
                    }
                }
                
                setDailyReportError(errorMessage);
                logger.error('Error obteniendo reporte diario', { 
                    error: error?.message || String(error),
                    stack: error?.stack,
                    vehicleId: selectedVehicleId,
                    day: selectedDay
                });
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
        if (generatingAllReports || !selectedVehicleId) {
            logger.warn('No se puede generar reportes mensuales', {
                generatingAllReports,
                selectedVehicleId
            });
            return;
        }

        logger.info('Iniciando generación de reportes mensuales', {
            selectedVehicleId,
            dateRange: filters.dateRange
        });

        setGeneratingAllReports(true);

        // Obtener rango de fechas desde filtros
        const fromDate = filters.dateRange?.start ? new Date(filters.dateRange.start) : null;
        const toDate = filters.dateRange?.end ? new Date(filters.dateRange.end) : null;
        
        logger.info('Rango de fechas para reportes mensuales', {
            fromDate: fromDate?.toISOString(),
            toDate: toDate?.toISOString()
        });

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
            logger.warn('No hay días disponibles para generar reportes en el rango seleccionado', {
                selectedVehicleId,
                fromDate: fromDate?.toISOString(),
                toDate: toDate?.toISOString(),
                dailySummariesCount: dailySummaries.length,
                summariesForVehicleCount: summariesForVehicle.length,
                sessionsCount: sessions.length
            });
            setGeneratingAllReports(false);
            return;
        }

        logger.info('Días a procesar para reportes mensuales', {
            daysCount: daysToProcess.length,
            firstDay: daysToProcess[0]?.date,
            lastDay: daysToProcess[daysToProcess.length - 1]?.date
        });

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

                // ✅ Obtener informe diario con narrativas antes de generar PDF
                let dailyMissionsForExport: any[] = [];
                try {
                    const reportParams = new URLSearchParams({
                        vehicleId: selectedVehicleId,
                        date: dayInfo.date
                    });
                    const reportResponse = await apiService.get<any>(`/api/sessions/daily-report?${reportParams.toString()}`, {
                        timeout: 120000 // 2 minutos para geocodificación
                    });
                    
                    if (reportResponse.success && reportResponse.data?.missions) {
                        dailyMissionsForExport = reportResponse.data.missions;
                        logger.info(`Informe diario obtenido para ${dayInfo.date}`, {
                            missionsCount: dailyMissionsForExport.length
                        });
                    } else {
                        logger.warn(`No se pudo obtener informe diario para ${dayInfo.date}, generando PDF sin narrativas`);
                    }
                } catch (error) {
                    logger.warn(`Error obteniendo informe diario para ${dayInfo.date}, continuando sin narrativas`, { error });
                    // Continuar sin narrativas si falla
                }

                // Generar PDF para el día (incluye narrativas si están disponibles)
                try {
                    // Agregar misiones del informe diario al contexto de exportación
                    const exportContextWithMissions = {
                        ...dayExportContext,
                        dailyMissions: dailyMissionsForExport
                    };
                    
                    await exportFunction(exportContextWithMissions, dayRouteData, 'day', sessionsForDay);
                    logger.info(`PDF generado exitosamente para ${dayInfo.date}`);
                } catch (error) {
                    logger.error(`Error generando PDF para el día ${dayInfo.date}`, { error });
                    // Continuar con el siguiente día aunque falle uno
                }

                // Pequeña pausa entre reportes para no sobrecargar
                await new Promise(resolve => setTimeout(resolve, 1000)); // Aumentar a 1 segundo para dar tiempo a geocodificación
            }

            logger.info('Todos los reportes del mes generados exitosamente', {
                totalDays: daysToProcess.length,
                vehicleId: selectedVehicleId
            });
        } catch (error: any) {
            logger.error('Error generando reportes del mes', { 
                error: error?.message || String(error),
                stack: error?.stack,
                vehicleId: selectedVehicleId,
                daysToProcess: daysToProcess.length
            });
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
        <div className="space-y-6" id="sesiones-tab-content" style={{ padding: '24px 0', backgroundColor: '#dbeafe' }}>
            {/* Barra de filtros unificada */}
            <div style={{ margin: '0 24px 24px 24px' }}>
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
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4" style={{ margin: '0 24px' }}>
                {/* Mapa con ruta y eventos */}
                <div className="lg:col-span-2">
                    <div className="rounded-xl shadow-sm border border-slate-200 p-4" style={{ backgroundColor: '#dbeafe' }}>
                        <div className="flex items-center gap-2 mb-3" style={{ backgroundColor: '#1e3a8a', padding: '12px', borderRadius: '8px' }}>
                            <MapIcon className="h-5 w-5 text-white" />
                            <h3 className="text-base font-semibold text-white">
                                Resumen diario · {currentDailySummary?.vehicleName || ''}
                            </h3>
                        </div>

                        {selectedVehicleId && selectedDay ? (
                            <div className="relative">
                                {/* Pestañas Mapa / Resumen */}
                                <div className="flex gap-2 mb-3">
                                    <button
                                        onClick={() => setEventsViewMode('map')}
                                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                                            eventsViewMode === 'map'
                                                ? 'bg-blue-600 text-white'
                                                : 'bg-white text-slate-700 border border-slate-300'
                                        }`}
                                    >
                                        🗺️ Mapa
                                    </button>
                                    <button
                                        onClick={() => setEventsViewMode('summary')}
                                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                                            eventsViewMode === 'summary'
                                                ? 'bg-blue-600 text-white'
                                                : 'bg-white text-slate-700 border border-slate-300'
                                        }`}
                                    >
                                        📊 Resumen por Clusters
                                    </button>
                                </div>

                                {/* Contenido según pestaña seleccionada */}
                                {eventsViewMode === 'map' ? (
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
                                        <div className="h-full flex items-center justify-center" style={{ backgroundColor: '#dbeafe' }}>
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
                                ) : (
                                    /* Vista de Resumen con Clustering */
                                    <div className="rounded-xl border border-slate-300 overflow-hidden" style={{ backgroundColor: '#dbeafe' }}>
                                        <EventsSummaryTab 
                                            sessionId={
                                                // ✅ Si hay vehículo y día seleccionado, usar formato day-{vehicleId}-{date} para sesiones virtuales
                                                selectedVehicleId && selectedDay 
                                                    ? `day-${selectedVehicleId}-${selectedDay}`
                                                    : routeData?.session?.id || 
                                                      sessions.find(s => s.vehicleId === selectedVehicleId && s.dateKey === selectedDay)?.id || 
                                                      null
                                            }
                                        />
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="h-[600px] flex items-center justify-center flex-col gap-2 text-slate-600" style={{ backgroundColor: '#dbeafe' }}>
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
                    <div className="rounded-xl shadow-sm border border-slate-200 p-4" style={{ backgroundColor: '#dbeafe' }}>
                        <h3 className="text-base font-semibold text-white mb-3" style={{ backgroundColor: '#1e3a8a', padding: '12px', borderRadius: '8px', marginBottom: '12px' }}>
                            🏆 Ranking de Días completos
                        </h3>

                        {/* Selector de métrica */}
                        <div className="mb-4" style={{ backgroundColor: '#dbeafe' }}>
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
                            <div className="flex justify-center p-3" style={{ backgroundColor: '#dbeafe' }}>
                                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blue-500"></div>
                            </div>
                        ) : (
                            <div className="space-y-3 max-h-[600px] overflow-y-auto" style={{ backgroundColor: '#dbeafe' }}>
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
                                                    : '#dbeafe',
                                                '&:hover': {
                                                    backgroundColor: '#bfdbfe',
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
            <div className="rounded-xl shadow-sm border border-slate-200 p-4" style={{ margin: '0 24px', backgroundColor: '#dbeafe' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <h3 className="text-base font-semibold text-white" style={{ backgroundColor: '#1e3a8a', padding: '12px', borderRadius: '8px', margin: 0 }}>
                        Informe diario
                    </h3>
                    {(() => {
                        const hasData = currentDailySummary && routeData;
                        if (!hasData) {
                            console.log('🔴 Botón PDF no visible - condiciones:', {
                                hasCurrentDailySummary: !!currentDailySummary,
                                hasRouteData: !!routeData,
                                currentDailySummary: currentDailySummary ? {
                                    vehicleId: currentDailySummary.vehicleId,
                                    date: currentDailySummary.date
                                } : null,
                                routeDataPoints: routeData?.route?.length || 0
                            });
                        } else {
                            console.log('✅ Botón PDF visible - condiciones cumplidas');
                        }
                        return hasData;
                    })() && (
                        <Button
                            variant="contained"
                            size="small"
                            onClick={async (e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                
                                console.log('🔵 BOTÓN EXPORTAR PDF CLICKEADO', {
                                    currentDailySummary: !!currentDailySummary,
                                    routeData: !!routeData,
                                    selectedVehicleId,
                                    selectedDay
                                });
                                
                                try {
                                    logger.info('🔵 Exportando reporte diario individual - INICIO', {
                                        vehicleId: selectedVehicleId,
                                        date: selectedDay,
                                        hasRouteData: !!routeData,
                                        hasDailySummary: !!currentDailySummary,
                                        routePoints: routeData?.route?.length || 0,
                                        eventsCount: routeData?.events?.length || 0
                                    });
                                    
                                    if (!currentDailySummary || !routeData) {
                                        logger.warn('❌ No hay datos para exportar', {
                                            hasCurrentDailySummary: !!currentDailySummary,
                                            hasRouteData: !!routeData
                                        });
                                        alert('No hay datos disponibles para exportar');
                                        return;
                                    }
                                    
                                    logger.info('✅ Datos válidos, procediendo con exportación');

                                    // ✅ Calcular velocidad máxima real desde los puntos GPS (filtrar valores incorrectos)
                                    const calculateRealMaxSpeed = (routePoints: any[]): number => {
                                        if (!routePoints || routePoints.length === 0) {
                                            return 0;
                                        }
                                        
                                        let maxSpeed = 0;
                                        for (const point of routePoints) {
                                            if (point.speed && point.speed > 0 && point.speed < 200) { // Filtrar velocidades > 200 km/h
                                                maxSpeed = Math.max(maxSpeed, point.speed);
                                            }
                                        }
                                        
                                        return maxSpeed;
                                    };
                                    
                                    const realMaxSpeed = calculateRealMaxSpeed(routeData.route);
                                    
                                    // ✅ Formatear fechas correctamente (usar hora local, no UTC)
                                    const formatDateForPDF = (dateStr: string): string => {
                                        try {
                                            // Si es formato YYYY-MM-DD, agregar hora local
                                            if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
                                                const date = new Date(`${dateStr}T00:00:00`);
                                                // Ajustar a zona horaria local
                                                const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
                                                return localDate.toISOString();
                                            }
                                            return dateStr;
                                        } catch {
                                            return dateStr;
                                        }
                                    };
                                    
                                    const exportContext = {
                                        id: `day-${currentDailySummary.vehicleId}-${currentDailySummary.date}`,
                                        vehicleId: currentDailySummary.vehicleId,
                                        vehicleName: `${currentDailySummary.vehicleName} - ${currentDailySummary.displayDate}`,
                                        startTime: formatDateForPDF(`${currentDailySummary.date}T00:00:00`),
                                        endTime: formatDateForPDF(`${currentDailySummary.date}T23:59:59`),
                                        duration: formatDuration(currentDailySummary.totalDurationSeconds),
                                        distance: Number(currentDailySummary.totalDistanceKm.toFixed(2)),
                                        status: 'completed',
                                        events: [],
                                        avgSpeed: Number(currentDailySummary.avgSpeed.toFixed(1)),
                                        maxSpeed: realMaxSpeed > 0 ? realMaxSpeed : (currentDailySummary.maxSpeed < 200 ? currentDailySummary.maxSpeed : 0)
                                    };

                                    logger.info('📤 Llamando a exportFunction', {
                                        exportContextId: exportContext.id,
                                        routeDataPoints: routeData.route?.length || 0
                                    });
                                    
                                    await exportFunction(exportContext, routeData, 'day', sessions.filter(s => s.vehicleId === selectedVehicleId && s.dateKey === selectedDay));
                                    
                                    logger.info('✅ Reporte diario exportado exitosamente');
                                    console.log('✅ PDF generado y descargado');
                                } catch (error: any) {
                                    const errorMsg = error?.message || String(error);
                                    logger.error('❌ Error exportando reporte diario', { 
                                        error: errorMsg,
                                        stack: error?.stack
                                    });
                                    console.error('❌ Error al exportar PDF:', error);
                                    alert(`Error al exportar PDF: ${errorMsg}`);
                                }
                            }}
                            sx={{
                                backgroundColor: '#3b82f6',
                                color: 'white',
                                '&:hover': {
                                    backgroundColor: '#2563eb'
                                }
                            }}
                        >
                            📄 Exportar PDF
                        </Button>
                    )}
                </div>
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
                    </div>
                )}
            </div>
        </div>
    );
};