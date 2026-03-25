/**
 * DualVisorComparison - Comparador Dual REAL de Sesiones
 * 
 * Componente que permite comparar dos sesiones lado a lado con:
 * - Dos visores completos con mapas y eventos
 * - Timeline con play/pause sincronizado
 * - Control de velocidad de reproducción
 * - HUD de estabilidad para cada visor
 * - Sincronización temporal entre ambas sesiones
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import CloseIcon from '@mui/icons-material/Close';
import CompareIcon from '@mui/icons-material/CompareArrows';
import VehicleIcon from '@mui/icons-material/DirectionsCar';
import EventIcon from '@mui/icons-material/Event';
import LocationIcon from '@mui/icons-material/MyLocation';
import PauseIcon from '@mui/icons-material/Pause';
import PlayIcon from '@mui/icons-material/PlayArrow';
import ReplayIcon from '@mui/icons-material/Replay';
import RouteIcon from '@mui/icons-material/Route';
import { default as SpeedIcon, default as SpeedoIcon } from '@mui/icons-material/Speed';
import SwapIcon from '@mui/icons-material/SwapHoriz';
import SyncIcon from '@mui/icons-material/Sync';
import SyncDisabledIcon from '@mui/icons-material/SyncDisabled';
import TimerIcon from '@mui/icons-material/Timer';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Slider from '@mui/material/Slider';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { apiService } from '../../services/api';
import { formatDistance, formatDuration, formatSpeed } from '../../utils/formatters';
import { logger } from '../../utils/logger';
import RouteMapComponent from '../maps/RouteMapComponent';
import { VehicleSessionSelector } from '../selectors/VehicleSessionSelector';

interface DualVisorComparisonProps {
    open: boolean;
    onClose: () => void;
    initialSessionA?: {
        vehicleId: string;
        sessionId: string;
    };
}

/** Evento en ruta para filtrado por tiempo de reproducción */
interface DualVisorRouteEvent {
    id?: string;
    lat?: number;
    lng?: number;
    type?: string;
    severity?: string;
    timestamp?: string | Date | number;
    si?: number;
    roll?: number;
    ay?: number;
    gx?: number;
    speed?: number;
}

interface SessionData {
    sessionId: string;
    vehicleId: string;
    vehicleName: string;
    date: string;
    duration: number; // segundos
    distance: number;
    avgSpeed: number;
    maxSpeed: number;
    eventCount: number;
    rotativoTime?: number;
    route: Array<{ lat: number; lng: number; speed: number; timestamp: Date | string }>;
    events: DualVisorRouteEvent[];
}

interface PlaybackState {
    isPlaying: boolean;
    currentTime: number; // En segundos desde el inicio
    playbackSpeed: number; // 0.5, 1, 2, 4
}

export const DualVisorComparison: React.FC<DualVisorComparisonProps> = ({
    open,
    onClose,
    initialSessionA
}) => {
    // ====================================
    // ESTADOS DE SESIONES
    // ====================================
    const [vehicleIdA, setVehicleIdA] = useState(initialSessionA?.vehicleId || '');
    const [sessionIdA, setSessionIdA] = useState(initialSessionA?.sessionId || '');
    const [sessionDataA, setSessionDataA] = useState<SessionData | null>(null);
    const [loadingA, setLoadingA] = useState(false);

    const [vehicleIdB, setVehicleIdB] = useState('');
    const [sessionIdB, setSessionIdB] = useState('');
    const [sessionDataB, setSessionDataB] = useState<SessionData | null>(null);
    const [loadingB, setLoadingB] = useState(false);

    const [error, setError] = useState<string | null>(null);

    // ====================================
    // ESTADOS DE REPRODUCCIÓN
    // ====================================
    const [playbackA, setPlaybackA] = useState<PlaybackState>({
        isPlaying: false,
        currentTime: 0,
        playbackSpeed: 1
    });
    const [playbackB, setPlaybackB] = useState<PlaybackState>({
        isPlaying: false,
        currentTime: 0,
        playbackSpeed: 1
    });
    const [syncPlayback, setSyncPlayback] = useState(true);
    const [globalSpeed, setGlobalSpeed] = useState(1);

    // Referencias para los intervalos de reproducción
    const playbackIntervalA = useRef<NodeJS.Timeout | null>(null);
    const playbackIntervalB = useRef<NodeJS.Timeout | null>(null);

    // ====================================
    // ESTADOS DE VISUALIZACIÓN
    // ====================================
    const [currentPositionA, setCurrentPositionA] = useState<number>(0); // Índice del punto actual
    const [currentPositionB, setCurrentPositionB] = useState<number>(0);
    const [visibleEventsA, setVisibleEventsA] = useState<DualVisorRouteEvent[]>([]);
    const [visibleEventsB, setVisibleEventsB] = useState<DualVisorRouteEvent[]>([]);

    // ====================================
    // CARGAR DATOS DE SESIONES
    // ====================================
    useEffect(() => {
        if (sessionIdA) {
            loadSessionData(sessionIdA, 'A');
        } else {
            setSessionDataA(null);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadSessionData stable; sessionId triggers
    }, [sessionIdA]);

    useEffect(() => {
        if (sessionIdB) {
            loadSessionData(sessionIdB, 'B');
        } else {
            setSessionDataB(null);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadSessionData stable; sessionId triggers
    }, [sessionIdB]);

    const loadSessionData = async (sessionId: string, side: 'A' | 'B') => {
        const setLoading = side === 'A' ? setLoadingA : setLoadingB;
        const setData = side === 'A' ? setSessionDataA : setSessionDataB;

        setLoading(true);
        setError(null);

        try {
            logger.info(`🔍 Cargando datos para sesión ${side}:`, sessionId);

            interface SessionRouteResponse {
                startTime?: string;
                endTime?: string;
                gpsData?: Array<{ latitude: number; longitude: number; speed?: number; timestamp: string }>;
                sessionId?: string;
                vehicleId?: string;
                vehicleName?: string;
                events?: unknown[];
            }
            const routeResponse = await apiService.get<SessionRouteResponse>(`/api/stability/session/${sessionId}/data`);

            if (!routeResponse.success || !routeResponse.data) {
                throw new Error('No se pudieron cargar los datos de la sesión');
            }

            const data = routeResponse.data;

            // Calcular duración en segundos
            const startTime = data.startTime ? new Date(data.startTime) : null;
            const endTime = data.endTime ? new Date(data.endTime) : null;
            const durationSeconds = startTime && endTime
                ? Math.floor((endTime.getTime() - startTime.getTime()) / 1000)
                : 0;

            // Calcular distancia total desde GPS
            let totalDistance = 0;
            if (data.gpsData && data.gpsData.length > 1) {
                for (let i = 1; i < data.gpsData.length; i++) {
                    const prev = data.gpsData[i - 1];
                    const curr = data.gpsData[i];
                    // Fórmula de Haversine simplificada
                    const lat1 = prev.latitude * Math.PI / 180;
                    const lat2 = curr.latitude * Math.PI / 180;
                    const dLat = (curr.latitude - prev.latitude) * Math.PI / 180;
                    const dLon = (curr.longitude - prev.longitude) * Math.PI / 180;
                    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                        Math.cos(lat1) * Math.cos(lat2) *
                        Math.sin(dLon / 2) * Math.sin(dLon / 2);
                    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                    totalDistance += 6371000 * c; // Radio de la Tierra en metros
                }
            }

            // Calcular velocidad promedio
            const speeds = data.gpsData?.map((g: { speed?: number }) => g.speed || 0).filter((s: number) => s > 0) || [];
            const avgSpeed = speeds.length > 0
                ? speeds.reduce((a: number, b: number) => a + b, 0) / speeds.length
                : 0;
            const maxSpeed = speeds.length > 0 ? Math.max(...speeds) : 0;

            // Convertir gpsData a formato route (array de puntos con lat/lng)
            const route = data.gpsData?.map((g: { latitude: number; longitude: number; timestamp: string; speed?: number }) => ({
                lat: g.latitude,
                lng: g.longitude,
                timestamp: g.timestamp,
                speed: g.speed || 0
            })) || [];

            const sessionData: SessionData = {
                sessionId: data.sessionId || sessionId,
                vehicleId: data.vehicleId ?? '',
                vehicleName: data.vehicleName || `Vehículo ${data.vehicleId ?? ''}`,
                date: data.startTime ? new Date(data.startTime).toISOString().split('T')[0] : '',
                duration: durationSeconds,
                distance: totalDistance,
                avgSpeed: avgSpeed,
                maxSpeed: maxSpeed,
                eventCount: data.events?.length || 0,
                rotativoTime: 0, // No disponible en este endpoint
                route: route,
                events: (Array.isArray(data.events) ? data.events : []) as DualVisorRouteEvent[]
            };

            setData(sessionData);

            // Reset playback al cargar nueva sesión
            if (side === 'A') {
                setPlaybackA({ isPlaying: false, currentTime: 0, playbackSpeed: globalSpeed });
                setCurrentPositionA(0);
                setVisibleEventsA([]);
            } else {
                setPlaybackB({ isPlaying: false, currentTime: 0, playbackSpeed: globalSpeed });
                setCurrentPositionB(0);
                setVisibleEventsB([]);
            }

            logger.info(`✅ Sesión ${side} cargada:`, sessionData);
        } catch (err: unknown) {
            logger.error(`❌ Error cargando sesión ${side}:`, err);
            const msg = err instanceof Error ? err.message : 'Error desconocido';
            setError(`Error cargando sesión ${side}: ${msg}`);
            setData(null);
        } finally {
            setLoading(false);
        }
    };

    // ====================================
    // LÓGICA DE REPRODUCCIÓN
    // ====================================
    const startPlayback = useCallback((side: 'A' | 'B' | 'both') => {
        const startSingle = (s: 'A' | 'B') => {
            const sessionData = s === 'A' ? sessionDataA : sessionDataB;
            const setPlayback = s === 'A' ? setPlaybackA : setPlaybackB;
            const setPosition = s === 'A' ? setCurrentPositionA : setCurrentPositionB;
            const setVisibleEvents = s === 'A' ? setVisibleEventsA : setVisibleEventsB;
            const intervalRef = s === 'A' ? playbackIntervalA : playbackIntervalB;

            if (!sessionData || sessionData.route.length === 0) return;

            // Limpiar intervalo existente
            if (intervalRef.current) {
                clearInterval(intervalRef.current);
            }

            setPlayback(prev => ({ ...prev, isPlaying: true }));

            // Calcular la duración total basada en la ruta
            const routeLength = sessionData.route.length;
            const tickInterval = 100; // Actualizar cada 100ms
            const _totalDuration = sessionData.duration * 1000; // en ms

            intervalRef.current = setInterval(() => {
                setPlayback(prev => {
                    const newTime = prev.currentTime + (tickInterval / 1000) * prev.playbackSpeed;

                    if (newTime >= sessionData.duration) {
                        if (intervalRef.current) {
                            clearInterval(intervalRef.current);
                        }
                        return { ...prev, isPlaying: false, currentTime: sessionData.duration };
                    }

                    // Calcular posición en la ruta
                    const progress = newTime / sessionData.duration;
                    const newPosition = Math.floor(progress * routeLength);
                    setPosition(Math.min(newPosition, routeLength - 1));

                    // Actualizar eventos visibles
                    const visibleEvents = sessionData.events.filter((event: DualVisorRouteEvent) => {
                        const eventTime = event.timestamp ? new Date(event.timestamp).getTime() : 0;
                        const startTime = sessionData.route[0]?.timestamp
                            ? new Date(sessionData.route[0].timestamp).getTime()
                            : 0;
                        const elapsed = (eventTime - startTime) / 1000;
                        return elapsed <= newTime;
                    });
                    setVisibleEvents(visibleEvents);

                    return { ...prev, currentTime: newTime };
                });
            }, tickInterval);
        };

        if (side === 'both' || side === 'A') startSingle('A');
        if (side === 'both' || side === 'B') startSingle('B');
    }, [sessionDataA, sessionDataB]);

    const pausePlayback = useCallback((side: 'A' | 'B' | 'both') => {
        if (side === 'both' || side === 'A') {
            if (playbackIntervalA.current) {
                clearInterval(playbackIntervalA.current);
                playbackIntervalA.current = null;
            }
            setPlaybackA(prev => ({ ...prev, isPlaying: false }));
        }
        if (side === 'both' || side === 'B') {
            if (playbackIntervalB.current) {
                clearInterval(playbackIntervalB.current);
                playbackIntervalB.current = null;
            }
            setPlaybackB(prev => ({ ...prev, isPlaying: false }));
        }
    }, []);

    const resetPlayback = useCallback((side: 'A' | 'B' | 'both') => {
        pausePlayback(side);
        if (side === 'both' || side === 'A') {
            setPlaybackA(prev => ({ ...prev, currentTime: 0 }));
            setCurrentPositionA(0);
            setVisibleEventsA([]);
        }
        if (side === 'both' || side === 'B') {
            setPlaybackB(prev => ({ ...prev, currentTime: 0 }));
            setCurrentPositionB(0);
            setVisibleEventsB([]);
        }
    }, [pausePlayback]);

    const togglePlayPause = useCallback(() => {
        const isAnyPlaying = playbackA.isPlaying || playbackB.isPlaying;

        if (syncPlayback) {
            if (isAnyPlaying) {
                pausePlayback('both');
            } else {
                startPlayback('both');
            }
        } else {
            // Control individual - aquí podríamos agregar botones separados
            if (isAnyPlaying) {
                pausePlayback('both');
            } else {
                startPlayback('both');
            }
        }
    }, [syncPlayback, playbackA.isPlaying, playbackB.isPlaying, startPlayback, pausePlayback]);

    // Actualizar velocidad global
    const handleSpeedChange = (newSpeed: number) => {
        setGlobalSpeed(newSpeed);
        setPlaybackA(prev => ({ ...prev, playbackSpeed: newSpeed }));
        setPlaybackB(prev => ({ ...prev, playbackSpeed: newSpeed }));
    };

    // Limpiar intervalos al desmontar
    useEffect(() => {
        return () => {
            if (playbackIntervalA.current) clearInterval(playbackIntervalA.current);
            if (playbackIntervalB.current) clearInterval(playbackIntervalB.current);
        };
    }, []);

    // Intercambiar sesiones
    const handleSwap = () => {
        pausePlayback('both');

        const tempVehicle = vehicleIdA;
        const tempSession = sessionIdA;
        const tempData = sessionDataA;

        setVehicleIdA(vehicleIdB);
        setSessionIdA(sessionIdB);
        setSessionDataA(sessionDataB);

        setVehicleIdB(tempVehicle);
        setSessionIdB(tempSession);
        setSessionDataB(tempData);

        resetPlayback('both');
    };

    // Calcular progreso para el slider
    const progressA = sessionDataA?.duration ? (playbackA.currentTime / sessionDataA.duration) * 100 : 0;
    const progressB = sessionDataB?.duration ? (playbackB.currentTime / sessionDataB.duration) * 100 : 0;

    const bothSessionsLoaded = sessionDataA && sessionDataB;
    const isPlaying = playbackA.isPlaying || playbackB.isPlaying;

    // Obtener punto actual del mapa
    const getCurrentPoint = (sessionData: SessionData | null, position: number) => {
        if (!sessionData || sessionData.route.length === 0) return null;
        return sessionData.route[Math.min(position, sessionData.route.length - 1)];
    };

    const currentPointA = getCurrentPoint(sessionDataA, currentPositionA);
    const currentPointB = getCurrentPoint(sessionDataB, currentPositionB);

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth={false}
            fullWidth
            PaperProps={{
                sx: {
                    width: '98vw',
                    height: '95vh',
                    maxWidth: '2000px',
                    borderRadius: 2,
                    overflow: 'hidden'
                }
            }}
        >
            {/* Header */}
            <DialogTitle sx={{
                bgcolor: '#1e3a8a',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                py: 1.5,
                px: 2
            }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <CompareIcon />
                    <Typography variant="h6" component="span" fontWeight="bold">
                        Comparador Dual de Sesiones
                    </Typography>
                    {bothSessionsLoaded && (
                        <Chip
                            label="2 sesiones cargadas"
                            size="small"
                            sx={{ bgcolor: 'rgba(255,255,255,0.2)', color: 'white' }}
                        />
                    )}
                </Box>
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                    {/* Control de sincronización */}
                    <Tooltip title={syncPlayback ? 'Reproducción sincronizada' : 'Reproducción independiente'}>
                        <IconButton
                            onClick={() => setSyncPlayback(!syncPlayback)}
                            sx={{ color: 'white' }}
                        >
                            {syncPlayback ? <SyncIcon /> : <SyncDisabledIcon />}
                        </IconButton>
                    </Tooltip>

                    {bothSessionsLoaded && (
                        <Tooltip title="Intercambiar sesiones">
                            <IconButton onClick={handleSwap} sx={{ color: 'white' }}>
                                <SwapIcon />
                            </IconButton>
                        </Tooltip>
                    )}

                    <IconButton onClick={onClose} sx={{ color: 'white' }}>
                        <CloseIcon />
                    </IconButton>
                </Box>
            </DialogTitle>

            <DialogContent sx={{ p: 0, display: 'flex', flexDirection: 'column', height: '100%', bgcolor: '#f5f7fa' }}>
                {error && (
                    <Alert severity="error" sx={{ m: 1 }} onClose={() => setError(null)}>
                        {error}
                    </Alert>
                )}

                {/* Controles de reproducción globales */}
                {bothSessionsLoaded && (
                    <Paper
                        elevation={2}
                        sx={{
                            mx: 1,
                            mt: 1,
                            p: 1.5,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 2,
                            bgcolor: 'white'
                        }}
                    >
                        {/* Play/Pause */}
                        <IconButton
                            onClick={togglePlayPause}
                            sx={{
                                bgcolor: 'primary.main',
                                color: 'white',
                                '&:hover': { bgcolor: 'primary.dark' }
                            }}
                        >
                            {isPlaying ? <PauseIcon /> : <PlayIcon />}
                        </IconButton>

                        {/* Reset */}
                        <Tooltip title="Reiniciar">
                            <IconButton onClick={() => resetPlayback('both')}>
                                <ReplayIcon />
                            </IconButton>
                        </Tooltip>

                        {/* Timeline global */}
                        <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Typography variant="caption" sx={{ minWidth: 50 }}>
                                {formatDuration(playbackA.currentTime)}
                            </Typography>
                            <LinearProgress
                                variant="determinate"
                                value={Math.max(progressA, progressB)}
                                sx={{ flex: 1, height: 8, borderRadius: 4 }}
                            />
                            <Typography variant="caption" sx={{ minWidth: 50, textAlign: 'right' }}>
                                {formatDuration(Math.max(sessionDataA?.duration || 0, sessionDataB?.duration || 0))}
                            </Typography>
                        </Box>

                        <Divider orientation="vertical" flexItem />

                        {/* Control de velocidad */}
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <SpeedIcon fontSize="small" color="action" />
                            <ToggleButtonGroup
                                value={globalSpeed}
                                exclusive
                                onChange={(_, value) => value && handleSpeedChange(value)}
                                size="small"
                            >
                                <ToggleButton value={0.5}>0.5x</ToggleButton>
                                <ToggleButton value={1}>1x</ToggleButton>
                                <ToggleButton value={2}>2x</ToggleButton>
                                <ToggleButton value={4}>4x</ToggleButton>
                            </ToggleButtonGroup>
                        </Box>
                    </Paper>
                )}

                {/* Área de los dos visores */}
                <Box sx={{ flex: 1, display: 'flex', gap: 1, p: 1, overflow: 'hidden' }}>
                    {/* Visor A */}
                    <Paper
                        elevation={3}
                        sx={{
                            flex: 1,
                            display: 'flex',
                            flexDirection: 'column',
                            borderRadius: 2,
                            overflow: 'hidden',
                            border: '3px solid #3b82f6'
                        }}
                    >
                        {/* Header Sesión A */}
                        <Box sx={{
                            bgcolor: '#3b82f6',
                            color: 'white',
                            p: 1.5,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                        }}>
                            <Typography variant="subtitle1" fontWeight="bold">
                                SESIÓN A
                            </Typography>
                            {loadingA && <CircularProgress size={20} sx={{ color: 'white' }} />}
                        </Box>

                        {/* Selector */}
                        <Box sx={{ p: 1.5, bgcolor: '#eff6ff' }}>
                            <VehicleSessionSelector
                                selectedVehicleId={vehicleIdA}
                                selectedSessionId={sessionIdA}
                                onVehicleChange={setVehicleIdA}
                                onSessionChange={setSessionIdA}
                                showSessionSelector={true}
                            />
                        </Box>

                        {sessionDataA ? (
                            <>
                                {/* HUD de estadísticas */}
                                <Box sx={{ px: 1.5, py: 1, bgcolor: '#eff6ff', display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                    <Chip
                                        icon={<TimerIcon />}
                                        label={formatDuration(playbackA.currentTime)}
                                        size="small"
                                        color="primary"
                                    />
                                    <Chip
                                        icon={<SpeedoIcon />}
                                        label={`${currentPointA?.speed?.toFixed(0) || 0} km/h`}
                                        size="small"
                                        variant="outlined"
                                    />
                                    <Chip
                                        icon={<RouteIcon />}
                                        label={formatDistance(sessionDataA.distance * (progressA / 100))}
                                        size="small"
                                        variant="outlined"
                                    />
                                    <Chip
                                        icon={<EventIcon />}
                                        label={`${visibleEventsA.length}/${sessionDataA.eventCount} eventos`}
                                        size="small"
                                        color={visibleEventsA.length > 5 ? 'error' : 'default'}
                                        variant="outlined"
                                    />
                                </Box>

                                {/* Mapa */}
                                <Box sx={{ flex: 1, position: 'relative', minHeight: 300 }}>
                                    {sessionDataA.route.length > 0 ? (
                                        <RouteMapComponent
                                            center={currentPointA ? [currentPointA.lat, currentPointA.lng] : [sessionDataA.route[0].lat, sessionDataA.route[0].lng]}
                                            zoom={14}
                                            height="100%"
                                            route={sessionDataA.route.slice(0, currentPositionA + 1)}
                                            events={visibleEventsA as Parameters<typeof RouteMapComponent>[0]['events']}
                                            vehicleName={sessionDataA.vehicleName}
                                        />
                                    ) : (
                                        <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#f5f5f5' }}>
                                            <Typography color="text.secondary">Sin datos GPS</Typography>
                                        </Box>
                                    )}

                                    {/* Indicador de posición */}
                                    {currentPointA && (
                                        <Paper
                                            sx={{
                                                position: 'absolute',
                                                bottom: 10,
                                                left: 10,
                                                p: 1,
                                                bgcolor: 'rgba(59, 130, 246, 0.95)',
                                                color: 'white',
                                                borderRadius: 1
                                            }}
                                        >
                                            <Typography variant="caption" display="block">
                                                <LocationIcon sx={{ fontSize: 14, verticalAlign: 'middle', mr: 0.5 }} />
                                                {currentPointA.lat.toFixed(5)}, {currentPointA.lng.toFixed(5)}
                                            </Typography>
                                        </Paper>
                                    )}
                                </Box>

                                {/* Timeline individual */}
                                <Box sx={{ p: 1.5, bgcolor: '#eff6ff' }}>
                                    <Slider
                                        value={progressA}
                                        onChange={(_, value) => {
                                            if (sessionDataA) {
                                                const newTime = ((value as number) / 100) * sessionDataA.duration;
                                                setPlaybackA(prev => ({ ...prev, currentTime: newTime }));
                                                const newPos = Math.floor(((value as number) / 100) * sessionDataA.route.length);
                                                setCurrentPositionA(Math.min(newPos, sessionDataA.route.length - 1));
                                            }
                                        }}
                                        sx={{
                                            color: '#3b82f6',
                                            '& .MuiSlider-thumb': { width: 16, height: 16 }
                                        }}
                                    />
                                </Box>
                            </>
                        ) : (
                            <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
                                <Typography color="text.secondary" textAlign="center">
                                    <VehicleIcon sx={{ fontSize: 48, mb: 1, opacity: 0.5, display: 'block', mx: 'auto' }} />
                                    Selecciona un vehículo y sesión
                                </Typography>
                            </Box>
                        )}
                    </Paper>

                    {/* Visor B */}
                    <Paper
                        elevation={3}
                        sx={{
                            flex: 1,
                            display: 'flex',
                            flexDirection: 'column',
                            borderRadius: 2,
                            overflow: 'hidden',
                            border: '3px solid #10b981'
                        }}
                    >
                        {/* Header Sesión B */}
                        <Box sx={{
                            bgcolor: '#10b981',
                            color: 'white',
                            p: 1.5,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                        }}>
                            <Typography variant="subtitle1" fontWeight="bold">
                                SESIÓN B
                            </Typography>
                            {loadingB && <CircularProgress size={20} sx={{ color: 'white' }} />}
                        </Box>

                        {/* Selector */}
                        <Box sx={{ p: 1.5, bgcolor: '#f0fdf4' }}>
                            <VehicleSessionSelector
                                selectedVehicleId={vehicleIdB}
                                selectedSessionId={sessionIdB}
                                onVehicleChange={setVehicleIdB}
                                onSessionChange={setSessionIdB}
                                showSessionSelector={true}
                            />
                        </Box>

                        {sessionDataB ? (
                            <>
                                {/* HUD de estadísticas */}
                                <Box sx={{ px: 1.5, py: 1, bgcolor: '#f0fdf4', display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                    <Chip
                                        icon={<TimerIcon />}
                                        label={formatDuration(playbackB.currentTime)}
                                        size="small"
                                        sx={{ bgcolor: '#10b981', color: 'white' }}
                                    />
                                    <Chip
                                        icon={<SpeedoIcon />}
                                        label={`${currentPointB?.speed?.toFixed(0) || 0} km/h`}
                                        size="small"
                                        variant="outlined"
                                    />
                                    <Chip
                                        icon={<RouteIcon />}
                                        label={formatDistance(sessionDataB.distance * (progressB / 100))}
                                        size="small"
                                        variant="outlined"
                                    />
                                    <Chip
                                        icon={<EventIcon />}
                                        label={`${visibleEventsB.length}/${sessionDataB.eventCount} eventos`}
                                        size="small"
                                        color={visibleEventsB.length > 5 ? 'error' : 'default'}
                                        variant="outlined"
                                    />
                                </Box>

                                {/* Mapa */}
                                <Box sx={{ flex: 1, position: 'relative', minHeight: 300 }}>
                                    {sessionDataB.route.length > 0 ? (
                                        <RouteMapComponent
                                            center={currentPointB ? [currentPointB.lat, currentPointB.lng] : [sessionDataB.route[0].lat, sessionDataB.route[0].lng]}
                                            zoom={14}
                                            height="100%"
                                            route={sessionDataB.route.slice(0, currentPositionB + 1)}
                                            events={visibleEventsB as Parameters<typeof RouteMapComponent>[0]['events']}
                                            vehicleName={sessionDataB.vehicleName}
                                        />
                                    ) : (
                                        <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: '#f5f5f5' }}>
                                            <Typography color="text.secondary">Sin datos GPS</Typography>
                                        </Box>
                                    )}

                                    {/* Indicador de posición */}
                                    {currentPointB && (
                                        <Paper
                                            sx={{
                                                position: 'absolute',
                                                bottom: 10,
                                                left: 10,
                                                p: 1,
                                                bgcolor: 'rgba(16, 185, 129, 0.95)',
                                                color: 'white',
                                                borderRadius: 1
                                            }}
                                        >
                                            <Typography variant="caption" display="block">
                                                <LocationIcon sx={{ fontSize: 14, verticalAlign: 'middle', mr: 0.5 }} />
                                                {currentPointB.lat.toFixed(5)}, {currentPointB.lng.toFixed(5)}
                                            </Typography>
                                        </Paper>
                                    )}
                                </Box>

                                {/* Timeline individual */}
                                <Box sx={{ p: 1.5, bgcolor: '#f0fdf4' }}>
                                    <Slider
                                        value={progressB}
                                        onChange={(_, value) => {
                                            if (sessionDataB) {
                                                const newTime = ((value as number) / 100) * sessionDataB.duration;
                                                setPlaybackB(prev => ({ ...prev, currentTime: newTime }));
                                                const newPos = Math.floor(((value as number) / 100) * sessionDataB.route.length);
                                                setCurrentPositionB(Math.min(newPos, sessionDataB.route.length - 1));
                                            }
                                        }}
                                        sx={{
                                            color: '#10b981',
                                            '& .MuiSlider-thumb': { width: 16, height: 16 }
                                        }}
                                    />
                                </Box>
                            </>
                        ) : (
                            <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
                                <Typography color="text.secondary" textAlign="center">
                                    <VehicleIcon sx={{ fontSize: 48, mb: 1, opacity: 0.5, display: 'block', mx: 'auto' }} />
                                    Selecciona un vehículo y sesión
                                </Typography>
                            </Box>
                        )}
                    </Paper>
                </Box>

                {/* Panel de comparación de estadísticas */}
                {bothSessionsLoaded && (
                    <Paper elevation={2} sx={{ m: 1, p: 2 }}>
                        <Typography variant="subtitle2" fontWeight="bold" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <CompareIcon fontSize="small" />
                            Comparación de Métricas
                        </Typography>
                        <Grid container spacing={2}>
                            <Grid item xs={2}>
                                <Typography variant="caption" color="text.secondary">Métrica</Typography>
                            </Grid>
                            <Grid item xs={4}>
                                <Typography variant="caption" sx={{ color: '#3b82f6', fontWeight: 'bold' }}>Sesión A</Typography>
                            </Grid>
                            <Grid item xs={4}>
                                <Typography variant="caption" sx={{ color: '#10b981', fontWeight: 'bold' }}>Sesión B</Typography>
                            </Grid>
                            <Grid item xs={2}>
                                <Typography variant="caption" color="text.secondary">Diferencia</Typography>
                            </Grid>

                            {/* Duración */}
                            <Grid item xs={2}><Typography variant="body2">Duración</Typography></Grid>
                            <Grid item xs={4}><Typography variant="body2" fontWeight="bold">{formatDuration(sessionDataA.duration)}</Typography></Grid>
                            <Grid item xs={4}><Typography variant="body2" fontWeight="bold">{formatDuration(sessionDataB.duration)}</Typography></Grid>
                            <Grid item xs={2}>
                                <Chip
                                    label={`${sessionDataA.duration > sessionDataB.duration ? '+' : ''}${Math.round((sessionDataA.duration - sessionDataB.duration) / 60)} min`}
                                    size="small"
                                    color={sessionDataA.duration > sessionDataB.duration ? 'warning' : 'success'}
                                />
                            </Grid>

                            {/* Distancia */}
                            <Grid item xs={2}><Typography variant="body2">Distancia</Typography></Grid>
                            <Grid item xs={4}><Typography variant="body2" fontWeight="bold">{formatDistance(sessionDataA.distance)}</Typography></Grid>
                            <Grid item xs={4}><Typography variant="body2" fontWeight="bold">{formatDistance(sessionDataB.distance)}</Typography></Grid>
                            <Grid item xs={2}>
                                <Chip
                                    label={`${((sessionDataA.distance - sessionDataB.distance) / sessionDataB.distance * 100).toFixed(0)}%`}
                                    size="small"
                                    variant="outlined"
                                />
                            </Grid>

                            {/* Eventos */}
                            <Grid item xs={2}><Typography variant="body2">Eventos</Typography></Grid>
                            <Grid item xs={4}><Typography variant="body2" fontWeight="bold">{sessionDataA.eventCount}</Typography></Grid>
                            <Grid item xs={4}><Typography variant="body2" fontWeight="bold">{sessionDataB.eventCount}</Typography></Grid>
                            <Grid item xs={2}>
                                <Chip
                                    label={`${sessionDataA.eventCount < sessionDataB.eventCount ? '' : '+'}${sessionDataA.eventCount - sessionDataB.eventCount}`}
                                    size="small"
                                    color={sessionDataA.eventCount < sessionDataB.eventCount ? 'success' : 'error'}
                                />
                            </Grid>

                            {/* Vel. Media */}
                            <Grid item xs={2}><Typography variant="body2">Vel. Media</Typography></Grid>
                            <Grid item xs={4}><Typography variant="body2" fontWeight="bold">{formatSpeed(sessionDataA.avgSpeed)}</Typography></Grid>
                            <Grid item xs={4}><Typography variant="body2" fontWeight="bold">{formatSpeed(sessionDataB.avgSpeed)}</Typography></Grid>
                            <Grid item xs={2}>
                                <Chip
                                    label={`${(sessionDataA.avgSpeed - sessionDataB.avgSpeed).toFixed(1)} km/h`}
                                    size="small"
                                    variant="outlined"
                                />
                            </Grid>
                        </Grid>
                    </Paper>
                )}
            </DialogContent>
        </Dialog>
    );
};

export default DualVisorComparison;
