/**
 * 📊 RealtimeStats - Estadísticas en tiempo real del recorrido
 * 
 * Muestra distancia recorrida, velocidad promedio y eventos acumulados.
 * 
 * @version 1.0
 * @date 2025-01-08
 */

import SpeedIcon from '@mui/icons-material/Speed';
import DistanceIcon from '@mui/icons-material/Straighten';
import EventIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import React from 'react';

interface RealtimeStatsProps {
    distanceKm: number;
    totalDistanceKm: number;
    avgSpeedKmh: number;
    eventsCount: {
        stability: number;
        speed: number;
        geofence: number;
    };
    totalEventsCount: {
        stability: number;
        speed: number;
        geofence: number;
    };
}

export const RealtimeStats = React.memo<RealtimeStatsProps>(({
    distanceKm,
    totalDistanceKm,
    avgSpeedKmh,
    eventsCount,
    totalEventsCount
}) => {
    const distanceProgress = totalDistanceKm > 0 ? (distanceKm / totalDistanceKm) * 100 : 0;
    const totalEvents = eventsCount.stability + eventsCount.speed + eventsCount.geofence;
    const totalEventsTotal = totalEventsCount.stability + totalEventsCount.speed + totalEventsCount.geofence;

    return (
        <Box
            sx={{
                p: '2px',
                m: 0,
                mb: '2px',
                borderRadius: '2px',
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
            {/* Distancia */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.1, flex: 1, p: '0 2px', bgcolor: '#f0f9ff', borderRadius: 0.5 }}>
                <DistanceIcon sx={{ fontSize: '0.7rem', color: '#3b82f6' }} />
                <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, color: '#1e40af', lineHeight: 1 }}>
                    {distanceKm.toFixed(1)}/{totalDistanceKm.toFixed(1)}km
                </Typography>
                <Chip
                    label={`${distanceProgress.toFixed(0)}%`}
                    size="small"
                    sx={{
                        height: '12px',
                        fontSize: '0.55rem',
                        bgcolor: '#3b82f6',
                        color: 'white',
                        fontWeight: 600,
                        ml: 'auto',
                        '& .MuiChip-label': { padding: '0 3px' }
                    }}
                />
            </Box>

            {/* Velocidad promedio */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.1, flex: 1, p: '0 2px', bgcolor: '#f0fdf4', borderRadius: 0.5 }}>
                <SpeedIcon sx={{ fontSize: '0.7rem', color: '#10b981' }} />
                <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, color: '#047857', lineHeight: 1 }}>
                    Vel
                </Typography>
                <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 700, color: '#047857', fontFamily: 'monospace', lineHeight: 1, ml: 'auto' }}>
                    {avgSpeedKmh.toFixed(1)}km/h
                </Typography>
            </Box>

            {/* Eventos */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.1, flex: 1, p: '0 2px', bgcolor: '#fef3c7', borderRadius: 0.5 }}>
                <EventIcon sx={{ fontSize: '0.7rem', color: '#f59e0b' }} />
                <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, color: '#b45309', lineHeight: 1 }}>
                    {totalEvents}/{totalEventsTotal}
                </Typography>
                <Box sx={{ display: 'flex', gap: 0.2, ml: 'auto' }}>
                    {eventsCount.stability > 0 && (
                        <Chip
                            label={`⚠${eventsCount.stability}`}
                            size="small"
                            sx={{
                                height: '12px',
                                fontSize: '0.55rem',
                                bgcolor: '#ef4444',
                                color: 'white',
                                fontWeight: 600,
                                '& .MuiChip-label': { padding: '0 2px' }
                            }}
                        />
                    )}
                    {eventsCount.speed > 0 && (
                        <Chip
                            label={`🚦${eventsCount.speed}`}
                            size="small"
                            sx={{
                                height: '12px',
                                fontSize: '0.55rem',
                                bgcolor: '#f97316',
                                color: 'white',
                                fontWeight: 600,
                                '& .MuiChip-label': { padding: '0 2px' }
                            }}
                        />
                    )}
                    {eventsCount.geofence > 0 && (
                        <Chip
                            label={`📍${eventsCount.geofence}`}
                            size="small"
                            sx={{
                                height: '12px',
                                fontSize: '0.55rem',
                                bgcolor: '#3b82f6',
                                color: 'white',
                                fontWeight: 600,
                                '& .MuiChip-label': { padding: '0 2px' }
                            }}
                        />
                    )}
                </Box>
            </Box>
        </Box>
    );
}, (prevProps, nextProps) => {
    // Solo re-renderizar si cambian métricas relevantes
    return (
        prevProps.distanceKm === nextProps.distanceKm &&
        prevProps.avgSpeedKmh === nextProps.avgSpeedKmh &&
        prevProps.eventsCount.stability === nextProps.eventsCount.stability &&
        prevProps.eventsCount.speed === nextProps.eventsCount.speed &&
        prevProps.eventsCount.geofence === nextProps.eventsCount.geofence
    );
});
RealtimeStats.displayName = 'RealtimeStats';
