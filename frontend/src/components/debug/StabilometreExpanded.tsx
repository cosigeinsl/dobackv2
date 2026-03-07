/**
 * 🎯 StabilometreExpanded - Versión expandida del Stabilometre HUD
 * 
 * Incluye LEDs grandes (12px), gráfica temporal de SI (últimos 5 min)
 * y controles adicionales.
 * 
 * @version 1.0
 * @date 2025-01-08
 */

import TimelineIcon from '@mui/icons-material/Timeline';
import CompactIcon from '@mui/icons-material/UnfoldLess';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { useMemo } from 'react';
import { StabilometreState } from '../../utils/stabilometre/domain';

interface StabilometreExpandedProps {
    state: StabilometreState;
    isPlaying: boolean;
    onMute: () => void;
    onToggleMode: () => void; // Cambiar a modo compacto
    maxGapMsUsed?: number;
    muted: boolean;
    siHistory: Array<{ timestamp: string; si: number | null }>; // Últimos N puntos con SI
}

export const StabilometreExpanded: React.FC<StabilometreExpandedProps> = ({
    state,
    isPlaying: _isPlaying,
    onMute,
    onToggleMode,
    maxGapMsUsed,
    muted,
    siHistory
}) => {
    // Determinar colores por zona
    const getLEDColor = (ledIndex: number): string => {
        if (!state.ledsOn[ledIndex]) {
            return '#e5e7eb'; // Gris apagado
        }

        // Zonas de color según DOBACK V2
        if (ledIndex < 4) {
            // LEDs 1-4: SAFE (verde)
            return state.flashEligible ? '#ef4444' : '#10b981';
        } else if (ledIndex < 7) {
            // LEDs 5-7: WARNING (amarillo)
            return state.flashEligible ? '#ef4444' : '#f59e0b';
        } else {
            // LEDs 8-10: DANGER (rojo)
            return '#ef4444';
        }
    };

    // Preparar datos para el gráfico histórico
    const historyData = useMemo(() => {
        if (!siHistory || siHistory.length === 0) return [];

        // Filtrar los últimos 5 minutos (300 segundos)
        const now = new Date(siHistory[siHistory.length - 1].timestamp).getTime();
        const fiveMinutesAgo = now - (5 * 60 * 1000);

        return siHistory
            .filter(item => new Date(item.timestamp).getTime() >= fiveMinutesAgo)
            .map(item => ({
                timestamp: item.timestamp,
                si: item.si !== null ? item.si * 100 : null // Convertir a porcentaje
            }));
    }, [siHistory]);

    // Generar puntos SVG para el gráfico
    const generateChartPath = () => {
        if (historyData.length === 0) return '';

        const width = 300;
        const height = 60;
        const padding = 5;

        const xScale = (width - 2 * padding) / (historyData.length - 1 || 1);
        const yScale = (height - 2 * padding) / 100; // 0-100%

        const points = historyData
            .map((item, index) => {
                if (item.si === null) return null;
                const x = padding + index * xScale;
                const y = height - padding - (item.si * yScale);
                return `${x},${y}`;
            })
            .filter(Boolean)
            .join(' L ');

        return points ? `M ${points}` : '';
    };

    const chartPath = generateChartPath();

    return (
        <Paper
            elevation={3}
            sx={{
                p: 2,
                borderRadius: 2,
                bgcolor: '#ffffff',
                border: '2px solid #e5e7eb',
                transition: 'all 0.3s ease',
                boxShadow: '0 4px 6px rgba(0,0,0,0.1)'
            }}
        >
            {/* Header */}
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Typography
                        variant="subtitle1"
                        sx={{
                            fontWeight: 700,
                            fontSize: '0.9rem',
                            color: 'text.primary'
                        }}
                    >
                        🎯 Stabilometre HUD
                    </Typography>
                    {state.flashEligible && (
                        <Chip
                            label="⚠️ CRÍTICO"
                            size="small"
                            sx={{
                                height: '20px',
                                fontSize: '0.7rem',
                                bgcolor: '#ef4444',
                                color: 'white',
                                fontWeight: 700,
                                animation: 'pulse 1s infinite',
                                '@keyframes pulse': {
                                    '0%, 100%': { opacity: 1 },
                                    '50%': { opacity: 0.6 }
                                }
                            }}
                        />
                    )}
                </Box>
                <Box sx={{ display: 'flex', gap: 0.5 }}>
                    <Tooltip title={muted ? "Activar audio" : "Silenciar"}>
                        <IconButton size="small" onClick={onMute} sx={{ padding: '4px' }}>
                            {muted ? <VolumeOffIcon sx={{ fontSize: '1.2rem' }} /> : <VolumeUpIcon sx={{ fontSize: '1.2rem' }} />}
                        </IconButton>
                    </Tooltip>
                    <Tooltip title="Modo compacto">
                        <IconButton size="small" onClick={onToggleMode} sx={{ padding: '4px' }}>
                            <CompactIcon sx={{ fontSize: '1.2rem' }} />
                        </IconButton>
                    </Tooltip>
                </Box>
            </Box>

            {/* LEDs grandes */}
            <Box sx={{ display: 'flex', gap: 1, mb: 1.5, justifyContent: 'center' }}>
                {state.ledsOn.map((on, i) => (
                    <Tooltip key={i} title={`LED ${i + 1}: ${on ? 'Encendido' : 'Apagado'}`}>
                        <Box
                            sx={{
                                width: '14px',
                                height: '14px',
                                borderRadius: '50%',
                                bgcolor: getLEDColor(i),
                                border: '2px solid',
                                borderColor: on ? (state.flashEligible ? '#ef4444' : '#9ca3af') : '#d1d5db',
                                boxShadow: on ? `0 0 8px ${getLEDColor(i)}` : 'none',
                                animation: state.flashEligible && on ? 'flash 0.5s infinite' : 'none',
                                transition: 'all 0.3s ease',
                                '@keyframes flash': {
                                    '0%, 100%': { opacity: 1 },
                                    '50%': { opacity: 0.3 }
                                },
                                '&:hover': {
                                    transform: 'scale(1.2)'
                                }
                            }}
                        />
                    </Tooltip>
                ))}
            </Box>

            {/* Indicador de estabilidad prominente */}
            <Box sx={{ textAlign: 'center', mb: 1.5 }}>
                <Typography
                    variant="h3"
                    sx={{
                        fontSize: '2.5rem',
                        fontWeight: 800,
                        color: state.zone === 'CRITICAL' ? 'error.main' :
                            state.zone === 'DANGER' ? 'warning.dark' :
                                state.zone === 'WARNING' ? 'warning.main' : 'success.main',
                        fontFamily: 'monospace',
                        textShadow: state.flashEligible ? '0 0 10px rgba(239, 68, 68, 0.5)' : 'none'
                    }}
                >
                    {state.remainingStabilityPercent !== null ? `${state.remainingStabilityPercent}%` : 'N/A'}
                </Typography>
                <Typography
                    variant="caption"
                    sx={{
                        fontSize: '0.75rem',
                        color: 'text.secondary',
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em'
                    }}
                >
                    Estabilidad Restante
                </Typography>
            </Box>

            {/* Gráfico histórico */}
            {historyData.length > 0 && (
                <Box
                    sx={{
                        bgcolor: '#f9fafb',
                        borderRadius: 1,
                        p: 1,
                        border: '1px solid #e5e7eb'
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.5 }}>
                        <TimelineIcon sx={{ fontSize: '0.9rem', color: 'text.secondary' }} />
                        <Typography
                            variant="caption"
                            sx={{
                                fontSize: '0.7rem',
                                color: 'text.secondary',
                                fontWeight: 600
                            }}
                        >
                            Últimos 5 minutos
                        </Typography>
                    </Box>

                    <svg width="300" height="60" style={{ display: 'block' }}>
                        {/* Grid horizontal */}
                        {[0, 25, 50, 75, 100].map(value => {
                            const y = 55 - (value * 0.5);
                            return (
                                <g key={value}>
                                    <line
                                        x1="5"
                                        y1={y}
                                        x2="295"
                                        y2={y}
                                        stroke="#e5e7eb"
                                        strokeWidth="1"
                                        strokeDasharray="2,2"
                                    />
                                    <text
                                        x="0"
                                        y={y + 3}
                                        fontSize="8"
                                        fill="#9ca3af"
                                    >
                                        {value}
                                    </text>
                                </g>
                            );
                        })}

                        {/* Zona SAFE (verde) */}
                        <rect x="5" y="5" width="290" height="15" fill="#10b981" opacity="0.1" />

                        {/* Zona WARNING (amarillo) */}
                        <rect x="5" y="20" width="290" height="10" fill="#f59e0b" opacity="0.1" />

                        {/* Zona DANGER (rojo) */}
                        <rect x="5" y="30" width="290" height="25" fill="#ef4444" opacity="0.1" />

                        {/* Línea del gráfico */}
                        {chartPath && (
                            <path
                                d={chartPath}
                                fill="none"
                                stroke="#3b82f6"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        )}

                        {/* Puntos del gráfico */}
                        {historyData.map((item, index) => {
                            if (item.si === null) return null;
                            const width = 300;
                            const height = 60;
                            const padding = 5;
                            const xScale = (width - 2 * padding) / (historyData.length - 1 || 1);
                            const yScale = (height - 2 * padding) / 100;
                            const x = padding + index * xScale;
                            const y = height - padding - (item.si * yScale);

                            return (
                                <circle
                                    key={index}
                                    cx={x}
                                    cy={y}
                                    r="2"
                                    fill="#3b82f6"
                                />
                            );
                        })}
                    </svg>
                </Box>
            )}

            {/* Información adicional */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 1, pt: 1, borderTop: '1px solid #e5e7eb' }}>
                <Typography variant="caption" sx={{ fontSize: '0.65rem', color: 'text.secondary' }}>
                    Zona: <strong>{state.zone}</strong>
                </Typography>
                <Typography variant="caption" sx={{ fontSize: '0.65rem', color: 'text.secondary' }}>
                    Beep: <strong>{state.beepMode}</strong>
                </Typography>
                {maxGapMsUsed && (
                    <Typography variant="caption" sx={{ fontSize: '0.65rem', color: 'text.secondary' }}>
                        Gap: <strong>{maxGapMsUsed}ms</strong>
                    </Typography>
                )}
            </Box>
        </Paper>
    );
};
