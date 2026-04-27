/**
 * 🎯 StabilometreHUD - Componente visual que simula el dispositivo físico DOBACK V2
 * 
 * Muestra 10 LEDs acumulativos, indicador de estabilidad y estado NO DATA.
 * Visible para todos los usuarios (sin lógica "solo admin").
 * 
 * @version 1.0
 * @date 2025-12-15
 */

import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React from 'react';
import { StabilometreState } from '../../utils/stabilometre/domain';

interface StabilometreHUDProps {
    state: StabilometreState;
    isPlaying: boolean;
    onMute: () => void;
    maxGapMsUsed?: number;
    enabled: boolean;
    muted: boolean;
    onToggleEnabled: () => void;
    hasStabilityEvent?: boolean; // ✅ NUEVO: Indica si hay evento de estabilidad en este instante
    onToggleExpanded?: () => void; // ✅ NUEVO: Cambiar a modo expandido
    siHistory?: Array<{ timestamp: string; si: number | null }>; // ✅ NUEVO: Historial de SI para gráfica
    // ✅ NUEVO: Dirección de la maniobra actual
    turnDirection?: 'derecha' | 'izquierda' | 'frontal' | 'recto';
    lateralAccel?: number; // ax en m/s²
}

export const StabilometreHUD = React.memo<StabilometreHUDProps>(({
    state,
    isPlaying: _isPlaying,
    onMute,
    maxGapMsUsed: _maxGapMsUsed,
    enabled,
    muted,
    onToggleEnabled,
    hasStabilityEvent: _hasStabilityEvent = false,
    onToggleExpanded: _onToggleExpanded,
    siHistory: _siHistory = [],
    // ✅ NUEVO: Dirección y aceleración lateral
    turnDirection = 'recto',
    lateralAccel = 0
}) => {
    if (!enabled) {
        return (
            <Paper
                elevation={1}
                sx={{
                    p: 1,
                    borderRadius: 2,
                    bgcolor: '#f9fafb',
                    border: '1px solid #e5e7eb',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 1
                }}
            >
                <Tooltip title="Mostrar Stabilometre HUD">
                    <IconButton size="small" onClick={onToggleEnabled}>
                        <VisibilityOffIcon sx={{ fontSize: '1rem' }} />
                    </IconButton>
                </Tooltip>
                <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>
                    HUD desactivado
                </Typography>
            </Paper>
        );
    }

    // Estado NO DATA
    if (!state.hasData) {
        return (
            <Paper
                elevation={1}
                sx={{
                    p: 1.5,
                    borderRadius: 2,
                    bgcolor: '#ffffff',
                    border: '1px solid #e5e7eb',
                    transition: 'all 0.2s ease'
                }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                    <Typography variant="caption" fontWeight="bold" sx={{ fontSize: '0.75rem', color: 'text.secondary' }}>
                        Stabilometre HUD
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 0.5 }}>
                        <Tooltip title={muted ? "Activar audio" : "Silenciar"}>
                            <IconButton size="small" onClick={onMute} sx={{ padding: '2px' }}>
                                {muted ? <VolumeOffIcon sx={{ fontSize: '1rem' }} /> : <VolumeUpIcon sx={{ fontSize: '1rem' }} />}
                            </IconButton>
                        </Tooltip>
                        <Tooltip title="Ocultar HUD">
                            <IconButton size="small" onClick={onToggleEnabled} sx={{ padding: '2px' }}>
                                <VisibilityIcon sx={{ fontSize: '1rem' }} />
                            </IconButton>
                        </Tooltip>
                    </Box>
                </Box>

                {/* LEDs apagados (gris) */}
                <Box sx={{ display: 'flex', gap: 0.5, mb: 1, justifyContent: 'center' }}>
                    {Array(10).fill(0).map((_, i) => (
                        <Box
                            key={i}
                            sx={{
                                width: '12px',
                                height: '12px',
                                borderRadius: '50%',
                                bgcolor: '#e5e7eb',
                                border: '1px solid #d1d5db'
                            }}
                        />
                    ))}
                </Box>

                {/* Mensaje NO DATA */}
                <Typography
                    variant="caption"
                    sx={{
                        fontSize: '0.7rem',
                        color: 'text.secondary',
                        display: 'block',
                        textAlign: 'center',
                        fontWeight: 500
                    }}
                >
                    {state.errorMessage || 'NO DATA'}
                </Typography>
            </Paper>
        );
    }

    // Determinar colores por zona
    const getLEDColor = (ledIndex: number): string => {
        if (!state.ledsOn[ledIndex]) {
            return '#e5e7eb'; // Gris apagado
        }

        // Zonas de color según DOBACK V2
        if (ledIndex < 4) {
            // LEDs 1-4: SAFE (amarillo - antes verde)
            return state.flashEligible ? '#ef4444' : '#eab308';
        } else if (ledIndex < 7) {
            // LEDs 5-7: WARNING (amarillo)
            return state.flashEligible ? '#ef4444' : '#f59e0b';
        } else {
            // LEDs 8-10: DANGER (rojo)
            return '#ef4444';
        }
    };

    // Gráfica eliminada por solicitud del usuario

    return (
        <Box
            sx={{
                p: '2px',
                m: 0,
                mb: '2px',
                borderRadius: '2px',
                bgcolor: '#ffffff',
                border: '1px solid #e5e7eb',
                transition: 'all 0.2s ease',
                '&:hover': {
                    bgcolor: '#f9fafb',
                    borderColor: '#d1d5db'
                }
            }}
        >
            {/* Layout horizontal ultra-compacto */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, p: 0, m: 0, justifyContent: 'space-between' }}>
                {/* LEDs mini con indicador de dirección */}
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.3, alignItems: 'center' }}>
                    {/* Barra de LEDs */}
                    <Box sx={{ display: 'flex', gap: 0.2, alignItems: 'center' }}>
                        {state.ledsOn.map((on, i) => (
                            <Box
                                key={i}
                                sx={{
                                    width: '6px',
                                    height: '6px',
                                    borderRadius: '50%',
                                    bgcolor: getLEDColor(i),
                                    border: on ? '1px solid' : 'none',
                                    borderColor: on ? (state.flashEligible ? '#dc2626' : '#6b7280') : 'transparent',
                                    boxShadow: on && state.flashEligible ? '0 0 3px rgba(239, 68, 68, 0.5)' : 'none',
                                    animation: state.flashEligible && on ? 'flash 0.5s infinite' : 'none',
                                    '@keyframes flash': {
                                        '0%, 100%': { opacity: 1 },
                                        '50%': { opacity: 0.4 }
                                    }
                                }}
                            />
                        ))}
                    </Box>

                    {/* ✅ NUEVO: Indicador de dirección de curva */}
                    {turnDirection !== 'recto' && Math.abs(lateralAccel) > 0.5 && (
                        <Box sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.3,
                            opacity: 0.7
                        }}>
                            <Typography sx={{
                                fontSize: '8px',
                                lineHeight: 1,
                                color: 'text.secondary',
                                fontWeight: 600
                            }}>
                                {turnDirection === 'derecha' ? '→' :
                                    turnDirection === 'izquierda' ? '←' :
                                        turnDirection === 'frontal' ? '↑' : ''}
                            </Typography>
                        </Box>
                    )}
                </Box>

                {/* Porcentaje mini */}
                <Typography
                    sx={{
                        fontSize: '13px',
                        fontWeight: 700,
                        color: state.zone === 'CRITICAL' ? 'error.main' :
                            state.zone === 'DANGER' ? 'warning.dark' :
                                state.zone === 'WARNING' ? 'warning.main' : 'success.main',
                        lineHeight: 1
                    }}
                >
                    {state.remainingStabilityPercent !== null ? `${state.remainingStabilityPercent}%` : 'N/A'}
                </Typography>

                {/* Botón mute mini con Tooltip */}
                <Tooltip title={muted ? 'Activar pitidos' : 'Silenciar pitidos'} arrow>
                    <IconButton
                        size="small"
                        onClick={onMute}
                        sx={{
                            padding: '2px',
                            minWidth: 0,
                            bgcolor: muted ? '#fee2e2' : '#d1fae5',
                            '&:hover': {
                                bgcolor: muted ? '#fecaca' : '#a7f3d0'
                            }
                        }}
                    >
                        {muted ?
                            <VolumeOffIcon sx={{ fontSize: '14px', color: '#ef4444' }} /> :
                            <VolumeUpIcon sx={{ fontSize: '14px', color: '#10b981' }} />
                        }
                    </IconButton>
                </Tooltip>
            </Box>
        </Box>
    );
}, (prevProps, nextProps) => {
    // Solo re-renderizar si cambian props relevantes
    return (
        prevProps.state === nextProps.state &&
        prevProps.isPlaying === nextProps.isPlaying &&
        prevProps.enabled === nextProps.enabled &&
        prevProps.muted === nextProps.muted &&
        prevProps.hasStabilityEvent === nextProps.hasStabilityEvent
    );
});
StabilometreHUD.displayName = 'StabilometreHUD';
