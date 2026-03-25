import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import TableChartIcon from '@mui/icons-material/TableChart';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Pagination from '@mui/material/Pagination';
import Paper from '@mui/material/Paper';
import Snackbar from '@mui/material/Snackbar';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import { useQuery } from '@tanstack/react-query';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useLocation, useNavigate } from 'react-router-dom';
import { TelemetryAPI } from '../../api/telemetry-v2';
import { SESSION_ENDPOINTS, SPEED_ENDPOINTS } from '../../config/api';
import { getOrganizationId } from '../../config/organization';
import { useFormacionContextOptional } from '../../contexts/FormacionContext';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { usePDFExportOptions } from '../../contexts/PDFExportOptionsContext';
import { useVisorOperativo } from '../../contexts/VisorOperativoContext';
import { useAuth } from '../../hooks/useAuth';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { useNarratives } from '../../hooks/useNarratives';
import { useRouteExportFunction } from '../../hooks/useRouteExportFunction';
import { useSessionDaySync } from '../../hooks/useSessionDaySync';
import { useDailyReport, useSessionsData, useSessionsRanking, useSessionsTimeline, useStabilityDataForSession, useStabilityMeasurementsForSessions, useVisorBootstrap } from '../../hooks/useUnifiedDataLoader';
import { useVehicles } from '../../hooks/useVehicles';
import { apiService } from '../../services/api';
import { pdfExportService } from '../../services/pdfExportService';
import { StabilityDataPoint } from '../../types/stability';
import { formatDuration } from '../../utils/formatters';
import { normalizeBackendViolations } from '../../utils/kpiTransformers';
import { logger } from '../../utils/logger';
import { NarrativeViewer } from '../debug/NarrativeViewer';
import { DualTimelineViewer } from '../formacion/DualTimelineViewer';
import { EvaluateSessionModal, type SessionItemForEvaluation } from '../formacion/EvaluateSessionModal';
import { FormacionReportButton } from '../formacion/FormacionReportButton';
import { SaveCaseStudyModal } from '../formacion/SaveCaseStudyModal';
import { StabilityHUD3D } from '../formacion/StabilityHUD3D';
import { StabilityChartsPanel } from '../stability/StabilityChartsPanel';
import { PageLoadingMessage } from '../ui/PageLoadingMessage';
import { DailyTimelineContainer } from './DailyTimelineContainer';
import type {
    DailySummary,
    RoutePoint,
    Session,
    SessionListApiRow,
    SessionMapEvent,
    SessionRoutePayloadState
} from './sessionsAndRoutesTypes';

export type { DailySummary, Session } from './sessionsAndRoutesTypes';

// ✅ Hook movido a archivo separado para evitar problemas con Fast Refresh

interface SessionsAndRoutesViewProps {
    onSessionDataChange?: (session: Session, routeData: SessionRoutePayloadState | null) => void;
}

const FORMACION_VEHICLE_KEY = 'formacion_vehicleId';
const FORMACION_DATE_KEY = 'formacion_date';

/** Timeline del hook (ruta PDF + puntos 3D) */
type SessionsTimelineLike = {
    ruta?: {
        puntos?: Array<{ lat: number; lon?: number; lng?: number; timestamp?: string; speed?: number | null }>;
        eventosEstabilidad?: Array<Record<string, unknown>>;
        eventosVelocidad?: Array<Record<string, unknown>>;
    };
    timeline?: Array<{
        tMs?: number;
        timestamp?: string;
        speedKmh?: number;
        lat?: number;
        lon?: number;
        heading?: number;
        stability?: { lateralAccel?: number; longitudinalAccel?: number };
    }>;
    stabilityEvents?: Array<{ anchorIdx?: number; lateralAccel?: number; longitudinalAccel?: number }>;
};

type DailyReportMissionSegment = {
    type: string;
    startTime: string;
    endTime: string;
    durationSeconds: number;
    startLocation?: string;
    endLocation?: string;
};

type DailyReportMission = {
    sessionId?: string;
    vehicleName?: string;
    vehicleId?: string;
    startTime: string | Date;
    endTime: string | Date;
    totalDurationSeconds: number;
    totalDistanceMeters: number;
    timeline?: string[];
    notes?: string[];
    segments?: DailyReportMissionSegment[];
};

export const SessionsAndRoutesView: React.FC<SessionsAndRoutesViewProps> = ({ onSessionDataChange }) => {
    const _navigate = useNavigate();
    const location = useLocation();
    const theme = useTheme();
    const { user } = useAuth();
    // ✅ CORRECCIÓN P0: Usar hook unificado con paginación
    const exportFunction = useRouteExportFunction();  // ✅ Usar función de exportar
    const { filters, updateFilters, isLoading: filtersLoading, vehicles: globalVehicles } = useGlobalFilters();
    const formacionSyncDoneRef = useRef(false);

    // ✅ Sincronizar filtros desde localStorage en formacion/visor para habilitar bootstrap desde el primer render
    useEffect(() => {
        if (!location.pathname.includes('/formacion/visor') && !location.pathname.includes('/formacion/visor-operativo')) return;
        if (formacionSyncDoneRef.current) return;
        formacionSyncDoneRef.current = true;
        const storedVehicle = typeof localStorage !== 'undefined' ? localStorage.getItem(FORMACION_VEHICLE_KEY) : null;
        const storedDate = typeof localStorage !== 'undefined' ? localStorage.getItem(FORMACION_DATE_KEY) : null;
        const updates: Partial<{ vehicles: string[]; dateRange: { start: string; end: string } }> = {};
        if (storedVehicle && (!filters.vehicles || filters.vehicles.length === 0)) {
            updates.vehicles = [storedVehicle];
        }
        if (storedDate && (!filters.dateRange?.start || filters.dateRange.start === '')) {
            updates.dateRange = { start: storedDate, end: storedDate };
        }
        if (Object.keys(updates).length > 0) {
            updateFilters(updates);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filters.vehicles in updates; length/start sufficient
    }, [location.pathname, updateFilters, filters.vehicles?.length, filters.dateRange?.start]);

    // Persistir vehículo y fecha en localStorage cuando cambien en el visor (para restaurar en próxima visita)
    useEffect(() => {
        if (!location.pathname.includes('/formacion/visor') && !location.pathname.includes('/formacion/visor-operativo')) return;
        const vid = filters.vehicles?.[0];
        const start = filters.dateRange?.start;
        if (vid && typeof localStorage !== 'undefined') localStorage.setItem(FORMACION_VEHICLE_KEY, vid);
        if (start && typeof localStorage !== 'undefined') localStorage.setItem(FORMACION_DATE_KEY, start);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filters.vehicles stable; [0] sufficient
    }, [location.pathname, filters.vehicles?.[0], filters.dateRange?.start]);

    const { registerExportFunction, unregisterExportFunction, setIsExporting: setContextExporting } = usePDFExportContext();
    const { getOptions } = usePDFExportOptions();
    const { data: vehicles = [] } = useVehicles(); // ✅ Obtener lista de vehículos para nombres

    // ✅ CORRECCIÓN: Estado para rastrear si los datos iniciales están listos
    const [isInitialDataReady, setIsInitialDataReady] = useState(false);
    const initialLoadTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    // ✅ CORRECCIÓN: Efecto para detectar cuando los vehículos están disponibles
    useEffect(() => {
        // Limpiar timeout anterior si existe
        if (initialLoadTimeoutRef.current) {
            clearTimeout(initialLoadTimeoutRef.current);
            initialLoadTimeoutRef.current = null;
        }

        if (user?.organizationId) {
            if (globalVehicles.length > 0 || vehicles.length > 0) {
                // Si hay vehículos disponibles, marcar como listo
                if (!isInitialDataReady) {
                    logger.info('✅ Datos iniciales listos en visor', {
                        globalVehiclesCount: globalVehicles.length,
                        vehiclesCount: vehicles.length
                    });
                    setIsInitialDataReady(true);
                }
            } else if (!filtersLoading) {
                // Si no hay vehículos y no está cargando, esperar un poco más
                // Timeout de seguridad: después de 3 segundos, marcar como listo de todas formas
                initialLoadTimeoutRef.current = setTimeout(() => {
                    logger.info('⏰ Timeout de carga inicial, marcando como listo');
                    setIsInitialDataReady(true);
                }, 3000);
            }
        } else {
            // Si no hay usuario, resetear estado
            setIsInitialDataReady(false);
        }

        return () => {
            if (initialLoadTimeoutRef.current) {
                clearTimeout(initialLoadTimeoutRef.current);
            }
        };
    }, [user?.organizationId, globalVehicles.length, vehicles.length, filtersLoading, isInitialDataReady]);

    type CachedRouteEntry = {
        route: Array<{ lat: number; lng: number; speed: number; timestamp: Date; sessionId?: string }>;
        events: SessionMapEvent[];
        session: Record<string, unknown>;
        stats: {
            validRoutePoints: number;
            validEvents: number;
            totalGpsPoints: number;
            totalEvents: number;
            skippedJumps?: number;
            maxDistanceBetweenPoints?: number;
        };
    };
    const sessionRouteCache = useRef<Map<string, CachedRouteEntry>>(new Map());

    // ✅ CORRECCIÓN P0: Eliminar estados duplicados - usar filtros globales directamente
    // selectedVehicleId y selectedDay ahora se derivan de filters
    const selectedVehicleId = filters.vehicles && filters.vehicles.length > 0 ? filters.vehicles[0] : '';
    const selectedDay = filters.dateRange?.start || '';

    // Estado para paginación
    const [page, setPage] = useState(1);
    const limit = 50;

    // ✅ Bootstrap: una sola petición cuando hay vehículo y fecha (menos round-trips)
    const useBootstrap = !!(selectedVehicleId && filters.dateRange?.start);
    // ✅ FIX: Pedir solo el día seleccionado (from=to=selectedDay) para que las 50 sesiones sean de ese día y no de un rango amplio donde solo 2-3 días caben en la primera página
    const requestDay = filters.dateRange?.start || '';
    const {
        sessions: bootstrapSessions,
        pagination: bootstrapPagination,
        dailySummary: bootstrapDailySummary,
        data: bootstrapData,
        isLoading: bootstrapLoading
    } = useVisorBootstrap({
        vehicleId: selectedVehicleId,
        from: requestDay,
        to: requestDay,
        page,
        limit,
        enabled: !!user?.organizationId && useBootstrap
    });

    // ✅ useSessionsData siempre habilitado cuando hay org: si bootstrap falla (401, etc.) usamos API como fallback
    const {
        data: sessionsDataFromApi,
        isLoading: sessionsLoadingFromApi,
        pagination: paginationFromApi,
        hasMore: hasMoreFromApi
    } = useSessionsData({
        page,
        limit,
        enabled: !!user?.organizationId,
        // ✅ FIX: Mismo día único para que la API devuelva sesiones del día seleccionado, no de un rango amplio
        additionalParams: selectedVehicleId && requestDay
            ? {
                vehicleId: selectedVehicleId,
                startDate: requestDay,
                endDate: requestDay
            }
            : undefined
    });

    // Preferir bootstrap cuando hay datos; si bootstrap falla o no ha cargado, usar API
    // ✅ FIX (logs): cuando la fuente es API, useSessionsData devuelve { sessions, pagination }; usar .sessions para que downstream reciba siempre un array
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sessionsDataRaw derived from bootstrap/API
    const sessionsDataRaw = useBootstrap && bootstrapData && (bootstrapSessions?.length !== undefined)
        ? bootstrapSessions
        : (Array.isArray(sessionsDataFromApi)
            ? sessionsDataFromApi
            : ((sessionsDataFromApi as { sessions?: unknown[] } | null | undefined)?.sessions ?? []));
    // #region agent log
    useEffect(() => {
        const _rawLen = Array.isArray(sessionsDataRaw) ? sessionsDataRaw.length : (sessionsDataRaw ? -1 : 0);
    }, [useBootstrap, filters.dateRange?.start, filters.dateRange?.end, selectedVehicleId, sessionsDataRaw, bootstrapData, bootstrapSessions]);
    // #endregion
    const sessionsLoading = useBootstrap && bootstrapLoading ? bootstrapLoading : sessionsLoadingFromApi;
    const pagination = (useBootstrap && bootstrapPagination ? bootstrapPagination : paginationFromApi) as { page?: number; limit?: number; total?: number; totalPages?: number; hasMore?: boolean } | null;
    const hasMore = useBootstrap && bootstrapPagination ? (bootstrapPagination.hasMore ?? false) : hasMoreFromApi;

    // ✅ CORRECCIÓN: Asegurar que sessionsData siempre sea un array
    const sessionsData = useMemo(() => {
        // Si es undefined o null, retornar array vacío
        if (!sessionsDataRaw) {
            return [];
        }

        // Si ya es un array, retornarlo directamente
        if (Array.isArray(sessionsDataRaw)) {
            return sessionsDataRaw;
        }

        // Si es un objeto con propiedad 'sessions'
        if (typeof sessionsDataRaw === 'object' && 'sessions' in sessionsDataRaw) {
            const sessions = sessionsDataRaw.sessions;
            return Array.isArray(sessions) ? sessions : [];
        }

        // Si es un objeto pero no tiene 'sessions', puede ser que sea el objeto completo de respuesta
        if (typeof sessionsDataRaw === 'object' && 'data' in sessionsDataRaw) {
            const data = sessionsDataRaw.data;
            if (Array.isArray(data)) {
                return data;
            }
            if (data && typeof data === 'object' && 'sessions' in data) {
                return Array.isArray(data.sessions) ? data.sessions : [];
            }
        }

        // Cualquier otro caso: loggear y retornar array vacío
        logger.warn('sessionsDataRaw tiene formato inesperado:', sessionsDataRaw);
        return [];
    }, [sessionsDataRaw]);

    // Convertir sessionsData a formato Session[]
    const sessions = useMemo(() => {
        if (!Array.isArray(sessionsData)) {
            return [];
        }
        const t = (s: SessionListApiRow) => s.startTime ?? s.startedAt ?? '';
        const e = (s: SessionListApiRow) => s.endTime ?? s.endedAt ?? '';
        return (sessionsData as SessionListApiRow[]).map((s) => {
            const summary = s.summary;
            const durationSec = s.durationSeconds ?? summary?.durationSeconds ?? (summary?.durationMinutes != null ? Math.round(summary.durationMinutes * 60) : 0);
            const dist = s.distance ?? summary?.distanceKm ?? summary?.km ?? 0;
            return {
                id: s.id || s.sessionId,
                vehicleId: s.vehicleId,
                vehicleName: s.vehicleName || (s.Vehicle?.name) || 'Vehículo',
                startTime: t(s),
                endTime: e(s),
                startDateIso: s.startDateIso || (t(s) ? new Date(t(s)).toISOString().split('T')[0] : ''),
                endDateIso: s.endDateIso || (e(s) ? new Date(e(s)).toISOString().split('T')[0] : ''),
                dateKey: s.dateKey || (t(s) ? new Date(t(s)).toISOString().split('T')[0] : ''),
                duration: s.duration || summary?.duration || '00:00:00',
                durationSeconds: durationSec,
                distance: dist,
                status: s.status || 'completed',
                route: (Array.isArray(s.route) ? s.route : []) as RoutePoint[],
                events: (Array.isArray(s.events) ? s.events : []) as SessionMapEvent[],
                avgSpeed: s.avgSpeed ?? summary?.avgSpeed ?? 0,
                maxSpeed: s.maxSpeed ?? summary?.maxSpeed ?? 0
            } as Session;
        });
    }, [sessionsData]);

    // ✅ Ref para mantener las sesiones
    const sessionsRef = useRef<Session[]>([]);
    useEffect(() => {
        sessionsRef.current = sessions;
    }, [sessions]);

    const [selectedSession, _setSelectedSession] = useState<Session | null>(null);
    const [selectedSessionId, setSelectedSessionId] = useState<string>('');
    const [routeData, setRouteData] = useState<CachedRouteEntry | null>(null);
    const [_loadingRoute, setLoadingRoute] = useState(false);

    // ✅ MEJORA: Estado para Snackbar (reemplazo de alert())
    const [snackbar, setSnackbar] = useState<{
        open: boolean;
        message: string;
        severity: 'error' | 'success' | 'info' | 'warning';
    }>({ open: false, message: '', severity: 'info' });

    // ✅ MEJORA: Estado para indicador de progreso en exportación PDF
    const [exportingPDF, _setExportingPDF] = useState(false);

    // Estado para modales de formación
    const [saveCaseModalOpen, setSaveCaseModalOpen] = useState(false);
    const [evaluateModalOpen, setEvaluateModalOpen] = useState(false);

    // ✅ Petición explícita de sesiones del día al abrir "Evaluar sesión": evita depender del bootstrap y muestra hora inicio/fin, duración, km y eventos por sesión
    const { data: sessionsForEvaluateModal } = useQuery({
        queryKey: ['sessions-for-evaluate-modal', selectedVehicleId, selectedDay],
        queryFn: () => TelemetryAPI.getSessions({
            from: selectedDay ?? '',
            to: selectedDay ?? '',
            vehicleId: selectedVehicleId ?? '',
            limit: 50
        }),
        enabled: evaluateModalOpen && !!selectedVehicleId && !!selectedDay,
        staleTime: 30 * 1000,
        gcTime: 2 * 60 * 1000
    });

    // Estado para gráficas avanzadas
    const [chartsExpanded, setChartsExpanded] = useState(false);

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
    const [dailySummariesLoading, setDailySummariesLoading] = useState(false);
    const [_calendarDate, _setCalendarDate] = useState<Date | null>(null);
    const viewMode = 'day' as const; // Siempre modo día completo

    // ✅ Sincronizar dailySummaries desde bootstrap cuando usamos bootstrap
    useEffect(() => {
        if (!useBootstrap || !bootstrapDailySummary?.length) return;
        setDailySummariesLoading(false);
        const summaries: DailySummary[] = bootstrapDailySummary.map(s => ({
            vehicleId: s.vehicleId,
            vehicleName: s.vehicleName,
            date: s.date,
            displayDate: new Date(`${s.date}T00:00:00`).toLocaleDateString('es-ES'),
            sessionIds: s.sessionIds,
            totalDistanceKm: s.totalDistanceKm,
            totalDurationSeconds: s.totalDurationSeconds,
            totalEvents: s.totalEvents,
            severity: s.severity,
            avgSpeed: s.avgSpeed,
            maxSpeed: s.maxSpeed
        })).sort((a, b) => {
            if (a.date === b.date) return a.vehicleName.localeCompare(b.vehicleName);
            return new Date(b.date).getTime() - new Date(a.date).getTime();
        });
        setDailySummaries(summaries);
    }, [useBootstrap, bootstrapDailySummary]);


    const [narrativesExpanded, setNarrativesExpanded] = useState(false);
    // ✅ Estado vista básica/avanzada (compartido con barra de filtros vía VisorOperativoContext)
    const { useAdvancedTimeline, setUseAdvancedTimeline: _setUseAdvancedTimeline } = useVisorOperativo();
    /** Índice actual del timeline principal (vista avanzada), para sincronizar HUD 3D con scrubber/reproducción */
    const [primaryTimelineCurrentIdx, setPrimaryTimelineCurrentIdx] = useState<number | null>(null);

    // ✅ CORRECCIÓN P2: Calcular sessionIds para timeline (movido a DailyTimelineContainer)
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

        // Estado de carga (sin dailySummaries ni sessions) → debug; si ya hay datos pero no coinciden → warn
        const isLikelyLoading = dailySummaries.length === 0 && sessions.length === 0;
        if (isLikelyLoading) {
            logger.debug('⚠️ timelineSessionIds: Sin sesiones (posible carga)', {
                selectedVehicleId,
                selectedDay,
                dailySummariesCount: dailySummaries.length,
                sessionsCount: sessions.length
            });
        } else {
            const warnKey = `${selectedVehicleId}|${selectedDay}|${dailySummaries.length}|${sessions.length}`;
            if (missingTimelineWarnKeyRef.current !== warnKey) {
                missingTimelineWarnKeyRef.current = warnKey;
                logger.warn('⚠️ timelineSessionIds: No se encontraron sesiones para el día seleccionado', {
                    selectedVehicleId,
                    selectedDay,
                    dailySummariesCount: dailySummaries.length,
                    dailySummariesDates: dailySummaries.map(s => s.date).slice(0, 10),
                    sessionsCount: sessions.length,
                    sessionsDateKeys: [...new Set(sessions.map(s => s.dateKey))].slice(0, 10),
                    matchingSummaries: dailySummaries.filter(s => s.vehicleId === selectedVehicleId).map(s => ({ date: s.date, sessionIdsCount: s.sessionIds?.length || 0 })),
                    matchingSessions: sessions.filter(s => s.vehicleId === selectedVehicleId).map(s => ({ dateKey: s.dateKey, id: s.id })).slice(0, 5)
                });
            }
        }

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

    // ✅ Sincronizar días con sesiones al contexto para marcar el calendario (solo en rutas de formación).
    // Actualizar siempre que tengamos más días que los actuales (o no haya fecha): así no pisamos el rango de 5 meses con el mes del día elegido.
    const formacionContext = useFormacionContextOptional();
    const { setDaysWithSessions, daysWithSessions: currentDaysInCalendar } = formacionContext ?? {};
    useEffect(() => {
        if (!location.pathname.includes('/formacion/visor') && !location.pathname.includes('/formacion/visor-operativo')) return;
        if (!setDaysWithSessions) return;
        if (!selectedVehicleId || !dailySummaries.length) {
            setDaysWithSessions([]);
            // #region agent log
            // #endregion
            return;
        }
        const dates = dailySummaries
            .filter(s => s.vehicleId === selectedVehicleId)
            .map(s => s.date)
            .filter(Boolean)
            .sort();
        const hasDateSelected = !!filters.dateRange?.start;
        if (hasDateSelected && dates.length <= (currentDaysInCalendar?.length ?? 0)) {
            return;
        }
        setDaysWithSessions(dates);
        // #region agent log
        // #endregion
    }, [location.pathname, selectedVehicleId, dailySummaries, setDaysWithSessions, filters.dateRange?.start, currentDaysInCalendar?.length]);

    // ✅ Registrar en la barra de filtros el callback "Añadir nuevo caso" (abre modal guardar caso) cuando estamos en visor formación
    const registerAddCaseHandler = formacionContext?.registerAddCaseHandler;
    const registerEvaluateHandler = formacionContext?.registerEvaluateHandler;
    const isFormacionVisor = location.pathname.includes('/formacion/visor') || location.pathname.includes('/formacion/visor-operativo');
    useEffect(() => {
        if (!registerAddCaseHandler || !isFormacionVisor) return;
        registerAddCaseHandler(() => setSaveCaseModalOpen(true));
        return () => registerAddCaseHandler(null);
    }, [registerAddCaseHandler, isFormacionVisor]);
    useEffect(() => {
        if (!registerEvaluateHandler || !isFormacionVisor) return;
        registerEvaluateHandler(() => setEvaluateModalOpen(true));
        return () => registerEvaluateHandler(null);
    }, [registerEvaluateHandler, isFormacionVisor]);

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

    //✅ sessionIds y hooks de timeline/narratives MOVIDOS a DailyTimelineContainer
    // ✅ CORRECCIÓN: Agregar hook de timeline para obtener timelineData
    const { timelineData } = useSessionsTimeline({
        sessionIds: timelineSessionIds,
        enabled: timelineSessionIds.length > 0
    });

    // Reset índice del timeline cuando cambia vehículo o día (HUD 3D usa punto medio hasta que el player reporte)
    useEffect(() => {
        setPrimaryTimelineCurrentIdx(null);
    }, [selectedVehicleId, selectedDay]);

    // ✅ NUEVO: Obtener datos completos de estabilidad para gráficas avanzadas
    // Usar la primera sesión del día para obtener datos completos
    const firstSessionId = timelineSessionIds.length > 0 ? timelineSessionIds[0] : undefined;
    const { stabilityData: fullStabilityData, isLoading: loadingStabilityData } = useStabilityDataForSession({
        sessionId: firstSessionId,
        enabled: !!firstSessionId && (chartsExpanded || useAdvancedTimeline), // Gráficas o HUD 3D en vista avanzada
        limit: 5000 // Limitar a 5000 puntos para performance
    });

    // Mediciones de estabilidad de TODAS las sesiones del timeline (para HUD 3D en vista avanzada)
    const { measurements: mergedStabilityMeasurements } = useStabilityMeasurementsForSessions({
        sessionIds: timelineSessionIds,
        enabled: useAdvancedTimeline && timelineSessionIds.length > 0,
        limitPerSession: 5000
    });

    // ✅ NUEVO: Convertir datos completos de estabilidad a StabilityDataPoint[]
    const stabilityDataForCharts = useMemo<StabilityDataPoint[]>(() => {
        // Prioridad 1: Usar datos completos de estabilidad si están disponibles
        if (fullStabilityData?.measurements && fullStabilityData.measurements.length > 0) {
            return fullStabilityData.measurements.map(m => {
                // Correlacionar con GPS si está disponible
                const gpsPoint = fullStabilityData.gpsData?.find(g =>
                    Math.abs(new Date(g.timestamp).getTime() - new Date(m.timestamp).getTime()) < 1000
                );

                return {
                    timestamp: m.timestamp,
                    time: new Date(m.timestamp).getTime(),
                    ax: m.ax,
                    ay: m.ay,
                    az: m.az,
                    gx: m.gx,
                    gy: m.gy,
                    gz: m.gz,
                    roll: m.roll,
                    pitch: m.pitch,
                    yaw: m.yaw,
                    si: m.si,
                    sif: m.sif,
                    accmag: m.accmag,
                    lat: gpsPoint?.latitude,
                    lon: gpsPoint?.longitude,
                    speed: gpsPoint?.speed
                } as StabilityDataPoint;
            });
        }

        // Fallback: Usar datos del timeline si no hay datos completos disponibles
        type TlRow = { tMs: number; timestamp?: string; stability?: { longitudinalAccel?: number; lateralAccel?: number; verticalAccel?: number }; lat?: number; lon?: number; speedKmh?: number | null };
        const timelineDataTyped = timelineData as { siSeries?: Array<{ tMs: number; si: number | null }>; timeline?: TlRow[] } | null | undefined;
        if (!timelineDataTyped?.siSeries || !timelineDataTyped?.timeline) {
            return [];
        }

        return timelineDataTyped.siSeries
            .map((siPoint: { tMs: number; si: number | null }, _idx: number) => {
                if (siPoint.si === null || siPoint.si === undefined) {
                    return null;
                }

                const timelinePoint = timelineDataTyped.timeline!.find((p) => Math.abs(p.tMs - siPoint.tMs) < 100);

                return {
                    timestamp: timelinePoint?.timestamp || new Date(siPoint.tMs).toISOString(),
                    time: siPoint.tMs,
                    si: siPoint.si,
                    // Valores por defecto (datos limitados del timeline)
                    ax: timelinePoint?.stability?.longitudinalAccel || 0,
                    ay: timelinePoint?.stability?.lateralAccel || 0,
                    az: timelinePoint?.stability?.verticalAccel || 0,
                    gx: 0,
                    gy: 0,
                    gz: 0,
                    roll: 0,
                    pitch: 0,
                    yaw: 0,
                    accmag: 0,
                    sif: null,
                    lat: timelinePoint?.lat,
                    lon: timelinePoint?.lon,
                    speed: timelinePoint?.speedKmh || null
                } as StabilityDataPoint;
            })
            .filter((point: StabilityDataPoint | null): point is StabilityDataPoint => point !== null);
    }, [fullStabilityData, timelineData]);

    const stabilityDataForChartsRef = useRef<StabilityDataPoint[]>([]);
    useEffect(() => {
        stabilityDataForChartsRef.current = stabilityDataForCharts;
    }, [stabilityDataForCharts]);

    const {
        narrativas,
        isLoading: loadingNarrativas,
        error: errorNarrativas
    } = useNarratives({
        sessionIds: timelineSessionIds,
        enabled: narrativesExpanded && timelineSessionIds.length > 0
    });

    // ✅ CORRECCIÓN P2: Usar hook unificado para daily report
    const {
        missions: _dailyMissions = [],
        isLoading: _loadingDailyReport,
        error: dailyReportQueryError
    } = useDailyReport({
        vehicleId: selectedVehicleId,
        date: selectedDay,
        enabled: !!user?.organizationId && !!selectedVehicleId && !!selectedDay && user?.role === 'ADMIN'
    });

    // Convertir error de React Query a string para compatibilidad
    const _dailyReportError: string | null = dailyReportQueryError != null
        ? ((dailyReportQueryError as unknown) instanceof Error
            ? (dailyReportQueryError as unknown as Error).message
            : String(dailyReportQueryError))
        : null;
    const [generatingAllReports, setGeneratingAllReports] = useState(false);
    const [_reportGenerationProgress, setReportGenerationProgress] = useState<{
        current: number;
        total: number;
        currentDate: string;
    } | null>(null);

    // ✅ CORRECCIÓN P2: Usar hook unificado para ranking
    const [rankingMetric, _setRankingMetric] = useState<'events' | 'distance' | 'duration' | 'speed'>('events');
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
    const [eventDisplayMode, _setEventDisplayMode] = useState<EventDisplayMode>('none');
    const [_mapEvents, setMapEvents] = useState<Record<string, any>[]>([]);
    const [_mapEventsLoading, setMapEventsLoading] = useState(false);
    const [_mapEventsError, setMapEventsError] = useState<string | null>(null);

    // ✅ Mantener compatibilidad con código existente
    const _showEventsOnMap = eventDisplayMode !== 'none';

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
    // Carga inicial: sessions (useSessionsData) + daily-summary (este efecto). Valorar bootstrap único que devuelva ambos en una respuesta.
    const lastLoadRef = useRef<string>('');
    const isLoadingRef = useRef<boolean>(false);
    const timeoutRef = useRef<NodeJS.Timeout | null>(null);
    /** Caché por vehículo (máx. 5) para no refetch al cambiar entre 4–5 vehículos cuando no hay fecha seleccionada */
    const dailySummaryCacheRef = useRef<Map<string, { from: string; to: string; summaries: DailySummary[] }>>(new Map());
    const dailySummaryRetryStateRef = useRef<Map<string, { failures: number; nextRetryAt: number }>>(new Map());
    const missingTimelineWarnKeyRef = useRef<string>('');
    const updateFiltersRef = useRef(updateFilters);
    updateFiltersRef.current = updateFilters;

    const loadDailySummaries = useCallback(async () => {
        if (useBootstrap && bootstrapData && (bootstrapDailySummary?.length !== undefined)) {
            setDailySummariesLoading(false);
            return;
        }

        if (!selectedVehicleId) {
            logger.debug('⚠️ loadDailySummaries: No hay selectedVehicleId, manteniendo dailySummaries existentes', {
                dailySummariesCount: dailySummaries.length,
                dailySummariesDates: dailySummaries.map(s => s.date)
            });
            lastLoadRef.current = '';
            isLoadingRef.current = false;
            setDailySummariesLoading(false);
            return;
        }

        let from: string | undefined = filters.dateRange?.start || undefined;
        let to: string | undefined = filters.dateRange?.end || undefined;

        const isSingleDayMode = !to || to === from;
        if (from && isSingleDayMode) {
            const [y, m] = from.split('-').map(Number);
            const firstDay = `${y}-${String(m).padStart(2, '0')}-01`;
            const lastDayOfMonth = new Date(y, m, 0);
            to = `${lastDayOfMonth.getFullYear()}-${String(lastDayOfMonth.getMonth() + 1).padStart(2, '0')}-${String(lastDayOfMonth.getDate()).padStart(2, '0')}`;
            from = firstDay;
        } else if (!from && selectedVehicleId) {
            const now = new Date();
            const toY = now.getFullYear();
            const toM = now.getMonth() + 1;
            const lastDayCur = new Date(toY, toM, 0);
            to = `${toY}-${String(toM).padStart(2, '0')}-${String(lastDayCur.getDate()).padStart(2, '0')}`;
            const fromDate = new Date(now.getFullYear(), now.getMonth() - 5, 1);
            const fromY = fromDate.getFullYear();
            const fromM = fromDate.getMonth() + 1;
            from = `${fromY}-${String(fromM).padStart(2, '0')}-01`;
        }

        if (!from || !to) {
            logger.debug('No hay fechas disponibles para cargar resúmenes diarios', { from, to, hasDateRange: !!filters.dateRange, dateRangeStart: filters.dateRange?.start, dateRangeEnd: filters.dateRange?.end, selectedVehicleId, selectedDay: selectedDay });
            isLoadingRef.current = false;
            setDailySummariesLoading(false);
            return;
        }

        // Evitar rangos invertidos que producen bucles (ej: from > to)
        if (from > to) {
            logger.warn('Rango invertido detectado en daily-summary, normalizando a un solo día', { from, to, selectedVehicleId, selectedDay });
            to = from;
        }

        const loadKey = `${selectedVehicleId}-${from}-${to}`;
        const isNoDateMode = !filters.dateRange?.start;
        const retryState = dailySummaryRetryStateRef.current.get(loadKey);
        const now = Date.now();
        const canRetrySameKey = !!retryState && now >= retryState.nextRetryAt;

        if (retryState && !canRetrySameKey) {
            logger.debug('Cooldown de retry activo para daily-summary', {
                loadKey,
                failures: retryState.failures,
                retryInMs: retryState.nextRetryAt - now
            });
            isLoadingRef.current = false;
            setDailySummariesLoading(false);
            return;
        }

        if (isNoDateMode) {
            const cached = dailySummaryCacheRef.current.get(selectedVehicleId);
            if (cached && cached.from === from && cached.to === to) {
                setDailySummaries(cached.summaries);
                lastLoadRef.current = loadKey;
                isLoadingRef.current = false;
                setDailySummariesLoading(false);
                return;
            }
        }

        if ((lastLoadRef.current === loadKey && !canRetrySameKey) || isLoadingRef.current) {
            logger.debug('Evitando llamada duplicada a daily-summary', { loadKey, isLoading: isLoadingRef.current, canRetrySameKey });
            setDailySummariesLoading(isLoadingRef.current);
            return;
        }

        lastLoadRef.current = loadKey;
        isLoadingRef.current = true;
        setDailySummariesLoading(true);

        try {
            const { TelemetryAPI } = await import('../../api/telemetry-v2');
            const backendSummaries = await TelemetryAPI.getDailySummary({
                from,
                to,
                vehicleId: selectedVehicleId || undefined
            });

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
                if (a.date === b.date) return a.vehicleName.localeCompare(b.vehicleName);
                return new Date(b.date).getTime() - new Date(a.date).getTime();
            });

            logger.debug('Estableciendo dailySummaries', { count: summaries.length, dates: summaries.map(s => s.date), selectedVehicleId, selectedDay });
            dailySummaryRetryStateRef.current.delete(loadKey);
            setDailySummaries(summaries);
            if (isNoDateMode && selectedVehicleId) {
                const cache = dailySummaryCacheRef.current;
                cache.set(selectedVehicleId, { from, to, summaries });
                if (cache.size > 5) {
                    const firstKey = cache.keys().next().value;
                    if (firstKey !== undefined) cache.delete(firstKey);
                }
            }
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
            timeoutRef.current = setTimeout(() => {
                logger.debug('Post-setDailySummaries', { dailySummariesCount: summaries.length, selectedVehicleId, selectedDay });
                timeoutRef.current = null;
            }, 100);
            isLoadingRef.current = false;
            setDailySummariesLoading(false);
        } catch (error) {
            const currentRetry = dailySummaryRetryStateRef.current.get(loadKey);
            const failures = (currentRetry?.failures ?? 0) + 1;
            const retryDelayMs = Math.min(120000, 5000 * (2 ** Math.min(failures - 1, 4)));
            dailySummaryRetryStateRef.current.set(loadKey, {
                failures,
                nextRetryAt: Date.now() + retryDelayMs
            });

            logger.error('Error cargando resúmenes diarios del backend', { error, loadKey, failures, retryDelayMs });
            // Mantener el último estado para evitar flashes y bucles de "sin sesiones" por timeout transitorio.
            isLoadingRef.current = false;
            setDailySummariesLoading(false);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dailySummaries/selectedDay in callback; filter params sufficient
    }, [selectedVehicleId, filters.dateRange?.start, filters.dateRange?.end, useBootstrap, bootstrapData, bootstrapDailySummary?.length]);

    useEffect(() => {
        loadDailySummaries();
        return () => {
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
            }
        };
    }, [loadDailySummaries]);

    const sessionDayIdentifier = useMemo(() => {
        if (!selectedVehicleId || !selectedDay) {
            return null;
        }
        return `day-${selectedVehicleId}-${selectedDay}`;
    }, [selectedVehicleId, selectedDay]);

    // ✅ Cargar eventos de velocidad
    // NOTA: Este endpoint devuelve excesos agrupados por episodios (backend usa agruparPorEpisodios)
    // La fuente de verdad es el backend que agrupa múltiples excesos en episodios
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
            // para mostrar TODOS los excesos del día (sin filtros adicionales)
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
            // Sin forceRefresh en carga inicial; usar caché. Añadir forceRefresh solo en "Actualizar"
            type ViolationRow = {
                id?: string;
                violationType: string;
                lat?: string | number;
                lng?: string | number;
                timestamp?: string;
                speed?: number;
                speedLimit?: number;
                roadType?: string;
                vehicleId?: string;
                vehicleName?: string;
                rotativoOn?: boolean;
                inPark?: boolean;
                excess?: number;
                durationSeconds?: number;
                distanceKm?: number;
                totalViolations?: number;
                avgExcess?: number;
                avgSpeed?: number;
            };
            const response = await apiService.get<{
                violations: ViolationRow[];
                stats?: Record<string, unknown>;
                summary?: Record<string, unknown>;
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

            logger.info('Excesos extraídos', {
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
            // FUENTE DE VERDAD: El backend agrupa excesos por episodios (agruparPorEpisodios)
            // Cada episodio representa múltiples excesos agrupados espacial y temporalmente
            // 
            // Pasos de normalización:
            // 1. Usar normalizeBackendViolations para filtrar tipos válidos (grave/moderada/leve)
            // 2. Filtrar coordenadas válidas (lat/lng dentro de rangos válidos)
            const normalizedViolations = normalizeBackendViolations(violations)
                .filter((v) =>
                    v.lat && v.lng &&
                    !isNaN(Number(v.lat)) && !isNaN(Number(v.lng)) &&
                    Number(v.lat) >= -90 && Number(v.lat) <= 90 &&
                    Number(v.lng) >= -180 && Number(v.lng) <= 180
                );

            logger.info('Excesos normalizados y filtrados', {
                totalFromBackend: violations.length,
                afterFilteringCorrecto: violations.filter((v) =>
                    v.violationType === 'grave' || v.violationType === 'moderada' || v.violationType === 'leve'
                ).length,
                afterFilteringCoords: normalizedViolations.length,
                correctoExcluded: violations.filter((v) => v.violationType === 'correcto').length,
                sampleViolation: normalizedViolations[0] ? {
                    id: normalizedViolations[0].id,
                    type: normalizedViolations[0].violationType,
                    speed: normalizedViolations[0].speed,
                    hasCoords: !!(normalizedViolations[0].lat && normalizedViolations[0].lng)
                } : null
            });

            const speedEvents = normalizedViolations.map((violation) => ({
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
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('Error cargando eventos de velocidad', {
                error: msg,
                sessionId: sessionDayIdentifier
            });
            setMapEvents([]);
            setMapEventsError(msg || 'Error desconocido cargando eventos de velocidad.');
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

            type EventsSummaryCluster = {
                id?: string;
                lat: number;
                lng: number;
                events?: SessionMapEvent[];
                dominantSeverity?: string;
                frequency?: number;
                temporalFrequency?: number;
                timeSpan?: { start?: string };
            };
            const response = await apiService.get<{
                clusters: EventsSummaryCluster[];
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
            const aggregated = clusters.map((cluster) => {
                const representative = cluster.events?.[0];
                const dominantSeverity = (cluster.dominantSeverity || representative?.severity || 'medium').toString().toLowerCase();

                // ✅ CORRECCIÓN: Extraer todos los eventos del cluster (no solo el representativo)
                const allClusterEvents = cluster.events || [];

                // ✅ CORRECCIÓN: Extraer vehículos únicos de todos los eventos del cluster
                const vehicleIds = new Set<string>();
                const vehicleNames = new Set<string>();
                allClusterEvents.forEach((evt) => {
                    const vid = evt.vehicleId as string | undefined;
                    const vname = evt.vehicleName as string | undefined;
                    const sid = evt.session_id as string | undefined;
                    if (vid) vehicleIds.add(vid);
                    if (vname) vehicleNames.add(vname);
                    if (!vid && sid) vehicleIds.add(sid);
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
                    groupedEvents: (representative as { _groupedEvents?: string[] })?._groupedEvents || cluster.events?.map((evt) => evt.id as string | undefined).filter(Boolean),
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
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            logger.error('Error cargando eventos agrupados', {
                error: msg,
                sessionId: sessionDayIdentifier
            });
            setMapEvents([]);
            setMapEventsError(msg || 'Error desconocido cargando eventos agrupados.');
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

    const _getSessionStatus = (session: { status?: string }): 'completed' | 'active' | 'interrupted' => {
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

    useSessionDaySync({
        selectedVehicleId,
        dailySummaries,
        selectedDay,
        dateRangeEnd: filters.dateRange?.end,
        updateFiltersRef,
        onClearRoute: useCallback(() => setRouteData(null), [])
    });

    // ✅ Usar useMemo para calcular el summary una sola vez y evitar recargas
    const currentSummary = useMemo(() => {
        if (!selectedVehicleId || !selectedDay) return null;
        return dailySummaries.find(
            summary => summary.vehicleId === selectedVehicleId && summary.date === selectedDay
        );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dailySummaries via hash
    }, [selectedVehicleId, selectedDay, dailySummariesHash]); // ✅ Usar hash en lugar del array completo

    // ✅ Crear hash estable de sessionIds del summary para evitar recargas
    const summarySessionIdsHash = useMemo(() => {
        if (!currentSummary?.sessionIds || currentSummary.sessionIds.length === 0) return '';
        return currentSummary.sessionIds.sort().join(',');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- currentSummary.sessionIds via join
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sessions via length/hash
    }, [selectedVehicleId, selectedDay, summarySessionIdsHash, sessions.length]); // ✅ Usar hash del summary

    // ✅ Lista de sesiones del día para el modal: priorizar petición explícita (hora inicio/fin, duración, km, eventos por sesión); si no, usar sesiones en memoria o fallback por resumen
    const sessionsOfDayForModal = useMemo((): SessionItemForEvaluation[] => {
        if (!selectedVehicleId || !selectedDay) return [];
        const summary = dailySummaries.find(s => s.vehicleId === selectedVehicleId && s.date === selectedDay);
        const sessionIds = summary?.sessionIds ?? [];
        const idSet = new Set(sessionIds.map((id: string) => String(id).toLowerCase()));
        const vehicleName = summary?.vehicleName ?? '';

        // ✅ Prioridad 1: datos de la petición explícita al abrir el modal (cada sesión con su startedAt, endedAt, summary)
        if (Array.isArray(sessionsForEvaluateModal) && sessionsForEvaluateModal.length > 0) {
            const sorted = [...sessionsForEvaluateModal].sort((a, b) => {
                const ta = a.startedAt ? new Date(a.startedAt).getTime() : 0;
                const tb = b.startedAt ? new Date(b.startedAt).getTime() : 0;
                return ta - tb;
            });
            type EvaluateModalSessionDto = {
                id: string;
                vehicleId: string;
                dateKey?: string;
                startedAt?: string;
                endedAt?: string | null;
                summary?: {
                    durationMinutes?: number;
                    km?: number;
                    avgSpeed?: number;
                    maxSpeed?: number;
                    violationsCount?: number;
                    eventsBySeverity?: Record<string, number>;
                };
            };
            return sorted.map((dto: EvaluateModalSessionDto) => {
                const sum = dto.summary ?? {};
                const durationSec = sum.durationMinutes != null ? Math.round(sum.durationMinutes * 60) : 0;
                const sev = sum.eventsBySeverity ?? {};
                const eventsSum = (sev.LOW ?? 0) + (sev.MEDIUM ?? 0) + (sev.HIGH ?? 0) + (sev.CRITICAL ?? 0);
                const eventCount = (sum.violationsCount ?? 0) + eventsSum;
                return {
                    sessionId: dto.id,
                    vehicleId: dto.vehicleId,
                    vehicleName,
                    date: dto.dateKey ?? selectedDay,
                    startTime: dto.startedAt,
                    endTime: dto.endedAt ?? undefined,
                    duration: durationSec,
                    distance: sum.km ?? 0,
                    avgSpeed: sum.avgSpeed ?? 0,
                    maxSpeed: sum.maxSpeed ?? 0,
                    eventCount
                };
            });
        }

        // Prioridad 2: sesiones ya cargadas en memoria (visor/bootstrap o API)
        let daySessions = sessions.filter(
            s => String(s.vehicleId) === String(selectedVehicleId) && String(s.dateKey) === String(selectedDay)
        );
        if (daySessions.length === 0 && sessionIds.length > 0) {
            daySessions = sessions.filter(
                s => String(s.vehicleId) === String(selectedVehicleId) && idSet.has(String(s.id).toLowerCase())
            );
        }
        if (daySessions.length > 0) {
            const sorted = [...daySessions].sort((a, b) => {
                const ta = a.startTime ? new Date(a.startTime).getTime() : 0;
                const tb = b.startTime ? new Date(b.startTime).getTime() : 0;
                return ta - tb;
            });
            return sorted.map(s => ({
                sessionId: s.id,
                vehicleId: s.vehicleId,
                vehicleName: s.vehicleName,
                date: s.dateKey,
                startTime: s.startTime,
                endTime: s.endTime,
                duration: s.durationSeconds ?? 0,
                distance: s.distance ?? 0,
                avgSpeed: s.avgSpeed ?? 0,
                maxSpeed: s.maxSpeed ?? 0,
                eventCount: Array.isArray(s.events) ? s.events.length : 0
            }));
        }
        if (sessionIds.length === 0) return [];
        const n = sessionIds.length;
        const totalDuration = summary?.totalDurationSeconds ?? 0;
        const totalDistance = summary?.totalDistanceKm ?? 0;
        const totalEvents = summary?.totalEvents ?? 0;
        return sessionIds.map((sessionId) => ({
            sessionId,
            vehicleId: selectedVehicleId,
            vehicleName,
            date: selectedDay,
            duration: n > 0 ? Math.floor(totalDuration / n) : 0,
            distance: n > 0 ? totalDistance / n : 0,
            avgSpeed: summary?.avgSpeed ?? 0,
            maxSpeed: summary?.maxSpeed ?? 0,
            eventCount: n > 0 ? Math.round(totalEvents / n) : 0
        }));
    }, [sessions, selectedVehicleId, selectedDay, dailySummaries, sessionsForEvaluateModal]);

    useEffect(() => {
        if (!selectedVehicleId || !selectedDay) {
            setRouteData(null);
            return;
        }

        // ✅ Usar el summary calculado con useMemo
        const summary = currentSummary;

        // ✅ Usar sesiones del ref para evitar dependencias directas
        const currentSessions = sessionsRef.current;

        // #region agent log
        // #endregion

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

            // Comparar IDs insensible a mayúsculas (UUIDs pueden variar entre backend/frontend)
            const summaryIdSet = new Set((summary.sessionIds || []).map((id: string) => String(id).toLowerCase()));
            sessionsForDay = currentSessions.filter(session =>
                summaryIdSet.has(String(session.id).toLowerCase()) && session.vehicleId === selectedVehicleId
            );

            // #region agent log
            // #endregion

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

            // ✅ Si no se encontraron sesiones con sessionIds, hacer fallback a dateKey (luego sesiones virtuales si hace falta)
            if (sessionsForDay.length === 0) {
                logger.debug('⚠️ No se encontraron sesiones con sessionIds, usando fallback a dateKey', {
                    sessionIdsFromSummary: summary.sessionIds.length,
                    totalSessions: currentSessions.length,
                    selectedDay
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

                        // ✅ OPTIMIZADO: Intentar primero endpoint optimizado /route/overview
                        let response: {
                            success: boolean;
                            data: {
                                route: Array<{ lat: number; lng: number; speed: number; timestamp: string }>;
                                events: SessionMapEvent[];
                                mode?: string;
                                totalPoints?: number;
                                simplifiedPoints?: number;
                                session?: Record<string, unknown>;
                                stats?: CachedRouteEntry['stats'];
                            };
                        } | null = null;
                        try {
                            const { TelemetryAPI } = await import('../../api/telemetry-v2');
                            const overview = await TelemetryAPI.getRouteOverview(session.id);

                            // Adaptar formato para compatibilidad
                            response = {
                                success: true,
                                data: {
                                    route: overview.data.map((p) => ({
                                        lat: p.lat,
                                        lng: p.lng,
                                        speed: p.speed || 0,
                                        timestamp: new Date(p.ts).toISOString()
                                    })),
                                    events: [], // Los eventos se cargan por separado si se necesitan
                                    mode: 'overview',
                                    totalPoints: overview.totalPoints,
                                    simplifiedPoints: overview.simplifiedPoints
                                }
                            };

                            logger.info(`✅ Ruta overview cargada para sesión ${session.id}`, {
                                simplifiedPoints: overview.simplifiedPoints,
                                totalPoints: overview.totalPoints,
                                compressionRatio: overview.compressionRatio
                            });
                        } catch (overviewError) {
                            logger.warn(`Error cargando ruta overview, fallback a legacy`, {
                                error: overviewError,
                                sessionId: session.id
                            });

                            // Fallback a endpoint legacy
                            const legacy = await apiService.get<{
                                route?: Array<Record<string, unknown>>;
                                events?: Array<Record<string, unknown>>;
                                session?: Record<string, unknown>;
                                stats?: CachedRouteEntry['stats'];
                            }>(`/api/session-route/${session.id}`);
                            if (legacy.success && legacy.data) {
                                const d = legacy.data;
                                response = {
                                    success: true,
                                    data: {
                                        route: (d.route || []).map((point) => ({
                                            lat: Number(point.lat),
                                            lng: Number(point.lng),
                                            speed: Number(point.speed ?? 0),
                                            timestamp: point.timestamp ? new Date(String(point.timestamp)).toISOString() : new Date().toISOString()
                                        })),
                                        events: (d.events || []) as SessionMapEvent[],
                                        session: d.session,
                                        stats: d.stats,
                                        mode: 'legacy'
                                    }
                                };
                            } else {
                                response = null;
                            }
                        }

                        if (!response || !response.success || !response.data) {
                            logger.warn(`No se pudo cargar ruta para sesión ${session.id}`, { response });
                            continue;
                        }

                        // ✅ Log de puntos GPS recibidos
                        const routePoints = response.data.route || [];
                        logger.info(`Ruta cargada para sesión ${session.id}`, {
                            routePoints: routePoints.length,
                            events: (response.data.events || []).length,
                            stats: response.data.stats,
                            mode: response.data.mode || 'legacy'
                        });

                        const data = response.data;

                        sessionData = {
                            route: (data.route || []).map((point) => ({
                                lat: point.lat,
                                lng: point.lng,
                                speed: point.speed || 0,
                                timestamp: point.timestamp ? new Date(point.timestamp) : new Date(),
                                sessionId: session.id
                            })),
                            events: (data.events || []).map((event) => {
                                const ev = event as Record<string, unknown>;
                                return {
                                    id: ev.id as string | undefined,
                                    lat: ev.lat as number | undefined,
                                    lng: ev.lng as number | undefined,
                                    type: ev.type as string | undefined,
                                    severity: ev.severity as string | undefined,
                                    timestamp: ev.timestamp ? new Date(String(ev.timestamp)) : new Date(),
                                    si: ev.si,
                                    roll: ev.roll,
                                    ay: ev.ay,
                                    turn_direction: ev.turn_direction,
                                    lateral_accel: ev.lateral_accel,
                                    longitudinal_accel: ev.longitudinal_accel,
                                    vertical_accel: ev.vertical_accel,
                                    angular_velocity: ev.angular_velocity,
                                    ax: ev.ax,
                                    az: ev.az,
                                    gx: ev.gx,
                                    gy: ev.gy,
                                    gz: ev.gz,
                                    speed: ev.speed,
                                    rotativoState: ev.rotativoState,
                                    gpsTimeDiff: ev.gpsTimeDiff
                                } as SessionMapEvent;
                            }),
                            session: {
                                ...(data.session || {}),
                                id: (data.session?.id as string | undefined) || session.id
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

                    const routePoints = sessionData.route.map((point) => ({
                        ...point,
                        sessionId: point.sessionId || session.id
                    }));
                    const events = sessionData.events;

                    aggregatedRoute.push(...routePoints);
                    aggregatedEvents.push(...(events as Array<{ id: string; lat: number; lng: number; type: string; severity: string; timestamp: Date }>));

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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dailySummaries via dailySessionsHash
    }, [viewMode, selectedVehicleId, selectedDay, dailySessionsHash, currentSummary, sessions.length]); // ✅ sessions.length para re-ejecutar cuando las sesiones lleguen (evita WARN con ref vacío)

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

    const _exportContext = currentDailySummary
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
    const _displayedRanking = ranking.length > 0 ? ranking : dailyRanking;
    const _isRankingLoading = loadingRanking;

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
                    startDateIso: new Date(`${currentDailySummary.date}T00:00:00`).toISOString(),
                    endDateIso: new Date(`${currentDailySummary.date}T23:59:59`).toISOString(),
                    dateKey: currentDailySummary.date,
                    duration: formatDuration(currentDailySummary.totalDurationSeconds),
                    durationSeconds: currentDailySummary.totalDurationSeconds,
                    distance: Number(currentDailySummary.totalDistanceKm.toFixed(2)),
                    status: 'completed',
                    route: [],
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
    const timelineDataRef = useRef(timelineData);

    // ✅ Actualizar refs cuando cambian los valores
    // Nota: sessionsRef.current ya se actualiza en otro useEffect (línea 102)
    useEffect(() => {
        routeDataRef.current = routeData;
        currentDailySummaryRef.current = currentDailySummary;
        selectedSessionRef.current = selectedSession;
        selectedVehicleIdRef.current = selectedVehicleId;
        selectedDayRef.current = selectedDay;
        eventDisplayModeRef.current = eventDisplayMode;
        timelineDataRef.current = timelineData;

        // ✅ Log para verificar que los refs se actualizan correctamente
        logger.debug('🔄 Refs actualizados', {
            hasRouteData: !!routeData,
            routeDataLength: routeData?.route?.length || 0,
            hasCurrentDailySummary: !!currentDailySummary,
            hasSelectedSession: !!selectedSession,
            selectedVehicleId,
            selectedDay
        });
    }, [routeData, currentDailySummary, selectedSession, selectedVehicleId, selectedDay, eventDisplayMode, timelineData]);

    // ✅ CORRECCIÓN: Registrar función de exportación en el contexto para el modal
    useEffect(() => {
        const handleExport = async () => {
            // ✅ CORRECCIÓN: Leer valores actuales desde refs Y desde el estado directamente como fallback
            // Nota: Usar nombres diferentes para evitar colisión con variables del scope externo
            let currentRouteData = routeDataRef.current || routeData;
            const dailySummaryForExport = currentDailySummaryRef.current || currentDailySummary;
            const sessionForExport = selectedSessionRef.current || selectedSession;
            const vehicleIdForExport = selectedVehicleIdRef.current || selectedVehicleId;
            const dayForExport = selectedDayRef.current || selectedDay;
            const sessionsForExport = sessionsRef.current || sessions;
            const eventModeForExport = eventDisplayModeRef.current || eventDisplayMode;

            // ✅ CORRECCIÓN P0: Si routeData está vacío pero el timeline tiene ruta (mapa visible),
            // usar timelineData.ruta.puntos como fallback - misma fuente que el mapa del visor
            const tlData = (timelineDataRef.current || timelineData) as SessionsTimelineLike | null | undefined;
            const rutaPuntos = tlData?.ruta?.puntos;
            if ((!currentRouteData || !Array.isArray(currentRouteData.route) || currentRouteData.route.length === 0) &&
                Array.isArray(rutaPuntos) && rutaPuntos.length > 0) {
                logger.info('🔧 [MODAL] Usando timelineData.ruta.puntos como fallback para exportación PDF', {
                    puntosCount: rutaPuntos.length
                });
                const routeFromTimeline = rutaPuntos.map((p: { lat: number; lon?: number; lng?: number; timestamp?: string; speed?: number | null }) => ({
                    lat: p.lat,
                    lng: p.lon ?? p.lng ?? 0,
                    speed: (p.speed != null && p.speed > 0 && p.speed < 200) ? p.speed : 0,
                    timestamp: p.timestamp ? new Date(p.timestamp) : new Date()
                }));
                const eventosEstab = tlData?.ruta?.eventosEstabilidad ?? [];
                const eventosVel = tlData?.ruta?.eventosVelocidad ?? [];
                const eventsForExport = [
                    ...eventosEstab.map((e) => {
                        const ev = e as Record<string, unknown>;
                        const ts = ev.timestamp;
                        return {
                            id: (ev.id as string | undefined) || `est-${String(ts)}`,
                            lat: ev.lat as number,
                            lng: (ev.lon ?? ev.lng) as number,
                            type: 'STABILITY',
                            severity: (ev.severidad ?? ev.severity ?? 'medium') as string,
                            timestamp: new Date(String(ts))
                        };
                    }),
                    ...eventosVel.map((e) => {
                        const ev = e as Record<string, unknown>;
                        const ts = ev.timestamp;
                        return {
                            id: (ev.id as string | undefined) || `vel-${String(ts)}`,
                            lat: ev.lat as number,
                            lng: (ev.lon ?? ev.lng) as number,
                            type: 'SPEED_VIOLATION',
                            severity: 'high',
                            timestamp: new Date(String(ts))
                        };
                    })
                ];
                currentRouteData = {
                    route: routeFromTimeline,
                    events: eventsForExport,
                    session: {},
                    stats: {
                        validRoutePoints: routeFromTimeline.length,
                        validEvents: eventsForExport.length,
                        totalGpsPoints: routeFromTimeline.length,
                        totalEvents: eventsForExport.length
                    }
                };
            }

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

                toast.error(errorMessage);
                return;
            }

            // ✅ Usar currentDailySummary si está disponible, sino usar selectedSession
            const _sessionToExport = currentDailySummary || selectedSession;

            setContextExporting(true);
            try {
                if (!currentRouteData) {
                    toast.error('No hay datos de ruta para exportar.');
                    return;
                }
                // Calcular velocidad máxima real desde los puntos GPS (filtrar valores incorrectos)
                const calculateRealMaxSpeed = (routePoints: Array<{ speed?: number }>): number => {
                    if (!routePoints || routePoints.length === 0) {
                        return 0;
                    }

                    let maxSpeed = 0;
                    for (const point of routePoints) {
                        const sp = point.speed;
                        if (sp != null && sp > 0 && sp < 200) {
                            maxSpeed = Math.max(maxSpeed, sp);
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
                    status: (sessionForExport.status || 'completed') as 'completed' | 'active' | 'failed',
                    events: [],
                    avgSpeed: sessionForExport.avgSpeed || 0,
                    maxSpeed: realMaxSpeed > 0 ? realMaxSpeed : (sessionForExport.maxSpeed && sessionForExport.maxSpeed < 200 ? sessionForExport.maxSpeed : 0)
                } : (hasVehicleAndDay && hasRouteData ? (() => {
                    // ✅ Construir contexto desde routeData si no hay sesión explícita pero hay datos válidos
                    // Calcular métricas desde routeData
                    const routePoints = currentRouteData.route;
                    const validSpeeds = routePoints
                        .filter((p) => {
                            const sp = p.speed;
                            return sp != null && sp > 0 && sp < 200;
                        })
                        .map((p) => p.speed as number);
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
                    toast.error('No se pudo construir el contexto de exportación. Seleccione un vehículo y un día.');
                    return;
                }

                // ✅ Determinar viewMode según el tipo de sesión
                const exportViewMode: 'session' | 'day' = dailySummaryForExport ? 'day' : 'session';

                // ✅ Filtrar sesiones según el tipo
                const sessionsToIncludeRaw = dailySummaryForExport
                    ? sessionsForExport.filter(s => s && s.vehicleId === dailySummaryForExport.vehicleId && s.dateKey === dailySummaryForExport.date)
                    : [sessionForExport].filter(Boolean);
                const sessionsToInclude = sessionsToIncludeRaw.filter((s): s is NonNullable<typeof s> => s != null);

                logger.info('Exportando reporte desde modal de exportación avanzada', {
                    exportContextId: exportContext.id,
                    routeDataPoints: currentRouteData.route?.length || 0,
                    viewMode: exportViewMode,
                    eventDisplayMode: eventModeForExport // ✅ Pasar el modo de eventos para capturar el mapa correcto
                });

                // ✅ Si includeNarrativas y no están cargadas, fetchear antes de exportar
                let narrativasForExport = narrativas ?? undefined;
                const exportOpts = getOptions?.();
                if (exportOpts?.includeNarratives && !narrativasForExport && sessionsToInclude.length > 0) {
                    try {
                        const sessionIdsParam = sessionsToInclude.map(s => s.id).join(',');
                        const raw = await apiService.get<{ narrativas?: typeof narrativas }>(`/api/sessions/timeline/narratives?sessionIds=${sessionIdsParam}`, { timeout: 120000 });
                        if (raw?.success && raw.data?.narrativas) {
                            narrativasForExport = raw.data.narrativas;
                            logger.info('Narrativas cargadas para exportación', { salidas: narrativasForExport?.totalSalidas });
                        }
                    } catch (err) {
                        logger.warn('No se pudieron cargar narrativas para exportación', { error: err });
                    }
                }

                // ✅ Fase 1.5: Incluir datos de estabilidad para gráficas SI, Roll/Pitch, Angular en PDF
                // ✅ Incluir narrativas si están cargadas o se fetchearon
                const routeDataWithCharts = {
                    ...currentRouteData,
                    stabilityChartData: stabilityDataForChartsRef.current ?? stabilityDataForCharts ?? [],
                    narrativas: narrativasForExport ?? undefined
                };
                await exportFunction(exportContext, routeDataWithCharts, exportViewMode, sessionsToInclude, eventModeForExport);

                logger.info('Reporte exportado exitosamente desde modal');
            } catch (error: unknown) {
                const errorMsg = error instanceof Error ? error.message : String(error);
                logger.error('Error exportando PDF desde modal', {
                    error: errorMsg,
                    stack: error instanceof Error ? error.stack : undefined
                });
                toast.error(`Error al exportar PDF: ${errorMsg}`);
            } finally {
                setContextExporting(false);
            }
        };

        registerExportFunction(handleExport);
        return () => {
            unregisterExportFunction();
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- formatDuration/eventDisplayMode/filters.dateRange stable
    }, [registerExportFunction, unregisterExportFunction, routeData, currentDailySummary, selectedSession, selectedVehicleId, selectedDay, sessions, eventDisplayMode, setContextExporting, exportFunction, vehicles, formatDuration, timelineData, stabilityDataForCharts, narrativas, getOptions]);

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

    const _renderMission = (mission: DailyReportMission, index: number) => {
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
                            <Typography key={`note-${idx}-${note.slice(0, 40)}`} variant="body2" color="text.secondary">
                                • {note}
                            </Typography>
                        ))}
                    </Box>
                )}

                {events.length > 0 ? (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                        {events.map((line, idx) => (
                            <Typography key={`line-${idx}-${String(line).slice(0, 40)}`} variant="body2" sx={{ color: theme.palette.text.primary }}>
                                {line}
                            </Typography>
                        ))}
                    </Box>
                ) : (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        {mission.segments?.map((segment, segIndex: number) => (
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
    const _generateMonthlyReports = useCallback(async () => {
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
                            type DayAggRouteResponse = {
                                success: boolean;
                                data?: {
                                    route?: Array<{ lat?: unknown; lng?: unknown; speed?: unknown; timestamp?: unknown }>;
                                    events?: SessionMapEvent[];
                                    session?: Record<string, unknown>;
                                    stats?: CachedRouteEntry['stats'];
                                    mode?: string;
                                };
                            };
                            let response: DayAggRouteResponse | null = null;
                            try {
                                const { TelemetryAPI: TelAPI } = await import('../../api/telemetry-v2');
                                const overview = await TelAPI.getRouteOverview(session.id);
                                response = {
                                    success: true,
                                    data: {
                                        route: overview.data.map((p) => ({
                                            lat: p.lat,
                                            lng: p.lng,
                                            speed: p.speed || 0,
                                            timestamp: new Date(p.ts).toISOString()
                                        })),
                                        events: [],
                                        mode: 'overview'
                                    }
                                };
                            } catch {
                                const legacy = await apiService.get<{
                                    route?: Array<Record<string, unknown>>;
                                    events?: SessionMapEvent[];
                                    session?: Record<string, unknown>;
                                    stats?: CachedRouteEntry['stats'];
                                }>(`/api/session-route/${session.id}`);
                                if (legacy.success && legacy.data) {
                                    const d = legacy.data;
                                    response = {
                                        success: true,
                                        data: {
                                            route: (d.route || []).map((point) => ({
                                                lat: Number(point.lat),
                                                lng: Number(point.lng),
                                                speed: Number(point.speed ?? 0),
                                                timestamp: point.timestamp ? new Date(String(point.timestamp)).toISOString() : new Date().toISOString()
                                            })),
                                            events: (d.events || []) as SessionMapEvent[],
                                            session: d.session,
                                            stats: d.stats,
                                            mode: 'legacy'
                                        }
                                    };
                                } else {
                                    response = null;
                                }
                            }

                            if (!response?.success || !response.data) {
                                logger.warn(`No se pudo cargar ruta para sesión ${session.id}`);
                                continue;
                            }

                            const data = response.data;

                            sessionData = {
                                route: (data.route || []).map((point) => ({
                                    lat: Number(point.lat),
                                    lng: Number(point.lng),
                                    speed: Number(point.speed ?? 0),
                                    timestamp: point.timestamp ? new Date(String(point.timestamp)) : new Date(),
                                    sessionId: session.id
                                })),
                                events: (data.events || []).map((event) => {
                                    const ev = event as Record<string, unknown>;
                                    return {
                                        id: ev.id as string | undefined,
                                        lat: ev.lat as number | undefined,
                                        lng: ev.lng as number | undefined,
                                        type: ev.type as string | undefined,
                                        severity: ev.severity as string | undefined,
                                        timestamp: ev.timestamp ? new Date(String(ev.timestamp)) : new Date()
                                    } as SessionMapEvent;
                                }),
                                session: {
                                    ...(data.session || {}),
                                    id: (data.session?.id as string | undefined) || session.id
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
                    aggregatedEvents.push(...(sessionData.events as Array<{ id: string; lat: number; lng: number; type: string; severity: string; timestamp: Date }>));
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
                let dailyMissionsForExport: DailyReportMission[] = [];
                if (user?.role === 'ADMIN') {
                    try {
                        const reportParams = new URLSearchParams({
                            vehicleId: selectedVehicleId,
                            date: dayInfo.date
                        });
                        const reportResponse = await apiService.get<{ missions?: DailyReportMission[] }>(
                            `/api/sessions/daily-report?${reportParams.toString()}`, {
                            timeout: 120000 // 2 minutos para geocodificación
                        });

                        if (reportResponse.success && Array.isArray(reportResponse.data?.missions)) {
                            dailyMissionsForExport = reportResponse.data!.missions!;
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
        } catch (error: unknown) {
            logger.error('Error generando reportes del mes', {
                error: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? error.stack : undefined,
                vehicleId: selectedVehicleId,
                daysToProcess: daysToProcess.length
            });
        } finally {
            setGeneratingAllReports(false);
            setReportGenerationProgress(null);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- eventDisplayMode/user?.role stable; formatDuration util
    }, [generatingAllReports, selectedVehicleId, filters.dateRange?.start, filters.dateRange?.end, dailySummaries, sessions, exportFunction, formatDuration]);

    // ✅ MEJORA: Memoizar cálculo de velocidad máxima para evitar recalcular en cada render
    const _realMaxSpeed = useMemo(() => {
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

    const handleExportListToExcel = useCallback(() => {
        const list = sessionsRef.current || sessions;
        if (!list.length) {
            toast.error('No hay sesiones para exportar');
            return;
        }
        const rows = list.map((s: Session) => ({
            Vehículo: s.vehicleName || s.vehicleId || '',
            Fecha: s.dateKey || s.startDateIso || '',
            Inicio: s.startTime || '',
            Fin: s.endTime || '',
            Duración: s.duration || '',
            'Distancia (km)': typeof s.distance === 'number' ? s.distance.toFixed(2) : s.distance ?? '',
            'Nº eventos': Array.isArray(s.events) ? s.events.length : 0,
            'Velocidad media (km/h)': typeof s.avgSpeed === 'number' ? s.avgSpeed.toFixed(1) : s.avgSpeed ?? '',
            'Velocidad máx (km/h)': typeof s.maxSpeed === 'number' ? s.maxSpeed.toFixed(1) : s.maxSpeed ?? '',
            Estado: s.status || ''
        }));
        const filename = `lista-sesiones-${selectedDay || 'filtro'}-${Date.now()}`;
        pdfExportService.exportToExcel(rows, filename).catch((err) => {
            logger.error('Error exportando lista de sesiones a Excel', { error: err });
            toast.error('Error al exportar la lista');
        });
        toast.success(`Exportadas ${rows.length} sesiones`);
    }, [sessions, selectedDay]);

    // ✅ CORRECCIÓN: Mostrar loading si los filtros están cargando o si no hay vehículos disponibles aún
    // También verificar si los datos iniciales están listos
    const isInitialLoading = filtersLoading || dailySummariesLoading || (user?.organizationId && !isInitialDataReady && (globalVehicles.length === 0 && vehicles.length === 0));

    if (sessionsLoading || isInitialLoading) {
        return (
            <PageLoadingMessage
                message={filtersLoading || !isInitialDataReady ? 'Preparando datos iniciales' : 'Cargando sesiones y recorridos'}
                subtitle={filtersLoading || !isInitialDataReady ? 'Vehículos y filtros…' : 'Cargando datos… Esto puede tardar unos segundos.'}
                minHeight={260}
            />
        );
    }

    const isFormacionVisorPage = location.pathname === '/formacion/visor' || location.pathname === '/formacion/visor-operativo' || location.pathname === '/dashboard/visor-operativo';
    return (
        <div
            className="space-y-0"
            id="sesiones-tab-content"
            {...(isFormacionVisorPage ? { 'data-tour': 'formacion-timeline' } : {})}
            style={{ padding: '24px 0 0 0', margin: 0, backgroundColor: 'transparent', minHeight: '100%' }}
        >
            {/* Espacio superior para que el botón Vista Básica/Avanzada no se corte con la barra de filtros/tabs */}
            <div>

                {/* ✅ MEJORA: Controles de paginación más visibles */}
                {sessions.length > 0 && pagination && (
                    <Paper elevation={0} sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        p: 1,
                        mt: 0.5,
                        mb: 0.5,
                        mx: 0.5,
                        borderRadius: 1,
                        border: '1px solid #e5e7eb',
                        backgroundColor: '#ffffff'
                    }}>
                        <Box>
                            <Typography variant="body1" fontWeight={600}>
                                Página {page} de {pagination.totalPages || 1}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                Mostrando {((page - 1) * limit) + 1} - {Math.min(page * limit, pagination.total || sessions.length)} de {pagination.total || sessions.length} sesiones
                            </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                            <Button
                                size="small"
                                variant="outlined"
                                startIcon={<TableChartIcon />}
                                onClick={handleExportListToExcel}
                            >
                                Exportar lista a Excel
                            </Button>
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
                        </Box>
                    </Paper>
                )}

                {/* Botones Exportar PDF - Movidos a GlobalFiltersBar */}

                {/* ✅ NUEVO: Reproducción Temporal Operativa (reemplaza mapa y ranking) */}
                <div style={{ margin: '0', padding: '0' }}>
                    {/* ✅ Aviso visible cuando no hay sesiones para el día seleccionado (tras terminar la carga) */}
                    {selectedVehicleId && selectedDay && !sessionsLoading && !dailySummariesLoading && timelineSessionIds.length === 0 && (
                        <Alert
                            severity="warning"
                            sx={{
                                mx: 1,
                                mb: 1,
                                '&.MuiAlert-root': {
                                    borderLeft: 'none',
                                    backgroundColor: 'transparent',
                                    backgroundImage: 'none'
                                },
                                '& .MuiAlert-icon': { display: 'none' },
                                '& .MuiAlert-message': { whiteSpace: 'normal', overflow: 'visible', wordBreak: 'normal', color: 'text.primary' }
                            }}
                        >
                            <Typography component="span" variant="body2">
                                No se encontraron sesiones para el día seleccionado ({selectedDay}). Compruebe la fecha o intente actualizar.
                            </Typography>
                        </Alert>
                    )}
                    {/* Botón Vista Básica/Avanzada movido a la barra de filtros (GlobalFiltersBar) */}

                    {/* Vista básica (por defecto): no montar cuando no hay sesiones para evitar "Cargando resúmenes diarios..." */}
                    {!useAdvancedTimeline && (timelineSessionIds.length > 0 || sessionsLoading) && (
                        <DailyTimelineContainer
                            selectedVehicleId={selectedVehicleId}
                            selectedDay={selectedDay}
                            currentDailySummary={currentDailySummary}
                            vehicles={vehicles}
                        />
                    )}
                    {/* Estado vacío centrado en el área de contenido cuando no hay sesiones (visible en la zona blanca) */}
                    {selectedVehicleId && selectedDay && !sessionsLoading && !dailySummariesLoading && timelineSessionIds.length === 0 && !useAdvancedTimeline && (
                        <Box
                            sx={{
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                minHeight: 280,
                                py: 4,
                                px: 2,
                                bgcolor: 'background.paper',
                                borderRadius: 2,
                                border: '1px solid',
                                borderColor: 'warning.light',
                                mx: 1,
                                mt: 1
                            }}
                        >
                            <Typography variant="h6" color="text.secondary" sx={{ textAlign: 'center', mb: 1 }}>
                                No se encontraron sesiones para el día seleccionado
                            </Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', whiteSpace: 'normal' }}>
                                Fecha: {selectedDay}. Compruebe la fecha o intente actualizar.
                            </Typography>
                        </Box>
                    )}

                    {/* Vista avanzada: layout en fila para que el 3D no se superponga al hacer scroll */}
                    {useAdvancedTimeline && selectedVehicleId && selectedDay && (
                        <Box sx={{
                            minHeight: { xs: '640px', xl: '820px' },
                            height: 'auto',
                            display: 'flex',
                            flexDirection: 'row',
                            gap: 2,
                            overflow: 'visible',
                            alignItems: 'flex-start',
                            width: '100%',
                            maxWidth: '100%'
                        }}>
                            {/* Columna principal: timeline + mapa - ocupa todo el espacio disponible */}
                            <Box sx={{ flex: 1, minWidth: 0, minHeight: 700, display: 'flex', flexDirection: 'column', overflow: 'visible', width: '100%' }} data-tour="formacion-timeline">
                                <DualTimelineViewer
                                    mode="single"
                                    preferMapWidth={true}
                                    primaryVehicleId={selectedVehicleId}
                                    primaryDate={selectedDay}
                                    comparisonSessionId={null}
                                    onComparisonSelect={() => { /* noop */ }}
                                    onPrimaryCurrentIdxChange={setPrimaryTimelineCurrentIdx}
                                />
                            </Box>
                            {/* Columna derecha: Visualización 3D en el flujo (no superpuesta) */}
                            {(() => {
                                // Calcular datos 3D desde timelineData; índice sincronizado con posición del timeline (scrub/reproducción)
                                const tl3d = timelineData as SessionsTimelineLike | null | undefined;
                                const timeline = tl3d?.timeline;
                                if (!timeline || timeline.length === 0) {
                                    return null;
                                }

                                const currentIdx = primaryTimelineCurrentIdx !== null && primaryTimelineCurrentIdx >= 0 && primaryTimelineCurrentIdx < timeline.length
                                    ? primaryTimelineCurrentIdx
                                    : Math.floor(timeline.length / 2);
                                const currentPoint = timeline[currentIdx];
                                if (!currentPoint) return null;

                                const currentTMs = currentPoint.tMs ?? new Date(currentPoint.timestamp ?? 0).getTime();
                                const _MEASUREMENT_WINDOW_MS = 5000;   // ventana preferente
                                const MEASUREMENT_MAX_MS = 30000;    // usar medición más cercana hasta 30 s

                                let roll = 0;
                                let pitch = 0;
                                let longitudinalAccel = 0;

                                const measurements = mergedStabilityMeasurements.length > 0 ? mergedStabilityMeasurements : fullStabilityData?.measurements ?? [];
                                if (measurements.length > 0) {
                                    let nearest = { diff: Infinity, m: measurements[0] };
                                    for (let i = 0; i < measurements.length; i++) {
                                        const m = measurements[i];
                                        const t = new Date(m.timestamp).getTime();
                                        const diff = Math.abs(t - currentTMs);
                                        if (diff < nearest.diff) {
                                            nearest = { diff, m };
                                        }
                                    }
                                    if (nearest.diff <= MEASUREMENT_MAX_MS) {
                                        const m = nearest.m;
                                        const ax = m.ax ?? 0;
                                        const ay = m.ay ?? 0;
                                        roll = (m.roll != null && m.roll !== 0) ? m.roll : (ay !== 0 ? Math.atan(ay / 9.81) * (180 / Math.PI) : 0);
                                        pitch = (m.pitch != null && m.pitch !== 0) ? m.pitch : (ax !== 0 ? Math.atan(ax / 9.81) * (180 / Math.PI) : 0);
                                        longitudinalAccel = ax;
                                    }
                                }

                                if (roll === 0 && pitch === 0) {
                                    const stabilityEvents = tl3d?.stabilityEvents ?? [];
                                    let lateralAccel = currentPoint.stability?.lateralAccel ?? 0;
                                    let longAccel = currentPoint.stability?.longitudinalAccel ?? 0;
                                    if (lateralAccel === 0 && longAccel === 0 && stabilityEvents.length > 0) {
                                        const withAnchor = stabilityEvents
                                            .filter((e: { anchorIdx?: number }) => e.anchorIdx != null)
                                            .map((e: { anchorIdx?: number; lateralAccel?: number; longitudinalAccel?: number }) => ({
                                                e,
                                                d: Math.abs((e.anchorIdx ?? 0) - currentIdx)
                                            }))
                                            .sort((a: { d: number }, b: { d: number }) => a.d - b.d)[0];
                                        if (withAnchor?.e) {
                                            lateralAccel = withAnchor.e.lateralAccel ?? 0;
                                            longAccel = withAnchor.e.longitudinalAccel ?? 0;
                                        }
                                    }
                                    roll = lateralAccel !== 0 ? Math.atan(lateralAccel / 9.81) * (180 / Math.PI) : 0;
                                    pitch = longAccel !== 0 ? Math.atan(longAccel / 9.81) * (180 / Math.PI) : 0;
                                    longitudinalAccel = longAccel;
                                }

                                const speed = currentPoint.speedKmh ?? 0;
                                const acceleration = longitudinalAccel;

                                const nextIdx = Math.min(currentIdx + 1, timeline.length - 1);
                                const nextPoint = timeline[nextIdx];

                                let yaw = 0;
                                if (currentPoint && nextPoint &&
                                    currentPoint.lat && currentPoint.lon &&
                                    nextPoint.lat && nextPoint.lon) {
                                    const lat1 = currentPoint.lat * Math.PI / 180;
                                    const lat2 = nextPoint.lat * Math.PI / 180;
                                    const dLon = (nextPoint.lon - currentPoint.lon) * Math.PI / 180;

                                    const y = Math.sin(dLon) * Math.cos(lat2);
                                    const x = Math.cos(lat1) * Math.sin(lat2) -
                                        Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);

                                    const bearing = Math.atan2(y, x) * 180 / Math.PI;
                                    yaw = (bearing + 360) % 360;
                                } else if (currentPoint?.heading !== undefined) {
                                    yaw = currentPoint.heading;
                                }

                                const vehicle3DData = {
                                    roll: Math.max(-45, Math.min(45, roll)),
                                    pitch: Math.max(-45, Math.min(45, pitch)),
                                    yaw,
                                    speed,
                                    acceleration
                                };

                                return (
                                    <Paper
                                        elevation={2}
                                        data-tour="formacion-hud3d"
                                        sx={{
                                            width: 280,
                                            flexShrink: 0,
                                            p: 2,
                                            bgcolor: 'background.paper',
                                            borderRadius: 2,
                                            border: '1px solid',
                                            borderColor: 'divider'
                                        }}
                                    >
                                        <Typography variant="caption" fontWeight="bold" sx={{ mb: 1, display: 'block' }}>
                                            Visualización 3D
                                        </Typography>
                                        <StabilityHUD3D
                                            roll={vehicle3DData.roll}
                                            pitch={vehicle3DData.pitch}
                                            yaw={vehicle3DData.yaw}
                                            speed={vehicle3DData.speed}
                                            acceleration={vehicle3DData.acceleration}
                                            size="medium"
                                            showValues={true}
                                            vehicleName={dailySummaries.find(s => s.vehicleId === selectedVehicleId)?.vehicleName ?? selectedVehicleId}
                                        />
                                    </Paper>
                                );
                            })()}
                        </Box>
                    )}
                </div>

                {/* ✅ NUEVO: Gráficas Avanzadas de Estabilidad */}
                {timelineData && (stabilityDataForCharts.length > 0 || loadingStabilityData) && (
                    <Box sx={{ mx: 1, my: 1 }} data-tour="formacion-graficas">
                        <Accordion
                            expanded={chartsExpanded}
                            onChange={(_, isExpanded) => setChartsExpanded(isExpanded)}
                            sx={{ border: '1px solid', borderColor: 'divider', boxShadow: 1 }}
                        >
                            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <Typography variant="subtitle1" fontWeight={600}>
                                        📊 Gráficas Avanzadas de Estabilidad
                                    </Typography>
                                    {loadingStabilityData ? (
                                        <CircularProgress size={16} thickness={5} />
                                    ) : (
                                        <Chip
                                            label={`${stabilityDataForCharts.length} puntos${fullStabilityData ? ' (completos)' : ' (limitados)'}`}
                                            size="small"
                                            color={fullStabilityData ? 'success' : 'default'}
                                            variant="outlined"
                                        />
                                    )}
                                </Box>
                            </AccordionSummary>
                            <AccordionDetails sx={{ overflow: 'visible', display: 'block' }}>
                                {loadingStabilityData ? (
                                    <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', p: 4, gap: 2 }}>
                                        <CircularProgress />
                                        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', maxWidth: '100%', whiteSpace: 'normal' }}>
                                            Preparando gráficas de estabilidad
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary" sx={{ opacity: 0.8 }}>
                                            Cargando datos… Esto puede tardar unos segundos.
                                        </Typography>
                                    </Box>
                                ) : stabilityDataForCharts.length > 0 ? (
                                    <React.Suspense fallback={
                                        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
                                            <CircularProgress />
                                        </Box>
                                    }>
                                        <StabilityChartsPanel data={stabilityDataForCharts} height={400} />
                                    </React.Suspense>
                                ) : (
                                    <Box sx={{ p: 3, textAlign: 'center' }}>
                                        <Typography variant="body1" color="text.secondary">
                                            No hay datos de estabilidad disponibles para esta sesión
                                        </Typography>
                                    </Box>
                                )}
                            </AccordionDetails>
                        </Accordion>
                    </Box>
                )}

                {/* ✅ Reporte narrativo del día (DESPUÉS de gráficas; el de antes de gráficas está quitado en DailyTimelineContainer) */}
                {timelineData && timelineSessionIds.length > 0 && (
                    <Box sx={{ mx: 1, my: 1 }} data-tour="formacion-narrativas">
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
                            <AccordionDetails sx={{ overflow: 'visible', display: 'block' }}>
                                <NarrativeViewer
                                    narrativas={(narrativas as import('../../types/debug').NarrativasMetrics) || null}
                                    isLoading={loadingNarrativas}
                                    error={errorNarrativas ? new Error('Error al cargar narrativas') : null}
                                    onSegmentClick={(anchorIdx, timestamp) => {
                                        if (process.env.NODE_ENV === 'development') {
                                            logger.info('📍 Click en segmento narrativo', { anchorIdx, timestamp });
                                        }
                                        if (anchorIdx !== undefined) {
                                            const timelinePlayerElement = document.querySelector('[data-timeline-player]');
                                            if (timelinePlayerElement) {
                                                timelinePlayerElement.scrollIntoView({
                                                    behavior: 'smooth',
                                                    block: 'start'
                                                });
                                            }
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

                {/* ✅ ELIMINADO: Botón PDF duplicado - usar el botón PDF de GlobalFiltersBar */}
                {/* ✅ MANTENIDO: Botón Word específico para sesiones (no duplicado, es funcionalidad diferente) */}
                {user?.role === 'ADMIN' && (() => {
                    // Determinar sessionIds para Word export
                    const wordSessionIds = (() => {
                        if (selectedSessionId) {
                            return [selectedSessionId];
                        }
                        if (currentDailySummary?.sessionIds && currentDailySummary.sessionIds.length > 0) {
                            return currentDailySummary.sessionIds;
                        }
                        if (timelineSessionIds && timelineSessionIds.length > 0) {
                            return timelineSessionIds;
                        }
                        return [];
                    })();

                    const hasWordSessions = wordSessionIds.length > 0;
                    const hasWordData = hasWordSessions && (currentDailySummary || selectedSession);

                    return hasWordData ? (
                        <div className="rounded-lg border border-slate-100 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)]" data-tour="formacion-exportar">
                            <div className="flex justify-between items-center">
                                <h3 className="text-sm font-semibold uppercase tracking-wide text-white px-4 py-3 rounded-t-lg" style={{ backgroundColor: '#1e3a8a' }}>
                                    Exportar Word
                                </h3>
                                <FormacionReportButton
                                    type="visor"
                                    sessionIds={wordSessionIds}
                                    disabled={!hasWordData}
                                    variant="outlined"
                                    size="small"
                                />
                            </div>
                        </div>
                    ) : null;
                })()}
            </div>


            {/* Modal para guardar caso de estudio - siempre montado para que "Añadir nuevo caso" lo abra */}
            <SaveCaseStudyModal
                open={saveCaseModalOpen}
                onClose={() => setSaveCaseModalOpen(false)}
                sessionData={currentDailySummary && routeData && selectedVehicleId && selectedDay ? {
                    sessionId: currentDailySummary.sessionIds?.[0] || '',
                    vehicleId: selectedVehicleId,
                    vehicleName: currentDailySummary.vehicleName,
                    date: selectedDay,
                    duration: currentDailySummary.totalDurationSeconds || 0,
                    distance: currentDailySummary.totalDistanceKm || 0,
                    avgSpeed: currentDailySummary.avgSpeed || 0,
                    maxSpeed: currentDailySummary.maxSpeed || 0,
                    eventCount: currentDailySummary.totalEvents || 0,
                    rotativoTime: undefined
                } : null}
                onSuccess={() => {
                    setSnackbar({
                        open: true,
                        message: '✅ Caso de estudio guardado correctamente',
                        severity: 'success'
                    });
                }}
            />

            {/* Modal para evaluar sesión - siempre montado para que "Evaluar sesión" lo abra */}
            <EvaluateSessionModal
                open={evaluateModalOpen}
                onClose={() => setEvaluateModalOpen(false)}
                sessionData={currentDailySummary && routeData && selectedVehicleId && selectedDay ? {
                    sessionId: currentDailySummary.sessionIds?.[0] || '',
                    vehicleId: selectedVehicleId,
                    vehicleName: currentDailySummary.vehicleName,
                    date: selectedDay,
                    duration: currentDailySummary.totalDurationSeconds || 0,
                    distance: currentDailySummary.totalDistanceKm || 0,
                    avgSpeed: currentDailySummary.avgSpeed || 0,
                    maxSpeed: currentDailySummary.maxSpeed || 0,
                    eventCount: currentDailySummary.totalEvents || 0,
                    rotativoTime: undefined // No disponible en DailySummary
                } : null}
                sessionsOfDay={sessionsOfDayForModal.length > 0 ? sessionsOfDayForModal : undefined}
                sessionIdsOfDay={currentDailySummary?.sessionIds ?? undefined}
                onSuccess={() => {
                    setSnackbar({
                        open: true,
                        message: '✅ Evaluación guardada correctamente',
                        severity: 'success'
                    });
                }}
            />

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