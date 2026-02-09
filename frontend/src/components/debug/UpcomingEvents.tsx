/**
 * 📋 UpcomingEvents - Panel de próximos eventos
 * 
 * Muestra los siguientes 3-5 eventos con hora y distancia hasta ellos.
 * 
 * @version 1.0
 * @date 2025-01-08
 */

import GeofenceIcon from '@mui/icons-material/Map';
import SpeedIcon from '@mui/icons-material/Speed';
import StabilityIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import React, { useMemo } from 'react';

interface TimelinePoint {
    idx: number;
    timestamp: string;
    lat: number;
    lon: number;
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
    maxEvents?: number;
    onEventClick: (idx: number) => void;
}

export const UpcomingEvents = React.memo<UpcomingEventsProps>(({
    timeline,
    currentIdx,
    maxEvents = 5,
    onEventClick
}) => {
    // Calcular distancia entre dos puntos GPS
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

            // Calcular distancia
            const distance = calculateDistance(
                currentPoint.lat,
                currentPoint.lon,
                point.lat,
                point.lon
            );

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
    }, [timeline, currentIdx, maxEvents]);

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

    const getColor = (type: string, severity?: string, geofenceType?: 'ENTER' | 'EXIT') => {
        if (type === 'stability') {
            if (severity === 'GRAVE' || severity === 'grave') return { bg: '#fee2e2', border: '#dc2626', text: '#dc2626' };
            if (severity === 'MODERADA' || severity === 'moderada') return { bg: '#fed7aa', border: '#ea580c', text: '#ea580c' };
            return { bg: '#fef9c3', border: '#facc15', text: '#b45309' }; // Leve - amarillo
        }
        if (type === 'speed') return { bg: '#f3e8ff', border: '#8b5cf6', text: '#7c3aed' }; // Púrpura (igual que leyenda)
        if (type === 'geofence') {
            if (geofenceType === 'EXIT') {
                return { bg: '#dbeafe', border: '#1e40af', text: '#1e40af' }; // Azul oscuro para salida (igual que leyenda)
            }
            return { bg: '#d1fae5', border: '#22c55e', text: '#16a34a' }; // Verde para entrada (igual que leyenda)
        }
        return { bg: '#f3f4f6', border: '#9ca3af', text: '#374151' };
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
                borderRadius: '4px',
                bgcolor: '#ffffff',
                border: '1px solid #e5e7eb',
                display: 'flex',
                gap: 0.5,
                alignItems: 'center',
                minHeight: '24px',
                transition: 'all 0.2s ease',
                '&:hover': {
                    bgcolor: '#f9fafb',
                    borderColor: '#d1d5db'
                }
            }}
        >
            {upcomingEvents.slice(0, 3).map((event, idx) => {
                const colors = getColor(event.type, event.severity, event.geofenceType);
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
                            height: '16px',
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
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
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
                            {event.distance.toFixed(1)}km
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
