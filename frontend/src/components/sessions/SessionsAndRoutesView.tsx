import { MapIcon } from '@heroicons/react/24/outline';
import {
    ExpandMore as ExpandMoreIcon,
    Route
} from '@mui/icons-material';
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    LinearProgress,
    Pagination,
    Paper,
    Snackbar,
    Typography,
    useTheme
} from '@mui/material';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SESSION_ENDPOINTS, SPEED_ENDPOINTS } from '../../config/api';
import { getOrganizationId } from '../../config/organization';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { useAuth } from '../../hooks/useAuth';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { useRouteExportFunction } from '../../hooks/useRouteExportFunction';
import { useDailyReport, useSessionsData, useSessionsRanking, useSessionsTimeline } from '../../hooks/useUnifiedDataLoader';
import { useNarratives } from '../../hooks/useNarratives';
import { useVehicles } from '../../hooks/useVehicles';
import { apiService } from '../../services/api';
import { formatDuration } from '../../utils/formatters';
import { normalizeBackendViolations } from '../../utils/kpiTransformers';
import { logger } from '../../utils/logger';
import { OperationalTimelinePlayer, OperationalTimelinePlayerRef } from '../debug/OperationalTimelinePlayer';
import { NarrativeViewer } from '../debug/NarrativeViewer';
import GlobalFiltersBar from '../filters/GlobalFiltersBar';
import { DailySummaryPanel } from './DailySummaryPanel';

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

// ✅ Hook movido a archivo separado para evitar problemas con Fast Refresh

interface SessionsAndRoutesViewProps {
    onSessionDataChange?: (session: any, routeData: any) => void;
}

export const SessionsAndRoutesView: React.FC<SessionsAndRoutesViewProps> = ({ onSessionDataChange }) => {
    const theme = useTheme();
    const { user } = useAuth();
    // ✅ CORRECCIÓN P0: Usar hook unificado con paginación
    const exportFunction = useRouteExportFunction();  // ✅ Usar función de exportar
    const { filters, updateFilters } = useGlobalFilters();
    const { registerExportFunction, unregisterExportFunction, setIsExporting: setContextExporting } = usePDFExportContext();
    const { data: vehicles = [] } = useVehicles(); // ✅ Obtener lista de vehículos para nombres

    const sessionRouteCache = useRef<Map<string, {
        route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
        events: Array<Record<string, any>>;
        session: any;
        stats: any;
    }>>(new Map());

    // ✅ CORRECCIÓN P0: Eliminar estados duplicados - usar filtros globales directamente
    // selectedVehicleId y selectedDay ahora se derivan de filters
    const selectedVehicleId = filters.vehicles && filters.vehicles.length > 0 ? filters.vehicles[0] : '';
    const selectedDay = filters.dateRange?.start || '';

    // Estado para paginación
    const [page, setPage] = useState(1);
    const limit = 50;

    // ✅ CORRECCIÓN P0: Usar hook unificado con paginación
    // Nota: useSessionsData ya usa getApiQuery() que incluye filtros globales automáticamente
    // Los additionalParams solo se usan para parámetros adicionales específicos
    const {
        data: sessionsData = [],
        isLoading: sessionsLoading,
        pagination,
        hasMore
    } = useSessionsData({
        page,
        limit,
        enabled: !!user?.organizationId
        // ✅ Los filtros globales (vehicles, dateRange) se aplican automáticamente desde getApiQuery()
    });

    // Convertir sessionsData a formato Session[]
    const sessions = useMemo(() => {
        return sessionsData.map((s: any) => ({
            id: s.id || s.sessionId,
            vehicleId: s.vehicleId,
            vehicleName: s.vehicleName || 'Vehículo',
            startTime: s.startTime,
            endTime: s.endTime,
            startDateIso: s.startDateIso || (s.startTime ? new Date(s.startTime).toISOString().split('T')[0] : ''),
            endDateIso: s.endDateIso || (s.endTime ? new Date(s.endTime).toISOString().split('T')[0] : ''),
            dateKey: s.dateKey || (s.startTime ? new Date(s.startTime).toISOString().split('T')[0] : ''),
            duration: s.duration || '00:00:00',
            durationSeconds: s.durationSeconds || 0,
            distance: s.distance || 0,
            status: s.status || 'completed',
            route: s.route || [],
            events: s.events || [],
            avgSpeed: s.avgSpeed || 0,
            maxSpeed: s.maxSpeed || 0
        } as Session));
    }, [sessionsData]);

    // ✅ Ref para mantener las sesiones
    const sessionsRef = useRef<Session[]>([]);
    useEffect(() => {
        sessionsRef.current = sessions;
    }, [sessions]);

    const [selectedSession, setSelectedSession] = useState<Session | null>(null);
    const [selectedSessionId, setSelectedSessionId] = useState<string>('');
    const [routeData, setRouteData] = useState<{
        route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
        events: Array<Record<string, any>>;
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

    // ✅ MEJORA: Estado para Snackbar (reemplazo de alert())
    const [snackbar, setSnackbar] = useState<{
        open: boolean;
        message: string;
        severity: 'error' | 'success' | 'info' | 'warning';
    }>({ open: false, message: '', severity: 'info' });

    // ✅ MEJORA: Estado para indicador de progreso en exportación PDF
    const [exportingPDF, setExportingPDF] = useState(false);

    // ✅ MEJORA: Atajos de teclado para navegación y acciones
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Ignorar si el usuario está escribiendo en un input
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
                return;
            }

            // Ctrl + Left Arrow - Día anterior
            if (e.ctrlKey && e.key === 'ArrowLeft' && selectedDay) {
                e.preventDefault();
                const previousDay = new Date(selectedDay);
                previousDay.setDate(previousDay.getDate() - 1);
                updateFilters({ 
                    dateRange: { 
                        start: previousDay.toISOString().split('T')[0],
                        end: previousDay.toISOString().split('T')[0]
                    }
                });
            }

            // Ctrl + Right Arrow - Día siguiente
            if (e.ctrlKey && e.key === 'ArrowRight' && selectedDay) {
                e.preventDefault();
                const nextDay = new Date(selectedDay);
                nextDay.setDate(nextDay.getDate() + 1);
                const today = new Date().toISOString().split('T')[0];
                const nextDayStr = nextDay.toISOString().split('T')[0];
                if (nextDayStr <= today) {
                    updateFilters({ 
                        dateRange: { 
                            start: nextDayStr,
                            end: nextDayStr
                        }
                    });
                }
            }

            // Ctrl + P - Exportar PDF (el botón tiene sus propias validaciones)
            if (e.ctrlKey && e.key === 'p' && !exportingPDF) {
                e.preventDefault();
                // Simular click en el botón de exportar si existe
                const exportButton = document.querySelector('[aria-label="export-pdf-button"]') as HTMLButtonElement;
                if (exportButton && !exportButton.disabled) {
                    exportButton.click();
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedDay, updateFilters, exportingPDF]);

    // ✅ Declarar dailySummaries ANTES de usarlo en useMemo
    const [dailySummaries, setDailySummaries] = useState<DailySummary[]>([]);
    const [calendarDate, setCalendarDate] = useState<Date | null>(null);
    const viewMode: 'day' = 'day'; // Siempre modo día completo

    // ✅ NUEVO: Estado para lazy loading de narrativas
    const [narrativesExpanded, setNarrativesExpanded] = useState(false);
    
    // ✅ NUEVO: Ref al player para navegación imperativa
    const timelinePlayerRef = useRef<OperationalTimelinePlayerRef>(null);

    // ✅ CORRECCIÓN P2: Calcular sessionIds para timeline
    const timelineSessionIds = useMemo(() => {
        if (!selectedVehicleId || !selectedDay) {
            if (process.env.NODE_ENV === 'development') {
                logger.debug('⚠️ timelineSessionIds: Faltan selectedVehicleId o selectedDay', {
                    selectedVehicleId,
                    selectedDay
                });
            }
            return [];
        }

        // Primero buscar en dailySummaries
        if (process.env.NODE_ENV === 'development') {
            logger.debug('🔍 timelineSessionIds: Buscando en dailySummaries', {
                dailySummariesCount: dailySummaries.length,
                dailySummariesDates: dailySummaries.map(s => s.date),
                selectedVehicleId,
                selectedDay,
                matchingSummaries: dailySummaries.filter(s => s.vehicleId === selectedVehicleId).map(s => ({ date: s.date, sessionIdsCount: s.sessionIds?.length || 0 }))
            });
        }

        const summary = dailySummaries.find(s => s.vehicleId === selectedVehicleId && s.date === selectedDay);
        if (summary?.sessionIds && summary.sessionIds.length > 0) {
            if (process.env.NODE_ENV === 'development') {
                logger.info('✅ timelineSessionIds: Encontrados en dailySummaries', {
                    count: summary.sessionIds.length,
                    sessionIds: summary.sessionIds.slice(0, 5), // Primeros 5 para log
                    selectedVehicleId,
                    selectedDay,
                    summaryDate: summary.date
                });
            }
            return summary.sessionIds;
        }

        // Fallback: buscar en sessions por dateKey
        const sessionsForDay = sessions.filter(s =>
            s.vehicleId === selectedVehicleId && s.dateKey === selectedDay
        );

        if (sessionsForDay.length > 0) {
            logger.debug('✅ timelineSessionIds: Encontrados en sessions (fallback)', {
                count: sessionsForDay.length,
                sessionIds: sessionsForDay.map(s => s.id).slice(0, 5)
            });
            return sessionsForDay.map(s => s.id);
        }

        // ⚠️ Log de depuración si no se encuentran sesiones
        logger.warn('⚠️ timelineSessionIds: No se encontraron sesiones', {
            selectedVehicleId,
            selectedDay,
            dailySummariesCount: dailySummaries.length,
            dailySummariesDates: dailySummaries.map(s => s.date).slice(0, 10),
            sessionsCount: sessions.length,
            sessionsDateKeys: [...new Set(sessions.map(s => s.dateKey))].slice(0, 10),
            matchingSummaries: dailySummaries.filter(s => s.vehicleId === selectedVehicleId).map(s => ({ date: s.date, sessionIdsCount: s.sessionIds?.length || 0 })),
            matchingSessions: sessions.filter(s => s.vehicleId === selectedVehicleId).map(s => ({ dateKey: s.dateKey, id: s.id })).slice(0, 5)
        });

        return [];
    }, [selectedVehicleId, selectedDay, dailySummaries, sessions]);

    // ✅ DEBUG: Monitorear cambios en dailySummaries
    useEffect(() => {
        if (process.env.NODE_ENV === 'development') {
            logger.info('📊 dailySummaries cambió', {
                count: dailySummaries.length,
                dates: dailySummaries.map(s => s.date),
                selectedVehicleId,
                selectedDay,
                matchingSummary: dailySummaries.find(s => s.vehicleId === selectedVehicleId && s.date === selectedDay) ? {
                    date: dailySummaries.find(s => s.vehicleId === selectedVehicleId && s.date === selectedDay)?.date,
                    sessionIdsCount: dailySummaries.find(s => s.vehicleId === selectedVehicleId && s.date === selectedDay)?.sessionIds?.length || 0
                } : null
            });
        }
    }, [dailySummaries, selectedVehicleId, selectedDay]);

    // ✅ CORRECCIÓN P2: Usar hook unificado para timeline
    // ✅ DEBUG: Log cuando timelineSessionIds cambia
    useEffect(() => {
        if (process.env.NODE_ENV === 'development') {
            logger.info('🔄 timelineSessionIds cambió', {
                count: timelineSessionIds.length,
                sessionIds: timelineSessionIds.slice(0, 5),
                selectedVehicleId,
                selectedDay,
                dailySummariesCount: dailySummaries.length,
                dailySummariesDates: dailySummaries.map(s => s.date),
                hasMatchingSummary: !!dailySummaries.find(s => s.vehicleId === selectedVehicleId && s.date === selectedDay)
            });
        }
    }, [timelineSessionIds, selectedVehicleId, selectedDay, dailySummaries]);

    // ✅ CORRECCIÓN: No pasar enabled explícitamente, dejar que el hook lo calcule internamente
    const {
        timelineData = null,
        isLoading: loadingTimeline
    } = useSessionsTimeline({
        sessionIds: timelineSessionIds
        // enabled se calcula internamente en el hook basándose en sessionIds.length > 0
    });

    // ✅ MEJORADO: Pre-carga de narrativas en background después de 1 segundo del timeline
    const [narrativesPreloadEnabled, setNarrativesPreloadEnabled] = useState(false);
    
    // Pre-cargar narrativas 1 segundo después de que el timeline esté listo
    useEffect(() => {
        if (timelineData && !loadingTimeline && timelineSessionIds.length > 0) {
            const timer = setTimeout(() => {
                if (process.env.NODE_ENV === 'development') {
                    logger.info('📝 Pre-cargando narrativas en background...');
                }
                setNarrativesPreloadEnabled(true);
            }, 1000);
            return () => clearTimeout(timer);
        }
    }, [timelineData, loadingTimeline, timelineSessionIds.length]);

    const {
        narrativas,
        isLoading: loadingNarrativas,
        isError: errorNarrativas
    } = useNarratives({
        sessionIds: timelineSessionIds,
        enabled: narrativesExpanded || narrativesPreloadEnabled // Cargar si está expandido O si está pre-cargando
    });

    // ✅ CORRECCIÓN P2: Usar hook unificado para daily report
    const {
        missions: dailyMissions = [],
        isLoading: loadingDailyReport,
        error: dailyReportQueryError
    } = useDailyReport({
        vehicleId: selectedVehicleId,
        date: selectedDay,
        enabled: !!user?.organizationId && !!selectedVehicleId && !!selectedDay && user?.role === 'ADMIN'
    });

    // Convertir error de React Query a string para compatibilidad
    const dailyReportError = dailyReportQueryError ? (dailyReportQueryError instanceof Error ? dailyReportQueryError.message : String(dailyReportQueryError)) : null;
    const [generatingAllReports, setGeneratingAllReports] = useState(false);
    const [reportGenerationProgress, setReportGenerationProgress] = useState<{
        current: number;
        total: number;
        currentDate: string;
    } | null>(null);

    // ✅ CORRECCIÓN P2: Usar hook unificado para ranking
    const [rankingMetric, setRankingMetric] = useState<'events' | 'distance' | 'duration' | 'speed'>('events');
    const {
        ranking = [],
        isLoading: loadingRanking
    } = useSessionsRanking({
        metric: rankingMetric,
        limit: 10,
        enabled: !!user?.organizationId && !!selectedVehicleId
    });
    // ✅ NUEVO: Selector de tipo de eventos a mostrar
    type EventDisplayMode = 'none' | 'stability' | 'speed';
    const [eventDisplayMode, setEventDisplayMode] = useState<EventDisplayMode>('none');
    const [mapEvents, setMapEvents] = useState<Record<string, any>[]>([]);
    const [mapEventsLoading, setMapEventsLoading] = useState(false);
    const [mapEventsError, setMapEventsError] = useState<string | null>(null);

    // ✅ Mantener compatibilidad con código existente
    const showEventsOnMap = eventDisplayMode !== 'none';

    // ✅ ELIMINADO: Sincronización manual de filtros - ahora se usan directamente de filters
    // ✅ ELIMINADO: useAllSessions - ahora se usa useSessionsData con paginación

    // Resetear página cuando cambian los filtros
    useEffect(() => {
        setPage(1);
        setSelectedSessionId('');
    }, [filters.vehicles, filters.dateRange?.start, filters.dateRange?.end]);

    // ✅ Log de depuración
    useEffect(() => {
        if (sessions.length > 0) {
            logger.info('Sesiones cargadas', {
                total: sessions.length,
                page,
                hasMore,
                selectedVehicleId,
                selectedDay,
                byDate: sessions.reduce((acc: Record<string, number>, s: Session) => {
                    if (s.dateKey) acc[s.dateKey] = (acc[s.dateKey] || 0) + 1;
                    return acc;
                }, {})
            });
        }
    }, [sessions, page, hasMore, selectedVehicleId, selectedDay]);

    // Calendario eliminado - ahora se usa GlobalFiltersBar

    // ✅ ELIMINADO: loadRanking callback - ahora se usa useSessionsRanking hook

    // ✅ ELIMINADO: Procesamiento manual de sesiones - ahora se hace en useMemo arriba
    // ✅ ELIMINADO: sessionsDataHash - no necesario con React Query

    // ✅ Cargar resúmenes diarios cuando cambian las sesiones o el vehículo
    // Usar useRef para rastrear la última llamada y evitar llamadas duplicadas
    const lastLoadRef = useRef<string>('');
    const isLoadingRef = useRef<boolean>(false);
    useEffect(() => {
        const loadDailySummaries = async () => {
            if (!selectedVehicleId) {
                // ✅ CORRECCIÓN: No limpiar dailySummaries si ya hay datos válidos
                // Solo limpiar si realmente no hay vehículo seleccionado
                logger.debug('⚠️ loadDailySummaries: No hay selectedVehicleId, manteniendo dailySummaries existentes', {
                    dailySummariesCount: dailySummaries.length,
                    dailySummariesDates: dailySummaries.map(s => s.date)
                });
                lastLoadRef.current = '';
                isLoadingRef.current = false;
                return;
            }

            // ✅ CORRECCIÓN: Determinar fechas ANTES de crear loadKey
            // Usar filtros de fecha de los filtros globales
            let from: string | undefined = filters.dateRange?.start || undefined;
            let to: string | undefined = filters.dateRange?.end || undefined;

            // ✅ CORRECCIÓN CRÍTICA: En modo "día único" (hideEndDate), siempre usar la misma fecha para from y to
            // Esto es necesario porque el GlobalFiltersBar tiene hideEndDate={true}, pero filters.dateRange?.end
            // puede tener un valor por defecto (hoy) que NO queremos usar
            if (from) {
                to = from; // Forzar que to sea igual a from para buscar SOLO ese día
            }

            // Si no hay fechas, no hacer la llamada
            if (!from || !to) {
                logger.debug('No hay fechas disponibles para cargar resúmenes diarios', {
                    from,
                    to,
                    hasDateRange: !!filters.dateRange,
                    dateRangeStart: filters.dateRange?.start,
                    dateRangeEnd: filters.dateRange?.end,
                    selectedVehicleId,
                    selectedDay
                });
                isLoadingRef.current = false;
                return;
            }

            // Crear clave única para esta llamada (usando las fechas ya determinadas)
            const loadKey = `${selectedVehicleId}-${from}-${to}`;

            // Evitar llamadas duplicadas o en progreso
            if (lastLoadRef.current === loadKey || isLoadingRef.current) {
                logger.debug('Evitando llamada duplicada a daily-summary', { loadKey, isLoading: isLoadingRef.current });
                return;
            }

            lastLoadRef.current = loadKey;
            isLoadingRef.current = true;

            try {
                // 🔍 DEBUG: Log de parámetros que se envían al backend
                logger.info('🚨 DEBUG: Parámetros para getDailySummary', {
                    from,
                    to,
                    selectedVehicleId,
                    vehicleIdParam: selectedVehicleId || undefined,
                    filtersVehicles: filters.vehicles,
                    filterVersion: (filters as any).filterVersion
                });

                // Obtener resúmenes diarios del backend
                const { TelemetryAPI } = await import('../../api/telemetry-v2');
                const backendSummaries = await TelemetryAPI.getDailySummary({
                    from,
                    to,
                    vehicleId: selectedVehicleId || undefined
                });

                // 🔍 DEBUG: Log de respuesta del backend
                logger.info('🚨 DEBUG: Respuesta de getDailySummary', {
                    count: backendSummaries.length,
                    summaries: backendSummaries.map(s => ({
                        vehicleId: s.vehicleId,
                        vehicleName: s.vehicleName,
                        date: s.date,
                        sessionIdsCount: s.sessionIds?.length || 0
                    })),
                    selectedVehicleId,
                    selectedDay
                });

                logger.info('✅ Resúmenes diarios cargados', {
                    count: backendSummaries.length,
                    dates: backendSummaries.map(s => s.date),
                    selectedDay,
                    selectedVehicleId
                });

                // Convertir a formato DailySummary
                const summaries: DailySummary[] = backendSummaries.map(summary => ({
                    vehicleId: summary.vehicleId,
                    vehicleName: summary.vehicleName,
                    date: summary.date,
                    displayDate: new Date(`${summary.date}T00:00:00`).toLocaleDateString('es-ES'),
                    sessionIds: summary.sessionIds,
                    totalDistanceKm: summary.totalDistanceKm,
                    totalDurationSeconds: summary.totalDurationSeconds,
                    totalEvents: summary.totalEvents,
                    severity: summary.severity,
                    avgSpeed: summary.avgSpeed,
                    maxSpeed: summary.maxSpeed
                })).sort((a, b) => {
                    if (a.date === b.date) {
                        return a.vehicleName.localeCompare(b.vehicleName);
                    }
                    return new Date(b.date).getTime() - new Date(a.date).getTime();
                });

                logger.info('✅ Estableciendo dailySummaries', {
                    count: summaries.length,
                    dates: summaries.map(s => s.date),
                    selectedVehicleId,
                    selectedDay,
                    summariesForVehicle: summaries.filter(s => s.vehicleId === selectedVehicleId).map(s => ({
                        date: s.date,
                        sessionIdsCount: s.sessionIds?.length || 0
                    }))
                });
                setDailySummaries(summaries);
                // ✅ DEBUG: Verificar que se estableció correctamente
                setTimeout(() => {
                    logger.info('🔍 Verificación post-setDailySummaries', {
                        dailySummariesCount: summaries.length,
                        selectedVehicleId,
                        selectedDay
                    });
                }, 100);
                isLoadingRef.current = false;
            } catch (error) {
                logger.error('Error cargando resúmenes diarios del backend', { error });
                setDailySummaries([]);
                lastLoadRef.current = ''; // Reset en caso de error para permitir reintento
                isLoadingRef.current = false;
            }
        };

        loadDailySummaries();
    }, [selectedVehicleId, filters.dateRange?.start, filters.dateRange?.end, selectedDay]);

    const sessionDayIdentifier = useMemo(() => {
        if (!selectedVehicleId || !selectedDay) {
            return null;
        }
        return `day-${selectedVehicleId}-${selectedDay}`;
    }, [selectedVehicleId, selectedDay]);

    // ✅ Cargar eventos de velocidad
    // NOTA: Este endpoint devuelve violaciones agrupadas por episodios (backend usa agruparPorEpisodios)
    // La fuente de verdad es el backend que agrupa múltiples violaciones en episodios
    // IMPORTANTE: Debe usar la misma normalización que SpeedAnalysisTab para consistencia
    const loadSpeedEvents = useCallback(async () => {
        if (!sessionDayIdentifier || !selectedVehicleId || !selectedDay) {
            setMapEvents([]);
            return;
        }

        try {
            setMapEventsLoading(true);
            setMapEventsError(null);

            logger.info('Solicitando eventos de velocidad para mapa', {
                sessionId: sessionDayIdentifier,
                vehicleId: selectedVehicleId,
                date: selectedDay
            });

            // Obtener organizationId desde user
            const orgId = getOrganizationId(user?.organizationId || '');

            // ✅ Usar los mismos parámetros por defecto que SpeedAnalysisTab
            // NOTA: SpeedAnalysisTab NO envía 'inPark' ni 'minSpeed', pero aquí los incluimos
            // para mostrar TODAS las violaciones del día (sin filtros adicionales)
            const params = new URLSearchParams({
                organizationId: orgId,
                rotativoOn: 'all',        // Igual que SpeedAnalysisTab (default: 'all')
                violationType: 'all',      // Igual que SpeedAnalysisTab (default: 'all')
                inPark: 'all',            // ✅ Extra: incluir también en parque
                minSpeed: '0'              // ✅ Extra: sin filtro de velocidad mínima
            });

            if (selectedVehicleId) {
                params.append('vehicleIds', selectedVehicleId);
            }
            if (selectedDay) {
                params.append('startDate', selectedDay);
                params.append('endDate', selectedDay);
            }

            // ✅ CORRECCIÓN: El tipo genérico debe ser el objeto data del backend
            // El backend devuelve: { success: true, data: { violations: [...], stats: {...}, summary: {...} } }
            // apiService.get devuelve: { success: true, data: { violations: [...], stats: {...}, summary: {...} }, error?: string }
            // Entonces response.data es { violations: [...], stats: {...}, summary: {...} }
            const response = await apiService.get<{
                violations: any[];
                stats?: any;
                summary?: any;
            }>(`${SPEED_ENDPOINTS.VIOLATIONS}?${params.toString()}`);

            logger.info('Respuesta de eventos de velocidad', {
                success: response.success,
                hasData: !!response.data,
                dataKeys: response.data ? Object.keys(response.data) : []
            });

            if (!response.success || !response.data) {
                logger.warn('No se pudieron obtener eventos de velocidad', {
                    success: response.success,
                    hasData: !!response.data,
                    error: response.error
                });
                setMapEvents([]);
                setMapEventsError(response.error || 'No se pudieron obtener los eventos de velocidad.');
                return;
            }

            // ✅ El backend devuelve { success: true, data: { violations: [...] } }
            // apiService.get devuelve { success: true, data: { violations: [...] } }
            // Entonces response.data es { violations: [...] } (igual que en SpeedAnalysisTab)
            const violations = response.data.violations || [];

            logger.info('Violaciones extraídas', {
                count: violations.length,
                sample: violations[0] ? {
                    id: violations[0].id,
                    lat: violations[0].lat,
                    lng: violations[0].lng,
                    speed: violations[0].speed,
                    hasValidCoords: violations[0].lat && violations[0].lng
                } : null
            });

            // ✅ CORRECCIÓN P0: Usar función centralizada de normalización
            // FUENTE DE VERDAD: El backend agrupa violaciones por episodios (agruparPorEpisodios)
            // Cada episodio representa múltiples violaciones agrupadas espacial y temporalmente
            // 
            // Pasos de normalización:
            // 1. Usar normalizeBackendViolations para filtrar tipos válidos (grave/moderada/leve)
            // 2. Filtrar coordenadas válidas (lat/lng dentro de rangos válidos)
            const normalizedViolations = normalizeBackendViolations(violations)
                .filter((v: any) =>
                    v.lat && v.lng &&
                    !isNaN(Number(v.lat)) && !isNaN(Number(v.lng)) &&
                    Number(v.lat) >= -90 && Number(v.lat) <= 90 &&
                    Number(v.lng) >= -180 && Number(v.lng) <= 180
                );

            logger.info('Violaciones normalizadas y filtradas', {
                totalFromBackend: violations.length,
                afterFilteringCorrecto: violations.filter((v: any) =>
                    v.violationType === 'grave' || v.violationType === 'moderada' || v.violationType === 'leve'
                ).length,
                afterFilteringCoords: normalizedViolations.length,
                correctoExcluded: violations.filter((v: any) => v.violationType === 'correcto').length,
                sampleViolation: normalizedViolations[0] ? {
                    id: normalizedViolations[0].id,
                    type: normalizedViolations[0].violationType,
                    speed: normalizedViolations[0].speed,
                    hasCoords: !!(normalizedViolations[0].lat && normalizedViolations[0].lng)
                } : null
            });

            const speedEvents = normalizedViolations.map((violation: any) => ({
                id: violation.id,
                lat: Number(violation.lat),
                lng: Number(violation.lng),
                type: 'SPEED_VIOLATION',
                severity: violation.violationType === 'grave' ? 'critical' :
                    violation.violationType === 'moderada' ? 'high' : 'medium',
                timestamp: violation.timestamp,
                speed: violation.speed,
                speedLimit: violation.speedLimit,
                roadType: violation.roadType,
                vehicleId: violation.vehicleId,
                vehicleName: violation.vehicleName || violation.vehicleId,
                eventType: 'speed', // ✅ Marcar como evento de velocidad
                // ✅ Campos adicionales del backend para SpeedViolationPopup
                rotativoOn: violation.rotativoOn,
                inPark: violation.inPark,
                excess: violation.excess,
                durationSeconds: violation.durationSeconds,
                distanceKm: violation.distanceKm,
                totalViolations: violation.totalViolations,
                avgExcess: violation.avgExcess,
                avgSpeed: violation.avgSpeed
            }));

            setMapEvents(speedEvents);
            logger.info('Eventos de velocidad cargados', {
                count: speedEvents.length
            });
        } catch (error: any) {
            logger.error('Error cargando eventos de velocidad', {
                error: error?.message || String(error),
                sessionId: sessionDayIdentifier
            });
            setMapEvents([]);
            setMapEventsError(error?.message || 'Error desconocido cargando eventos de velocidad.');
        } finally {
            setMapEventsLoading(false);
        }
    }, [sessionDayIdentifier, selectedVehicleId, selectedDay, user?.organizationId]);

    const loadAggregatedEvents = useCallback(async () => {
        if (!sessionDayIdentifier) {
            setMapEvents([]);
            return;
        }

        try {
            setMapEventsLoading(true);
            setMapEventsError(null);

            logger.info('Solicitando eventos agrupados para mapa', {
                sessionId: sessionDayIdentifier
            });

            const response = await apiService.get<{
                clusters: any[];
                totalEvents: number;
                stats: {
                    grave: number;
                    moderada: number;
                    leve: number;
                };
            }>(SESSION_ENDPOINTS.EVENTS_SUMMARY, {
                params: {
                    sessionId: sessionDayIdentifier,
                    clusterRadius: 30, // ✅ Mismo radio que Puntos Negros
                    timeWindow: 60 // ✅ Misma ventana temporal que Puntos Negros
                }
            });

            if (!response.success || !response.data) {
                setMapEvents([]);
                setMapEventsError(response.error || 'No se pudieron obtener los eventos agrupados.');
                return;
            }

            const severityMap: Record<string, string> = {
                grave: 'critical',
                moderada: 'high',
                leve: 'medium',
                critical: 'critical',
                high: 'high',
                medium: 'medium'
            };

            const clusters = response.data.clusters || [];
            const aggregated = clusters.map((cluster: any) => {
                const representative = cluster.events?.[0];
                const dominantSeverity = (cluster.dominantSeverity || representative?.severity || 'medium').toString().toLowerCase();

                // ✅ CORRECCIÓN: Extraer todos los eventos del cluster (no solo el representativo)
                const allClusterEvents = cluster.events || [];

                // ✅ CORRECCIÓN: Extraer vehículos únicos de todos los eventos del cluster
                const vehicleIds = new Set<string>();
                const vehicleNames = new Set<string>();
                allClusterEvents.forEach((evt: any) => {
                    if (evt.vehicleId) vehicleIds.add(evt.vehicleId);
                    if (evt.vehicleName) vehicleNames.add(evt.vehicleName);
                    // También buscar en session_id si no hay vehicleId directo
                    if (!evt.vehicleId && evt.session_id) {
                        // El session_id puede contener información del vehículo
                        vehicleIds.add(evt.session_id);
                    }
                });

                return {
                    id: cluster.id,
                    clusterId: cluster.id,
                    lat: cluster.lat,
                    lng: cluster.lng,
                    type: (representative?.type || 'Evento agrupado').toString().split(',')[0], // ✅ Solo primer tipo si hay múltiples
                    severity: severityMap[dominantSeverity] || 'medium',
                    timestamp: representative?.timestamp || cluster.timeSpan?.start || new Date().toISOString(),
                    si: representative?.si,
                    roll: representative?.roll,
                    ay: representative?.ay,
                    ax: representative?.ax,
                    az: representative?.az,
                    gx: representative?.gx,
                    gy: representative?.gy,
                    gz: representative?.gz,
                    speed: representative?.speed,
                    rotativoState: representative?.rotativoState,
                    gpsTimeDiff: representative?.gpsTimeDiff,
                    clusterFrequency: cluster.frequency,
                    groupedCount: representative?._groupedCount || cluster.temporalFrequency || cluster.events?.length || 1,
                    groupedEvents: representative?._groupedEvents || cluster.events?.map((evt: any) => evt.id),
                    // ✅ CORRECCIÓN: Incluir todos los eventos del cluster y vehículos
                    allClusterEvents: allClusterEvents, // Todos los eventos del cluster
                    vehicleIds: Array.from(vehicleIds),
                    vehicleNames: Array.from(vehicleNames),
                    source: 'cluster',
                    eventType: 'stability' // ✅ Marcar como evento de estabilidad
                };
            });

            setMapEvents(aggregated);
            logger.info('Eventos agrupados cargados', {
                aggregatedCount: aggregated.length
            });
        } catch (error: any) {
            logger.error('Error cargando eventos agrupados', {
                error: error?.message || String(error),
                sessionId: sessionDayIdentifier
            });
            setMapEvents([]);
            setMapEventsError(error?.message || 'Error desconocido cargando eventos agrupados.');
        } finally {
            setMapEventsLoading(false);
        }
    }, [sessionDayIdentifier]);

    // ✅ NUEVO: Cargar eventos según el modo seleccionado
    useEffect(() => {
        if (eventDisplayMode === 'none') {
            setMapEvents([]);
            setMapEventsError(null);
            setMapEventsLoading(false);
            return;
        }

        if (eventDisplayMode === 'stability') {
            loadAggregatedEvents();
        } else if (eventDisplayMode === 'speed') {
            loadSpeedEvents();
        }
    }, [eventDisplayMode, loadAggregatedEvents, loadSpeedEvents]);

    // ✅ FASE 4 - PUNTO 8: Usar formateador global de duración (eliminada función local duplicada)

    const getSessionStatus = (session: any): 'completed' | 'active' | 'interrupted' => {
        if (session.status === 'completed') return 'completed';
        if (session.status === 'active') return 'active';
        return 'interrupted';
    };

    // Siempre modo día completo - no necesitamos sincronizar sesiones individuales

    // ✅ Hash de dailySummaries para evitar recargas innecesarias
    const dailySummariesHash = useMemo(() => {
        if (!dailySummaries || dailySummaries.length === 0) return '';
        return dailySummaries.map(s => `${s.vehicleId}-${s.date}-${s.sessionIds?.join(',') || ''}`).sort().join('|');
    }, [dailySummaries]);

    // ✅ useRef para rastrear si ya se actualizó la fecha y evitar loops
    const lastDateUpdateRef = useRef<string>('');
    useEffect(() => {
        if (!selectedVehicleId) {
            const emptyKey = `empty-${selectedVehicleId}`;
            if (lastDateUpdateRef.current !== emptyKey) {
                lastDateUpdateRef.current = emptyKey;
                updateFilters({ dateRange: { start: '', end: filters.dateRange?.end || '' } });
            }
            setRouteData(null);
            return;
        }

        const summariesForVehicle = dailySummaries.filter(summary => summary.vehicleId === selectedVehicleId);
        if (summariesForVehicle.length === 0) {
            const noSummariesKey = `no-summaries-${selectedVehicleId}`;
            if (lastDateUpdateRef.current !== noSummariesKey) {
                lastDateUpdateRef.current = noSummariesKey;
                updateFilters({ dateRange: { start: '', end: filters.dateRange?.end || '' } });
            }
            setRouteData(null);
            return;
        }

        // Solo actualizar fecha si no está en la lista de summaries disponibles
        // Esto evita loops infinitos
        if (!selectedDay || !summariesForVehicle.some(summary => summary.date === selectedDay)) {
            const firstAvailableDate = summariesForVehicle[0]?.date;
            if (firstAvailableDate && firstAvailableDate !== selectedDay) {
                const updateKey = `${selectedVehicleId}-${firstAvailableDate}`;
                // Solo actualizar si no se actualizó ya con este valor
                if (lastDateUpdateRef.current !== updateKey) {
                    lastDateUpdateRef.current = updateKey;
                    updateFilters({ dateRange: { start: firstAvailableDate, end: filters.dateRange?.end || firstAvailableDate } });
                }
            }
        } else {
            // Resetear el ref si la fecha es válida
            lastDateUpdateRef.current = '';
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedVehicleId, dailySummaries.length, selectedDay, filters.dateRange?.end]); // ✅ Removido updateFilters para evitar loops (protegido con refs)

    // ✅ Usar useMemo para calcular el summary una sola vez y evitar recargas
    const currentSummary = useMemo(() => {
        if (!selectedVehicleId || !selectedDay) return null;
        return dailySummaries.find(
            summary => summary.vehicleId === selectedVehicleId && summary.date === selectedDay
        );
    }, [selectedVehicleId, selectedDay, dailySummariesHash]); // ✅ Usar hash en lugar del array completo

    // ✅ Crear hash estable de sessionIds del summary para evitar recargas
    const summarySessionIdsHash = useMemo(() => {
        if (!currentSummary?.sessionIds || currentSummary.sessionIds.length === 0) return '';
        return currentSummary.sessionIds.sort().join(',');
    }, [currentSummary?.sessionIds?.join(',')]);

    // ✅ Crear hash estable de sesiones relevantes usando IDs del summary si está disponible
    const dailySessionsHash = useMemo(() => {
        if (!selectedVehicleId || !selectedDay) return '';

        // Si hay un summary con sessionIds, usar esos (más estable)
        if (summarySessionIdsHash) {
            return summarySessionIdsHash;
        }

        // Fallback: usar sesiones filtradas
        const relevantSessions = sessions.filter(s => s.vehicleId === selectedVehicleId && s.dateKey === selectedDay);
        return relevantSessions.map(s => s.id).sort().join(',');
    }, [selectedVehicleId, selectedDay, summarySessionIdsHash, sessions.length]); // ✅ Usar hash del summary

    useEffect(() => {
        if (!selectedVehicleId || !selectedDay) {
            setRouteData(null);
            return;
        }

        // ✅ Usar el summary calculado con useMemo
        const summary = currentSummary;

        // ✅ Usar sesiones del ref para evitar dependencias directas
        const currentSessions = sessionsRef.current;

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
                totalSessions: currentSessions.length,
                sessionsForVehicle: currentSessions.filter(s => s.vehicleId === selectedVehicleId).length,
                availableSessionIds: currentSessions.filter(s => s.vehicleId === selectedVehicleId).map(s => s.id).slice(0, 10),
                summarySessionIds: summary.sessionIds
            });

            sessionsForDay = currentSessions.filter(session =>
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
                    found: currentSessions.some(s => s.id === summaryId && s.vehicleId === selectedVehicleId),
                    sessionExists: currentSessions.some(s => s.id === summaryId),
                    vehicleMatches: currentSessions.filter(s => s.id === summaryId).map(s => s.vehicleId)
                })).slice(0, 5)
            });

            // ✅ Si no se encontraron sesiones con sessionIds, hacer fallback a dateKey
            if (sessionsForDay.length === 0) {
                logger.warn('⚠️ No se encontraron sesiones con sessionIds, usando fallback a dateKey', {
                    sessionIdsFromSummary: summary.sessionIds.length,
                    totalSessions: currentSessions.length,
                    sessionsForVehicle: currentSessions.filter(s => s.vehicleId === selectedVehicleId).length,
                    selectedDay,
                    // ✅ Log de ejemplo de IDs para comparar formato
                    exampleSummaryId: summary.sessionIds[0],
                    exampleSessionId: currentSessions.find(s => s.vehicleId === selectedVehicleId)?.id,
                    idsMatchFormat: summary.sessionIds.length > 0 && currentSessions.length > 0
                        ? summary.sessionIds[0] === currentSessions.find(s => s.vehicleId === selectedVehicleId)?.id
                        : false
                });

                sessionsForDay = currentSessions.filter(session => {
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

            sessionsForDay = currentSessions.filter(session => {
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
            totalSessions: currentSessions.length,
            sessionsForVehicle: currentSessions.filter(s => s.vehicleId === selectedVehicleId).length,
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
                totalSessions: currentSessions.length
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
                availableSessions: currentSessions.filter(s => s.vehicleId === selectedVehicleId).map(s => ({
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

                // ✅ Usar el summary ya calculado con useMemo
                const summary = currentSummary;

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
    }, [viewMode, selectedVehicleId, selectedDay, dailySessionsHash, currentSummary]); // ✅ OPTIMIZADO: Usar dailySessionsHash para detectar cambios reales

    // ✅ ELIMINADO: useEffect para loadTimeline - ahora se usa useSessionsTimeline hook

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

    // ✅ Usar useMemo para recalcular cuando dailySummaries cambie
    const currentDailySummary = useMemo(() => {
        if (!selectedVehicleId || !selectedDay) {
            return undefined;
        }
        const summary = dailySummaries.find(summary => summary.vehicleId === selectedVehicleId && summary.date === selectedDay);
        logger.debug('currentDailySummary calculado', {
            selectedVehicleId,
            selectedDay,
            hasSummary: !!summary,
            dailySummariesCount: dailySummaries.length,
            summaryDate: summary?.date,
            summaryVehicleId: summary?.vehicleId
        });
        return summary;
    }, [selectedVehicleId, selectedDay, dailySummaries]);

    // ✅ Log de depuración para verificar condiciones del botón
    useEffect(() => {
        logger.debug('🔍 Estado para botón PDF:', {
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

    // ✅ CORRECCIÓN: Usar ranking del API si está disponible, sino usar dailyRanking como fallback
    const displayedRanking = ranking.length > 0 ? ranking : dailyRanking;
    const isRankingLoading = loadingRanking;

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

    // ✅ CORRECCIÓN: Usar refs para acceder a los valores más recientes cuando se ejecuta la función
    // Nota: sessionsRef ya existe más arriba (línea 100), no duplicar
    const routeDataRef = useRef(routeData);
    const currentDailySummaryRef = useRef(currentDailySummary);
    const selectedSessionRef = useRef(selectedSession);
    const selectedVehicleIdRef = useRef(selectedVehicleId);
    const selectedDayRef = useRef(selectedDay);
    const eventDisplayModeRef = useRef(eventDisplayMode);

    // ✅ Actualizar refs cuando cambian los valores
    // Nota: sessionsRef.current ya se actualiza en otro useEffect (línea 102)
    useEffect(() => {
        routeDataRef.current = routeData;
        currentDailySummaryRef.current = currentDailySummary;
        selectedSessionRef.current = selectedSession;
        selectedVehicleIdRef.current = selectedVehicleId;
        selectedDayRef.current = selectedDay;
        eventDisplayModeRef.current = eventDisplayMode;

        // ✅ Log para verificar que los refs se actualizan correctamente
        logger.debug('🔄 Refs actualizados', {
            hasRouteData: !!routeData,
            routeDataLength: routeData?.route?.length || 0,
            hasCurrentDailySummary: !!currentDailySummary,
            hasSelectedSession: !!selectedSession,
            selectedVehicleId,
            selectedDay
        });
    }, [routeData, currentDailySummary, selectedSession, selectedVehicleId, selectedDay, eventDisplayMode]);

    // ✅ CORRECCIÓN: Registrar función de exportación en el contexto para el modal
    useEffect(() => {
        const handleExport = async () => {
            // ✅ CORRECCIÓN: Leer valores actuales desde refs Y desde el estado directamente como fallback
            // Nota: Usar nombres diferentes para evitar colisión con variables del scope externo
            const currentRouteData = routeDataRef.current || routeData;
            const dailySummaryForExport = currentDailySummaryRef.current || currentDailySummary;
            const sessionForExport = selectedSessionRef.current || selectedSession;
            const vehicleIdForExport = selectedVehicleIdRef.current || selectedVehicleId;
            const dayForExport = selectedDayRef.current || selectedDay;
            const sessionsForExport = sessionsRef.current || sessions;
            const eventModeForExport = eventDisplayModeRef.current || eventDisplayMode;

            // ✅ CORRECCIÓN: Validación más robusta - verificar que routeData tenga puntos válidos
            // Permitir exportar si hay routeData válido Y (sesión explícita O vehículo+día seleccionados)
            const hasSession = dailySummaryForExport || sessionForExport;
            const hasVehicleAndDay = vehicleIdForExport && dayForExport;
            // ✅ Verificar que routeData exista Y que tenga al menos un punto en route
            const hasRouteData = currentRouteData &&
                Array.isArray(currentRouteData.route) &&
                currentRouteData.route.length > 0;
            // ✅ Permitir exportar si hay routeData Y (sesión explícita O vehículo+día)
            const hasData = hasRouteData && (hasSession || hasVehicleAndDay);

            // ✅ Log detallado para debugging
            logger.info('🔍 [MODAL] Validando datos para exportación desde handleExport', {
                hasCurrentDailySummary: !!dailySummaryForExport,
                hasSelectedSession: !!sessionForExport,
                hasSession,
                hasRouteData: !!currentRouteData,
                routeDataIsArray: Array.isArray(currentRouteData?.route),
                routeDataRouteLength: currentRouteData?.route?.length || 0,
                routeDataEventsLength: currentRouteData?.events?.length || 0,
                hasData,
                selectedVehicleId: vehicleIdForExport,
                selectedDay: dayForExport,
                routeDataType: typeof currentRouteData,
                routeRouteType: currentRouteData?.route ? (Array.isArray(currentRouteData.route) ? 'array' : typeof currentRouteData.route) : 'undefined',
                // ✅ Agregar información sobre valores desde estado directo (fallback)
                routeDataFromState: !!routeData,
                routeDataFromStateLength: routeData?.route?.length || 0,
                currentDailySummaryFromState: !!currentDailySummary
            });

            if (!hasData) {
                const errorDetails = {
                    hasCurrentDailySummary: !!dailySummaryForExport,
                    hasSelectedSession: !!sessionForExport,
                    hasSession,
                    hasRouteData: !!currentRouteData,
                    routeDataIsArray: Array.isArray(currentRouteData?.route),
                    routeDataRouteLength: currentRouteData?.route?.length || 0,
                    routeDataEventsLength: currentRouteData?.events?.length || 0,
                    selectedVehicleId: vehicleIdForExport,
                    selectedDay: dayForExport,
                    routeDataKeys: currentRouteData ? Object.keys(currentRouteData) : [],
                    // ✅ Agregar información sobre valores desde estado directo
                    routeDataFromState: !!routeData,
                    routeDataFromStateLength: routeData?.route?.length || 0,
                    currentDailySummaryFromState: !!currentDailySummary,
                    routeDataFromStateKeys: routeData ? Object.keys(routeData) : []
                };

                logger.warn('❌ [MODAL] No hay datos para exportar en Visor Operativo', errorDetails);

                // ✅ Mensaje más específico según qué falta
                let errorMessage = 'No hay datos disponibles para exportar.';
                if (!hasRouteData) {
                    errorMessage += ' La ruta no tiene puntos GPS válidos.';
                } else if (!hasSession && !hasVehicleAndDay) {
                    errorMessage += ' Por favor, seleccione un vehículo y un día.';
                }

                alert(errorMessage);
                return;
            }

            // ✅ Usar currentDailySummary si está disponible, sino usar selectedSession
            const sessionToExport = currentDailySummary || selectedSession;

            setContextExporting(true);
            try {
                // Calcular velocidad máxima real desde los puntos GPS (filtrar valores incorrectos)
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

                const realMaxSpeed = calculateRealMaxSpeed(currentRouteData.route);

                // Formatear fechas correctamente (usar hora local, no UTC)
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

                // ✅ CORRECCIÓN: Construir exportContext según el tipo de sesión disponible
                // Si hay dailySummaryForExport, usarlo; si no, usar sessionForExport; si no hay ninguno pero hay routeData, construir desde routeData
                // ✅ Obtener nombre real del vehículo para todos los casos
                const getVehicleName = (vehicleId: string): string => {
                    const vehicle = vehicles.find(v => v.id === vehicleId);
                    return vehicle?.name || `Vehículo ${vehicleId.substring(0, 8)}...`;
                };

                // ✅ Formatear fecha en formato legible (DD/MM/YYYY)
                const formatDateReadable = (dateStr: string): string => {
                    try {
                        const date = new Date(dateStr);
                        return date.toLocaleDateString('es-ES', {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric'
                        });
                    } catch {
                        return dateStr;
                    }
                };

                const exportContext = dailySummaryForExport ? {
                    id: `${getVehicleName(dailySummaryForExport.vehicleId)}_${formatDateReadable(dailySummaryForExport.date)}`, // ✅ ID legible
                    vehicleId: dailySummaryForExport.vehicleId,
                    vehicleName: `${getVehicleName(dailySummaryForExport.vehicleId)} - ${formatDateReadable(dailySummaryForExport.date)}`, // ✅ Nombre real + fecha legible
                    startTime: formatDateForPDF(`${dailySummaryForExport.date}T00:00:00`),
                    endTime: formatDateForPDF(`${dailySummaryForExport.date}T23:59:59`),
                    duration: formatDuration(dailySummaryForExport.totalDurationSeconds || 0), // ✅ Formato "HH:MM:SS", asegurar que no sea undefined
                    durationSeconds: dailySummaryForExport.totalDurationSeconds || 0,
                    distance: Number(dailySummaryForExport.totalDistanceKm.toFixed(2)),
                    status: 'completed' as const,
                    events: [],
                    avgSpeed: Number(dailySummaryForExport.avgSpeed.toFixed(1)),
                    maxSpeed: realMaxSpeed > 0 ? realMaxSpeed : (dailySummaryForExport.maxSpeed < 200 ? dailySummaryForExport.maxSpeed : 0)
                } : (sessionForExport ? {
                    id: `${getVehicleName(sessionForExport.vehicleId)}_${formatDateReadable(sessionForExport.startTime)}`, // ✅ ID legible con nombre real
                    vehicleId: sessionForExport.vehicleId,
                    vehicleName: `${getVehicleName(sessionForExport.vehicleId)} - ${formatDateReadable(sessionForExport.startTime)}`, // ✅ SIEMPRE usar nombre real, no el que viene en sessionForExport.vehicleName
                    startTime: sessionForExport.startTime,
                    endTime: sessionForExport.endTime,
                    duration: sessionForExport.durationSeconds ? formatDuration(sessionForExport.durationSeconds) : (sessionForExport.duration || '00:00:00'), // ✅ Priorizar durationSeconds, luego duration
                    durationSeconds: sessionForExport.durationSeconds || (() => {
                        // ✅ Si no hay durationSeconds, calcularlo desde duration string
                        if (sessionForExport.duration) {
                            const parts = sessionForExport.duration.split(':');
                            if (parts.length === 3) {
                                return (parseInt(parts[0]) || 0) * 3600 + (parseInt(parts[1]) || 0) * 60 + (parseInt(parts[2]) || 0);
                            }
                            // Intentar formato "Xh Ym"
                            const match = sessionForExport.duration.match(/(\d+)h\s+(\d+)m/);
                            if (match) {
                                return (parseInt(match[1]) || 0) * 3600 + (parseInt(match[2]) || 0) * 60;
                            }
                        }
                        return 0;
                    })(),
                    distance: sessionForExport.distance,
                    status: (sessionForExport.status || 'completed') as const,
                    events: [],
                    avgSpeed: sessionForExport.avgSpeed || 0,
                    maxSpeed: realMaxSpeed > 0 ? realMaxSpeed : (sessionForExport.maxSpeed && sessionForExport.maxSpeed < 200 ? sessionForExport.maxSpeed : 0)
                } : (hasVehicleAndDay && hasRouteData ? (() => {
                    // ✅ Construir contexto desde routeData si no hay sesión explícita pero hay datos válidos
                    // Calcular métricas desde routeData
                    const routePoints = currentRouteData.route;
                    const validSpeeds = routePoints.filter((p: any) => p.speed && p.speed > 0 && p.speed < 200).map((p: any) => p.speed);
                    const avgSpeed = validSpeeds.length > 0
                        ? validSpeeds.reduce((sum: number, s: number) => sum + s, 0) / validSpeeds.length
                        : 0;

                    // ✅ Calcular duración desde timestamps si están disponibles
                    let duration = '00:00:00';
                    let durationSeconds = 0;
                    if (routePoints.length > 0) {
                        const firstPoint = routePoints[0];
                        const lastPoint = routePoints[routePoints.length - 1];
                        const startTime = firstPoint.timestamp ? new Date(firstPoint.timestamp) : new Date(`${dayForExport}T00:00:00`);
                        const endTime = lastPoint.timestamp ? new Date(lastPoint.timestamp) : new Date(`${dayForExport}T23:59:59`);
                        durationSeconds = Math.max(0, Math.floor((endTime.getTime() - startTime.getTime()) / 1000));
                        duration = formatDuration(durationSeconds); // Devuelve "HH:MM:SS"
                    }

                    // Calcular distancia aproximada desde coordenadas GPS (fórmula simplificada)
                    let distance = 0;
                    if (routePoints.length > 1) {
                        for (let i = 1; i < routePoints.length; i++) {
                            const prev = routePoints[i - 1];
                            const curr = routePoints[i];
                            if (prev.lat && prev.lng && curr.lat && curr.lng) {
                                // Fórmula de Haversine simplificada (aproximación)
                                const R = 6371; // Radio de la Tierra en km
                                const dLat = (curr.lat - prev.lat) * Math.PI / 180;
                                const dLon = (curr.lng - prev.lng) * Math.PI / 180;
                                const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                                    Math.cos(prev.lat * Math.PI / 180) * Math.cos(curr.lat * Math.PI / 180) *
                                    Math.sin(dLon / 2) * Math.sin(dLon / 2);
                                const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                                distance += R * c;
                            }
                        }
                    }

                    // ✅ Obtener nombre real del vehículo (ya está definido arriba)
                    const vehicleName = getVehicleName(vehicleIdForExport);
                    const readableDate = formatDateReadable(dayForExport);

                    return {
                        id: `${vehicleName}_${readableDate}`, // ✅ ID legible en lugar de ID técnico
                        vehicleId: vehicleIdForExport,
                        vehicleName: `${vehicleName} - ${readableDate}`,
                        startTime: routePoints.length > 0 && routePoints[0].timestamp
                            ? formatDateForPDF(new Date(routePoints[0].timestamp).toISOString())
                            : formatDateForPDF(`${dayForExport}T00:00:00`),
                        endTime: routePoints.length > 0 && routePoints[routePoints.length - 1].timestamp
                            ? formatDateForPDF(new Date(routePoints[routePoints.length - 1].timestamp).toISOString())
                            : formatDateForPDF(`${dayForExport}T23:59:59`),
                        duration, // ✅ Ya está en formato "HH:MM:SS"
                        durationSeconds, // ✅ Añadir también en segundos para cálculos
                        distance: Number(distance.toFixed(2)),
                        status: 'completed' as const,
                        events: [],
                        avgSpeed: Number(avgSpeed.toFixed(1)),
                        maxSpeed: realMaxSpeed
                    };
                })() : null));

                // ✅ CORRECCIÓN: Validar que exportContext se construyó correctamente
                if (!exportContext) {
                    logger.error('No se pudo construir exportContext', {
                        hasCurrentDailySummary: !!dailySummaryForExport,
                        hasSelectedSession: !!sessionForExport
                    });
                    alert('Error: No se pudo construir el contexto de exportación. Por favor, seleccione un vehículo y un día.');
                    return;
                }

                // ✅ Determinar viewMode según el tipo de sesión
                const exportViewMode: 'session' | 'day' = dailySummaryForExport ? 'day' : 'session';

                // ✅ Filtrar sesiones según el tipo
                const sessionsToInclude = dailySummaryForExport
                    ? sessionsForExport.filter(s => s.vehicleId === dailySummaryForExport.vehicleId && s.dateKey === dailySummaryForExport.date)
                    : [sessionForExport].filter(Boolean);

                logger.info('Exportando reporte desde modal de exportación avanzada', {
                    exportContextId: exportContext.id,
                    routeDataPoints: currentRouteData.route?.length || 0,
                    viewMode: exportViewMode,
                    eventDisplayMode: eventModeForExport // ✅ Pasar el modo de eventos para capturar el mapa correcto
                });

                // ✅ CORRECCIÓN: Pasar eventDisplayMode para que capture el mapa correcto según el contexto
                await exportFunction(exportContext, currentRouteData, exportViewMode, sessionsToInclude, eventModeForExport);

                logger.info('Reporte exportado exitosamente desde modal');
            } catch (error: any) {
                const errorMsg = error?.message || String(error);
                logger.error('Error exportando PDF desde modal', {
                    error: errorMsg,
                    stack: error?.stack
                });
                alert(`Error al exportar PDF: ${errorMsg}`);
            } finally {
                setContextExporting(false);
            }
        };

        registerExportFunction(handleExport);
        return () => {
            unregisterExportFunction();
        };
        // ✅ CORRECCIÓN: registerExportFunction y unregisterExportFunction son estables (useCallback),
        // no necesitan estar en las dependencias. exportFunction tampoco cambia la referencia.
        // Solo incluir dependencias que realmente necesitan re-registrar la función
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []); // ✅ CORRECCIÓN: Dependencias vacías porque handleExport usa refs que siempre tienen los valores actuales

    // ✅ ELIMINADO: useEffect para fetchDailyReport - ahora se usa useDailyReport hook

    // ✅ FASE 4 - PUNTO 8: Usar formateador global de timestamp (eliminada función local duplicada)
    // Helper para formatear solo hora:minuto (sin fecha)
    const formatTimeOnly = (dateString: string) => {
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
                return 'Llegada a Emergencia';
            case 'transfer':
                return 'Traslado a Otra Emergencia';
            case 'return':
                return 'Regreso al Parque';
            case 'idle':
                return 'Parada';
            default:
                return 'Sección del Recorrido';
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
                                    {formatSegmentType(segment.type)} · {formatTimeOnly(segment.startTime)} - {formatTimeOnly(segment.endTime)} ({formatDuration(segment.durationSeconds)})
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

                // ✅ Obtener informe diario con narrativas antes de generar PDF (solo para ADMIN)
                let dailyMissionsForExport: any[] = [];
                if (user?.role === 'ADMIN') {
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
                }

                // Generar PDF para el día (incluye narrativas si están disponibles)
                try {
                    // Agregar misiones del informe diario al contexto de exportación
                    const exportContextWithMissions = {
                        ...dayExportContext,
                        dailyMissions: dailyMissionsForExport
                    };

                    await exportFunction(exportContextWithMissions, dayRouteData, 'day', sessionsForDay, eventDisplayMode);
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

    // ✅ MEJORA: Memoizar cálculo de velocidad máxima para evitar recalcular en cada render
    const realMaxSpeed = useMemo(() => {
        if (!routeData?.route || routeData.route.length === 0) {
            return 0;
        }
        let maxSpeed = 0;
        for (const point of routeData.route) {
            if (point.speed && point.speed > 0 && point.speed < 200) { // Filtrar velocidades > 200 km/h
                maxSpeed = Math.max(maxSpeed, point.speed);
            }
        }
        return maxSpeed;
    }, [routeData?.route]);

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
        <div className="space-y-3" id="sesiones-tab-content" style={{ padding: '0', backgroundColor: '#ffffff' }}>
            {/* Barra de filtros unificada */}
            <div style={{ margin: '0 12px 12px 12px' }}>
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

                {/* ✅ MEJORA: Controles de paginación más visibles */}
                {sessions.length > 0 && pagination && (
                    <Paper elevation={1} sx={{ 
                        display: 'flex', 
                        justifyContent: 'space-between', 
                        alignItems: 'center', 
                        p: 2, 
                        mt: 2,
                        borderRadius: 2
                    }}>
                        <Box>
                            <Typography variant="body1" fontWeight={600}>
                                Página {page} de {pagination.totalPages || 1}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                Mostrando {((page - 1) * limit) + 1} - {Math.min(page * limit, pagination.total || sessions.length)} de {pagination.total || sessions.length} sesiones
                            </Typography>
                        </Box>
                        <Pagination
                            count={pagination.totalPages || Math.ceil((pagination.total || sessions.length) / limit)}
                            page={page}
                            onChange={(event, value) => {
                                setPage(value);
                                // Scroll al inicio del contenido
                                const content = document.getElementById('sesiones-tab-content');
                                if (content) {
                                    content.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                }
                            }}
                            color="primary"
                            size="large"
                            siblingCount={2}
                            boundaryCount={1}
                            showFirstButton
                            showLastButton
                        />
                    </Paper>
                )}
            </div>

            {/* Botones Exportar PDF - Movidos a GlobalFiltersBar */}

            {/* ✅ NUEVO: Reproducción Temporal Operativa (reemplaza mapa y ranking) */}
            <div style={{ margin: '0', padding: '0' }}>
                <div className="flex items-center gap-1" style={{ backgroundColor: '#1e3a8a', padding: '1px 4px', borderRadius: '2px', marginBottom: '0' }}>
                    <MapIcon className="h-3 w-3 text-white" />
                    <h3 className="text-sm font-semibold text-white" style={{ margin: 0, fontSize: '0.7rem' }}>
                        {currentDailySummary?.vehicleName || ''} · {currentDailySummary?.displayDate || selectedDay || 'Selecciona un día'}
                    </h3>
                </div>

                {selectedVehicleId && selectedDay ? (
                    (loadingTimeline || (timelineSessionIds.length === 0 && dailySummaries.length === 0)) ? (
                        <div className="flex items-center justify-center p-2">
                            <div className="flex items-center gap-1">
                                <CircularProgress size={24} />
                                <span className="text-slate-600">
                                    {dailySummaries.length === 0 ? 'Cargando resúmenes diarios...' : 'Cargando timeline operativo...'}
                                </span>
                            </div>
                        </div>
                    ) : timelineSessionIds.length === 0 && dailySummaries.length > 0 ? (
                        // ✅ NUEVO: Mensaje cuando hay dailySummaries pero ninguno para el vehículo/día seleccionado
                        <Box sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 2,
                            p: 4,
                            bgcolor: '#fff3cd',
                            borderRadius: 2,
                            border: '1px solid #ffc107',
                            m: 2
                        }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <svg 
                                    xmlns="http://www.w3.org/2000/svg" 
                                    width="24" 
                                    height="24" 
                                    viewBox="0 0 24 24" 
                                    fill="none" 
                                    stroke="#ff9800" 
                                    strokeWidth="2" 
                                    strokeLinecap="round" 
                                    strokeLinejoin="round"
                                >
                                    <circle cx="12" cy="12" r="10"></circle>
                                    <line x1="12" y1="8" x2="12" y2="12"></line>
                                    <line x1="12" y1="16" x2="12.01" y2="16"></line>
                                </svg>
                                <Typography variant="h6" color="text.primary" fontWeight={600}>
                                    Sin datos para esta selección
                                </Typography>
                            </Box>
                            <Typography variant="body1" color="text.secondary" textAlign="center">
                                No hay sesiones disponibles para el vehículo <strong>{currentDailySummary?.vehicleName || vehicles.find(v => v.id === selectedVehicleId)?.name || 'seleccionado'}</strong> en la fecha <strong>{new Date(selectedDay).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })}</strong>.
                            </Typography>
                            <Typography variant="body2" color="text.secondary" textAlign="center">
                                Prueba seleccionando otro vehículo o fecha con el buscador de los filtros superiores.
                            </Typography>
                        </Box>
                    ) : timelineData ? (
                        <Box data-timeline-player>
                            <OperationalTimelinePlayer
                                ref={timelinePlayerRef}
                                key={`timeline-${selectedVehicleId}-${selectedDay}`}
                            timeline={timelineData.timeline || []}
                            siSeries={timelineData.siSeries || []} // ✅ NUEVO
                            maxGapMsUsed={timelineData.maxGapMsUsed} // ✅ NUEVO
                            officialMetrics={currentDailySummary ? {
                                totalDistanceKm: currentDailySummary.totalDistanceKm,
                                totalDurationSeconds: currentDailySummary.totalDurationSeconds,
                                avgSpeed: currentDailySummary.avgSpeed,
                                maxSpeed: currentDailySummary.maxSpeed
                            } : undefined}
                            segments={timelineData.segments || []}
                            stabilityEvents={timelineData.stabilityEvents || []}
                            speedViolations={timelineData.speedViolations || []}
                            geofenceEvents={timelineData.geofenceEvents || []}
                            geofences={timelineData.geofences || []}
                            ruta={{
                                puntos: timelineData.ruta?.puntos || [],
                                eventosEstabilidad: timelineData.ruta?.eventosEstabilidad || [],
                                eventosVelocidad: timelineData.ruta?.eventosVelocidad || [],
                                eventosGeocerca: timelineData.ruta?.eventosGeocerca || [],
                                geocercas: timelineData.ruta?.geocercas || timelineData.geofences || [],
                                bounds: timelineData.ruta?.bounds || { north: 0, south: 0, east: 0, west: 0 }
                            }}
                            />
                        </Box>
                    ) : (
                        <Box sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 3,
                            p: 6,
                            bgcolor: 'background.paper',
                            borderRadius: 2,
                            m: 2
                        }}>
                            <Route sx={{ fontSize: 80, color: 'text.secondary' }} />
                            <Typography variant="h6" fontWeight={600}>
                                No hay datos para este día
                            </Typography>
                            <Typography variant="body2" color="text.secondary" textAlign="center" maxWidth={400}>
                                {timelineSessionIds.length === 0 
                                    ? 'Este vehículo no tiene sesiones registradas para este día. Prueba seleccionando otro día con el calendario.'
                                    : 'Los datos de GPS no están disponibles para este día. Verifica que la telemetría se haya subido correctamente.'
                                }
                            </Typography>
                            <Box sx={{ display: 'flex', gap: 2, mt: 2 }}>
                                <Button 
                                    variant="outlined" 
                                    onClick={() => {
                                        const previousDay = new Date(selectedDay);
                                        previousDay.setDate(previousDay.getDate() - 1);
                                        updateFilters({ 
                                            dateRange: { 
                                                start: previousDay.toISOString().split('T')[0],
                                                end: previousDay.toISOString().split('T')[0]
                                            }
                                        });
                                    }}
                                >
                                    ← Día anterior
                                </Button>
                                <Button 
                                    variant="outlined"
                                    onClick={() => {
                                        const nextDay = new Date(selectedDay);
                                        nextDay.setDate(nextDay.getDate() + 1);
                                        const today = new Date().toISOString().split('T')[0];
                                        const nextDayStr = nextDay.toISOString().split('T')[0];
                                        if (nextDayStr <= today) {
                                            updateFilters({ 
                                                dateRange: { 
                                                    start: nextDayStr,
                                                    end: nextDayStr
                                                }
                                            });
                                        }
                                    }}
                                    disabled={selectedDay >= new Date().toISOString().split('T')[0]}
                                >
                                    Día siguiente →
                                </Button>
                            </Box>
                        </Box>
                    )
                ) : (
                    <Box sx={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 3,
                        p: 6,
                        bgcolor: 'background.paper',
                        borderRadius: 2,
                        m: 2
                    }}>
                        <Route sx={{ fontSize: 80, color: 'text.secondary' }} />
                        <Typography variant="h6" fontWeight={600}>
                            Selecciona un vehículo y un día
                        </Typography>
                        <Typography variant="body2" color="text.secondary" textAlign="center" maxWidth={400}>
                            {selectedVehicleId
                                ? 'Selecciona una fecha con el calendario para ver los datos de ese día.'
                                : 'Usa el selector de vehículo en la parte superior para comenzar.'}
                        </Typography>
                    </Box>
                )}
            </div>

            {/* ✅ MEJORA: Resumen del día - Visible para todos con datos precisos del timeline */}
            {currentDailySummary && timelineData && (
                <Box sx={{ mx: 1.5, my: 2 }}>
                    <DailySummaryPanel
                        summary={currentDailySummary}
                        segments={timelineData.segments}
                    />
                </Box>
            )}

            {/* ✅ NUEVO: Reporte narrativo cronológico del día (lazy loading) */}
            {timelineData && timelineSessionIds.length > 0 && (
                <Box sx={{ mx: 1.5, my: 2 }}>
                    <Accordion 
                        expanded={narrativesExpanded}
                        onChange={(_, isExpanded) => setNarrativesExpanded(isExpanded)}
                        sx={{ border: '1px solid', borderColor: 'divider', boxShadow: 1 }}
                    >
                        <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Typography variant="subtitle1" fontWeight={600}>
                                    📝 Reporte Narrativo del Día
                                </Typography>
                                {loadingNarrativas && (
                                    <CircularProgress size={16} thickness={5} />
                                )}
                                {narrativas && (
                                    <Chip 
                                        label={`${narrativas.totalSalidas} salidas, ${narrativas.totalIntervenciones} intervenciones`}
                                        size="small"
                                        color="primary"
                                        variant="outlined"
                                    />
                                )}
                            </Box>
                        </AccordionSummary>
                        <AccordionDetails>
                            {/* ✅ MEJORADO: Usar nuevo componente con indicador de progreso integrado */}
                            <NarrativeViewer
                                narrativas={narrativas || null}
                                isLoading={loadingNarrativas}
                                error={errorNarrativas ? new Error('Error al cargar narrativas') : null}
                                onSegmentClick={(anchorIdx, timestamp) => {
                                        if (process.env.NODE_ENV === 'development') {
                                            logger.info('📍 Click en segmento narrativo', { anchorIdx, timestamp });
                                        }
                                        
                                        // ✅ Navegar al punto del timeline
                                        if (anchorIdx !== undefined && timelinePlayerRef.current) {
                                            timelinePlayerRef.current.seekTo(anchorIdx);
                                            
                                            // Scroll suave al player (opcional)
                                            const playerElement = document.querySelector('[data-timeline-player]');
                                            if (playerElement) {
                                                playerElement.scrollIntoView({ 
                                                    behavior: 'smooth', 
                                                    block: 'start' 
                                                });
                                            }
                                            
                                            // Feedback visual
                                            setSnackbar({
                                                open: true,
                                                message: `Navegando a ${timestamp || 'punto seleccionado'}`,
                                                severity: 'info'
                                            });
                                        }
                                    }}
                                />
                        </AccordionDetails>
                    </Accordion>
                </Box>
            )}

            {/* Reporte diario para exportar PDF - Solo visible para ADMIN (no MANAGER) */}
            {user?.role === 'ADMIN' && (
                <div className="rounded-xl shadow-sm border border-slate-200 p-2" style={{ margin: '0 12px', backgroundColor: '#ffffff' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <h3 className="text-sm font-semibold text-white" style={{ backgroundColor: '#1e3a8a', padding: '8px 12px', borderRadius: '6px', margin: 0 }}>
                            Exportar PDF
                        </h3>
                        {(() => {
                            const hasData = currentDailySummary && routeData;
                            const hasExportFunc = typeof exportFunction === 'function';

                            // ✅ Logs detallados para debugging
                            logger.debug('🔍 Verificando condiciones para botón PDF:', {
                                hasCurrentDailySummary: !!currentDailySummary,
                                hasRouteData: !!routeData,
                                hasData: hasData,
                                hasExportFunction: hasExportFunc,
                                exportFunctionType: typeof exportFunction,
                                currentDailySummary: currentDailySummary ? {
                                    vehicleId: currentDailySummary.vehicleId,
                                    date: currentDailySummary.date,
                                    vehicleName: currentDailySummary.vehicleName
                                } : null,
                                routeDataPoints: routeData?.route?.length || 0,
                                routeDataEvents: routeData?.events?.length || 0
                            });

                            if (!hasData) {
                                logger.debug('🔴 Botón PDF NO visible - faltan datos:', {
                                    hasCurrentDailySummary: !!currentDailySummary,
                                    hasRouteData: !!routeData
                                });
                                return false;
                            }

                            if (!hasExportFunc) {
                                logger.error('🔴 Botón PDF NO visible - exportFunction no disponible:', {
                                    exportFunctionType: typeof exportFunction,
                                    exportFunctionValue: exportFunction
                                });
                                return false;
                            }

                            logger.debug('✅ Botón PDF visible - todas las condiciones cumplidas');
                            return true;
                        })() && (
                                <Button
                                    variant="contained"
                                    size="small"
                                    aria-label="export-pdf-button"
                                    onClick={async (e) => {
                                        e.preventDefault();
                                        e.stopPropagation();

                                        setExportingPDF(true);

                                        if (process.env.NODE_ENV === 'development') {
                                            logger.debug('PDF export initiated', {
                                                timestamp: new Date().toISOString(),
                                                hasData: !!currentDailySummary && !!routeData,
                                                routePoints: routeData?.route?.length || 0
                                            });
                                        }

                                        try {
                                            // ✅ Validar que exportFunction existe
                                            if (typeof exportFunction !== 'function') {
                                                const errorMsg = 'exportFunction no está definido o no es una función';
                                                logger.error('❌ ERROR CRÍTICO:', errorMsg);
                                                logger.error('❌ exportFunction no disponible', {
                                                    exportFunctionType: typeof exportFunction,
                                                    exportFunctionValue: exportFunction
                                                });
                                                setSnackbar({
                                                    open: true,
                                                    message: `Error: ${errorMsg}. Por favor, recarga la página.`,
                                                    severity: 'error'
                                                });
                                                return;
                                            }

                                            if (process.env.NODE_ENV === 'development') {
                                                logger.debug('Exporting daily report', {
                                                    vehicleId: selectedVehicleId,
                                                    date: selectedDay,
                                                    routePoints: routeData?.route?.length || 0
                                                });
                                            }

                                            // ✅ CORRECCIÓN: Validación más robusta - verificar que routeData tenga puntos válidos
                                            const hasSession = currentDailySummary || selectedSession;
                                            const hasRouteData = routeData &&
                                                Array.isArray(routeData.route) &&
                                                routeData.route.length > 0;
                                            const hasData = hasSession && hasRouteData;

                                            if (!hasData) {
                                                const errorDetails = {
                                                    hasCurrentDailySummary: !!currentDailySummary,
                                                    hasSelectedSession: !!selectedSession,
                                                    hasSession,
                                                    hasRouteData: !!routeData,
                                                    routeDataIsArray: Array.isArray(routeData?.route),
                                                    routeDataRouteLength: routeData?.route?.length || 0,
                                                    routeDataEventsLength: routeData?.events?.length || 0,
                                                    selectedVehicleId,
                                                    selectedDay,
                                                    routeDataKeys: routeData ? Object.keys(routeData) : []
                                                };

                                                if (process.env.NODE_ENV === 'development') {
                                                    logger.warn('No data available for export', errorDetails);
                                                }

                                                // ✅ Mensaje más específico según qué falta
                                                let errorMessage = 'No hay datos disponibles para exportar.';
                                                if (!hasSession) {
                                                    errorMessage += ' Por favor, seleccione un vehículo y un día.';
                                                } else if (!hasRouteData) {
                                                    errorMessage += ' La ruta no tiene puntos GPS válidos.';
                                                }

                                                setSnackbar({
                                                    open: true,
                                                    message: errorMessage,
                                                    severity: 'warning'
                                                });
                                                return;
                                            }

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

                                            await exportFunction(exportContext, routeData, 'day', sessions.filter(s => s.vehicleId === selectedVehicleId && s.dateKey === selectedDay), eventDisplayMode);

                                            setSnackbar({
                                                open: true,
                                                message: 'PDF generado correctamente',
                                                severity: 'success'
                                            });

                                            if (process.env.NODE_ENV === 'development') {
                                                logger.info('PDF export completed successfully');
                                            }
                                        } catch (error: any) {
                                            const errorMsg = error?.message || String(error);
                                            const errorStack = error?.stack;
                                            const errorName = error?.name;

                                            logger.error('❌ [BOTÓN] Error completo al exportar PDF', {
                                                error: errorMsg,
                                                stack: errorStack,
                                                errorName: errorName,
                                                exportContextId: exportContext?.id,
                                                hasRouteData: !!routeData,
                                                routeDataRouteLength: routeData?.route?.length || 0,
                                                hasCurrentDailySummary: !!currentDailySummary,
                                                selectedVehicleId,
                                                selectedDay
                                            });

                                            logger.error('❌ [BOTÓN] Error al exportar PDF - Detalles completos:', {
                                                message: errorMsg,
                                                stack: errorStack,
                                                name: errorName,
                                                error,
                                                exportContext: exportContext ? {
                                                    id: exportContext.id,
                                                    vehicleId: exportContext.vehicleId,
                                                    vehicleName: exportContext.vehicleName
                                                } : null,
                                                routeData: routeData ? {
                                                    hasRoute: !!routeData.route,
                                                    routeLength: routeData.route?.length || 0,
                                                    hasEvents: !!routeData.events,
                                                    eventsLength: routeData.events?.length || 0,
                                                    keys: Object.keys(routeData)
                                                } : null,
                                                currentDailySummary: currentDailySummary ? {
                                                    vehicleId: currentDailySummary.vehicleId,
                                                    date: currentDailySummary.date,
                                                    vehicleName: currentDailySummary.vehicleName
                                                } : null
                                            });

                                            // ✅ Mensaje de error más informativo
                                            let userMessage = `Error al exportar PDF: ${errorMsg}`;
                                            if (errorMsg.includes('ruta no tiene puntos GPS')) {
                                                userMessage = 'La ruta no tiene puntos GPS válidos.';
                                            } else if (errorMsg.includes('sesión') || errorMsg.includes('ruta seleccionada')) {
                                                userMessage = 'Por favor, selecciona un vehículo y un día con datos disponibles.';
                                            }

                                            setSnackbar({
                                                open: true,
                                                message: userMessage,
                                                severity: 'error'
                                            });
                                        } finally {
                                            setExportingPDF(false);
                                        }
                                    }}
                                    disabled={exportingPDF}
                                    sx={{
                                        backgroundColor: '#3b82f6',
                                        color: 'white',
                                        '&:hover': {
                                            backgroundColor: '#2563eb'
                                        },
                                        '&.Mui-disabled': {
                                            backgroundColor: '#93c5fd',
                                            color: 'white'
                                        }
                                    }}
                                >
                                    {exportingPDF ? (
                                        <>
                                            <CircularProgress size={16} sx={{ mr: 1, color: 'white' }} />
                                            Generando PDF...
                                        </>
                                    ) : (
                                        <>📄 Exportar PDF</>
                                    )}
                                </Button>
                            )}
                    </div>
                </div>
            )
            }

            {/* ✅ MEJORA: Snackbar para mensajes (reemplazo de alert()) */}
            <Snackbar
                open={snackbar.open}
                autoHideDuration={6000}
                onClose={() => setSnackbar({ ...snackbar, open: false })}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
            >
                <Alert 
                    onClose={() => setSnackbar({ ...snackbar, open: false })} 
                    severity={snackbar.severity}
                    variant="filled"
                    sx={{ width: '100%' }}
                >
                    {snackbar.message}
                </Alert>
            </Snackbar>
        </div>
    );
};