/**
 * ComparisonPage - Comparador Dual - Estructura Idéntica al Visor Operativo
 * 
 * Comparador que es exactamente igual al visor operativo pero con dos sesiones:
 * - Columna izquierda: Dos sets completos de controles/timeline/estadísticas (sesión A arriba, sesión B abajo)
 * - Columna derecha: Dos HUDs de estabilidad + Mapa compartido con ambas rutas
 * 
 * @version 5.0 - ESTRUCTURA IDÉNTICA AL VISOR
 * @date 2026-01-13
 */

import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import CompareIcon from '@mui/icons-material/CompareArrows';
import Alert from '@mui/material/Alert';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import { styled } from '@mui/material/styles';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import html2canvas from 'html2canvas';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { OperationalTimelinePlayer, OperationalTimelinePlayerRef } from '../../components/debug/OperationalTimelinePlayer';
import { StabilometreHUD } from '../../components/debug/StabilometreHUD';
import { FormacionReportButton } from '../../components/formacion/FormacionReportButton';
import { SharedRouteMap } from '../../components/formacion/SharedRouteMap';
import { VehicleSessionSelector } from '../../components/selectors/VehicleSessionSelector';
import { useStabilometreSettings } from '../../hooks/useStabilometreSettings';
import { useSessionsTimeline } from '../../hooks/useUnifiedDataLoader';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { usePDFExportOptions } from '../../contexts/PDFExportOptionsContext';
import { enhancedPDFExportService } from '../../services/enhancedPDFExportService';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';
import { calculateStabilometreState } from '../../utils/stabilometre/domain';

// Styled components para eliminar todos los paddings
const NoPaddingPaper = styled(Paper)({
    padding: '0 !important',
    margin: '0 !important',
    '&.MuiPaper-root': {
        padding: '0 !important',
        margin: '0 !important'
    }
});

const NoPaddingBox = styled(Box)({
    padding: '0 !important',
    margin: '0 !important',
    '&.MuiBox-root': {
        padding: '0 !important',
        margin: '0 !important'
    }
});

// Estilos compartidos para selectores (evitar duplicación)
const selectorWrapperStyles = {
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
    '& .MuiGrid-container': {
        spacing: '0 !important',
        margin: '0 !important',
        padding: '0 !important',
        width: '100%',
        maxWidth: '100%'
    },
    '& .MuiGrid-item': {
        padding: '0 !important',
        margin: '0 !important',
        minWidth: 0,
        overflow: 'hidden'
    },
    '& .MuiFormControl-root': {
        margin: '0 !important',
        padding: '0 !important',
        width: '100%',
        maxWidth: '100%'
    },
    '& .MuiInputBase-root': {
        width: '100%',
        maxWidth: '100%',
        overflow: 'hidden'
    },
    '& .MuiSelect-select': {
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap'
    }
} as const;

interface SessionInfo {
    vehicleId: string;
    vehicleName: string;
    date: string;
    sessionId: string;
}

/** Respuesta de /api/stability/session/:id/data */
interface SessionStabilityData {
    startTime?: string;
    vehicleId: string;
    vehicleName?: string;
    sessionId?: string;
}

/** Tipos esperados por OperationalTimelinePlayer para evitar unknown[] */
type TimelineSegment = { clave: number; nombre: string; startTime: string; endTime: string; duracionSegundos: number; startIdx?: number; endIdx?: number; anchorIdx?: number; labelHuman?: string };
type TimelineStabilityEvent = { id?: string; timestamp: string; tipo: string; severidad: string; si?: number; anchorIdx?: number; turnDirection?: 'derecha' | 'izquierda' | 'frontal' | 'recto'; lateralAccel?: number; longitudinalAccel?: number; verticalAccel?: number };

export const ComparisonPage: React.FC = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();

    // Obtener parámetros iniciales de la URL
    const initialVehicleIdA = searchParams.get('vehicleIdA') || '';
    const initialSessionIdA = searchParams.get('sessionIdA') || '';

    // Estado para sesión A (principal)
    const [sessionA, setSessionA] = useState<SessionInfo | null>(null);
    const [loadingA, setLoadingA] = useState(false);

    // Estado para sesión B (comparación)
    const [vehicleIdB, setVehicleIdB] = useState('');
    const [sessionIdB, setSessionIdB] = useState('');
    const [sessionB, setSessionB] = useState<SessionInfo | null>(null);
    const [loadingB, setLoadingB] = useState(false);

    const [error, setError] = useState<string | null>(null);

    // Refs para los dos OperationalTimelinePlayer
    const playerARef = useRef<OperationalTimelinePlayerRef>(null);
    const playerBRef = useRef<OperationalTimelinePlayerRef>(null);

    // Estados para currentIdx de cada sesión (para sincronizar el mapa)
    const [currentIdxA, setCurrentIdxA] = useState(0);
    const [currentIdxB, setCurrentIdxB] = useState(0);

    // Settings del stabilometre (compartidos para ambos)
    const { settings: stabilometreSettings, toggleEnabled, toggleMuted } = useStabilometreSettings();
    const { registerExportFunction, unregisterExportFunction, setIsExporting } = usePDFExportContext();
    const { getOptions } = usePDFExportOptions();

    const captureComparisonMap = async (): Promise<string | undefined> => {
        try {
            const mapElement = document.querySelector('.comparison-shared-map .leaflet-container') as HTMLElement | null;
            if (!mapElement) return undefined;
            await new Promise(resolve => setTimeout(resolve, 500));
            const canvas = await html2canvas(mapElement, {
                scale: 2,
                useCORS: true,
                backgroundColor: '#ffffff',
                logging: false,
                allowTaint: true
            });
            return canvas.toDataURL('image/png');
        } catch (error) {
            logger.warn('No se pudo capturar mapa del comparador, se usará placeholder', { error });
            return undefined;
        }
    };

    // Registrar función de exportación PDF para GlobalFiltersBar
    useEffect(() => {
        const handleExportPDF = async () => {
            if (!sessionA?.sessionId || !sessionB?.sessionId || !primaryTimelineData || !comparisonTimelineData) {
                logger.warn('Comparador: faltan datos para exportar PDF dual');
                return;
            }

            const options = getOptions();
            const safe = (value: any, fallback: string = 'N/D') => (value === null || value === undefined || value === '' ? fallback : String(value));

            const buildSessionPayload = (label: 'A' | 'B', session: SessionInfo, timelineData: any) => {
                const metrics = timelineData?.officialMetrics || {};
                const timelinePoints = Array.isArray(timelineData?.timeline) ? timelineData.timeline : [];
                const routePointsRaw = Array.isArray(timelineData?.ruta?.puntos) ? timelineData.ruta.puntos : [];

                const validTimelinePoints = timelinePoints.filter((p: any) =>
                    Number.isFinite(Number(p?.lat ?? p?.latitude)) && Number.isFinite(Number(p?.lon ?? p?.lng ?? p?.longitude))
                );

                const speedSamples = validTimelinePoints
                    .map((p: any) => Number(p?.speedKmh ?? p?.speed))
                    .filter((v: number) => Number.isFinite(v) && v >= 0 && v < 260);

                const startTime = timelinePoints[0]?.timestamp || session.date;
                const endTime = timelinePoints[timelinePoints.length - 1]?.timestamp || session.date;
                const derivedDurationSeconds = (() => {
                    if (timelinePoints.length >= 2) {
                        const firstTms = Number(timelinePoints[0]?.tMs);
                        const lastTms = Number(timelinePoints[timelinePoints.length - 1]?.tMs);
                        if (Number.isFinite(firstTms) && Number.isFinite(lastTms) && lastTms > firstTms) {
                            return Math.floor((lastTms - firstTms) / 1000);
                        }
                    }

                    const startMs = new Date(startTime).getTime();
                    const endMs = new Date(endTime).getTime();
                    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 0;
                    return Math.floor((endMs - startMs) / 1000);
                })();

                const calculateDistanceKm = (rawPoints: any[]): number => {
                    const points = rawPoints
                        .map((p: any) => ({
                            lat: Number(p?.lat ?? p?.latitude),
                            lon: Number(p?.lon ?? p?.lng ?? p?.longitude)
                        }))
                        .filter((p: any) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
                    if (points.length < 2) return 0;
                    const toRad = (deg: number) => (deg * Math.PI) / 180;
                    let totalKm = 0;
                    for (let i = 1; i < points.length; i++) {
                        const a = points[i - 1];
                        const b = points[i];
                        const R = 6371;
                        const dLat = toRad(b.lat - a.lat);
                        const dLon = toRad(b.lon - a.lon);
                        const aa = Math.sin(dLat / 2) ** 2 +
                            Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
                        const c = 2 * Math.atan2(Math.sqrt(aa), Math.sqrt(1 - aa));
                        totalKm += R * c;
                    }
                    return totalKm;
                };

                const distanceFromRoute = calculateDistanceKm(routePointsRaw);
                const distanceFromTimeline = calculateDistanceKm(timelinePoints);

                const stabilityEvents = (timelineData?.stabilityEvents || []).map((e: any) => ({
                    timestamp: e.timestamp,
                    type: String(e.type || e.tipo || 'N/D').split(',')[0]?.trim() || 'N/D',
                    severity: String(e.severity || e.severidad || 'leve').split(',')[0]?.trim() || 'leve',
                    si: Number(e.si ?? e.details?.si ?? 0)
                }));
                const speedViolations = (timelineData?.speedViolations || []).map((e: any) => ({
                    timestamp: e.timestamp,
                    speed: Number(e.speed ?? e.velocidad ?? 0),
                    limit: Number(e.speedLimit ?? e.limite ?? 0),
                    excess: Number(e.excess ?? ((e.speed ?? e.velocidad ?? 0) - (e.speedLimit ?? e.limite ?? 0))),
                    roadType: e.roadType || e.tipoVia || 'N/D'
                }));
                const geofenceEvents = (timelineData?.geofenceEvents || timelineData?.ruta?.eventosGeocerca || []).map((e: any) => ({
                    timestamp: e.timestamp,
                    action: e.type || 'N/D',
                    geofenceName: e.geofenceName || 'N/D'
                }));

                const durationSeconds = Number(metrics?.totalDurationSeconds ?? metrics?.durationSeconds ?? derivedDurationSeconds);
                const distance = Number(metrics?.totalDistanceKm ?? metrics?.distanceKm ?? (distanceFromRoute > 0 ? distanceFromRoute : distanceFromTimeline));
                const avgSpeed = Number(metrics?.avgSpeed ?? (durationSeconds > 0 ? (distance / (durationSeconds / 3600)) : (speedSamples.length > 0 ? speedSamples.reduce((a: number, b: number) => a + b, 0) / speedSamples.length : 0)));
                const maxSpeed = Number(metrics?.maxSpeed ?? (speedSamples.length > 0 ? Math.max(...speedSamples) : 0));
                const durationFormatted = (() => {
                    if (durationSeconds <= 0 || !Number.isFinite(durationSeconds)) return safe(metrics?.durationFormatted || metrics?.totalDuration || metrics?.duracionFormateada || 'N/D');
                    const h = Math.floor(durationSeconds / 3600);
                    const m = Math.floor((durationSeconds % 3600) / 60);
                    const s = durationSeconds % 60;
                    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
                })();

                const derivedRotativoPercentage = (() => {
                    if (timelinePoints.length < 2) return undefined;

                    let totalSec = 0;
                    let onSec = 0;

                    for (let i = 1; i < timelinePoints.length; i++) {
                        const prevPoint = timelinePoints[i - 1];
                        const currPoint = timelinePoints[i];
                        const prevTms = Number(prevPoint?.tMs);
                        const currTms = Number(currPoint?.tMs);

                        if (!Number.isFinite(prevTms) || !Number.isFinite(currTms)) continue;

                        const dtSec = (currTms - prevTms) / 1000;
                        // Ignorar deltas inválidos y outliers para no sesgar el porcentaje
                        if (!Number.isFinite(dtSec) || dtSec <= 0 || dtSec > 300) continue;

                        totalSec += dtSec;
                        if (String(prevPoint?.rotativo || '').toUpperCase() === 'ON') {
                            onSec += dtSec;
                        }
                    }

                    if (totalSec <= 0) return undefined;
                    return (onSec / totalSec) * 100;
                })();

                const rotativoPercentage = Number.isFinite(Number(metrics?.rotativoPercentage))
                    ? Number(metrics.rotativoPercentage)
                    : Number(derivedRotativoPercentage ?? 0);

                return {
                    label,
                    sessionId: session.sessionId,
                    vehicleName: safe(session.vehicleName),
                    date: safe(session.date),
                    startTime,
                    endTime,
                    duration: durationFormatted,
                    metrics: {
                        distance,
                        durationSeconds,
                        avgSpeed,
                        maxSpeed,
                        rotativoPercentage,
                        totalEvents: stabilityEvents.length + speedViolations.length + geofenceEvents.length,
                        stabilityEvents: stabilityEvents.length,
                        speedViolations: speedViolations.length
                    },
                    events: { stabilityEvents, speedViolations, geofenceEvents },
                    routePoints: (routePointsRaw.length > 0 ? routePointsRaw : timelinePoints).map((p: any) => ({ lat: Number(p?.lat ?? p?.latitude), lng: Number(p?.lon ?? p?.lng ?? p?.longitude) })).filter((p: any) => Number.isFinite(p.lat) && Number.isFinite(p.lng)),
                    charts: {
                        speedSeries: speedSamples,
                        siSeries: (timelineData?.siSeries || []).map((p: any) => Number(p?.si)).filter((v: number) => Number.isFinite(v)),
                        eventDistribution: {
                            stability: stabilityEvents.length,
                            speed: speedViolations.length,
                            geofence: geofenceEvents.length
                        }
                    }
                };
            };

            setIsExporting(true);
            try {
                const mapImage = options.includeMaps ? await captureComparisonMap() : undefined;
                await enhancedPDFExportService.generateDualComparatorReport({
                    sessionA: buildSessionPayload('A', sessionA, primaryTimelineData),
                    sessionB: buildSessionPayload('B', sessionB, comparisonTimelineData),
                    mapImage,
                    exportOptions: options,
                    generatedAt: new Date()
                });
                logger.info('PDF premium del comparador generado exitosamente');
            } catch (err) {
                logger.error('Error generando PDF premium del comparador', { error: err });
                throw err;
            } finally {
                setIsExporting(false);
            }
        };
        registerExportFunction(handleExportPDF);
        return () => unregisterExportFunction();
    }, [sessionA, sessionB, primaryTimelineData, comparisonTimelineData, registerExportFunction, unregisterExportFunction, setIsExporting, getOptions]);

    // Cargar sesión A inicial si viene en la URL
    useEffect(() => {
        if (initialSessionIdA) {
            loadSessionInfo(initialSessionIdA, 'A');
        } else if (initialVehicleIdA) {
            setSessionA({
                vehicleId: initialVehicleIdA,
                vehicleName: '',
                date: '',
                sessionId: ''
            });
        }
    }, [initialSessionIdA, initialVehicleIdA]);

    // Cargar info de sesión B cuando se seleccione
    useEffect(() => {
        if (sessionIdB) {
            loadSessionInfo(sessionIdB, 'B');
        } else {
            setSessionB(null);
        }
    }, [sessionIdB]);

    // Cargar info de sesión A cuando se seleccione
    const handleSessionASelect = async (vehicleId: string, sessionId: string) => {
        if (sessionId) {
            await loadSessionInfo(sessionId, 'A');
        } else {
            setSessionA({
                vehicleId,
                vehicleName: '',
                date: '',
                sessionId: ''
            });
        }
    };

    async function loadSessionInfo(sessionId: string, side: 'A' | 'B') {
        const setLoading = side === 'A' ? setLoadingA : setLoadingB;
        const setSession = side === 'A' ? setSessionA : setSessionB;

        setLoading(true);
        setError(null);

        try {
            logger.info(`🔍 Cargando info de sesión ${side}:`, sessionId);

            type Res = { success: boolean; data?: SessionStabilityData };
            const response = (await apiService.get(`/api/stability/session/${sessionId}/data`)) as unknown as Res;

            if (!response.success || !response.data) {
                throw new Error('No se pudieron cargar los datos de la sesión');
            }

            const sessionData = response.data;
            const sessionDate = sessionData.startTime
                ? new Date(sessionData.startTime).toISOString().split('T')[0]
                : '';

            const sessionInfo: SessionInfo = {
                vehicleId: sessionData.vehicleId,
                vehicleName: sessionData.vehicleName || `Vehículo ${sessionData.vehicleId}`,
                date: sessionDate,
                sessionId: sessionData.sessionId || sessionId
            };

            setSession(sessionInfo);
            logger.info(`✅ Sesión ${side} cargada:`, sessionInfo);
        } catch (err: any) {
            logger.error(`❌ Error cargando sesión ${side}:`, err);
            setError(`Error cargando sesión ${side}: ${err.message}`);
            setSession(null);
        } finally {
            setLoading(false);
        }
    }

    const handleReset = () => {
        setVehicleIdB('');
        setSessionIdB('');
        setSessionB(null);
        setError(null);
    };

    const bothSessionsReady = sessionA && sessionA.date && sessionB && sessionB.date;

    // Cargar timelines para ambas sesiones
    const {
        data: primaryTimelineData,
        isLoading: primaryLoading,
        isError: primaryError,
        error: primaryErrorDetail
    } = useSessionsTimeline({
        sessionIds: sessionA?.sessionId ? [sessionA.sessionId] : [],
        enabled: !!sessionA?.sessionId
    });

    const {
        data: comparisonTimelineData,
        isLoading: comparisonLoading,
        isError: comparisonError,
        error: comparisonErrorDetail
    } = useSessionsTimeline({
        sessionIds: sessionB?.sessionId ? [sessionB.sessionId] : [],
        enabled: !!sessionB?.sessionId
    });

    // Registrar función de exportación PDF para GlobalFiltersBar
    // Mantener este efecto después de useSessionsTimeline para evitar accesos en TDZ en build minificado.
    useEffect(() => {
        const handleExportPDF = async () => {
            if (!sessionA?.sessionId || !sessionB?.sessionId || !primaryTimelineData || !comparisonTimelineData) {
                logger.warn('Comparador: faltan datos para exportar PDF dual');
                return;
            }

            const options = getOptions();
            const safe = (value: any, fallback: string = 'N/D') => (value === null || value === undefined || value === '' ? fallback : String(value));

            const buildSessionPayload = (label: 'A' | 'B', session: SessionInfo, timelineData: any) => {
                const metrics = timelineData?.officialMetrics || {};
                const stabilityEvents = (timelineData?.stabilityEvents || []).map((e: any) => ({
                    timestamp: e.timestamp,
                    type: e.type || e.tipo || 'N/D',
                    severity: e.severity || e.severidad || 'leve',
                    si: Number(e.si ?? e.details?.si ?? 0)
                }));
                const speedViolations = (timelineData?.speedViolations || []).map((e: any) => ({
                    timestamp: e.timestamp,
                    speed: Number(e.speed ?? e.velocidad ?? 0),
                    limit: Number(e.speedLimit ?? e.limite ?? 0),
                    excess: Number((e.speed ?? e.velocidad ?? 0) - (e.speedLimit ?? e.limite ?? 0)),
                    roadType: e.roadType || e.tipoVia || 'N/D'
                }));
                const geofenceEvents = (timelineData?.geofenceEvents || timelineData?.ruta?.eventosGeocerca || []).map((e: any) => ({
                    timestamp: e.timestamp,
                    action: e.type || 'N/D',
                    geofenceName: e.geofenceName || 'N/D'
                }));

                return {
                    label,
                    sessionId: session.sessionId,
                    vehicleName: safe(session.vehicleName),
                    date: safe(session.date),
                    startTime: timelineData?.timeline?.[0]?.timestamp || session.date,
                    endTime: timelineData?.timeline?.[timelineData.timeline.length - 1]?.timestamp || session.date,
                    duration: safe(metrics?.durationFormatted || metrics?.totalDuration || metrics?.duracionFormateada || 'N/D'),
                    metrics: {
                        distance: Number(metrics?.totalDistanceKm ?? metrics?.distanceKm ?? 0),
                        durationSeconds: Number(metrics?.totalDurationSeconds ?? metrics?.durationSeconds ?? 0),
                        avgSpeed: Number(metrics?.avgSpeed ?? 0),
                        maxSpeed: Number(metrics?.maxSpeed ?? 0),
                        rotativoPercentage: Number(metrics?.rotativoPercentage ?? 0),
                        totalEvents: stabilityEvents.length + speedViolations.length + geofenceEvents.length,
                        stabilityEvents: stabilityEvents.length,
                        speedViolations: speedViolations.length
                    },
                    events: { stabilityEvents, speedViolations, geofenceEvents },
                    routePoints: (timelineData?.ruta?.puntos || []).map((p: any) => ({ lat: p.lat, lng: p.lon }))
                };
            };

            setIsExporting(true);
            try {
                const mapImage = options.includeMaps ? await captureComparisonMap() : undefined;
                await enhancedPDFExportService.generateDualComparatorReport({
                    sessionA: buildSessionPayload('A', sessionA, primaryTimelineData),
                    sessionB: buildSessionPayload('B', sessionB, comparisonTimelineData),
                    mapImage,
                    exportOptions: options,
                    generatedAt: new Date()
                });
                logger.info('PDF premium del comparador generado exitosamente');
            } catch (err) {
                logger.error('Error generando PDF premium del comparador', { error: err });
                throw err;
            } finally {
                setIsExporting(false);
            }
        };
        registerExportFunction(handleExportPDF);
        return () => unregisterExportFunction();
    }, [sessionA, sessionB, primaryTimelineData, comparisonTimelineData, registerExportFunction, unregisterExportFunction, setIsExporting, getOptions]);

    // Calcular si se puede renderizar el mapa (puede mostrar rutas incluso si una sesión está cargando)
    const canRenderMap = useMemo(() => {
        const hasData = !!(
            bothSessionsReady &&
            primaryTimelineData &&
            comparisonTimelineData &&
            ((primaryTimelineData.timeline?.length ?? 0) > 0 || (primaryTimelineData.ruta?.puntos?.length ?? 0) > 0) &&
            ((comparisonTimelineData.timeline?.length ?? 0) > 0 || (comparisonTimelineData.ruta?.puntos?.length ?? 0) > 0)
        );

        if (import.meta.env.DEV) {
            logger.debug('canRenderMap check', {
                bothSessionsReady,
                hasPrimaryData: !!primaryTimelineData,
                hasComparisonData: !!comparisonTimelineData,
                primaryTimelineLength: primaryTimelineData?.timeline?.length || 0,
                primaryRutaLength: primaryTimelineData?.ruta?.puntos?.length || 0,
                comparisonTimelineLength: comparisonTimelineData?.timeline?.length || 0,
                comparisonRutaLength: comparisonTimelineData?.ruta?.puntos?.length || 0,
                canRender: hasData
            });
        }

        return hasData;
    }, [bothSessionsReady, primaryTimelineData, comparisonTimelineData]);

    // Calcular si se pueden renderizar las sesiones (necesita ambas completamente cargadas)
    const canRenderSessions = useMemo(() => {
        return !!(
            bothSessionsReady &&
            !primaryLoading &&
            !comparisonLoading &&
            primaryTimelineData &&
            comparisonTimelineData &&
            primaryTimelineData.timeline &&
            primaryTimelineData.timeline.length > 0 &&
            comparisonTimelineData.timeline &&
            comparisonTimelineData.timeline.length > 0
        );
    }, [bothSessionsReady, primaryLoading, comparisonLoading, primaryTimelineData, comparisonTimelineData]);

    // Debug: Log estado de carga (solo en desarrollo y solo cuando cambian estados críticos)
    useEffect(() => {
        if (import.meta.env.DEV) {
            const shouldLog = bothSessionsReady || primaryLoading || comparisonLoading;
            if (shouldLog) {
                logger.debug('ComparisonPage - Estado de carga', {
                    bothSessionsReady,
                    sessionA: sessionA ? { date: sessionA.date, sessionId: sessionA.sessionId } : null,
                    sessionB: sessionB ? { date: sessionB.date, sessionId: sessionB.sessionId } : null,
                    primaryLoading,
                    comparisonLoading,
                    canRenderMap,
                    canRenderSessions,
                    primaryTimelineLength: primaryTimelineData?.timeline?.length || 0,
                    comparisonTimelineLength: comparisonTimelineData?.timeline?.length || 0
                });
            }
        }
    }, [bothSessionsReady, primaryLoading, comparisonLoading, canRenderMap, canRenderSessions]);

    // Callbacks para cambios de currentIdx
    const handleCurrentIdxChangeA = (idx: number) => {
        setCurrentIdxA(idx);
    };

    const handleCurrentIdxChangeB = (idx: number) => {
        setCurrentIdxB(idx);
    };

    // Callbacks para cambios de isPlaying
    const handlePlayingChangeA = (playing: boolean) => {
        setIsPlayingA(playing);
    };

    const handlePlayingChangeB = (playing: boolean) => {
        setIsPlayingB(playing);
    };

    // Función helper para calcular estado del stabilometre (evita duplicación)
    const calculateStabilometreStateFromTimeline = useMemo(() => {
        return (
            timelineData: typeof primaryTimelineData,
            currentIdx: number
        ) => {
            if (!timelineData || !timelineData.timeline || currentIdx >= timelineData.timeline.length) {
                return null;
            }

            const currentPoint = timelineData.timeline[currentIdx] as { stability?: { si?: number | null } } | undefined;
            if (!currentPoint) return null;

            // Obtener SI del punto actual (prioridad: evento > siSeries)
            let currentSI: number | null = null;

            if (currentPoint.stability?.si !== undefined && currentPoint.stability.si !== null) {
                currentSI = currentPoint.stability.si;
            } else if (timelineData.siSeries && timelineData.siSeries.length > currentIdx) {
                const siEntry = timelineData.siSeries[currentIdx] as { si?: number | null } | undefined;
                currentSI = siEntry?.si ?? null;
            }

            // Calcular remainingStabilityPercent
            const remainingStabilityPercent = currentSI !== null && currentSI !== undefined
                ? Math.round(Math.max(0, Math.min(1, currentSI)) * 100)
                : null;

            return calculateStabilometreState(remainingStabilityPercent);
        };
    }, []);

    // Calcular estado del stabilometre para cada sesión
    const stabilometreStateA = useMemo(() => {
        return calculateStabilometreStateFromTimeline(primaryTimelineData, currentIdxA);
    }, [currentIdxA, primaryTimelineData, calculateStabilometreStateFromTimeline]);

    const stabilometreStateB = useMemo(() => {
        return calculateStabilometreStateFromTimeline(comparisonTimelineData, currentIdxB);
    }, [currentIdxB, comparisonTimelineData, calculateStabilometreStateFromTimeline]);

    // Estados para isPlaying (por ahora ambos pueden reproducirse independientemente)
    const [isPlayingA, setIsPlayingA] = useState(false);
    const [isPlayingB, setIsPlayingB] = useState(false);

    // Inyectar estilos para eliminar todos los paddings
    useEffect(() => {
        const styleId = 'comparison-page-no-padding';
        let styleElement = document.getElementById(styleId) as HTMLStyleElement;

        if (!styleElement) {
            styleElement = document.createElement('style');
            styleElement.id = styleId;
            document.head.appendChild(styleElement);
        }

        styleElement.textContent = `
            /* Eliminar todos los paddings y márgenes en ComparisonPage */
            #root [class*="ComparisonPage"],
            .comparison-page-container,
            .comparison-page-container .MuiPaper-root,
            .comparison-page-container .MuiBox-root,
            .comparison-page-container .MuiGrid-container,
            .comparison-page-container .MuiGrid-item,
            .comparison-page-container .MuiFormControl-root,
            .comparison-page-container .MuiInputBase-root {
                padding: 0 !important;
                margin: 0 !important;
            }
            
            .comparison-page-container .MuiGrid-container {
                spacing: 0 !important;
            }
        `;

        return () => {
            const element = document.getElementById(styleId);
            if (element) {
                element.remove();
            }
        };
    }, []);

    return (
        <Box
            className="comparison-page-container"
            sx={{
                minHeight: '100vh',
                width: '100%',
                maxWidth: '100%',
                display: 'flex',
                flexDirection: 'column',
                bgcolor: '#f8fafc', // slate-50, mismo base que dashboard/formacion
                overflow: 'auto',
                '& .MuiPaper-root': {
                    padding: '0 !important',
                    margin: '0 !important'
                },
                '& .MuiBox-root': {
                    padding: '0 !important',
                    margin: '0 !important'
                }
            }}
        >
            {/* Barra superior */}
            <AppBar position="static" sx={{ bgcolor: 'primary.main', flexShrink: 0, width: '100%', maxWidth: '100%', overflow: 'hidden' }}>
                <Toolbar sx={{
                    minHeight: '48px !important',
                    py: 0.5,
                    width: '100%',
                    maxWidth: '100%',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1
                }}>
                    <IconButton
                        edge="start"
                        color="inherit"
                        onClick={() => navigate(-1)}
                        sx={{ mr: 1, flexShrink: 0 }}
                        size="small"
                        aria-label="Volver atrás"
                    >
                        <ArrowBackIcon />
                    </IconButton>
                    <CompareIcon sx={{ mr: 1, fontSize: '1.2rem', flexShrink: 0 }} />
                    <Typography
                        variant="h6"
                        component="div"
                        sx={{
                            flexGrow: 1,
                            fontSize: '1rem',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            minWidth: 0
                        }}
                    >
                        Comparador Dual
                    </Typography>
                    {bothSessionsReady && (
                        <>
                            <FormacionReportButton
                                type="comparison"
                                sessionIds={[sessionA?.sessionId || '', sessionB?.sessionId || ''].filter(Boolean)}
                                variant="outlined"
                                size="small"
                            />
                            <Button
                                variant="outlined"
                                onClick={handleReset}
                                sx={{
                                    color: 'white',
                                    borderColor: 'white',
                                    fontSize: '0.75rem',
                                    py: 0.25,
                                    flexShrink: 0,
                                    minWidth: 'auto',
                                    px: 1,
                                    ml: 1
                                }}
                                size="small"
                            >
                                Reset
                            </Button>
                        </>
                    )}
                </Toolbar>
            </AppBar>

            {/* Contenido */}
            <Box sx={{
                flex: 1,
                p: 0,
                display: 'flex',
                flexDirection: 'column',
                minHeight: 0,
                width: '100%',
                overflow: 'hidden',
                height: 'calc(100vh - 48px)' // Altura del AppBar es 48px según minHeight
            }}>
                {error && (
                    <Alert severity="error" sx={{ mb: 0, flexShrink: 0, py: 0 }} onClose={() => setError(null)}>
                        {error}
                    </Alert>
                )}
                {primaryError && (
                    <Alert severity="error" sx={{ mb: 0, flexShrink: 0, py: 0 }}>
                        Error cargando timeline de sesión A: {primaryErrorDetail instanceof Error ? primaryErrorDetail.message : 'Error desconocido'}
                    </Alert>
                )}
                {comparisonError && (
                    <Alert severity="error" sx={{ mb: 0, flexShrink: 0, py: 0 }}>
                        Error cargando timeline de sesión B: {comparisonErrorDetail instanceof Error ? comparisonErrorDetail.message : 'Error desconocido'}
                    </Alert>
                )}

                {/* Selectores de sesiones - MUY Compactos */}
                <NoPaddingBox sx={{
                    mb: 0,
                    display: 'flex',
                    gap: 0,
                    flexShrink: 0,
                    width: '100%',
                    maxWidth: '100%',
                    overflow: 'hidden'
                }} data-tour="comparador-select">
                    {/* Selector Sesión A */}
                    <NoPaddingPaper elevation={0} sx={{
                        flex: 1,
                        bgcolor: '#ffffff',
                        border: '1px solid #f1f5f9',
                        borderLeft: '4px solid #3b82f6',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                        minWidth: 0,
                        maxWidth: '50%',
                        overflow: 'hidden'
                    }}>
                        <Typography variant="caption" fontWeight="bold" sx={{ mb: 0, color: '#1e40af', fontSize: '0.7rem', display: 'block' }}>
                            Sesión A (Principal)
                        </Typography>
                        {loadingA && <CircularProgress size={16} sx={{ mb: 0 }} />}
                        <NoPaddingBox sx={selectorWrapperStyles}>
                            <VehicleSessionSelector
                                selectedVehicleId={sessionA?.vehicleId || ''}
                                selectedSessionId={sessionA?.sessionId || ''}
                                onVehicleChange={(vehicleId) => {
                                    setSessionA({
                                        vehicleId,
                                        vehicleName: '',
                                        date: '',
                                        sessionId: ''
                                    });
                                }}
                                onSessionChange={(sessionId) => {
                                    if (sessionA?.vehicleId) {
                                        handleSessionASelect(sessionA.vehicleId, sessionId);
                                    }
                                }}
                                showSessionSelector={true}
                            />
                        </NoPaddingBox>
                        {sessionA && sessionA.date && (
                            <Typography variant="caption" color="text.secondary" sx={{ mt: 0, display: 'block', fontSize: '0.65rem' }}>
                                {sessionA.vehicleName} · {new Date(sessionA.date).toLocaleDateString('es-ES')}
                            </Typography>
                        )}
                    </NoPaddingPaper>

                    {/* Selector Sesión B */}
                    <NoPaddingPaper elevation={0} sx={{
                        flex: 1,
                        bgcolor: '#ffffff',
                        border: '1px solid #f1f5f9',
                        borderLeft: '4px solid #22c55e',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                        minWidth: 0,
                        maxWidth: '50%',
                        overflow: 'hidden',
                        p: 0.5
                    }}>
                        <Typography variant="caption" fontWeight="bold" sx={{ mb: 0.25, color: '#15803d', fontSize: '0.7rem', display: 'block' }}>
                            Sesión B (Comparación)
                        </Typography>
                        {loadingB && <CircularProgress size={16} sx={{ mb: 0 }} />}
                        <NoPaddingBox sx={selectorWrapperStyles}>
                            <VehicleSessionSelector
                                selectedVehicleId={vehicleIdB}
                                selectedSessionId={sessionIdB}
                                onVehicleChange={setVehicleIdB}
                                onSessionChange={setSessionIdB}
                                showSessionSelector={true}
                            />
                        </NoPaddingBox>
                        {sessionB && sessionB.date && (
                            <Typography variant="caption" color="text.secondary" sx={{ mt: 0, display: 'block', fontSize: '0.65rem' }}>
                                {sessionB.vehicleName} · {new Date(sessionB.date).toLocaleDateString('es-ES')}
                            </Typography>
                        )}
                    </NoPaddingPaper>
                </NoPaddingBox>

                {/* Área principal: Grid 2 columnas */}
                {bothSessionsReady ? (
                    (primaryLoading || comparisonLoading) ? (
                        <Box sx={{
                            flex: 1,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexDirection: 'column',
                            gap: 0
                        }}>
                            <CircularProgress />
                            <Typography variant="body1" fontWeight={600} color="text.secondary" sx={{ textAlign: 'center', maxWidth: '100%', whiteSpace: 'normal' }}>
                                Preparando comparación
                            </Typography>
                            <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', maxWidth: '100%' }}>
                                Cargando timelines y mapas…
                            </Typography>
                        </Box>
                    ) : canRenderSessions ? (
                        <Box sx={{
                            display: 'flex',
                            flexDirection: 'column',
                            width: '100%',
                            maxWidth: '100%',
                            flex: 1,
                            minHeight: 0,
                            overflow: 'auto',
                            position: 'relative',
                            '&.MuiBox-root': {
                                padding: '0 !important',
                                margin: '0 !important'
                            }
                        }}>
                            {/* MAPA COMPARTIDO ARRIBA */}
                            <Box className="comparison-shared-map" sx={{
                                width: '100%',
                                height: '30vh',
                                minHeight: 250,
                                maxHeight: 350,
                                flexShrink: 0,
                                overflow: 'hidden',
                                borderBottom: '2px solid',
                                borderColor: 'divider',
                                bgcolor: 'background.paper',
                                mb: 0,
                                position: 'relative'
                            }}>
                                {canRenderMap && primaryTimelineData && comparisonTimelineData ? (
                                    <SharedRouteMap
                                        rutaA={{
                                            puntos: (primaryTimelineData.ruta?.puntos ?? []) as Array<{ lat: number; lon: number; timestamp: string; speed?: number | null }>,
                                            eventosEstabilidad: (primaryTimelineData.ruta?.eventosEstabilidad ?? []) as Array<{ lat: number; lon: number; timestamp: string; tipo: string; severidad: string; anchorIdx?: number }>,
                                            eventosVelocidad: (primaryTimelineData.ruta?.eventosVelocidad ?? []) as Array<{ lat: number; lon: number; timestamp: string; velocidad: number; limite: number; exceso: number; anchorIdx?: number }>,
                                            eventosGeocerca: (primaryTimelineData.ruta?.eventosGeocerca ?? []) as Array<{ geofenceId: string; geofenceName?: string; type: 'ENTER' | 'EXIT'; lat: number; lon: number; timestamp: string; anchorIdx?: number }>,
                                            geocercas: (primaryTimelineData.ruta?.geocercas ?? primaryTimelineData.geofences ?? []) as Array<{ id: string; name: string; polygon?: [number, number][]; color?: string; type?: string }>,
                                            bounds: primaryTimelineData.ruta?.bounds ?? { north: 0, south: 0, east: 0, west: 0 }
                                        }}
                                        rutaB={{
                                            puntos: (comparisonTimelineData.ruta?.puntos ?? []) as Array<{ lat: number; lon: number; timestamp: string; speed?: number | null }>,
                                            eventosEstabilidad: (comparisonTimelineData.ruta?.eventosEstabilidad ?? []) as Array<{ lat: number; lon: number; timestamp: string; tipo: string; severidad: string; anchorIdx?: number }>,
                                            eventosVelocidad: (comparisonTimelineData.ruta?.eventosVelocidad ?? []) as Array<{ lat: number; lon: number; timestamp: string; velocidad: number; limite: number; exceso: number; anchorIdx?: number }>,
                                            eventosGeocerca: (comparisonTimelineData.ruta?.eventosGeocerca ?? []) as Array<{ geofenceId: string; geofenceName?: string; type: 'ENTER' | 'EXIT'; lat: number; lon: number; timestamp: string; anchorIdx?: number }>,
                                            geocercas: (comparisonTimelineData.ruta?.geocercas ?? comparisonTimelineData.geofences ?? []) as Array<{ id: string; name: string; polygon?: [number, number][]; color?: string; type?: string }>,
                                            bounds: comparisonTimelineData.ruta?.bounds ?? { north: 0, south: 0, east: 0, west: 0 }
                                        }}
                                        timelineA={(primaryTimelineData.timeline ?? []) as Array<{ lat: number; lon: number; timestamp: string; speed?: number | null }>}
                                        timelineB={(comparisonTimelineData.timeline ?? []) as Array<{ lat: number; lon: number; timestamp: string; speed?: number | null }>}
                                        currentIdxA={currentIdxA}
                                        currentIdxB={currentIdxB}
                                    />
                                ) : (
                                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                                        <CircularProgress />
                                    </Box>
                                )}
                            </Box>

                            {/* SESIONES ABAJO: Grid 2 columnas */}
                            {canRenderSessions ? (
                                <Grid container spacing={0} sx={{
                                    width: '100%',
                                    flex: 1,
                                    minHeight: 0,
                                    overflow: 'hidden' // Cambiar de visible a hidden para evitar problemas de layout
                                }}>
                                    {/* COLUMNA IZQUIERDA - Sesión A + HUD A */}
                                    <Grid item xs={12} md={6} sx={{
                                        p: 0,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        minHeight: 0,
                                        overflow: 'visible',
                                        borderRight: { md: '1px solid' },
                                        borderColor: 'divider',
                                        pr: 0
                                    }}>
                                        {/* HUD Sesión A */}
                                        {stabilometreStateA && (
                                            <Box sx={{ flexShrink: 0, borderBottom: '1px solid', borderColor: 'divider' }}>
                                                <StabilometreHUD
                                                    state={stabilometreStateA}
                                                    isPlaying={isPlayingA}
                                                    onMute={toggleMuted}
                                                    maxGapMsUsed={primaryTimelineData?.maxGapMsUsed}
                                                    enabled={stabilometreSettings.enabled}
                                                    muted={stabilometreSettings.muted}
                                                    onToggleEnabled={toggleEnabled}
                                                    hasStabilityEvent={!!(primaryTimelineData?.timeline?.[currentIdxA]?.stability)}
                                                />
                                            </Box>
                                        )}

                                        {/* Sesión A - Timeline */}
                                        <Box sx={{
                                            flex: 1,
                                            minHeight: 0,
                                            overflow: 'auto', // Cambiar de visible a auto para permitir scroll
                                            display: 'flex',
                                            flexDirection: 'column',
                                            width: '100%'
                                        }}>
                                            {primaryLoading ? (
                                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', p: 0 }}>
                                                    <CircularProgress />
                                                </Box>
                                            ) : primaryTimelineData && primaryTimelineData.timeline && primaryTimelineData.timeline.length > 0 ? (
                                                <OperationalTimelinePlayer
                                                    ref={playerARef}
                                                    hideMap={true}
                                                    timeline={primaryTimelineData.timeline || []}
                                                    siSeries={primaryTimelineData.siSeries || []}
                                                    maxGapMsUsed={primaryTimelineData.maxGapMsUsed}
                                                    officialMetrics={primaryTimelineData.officialMetrics}
                                                    segments={(primaryTimelineData.segments || []) as TimelineSegment[]}
                                                    stabilityEvents={(primaryTimelineData.stabilityEvents || []) as TimelineStabilityEvent[]}
                                                    speedViolations={primaryTimelineData.speedViolations || []}
                                                    geofenceEvents={primaryTimelineData.geofenceEvents || []}
                                                    geofences={primaryTimelineData.geofences || []}
                                                    ruta={{
                                                        puntos: primaryTimelineData.ruta?.puntos || [],
                                                        eventosEstabilidad: primaryTimelineData.ruta?.eventosEstabilidad || [],
                                                        eventosVelocidad: primaryTimelineData.ruta?.eventosVelocidad || [],
                                                        eventosGeocerca: primaryTimelineData.ruta?.eventosGeocerca || [],
                                                        geocercas: primaryTimelineData.ruta?.geocercas || primaryTimelineData.geofences || [],
                                                        bounds: primaryTimelineData.ruta?.bounds || { north: 0, south: 0, east: 0, west: 0 }
                                                    }}
                                                    onCurrentIdxChange={handleCurrentIdxChangeA}
                                                    onPlayingChange={handlePlayingChangeA}
                                                />
                                            ) : (
                                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', p: 0 }}>
                                                    <Typography variant="body2" color="text.secondary">
                                                        No hay datos de timeline para la sesión A
                                                    </Typography>
                                                </Box>
                                            )}
                                        </Box>
                                    </Grid>

                                    {/* COLUMNA DERECHA - Sesión B + HUD B */}
                                    <Grid item xs={12} md={6} sx={{
                                        p: 0,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        minHeight: 0,
                                        overflow: 'visible',
                                        pl: 0
                                    }}>
                                        {/* HUD Sesión B */}
                                        {stabilometreStateB && (
                                            <Box sx={{ flexShrink: 0, borderBottom: '1px solid', borderColor: 'divider' }}>
                                                <StabilometreHUD
                                                    state={stabilometreStateB}
                                                    isPlaying={isPlayingB}
                                                    onMute={toggleMuted}
                                                    maxGapMsUsed={comparisonTimelineData?.maxGapMsUsed}
                                                    enabled={stabilometreSettings.enabled}
                                                    muted={stabilometreSettings.muted}
                                                    onToggleEnabled={toggleEnabled}
                                                    hasStabilityEvent={!!(comparisonTimelineData?.timeline?.[currentIdxB]?.stability)}
                                                />
                                            </Box>
                                        )}

                                        {/* Sesión B - Timeline */}
                                        <Box sx={{
                                            flex: 1,
                                            minHeight: 0,
                                            overflow: 'visible',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            width: '100%'
                                        }}>
                                            {comparisonLoading ? (
                                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', p: 0 }}>
                                                    <CircularProgress />
                                                </Box>
                                            ) : comparisonTimelineData && comparisonTimelineData.timeline && comparisonTimelineData.timeline.length > 0 ? (
                                                <OperationalTimelinePlayer
                                                    ref={playerBRef}
                                                    hideMap={true}
                                                    timeline={comparisonTimelineData.timeline || []}
                                                    siSeries={comparisonTimelineData.siSeries || []}
                                                    maxGapMsUsed={comparisonTimelineData.maxGapMsUsed}
                                                    officialMetrics={comparisonTimelineData.officialMetrics}
                                                    segments={(comparisonTimelineData.segments || []) as TimelineSegment[]}
                                                    stabilityEvents={(comparisonTimelineData.stabilityEvents || []) as TimelineStabilityEvent[]}
                                                    speedViolations={comparisonTimelineData.speedViolations || []}
                                                    geofenceEvents={comparisonTimelineData.geofenceEvents || []}
                                                    geofences={comparisonTimelineData.geofences || []}
                                                    ruta={{
                                                        puntos: comparisonTimelineData.ruta?.puntos || [],
                                                        eventosEstabilidad: comparisonTimelineData.ruta?.eventosEstabilidad || [],
                                                        eventosVelocidad: comparisonTimelineData.ruta?.eventosVelocidad || [],
                                                        eventosGeocerca: comparisonTimelineData.ruta?.eventosGeocerca || [],
                                                        geocercas: comparisonTimelineData.ruta?.geocercas || comparisonTimelineData.geofences || [],
                                                        bounds: comparisonTimelineData.ruta?.bounds || { north: 0, south: 0, east: 0, west: 0 }
                                                    }}
                                                    onCurrentIdxChange={handleCurrentIdxChangeB}
                                                    onPlayingChange={handlePlayingChangeB}
                                                />
                                            ) : (
                                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', p: 0 }}>
                                                    <Typography variant="body2" color="text.secondary">
                                                        No hay datos de timeline para la sesión B
                                                    </Typography>
                                                </Box>
                                            )}
                                        </Box>
                                    </Grid>
                                </Grid>
                            ) : (
                                <Box sx={{
                                    width: '100%',
                                    flex: 1,
                                    minHeight: 300,
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexDirection: 'column',
                                    gap: 1
                                }}>
                                    <CircularProgress />
                                    <Typography variant="body1" fontWeight={600} color="text.secondary" sx={{ textAlign: 'center', maxWidth: '100%', whiteSpace: 'normal' }}>
                                        Preparando sesiones
                                    </Typography>
                                    <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', maxWidth: '100%' }}>
                                        Un momento…
                                    </Typography>
                                </Box>
                            )}
                        </Box>
                    ) : (
                        <Box sx={{
                            flex: 1,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexDirection: 'column',
                            gap: 0,
                            bgcolor: 'background.paper',
                            borderRadius: 0,
                            p: 0
                        }}>
                            <Typography variant="h6" color="text.secondary">
                                Esperando datos de las sesiones...
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                {!primaryTimelineData && 'Preparando sesión A…'}
                                {!comparisonTimelineData && 'Preparando sesión B…'}
                                {primaryTimelineData && !primaryTimelineData.timeline && 'Sesión A sin timeline'}
                                {comparisonTimelineData && !comparisonTimelineData.timeline && 'Sesión B sin timeline'}
                            </Typography>
                        </Box>
                    )
                ) : (
                    <Box sx={{
                        flex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexDirection: 'column',
                        gap: 1,
                        bgcolor: 'background.paper',
                        borderRadius: 1,
                        p: 3
                    }}>
                        <CompareIcon sx={{ fontSize: '3rem', color: 'text.secondary', mb: 1, opacity: 0.5 }} />
                        <Typography variant="h6" color="text.secondary">
                            Selecciona dos sesiones para comparar
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', maxWidth: 400 }}>
                            Usa los selectores de arriba para elegir las sesiones A y B
                        </Typography>
                    </Box>
                )}
            </Box>
        </Box>
    );
};

export default ComparisonPage;
