/**
 * CurrentInstantCard - Estado actual del punto en el timeline + eventos activos
 * 
 * Unifica en un solo componente:
 * - Estado operativo (clave, rotativo, velocidad)
 * - Segmento activo
 * - Eventos en este instante (estabilidad, velocidad, geocerca)
 * 
 * @version 1.0
 * @date 2025-01-08
 */

import BuildIcon from '@mui/icons-material/Build';
import CarIcon from '@mui/icons-material/DirectionsCar';
import HomeIcon from '@mui/icons-material/Home';
import RotativoOnIcon from '@mui/icons-material/LightMode';
import FireIcon from '@mui/icons-material/LocalFireDepartment';
import GeofenceIcon from '@mui/icons-material/Fence';
import RotativoOffIcon from '@mui/icons-material/Nightlight';
import SpeedIcon from '@mui/icons-material/Speed';
import StabilityIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Typography from '@mui/material/Typography';
import React from 'react';
import { getEventStyle } from '../../utils/timeline/eventStyles';

interface CurrentInstantCardProps {
    currentInstant: {
        opKey: number;
        rotativo: string;
        speedKmh: number | null;
        timestamp: string;
        idx: number;
    } | null;
    activeSegment: {
        labelHuman?: string;
        nombre?: string;
        duracionSegundos?: number;
    } | null;
    eventsAtCurrent: {
        stability: {
            tipo: string;
            severidad: string;
            si: number;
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
    onInstantClick?: (idx: number) => void;
}

const OP_KEY_INFO: Record<number, { name: string; color: string; icon: React.ReactElement }> = {
    0: { name: 'Taller', color: '#6366f1', icon: <BuildIcon /> },
    1: { name: 'Clave 1', color: '#0ea5e9', icon: <HomeIcon /> },
    2: { name: 'Clave 2', color: '#ec4899', icon: <CarIcon /> },
    3: { name: 'Clave 3', color: '#f59e0b', icon: <FireIcon /> },
    5: { name: 'Clave 5', color: '#6b7280', icon: <CarIcon /> },
    8: { name: 'Clave 8', color: '#ef4444', icon: <CarIcon /> }
};

export const CurrentInstantCard: React.FC<CurrentInstantCardProps> = ({
    currentInstant,
    activeSegment,
    eventsAtCurrent,
    onInstantClick
}) => {
    if (!currentInstant) {
        return null;
    }

    const opKeyInfo = OP_KEY_INFO[currentInstant.opKey] || OP_KEY_INFO[5];
    const hasEvents = !!(eventsAtCurrent.stability || eventsAtCurrent.speed || eventsAtCurrent.geofence);

    return (
        <Box
            sx={{
                p: '4px',
                m: 0,
                mb: '2px',
                borderRadius: '3px',
                bgcolor: '#ffffff',
                border: '1px solid #e5e7eb',
                transition: 'all 0.2s ease',
                '&:hover': {
                    bgcolor: '#f9fafb',
                    borderColor: '#d1d5db'
                }
            }}
        >
            {/* Estado Operativo */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.2, m: 0, p: 0, flexWrap: 'wrap' }}>
                <Chip
                    icon={opKeyInfo.icon as React.ReactElement}
                    label={opKeyInfo.name}
                    size="small"
                    sx={{
                        bgcolor: opKeyInfo.color,
                        color: 'white',
                        height: '18px',
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        '& .MuiChip-icon': { fontSize: '0.7rem', marginLeft: '3px' },
                        '& .MuiChip-label': { padding: '0 2px' }
                    }}
                />
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.2 }}>
                    {currentInstant.rotativo === 'ON' ?
                        <RotativoOnIcon sx={{ fontSize: '0.8rem', color: '#ef4444' }} /> :
                        <RotativoOffIcon sx={{ fontSize: '0.8rem', color: '#9ca3af' }} />
                    }
                    <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, lineHeight: 1 }}>
                        {currentInstant.rotativo}
                    </Typography>
                </Box>
                <Typography variant="caption" sx={{ fontSize: '0.75rem', fontWeight: 700, color: 'primary.main', fontFamily: 'monospace', lineHeight: 1 }}>
                    {currentInstant.speedKmh !== null ? `${currentInstant.speedKmh.toFixed(1)} km/h` : 'N/A'}
                </Typography>

                {activeSegment && (
                    <Typography
                        variant="caption"
                        sx={{
                            fontSize: '0.65rem',
                            color: 'text.secondary',
                            ml: 'auto',
                            lineHeight: 1.15,
                            maxWidth: { xs: '100%', md: '46%' },
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                        }}
                    >
                        {activeSegment.labelHuman || activeSegment.nombre || 'Segmento'}
                    </Typography>
                )}
            </Box>

            {/* Eventos Activos - SIEMPRE VISIBLE */}
            <Box sx={{
                display: 'flex',
                flexDirection: 'column',
                gap: 0.5,
                p: '2px 0 0 0',
                m: 0,
                mt: '3px',
                borderTop: '1px solid #e5e7eb',
                minHeight: hasEvents ? 'auto' : '20px',
                transition: 'all 0.3s ease'
            }}>
                {/* Evento de Estabilidad */}
                {eventsAtCurrent.stability && (
                    <Box
                        className="timeline-event-pulse"
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.3,
                            p: '1px 2px',
                            bgcolor: getEventStyle('stability', eventsAtCurrent.stability.severidad).bg,
                            borderRadius: '4px',
                            border: `1px solid ${getEventStyle('stability', eventsAtCurrent.stability.severidad).border}`
                        }}
                    >
                        <StabilityIcon sx={{ fontSize: '0.75rem', color: getEventStyle('stability', eventsAtCurrent.stability.severidad).text }} />
                        <Typography
                            variant="caption"
                            sx={{
                                fontSize: '0.7rem',
                                fontWeight: 600,
                                color: getEventStyle('stability', eventsAtCurrent.stability.severidad).text,
                                lineHeight: 1.1,
                                flex: 1,
                                minWidth: 0,
                                whiteSpace: 'normal',
                                wordBreak: 'break-word'
                            }}
                        >
                            {eventsAtCurrent.stability.tipo}
                        </Typography>
                        <Chip
                            label={eventsAtCurrent.stability.severidad}
                            size="small"
                            sx={{
                                height: '14px',
                                fontSize: '0.6rem',
                                bgcolor: eventsAtCurrent.stability.severidad === 'GRAVE' || eventsAtCurrent.stability.severidad === 'grave' ? '#dc2626' :
                                    eventsAtCurrent.stability.severidad === 'MODERADA' || eventsAtCurrent.stability.severidad === 'moderada' ? '#ea580c' : '#facc15',
                                color: 'white',
                                fontWeight: 600,
                                '& .MuiChip-label': { padding: '0 2px' }
                            }}
                        />
                        <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 700, color: getEventStyle('stability', eventsAtCurrent.stability.severidad).text, fontFamily: 'monospace', lineHeight: 1 }}>
                            SI {(eventsAtCurrent.stability.si * 100).toFixed(0)}%
                        </Typography>
                    </Box>
                )}

                {/* Evento de Velocidad */}
                {eventsAtCurrent.speed && (
                    <Box
                        className="timeline-event-pulse"
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.3,
                            p: '1px 2px',
                            bgcolor: getEventStyle('speed').bg,
                            borderRadius: '4px',
                            border: `1px solid ${getEventStyle('speed').border}`
                        }}
                    >
                        <SpeedIcon sx={{ fontSize: '0.75rem', color: getEventStyle('speed').text }} />
                        <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, color: getEventStyle('speed').text, lineHeight: 1 }}>
                            Exceso de Velocidad
                        </Typography>
                        <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 700, color: getEventStyle('speed').text, fontFamily: 'monospace', lineHeight: 1, ml: 'auto' }}>
                            +{eventsAtCurrent.speed.exceso.toFixed(0)} km/h
                        </Typography>
                    </Box>
                )}

                {/* Evento de Geocerca */}
                {eventsAtCurrent.geofence && (
                    <Box
                        className="timeline-event-pulse"
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.3,
                            p: '1px 2px',
                            bgcolor: getEventStyle('geofence', undefined, eventsAtCurrent.geofence.type).bg,
                            borderRadius: '4px',
                            border: `1px solid ${getEventStyle('geofence', undefined, eventsAtCurrent.geofence.type).border}`
                        }}
                    >
                        <GeofenceIcon sx={{ fontSize: '0.75rem', color: getEventStyle('geofence', undefined, eventsAtCurrent.geofence.type).text }} />
                        <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, color: getEventStyle('geofence', undefined, eventsAtCurrent.geofence.type).text, lineHeight: 1 }}>
                            {eventsAtCurrent.geofence.type === 'ENTER' ? 'Entrada' : 'Salida'}
                        </Typography>
                        <Typography
                            variant="caption"
                            sx={{
                                fontSize: '0.7rem',
                                color: getEventStyle('geofence', undefined, eventsAtCurrent.geofence.type).text,
                                lineHeight: 1.1,
                                ml: 'auto',
                                maxWidth: '58%',
                                textAlign: 'right',
                                whiteSpace: 'normal',
                                wordBreak: 'break-word'
                            }}
                        >
                            {eventsAtCurrent.geofence.geofenceName || eventsAtCurrent.geofence.geofenceId}
                        </Typography>
                    </Box>
                )}

                {/* Mensaje cuando no hay eventos */}
                {!hasEvents && (
                    <Box sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        p: '2px',
                        opacity: 0.5
                    }}>
                        <Typography variant="caption" sx={{ fontSize: '0.65rem', color: 'text.secondary', fontStyle: 'italic' }}>
                            Sin eventos
                        </Typography>
                    </Box>
                )}
            </Box>
        </Box>
    );
};
