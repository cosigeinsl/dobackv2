/**
 * StabilityHUD3D - Visualización 3D de Inclinación del Vehículo
 * 
 * Muestra un vehículo 3D renderizado con CSS transforms que refleja:
 * - Roll (inclinación lateral) en curvas
 * - Pitch (inclinación frontal) en frenadas/aceleraciones
 * - Yaw (dirección) del vehículo
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import React, { useEffect, useState, useRef } from 'react';
import { Box, Typography, Chip, Paper, Tooltip, LinearProgress } from '@mui/material';
import {
    Speed as SpeedIcon,
    TrendingUp as AccelIcon,
    RotateLeft as RollIcon,
    SwapVert as PitchIcon,
    Warning as WarningIcon
} from '@mui/icons-material';

interface StabilityHUD3DProps {
    /** Inclinación lateral en grados (positivo = derecha, negativo = izquierda) */
    roll?: number;
    /** Inclinación frontal en grados (positivo = subida, negativo = bajada) */
    pitch?: number;
    /** Dirección del vehículo en grados (0-360) */
    yaw?: number;
    /** Velocidad actual en km/h */
    speed?: number;
    /** Aceleración/deceleración en g */
    acceleration?: number;
    /** Si está en un evento crítico */
    isCritical?: boolean;
    /** Tamaño del componente: small, medium, large */
    size?: 'small' | 'medium' | 'large';
    /** Nombre del vehículo */
    vehicleName?: string;
    /** Mostrar valores numéricos */
    showValues?: boolean;
    /** Modo compacto (sin etiquetas) */
    compact?: boolean;
}

// Configuración de tamaños
const sizeConfig = {
    small: { width: 150, height: 100, vehicleScale: 0.6 },
    medium: { width: 220, height: 150, vehicleScale: 0.8 },
    large: { width: 320, height: 220, vehicleScale: 1 }
};

// Colores según gravedad de inclinación
const getRollColor = (roll: number): string => {
    const absRoll = Math.abs(roll);
    if (absRoll < 5) return '#22c55e';  // Verde - normal
    if (absRoll < 15) return '#f59e0b'; // Amarillo - advertencia
    if (absRoll < 25) return '#ef4444'; // Rojo - peligroso
    return '#dc2626'; // Rojo oscuro - crítico
};

const getPitchColor = (pitch: number): string => {
    const absPitch = Math.abs(pitch);
    if (absPitch < 10) return '#22c55e';
    if (absPitch < 20) return '#f59e0b';
    return '#ef4444';
};

export const StabilityHUD3D: React.FC<StabilityHUD3DProps> = ({
    roll = 0,
    pitch = 0,
    yaw = 0,
    speed = 0,
    acceleration = 0,
    isCritical = false,
    size = 'medium',
    vehicleName = 'Vehículo',
    showValues = true,
    compact = false
}) => {
    const config = sizeConfig[size];
    const [animatedRoll, setAnimatedRoll] = useState(0);
    const [animatedPitch, setAnimatedPitch] = useState(0);
    const [animatedYaw, setAnimatedYaw] = useState(0);
    const animationRef = useRef<number>();

    // Normalizar yaw para transición suave (evitar saltos de 360° a 0°)
    const normalizeYaw = (current: number, target: number): number => {
        let diff = target - current;
        // Normalizar diferencia a rango -180 a 180
        if (diff > 180) diff -= 360;
        if (diff < -180) diff += 360;
        return current + diff;
    };

    // Animación suave de los valores
    useEffect(() => {
        const animate = () => {
            setAnimatedRoll(prev => prev + (roll - prev) * 0.15);
            setAnimatedPitch(prev => prev + (pitch - prev) * 0.15);
            // Yaw con normalización para evitar saltos
            setAnimatedYaw(prev => {
                const normalized = normalizeYaw(prev, yaw);
                return normalized + (yaw - normalized) * 0.1;
            });
            animationRef.current = requestAnimationFrame(animate);
        };
        animationRef.current = requestAnimationFrame(animate);
        return () => {
            if (animationRef.current) cancelAnimationFrame(animationRef.current);
        };
    }, [roll, pitch, yaw]);

    const rollColor = getRollColor(animatedRoll);
    const pitchColor = getPitchColor(animatedPitch);

    // Determinar si hay advertencia
    const hasWarning = Math.abs(roll) > 15 || Math.abs(pitch) > 15 || isCritical;

    return (
        <Paper
            elevation={3}
            sx={{
                width: config.width,
                bgcolor: 'background.paper',
                borderRadius: 2,
                overflow: 'hidden',
                border: hasWarning ? '2px solid #ef4444' : '1px solid',
                borderColor: hasWarning ? '#ef4444' : 'divider',
                animation: isCritical ? 'pulse 1s infinite' : 'none',
                '@keyframes pulse': {
                    '0%, 100%': { boxShadow: '0 0 0 0 rgba(239, 68, 68, 0.4)' },
                    '50%': { boxShadow: '0 0 20px 5px rgba(239, 68, 68, 0.4)' }
                }
            }}
        >
            {/* Header */}
            {!compact && (
                <Box sx={{ 
                    p: 1, 
                    bgcolor: hasWarning ? '#ef444415' : '#f5f7fa',
                    borderBottom: '1px solid',
                    borderColor: 'divider',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                }}>
                    <Typography variant="caption" fontWeight="bold" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        {hasWarning && <WarningIcon sx={{ fontSize: 14, color: '#ef4444' }} />}
                        {vehicleName}
                    </Typography>
                    {speed > 0 && (
                        <Chip
                            icon={<SpeedIcon sx={{ fontSize: 14 }} />}
                            label={`${speed.toFixed(0)} km/h`}
                            size="small"
                            sx={{ height: 20, '& .MuiChip-label': { px: 1, fontSize: '0.7rem' } }}
                        />
                    )}
                </Box>
            )}

            {/* Visualización 3D */}
            <Box
                sx={{
                    height: config.height,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    bgcolor: '#1a1a2e',
                    perspective: '500px',
                    position: 'relative',
                    overflow: 'hidden'
                }}
            >
                {/* Cuadrícula de fondo */}
                <Box sx={{
                    position: 'absolute',
                    inset: 0,
                    background: `
                        linear-gradient(rgba(100,100,150,0.1) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(100,100,150,0.1) 1px, transparent 1px)
                    `,
                    backgroundSize: '20px 20px',
                    transform: `rotateX(${-animatedPitch * 0.5}deg)`,
                    transformOrigin: 'center center'
                }} />

                {/* Horizonte artificial */}
                <Box sx={{
                    position: 'absolute',
                    width: '200%',
                    height: '1px',
                    bgcolor: rollColor,
                    boxShadow: `0 0 10px ${rollColor}`,
                    transform: `rotate(${-animatedRoll}deg)`,
                    transformOrigin: 'center center',
                    transition: 'background-color 0.3s'
                }} />

                {/* Vehículo 3D */}
                <Box
                    sx={{
                        transform: `
                            rotateX(${-animatedPitch}deg) 
                            rotateZ(${-animatedRoll}deg)
                            rotateY(${animatedYaw}deg)
                            scale(${config.vehicleScale})
                        `,
                        transformStyle: 'preserve-3d',
                        transition: 'transform 0.1s ease-out',
                        position: 'relative',
                        width: 80,
                        height: 40
                    }}
                >
                    {/* Cuerpo del vehículo - Vista superior */}
                    <Box sx={{
                        position: 'absolute',
                        width: 80,
                        height: 40,
                        bgcolor: '#ff6b35',
                        borderRadius: '6px 6px 4px 4px',
                        boxShadow: '0 0 15px rgba(255, 107, 53, 0.5)',
                        border: '2px solid rgba(255,255,255,0.3)'
                    }}>
                        {/* Cabina */}
                        <Box sx={{
                            position: 'absolute',
                            top: 5,
                            left: 10,
                            right: 10,
                            height: 12,
                            bgcolor: 'rgba(0,0,0,0.3)',
                            borderRadius: 1
                        }} />
                        {/* Luces delanteras */}
                        <Box sx={{
                            position: 'absolute',
                            top: 2,
                            left: 5,
                            width: 8,
                            height: 4,
                            bgcolor: '#ffcc00',
                            borderRadius: 1,
                            boxShadow: '0 0 5px #ffcc00'
                        }} />
                        <Box sx={{
                            position: 'absolute',
                            top: 2,
                            right: 5,
                            width: 8,
                            height: 4,
                            bgcolor: '#ffcc00',
                            borderRadius: 1,
                            boxShadow: '0 0 5px #ffcc00'
                        }} />
                        {/* Ruedas */}
                        {[0, 1, 2, 3].map((i) => (
                            <Box
                                key={i}
                                sx={{
                                    position: 'absolute',
                                    width: 12,
                                    height: 6,
                                    bgcolor: '#333',
                                    borderRadius: 2,
                                    top: i < 2 ? -3 : undefined,
                                    bottom: i >= 2 ? -3 : undefined,
                                    left: i % 2 === 0 ? 8 : undefined,
                                    right: i % 2 === 1 ? 8 : undefined
                                }}
                            />
                        ))}
                    </Box>
                </Box>

                {/* Indicador de dirección (brújula) */}
                <Box sx={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    bgcolor: 'rgba(0,0,0,0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid rgba(255,255,255,0.2)'
                }}>
                    <Box sx={{
                        width: 0,
                        height: 0,
                        borderLeft: '4px solid transparent',
                        borderRight: '4px solid transparent',
                        borderBottom: '10px solid #ff6b35',
                        transform: `rotate(${yaw}deg)`,
                        transformOrigin: 'center 60%'
                    }} />
                </Box>

                {/* Valores numéricos superpuestos */}
                {showValues && (
                    <Box sx={{
                        position: 'absolute',
                        bottom: 8,
                        left: 8,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 0.5
                    }}>
                        <Typography
                            variant="caption"
                            sx={{
                                color: rollColor,
                                fontWeight: 'bold',
                                fontSize: '0.65rem',
                                fontFamily: 'monospace',
                                textShadow: '0 0 5px rgba(0,0,0,0.8)'
                            }}
                        >
                            ROLL: {animatedRoll.toFixed(1)}°
                        </Typography>
                        <Typography
                            variant="caption"
                            sx={{
                                color: pitchColor,
                                fontWeight: 'bold',
                                fontSize: '0.65rem',
                                fontFamily: 'monospace',
                                textShadow: '0 0 5px rgba(0,0,0,0.8)'
                            }}
                        >
                            PITCH: {animatedPitch.toFixed(1)}°
                        </Typography>
                        <Typography
                            variant="caption"
                            sx={{
                                color: '#3b82f6',
                                fontWeight: 'bold',
                                fontSize: '0.65rem',
                                fontFamily: 'monospace',
                                textShadow: '0 0 5px rgba(0,0,0,0.8)'
                            }}
                        >
                            YAW: {animatedYaw.toFixed(1)}°
                        </Typography>
                    </Box>
                )}
            </Box>

            {/* Barras de inclinación */}
            {showValues && !compact && (
                <Box sx={{ p: 1, bgcolor: '#f5f7fa' }}>
                    {/* Roll bar */}
                    <Box sx={{ mb: 1 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                <RollIcon sx={{ fontSize: 12 }} />
                                Inclinación lateral
                            </Typography>
                            <Typography variant="caption" fontWeight="bold" sx={{ color: rollColor }}>
                                {animatedRoll > 0 ? '+' : ''}{animatedRoll.toFixed(1)}°
                            </Typography>
                        </Box>
                        <Box sx={{ position: 'relative', height: 8, bgcolor: '#e0e0e0', borderRadius: 1 }}>
                            <Box sx={{
                                position: 'absolute',
                                left: '50%',
                                width: 2,
                                height: '100%',
                                bgcolor: '#999'
                            }} />
                            <Box sx={{
                                position: 'absolute',
                                left: '50%',
                                top: 0,
                                height: '100%',
                                width: `${Math.min(Math.abs(animatedRoll), 30) / 30 * 50}%`,
                                bgcolor: rollColor,
                                borderRadius: 1,
                                transform: animatedRoll < 0 ? 'translateX(-100%)' : 'none',
                                transition: 'width 0.1s, background-color 0.3s'
                            }} />
                        </Box>
                    </Box>

                    {/* Pitch bar */}
                    <Box>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                            <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                <PitchIcon sx={{ fontSize: 12 }} />
                                Inclinación frontal
                            </Typography>
                            <Typography variant="caption" fontWeight="bold" sx={{ color: pitchColor }}>
                                {animatedPitch > 0 ? '+' : ''}{animatedPitch.toFixed(1)}°
                            </Typography>
                        </Box>
                        <Box sx={{ position: 'relative', height: 8, bgcolor: '#e0e0e0', borderRadius: 1 }}>
                            <Box sx={{
                                position: 'absolute',
                                left: '50%',
                                width: 2,
                                height: '100%',
                                bgcolor: '#999'
                            }} />
                            <Box sx={{
                                position: 'absolute',
                                left: '50%',
                                top: 0,
                                height: '100%',
                                width: `${Math.min(Math.abs(animatedPitch), 30) / 30 * 50}%`,
                                bgcolor: pitchColor,
                                borderRadius: 1,
                                transform: animatedPitch < 0 ? 'translateX(-100%)' : 'none',
                                transition: 'width 0.1s, background-color 0.3s'
                            }} />
                        </Box>
                    </Box>
                </Box>
            )}
        </Paper>
    );
};

export default StabilityHUD3D;
