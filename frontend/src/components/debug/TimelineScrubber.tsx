/**
 * ⏱️ TimelineScrubber - Barra de timeline con bandas de segmentos y ticks de eventos
 * 
 * Muestra slider principal con overlay de bandas de color por segmento
 * y ticks de eventos clickeables.
 * 
 * @version 1.0
 * @date 2025-12-15
 */

import Box from '@mui/material/Box';
import Slider from '@mui/material/Slider';
import Typography from '@mui/material/Typography';
import React, { useCallback, useMemo } from 'react';
import { TimelineControlsEnhanced } from './TimelineControlsEnhanced';

interface TimelinePoint {
    idx: number;
    tMs: number;
    timestamp: string;
    opKey: 0 | 1 | 2 | 3 | 5;
}

interface TimelineScrubberProps {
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
    }>;
    stabilityEvents: Array<{
        timestamp: string;
        severidad: string;
        anchorIdx?: number;
    }>;
    speedViolations: Array<{
        timestamp: string;
        anchorIdx?: number;
    }>;
    geofenceEvents: Array<{
        timestamp: string;
        type: 'ENTER' | 'EXIT';
        anchorIdx?: number;
    }>;
    currentIdx: number;
    onScrub: (idx: number) => void;
    onSegmentClick: (segmentIdx: number) => void;
    onEventClick: (eventIdx: number, type: 'stability' | 'speed' | 'geofence') => void;
    // Controles integrados
    isPlaying?: boolean;
    playSpeed?: number;
    playMode?: 'points' | 'time';
    pauseOnEvents?: boolean;
    highlightMode?: boolean;
    onPlayPause?: () => void;
    onStepBack?: () => void;
    onStepForward?: () => void;
    onSpeedChange?: (speed: number) => void;
    onModeChange?: (mode: 'points' | 'time') => void;
    onPauseOnEventsChange?: (enabled: boolean) => void;
    onHighlightModeChange?: (enabled: boolean) => void;
    onJumpToNextEvent?: () => void;
}

const OP_KEY_COLORS: Record<number, string> = {
    0: '#6366f1', // TALLER - indigo
    1: '#0ea5e9', // PARQUE - cyan (igual que leyenda)
    2: '#ec4899', // EMERGENCIA - pink (igual que leyenda)
    3: '#f59e0b', // INCENDIO - ámbar (igual que leyenda)
    5: '#6b7280'  // REGRESO - gray (igual que leyenda)
};

// Mapeo de claves a nombres de leyenda
const OP_KEY_LABELS: Record<number, string> = {
    0: 'Taller',
    1: 'Clave 1',
    2: 'Clave 2',
    3: 'Clave 3',
    5: 'Clave 5'
};

export const TimelineScrubber = React.memo<TimelineScrubberProps>(({
    timeline,
    segments,
    stabilityEvents,
    speedViolations,
    geofenceEvents,
    currentIdx,
    onScrub,
    onSegmentClick,
    onEventClick,
    // Controles
    isPlaying,
    playSpeed,
    playMode,
    pauseOnEvents,
    highlightMode,
    onPlayPause,
    onStepBack,
    onStepForward,
    onSpeedChange,
    onModeChange,
    onPauseOnEventsChange,
    onHighlightModeChange,
    onJumpToNextEvent
}) => {
    const maxIdx = timeline.length - 1;

    // Calcular posiciones de bandas de segmentos
    const segmentBands = useMemo(() => {
        return segments.map((seg, idx) => {
            const startIdx = seg.startIdx ?? seg.anchorIdx ?? 0;
            const endIdx = seg.endIdx ?? startIdx;
            const startPercent = (startIdx / maxIdx) * 100;
            const endPercent = (endIdx / maxIdx) * 100;
            const widthPercent = endPercent - startPercent;

            return {
                idx,
                startPercent,
                widthPercent,
                color: OP_KEY_COLORS[seg.clave] || '#888',
                clave: seg.clave,
                nombre: seg.nombre
            };
        });
    }, [segments, maxIdx]);

    // Calcular posiciones de ticks de eventos
    const eventTicks = useMemo(() => {
        const ticks: Array<{
            idx: number;
            percent: number;
            color: string;
            type: 'stability' | 'speed' | 'geofence';
            severity?: string;
            label: string; // Nombre para el hover (igual que leyenda)
        }> = [];

        stabilityEvents.forEach((evt, idx) => {
            if (evt.anchorIdx !== undefined) {
                const percent = (evt.anchorIdx / maxIdx) * 100;
                let color = '#facc15'; // LEVE - yellow (mismo que leyenda)
                let label = 'Leve';
                if (evt.severidad === 'GRAVE' || evt.severidad === 'grave') {
                    color = '#dc2626'; // red (mismo que leyenda)
                    label = 'Grave';
                } else if (evt.severidad === 'MODERADA' || evt.severidad === 'moderada') {
                    color = '#ea580c'; // orange (mismo que leyenda)
                    label = 'Moderada';
                }

                ticks.push({
                    idx,
                    percent,
                    color,
                    type: 'stability',
                    severity: evt.severidad,
                    label
                });
            }
        });

        speedViolations.forEach((v, idx) => {
            if (v.anchorIdx !== undefined) {
                const percent = (v.anchorIdx / maxIdx) * 100;
                ticks.push({
                    idx,
                    percent,
                    color: '#8b5cf6', // purple medium (igual que leyenda)
                    type: 'speed',
                    label: 'Velocidad'
                });
            }
        });

        geofenceEvents.forEach((evt, idx) => {
            if (evt.anchorIdx !== undefined) {
                const percent = (evt.anchorIdx / maxIdx) * 100;
                ticks.push({
                    idx,
                    percent,
                    color: evt.type === 'ENTER' ? '#22c55e' : '#1e40af', // green / blue (igual que leyenda)
                    type: 'geofence',
                    label: evt.type === 'ENTER' ? 'Entrada' : 'Salida'
                });
            }
        });

        return ticks;
    }, [stabilityEvents, speedViolations, geofenceEvents, maxIdx]);

    // ✅ OPTIMIZACIÓN: Throttle para evitar demasiadas actualizaciones
    const throttleTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

    const handleSliderChange = useCallback((_event: Event, value: number | number[]) => {
        const newIdx = Array.isArray(value) ? value[0] : value;

        // Throttle: actualizar inmediatamente pero limitar frecuencia
        if (throttleTimeoutRef.current) {
            clearTimeout(throttleTimeoutRef.current);
        }

        // Actualizar inmediatamente para respuesta rápida
        onScrub(Math.round(newIdx));

        // Pero también programar una actualización final después de 30ms sin cambios
        throttleTimeoutRef.current = setTimeout(() => {
            onScrub(Math.round(newIdx));
        }, 30);
    }, [onScrub]);

    React.useEffect(() => {
        return () => {
            if (throttleTimeoutRef.current) {
                clearTimeout(throttleTimeoutRef.current);
            }
        };
    }, []);

    const formatTime = useCallback((idx: number) => {
        if (idx < 0 || idx >= timeline.length) return '00:00:00';
        const point = timeline[idx];
        const date = new Date(point.timestamp);
        return date.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    }, [timeline]);

    return (
        <Box sx={{
            position: 'relative',
            p: '1px',
            m: 0,
            mb: '1px',
            borderRadius: '2px',
            bgcolor: '#ffffff',
            border: '1px solid #e5e7eb',
            boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
            transition: 'all 0.2s ease',
            '&:hover': {
                boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                borderColor: '#d1d5db'
            }
        }}>
            {/* Controles + Tiempos en una sola línea */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', m: 0, p: 0, gap: 0 }}>
                {/* Tiempo actual (izquierda) */}
                <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.6rem', fontWeight: 600, minWidth: '54px' }}>
                    {formatTime(currentIdx)}
                </Typography>

                {/* Controles (centro) */}
                {onPlayPause && isPlaying !== undefined && playSpeed && playMode && (
                    <Box sx={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
                        <TimelineControlsEnhanced
                            isPlaying={isPlaying}
                            playSpeed={playSpeed}
                            playMode={playMode}
                            pauseOnEvents={pauseOnEvents || false}
                            highlightMode={highlightMode || false}
                            onPlayPause={onPlayPause}
                            onStepBack={onStepBack || (() => { /* noop */ })}
                            onStepForward={onStepForward || (() => { /* noop */ })}
                            onSpeedChange={onSpeedChange || (() => { /* noop */ })}
                            onModeChange={onModeChange || (() => { /* noop */ })}
                            onPauseOnEventsChange={onPauseOnEventsChange || (() => { /* noop */ })}
                            onHighlightModeChange={onHighlightModeChange || (() => { /* noop */ })}
                            onJumpToNextEvent={onJumpToNextEvent}
                        />
                    </Box>
                )}

                {/* Tiempo final (derecha) */}
                <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.6rem', fontWeight: 600, minWidth: '54px', textAlign: 'right' }}>
                    {formatTime(maxIdx)}
                </Typography>
            </Box>

            {/* Bandas de segmentos */}
            <Box
                sx={{
                    position: 'relative',
                    height: 5,
                    m: 0,
                    p: 0,
                    borderRadius: 0.5,
                    overflow: 'hidden',
                    bgcolor: '#f3f4f6',
                    border: '1px solid #e5e7eb',
                    boxShadow: 'inset 0 1px 1px rgba(0,0,0,0.04)'
                }}
            >
                {segmentBands.map((band, idx) => (
                    <Box
                        key={idx}
                        onClick={() => onSegmentClick(band.idx)}
                        sx={{
                            position: 'absolute',
                            left: `${band.startPercent}%`,
                            width: `${band.widthPercent}%`,
                            height: '100%',
                            bgcolor: band.color,
                            opacity: 0.7,
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                            '&:hover': {
                                opacity: 0.9,
                                boxShadow: `0 0 4px ${band.color}80`
                            }
                        }}
                        title={`${OP_KEY_LABELS[band.clave] || band.nombre} (${formatTime(Math.round((band.startPercent / 100) * maxIdx))})`}
                    />
                ))}
            </Box>

            {/* Slider principal */}
            <Box sx={{ position: 'relative', m: 0, p: 0 }}>
                <Slider
                    value={currentIdx}
                    min={0}
                    max={maxIdx}
                    step={1}
                    onChange={handleSliderChange}
                    sx={{
                        height: '4px',
                        padding: '1px 0 !important',
                        margin: '0 !important',
                        '& .MuiSlider-thumb': {
                            width: 10,
                            height: 10,
                            zIndex: 2,
                            boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
                            border: '1.5px solid #ffffff',
                            transition: 'all 0.2s ease',
                            '&:hover': {
                                width: 12,
                                height: 12,
                                boxShadow: '0 1px 3px rgba(0,0,0,0.3)'
                            },
                            '&.Mui-active': {
                                boxShadow: '0 1px 4px rgba(0,0,0,0.4)'
                            }
                        },
                        '& .MuiSlider-track': {
                            zIndex: 1,
                            height: 1.5,
                            borderRadius: 0.75
                        },
                        '& .MuiSlider-rail': {
                            height: 1.5,
                            borderRadius: 0.75,
                            bgcolor: '#e5e7eb'
                        }
                    }}
                />

                {/* Ticks de eventos */}
                <Box
                    sx={{
                        position: 'absolute',
                        top: '50%',
                        left: 0,
                        right: 0,
                        height: 5,
                        transform: 'translateY(-50%)',
                        pointerEvents: 'none',
                        zIndex: 3
                    }}
                >
                    {eventTicks.map((tick, idx) => (
                        <Box
                            key={`${tick.type}-${idx}`}
                            onClick={(e) => {
                                e.stopPropagation();
                                onEventClick(tick.idx, tick.type);
                            }}
                            sx={{
                                position: 'absolute',
                                left: `${tick.percent}%`,
                                width: 3,
                                height: 5,
                                bgcolor: tick.color,
                                borderRadius: '2px',
                                transform: 'translateX(-50%)',
                                cursor: 'pointer',
                                pointerEvents: 'auto',
                                boxShadow: '0 1px 1px rgba(0,0,0,0.2)',
                                transition: 'all 0.2s ease',
                                '&:hover': {
                                    width: 4,
                                    height: 8,
                                    zIndex: 4,
                                    boxShadow: `0 1px 2px ${tick.color}80`
                                }
                            }}
                            title={tick.label}
                        />
                    ))}
                </Box>
            </Box>
        </Box>
    );
}, (prevProps, nextProps) => {
    // Solo re-renderizar si cambian props relevantes
    return (
        prevProps.currentIdx === nextProps.currentIdx &&
        prevProps.timeline === nextProps.timeline &&
        prevProps.segments === nextProps.segments &&
        prevProps.stabilityEvents === nextProps.stabilityEvents &&
        prevProps.speedViolations === nextProps.speedViolations &&
        prevProps.geofenceEvents === nextProps.geofenceEvents &&
        prevProps.isPlaying === nextProps.isPlaying &&
        prevProps.playSpeed === nextProps.playSpeed
    );
});
TimelineScrubber.displayName = 'TimelineScrubber';
