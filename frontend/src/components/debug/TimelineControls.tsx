/**
 * ⏱️ TimelineControls - Controles de reproducción del timeline
 * 
 * Play/Pause, velocidad, modo de reproducción, auto-pausa y modo highlights.
 * 
 * @version 1.0
 * @date 2025-12-15
 */

import { default as FastForward, default as NextEventIcon } from '@mui/icons-material/FastForward';
import Pause from '@mui/icons-material/Pause';
import PlayArrow from '@mui/icons-material/PlayArrow';
import SkipNext from '@mui/icons-material/SkipNext';
import SkipPrevious from '@mui/icons-material/SkipPrevious';
import SlowMotionVideo from '@mui/icons-material/SlowMotionVideo';
import WarningIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonGroup from '@mui/material/ButtonGroup';
import FormControl from '@mui/material/FormControl';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import { useTheme as useMuiTheme } from '@mui/material/styles';
import Tooltip from '@mui/material/Tooltip';
import useMediaQuery from '@mui/material/useMediaQuery';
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
    onJumpToNextEvent?: () => void; // ✅ NUEVO: Saltar al siguiente evento
}

const SPEED_OPTIONS = [0.5, 1, 2, 5, 10, 30];

export const TimelineControls: React.FC<TimelineControlsProps> = ({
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
    const muiTheme = useMuiTheme();
    const isMobile = useMediaQuery(muiTheme.breakpoints.down('sm'));

    // Tamaños adaptativos para móvil
    const controlSizes = isMobile ? {
        stepBtn: { width: '24px', height: '24px', icon: '14px' },
        playBtn: { width: '28px', height: '28px', icon: '18px' },
        actionBtn: { width: '26px', height: '26px', icon: '14px' },
        containerHeight: '32px',
        fontSize: '0.65rem',
        btnHeight: '24px',
        padding: '3px'
    } : {
        stepBtn: { width: '16px', height: '16px', icon: '11px' },
        playBtn: { width: '20px', height: '20px', icon: '13px' },
        actionBtn: { width: '20px', height: '20px', icon: '11px' },
        containerHeight: '22px',
        fontSize: '0.6rem',
        btnHeight: '20px',
        padding: '1px'
    };

    return (
        <Box sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: isMobile ? 0.4 : 0.2,
            flexWrap: isMobile ? 'wrap' : 'nowrap',
            p: '0 !important',
            m: '0 !important',
            bgcolor: 'transparent',
            border: 'none',
            borderRadius: 0,
            boxShadow: 'none',
            height: controlSizes.containerHeight,
            boxSizing: 'border-box'
        }}>
            {/* Play/Pause y Step */}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.1 }}>
                <Tooltip title="Anterior (←)">
                    <IconButton
                        onClick={onStepBack}
                        size="small"
                        sx={{
                            padding: '1px !important',
                            minWidth: `${controlSizes.stepBtn.width} !important`,
                            width: `${controlSizes.stepBtn.width} !important`,
                            height: `${controlSizes.stepBtn.height} !important`,
                            '& .MuiSvgIcon-root': { fontSize: `${controlSizes.stepBtn.icon} !important` }
                        }}
                    >
                        <SkipPrevious />
                    </IconButton>
                </Tooltip>

                <Tooltip title={isPlaying ? 'Pausar (Espacio)' : 'Reproducir (Espacio)'}>
                    <IconButton
                        onClick={onPlayPause}
                        color="primary"
                        size="small"
                        sx={{
                            padding: '2px !important',
                            minWidth: `${controlSizes.playBtn.width} !important`,
                            width: `${controlSizes.playBtn.width} !important`,
                            height: `${controlSizes.playBtn.height} !important`,
                            bgcolor: 'primary.main',
                            color: 'white',
                            '& .MuiSvgIcon-root': { fontSize: `${controlSizes.playBtn.icon} !important` }
                        }}
                    >
                        {isPlaying ? <Pause /> : <PlayArrow />}
                    </IconButton>
                </Tooltip>

                <Tooltip title="Siguiente (→)">
                    <IconButton
                        onClick={onStepForward}
                        size="small"
                        sx={{
                            padding: '1px !important',
                            minWidth: `${controlSizes.stepBtn.width} !important`,
                            width: `${controlSizes.stepBtn.width} !important`,
                            height: `${controlSizes.stepBtn.height} !important`,
                            '& .MuiSvgIcon-root': { fontSize: `${controlSizes.stepBtn.icon} !important` }
                        }}
                    >
                        <SkipNext />
                    </IconButton>
                </Tooltip>
            </Box>

            {/* Velocidad */}
            <FormControl size="small" sx={{ minWidth: isMobile ? 60 : 50, height: `${controlSizes.btnHeight} !important`, minHeight: `${controlSizes.btnHeight} !important`, maxHeight: `${controlSizes.btnHeight} !important` }}>
                <Select
                    value={playSpeed}
                    onChange={(e) => onSpeedChange(Number(e.target.value))}
                    startAdornment={playSpeed < 1 ? <SlowMotionVideo sx={{ mr: 0.1, fontSize: isMobile ? 12 : 10, color: 'text.secondary' }} /> : <FastForward sx={{ mr: 0.1, fontSize: isMobile ? 12 : 10, color: 'text.secondary' }} />}
                    sx={{
                        fontSize: `${controlSizes.fontSize} !important`,
                        height: `${controlSizes.btnHeight} !important`,
                        minHeight: `${controlSizes.btnHeight} !important`,
                        maxHeight: `${controlSizes.btnHeight} !important`,
                        borderRadius: 0.5,
                        '& .MuiSelect-select': {
                            padding: isMobile ? '2px 6px !important' : '1px 4px !important',
                            lineHeight: isMobile ? '24px !important' : '22px !important'
                        }
                    }}
                >
                    {SPEED_OPTIONS.map(speed => (
                        <MenuItem key={speed} value={speed} sx={{ fontSize: controlSizes.fontSize, padding: isMobile ? '4px 12px' : '2px 8px', minHeight: 'auto' }}>
                            {speed}x
                        </MenuItem>
                    ))}
                </Select>
            </FormControl>

            {/* Modo de reproducción */}
            <ButtonGroup size="small" variant="outlined" sx={{ height: `${controlSizes.btnHeight} !important`, minHeight: `${controlSizes.btnHeight} !important`, maxHeight: `${controlSizes.btnHeight} !important` }}>
                <Button
                    variant={playMode === 'points' ? 'contained' : 'outlined'}
                    onClick={() => onModeChange('points')}
                    sx={{
                        fontSize: `${controlSizes.fontSize} !important`,
                        padding: isMobile ? '2px 8px !important' : '1px 6px !important',
                        minWidth: 'auto',
                        minHeight: `${controlSizes.btnHeight} !important`,
                        height: `${controlSizes.btnHeight} !important`,
                        fontWeight: playMode === 'points' ? 600 : 400
                    }}
                >
                    {isMobile ? 'Puntos' : 'Por puntos'}
                </Button>
                <Button
                    variant={playMode === 'time' ? 'contained' : 'outlined'}
                    onClick={() => onModeChange('time')}
                    sx={{
                        fontSize: `${controlSizes.fontSize} !important`,
                        padding: isMobile ? '2px 8px !important' : '1px 6px !important',
                        minWidth: 'auto',
                        minHeight: `${controlSizes.btnHeight} !important`,
                        height: `${controlSizes.btnHeight} !important`,
                        fontWeight: playMode === 'time' ? 600 : 400
                    }}
                >
                    {isMobile ? 'Tiempo' : 'Tiempo real'}
                </Button>
            </ButtonGroup>

            {/* Pausar en eventos de estabilidad */}
            <Tooltip title={pauseOnEvents ? "Desactivar pausa en eventos de estabilidad" : "Pausar automáticamente en eventos de estabilidad"}>
                <IconButton
                    onClick={() => onPauseOnEventsChange(!pauseOnEvents)}
                    size="small"
                    sx={{
                        padding: '2px !important',
                        minWidth: `${controlSizes.actionBtn.width} !important`,
                        width: `${controlSizes.actionBtn.width} !important`,
                        height: `${controlSizes.actionBtn.height} !important`,
                        bgcolor: pauseOnEvents ? 'warning.light' : 'transparent',
                        color: pauseOnEvents ? 'warning.dark' : 'text.secondary',
                        border: pauseOnEvents ? '1px solid' : '1px solid transparent',
                        borderColor: pauseOnEvents ? 'warning.main' : 'transparent',
                        '& .MuiSvgIcon-root': { fontSize: `${controlSizes.actionBtn.icon} !important` },
                        '&:hover': {
                            bgcolor: pauseOnEvents ? 'warning.light' : 'action.hover'
                        }
                    }}
                >
                    <WarningIcon />
                </IconButton>
            </Tooltip>

            {/* Saltar al siguiente evento */}
            {onJumpToNextEvent && (
                <Tooltip title={isMobile ? "Siguiente evento" : "Ir al siguiente evento (Ctrl+→)"}>
                    <IconButton
                        onClick={onJumpToNextEvent}
                        size="small"
                        sx={{
                            padding: '2px !important',
                            minWidth: `${controlSizes.actionBtn.width} !important`,
                            width: `${controlSizes.actionBtn.width} !important`,
                            height: `${controlSizes.actionBtn.height} !important`,
                            bgcolor: 'transparent',
                            color: 'primary.main',
                            border: '1px solid',
                            borderColor: 'primary.main',
                            '& .MuiSvgIcon-root': { fontSize: `${controlSizes.actionBtn.icon} !important` },
                            '&:hover': {
                                bgcolor: 'primary.main',
                                color: 'white'
                            }
                        }}
                    >
                        <NextEventIcon />
                    </IconButton>
                </Tooltip>
            )}

        </Box>
    );
};

