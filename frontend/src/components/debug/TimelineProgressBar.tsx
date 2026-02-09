/**
 * ⏰ TimelineProgressBar - Reloj y barra de progreso del timeline
 * 
 * Muestra hora actual, duración total y porcentaje de progreso del día.
 * 
 * @version 1.0
 * @date 2025-01-08
 */

import ClockIcon from '@mui/icons-material/AccessTime';
import Box from '@mui/material/Box';
import LinearProgress from '@mui/material/LinearProgress';
import Typography from '@mui/material/Typography';
import React, { useMemo } from 'react';

interface TimelineProgressBarProps {
    currentTimestamp: string;
    startTimestamp: string;
    endTimestamp: string;
    currentIdx: number;
    totalPoints: number;
}

export const TimelineProgressBar: React.FC<TimelineProgressBarProps> = ({
    currentTimestamp,
    startTimestamp,
    endTimestamp,
    currentIdx,
    totalPoints
}) => {
    // Calcular progreso
    const progress = useMemo(() => {
        if (totalPoints === 0) return 0;
        return (currentIdx / (totalPoints - 1)) * 100;
    }, [currentIdx, totalPoints]);

    // Formatear tiempos
    const formatTime = (timestamp: string) => {
        try {
            const date = new Date(timestamp);
            return date.toLocaleTimeString('es-ES', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit'
            });
        } catch {
            return '--:--:--';
        }
    };

    const currentTime = formatTime(currentTimestamp);
    const startTime = formatTime(startTimestamp);
    const endTime = formatTime(endTimestamp);

    // Calcular duración transcurrida y total
    const getDuration = () => {
        try {
            const current = new Date(currentTimestamp).getTime();
            const start = new Date(startTimestamp).getTime();
            const end = new Date(endTimestamp).getTime();

            const elapsed = current - start;
            const total = end - start;

            const formatDuration = (ms: number) => {
                const hours = Math.floor(ms / 3600000);
                const minutes = Math.floor((ms % 3600000) / 60000);
                const seconds = Math.floor((ms % 60000) / 1000);
                return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
            };

            return {
                elapsed: formatDuration(elapsed),
                total: formatDuration(total)
            };
        } catch {
            return { elapsed: '--:--:--', total: '--:--:--' };
        }
    };

    const duration = getDuration();

    return (
        <Box
            sx={{
                p: '4px 6px !important',
                mb: '2px !important',
                borderRadius: 1,
                bgcolor: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
                transition: 'all 0.2s ease'
            }}
        >
            {/* Hora actual + progreso en una línea */}
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: '2px' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.3 }}>
                    <ClockIcon sx={{ color: 'white', fontSize: '0.75rem' }} />
                    <Typography
                        variant="body2"
                        sx={{
                            color: 'white',
                            fontWeight: 700,
                            fontSize: '0.7rem',
                            fontFamily: 'monospace',
                            lineHeight: 1
                        }}
                    >
                        {currentTime}
                    </Typography>
                </Box>

                {/* Progreso porcentual */}
                <Typography
                    variant="caption"
                    sx={{
                        color: 'white',
                        fontWeight: 700,
                        fontSize: '0.65rem',
                        fontFamily: 'monospace',
                        lineHeight: 1
                    }}
                >
                    {progress.toFixed(0)}%
                </Typography>
            </Box>

            {/* Barra de progreso */}
            <LinearProgress
                variant="determinate"
                value={progress}
                sx={{
                    height: 3,
                    borderRadius: 2,
                    mb: '2px',
                    bgcolor: 'rgba(255,255,255,0.2)',
                    '& .MuiLinearProgress-bar': {
                        borderRadius: 2,
                        bgcolor: 'white'
                    }
                }}
            />

            {/* Duración en una línea compacta */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <Typography
                    variant="caption"
                    sx={{
                        color: 'rgba(255,255,255,0.9)',
                        fontSize: '0.55rem',
                        fontWeight: 500,
                        fontFamily: 'monospace',
                        lineHeight: 1
                    }}
                >
                    {duration.elapsed}/{duration.total}
                </Typography>
                <Typography
                    variant="caption"
                    sx={{
                        color: 'rgba(255,255,255,0.9)',
                        fontSize: '0.55rem',
                        fontWeight: 500,
                        fontFamily: 'monospace',
                        lineHeight: 1
                    }}
                >
                    {startTime}→{endTime}
                </Typography>
            </Box>
        </Box>
    );
};
