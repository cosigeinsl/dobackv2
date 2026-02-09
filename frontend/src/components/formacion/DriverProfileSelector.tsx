/**
 * FASE 6: Driver Profile Selector
 * 
 * Componente para seleccionar y gestionar perfiles de conductores
 * en sesiones de formación
 */

import CheckCircle from '@mui/icons-material/CheckCircle';
import EmojiEvents from '@mui/icons-material/EmojiEvents';
import PersonOutline from '@mui/icons-material/PersonOutline';
import School from '@mui/icons-material/School';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import type { SelectChangeEvent } from '@mui/material/Select';
import Select from '@mui/material/Select';
import Typography from '@mui/material/Typography';
import React from 'react';

export type DriverProfile = 'novice' | 'intermediate' | 'expert';

export interface DriverProfileSelectorProps {
    /**
     * Perfil actual seleccionado
     */
    value: DriverProfile | null;

    /**
     * Callback cuando cambia el perfil
     */
    onChange: (profile: DriverProfile) => void;

    /**
     * Indica si la sesión está marcada como formación
     */
    isTrainingSession?: boolean;

    /**
     * Indica si la sesión ha sido evaluada
     */
    evaluated?: boolean;

    /**
     * Puntuación de la evaluación (0-100)
     */
    evaluationScore?: number;

    /**
     * Tamaño del selector
     */
    size?: 'small' | 'medium';

    /**
     * Deshabilitar selector
     */
    disabled?: boolean;

    /**
     * Mostrar badges adicionales
     */
    showBadges?: boolean;
}

/**
 * Configuración de perfiles
 */
const PROFILE_CONFIG = {
    novice: {
        label: 'Novato',
        icon: School,
        color: '#3b82f6', // blue-500
        description: 'Conductor en formación inicial',
        chipColor: 'primary' as const
    },
    intermediate: {
        label: 'Intermedio',
        icon: PersonOutline,
        color: '#10b981', // green-500
        description: 'Conductor con experiencia moderada',
        chipColor: 'success' as const
    },
    expert: {
        label: 'Experto',
        icon: EmojiEvents,
        color: '#f59e0b', // yellow-500
        description: 'Conductor experimentado o instructor',
        chipColor: 'warning' as const
    }
};

/**
 * Selector de perfil de conductor
 */
export const DriverProfileSelector: React.FC<DriverProfileSelectorProps> = ({
    value,
    onChange,
    isTrainingSession = false,
    evaluated = false,
    evaluationScore,
    size = 'medium',
    disabled = false,
    showBadges = true
}) => {
    const handleChange = (event: SelectChangeEvent<string>) => {
        const newProfile = event.target.value as DriverProfile;
        onChange(newProfile);
    };

    const currentProfile = value ? PROFILE_CONFIG[value] : null;
    const Icon = currentProfile?.icon || PersonOutline;

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
            <FormControl size={size} sx={{ minWidth: 180 }} disabled={disabled}>
                <InputLabel id="driver-profile-label">Perfil del Conductor</InputLabel>
                <Select
                    labelId="driver-profile-label"
                    id="driver-profile-select"
                    value={value || ''}
                    label="Perfil del Conductor"
                    onChange={handleChange}
                    startAdornment={
                        currentProfile && (
                            <Icon
                                sx={{
                                    ml: 1,
                                    mr: -0.5,
                                    color: currentProfile.color,
                                    fontSize: size === 'small' ? '18px' : '20px'
                                }}
                            />
                        )
                    }
                >
                    <MenuItem value="">
                        <em>Sin perfil</em>
                    </MenuItem>
                    {Object.entries(PROFILE_CONFIG).map(([key, config]) => {
                        const ProfileIcon = config.icon;
                        return (
                            <MenuItem key={key} value={key}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <ProfileIcon sx={{ color: config.color, fontSize: '20px' }} />
                                    <Typography>{config.label}</Typography>
                                </Box>
                            </MenuItem>
                        );
                    })}
                </Select>
            </FormControl>

            {/* Badges adicionales */}
            {showBadges && (
                <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                    {isTrainingSession && (
                        <Chip
                            label="Formación"
                            size="small"
                            icon={<School sx={{ fontSize: '16px !important' }} />}
                            color="info"
                            variant="outlined"
                        />
                    )}

                    {evaluated && (
                        <Chip
                            label={
                                evaluationScore !== undefined
                                    ? `Evaluado (${evaluationScore}%)`
                                    : 'Evaluado'
                            }
                            size="small"
                            icon={<CheckCircle sx={{ fontSize: '16px !important' }} />}
                            color={
                                evaluationScore && evaluationScore >= 80
                                    ? 'success'
                                    : evaluationScore && evaluationScore >= 60
                                        ? 'warning'
                                        : 'default'
                            }
                            variant="outlined"
                        />
                    )}
                </Box>
            )}
        </Box>
    );
};

/**
 * Selector compacto solo con chip
 */
export const DriverProfileBadge: React.FC<{
    profile: DriverProfile;
    size?: 'small' | 'medium';
}> = ({ profile, size = 'small' }) => {
    const config = PROFILE_CONFIG[profile];
    const Icon = config.icon;

    return (
        <Chip
            label={config.label}
            size={size}
            icon={<Icon sx={{ fontSize: size === 'small' ? '16px' : '18px', color: config.color + ' !important' }} />}
            color={config.chipColor}
            variant="outlined"
            sx={{
                borderColor: config.color,
                '& .MuiChip-label': {
                    color: config.color
                }
            }}
        />
    );
};

/**
 * Helper para obtener descripción del perfil
 */
export function getProfileDescription(profile: DriverProfile): string {
    return PROFILE_CONFIG[profile]?.description || '';
}

/**
 * Helper para obtener color del perfil
 */
export function getProfileColor(profile: DriverProfile): string {
    return PROFILE_CONFIG[profile]?.color || '#6b7280';
}

export default DriverProfileSelector;
