/**
 * ⏱️ TimelineStatusPanel - Panel de estado actual y acumulados
 * 
 * Muestra estado operativo actual, eventos en este instante y tiempos acumulados.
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
import React from 'react';

interface TimelineStatusPanelProps {
    currentInstant: {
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
    } | null;
    activeSegment: {
        clave: number;
        nombre: string;
        labelHuman?: string;
        startTime: string;
        endTime: string;
        duracionSegundos: number;
    } | null;
    eventsAtCurrent: {
        stability: {
            tipo: string;
            severidad: string;
            si?: number;
        } | null;
        speed: {
            limite: number;
            exceso: number;
            tipoVia?: string;
        } | null;
        geofence: {
            type: 'ENTER' | 'EXIT';
            geofenceId: string;
            geofenceName?: string;
        } | null;
    };
    accumulatedTimes?: {
        [key: number]: number;
    };
    onEventClick?: (anchorIdx: number) => void;
}

const OP_KEY_INFO: Record<number, { name: string; icon: React.ReactNode; color: string }> = {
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

export const TimelineStatusPanel: React.FC<TimelineStatusPanelProps> = ({
    currentInstant,
    activeSegment,
    eventsAtCurrent,
    accumulatedTimes,
    onEventClick
}) => {
    if (!currentInstant) {
        return (
            <Paper sx={{ p: 3, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">
                    No hay instante seleccionado
                </Typography>
            </Paper>
        );
    }

    const opKeyInfo = OP_KEY_INFO[currentInstant.opKey] || OP_KEY_INFO[5];

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, height: '100%' }}>
            {/* Estado Actual */}
            <Card>
                <CardContent>
                    <Typography variant="h6" gutterBottom>
                        Estado Actual
                    </Typography>

                    <Grid container spacing={2}>
                        <Grid item xs={12}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Chip
                                    icon={opKeyInfo.icon}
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
                                        cursor: onEventClick ? 'pointer' : 'default'
                                    }}
                                    onClick={() => {
                                        if (onEventClick && currentInstant) {
                                            onEventClick(currentInstant.idx);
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
                                        cursor: onEventClick ? 'pointer' : 'default'
                                    }}
                                    onClick={() => {
                                        if (onEventClick && currentInstant) {
                                            onEventClick(currentInstant.idx);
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
                                        cursor: onEventClick ? 'pointer' : 'default'
                                    }}
                                    onClick={() => {
                                        if (onEventClick && currentInstant) {
                                            onEventClick(currentInstant.idx);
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

            {/* Tiempos Acumulados */}
            {accumulatedTimes && (
                <Card>
                    <CardContent sx={{ py: 1.5 }}>
                        <Typography variant="subtitle1" gutterBottom>
                            Tiempos Acumulados
                        </Typography>

                        <Grid container spacing={1}>
                            {Object.entries(OP_KEY_INFO).map(([key, info]) => {
                                const seconds = accumulatedTimes[Number(key)] || 0;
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
        </Box>
    );
};

