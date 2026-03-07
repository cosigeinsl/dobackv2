/**
 * ⏱️ TimelineControlsEnhanced - Controles de reproducción MEJORADOS del timeline
 * 
 * Versión mejorada con mejor espaciado, fuentes más grandes y mejor UX
 * 
 * @version 2.0
 * @date 2026-01-08
 */

import NextEventIcon from '@mui/icons-material/FastForward';
import Pause from '@mui/icons-material/Pause';
import PlayArrow from '@mui/icons-material/PlayArrow';
import SkipNext from '@mui/icons-material/SkipNext';
import SkipPrevious from '@mui/icons-material/SkipPrevious';
import WarningIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonGroup from '@mui/material/ButtonGroup';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import ToggleButton from '@mui/material/ToggleButton';
import React from 'react';
import '../../styles/timeline-visual-improvements.css';

interface TimelineControlsEnhancedProps {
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
    onJumpToNextEvent?: () => void;
}

const SPEED_OPTIONS = [0.5, 1, 2, 5, 10, 30];

export const TimelineControlsEnhanced: React.FC<TimelineControlsEnhancedProps> = ({
    isPlaying,
    playSpeed,
    playMode,
    pauseOnEvents,
    highlightMode: _highlightMode,
    onPlayPause,
    onStepBack,
    onStepForward,
    onSpeedChange,
    onModeChange,
    onPauseOnEventsChange,
    onHighlightModeChange: _onHighlightModeChange,
    onJumpToNextEvent
}) => {
    return (
        <Box
            sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 0.5,
                flexWrap: 'nowrap',
                p: 0.5,
                bgcolor: 'transparent'
            }}
        >
            {/* Play/Pause y Step ultra-mini */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.2 }}>
                <IconButton
                    onClick={onStepBack}
                    size="small"
                    aria-label="Retroceder un punto"
                    sx={{
                        width: '24px',
                        height: '24px',
                        minWidth: 0,
                        padding: 0,
                        bgcolor: '#f3f4f6',
                        '&:hover': { bgcolor: '#e5e7eb' }
                    }}
                >
                    <SkipPrevious sx={{ fontSize: '16px' }} />
                </IconButton>

                <IconButton
                    onClick={onPlayPause}
                    size="small"
                    aria-label={isPlaying ? 'Pausar reproducción' : 'Reproducir timeline'}
                    aria-pressed={isPlaying}
                    sx={{
                        width: '28px',
                        height: '28px',
                        minWidth: 0,
                        padding: 0,
                        bgcolor: 'primary.main',
                        color: 'white',
                        '&:hover': { bgcolor: 'primary.dark' }
                    }}
                >
                    {isPlaying ? <Pause sx={{ fontSize: '18px' }} /> : <PlayArrow sx={{ fontSize: '18px' }} />}
                </IconButton>

                <IconButton
                    onClick={onStepForward}
                    size="small"
                    aria-label="Avanzar un punto"
                    sx={{
                        width: '24px',
                        height: '24px',
                        minWidth: 0,
                        padding: 0,
                        bgcolor: '#f3f4f6',
                        '&:hover': { bgcolor: '#e5e7eb' }
                    }}
                >
                    <SkipNext sx={{ fontSize: '16px' }} />
                </IconButton>
            </Box>

            {/* Velocidad mini */}
            <Select
                value={playSpeed}
                onChange={(e) => onSpeedChange(Number(e.target.value))}
                size="small"
                aria-label="Velocidad de reproducción"
                sx={{
                    minWidth: '60px',
                    height: '24px',
                    fontSize: '11px',
                    '& .MuiSelect-select': {
                        padding: '2px 6px',
                        paddingRight: '24px !important'
                    }
                }}
            >
                {SPEED_OPTIONS.map(speed => (
                    <MenuItem key={speed} value={speed} sx={{ fontSize: '11px', minHeight: '24px', padding: '4px 8px' }}>
                        {speed}x
                    </MenuItem>
                ))}
            </Select>

            {/* Modo mini */}
            <ButtonGroup size="small" variant="outlined" aria-label="Modo de reproducción">
                <Button
                    variant={playMode === 'points' ? 'contained' : 'outlined'}
                    onClick={() => onModeChange('points')}
                    aria-pressed={playMode === 'points'}
                    sx={{
                        fontSize: '10px',
                        padding: '2px 8px',
                        minWidth: '60px',
                        height: '24px',
                        textTransform: 'none'
                    }}
                >
                    Puntos
                </Button>
                <Button
                    variant={playMode === 'time' ? 'contained' : 'outlined'}
                    onClick={() => onModeChange('time')}
                    aria-pressed={playMode === 'time'}
                    sx={{
                        fontSize: '10px',
                        padding: '2px 8px',
                        minWidth: '60px',
                        height: '24px',
                        textTransform: 'none'
                    }}
                >
                    T.Real
                </Button>
            </ButtonGroup>

            {/* Opciones mini */}
            <ToggleButton
                value="pauseOnEvents"
                selected={pauseOnEvents}
                onChange={() => onPauseOnEventsChange(!pauseOnEvents)}
                size="small"
                aria-label={pauseOnEvents ? 'Desactivar pausa en eventos' : 'Activar pausa en eventos'}
                aria-pressed={pauseOnEvents}
                sx={{
                    fontSize: '9px',
                    padding: '2px 6px',
                    height: '24px',
                    minWidth: 0,
                    textTransform: 'none',
                    border: '1px solid #e5e7eb'
                }}
            >
                <WarningIcon sx={{ fontSize: '12px' }} />
            </ToggleButton>

            {onJumpToNextEvent && (
                <Button
                    onClick={onJumpToNextEvent}
                    variant="outlined"
                    size="small"
                    sx={{
                        fontSize: '9px',
                        padding: '2px 6px',
                        height: '24px',
                        minWidth: 0,
                        textTransform: 'none'
                    }}
                >
                    <NextEventIcon sx={{ fontSize: '12px' }} />
                </Button>
            )}
        </Box>
    );
};
