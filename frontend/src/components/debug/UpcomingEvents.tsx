/**
 * 📋 UpcomingEvents - Panel de próximos eventos
 * 
 * Muestra los siguientes 3-5 eventos con hora y distancia hasta ellos.
 * 
 * @version 1.0
 * @date 2025-01-08
 */

import GeofenceIcon from '@mui/icons-material/Fence';
import SpeedIcon from '@mui/icons-material/Speed';
import StabilityIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import React, { useMemo } from 'react';
import { getEventStyle } from '../../utils/timeline/eventStyles';

interface TimelinePoint {
    idx: number;
    timestamp: string;
    stability?: {
        tipo: string;
        severidad: string;
    };
    speedViolation?: {
        limite: number;
        exceso: number;
    };
    geofenceEvent?: {
        type: 'ENTER' | 'EXIT';
        geofenceName?: string;
    };
}

interface UpcomingEventsProps {
    timeline: TimelinePoint[];
    currentIdx: number;
    cumulativeDistanceKm?: number[];
    maxEvents?: number;
    onEventClick: (idx: number) => void;
}

export const UpcomingEvents = React.memo<UpcomingEventsProps>(({
    timeline,
    currentIdx,
    cumulativeDistanceKm = [],
    maxEvents = 5,
    onEventClick
}) => {
    // Encontrar próximos eventos
    const upcomingEvents = useMemo(() => {
        const events: Array<{
            idx: number;
            timestamp: string;
            type: 'stability' | 'speed' | 'geofence';
            title: string;
            severity?: string;
            details?: string;
            distance: number;
            timeUntil: string;
            geofenceType?: 'ENTER' | 'EXIT';
        }> = [];

        const currentPoint = timeline[currentIdx];
        if (!currentPoint) return events;

        // Buscar eventos futuros
        for (let i = currentIdx + 1; i < timeline.length && events.length < maxEvents; i++) {
            const point = timeline[i];

            // Distancia restante basada en track acumulado (más precisa que haversine directa)
            const distance = cumulativeDistanceKm.length > i
                ? Math.max(0, (cumulativeDistanceKm[i] || 0) - (cumulativeDistanceKm[currentIdx] || 0))
                : 0;

            // Calcular tiempo hasta el evento
            const currentTime = new Date(currentPoint.timestamp).getTime();
            const eventTime = new Date(point.timestamp).getTime();
            const minutesUntil = Math.floor((eventTime - currentTime) / 60000);
            const timeUntil = minutesUntil < 1
                ? 'Inmediato'
                : minutesUntil < 60
                    ? `${minutesUntil}min`
                    : `${Math.floor(minutesUntil / 60)}h ${minutesUntil % 60}min`;

            // Evento de estabilidad
            if (point.stability) {
                events.push({
                    idx: i,
                    timestamp: point.timestamp,
                    type: 'stability',
                    title: point.stability.tipo,
                    severity: point.stability.severidad,
                    distance,
                    timeUntil
                });
                continue;
            }

            // Evento de velocidad
            if (point.speedViolation) {
                events.push({
                    idx: i,
                    timestamp: point.timestamp,
                    type: 'speed',
                    title: 'Exceso de Velocidad',
                    details: `+${point.speedViolation.exceso.toFixed(0)} km/h`,
                    distance,
                    timeUntil
                });
                continue;
            }

            // Evento de geocerca
            if (point.geofenceEvent) {
                events.push({
                    idx: i,
                    timestamp: point.timestamp,
                    type: 'geofence',
                    title: point.geofenceEvent.type === 'ENTER' ? 'Entrada' : 'Salida',
                    details: point.geofenceEvent.geofenceName || 'Geocerca',
                    distance,
                    timeUntil,
                    geofenceType: point.geofenceEvent.type
                });
                continue;
            }
        }

        return events;
    }, [timeline, currentIdx, cumulativeDistanceKm, maxEvents]);

    const getIcon = (type: string) => {
        switch (type) {
            case 'stability':
                return <StabilityIcon sx={{ fontSize: '0.75rem' }} />;
            case 'speed':
                return <SpeedIcon sx={{ fontSize: '0.75rem' }} />;
            case 'geofence':
                return <GeofenceIcon sx={{ fontSize: '0.75rem' }} />;
            default:
                return null;
        }
    };





    if (upcomingEvents.length === 0) {
        return null; // No mostrar nada si no hay eventos
    }

    return (
        <Box
            sx={{
                p: '2px',
                m: 0,
                mb: 0,
                borderRadius: '3px',
                bgcolor: '#ffffff',
                border: '1px solid #e5e7eb',
                display: 'grid',
                gap: 0.5,
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' },
                minHeight: 'auto',
                transition: 'all 0.2s ease',
                '&:hover': {
                    bgcolor: '#f9fafb',
                    borderColor: '#d1d5db'
                }
            }}
        >
            {upcomingEvents.slice(0, 3).map((event, idx) => {
                const colors = getEventStyle(event.type, event.severity, event.geofenceType);
                return (
                    <Box
                        key={idx}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.1,
                            p: '0 2px',
                            bgcolor: colors.bg,
                            borderRadius: 0.5,
                            cursor: 'pointer',
                            flex: 1,
                            minWidth: 0,
                            minHeight: '18px',
                            '&:hover': { opacity: 0.8 }
                        }}
                        onClick={() => onEventClick(event.idx)}
                    >
                        <Box sx={{ color: colors.text, display: 'flex', fontSize: '0.7rem' }}>
                            {getIcon(event.type)}
                        </Box>
                        <Typography
                            variant="caption"
                            sx={{
                                fontSize: '0.6rem',
                                fontWeight: 600,
                                color: colors.text,
                                whiteSpace: 'normal',
                                wordBreak: 'break-word',
                                lineHeight: 1,
                                flex: 1
                            }}
                        >
                            {event.title}
                        </Typography>
                        <Typography
                            variant="caption"
                            sx={{
                                fontSize: '0.55rem',
                                color: colors.text,
                                fontFamily: 'monospace',
                                lineHeight: 1
                            }}
                        >
                            {event.timeUntil}
                        </Typography>
                        <Typography
                            variant="caption"
                            sx={{
                                fontSize: '0.55rem',
                                color: colors.text,
                                fontFamily: 'monospace',
                                lineHeight: 1,
                                fontWeight: 700
                            }}
                        >
                            {event.distance.toFixed(1)} km
                        </Typography>
                    </Box>
                );
            })}

            {/* Rellenar con espacios vacíos si hay menos de 3 eventos */}
            {upcomingEvents.length < 3 && [...Array(3 - upcomingEvents.length)].map((_, idx) => (
                <Box
                    key={`empty-${idx}`}
                    sx={{
                        flex: 1,
                        minWidth: 0,
                        bgcolor: 'transparent'
                    }}
                />
            ))}
        </Box>
    );
}, (prevProps, nextProps) => {
    // Solo re-renderizar si cambia el currentIdx o el timeline
    return (
        prevProps.currentIdx === nextProps.currentIdx &&
        prevProps.timeline === nextProps.timeline &&
        prevProps.maxEvents === nextProps.maxEvents
    );
});
UpcomingEvents.displayName = 'UpcomingEvents';
