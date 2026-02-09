/**
 * StabilityHUD3D - Visualización tipo cockpit: inclinación del vehículo y dirección
 *
 * - Coche 3D: solo inclinación (roll/pitch)
 * - Rosa de rumbo: dirección de la marcha (yaw)
 *
 * @version 2.0
 * @date 2026-02-06
 */

import CompassIcon from '@mui/icons-material/Navigation';
import RollIcon from '@mui/icons-material/RotateLeft';
import SpeedIcon from '@mui/icons-material/Speed';
import PitchIcon from '@mui/icons-material/SwapVert';
import WarningIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import React, { useEffect, useRef, useState } from 'react';

interface StabilityHUD3DProps {
    roll?: number;
    pitch?: number;
    yaw?: number;
    speed?: number;
    acceleration?: number;
    isCritical?: boolean;
    size?: 'small' | 'medium' | 'large';
    vehicleName?: string;
    showValues?: boolean;
    compact?: boolean;
}

const sizeConfig = {
    small: { width: 180, height: 115, vehicleScale: 0.6, compassSize: 36 },
    medium: { width: 260, height: 165, vehicleScale: 0.85, compassSize: 48 },
    large: { width: 340, height: 220, vehicleScale: 1.1, compassSize: 56 }
};

const getRollColor = (roll: number): string => {
    const absRoll = Math.abs(roll);
    if (absRoll < 5) return '#34d399';
    if (absRoll < 15) return '#fbbf24';
    if (absRoll < 25) return '#f87171';
    return '#dc2626';
};

const getPitchColor = (pitch: number): string => {
    const absPitch = Math.abs(pitch);
    if (absPitch < 10) return '#34d399';
    if (absPitch < 20) return '#fbbf24';
    return '#f87171';
};


export const StabilityHUD3D: React.FC<StabilityHUD3DProps> = ({
    roll = 0,
    pitch = 0,
    yaw = 0,
    speed = 0,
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

    const normalizeYaw = (current: number, target: number): number => {
        let diff = target - current;
        if (diff > 180) diff -= 360;
        if (diff < -180) diff += 360;
        return current + diff;
    };

    useEffect(() => {
        const animate = () => {
            setAnimatedRoll(prev => prev + (roll - prev) * 0.12);
            setAnimatedPitch(prev => prev + (pitch - prev) * 0.12);
            setAnimatedYaw(prev => {
                const n = normalizeYaw(prev, yaw);
                return n + (yaw - n) * 0.08;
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
    const hasWarning = Math.abs(roll) > 15 || Math.abs(pitch) > 15 || isCritical;

    return (
        <Paper
            elevation={0}
            sx={{
                width: config.width,
                overflow: 'hidden',
                borderRadius: 3,
                border: '1px solid',
                borderColor: hasWarning ? 'rgba(248,113,113,0.6)' : 'rgba(148,163,184,0.25)',
                background: 'linear-gradient(165deg, rgba(30,41,59,0.97) 0%, rgba(15,23,42,0.98) 100%)',
                backdropFilter: 'blur(14px)',
                boxShadow: hasWarning
                    ? '0 8px 32px rgba(239,68,68,0.18), inset 0 1px 0 rgba(255,255,255,0.06)'
                    : '0 8px 32px rgba(0,0,0,0.2), inset 0 1px 0 rgba(255,255,255,0.08)',
                animation: isCritical ? 'hudPulse 1.2s ease-in-out infinite' : 'none',
                '@keyframes hudPulse': {
                    '0%, 100%': { boxShadow: '0 8px 32px rgba(0,0,0,0.2), 0 0 0 1px rgba(248,113,113,0.3)' },
                    '50%': { boxShadow: '0 8px 32px rgba(248,113,113,0.25), 0 0 24px 2px rgba(248,113,113,0.2)' }
                }
            }}
        >
            {/* Header */}
            {!compact && (
                <Box
                    sx={{
                        px: 1.5,
                        py: 1,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        background: 'linear-gradient(180deg, rgba(255,255,255,0.06) 0%, transparent 100%)',
                        borderBottom: '1px solid rgba(255,255,255,0.06)'
                    }}
                >
                    <Typography
                        variant="caption"
                        sx={{
                            fontWeight: 700,
                            color: 'rgba(255,255,255,0.95)',
                            letterSpacing: '0.04em',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 0.75
                        }}
                    >
                        {hasWarning && <WarningIcon sx={{ fontSize: 18, color: '#f87171' }} />}
                        {vehicleName}
                    </Typography>
                    {speed > 0 && (
                        <Chip
                            icon={<SpeedIcon sx={{ fontSize: 16, color: '#38bdf8' }} />}
                            label={`${speed.toFixed(0)} km/h`}
                            size="small"
                            sx={{
                                height: 26,
                                fontWeight: 700,
                                bgcolor: 'rgba(56,189,248,0.15)',
                                color: '#7dd3fc',
                                border: '1px solid rgba(56,189,248,0.35)',
                                '& .MuiChip-label': { px: 1.25, fontSize: '0.75rem' }
                            }}
                        />
                    )}
                </Box>
            )}

            {/* Viewport 3D */}
            <Box
                sx={{
                    height: config.height,
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'radial-gradient(ellipse 80% 70% at 50% 50%, rgba(30,58,95,0.35) 0%, transparent 55%), linear-gradient(180deg, #0f172a 0%, #1e293b 45%, #0f172a 100%)',
                    overflow: 'hidden'
                }}
            >
                {/* Grid */}
                <Box
                    sx={{
                        position: 'absolute',
                        inset: 0,
                        backgroundImage: `
                            linear-gradient(rgba(56,189,248,0.04) 1px, transparent 1px),
                            linear-gradient(90deg, rgba(56,189,248,0.04) 1px, transparent 1px)
                        `,
                        backgroundSize: '16px 16px',
                        transform: `rotateX(${-animatedPitch * 0.4}deg)`,
                        transformOrigin: 'center center'
                    }}
                />

                {/* Horizon */}
                <Box
                    sx={{
                        position: 'absolute',
                        left: '50%',
                        top: '50%',
                        width: '180%',
                        height: 4,
                        marginLeft: '-90%',
                        marginTop: -2,
                        borderRadius: 2,
                        background: `linear-gradient(90deg, transparent 0%, ${rollColor} 20%, ${rollColor} 80%, transparent 100%)`,
                        boxShadow: `0 0 20px ${rollColor}, 0 0 8px ${rollColor}`,
                        transform: `rotate(${-animatedRoll}deg)`,
                        transformOrigin: 'center center',
                        transition: 'box-shadow 0.25s, background 0.25s'
                    }}
                />

                {/* Vehicle */}
                <Box
                    sx={{
                        transform: `
                            rotateX(${-animatedPitch}deg)
                            rotateZ(${-animatedRoll}deg)
                            scale(${config.vehicleScale})
                        `,
                        transformStyle: 'preserve-3d',
                        transition: 'transform 0.08s ease-out',
                        position: 'relative',
                        width: 92,
                        height: 46,
                        filter: hasWarning ? 'drop-shadow(0 0 8px rgba(248,113,113,0.4))' : 'none'
                    }}
                >
                    <Box sx={{ position: 'absolute', left: 6, right: 6, bottom: 0, height: 16, bgcolor: '#334155', borderRadius: '6px 6px 8px 8px', boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.5), 0 3px 10px rgba(0,0,0,0.35)', border: '1px solid rgba(255,255,255,0.06)' }} />
                    <Box sx={{ position: 'absolute', left: 8, right: 8, bottom: 14, height: 20, bgcolor: '#ea580c', borderRadius: '8px 8px 6px 6px', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.2), 0 6px 16px rgba(234,88,12,0.45)', border: '1px solid rgba(255,255,255,0.12)' }} />
                    <Box sx={{ position: 'absolute', left: 22, right: 22, bottom: 30, height: 14, bgcolor: '#c2410c', borderRadius: 6, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12), 0 3px 8px rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.08)' }} />
                    <Box sx={{ position: 'absolute', top: 2, left: 10, width: 12, height: 6, bgcolor: '#fde047', borderRadius: 1, boxShadow: '0 0 10px #fde047, inset 0 0 6px rgba(255,255,255,0.6)' }} />
                    <Box sx={{ position: 'absolute', top: 2, right: 10, width: 12, height: 6, bgcolor: '#fde047', borderRadius: 1, boxShadow: '0 0 10px #fde047, inset 0 0 6px rgba(255,255,255,0.6)' }} />
                    {[0, 1, 2, 3].map(i => (
                        <Box
                            key={i}
                            sx={{
                                position: 'absolute',
                                width: 16,
                                height: 8,
                                bgcolor: '#1e293b',
                                borderRadius: 2,
                                boxShadow: 'inset 0 1px 3px rgba(255,255,255,0.08), 0 2px 4px rgba(0,0,0,0.4)',
                                border: '1px solid rgba(255,255,255,0.06)',
                                top: i < 2 ? -1 : undefined,
                                bottom: i >= 2 ? -1 : undefined,
                                left: i % 2 === 0 ? 6 : undefined,
                                right: i % 2 === 1 ? 6 : undefined
                            }}
                        />
                    ))}
                </Box>

                {/* Compass */}
                <Box
                    sx={{
                        position: 'absolute',
                        top: 10,
                        right: 10,
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 0.5
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <CompassIcon sx={{ fontSize: 14, color: 'rgba(255,255,255,0.8)' }} />
                        <Typography sx={{ fontSize: '0.6rem', color: 'rgba(255,255,255,0.9)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                            Dirección
                        </Typography>
                    </Box>
                    <Box
                        sx={{
                            width: config.compassSize,
                            height: config.compassSize,
                            borderRadius: '50%',
                            background: 'radial-gradient(circle at 50% 50%, rgba(15,23,42,0.95) 0%, rgba(30,41,59,0.9) 100%)',
                            border: '2px solid rgba(56,189,248,0.4)',
                            boxShadow: 'inset 0 0 20px rgba(0,0,0,0.5), 0 4px 16px rgba(0,0,0,0.3)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            position: 'relative'
                        }}
                    >
                        <Typography sx={{ position: 'absolute', top: 3, left: '50%', transform: 'translateX(-50%)', fontSize: '0.75rem', fontWeight: 800, color: '#fde047' }}>N</Typography>
                        <Typography sx={{ position: 'absolute', bottom: 3, left: '50%', transform: 'translateX(-50%)', fontSize: '0.6rem', fontWeight: 700, color: 'rgba(255,255,255,0.7)' }}>S</Typography>
                        <Typography sx={{ position: 'absolute', right: 3, top: '50%', transform: 'translateY(-50%)', fontSize: '0.6rem', fontWeight: 700, color: 'rgba(255,255,255,0.7)' }}>E</Typography>
                        <Typography sx={{ position: 'absolute', left: 3, top: '50%', transform: 'translateY(-50%)', fontSize: '0.6rem', fontWeight: 700, color: 'rgba(255,255,255,0.7)' }}>O</Typography>
                        {/* Tick marks */}
                        {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => (
                            <Box
                                key={deg}
                                sx={{
                                    position: 'absolute',
                                    width: deg % 90 === 0 ? 2 : 1,
                                    height: deg % 90 === 0 ? 6 : 4,
                                    bgcolor: deg % 90 === 0 ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.25)',
                                    borderRadius: 0.5,
                                    left: '50%',
                                    top: 4,
                                    transformOrigin: '50% 100%',
                                    transform: `translateX(-50%) rotate(${deg}deg)`
                                }}
                            />
                        ))}
                        <Box
                            sx={{
                                position: 'absolute',
                                width: 0,
                                height: 0,
                                borderLeft: `${config.compassSize * 0.2}px solid transparent`,
                                borderRight: `${config.compassSize * 0.2}px solid transparent`,
                                borderBottom: `${config.compassSize * 0.38}px solid #38bdf8`,
                                filter: 'drop-shadow(0 0 8px rgba(56,189,248,0.9))',
                                transform: `rotate(${yaw}deg)`,
                                transformOrigin: 'center 82%',
                                transition: 'transform 0.12s ease-out'
                            }}
                        />
                    </Box>
                    <Typography sx={{ fontSize: '0.7rem', color: '#7dd3fc', fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.05em' }}>
                        {Math.round(animatedYaw)}°
                    </Typography>
                </Box>

                {/* Metrics strip */}
                {showValues && (
                    <Box
                        sx={{
                            position: 'absolute',
                            bottom: 10,
                            left: 10,
                            right: 10,
                            display: 'flex',
                            gap: 0.5,
                            px: 1.25,
                            py: 1,
                            borderRadius: 2,
                            background: 'linear-gradient(180deg, rgba(0,0,0,0.5) 0%, rgba(0,0,0,0.65) 100%)',
                            border: '1px solid rgba(255,255,255,0.08)',
                            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05)'
                        }}
                    >
                        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.25, py: 0.25 }}>
                            <RollIcon sx={{ fontSize: 14, color: rollColor, opacity: 0.9 }} />
                            <Typography sx={{ color: rollColor, fontWeight: 800, fontSize: '0.8rem', fontFamily: 'monospace', letterSpacing: '0.04em' }}>
                                {animatedRoll >= 0 ? '+' : ''}{animatedRoll.toFixed(1)}°
                            </Typography>
                            <Typography sx={{ fontSize: '0.5rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Lateral</Typography>
                        </Box>
                        <Box sx={{ width: 1, bgcolor: 'rgba(255,255,255,0.12)', borderRadius: 1 }} />
                        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.25, py: 0.25 }}>
                            <PitchIcon sx={{ fontSize: 14, color: pitchColor, opacity: 0.9 }} />
                            <Typography sx={{ color: pitchColor, fontWeight: 800, fontSize: '0.8rem', fontFamily: 'monospace', letterSpacing: '0.04em' }}>
                                {animatedPitch >= 0 ? '+' : ''}{animatedPitch.toFixed(1)}°
                            </Typography>
                            <Typography sx={{ fontSize: '0.5rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Frontal</Typography>
                        </Box>
                        <Box sx={{ width: 1, bgcolor: 'rgba(255,255,255,0.12)', borderRadius: 1 }} />
                        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.25, py: 0.25 }}>
                            <CompassIcon sx={{ fontSize: 14, color: '#7dd3fc', opacity: 0.9 }} />
                            <Typography sx={{ color: '#7dd3fc', fontWeight: 800, fontSize: '0.8rem', fontFamily: 'monospace', letterSpacing: '0.04em' }}>
                                {Math.round(animatedYaw)}°
                            </Typography>
                            <Typography sx={{ fontSize: '0.5rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Rumbo</Typography>
                        </Box>
                    </Box>
                )}
            </Box>

            {/* Gauges */}
            {showValues && !compact && (
                <Box
                    sx={{
                        p: 1.5,
                        borderTop: '1px solid rgba(255,255,255,0.06)',
                        background: 'linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.25) 100%)'
                    }}
                >
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                        {[
                            { label: 'Inclinación lateral', value: animatedRoll, color: rollColor, Icon: RollIcon },
                            { label: 'Inclinación frontal', value: animatedPitch, color: pitchColor, Icon: PitchIcon }
                        ].map(({ label, value, color, Icon }) => (
                            <Box key={label}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                                    <Typography sx={{ fontSize: '0.65rem', color: 'rgba(255,255,255,0.7)', display: 'flex', alignItems: 'center', gap: 0.5, fontWeight: 600 }}>
                                        <Icon sx={{ fontSize: 12, color }} />
                                        {label}
                                    </Typography>
                                    <Typography sx={{ fontSize: '0.75rem', fontWeight: 800, color, fontFamily: 'monospace' }}>
                                        {value >= 0 ? '+' : ''}{value.toFixed(1)}°
                                    </Typography>
                                </Box>
                                <Box sx={{ position: 'relative', height: 8, borderRadius: 1, bgcolor: 'rgba(0,0,0,0.4)', overflow: 'hidden' }}>
                                    <Box sx={{ position: 'absolute', left: '50%', width: 1, height: '100%', bgcolor: 'rgba(255,255,255,0.2)', transform: 'translateX(-50%)' }} />
                                    <Box
                                        sx={{
                                            position: 'absolute',
                                            left: value <= 0 ? '50%' : undefined,
                                            right: value > 0 ? '50%' : undefined,
                                            top: 0,
                                            height: '100%',
                                            width: `${Math.min(Math.abs(value), 30) / 30 * 50}%`,
                                            bgcolor: color,
                                            borderRadius: 1,
                                            transform: value < 0 ? 'translateX(-100%)' : 'none',
                                            transition: 'width 0.1s, background-color 0.2s',
                                            boxShadow: `0 0 12px ${color}40`
                                        }}
                                    />
                                </Box>
                            </Box>
                        ))}
                    </Box>
                </Box>
            )}
        </Paper>
    );
};

export default StabilityHUD3D;
