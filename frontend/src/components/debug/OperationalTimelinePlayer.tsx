/**
 * ⏱️ OperationalTimelinePlayer - Visor Temporal Operativo
 * 
 * Componente principal para reproducir el día completo con scrubbing manual
 * y modo automático tipo vídeo, sincronizando mapa, eventos, segmentos y estado.
 * 
 * Características:
 * - Timeline interactivo con bandas de segmentos y eventos
 * - Reproducción automática con controles de velocidad (0.5x a 30x)
 * - Modos: Por puntos o Tiempo real
 * - Vista de estado actual en tiempo real (clave operacional, rotativo, velocidad)
 * - Mapa sincronizado con la posición actual del timeline
 * - Eventos de estabilidad, velocidad y geocercas en tiempo real
 * - Tiempos acumulados por clave operacional
 * - Atajos de teclado: Espacio (play/pause), ← → (navegación), +/- (velocidad)
 * 
 * Integración con PDF:
 * - El PDF se genera desde SessionsAndRoutesView usando useRouteExportFunction
 * - El mapa del timeline NO se captura directamente en el PDF
 * - El PDF captura el mapa principal de SessionsAndRoutesView
 * 
 * @version 2.0
 * @date 2025-12-15
 * @updated 2025-12-15 - Mejoras visuales: Paper components, mejor jerarquía, transiciones suaves
 */

import BuildIcon from '@mui/icons-material/Build';
import CarIcon from '@mui/icons-material/DirectionsCar';
import FenceIcon from '@mui/icons-material/Fence';
import HomeIcon from '@mui/icons-material/Home';
import MapIcon from '@mui/icons-material/Map';
import FireIcon from '@mui/icons-material/LocalFireDepartment';
import SpeedIcon from '@mui/icons-material/Speed';
import ViewListIcon from '@mui/icons-material/ViewList';
import WarningIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Grid from '@mui/material/Grid';
import { useTheme } from '@mui/material/styles';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useStabilometreSettings } from '../../hooks/useStabilometreSettings';
import '../../styles/timeline-compact.css';
import '../../styles/timeline-visual-improvements.css';
import { logger } from '../../utils/logger';
import { BeepEngine } from '../../utils/stabilometre/BeepEngine';
import { calculateStabilometreState } from '../../utils/stabilometre/domain';
import { CurrentInstantCard } from './CurrentInstantCard';
import { RealtimeStats } from './RealtimeStats';
import { RouteMap } from './RouteMap';
import { ScreenReaderAnnouncer } from './ScreenReaderAnnouncer';
import { StabilometreExpanded } from './StabilometreExpanded';
import { StabilometreHUD } from './StabilometreHUD';
import { TimelineScrubber } from './TimelineScrubber';
import { TimelineSkeleton } from './TimelineSkeleton';
import { UpcomingEvents } from './UpcomingEvents';

interface TimelinePoint {
    idx: number;
    tMs: number;
    timestamp: string;
    lat: number;
    lon: number;
    speedKmh: number | null;
    rotativo: 'ON' | 'OFF' | 'UNKNOWN';
    opKey: 0 | 1 | 2 | 3 | 5;
    inGeofence: boolean;
    geofenceId?: string;
    geofenceName?: string;
    geofenceTag?: string | null;
    geofenceEvent?: {
        type: 'ENTER' | 'EXIT';
        geofenceId: string;
        geofenceName?: string;
    };
    stability?: {
        tipo: string;
        severidad: string;
        si?: number;
        // ✅ NUEVO: Dirección y aceleraciones
        turnDirection?: 'derecha' | 'izquierda' | 'frontal' | 'recto';
        lateralAccel?: number;
        longitudinalAccel?: number;
        verticalAccel?: number;
    };
    speedViolation?: {
        limite: number;
        exceso: number;
        tipoVia?: string;
    };
    accumulatedTimes?: {
        [key: number]: number;
    };
}

interface OfficialMetrics {
    totalDistanceKm: number;
    totalDurationSeconds: number;
    avgSpeed: number;
    maxSpeed: number;
}

export interface OperationalTimelinePlayerProps {
    timeline: TimelinePoint[];
    siSeries: Array<{ tMs: number; si: number | null }>; // ✅ NUEVO: Serie temporal SI
    maxGapMsUsed?: number; // ✅ NUEVO: Valor usado en backend para determinar si=null
    officialMetrics?: OfficialMetrics; // ✅ NUEVO: Métricas oficiales del backend
    hideMap?: boolean; // ✅ NUEVO: Ocultar mapa (útil para comparador con mapa compartido)
    segments: Array<{
        clave: number;
        nombre: string;
        startTime: string;
        endTime: string;
        duracionSegundos: number;
        startIdx?: number;
        endIdx?: number;
        anchorIdx?: number;
        labelHuman?: string;
    }>;
    stabilityEvents: Array<{
        id?: string;
        timestamp: string;
        tipo: string;
        severidad: string;
        si?: number;
        anchorIdx?: number;
        // ✅ NUEVO: Dirección y aceleraciones
        turnDirection?: 'derecha' | 'izquierda' | 'frontal' | 'recto';
        lateralAccel?: number;
        longitudinalAccel?: number;
        verticalAccel?: number;
    }>;
    speedViolations: Array<{
        id?: string;
        timestamp: string;
        velocidad: number;
        limite: number;
        exceso: number;
        tipoVia?: string;
        anchorIdx?: number;
    }>;
    geofenceEvents: Array<{
        id?: string;
        timestamp: string;
        type: 'ENTER' | 'EXIT';
        geofenceId: string;
        geofenceName?: string;
        anchorIdx?: number;
    }>;
    geofences: Array<{
        id: string;
        name: string;
        polygon?: Array<[number, number]>;
        color?: string;
        type?: string;
    }>;
    ruta: {
        puntos: Array<{
            lat: number;
            lon: number;
            timestamp: string;
            speed?: number | null;
        }>;
        eventosEstabilidad?: Array<{
            lat: number;
            lon: number;
            timestamp: string;
            tipo: string;
            severidad: string;
            si?: number;
            anchorIdx?: number;
        }>;
        eventosVelocidad?: Array<{
            lat: number;
            lon: number;
            timestamp: string;
            velocidad: number;
            limite: number;
            exceso: number;
            tipo?: string;
            anchorIdx?: number;
        }>;
        eventosGeocerca?: Array<{
            geofenceId: string;
            geofenceName?: string;
            type: 'ENTER' | 'EXIT';
            lat: number;
            lon: number;
            timestamp: string;
            anchorIdx?: number;
        }>;
        geocercas?: Array<{
            id: string;
            name: string;
            polygon?: Array<[number, number]>;
            color?: string;
            type?: string;
        }>;
        bounds: {
            north: number;
            south: number;
            east: number;
            west: number;
        };
    };
    onInstantClick?: (anchorIdx: number) => void;
    onCurrentIdxChange?: (currentIdx: number) => void; // ✅ NUEVO: Callback para cambios de currentIdx
    onPlayingChange?: (isPlaying: boolean) => void; // ✅ NUEVO: Callback para cambios de isPlaying
    /** Cuando true, el root no usa overflow:auto (evita scroll interno en visor embebido) */
    noRootScroll?: boolean;
    /** En vista avanzada: dar más espacio al mapa (40% timeline / 60% mapa) */
    preferMapWidth?: boolean;
}

// ✅ NUEVO: Interface para métodos imperativos (ref)
export interface OperationalTimelinePlayerRef {
    seekTo: (anchorIdx: number) => void;
    pause: () => void;
    play: () => void;
    getCurrentIdx: () => number; // ✅ NUEVO: Obtener currentIdx actual
    getStabilometreState: () => any; // ✅ NUEVO: Obtener estado del stabilometre
}

const SPEED_OPTIONS = [0.5, 1, 2, 5, 10, 30];

const OP_KEY_INFO: Record<number, { name: string; icon: React.ReactElement; color: string }> = {
    0: { name: 'Clave 0', icon: <BuildIcon />, color: '#6366f1' }, // Indigo
    1: { name: 'Clave 1', icon: <HomeIcon />, color: '#0ea5e9' }, // Cyan (cambiar de azul)
    2: { name: 'Clave 2', icon: <CarIcon />, color: '#ec4899' }, // Rosa
    3: { name: 'Clave 3', icon: <FireIcon />, color: '#f59e0b' }, // Ámbar (cambiar de púrpura)
    5: { name: 'Clave 5', icon: <CarIcon />, color: '#6b7280' } // Gris
};

const formatDuration = (seconds: number): string => {
    if (seconds < 0) seconds = 0;
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);

    // Si es menos de 1 hora, mostrar solo MM:SS
    if (hours === 0) {
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    // Si es 1 hora o más, mostrar HH:MM:SS
    return `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

export const OperationalTimelinePlayer = React.forwardRef<OperationalTimelinePlayerRef, OperationalTimelinePlayerProps>(({
    timeline,
    siSeries,
    maxGapMsUsed,
    officialMetrics,
    segments,
    stabilityEvents,
    speedViolations,
    geofenceEvents,
    geofences: _geofences,
    ruta,
    onInstantClick,
    hideMap = false,
    onCurrentIdxChange,
    onPlayingChange,
    noRootScroll = false,
    preferMapWidth = false
}, ref) => {
    const [currentIdx, setCurrentIdx] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [playSpeed, setPlaySpeed] = useState(1);
    const [playMode, setPlayMode] = useState<'points' | 'time'>('time');
    const [pauseOnEvents, setPauseOnEvents] = useState(false);
    const [highlightMode, setHighlightMode] = useState(false);
    const [stabilometreMode, setStabilometreMode] = useState<'compact' | 'expanded'>('compact'); // ✅ NUEVO: Modo Stabilometre

    // ✅ NUEVO: Ref para almacenar stabilometreState (para useImperativeHandle)
    const stabilometreStateRef = useRef<any>(null);

    // ✅ NUEVO: Exponer métodos imperativos (ref)
    useImperativeHandle(ref, () => ({
        seekTo: (anchorIdx: number) => {
            if (anchorIdx >= 0 && anchorIdx < timeline.length) {
                setCurrentIdx(anchorIdx);
                setIsPlaying(false); // Pausar al navegar
            }
        },
        pause: () => {
            setIsPlaying(false);
        },
        play: () => {
            setIsPlaying(true);
        },
        getCurrentIdx: () => currentIdx,
        getStabilometreState: () => stabilometreStateRef.current
    }), [timeline.length, currentIdx]);

    // ✅ MEJORA: Detectar dispositivos móviles
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const _isTablet = useMediaQuery(theme.breakpoints.between('md', 'lg'));
    // Vista activa en móvil: 'list' | 'map'
    const [mobileView, setMobileView] = useState<'list' | 'map'>('list');

    const animationFrameRef = useRef<number | null>(null);
    const lastFrameTimeRef = useRef<number>(0);
    const playheadMsRef = useRef<number>(0);
    const currentIdxRef = useRef<number>(0);
    const intervalIdRef = useRef<number | null>(null);
    const playSpeedRef = useRef<number>(1);
    const playModeRef = useRef<'points' | 'time'>('time');
    const isPlayingRef = useRef<boolean>(false);
    const pauseOnEventsRef = useRef<boolean>(false);

    // Actualizar refs cuando cambian los valores
    useEffect(() => {
        currentIdxRef.current = currentIdx;
        // ✅ NUEVO: Notificar cambios de currentIdx
        if (onCurrentIdxChange) {
            onCurrentIdxChange(currentIdx);
        }
    }, [currentIdx, onCurrentIdxChange]);

    useEffect(() => {
        playSpeedRef.current = playSpeed;
    }, [playSpeed]);

    useEffect(() => {
        playModeRef.current = playMode;
    }, [playMode]);

    useEffect(() => {
        isPlayingRef.current = isPlaying;
        // ✅ NUEVO: Notificar cambios de isPlaying
        if (onPlayingChange) {
            onPlayingChange(isPlaying);
        }
    }, [isPlaying, onPlayingChange]);

    useEffect(() => {
        pauseOnEventsRef.current = pauseOnEvents;
    }, [pauseOnEvents]);

    // ✅ NUEVO: Validación Fail Seguro del contrato siSeries
    const [siSeriesValid, setSiSeriesValid] = useState(true);
    const [siSeriesError, setSiSeriesError] = useState<string | undefined>(undefined);

    useEffect(() => {
        if (!siSeries || siSeries.length === 0) {
            // Si no hay siSeries, no es un error (puede ser que no haya mediciones)
            setSiSeriesValid(true);
            setSiSeriesError(undefined);
            return;
        }

        // Validar length
        if (siSeries.length !== timeline.length) {
            logger.error('❌ ERROR CRÍTICO: siSeries.length !== timeline.length', {
                siSeriesLength: siSeries.length,
                timelineLength: timeline.length
            });
            setSiSeriesValid(false);
            setSiSeriesError('series mismatch');
            return;
        }

        // Validar tMs coinciden
        for (let i = 0; i < timeline.length; i++) {
            if (siSeries[i].tMs !== timeline[i].tMs) {
                logger.error('❌ ERROR CRÍTICO: tMs mismatch en índice', {
                    index: i,
                    siSeriesTMs: siSeries[i].tMs,
                    timelineTMs: timeline[i].tMs
                });
                setSiSeriesValid(false);
                setSiSeriesError('series mismatch');
                return;
            }
        }

        setSiSeriesValid(true);
        setSiSeriesError(undefined);
    }, [siSeries, timeline]);

    const currentInstant = useMemo(() => timeline[currentIdx] || null, [timeline, currentIdx]);

    // ✅ NUEVO: Calcular estadísticas en tiempo real usando métricas oficiales del backend
    const realtimeStats = useMemo(() => {
        if (!currentInstant || timeline.length === 0) {
            return {
                distanceKm: 0,
                totalDistanceKm: officialMetrics?.totalDistanceKm || 0,
                avgSpeedKmh: 0,
                eventsCount: { stability: 0, speed: 0, geofence: 0 },
                totalEventsCount: { stability: 0, speed: 0, geofence: 0 }
            };
        }

        // ✅ Usar métricas oficiales del backend si están disponibles
        let distanceCurrent = 0;
        let distanceTotal = officialMetrics?.totalDistanceKm || 0;

        // Si tenemos métricas oficiales, calcular distancia actual como porcentaje del progreso
        if (officialMetrics && timeline.length > 0) {
            const progress = currentIdx / (timeline.length - 1);
            distanceCurrent = officialMetrics.totalDistanceKm * progress;
        } else {
            // Fallback: calcular desde GPS (sin filtrado)
            const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
                const R = 6371; // Radio de la Tierra en km
                const dLat = (lat2 - lat1) * Math.PI / 180;
                const dLon = (lon2 - lon1) * Math.PI / 180;
                const a =
                    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
                    Math.sin(dLon / 2) * Math.sin(dLon / 2);
                const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                return R * c;
            };

            // Calcular distancia hasta el punto actual
            for (let i = 1; i <= currentIdx && i < timeline.length; i++) {
                distanceCurrent += calculateDistance(
                    timeline[i - 1].lat,
                    timeline[i - 1].lon,
                    timeline[i].lat,
                    timeline[i].lon
                );
            }

            // Calcular distancia total
            for (let i = 1; i < timeline.length; i++) {
                distanceTotal += calculateDistance(
                    timeline[i - 1].lat,
                    timeline[i - 1].lon,
                    timeline[i].lat,
                    timeline[i].lon
                );
            }
        }

        // Velocidad promedio: usar oficial si está disponible, sino calcular
        let avgSpeedKmh = officialMetrics?.avgSpeed || 0;

        if (!officialMetrics) {
            let totalSpeed = 0;
            let speedCount = 0;
            for (let i = 0; i <= currentIdx; i++) {
                const speedVal = timeline[i].speedKmh ?? 0;
                if (speedVal > 0) {
                    totalSpeed += speedVal;
                    speedCount++;
                }
            }
            avgSpeedKmh = speedCount > 0 ? totalSpeed / speedCount : 0;
        }

        // Contar eventos hasta ahora y totales
        let stabilityCount = 0;
        let speedViolationCount = 0;
        let geofenceCount = 0;
        let stabilityTotal = 0;
        let speedViolationTotal = 0;
        let geofenceTotal = 0;

        for (let i = 0; i < timeline.length; i++) {
            if (timeline[i].stability) {
                stabilityTotal++;
                if (i <= currentIdx) stabilityCount++;
            }
            if (timeline[i].speedViolation) {
                speedViolationTotal++;
                if (i <= currentIdx) speedViolationCount++;
            }
            if (timeline[i].geofenceEvent) {
                geofenceTotal++;
                if (i <= currentIdx) geofenceCount++;
            }
        }

        return {
            distanceKm: distanceCurrent,
            totalDistanceKm: distanceTotal,
            avgSpeedKmh,
            eventsCount: {
                stability: stabilityCount,
                speed: speedViolationCount,
                geofence: geofenceCount
            },
            totalEventsCount: {
                stability: stabilityTotal,
                speed: speedViolationTotal,
                geofence: geofenceTotal
            }
        };
    }, [timeline, currentIdx, currentInstant, officialMetrics]);

    const activeSegment = useMemo(() => {
        if (!currentInstant) return null;
        return segments.find(s => {
            const startMs = new Date(s.startTime).getTime();
            const endMs = new Date(s.endTime).getTime();
            return currentInstant.tMs >= startMs && currentInstant.tMs <= endMs;
        }) || null;
    }, [currentInstant, segments]);

    const eventsAtCurrent = useMemo(() => {
        if (!currentInstant) return { stability: null, speed: null, geofence: null };

        return {
            stability: currentInstant.stability ? {
                tipo: currentInstant.stability.tipo,
                severidad: currentInstant.stability.severidad,
                si: currentInstant.stability.si ?? 0
            } : null,
            speed: currentInstant.speedViolation ? {
                limite: currentInstant.speedViolation.limite,
                exceso: currentInstant.speedViolation.exceso,
                tipoVia: currentInstant.speedViolation.tipoVia
            } : null,
            geofence: currentInstant.geofenceEvent ? {
                type: currentInstant.geofenceEvent.type,
                geofenceId: currentInstant.geofenceEvent.geofenceId,
                geofenceName: currentInstant.geofenceEvent.geofenceName
            } : null
        };
    }, [currentInstant]);

    // ✅ NUEVO: Hook para obtener SI en cada instante (priorizar evento si existe)
    const currentSI = useMemo(() => {
        // PRIORIDAD 1: SI del evento de estabilidad en este instante (más preciso)
        if (eventsAtCurrent.stability?.si !== undefined && eventsAtCurrent.stability.si !== null) {
            return eventsAtCurrent.stability.si;
        }

        // PRIORIDAD 2: SI de siSeries (serie temporal continua)
        if (siSeriesValid && siSeries && siSeries.length > 0) {
            return siSeries[currentIdx]?.si ?? null;
        }

        return null;
    }, [eventsAtCurrent.stability, siSeries, currentIdx, siSeriesValid]);

    // ✅ NUEVO: Calcular remainingStabilityPercent
    const remainingStabilityPercent = useMemo(() => {
        if (currentSI === null || currentSI === undefined) {
            return null;
        }
        // Clamp y redondeo
        const clamped = Math.max(0, Math.min(1, currentSI));
        return Math.round(clamped * 100);
    }, [currentSI]);

    // ✅ NUEVO: Calcular stabilometreState
    const stabilometreState = useMemo(() => {
        const state = calculateStabilometreState(remainingStabilityPercent);

        // Añadir errorMessage si hay error de validación
        if (!siSeriesValid && siSeriesError) {
            return {
                ...state,
                hasData: false,
                errorMessage: `NO DATA (${siSeriesError})`
            };
        }

        // Añadir errorMessage si gap > maxGapMs
        if (currentSI === null && maxGapMsUsed !== undefined) {
            return {
                ...state,
                errorMessage: `NO DATA (gap > ${maxGapMsUsed} ms)`
            };
        }

        return state;
    }, [remainingStabilityPercent, siSeriesValid, siSeriesError, currentSI, maxGapMsUsed]);

    // ✅ NUEVO: Actualizar ref cuando cambie stabilometreState
    useEffect(() => {
        stabilometreStateRef.current = stabilometreState;
    }, [stabilometreState]);

    // ✅ NUEVO: Historial de SI para gráfico expandido (últimos 5 min)
    const siHistory = useMemo(() => {
        if (!siSeriesValid || !siSeries || siSeries.length === 0 || !currentInstant) {
            return [];
        }

        const currentTime = new Date(currentInstant.timestamp).getTime();
        const fiveMinutesAgo = currentTime - (5 * 60 * 1000);

        const history: Array<{ timestamp: string; si: number | null }> = [];

        for (let i = Math.max(0, currentIdx - 300); i <= currentIdx; i++) {
            const point = timeline[i];
            const siData = siSeries[i];

            if (point && siData && new Date(point.timestamp).getTime() >= fiveMinutesAgo) {
                history.push({
                    timestamp: point.timestamp,
                    si: siData.si
                });
            }
        }

        return history;
    }, [timeline, siSeries, currentIdx, currentInstant, siSeriesValid]);

    // ✅ NUEVO: BeepEngine (instancia única con useRef)
    const beepEngineRef = useRef<BeepEngine | null>(null);

    useEffect(() => {
        // Crear instancia única
        if (!beepEngineRef.current) {
            beepEngineRef.current = new BeepEngine();
        }

        return () => {
            // Cleanup en unmount
            if (beepEngineRef.current) {
                beepEngineRef.current.cleanup();
                beepEngineRef.current = null;
            }
        };
    }, []);

    // ✅ NUEVO: Settings del Stabilometre
    const { settings: stabilometreSettings, toggleEnabled, toggleMuted } = useStabilometreSettings();

    // ✅ NUEVO: Sincronizar BeepEngine con estado
    useEffect(() => {
        if (!beepEngineRef.current) return;

        const engine = beepEngineRef.current;

        // Actualizar estado de mute
        engine.setMuted(stabilometreSettings.muted);

        // Parar si no está reproduciendo o está deshabilitado
        if (!isPlaying || !stabilometreSettings.enabled) {
            engine.stop();
            return;
        }

        // Armar audio y actualizar beep según estado
        engine.arm();
        engine.update(stabilometreState.beepMode, isPlaying);
    }, [isPlaying, stabilometreState.beepMode, stabilometreSettings.enabled, stabilometreSettings.muted]);

    // ✅ NUEVO: Armar audio en cualquier interacción del usuario
    useEffect(() => {
        const armOnInteraction = () => {
            if (beepEngineRef.current) {
                beepEngineRef.current.arm();
            }
        };

        // Armar en click, touch o keypress
        window.addEventListener('click', armOnInteraction, { once: true });
        window.addEventListener('touchstart', armOnInteraction, { once: true });
        window.addEventListener('keypress', armOnInteraction, { once: true });

        return () => {
            window.removeEventListener('click', armOnInteraction);
            window.removeEventListener('touchstart', armOnInteraction);
            window.removeEventListener('keypress', armOnInteraction);
        };
    }, []);

    const highlightIndices = useMemo(() => {
        const indices: number[] = [];

        // Inicio de cada segmento
        segments.forEach(seg => {
            if (seg.anchorIdx !== undefined) {
                indices.push(seg.anchorIdx);
            }
        });

        // Eventos de estabilidad MODERADA/GRAVE
        stabilityEvents.forEach(evt => {
            if (evt.anchorIdx !== undefined && (evt.severidad === 'MODERADA' || evt.severidad === 'GRAVE')) {
                indices.push(evt.anchorIdx);
            }
        });

        // Excesos graves de velocidad (considerar excesos > 20 km/h como relevantes)
        speedViolations.forEach(v => {
            if (v.anchorIdx !== undefined && v.exceso > 20) {
                indices.push(v.anchorIdx);
            }
        });

        // ENTER/EXIT de geocercas
        geofenceEvents.forEach(evt => {
            if (evt.anchorIdx !== undefined) {
                indices.push(evt.anchorIdx);
            }
        });

        return [...new Set(indices)].sort((a, b) => a - b);
    }, [segments, stabilityEvents, speedViolations, geofenceEvents]);

    // Función de búsqueda binaria optimizada para encontrar índice más cercano
    const findClosestIdx = useCallback((targetMs: number): number => {
        if (timeline.length === 0) return 0;
        if (targetMs <= timeline[0].tMs) return 0;
        if (targetMs >= timeline[timeline.length - 1].tMs) return timeline.length - 1;

        let left = 0;
        let right = timeline.length - 1;

        while (left < right) {
            const mid = Math.floor((left + right) / 2);
            if (timeline[mid].tMs < targetMs) {
                left = mid + 1;
            } else {
                right = mid;
            }
        }

        // Verificar cuál es más cercano: left o left-1
        if (left > 0) {
            const diffLeft = Math.abs(timeline[left].tMs - targetMs);
            const diffLeftMinus1 = Math.abs(timeline[left - 1].tMs - targetMs);
            return diffLeft < diffLeftMinus1 ? left : left - 1;
        }
        return left;
    }, [timeline]);

    // Lógica de reproducción automática optimizada
    useEffect(() => {
        // Limpiar cualquier animación/intervalo anterior
        if (animationFrameRef.current) {
            cancelAnimationFrame(animationFrameRef.current);
            animationFrameRef.current = null;
        }
        if (intervalIdRef.current !== null) {
            clearInterval(intervalIdRef.current);
            intervalIdRef.current = null;
        }

        if (!isPlaying) {
            lastFrameTimeRef.current = 0;
            return;
        }

        // Usar intervalo para modo 'points' (más eficiente que requestAnimationFrame)
        if (playMode === 'points') {
            // Modo puntos: usar setInterval con step basado en velocidad
            // playSpeed 0.5x = 1 punto cada 200ms, 1x = 1 punto cada 100ms, 2x = 2 puntos cada 50ms, 5x = 5 puntos cada 20ms, 10x = 10 puntos cada 10ms, 30x = 30 puntos cada 3ms
            const _step = Math.max(1, Math.ceil(playSpeed));
            // Calcular intervalo basado en velocidad: más rápido = menos ms entre actualizaciones
            // playSpeed 0.5x = 200ms, 1x = 100ms, 2x = 50ms, 5x = 20ms, 10x = 10ms, 30x = 3ms
            const baseIntervalMs = 100; // Intervalo base para 1x
            const intervalMs = Math.max(3, Math.floor(baseIntervalMs / playSpeed));

            intervalIdRef.current = window.setInterval(() => {
                setCurrentIdx(prevIdx => {
                    if (highlightMode) {
                        // En modo highlight, avanzar al siguiente highlight
                        const nextHighlightIdx = highlightIndices.find(idx => idx > prevIdx);
                        if (nextHighlightIdx !== undefined) {
                            return nextHighlightIdx;
                        } else {
                            setIsPlaying(false);
                            return timeline.length - 1;
                        }
                    }

                    // Calcular siguiente índice: avanzar 'step' puntos según la velocidad actual
                    const currentSpeed = playSpeedRef.current;
                    const currentStep = Math.max(1, Math.ceil(currentSpeed));
                    const nextIdx = prevIdx + currentStep;

                    if (nextIdx >= timeline.length) {
                        // ✅ AUTO-STOP: Detener reproducción al llegar al final
                        logger.info('⏹️ Timeline finalizado (modo puntos), deteniendo reproducción');
                        setIsPlaying(false);
                        if (intervalIdRef.current != null) clearInterval(intervalIdRef.current);
                        intervalIdRef.current = null;
                        return timeline.length - 1; // Mantenerse en el último punto
                    }

                    // ✅ NUEVO: Verificar si hay evento de estabilidad en el punto que vamos a alcanzar
                    if (pauseOnEventsRef.current && timeline[nextIdx]?.stability) {
                        logger.info('⏸️ Auto-pausa activada por evento de estabilidad en punto:', nextIdx);
                        setIsPlaying(false);
                    }

                    return nextIdx;
                });
            }, intervalMs);
        } else {
            // Modo tiempo: usar requestAnimationFrame con búsqueda binaria
            // Inicializar playhead al timestamp del índice actual si no está inicializado
            const startIdx = currentIdxRef.current;
            if (playheadMsRef.current === 0 || playheadMsRef.current < timeline[0]?.tMs) {
                playheadMsRef.current = timeline[startIdx]?.tMs || timeline[0]?.tMs || 0;
            }

            const animate = (currentTime: number) => {
                // Verificar si sigue reproduciendo usando ref (evita closure stale)
                if (!isPlayingRef.current) {
                    return;
                }

                // Inicializar lastFrameTime si es la primera vez (cuando cambia la velocidad, se resetea a 0)
                if (lastFrameTimeRef.current === 0) {
                    lastFrameTimeRef.current = currentTime;
                    // Asegurar que el playhead esté en el timestamp correcto del índice actual
                    const currentIdxValue = currentIdxRef.current;
                    if (playheadMsRef.current !== timeline[currentIdxValue]?.tMs) {
                        playheadMsRef.current = timeline[currentIdxValue]?.tMs || timeline[0]?.tMs || 0;
                    }
                }

                // Calcular deltaTime en milisegundos y multiplicar por playSpeed actual
                // Si playSpeed es 2x, el tiempo avanza el doble de rápido (deltaTime * 2)
                // Si playSpeed es 0.5x, el tiempo avanza la mitad de rápido (deltaTime * 0.5)
                const deltaTimeMs = currentTime - lastFrameTimeRef.current;

                // Solo procesar si ha pasado tiempo suficiente (evitar divisiones por cero o valores muy pequeños)
                if (deltaTimeMs > 0) {
                    // ✅ ARREGLO: Leer velocidad directamente del ref en cada frame
                    const currentSpeed = playSpeedRef.current;

                    // En modo tiempo real, el deltaTime es en milisegundos de JS (performance.now())
                    // pero representa tiempo "real" que pasó. Para simular velocidades, necesitamos
                    // multiplicar por la velocidad para que el playhead avance más rápido
                    const scaledDeltaTime = deltaTimeMs * currentSpeed;
                    lastFrameTimeRef.current = currentTime;
                    playheadMsRef.current += scaledDeltaTime;

                    // Usar búsqueda binaria para encontrar el índice más cercano al playhead
                    const newIdx = findClosestIdx(playheadMsRef.current);
                    const currentIdxValue = currentIdxRef.current;

                    // Asegurar que siempre avance, incluso si hay gaps entre segmentos
                    if (newIdx === currentIdxValue && playheadMsRef.current > timeline[currentIdxValue]?.tMs) {
                        // Si el playhead está más adelante que el punto actual, avanzar al siguiente
                        if (currentIdxValue < timeline.length - 1) {
                            const nextIdx = currentIdxValue + 1;
                            currentIdxRef.current = nextIdx;
                            setCurrentIdx(nextIdx);
                            // Actualizar playhead al timestamp del siguiente punto para evitar quedarse atascado
                            playheadMsRef.current = Math.max(playheadMsRef.current, timeline[nextIdx]?.tMs || playheadMsRef.current);

                            // ✅ NUEVO: Verificar si hay evento de estabilidad en el punto que acabamos de alcanzar
                            if (pauseOnEventsRef.current && timeline[nextIdx]?.stability) {
                                logger.info('⏸️ Auto-pausa activada por evento de estabilidad en punto:', nextIdx);
                                setIsPlaying(false);
                                return; // Detener la animación inmediatamente
                            }
                        }
                    } else if (newIdx !== currentIdxValue && newIdx > currentIdxValue) {
                        // Solo actualizar si el nuevo índice es diferente y mayor (avanzar, no retroceder)
                        currentIdxRef.current = newIdx;
                        setCurrentIdx(newIdx);

                        // ✅ NUEVO: Verificar si hay evento de estabilidad en el punto que acabamos de alcanzar
                        if (pauseOnEventsRef.current && timeline[newIdx]?.stability) {
                            logger.info('⏸️ Auto-pausa activada por evento de estabilidad en punto:', newIdx);
                            setIsPlaying(false);
                            return; // Detener la animación inmediatamente
                        }
                    }
                }

                // Verificar si llegamos al final
                if (playheadMsRef.current >= timeline[timeline.length - 1].tMs) {
                    // ✅ AUTO-STOP: Detener reproducción al llegar al final
                    logger.info('⏹️ Timeline finalizado, deteniendo reproducción');
                    setIsPlaying(false);
                    setCurrentIdx(timeline.length - 1);
                    currentIdxRef.current = timeline.length - 1;
                    playheadMsRef.current = timeline[timeline.length - 1].tMs;
                    return; // Detener animación
                }

                animationFrameRef.current = requestAnimationFrame(animate);
            };

            // Resetear lastFrameTime para que el siguiente frame calcule correctamente el deltaTime
            // Esto permite que cuando cambia la velocidad, el siguiente frame use la nueva velocidad
            lastFrameTimeRef.current = 0;
            animationFrameRef.current = requestAnimationFrame(animate);
        }

        return () => {
            if (animationFrameRef.current) {
                cancelAnimationFrame(animationFrameRef.current);
                animationFrameRef.current = null;
            }
            if (intervalIdRef.current !== null) {
                clearInterval(intervalIdRef.current);
                intervalIdRef.current = null;
            }
            lastFrameTimeRef.current = 0;
        };
    }, [isPlaying, playSpeed, playMode, highlightMode, timeline, findClosestIdx, highlightIndices]);

    const handleScrub = useCallback((idx: number) => {
        // ✅ NUEVO: Parar BeepEngine en scrub
        if (beepEngineRef.current) {
            beepEngineRef.current.stop();
        }
        setCurrentIdx(idx);
        setIsPlaying(false);
    }, []);

    const handleSegmentClick = useCallback((segmentIdx: number) => {
        const segment = segments[segmentIdx];
        if (segment?.anchorIdx !== undefined) {
            handleScrub(segment.anchorIdx);
        } else if (segment?.startIdx !== undefined) {
            handleScrub(segment.startIdx);
        }
    }, [segments, handleScrub]);

    const handleEventClick = useCallback((eventIdx: number, type: 'stability' | 'speed' | 'geofence') => {
        let targetIdx: number | undefined;

        if (type === 'stability') {
            targetIdx = stabilityEvents[eventIdx]?.anchorIdx;
        } else if (type === 'speed') {
            targetIdx = speedViolations[eventIdx]?.anchorIdx;
        } else if (type === 'geofence') {
            targetIdx = geofenceEvents[eventIdx]?.anchorIdx;
        }

        if (targetIdx !== undefined) {
            handleScrub(targetIdx);
        }
    }, [stabilityEvents, speedViolations, geofenceEvents, handleScrub]);

    // ✅ NUEVO: Saltar al siguiente evento
    const jumpToNextEvent = useCallback(() => {
        // Buscar el siguiente punto con evento
        for (let i = currentIdx + 1; i < timeline.length; i++) {
            const point = timeline[i];
            if (point.stability || point.speedViolation || point.geofenceEvent) {
                handleScrub(i);
                logger.info('⏭️ Saltando al siguiente evento en índice:', i);
                return;
            }
        }
        logger.info('⏭️ No hay más eventos después del punto actual');
    }, [currentIdx, timeline, handleScrub]);

    // Atajos de teclado
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (timeline.length === 0) return;
            // Ignorar si el usuario está escribiendo en un input/textarea (ej. modal Evaluar sesión)
            if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
                return;
            }

            switch (event.key) {
                case ' ': // Espacio para Play/Pause
                    event.preventDefault();
                    setIsPlaying(prev => !prev);
                    break;
                case 'ArrowLeft': // Flecha izquierda para Step Back
                    event.preventDefault();
                    setCurrentIdx(prev => Math.max(0, prev - 1));
                    setIsPlaying(false);
                    break;
                case 'ArrowRight': // Flecha derecha para Step Forward
                    event.preventDefault();
                    // Ctrl+→ para saltar al siguiente evento
                    if (event.ctrlKey) {
                        jumpToNextEvent();
                    } else {
                        setCurrentIdx(prev => Math.min(timeline.length - 1, prev + 1));
                    }
                    setIsPlaying(false);
                    break;
                case '+': // Aumentar velocidad
                    event.preventDefault();
                    setPlaySpeed(prev => {
                        const currentSpeedIdx = SPEED_OPTIONS.indexOf(prev);
                        if (currentSpeedIdx < SPEED_OPTIONS.length - 1) {
                            return SPEED_OPTIONS[currentSpeedIdx + 1];
                        }
                        return prev;
                    });
                    break;
                case '-': // Disminuir velocidad
                    event.preventDefault();
                    setPlaySpeed(prev => {
                        const currentSpeedIdx = SPEED_OPTIONS.indexOf(prev);
                        if (currentSpeedIdx > 0) {
                            return SPEED_OPTIONS[currentSpeedIdx - 1];
                        }
                        return prev;
                    });
                    break;
                default:
                    break;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [timeline.length, jumpToNextEvent]);

    // ✅ Callbacks para controles del Timeline (deben estar en el nivel superior)
    const handlePlayPause = useCallback(() => setIsPlaying(prev => !prev), []);
    const handleStepBack = useCallback(() => setCurrentIdx(prev => Math.max(0, prev - 1)), []);
    const handleStepForward = useCallback(() => setCurrentIdx(prev => Math.min(timeline.length - 1, prev + 1)), [timeline.length]);
    const handleSpeedChange = useCallback((speed: number) => setPlaySpeed(speed), []);
    const handleModeChange = useCallback((mode: 'points' | 'time') => setPlayMode(mode), []);
    const handlePauseOnEventsChange = useCallback((enabled: boolean) => setPauseOnEvents(enabled), []);
    const handleHighlightModeChange = useCallback((enabled: boolean) => setHighlightMode(enabled), []);

    // ✅ BALANCED: Padding de 4px para diseño compacto pero legible
    useEffect(() => {
        const styleId = 'timeline-compact-override';
        let styleElement = document.getElementById(styleId) as HTMLStyleElement;

        if (!styleElement) {
            styleElement = document.createElement('style');
            styleElement.id = styleId;
            document.head.appendChild(styleElement);
        }

        styleElement.textContent = `
            .timeline-compact-box {
                padding: 2px !important;
                margin: 0 !important;
                margin-bottom: 2px !important;
                border-radius: 2px !important;
                background: #ffffff !important;
                border: 1px solid #e5e7eb !important;
            }
            .timeline-compact-box.MuiBox-root,
            div.timeline-compact-box.MuiBox-root,
            body div.timeline-compact-box.MuiBox-root,
            #root .timeline-compact-box.MuiBox-root {
                padding: 2px !important;
                margin: 0 !important;
                margin-bottom: 2px !important;
            }
        `;

        return () => {
            const element = document.getElementById(styleId);
            if (element) {
                element.remove();
            }
        };
    }, []);

    // ✅ Loading state
    if (timeline.length === 0) {
        return <TimelineSkeleton />;
    }

    return (
        <Box
            className="timeline-player-root"
            role="region"
            aria-label="Reproductor de Timeline Operativo"
            aria-live="polite"
            sx={{ width: '100%', height: '100%', boxSizing: 'border-box', overflow: noRootScroll ? 'hidden' : 'auto', m: 0, p: 0 }}
        >
            {/* Screen Reader Announcements */}
            <ScreenReaderAnnouncer
                currentSpeed={currentInstant?.speedKmh}
                currentEvent={
                    eventsAtCurrent.stability?.tipo ||
                    (eventsAtCurrent.speed ? 'Exceso de velocidad' : null) ||
                    (eventsAtCurrent.geofence ? `Geocerca: ${eventsAtCurrent.geofence.type === 'ENTER' ? 'Entrada' : 'Salida'}` : null)
                }
                currentSegment={activeSegment?.labelHuman || activeSegment?.nombre}
                isPlaying={isPlaying}
            />

            {/* Toggle móvil: alternar entre sesiones y mapa */}
            {isMobile && !hideMap && (
                <Box sx={{ display: 'flex', gap: 0, mb: '2px', flexShrink: 0 }}>
                    <Button
                        fullWidth
                        variant={mobileView === 'list' ? 'contained' : 'outlined'}
                        size="small"
                        startIcon={<ViewListIcon />}
                        onClick={() => setMobileView('list')}
                        sx={{
                            borderRadius: 0,
                            minHeight: 44,
                            textTransform: 'none',
                            fontSize: '0.82rem',
                            fontWeight: mobileView === 'list' ? 600 : 400,
                        }}
                    >
                        Sesiones
                    </Button>
                    <Button
                        fullWidth
                        variant={mobileView === 'map' ? 'contained' : 'outlined'}
                        size="small"
                        startIcon={<MapIcon />}
                        onClick={() => setMobileView('map')}
                        sx={{
                            borderRadius: 0,
                            minHeight: 44,
                            textTransform: 'none',
                            fontSize: '0.82rem',
                            fontWeight: mobileView === 'map' ? 600 : 400,
                        }}
                    >
                        Mapa
                    </Button>
                </Box>
            )}

            <Grid container spacing={0} sx={{
                width: '100%',
                maxWidth: '100%',
                minHeight: '100%',
                m: 0,
                p: isMobile ? '1px' : '2px',
                boxSizing: 'border-box',
                gap: isMobile ? '1px' : '2px',
                flexDirection: isMobile ? 'column' : 'row',
                alignItems: 'stretch',
                '& > .MuiGrid-item': {
                    p: 0,
                    m: 0,
                    boxSizing: 'border-box'
                }
            }}>
                {/* 🔵 COLUMNA IZQUIERDA: Controles + Timeline + Datos (ocupa todo si hideMap=true) */}
                <Grid item xs={12} md={12} lg={hideMap ? 12 : (preferMapWidth ? 5 : 6)} sx={{
                    p: 0,
                    m: 0,
                    display: isMobile && !hideMap ? (mobileView === 'list' ? 'flex' : 'none') : 'flex',
                    flexDirection: 'column',
                    gap: 0.5,
                    boxSizing: 'border-box',
                    alignItems: 'stretch',
                    order: isMobile ? 1 : 0
                }}>
                    {/* 1. Timeline Scrubber con Controles Integrados */}
                    <TimelineScrubber
                        timeline={timeline}
                        segments={segments}
                        stabilityEvents={stabilityEvents}
                        speedViolations={speedViolations}
                        geofenceEvents={geofenceEvents}
                        currentIdx={currentIdx}
                        onScrub={handleScrub}
                        onSegmentClick={handleSegmentClick}
                        onEventClick={handleEventClick}
                        isPlaying={isPlaying}
                        playSpeed={playSpeed}
                        playMode={playMode}
                        pauseOnEvents={pauseOnEvents}
                        highlightMode={highlightMode}
                        onPlayPause={handlePlayPause}
                        onStepBack={handleStepBack}
                        onStepForward={handleStepForward}
                        onSpeedChange={handleSpeedChange}
                        onModeChange={handleModeChange}
                        onPauseOnEventsChange={handlePauseOnEventsChange}
                        onHighlightModeChange={handleHighlightModeChange}
                        onJumpToNextEvent={jumpToNextEvent}
                    />

                    {/* Leyenda en dos líneas */}
                    <Box sx={{
                        px: 0.5,
                        py: 0.25,
                        mb: 0.25,
                        borderRadius: 1,
                        bgcolor: 'background.paper',
                        border: '1px solid',
                        borderColor: 'divider'
                    }}>
                        {/* Primera línea: Estados */}
                        <Box sx={{
                            display: 'flex',
                            gap: 0.25,
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            mb: 0.25
                        }}>
                            <Typography variant="caption" sx={{ fontSize: '0.65rem', color: 'text.secondary', mr: 0.25, fontWeight: 600 }}>
                                Estados:
                            </Typography>
                            {Object.entries(OP_KEY_INFO).map(([key, info]) => {
                                const label = key === '0' ? 'Taller' : info.name;
                                return (
                                    <Chip
                                        key={key}
                                        icon={React.cloneElement(info.icon, { sx: { fontSize: '0.7rem' } })}
                                        label={label}
                                        size="small"
                                        sx={{
                                            height: '20px',
                                            fontSize: '0.65rem',
                                            bgcolor: `${info.color}15`,
                                            color: info.color,
                                            border: `1px solid ${info.color}40`,
                                            '& .MuiChip-icon': {
                                                fontSize: '0.7rem',
                                                color: info.color,
                                                marginLeft: '2px'
                                            },
                                            '& .MuiChip-label': {
                                                padding: '0 3px',
                                                fontWeight: 500
                                            }
                                        }}
                                    />
                                );
                            })}
                        </Box>

                        {/* Segunda línea: Eventos */}
                        <Box sx={{
                            display: 'flex',
                            gap: 0.25,
                            flexWrap: 'wrap',
                            alignItems: 'center'
                        }}>
                            <Typography variant="caption" sx={{ fontSize: '0.65rem', color: 'text.secondary', mr: 0.25, fontWeight: 600 }}>
                                Eventos:
                            </Typography>
                            {/* Eventos de estabilidad */}
                            <Chip
                                icon={<WarningIcon sx={{ fontSize: '0.7rem' }} />}
                                label="Grave"
                                size="small"
                                sx={{
                                    height: '20px',
                                    fontSize: '0.65rem',
                                    bgcolor: '#dc262615',
                                    color: '#dc2626',
                                    border: '1px solid #dc262640',
                                    '& .MuiChip-icon': { fontSize: '0.7rem', color: '#dc2626', marginLeft: '2px' },
                                    '& .MuiChip-label': { padding: '0 3px', fontWeight: 500 }
                                }}
                            />
                            <Chip
                                icon={<WarningIcon sx={{ fontSize: '0.7rem' }} />}
                                label="Moderada"
                                size="small"
                                sx={{
                                    height: '20px',
                                    fontSize: '0.65rem',
                                    bgcolor: '#ea580c15',
                                    color: '#ea580c',
                                    border: '1px solid #ea580c40',
                                    '& .MuiChip-icon': { fontSize: '0.7rem', color: '#ea580c', marginLeft: '2px' },
                                    '& .MuiChip-label': { padding: '0 3px', fontWeight: 500 }
                                }}
                            />
                            <Chip
                                icon={<WarningIcon sx={{ fontSize: '0.7rem' }} />}
                                label="Leve"
                                size="small"
                                sx={{
                                    height: '20px',
                                    fontSize: '0.65rem',
                                    bgcolor: '#facc1515',
                                    color: '#b45309',
                                    border: '1px solid #facc1540',
                                    '& .MuiChip-icon': { fontSize: '0.7rem', color: '#b45309', marginLeft: '2px' },
                                    '& .MuiChip-label': { padding: '0 3px', fontWeight: 500 }
                                }}
                            />
                            {/* Evento de velocidad */}
                            <Chip
                                icon={<SpeedIcon sx={{ fontSize: '0.7rem' }} />}
                                label="Velocidad"
                                size="small"
                                sx={{
                                    height: '20px',
                                    fontSize: '0.65rem',
                                    bgcolor: '#8b5cf615',
                                    color: '#8b5cf6',
                                    border: '1px solid #8b5cf640',
                                    '& .MuiChip-icon': { fontSize: '0.7rem', color: '#8b5cf6', marginLeft: '2px' },
                                    '& .MuiChip-label': { padding: '0 3px', fontWeight: 500 }
                                }}
                            />
                            {/* Eventos de geofencia */}
                            <Chip
                                icon={<FenceIcon sx={{ fontSize: '0.7rem' }} />}
                                label="Entrada"
                                size="small"
                                sx={{
                                    height: '20px',
                                    fontSize: '0.65rem',
                                    bgcolor: '#22c55e15',
                                    color: '#16a34a',
                                    border: '1px solid #22c55e40',
                                    '& .MuiChip-icon': { fontSize: '0.7rem', color: '#16a34a', marginLeft: '2px' },
                                    '& .MuiChip-label': { padding: '0 3px', fontWeight: 500 }
                                }}
                            />
                            <Chip
                                icon={<FenceIcon sx={{ fontSize: '0.7rem' }} />}
                                label="Salida"
                                size="small"
                                sx={{
                                    height: '20px',
                                    fontSize: '0.65rem',
                                    bgcolor: '#1e40af15',
                                    color: '#1e40af',
                                    border: '1px solid #1e40af40',
                                    '& .MuiChip-icon': { fontSize: '0.7rem', color: '#1e40af', marginLeft: '2px' },
                                    '& .MuiChip-label': { padding: '0 3px', fontWeight: 500 }
                                }}
                            />
                        </Box>
                    </Box>

                    {/* 2. Estado Actual + Eventos (Componente Unificado) */}
                    <CurrentInstantCard
                        currentInstant={currentInstant}
                        activeSegment={activeSegment}
                        eventsAtCurrent={eventsAtCurrent}
                        onInstantClick={onInstantClick}
                    />

                    {/* 3. Tiempos Acumulados */}
                    {currentInstant?.accumulatedTimes && (
                        <>
                            <Box sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 0.25,
                                flexWrap: 'wrap',
                                p: '2px',
                                m: 0,
                                mb: '2px',
                                borderRadius: '2px',
                                bgcolor: '#ffffff',
                                border: '1px solid #e5e7eb',
                                transition: 'all 0.2s ease',
                                '&:hover': {
                                    bgcolor: '#f9fafb',
                                    borderColor: '#d1d5db'
                                }
                            }}>
                                {Object.entries(OP_KEY_INFO).map(([key, info]) => {
                                    const seconds = currentInstant.accumulatedTimes?.[Number(key)] ?? 0;
                                    if (seconds === 0) return null;

                                    return (
                                        <Chip
                                            key={key}
                                            icon={info.icon as React.ReactElement}
                                            label={`${info.name}: ${formatDuration(seconds)}`}
                                            size="small"
                                            sx={{
                                                bgcolor: `${info.color}15`,
                                                color: info.color,
                                                border: `1px solid ${info.color}40`,
                                                height: '18px',
                                                fontSize: '0.65rem',
                                                fontWeight: 500,
                                                '& .MuiChip-icon': {
                                                    fontSize: '0.7rem',
                                                    marginLeft: '3px',
                                                    color: info.color
                                                },
                                                '& .MuiChip-label': { padding: '0 2px' },
                                                transition: 'all 0.2s ease',
                                                '&:hover': {
                                                    bgcolor: `${info.color}25`,
                                                    transform: 'translateY(-1px)',
                                                    boxShadow: `0 2px 4px ${info.color}30`
                                                }
                                            }}
                                        />
                                    );
                                })}
                            </Box>
                        </>
                    )}

                    {/* 4. Estadísticas en Tiempo Real */}
                    <RealtimeStats
                        distanceKm={realtimeStats.distanceKm}
                        totalDistanceKm={realtimeStats.totalDistanceKm}
                        avgSpeedKmh={realtimeStats.avgSpeedKmh}
                        eventsCount={realtimeStats.eventsCount}
                        totalEventsCount={realtimeStats.totalEventsCount}
                    />

                    {/* 5. Próximos Eventos */}
                    <UpcomingEvents
                        timeline={timeline}
                        currentIdx={currentIdx}
                        maxEvents={3}
                        onEventClick={handleScrub}
                    />

                </Grid>

                {/* 🟢 COLUMNA DERECHA: Stabilometre + Mapa (oculto si hideMap=true) */}
                {!hideMap && (
                    <Grid item xs={12} md={12} lg={preferMapWidth ? 7 : 6} sx={{
                        p: 0,
                        m: 0,
                        display: isMobile ? (mobileView === 'map' ? 'flex' : 'none') : 'flex',
                        flexDirection: 'column',
                        gap: 0.5,
                        boxSizing: 'border-box',
                        alignItems: 'stretch',
                        order: isMobile ? 2 : 0,
                        minHeight: isMobile ? '360px' : (preferMapWidth ? '560px' : '500px'),
                        minWidth: 0,
                        flex: 1
                    }}>
                        {/* 1. Stabilometre HUD */}
                        {stabilometreSettings.enabled && (
                            stabilometreMode === 'compact' ? (
                                <StabilometreHUD
                                    state={stabilometreState}
                                    isPlaying={isPlaying}
                                    onMute={toggleMuted}
                                    maxGapMsUsed={maxGapMsUsed}
                                    enabled={stabilometreSettings.enabled}
                                    muted={stabilometreSettings.muted}
                                    onToggleEnabled={toggleEnabled}
                                    hasStabilityEvent={!!eventsAtCurrent.stability}
                                    onToggleExpanded={() => setStabilometreMode('expanded')}
                                    siHistory={siHistory}
                                    // ✅ NUEVO: Pasar dirección y aceleración lateral desde evento actual
                                    turnDirection={currentInstant?.stability?.turnDirection}
                                    lateralAccel={currentInstant?.stability?.lateralAccel}
                                />
                            ) : (
                                <StabilometreExpanded
                                    state={stabilometreState}
                                    isPlaying={isPlaying}
                                    onMute={toggleMuted}
                                    onToggleMode={() => setStabilometreMode('compact')}
                                    maxGapMsUsed={maxGapMsUsed}
                                    muted={stabilometreSettings.muted}
                                    siHistory={siHistory}
                                />
                            )
                        )}

                        {/* Mapa - más altura en vista avanzada (preferMapWidth) para mejor visualización */}
                        <Box
                            sx={{
                                flex: 1,
                                minHeight: isMobile ? 280 : (preferMapWidth ? 460 : 320),
                                height: isMobile ? '400px' : '100%',
                                display: 'flex',
                                flexDirection: 'column',
                                overflow: 'hidden',
                                m: 0,
                                p: 0
                            }}
                        >
                            <RouteMap
                                ruta={ruta}
                                timeline={timeline}
                                currentIdx={currentIdx}
                                showRouteUntilCurrent={true}
                                highlightActiveSegment={true}
                                onPointClick={(anchorIdx) => handleScrub(anchorIdx)}
                                onEventClick={(type, anchorIdx) => {
                                    if (anchorIdx !== undefined) {
                                        handleScrub(anchorIdx);
                                    }
                                }}
                            />
                        </Box>
                    </Grid>
                )}
            </Grid>
        </Box>
    );
});

// ✅ NUEVO: Display name para debugging
OperationalTimelinePlayer.displayName = 'OperationalTimelinePlayer';
