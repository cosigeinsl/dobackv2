/**
 * ⏱️ OperationalTimelinePlayer - Visor Temporal Operativo
 * 
 * Componente principal para reproducir el día completo con scrubbing manual
 * y modo automático tipo vídeo, sincronizando mapa, eventos, segmentos y estado.
 * 
 * @version 1.0
 * @date 2025-12-15
 */

import {
    Build as BuildIcon,
    DirectionsCar as CarIcon,
    LocalFireDepartment as FireIcon,
    Home as HomeIcon,
    Map as MapIcon,
    Speed as SpeedIcon,
    Warning as WarningIcon
} from '@mui/icons-material';
import {
    Box,
    Card,
    CardContent,
    Chip,
    Divider,
    Grid,
    Paper,
    Typography
} from '@mui/material';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RouteMap } from './RouteMap';
import { TimelineControls } from './TimelineControls';
import { TimelineScrubber } from './TimelineScrubber';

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

interface OperationalTimelinePlayerProps {
    timeline: TimelinePoint[];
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
        }>;
        bounds: {
            north: number;
            south: number;
            east: number;
            west: number;
        };
    };
    onInstantClick?: (anchorIdx: number) => void;
}

const SPEED_OPTIONS = [0.5, 1, 2, 5, 10, 30];

const OP_KEY_INFO: Record<number, { name: string; icon: React.ReactElement; color: string }> = {
    0: { name: 'TALLER', icon: <BuildIcon />, color: '#6366f1' },
    1: { name: 'PARQUE', icon: <HomeIcon />, color: '#10b981' },
    2: { name: 'EMERGENCIA', icon: <CarIcon />, color: '#ef4444' },
    3: { name: 'INCENDIO', icon: <FireIcon />, color: '#f97316' },
    5: { name: 'REGRESO', icon: <CarIcon />, color: '#6b7280' }
};

const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    if (mins > 0) {
        return `${mins} min ${secs} seg`;
    }
    return `${secs} seg`;
};

export const OperationalTimelinePlayer: React.FC<OperationalTimelinePlayerProps> = ({
    timeline,
    segments,
    stabilityEvents,
    speedViolations,
    geofenceEvents,
    geofences,
    ruta,
    onInstantClick
}) => {
    const [currentIdx, setCurrentIdx] = useState(0);
    const [isPlaying, setIsPlaying] = useState(false);
    const [playSpeed, setPlaySpeed] = useState(1);
    const [playMode, setPlayMode] = useState<'points' | 'time'>('time');
    const [pauseOnEvents, setPauseOnEvents] = useState(false);
    const [highlightMode, setHighlightMode] = useState(false);

    const animationFrameRef = useRef<number | null>(null);
    const lastFrameTimeRef = useRef<number>(0);
    const playheadMsRef = useRef<number>(0);

    const currentInstant = useMemo(() => timeline[currentIdx] || null, [timeline, currentIdx]);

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
                si: currentInstant.stability.si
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

    // Lógica de reproducción automática
    useEffect(() => {
        if (!isPlaying) {
            if (animationFrameRef.current) {
                cancelAnimationFrame(animationFrameRef.current);
                animationFrameRef.current = null;
            }
            return;
        }

        const animate = (currentTime: number) => {
            if (lastFrameTimeRef.current === 0) {
                lastFrameTimeRef.current = currentTime;
                playheadMsRef.current = currentInstant?.tMs || timeline[0]?.tMs || 0;
            }

            const deltaTime = (currentTime - lastFrameTimeRef.current) * playSpeed;
            lastFrameTimeRef.current = currentTime;

            if (playMode === 'time') {
                playheadMsRef.current += deltaTime;

                // Buscar índice más cercano
                let newIdx = currentIdx;
                let minDiff = Infinity;
                for (let i = 0; i < timeline.length; i++) {
                    const diff = Math.abs(timeline[i].tMs - playheadMsRef.current);
                    if (diff < minDiff) {
                        minDiff = diff;
                        newIdx = i;
                    }
                }

                if (newIdx !== currentIdx) {
                    setCurrentIdx(newIdx);
                }

                // Verificar si llegamos al final
                if (playheadMsRef.current >= timeline[timeline.length - 1].tMs) {
                    setIsPlaying(false);
                    return;
                }
            } else {
                // Modo puntos
                const step = Math.max(1, Math.ceil(playSpeed));
                let nextIdx = currentIdx + step;

                if (highlightMode) {
                    // Buscar siguiente índice destacado
                    const nextHighlightIdx = highlightIndices.find(idx => idx > currentIdx);
                    if (nextHighlightIdx !== undefined) {
                        nextIdx = nextHighlightIdx;
                    } else {
                        setIsPlaying(false);
                        return;
                    }
                }

                if (nextIdx >= timeline.length) {
                    setIsPlaying(false);
                    setCurrentIdx(timeline.length - 1);
                    return;
                }

                setCurrentIdx(nextIdx);
            }

            // Lógica de auto-pausa en eventos
            if (pauseOnEvents && currentInstant) {
                const isRelevantEvent = currentInstant.stability || currentInstant.speedViolation || currentInstant.geofenceEvent;
                if (isRelevantEvent) {
                    setIsPlaying(false);
                    return;
                }
            }

            animationFrameRef.current = requestAnimationFrame(animate);
        };

        animationFrameRef.current = requestAnimationFrame(animate);

        return () => {
            if (animationFrameRef.current) {
                cancelAnimationFrame(animationFrameRef.current);
            }
            lastFrameTimeRef.current = 0;
        };
    }, [isPlaying, playSpeed, playMode, highlightMode, pauseOnEvents, currentIdx, timeline, currentInstant, highlightIndices]);

    // Atajos de teclado
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (timeline.length === 0) return;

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
                    setCurrentIdx(prev => Math.min(timeline.length - 1, prev + 1));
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
    }, [timeline.length, playSpeed]);

    const handleScrub = useCallback((idx: number) => {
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

    if (timeline.length === 0) {
        return (
            <Paper sx={{ p: 3, textAlign: 'center' }}>
                <p>No hay datos de timeline disponibles</p>
            </Paper>
        );
    }

    return (
        <Grid container spacing={2} sx={{ width: '100%' }}>
            {/* COLUMNA IZQUIERDA: Timeline arriba, Estado abajo */}
            <Grid item xs={12} md={6}>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, height: '100%' }}>
                    {/* Timeline Scrubber */}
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
                    />

                    {/* Estado Actual + Tiempos Acumulados + Eventos */}
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {/* Estado Actual */}
                        {currentInstant && (() => {
                            const opKeyInfo = OP_KEY_INFO[currentInstant.opKey] || OP_KEY_INFO[5];
                            return (
                                <Card>
                                    <CardContent>
                                        <Typography variant="h6" gutterBottom>
                                            Estado Actual
                                        </Typography>

                                        <Grid container spacing={2}>
                                            <Grid item xs={12}>
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                    <Chip
                                                        icon={opKeyInfo.icon as React.ReactElement}
                                                        label={opKeyInfo.name}
                                                        sx={{ bgcolor: opKeyInfo.color, color: 'white' }}
                                                    />
                                                </Box>
                                            </Grid>

                                            <Grid item xs={6}>
                                                <Typography variant="caption" color="text.secondary">Rotativo</Typography>
                                                <Typography variant="body1">
                                                    <Chip
                                                        label={currentInstant.rotativo}
                                                        color={currentInstant.rotativo === 'ON' ? 'error' : 'default'}
                                                        size="small"
                                                    />
                                                </Typography>
                                            </Grid>

                                            <Grid item xs={6}>
                                                <Typography variant="caption" color="text.secondary">Velocidad</Typography>
                                                <Typography variant="body1" fontWeight="bold">
                                                    {currentInstant.speedKmh !== null ? `${currentInstant.speedKmh.toFixed(1)} km/h` : 'N/A'}
                                                </Typography>
                                            </Grid>

                                            <Grid item xs={12}>
                                                <Typography variant="caption" color="text.secondary">Geocerca</Typography>
                                                <Typography variant="body1">
                                                    {currentInstant.inGeofence ? (
                                                        <Chip
                                                            icon={<MapIcon />}
                                                            label={currentInstant.geofenceName || currentInstant.geofenceId || 'Geocerca'}
                                                            color="success"
                                                            size="small"
                                                        />
                                                    ) : (
                                                        'Fuera de geocerca'
                                                    )}
                                                </Typography>
                                            </Grid>

                                            {activeSegment && (
                                                <Grid item xs={12}>
                                                    <Divider sx={{ my: 1 }} />
                                                    <Typography variant="caption" color="text.secondary">Segmento Activo</Typography>
                                                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                                                        {activeSegment.labelHuman || activeSegment.nombre}
                                                    </Typography>
                                                    <Typography variant="caption" color="text.secondary">
                                                        {formatDuration(activeSegment.duracionSegundos)}
                                                    </Typography>
                                                </Grid>
                                            )}
                                        </Grid>
                                    </CardContent>
                                </Card>
                            );
                        })()}

                        {/* Tiempos Acumulados */}
                        {currentInstant?.accumulatedTimes && (
                            <Card>
                                <CardContent sx={{ py: 1.5 }}>
                                    <Typography variant="subtitle1" gutterBottom>
                                        Tiempos Acumulados
                                    </Typography>

                                    <Grid container spacing={1}>
                                        {Object.entries(OP_KEY_INFO).map(([key, info]) => {
                                            const seconds = currentInstant.accumulatedTimes![Number(key)] || 0;
                                            if (seconds === 0) return null;

                                            return (
                                                <Grid item xs={3} key={key}>
                                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
                                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                            {info.icon}
                                                            <Typography variant="body2">{info.name}</Typography>
                                                        </Box>
                                                        <Typography variant="body2" fontWeight="bold">
                                                            {formatDuration(seconds)}
                                                        </Typography>
                                                    </Box>
                                                </Grid>
                                            );
                                        })}
                                    </Grid>
                                </CardContent>
                            </Card>
                        )}

                        {/* Eventos en este instante */}
                        {(eventsAtCurrent.stability || eventsAtCurrent.speed || eventsAtCurrent.geofence) && (
                            <Card>
                                <CardContent>
                                    <Typography variant="h6" gutterBottom>
                                        Eventos en este instante
                                    </Typography>

                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                        {eventsAtCurrent.stability && (
                                            <Paper
                                                sx={{
                                                    p: 1.5,
                                                    bgcolor: eventsAtCurrent.stability.severidad === 'GRAVE' ? 'error.50' :
                                                        eventsAtCurrent.stability.severidad === 'MODERADA' ? 'warning.50' : 'info.50',
                                                    cursor: onInstantClick ? 'pointer' : 'default'
                                                }}
                                                onClick={() => {
                                                    if (onInstantClick && currentInstant) {
                                                        onInstantClick(currentInstant.idx);
                                                    }
                                                }}
                                            >
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                    <WarningIcon color={eventsAtCurrent.stability.severidad === 'GRAVE' ? 'error' :
                                                        eventsAtCurrent.stability.severidad === 'MODERADA' ? 'warning' : 'info'} />
                                                    <Typography variant="body2" fontWeight="bold">
                                                        Incidencia de Estabilidad
                                                    </Typography>
                                                    <Chip
                                                        label={eventsAtCurrent.stability.severidad}
                                                        size="small"
                                                        color={eventsAtCurrent.stability.severidad === 'GRAVE' ? 'error' :
                                                            eventsAtCurrent.stability.severidad === 'MODERADA' ? 'warning' : 'info'}
                                                    />
                                                </Box>
                                                <Typography variant="caption" color="text.secondary">
                                                    {eventsAtCurrent.stability.tipo.replace(/_/g, ' ')}
                                                    {eventsAtCurrent.stability.si !== undefined && ` · SI: ${(eventsAtCurrent.stability.si * 100).toFixed(1)}%`}
                                                </Typography>
                                            </Paper>
                                        )}

                                        {eventsAtCurrent.speed && (
                                            <Paper
                                                sx={{
                                                    p: 1.5,
                                                    bgcolor: 'warning.50',
                                                    cursor: onInstantClick ? 'pointer' : 'default'
                                                }}
                                                onClick={() => {
                                                    if (onInstantClick && currentInstant) {
                                                        onInstantClick(currentInstant.idx);
                                                    }
                                                }}
                                            >
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                    <SpeedIcon color="warning" />
                                                    <Typography variant="body2" fontWeight="bold">
                                                        Exceso de Velocidad
                                                    </Typography>
                                                </Box>
                                                <Typography variant="caption" color="text.secondary">
                                                    +{eventsAtCurrent.speed.exceso.toFixed(1)} km/h sobre límite de {eventsAtCurrent.speed.limite} km/h
                                                </Typography>
                                            </Paper>
                                        )}

                                        {eventsAtCurrent.geofence && (
                                            <Paper
                                                sx={{
                                                    p: 1.5,
                                                    bgcolor: eventsAtCurrent.geofence.type === 'ENTER' ? 'success.50' : 'error.50',
                                                    cursor: onInstantClick ? 'pointer' : 'default'
                                                }}
                                                onClick={() => {
                                                    if (onInstantClick && currentInstant) {
                                                        onInstantClick(currentInstant.idx);
                                                    }
                                                }}
                                            >
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                    <MapIcon color={eventsAtCurrent.geofence.type === 'ENTER' ? 'success' : 'error'} />
                                                    <Typography variant="body2" fontWeight="bold">
                                                        {eventsAtCurrent.geofence.type === 'ENTER' ? 'Entrada' : 'Salida'} de Geocerca
                                                    </Typography>
                                                </Box>
                                                <Typography variant="caption" color="text.secondary">
                                                    {eventsAtCurrent.geofence.geofenceName || eventsAtCurrent.geofence.geofenceId}
                                                </Typography>
                                            </Paper>
                                        )}
                                    </Box>
                                </CardContent>
                            </Card>
                        )}
                    </Box>
                </Box>
            </Grid>

            {/* COLUMNA DERECHA: Play arriba, Mapa abajo */}
            <Grid item xs={12} md={6}>
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, height: '100%' }}>
                    {/* Controls */}
                    <TimelineControls
                        isPlaying={isPlaying}
                        playSpeed={playSpeed}
                        playMode={playMode}
                        pauseOnEvents={pauseOnEvents}
                        highlightMode={highlightMode}
                        onPlayPause={() => setIsPlaying(prev => !prev)}
                        onStepBack={() => setCurrentIdx(prev => Math.max(0, prev - 1))}
                        onStepForward={() => setCurrentIdx(prev => Math.min(timeline.length - 1, prev + 1))}
                        onSpeedChange={setPlaySpeed}
                        onModeChange={setPlayMode}
                        onPauseOnEventsChange={setPauseOnEvents}
                        onHighlightModeChange={setHighlightMode}
                    />

                    {/* Mapa */}
                    <Box sx={{ flex: 1, minHeight: 500 }}>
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
                </Box>
            </Grid>
        </Grid>
    );
};
