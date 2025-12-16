/**
 * ⏱️ TimelineControls - Controles de reproducción del timeline
 * 
 * Play/Pause, velocidad, modo de reproducción, auto-pausa y modo highlights.
 * 
 * @version 1.0
 * @date 2025-12-15
 */

import {
    FastForward,
    Pause,
    PlayArrow,
    SkipNext,
    SkipPrevious,
    SlowMotionVideo
} from '@mui/icons-material';
import {
    Box,
    Button,
    ButtonGroup,
    Chip,
    FormControl,
    IconButton,
    MenuItem,
    Select,
    Switch,
    Tooltip,
    Typography
} from '@mui/material';
import React from 'react';

interface TimelineControlsProps {
    isPlaying: boolean;
    playSpeed: number;
    playMode: 'points' | 'time';
    pauseOnEvents: boolean;
    highlightMode: boolean;
    onPlayPause: () => void;
    onStepBack: () => void;
    onStepForward: () => void;
    onSpeedChange: (speed: number) => void;
    onModeChange: (mode: 'points' | 'time') => void;
    onPauseOnEventsChange: (enabled: boolean) => void;
    onHighlightModeChange: (enabled: boolean) => void;
}

const SPEED_OPTIONS = [0.5, 1, 2, 5, 10, 30];

export const TimelineControls: React.FC<TimelineControlsProps> = ({
    isPlaying,
    playSpeed,
    playMode,
    pauseOnEvents,
    highlightMode,
    onPlayPause,
    onStepBack,
    onStepForward,
    onSpeedChange,
    onModeChange,
    onPauseOnEventsChange,
    onHighlightModeChange
}) => {
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'nowrap', p: 1, bgcolor: 'grey.50', borderRadius: 2, overflowX: 'auto' }}>
            {/* Play/Pause y Step */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Tooltip title="Anterior">
                    <IconButton onClick={onStepBack} size="small">
                        <SkipPrevious />
                    </IconButton>
                </Tooltip>

                <Tooltip title={isPlaying ? 'Pausar' : 'Reproducir'}>
                    <IconButton onClick={onPlayPause} color="primary" size="large">
                        {isPlaying ? <Pause /> : <PlayArrow />}
                    </IconButton>
                </Tooltip>

                <Tooltip title="Siguiente">
                    <IconButton onClick={onStepForward} size="small">
                        <SkipNext />
                    </IconButton>
                </Tooltip>
            </Box>

            {/* Velocidad */}
            <FormControl size="small" sx={{ minWidth: 80 }}>
                <Select
                    value={playSpeed}
                    onChange={(e) => onSpeedChange(Number(e.target.value))}
                    startAdornment={playSpeed < 1 ? <SlowMotionVideo sx={{ mr: 1, fontSize: 18 }} /> : <FastForward sx={{ mr: 1, fontSize: 18 }} />}
                >
                    {SPEED_OPTIONS.map(speed => (
                        <MenuItem key={speed} value={speed}>
                            {speed}x
                        </MenuItem>
                    ))}
                </Select>
            </FormControl>

            {/* Modo de reproducción */}
            <ButtonGroup size="small" variant="outlined">
                <Button
                    variant={playMode === 'points' ? 'contained' : 'outlined'}
                    onClick={() => onModeChange('points')}
                >
                    Por puntos
                </Button>
                <Button
                    variant={playMode === 'time' ? 'contained' : 'outlined'}
                    onClick={() => onModeChange('time')}
                >
                    Tiempo real
                </Button>
            </ButtonGroup>

            {/* Toggles */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Switch
                        checked={pauseOnEvents}
                        onChange={(e) => onPauseOnEventsChange(e.target.checked)}
                        size="small"
                    />
                    <Typography variant="caption">Pausar en eventos</Typography>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Switch
                        checked={highlightMode}
                        onChange={(e) => onHighlightModeChange(e.target.checked)}
                        size="small"
                    />
                    <Typography variant="caption">Solo eventos</Typography>
                </Box>
            </Box>

            {/* Estado actual */}
            <Chip
                label={isPlaying ? `Reproduciendo ${playSpeed}x` : 'Pausado'}
                color={isPlaying ? 'primary' : 'default'}
                size="small"
            />
        </Box>
    );
};

