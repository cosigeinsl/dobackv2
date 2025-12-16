/**
 * ⏱️ TimelineScrubber - Barra de timeline con bandas de segmentos y ticks de eventos
 * 
 * Muestra slider principal con overlay de bandas de color por segmento
 * y ticks de eventos clickeables.
 * 
 * @version 1.0
 * @date 2025-12-15
 */

import { Box, Slider, Typography } from '@mui/material';
import React, { useCallback, useMemo } from 'react';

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
}

const OP_KEY_COLORS: Record<number, string> = {
    0: '#6366f1', // TALLER - indigo
    1: '#10b981', // PARQUE - green
    2: '#ef4444', // EMERGENCIA - red
    3: '#f97316', // INCENDIO - orange
    5: '#6b7280'  // REGRESO - gray
};

export const TimelineScrubber: React.FC<TimelineScrubberProps> = ({
    timeline,
    segments,
    stabilityEvents,
    speedViolations,
    geofenceEvents,
    currentIdx,
    onScrub,
    onSegmentClick,
    onEventClick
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
        }> = [];

        stabilityEvents.forEach((evt, idx) => {
            if (evt.anchorIdx !== undefined) {
                const percent = (evt.anchorIdx / maxIdx) * 100;
                let color = '#fbbf24'; // LEVE - yellow
                if (evt.severidad === 'GRAVE') color = '#ef4444'; // red
                else if (evt.severidad === 'MODERADA') color = '#f97316'; // orange

                ticks.push({
                    idx,
                    percent,
                    color,
                    type: 'stability',
                    severity: evt.severidad
                });
            }
        });

        speedViolations.forEach((v, idx) => {
            if (v.anchorIdx !== undefined) {
                const percent = (v.anchorIdx / maxIdx) * 100;
                ticks.push({
                    idx,
                    percent,
                    color: '#a855f7', // purple
                    type: 'speed'
                });
            }
        });

        geofenceEvents.forEach((evt, idx) => {
            if (evt.anchorIdx !== undefined) {
                const percent = (evt.anchorIdx / maxIdx) * 100;
                ticks.push({
                    idx,
                    percent,
                    color: evt.type === 'ENTER' ? '#10b981' : '#ef4444', // green / red
                    type: 'geofence'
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
        <Box sx={{ position: 'relative', px: 2, py: 2 }}>
            {/* Tiempo actual */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography variant="caption" color="text.secondary">
                    {formatTime(currentIdx)}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                    {formatTime(maxIdx)}
                </Typography>
            </Box>

            {/* Bandas de segmentos */}
            <Box
                sx={{
                    position: 'relative',
                    height: 24,
                    mb: 1,
                    borderRadius: 1,
                    overflow: 'hidden',
                    bgcolor: 'grey.100'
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
                            opacity: 0.6,
                            cursor: 'pointer',
                            '&:hover': {
                                opacity: 0.8
                            }
                        }}
                        title={`${band.nombre} (${formatTime(Math.round((band.startPercent / 100) * maxIdx))})`}
                    />
                ))}
            </Box>

            {/* Slider principal */}
            <Box sx={{ position: 'relative' }}>
                <Slider
                    value={currentIdx}
                    min={0}
                    max={maxIdx}
                    step={1}
                    onChange={handleSliderChange}
                    sx={{
                        '& .MuiSlider-thumb': {
                            width: 16,
                            height: 16,
                            zIndex: 2
                        },
                        '& .MuiSlider-track': {
                            zIndex: 1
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
                        height: 8,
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
                                width: 4,
                                height: 8,
                                bgcolor: tick.color,
                                borderRadius: '2px',
                                transform: 'translateX(-50%)',
                                cursor: 'pointer',
                                pointerEvents: 'auto',
                                '&:hover': {
                                    width: 6,
                                    height: 12,
                                    zIndex: 4
                                }
                            }}
                            title={`${tick.type}${tick.severity ? ` - ${tick.severity}` : ''}`}
                        />
                    ))}
                </Box>
            </Box>
        </Box>
    );
};

