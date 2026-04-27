/**
 * SaveCaseStudyModal - Modal para guardar una sesión como caso de estudio
 *
 * Diseño alineado con .interface-design/system.md: cabecera #1e3a8a, superficies
 * con borde #f1f5f9 y sombra suave, espaciado consistente, estados claros.
 *
 * @version 1.1
 * @date 2026-01-13
 */

import CheckIcon from '@mui/icons-material/CheckCircle';
import CloseIcon from '@mui/icons-material/Close';
import ErrorIcon from '@mui/icons-material/Error';
import SaveIcon from '@mui/icons-material/Save';
import WarningIcon from '@mui/icons-material/Warning';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { isAxiosError } from 'axios';
import React, { useState } from 'react';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';

// Tokens del sistema (system.md): cabecera, superficie, borde, sombra
const TOKENS = {
    headerBg: '#1e3a8a',
    headerText: '#ffffff',
    surface: '#ffffff',
    border: '#f1f5f9',
    shadow: '0 1px 3px rgba(0,0,0,0.06)',
    radius: 8,
    spacing: 2  // 8px base
} as const;

interface SaveCaseStudyModalProps {
    open: boolean;
    onClose: () => void;
    sessionData: {
        sessionId: string;
        vehicleId: string;
        vehicleName: string;
        date: string;
        duration: number; // segundos
        distance: number; // km
        avgSpeed: number;
        maxSpeed: number;
        eventCount: number;
        rotativoTime?: number;
    } | null;
    onSuccess?: () => void;
}

type CaseStudySaveType = 'buena-practica' | 'error-comun' | 'caso-critico';

function isCaseStudySaveType(v: string): v is CaseStudySaveType {
    return v === 'buena-practica' || v === 'error-comun' || v === 'caso-critico';
}

const typeOptions = [
    { value: 'buena-practica', label: 'Buena Práctica', icon: <CheckIcon />, color: '#22c55e' },
    { value: 'error-comun', label: 'Error Común', icon: <WarningIcon />, color: '#f59e0b' },
    { value: 'caso-critico', label: 'Caso Crítico', icon: <ErrorIcon />, color: '#ef4444' }
];

const commonTags = [
    'respuesta-rapida',
    'estabilidad',
    'conduccion-ejemplar',
    'exceso-velocidad',
    'frenada-brusca',
    'curva-peligrosa',
    'nocturno',
    'lluvia',
    'nieve',
    'trafico-denso',
    'emergencia-real',
    'practica',
    'critico',
    'mejora-necesaria',
    'visibilidad-reducida',
    'zona-urbana',
    'zona-rural',
    'autopista'
];

export const SaveCaseStudyModal: React.FC<SaveCaseStudyModalProps> = ({
    open,
    onClose,
    sessionData,
    onSuccess
}) => {
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [type, setType] = useState<CaseStudySaveType>('buena-practica');
    const [tags, setTags] = useState<string[]>([]);
    const [score, setScore] = useState<number>(75);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleSave = async () => {
        if (!sessionData) return;

        // Validar campos requeridos
        if (!title.trim()) {
            setError('El título es obligatorio');
            return;
        }

        setSaving(true);
        setError(null);

        try {
            // Validar título antes de enviar
            const trimmedTitle = title.trim();
            if (!trimmedTitle) {
                setError('El título es obligatorio');
                return;
            }

            logger.info('💾 Guardando caso de estudio:', {
                title: trimmedTitle,
                type,
                sessionId: sessionData.sessionId
            });

            // Preparar datos para enviar - NO hacer trim de description para preservar espacios
            const payload = {
                title: trimmedTitle,
                description: description || undefined, // Preservar espacios en descripción
                type,
                tags,
                score,
                sessionId: sessionData.sessionId,
                vehicleId: sessionData.vehicleId,
                vehicleName: sessionData.vehicleName,
                eventCount: sessionData.eventCount,
                duration: sessionData.duration,
                distance: sessionData.distance,
                avgSpeed: sessionData.avgSpeed,
                maxSpeed: sessionData.maxSpeed,
                rotativoTime: sessionData.rotativoTime,
                sessionDate: sessionData.date ? new Date(sessionData.date).toISOString() : undefined,
                isFavorite: false
            };

            logger.debug('📤 Payload enviado:', {
                ...payload,
                titleLength: payload.title.length,
                descriptionLength: payload.description?.length || 0
            });

            const response = await apiService.post('/api/case-studies', payload);

            if (response.success) {
                logger.info('✅ Caso de estudio guardado:', response.data);

                // Reset form
                setTitle('');
                setDescription('');
                setType('buena-practica');
                setTags([]);
                setScore(75);

                onSuccess?.();
                onClose();
            } else {
                throw new Error(response.error || 'Error desconocido');
            }
        } catch (err: unknown) {
            logger.error('❌ Error guardando caso de estudio:', {
                error: err,
                response: isAxiosError(err) ? err.response?.data : undefined,
                message: err instanceof Error ? err.message : undefined
            });
            let errorMessage = err instanceof Error ? err.message : 'Error al guardar el caso de estudio';
            if (isAxiosError(err)) {
                const d = err.response?.data as { error?: string; details?: string } | undefined;
                if (d?.error) errorMessage = d.error;
                else if (d?.details) errorMessage = d.details;
            }
            setError(errorMessage);
        } finally {
            setSaving(false);
        }
    };

    const selectedTypeConfig = typeOptions.find(t => t.value === type);

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="md"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: 0,
                    boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
                    border: `1px solid ${TOKENS.border}`,
                    overflow: 'hidden'
                }
            }}
        >
            <DialogTitle
                sx={{
                    bgcolor: TOKENS.headerBg,
                    color: '#ffffff',
                    py: 1.5,
                    px: 3,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    fontSize: '0.9375rem',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    '& .MuiDialogTitle-root': { color: '#ffffff' }
                }}
            >
                <SaveIcon sx={{ fontSize: '1.25rem', color: '#ffffff', opacity: 0.95 }} />
                <span style={{ color: '#ffffff' }}>Guardar como caso de estudio</span>
            </DialogTitle>

            <DialogContent
                sx={{
                    mt: 0,
                    p: 3,
                    bgcolor: '#f8fafc',
                    '&:first-of-type': { paddingTop: 3 }
                }}
            >
                {!sessionData && (
                    <Box
                        sx={{
                            mb: TOKENS.spacing,
                            p: 2,
                            borderRadius: 0,
                            border: `1px solid #fcd34d`,
                            bgcolor: '#fffbeb',
                            color: '#92400e'
                        }}
                    >
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            Selecciona un vehículo y un día con sesiones en el visor para poder guardar la sesión actual como caso de estudio.
                        </Typography>
                    </Box>
                )}
                {sessionData && (
                    <Box
                        sx={{
                            mb: 3,
                            p: 2,
                            borderRadius: 0,
                            border: `1px solid ${TOKENS.border}`,
                            borderLeft: `3px solid ${TOKENS.headerBg}`,
                            bgcolor: TOKENS.surface,
                            boxShadow: TOKENS.shadow
                        }}
                    >
                        <Typography variant="caption" sx={{ fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'block', mb: 1 }}>
                            Sesión seleccionada
                        </Typography>
                        <Box component="ul" sx={{ m: 0, pl: 2.5, fontSize: '0.8125rem', color: '#334155', '& li': { mb: 0.25 } }}>
                            <li>Vehículo: {sessionData.vehicleName}</li>
                            <li>Fecha: {new Date(sessionData.date).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' })}</li>
                            <li>Duración: {Math.floor(sessionData.duration / 60)} min · Eventos: {sessionData.eventCount}</li>
                        </Box>
                    </Box>
                )}

                {error && (
                    <Alert
                        severity="error"
                        onClose={() => setError(null)}
                        sx={{
                            mb: TOKENS.spacing,
                            borderRadius: 0,
                            border: '1px solid #fecaca',
                            bgcolor: '#fef2f2'
                        }}
                    >
                        {error}
                    </Alert>
                )}

                {/* Título */}
                <TextField
                    label="Título del caso *"
                    fullWidth
                    disabled={!sessionData}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    onKeyDown={(e) => e.key === ' ' && e.stopPropagation()}
                    placeholder="Ej: Intervención modelo en accidente de tráfico"
                    sx={{
                        mb: TOKENS.spacing,
                        '& .MuiOutlinedInput-root': {
                            bgcolor: TOKENS.surface,
                            borderRadius: 0,
                            '& fieldset': { borderColor: TOKENS.border },
                            '&:hover fieldset': { borderColor: '#cbd5e1' },
                            '&.Mui-focused fieldset': { borderColor: TOKENS.headerBg, borderWidth: 1 }
                        },
                        '& .MuiOutlinedInput-input': { textTransform: 'none' },
                        '& .MuiFormHelperText-root': { color: '#64748b' }
                    }}
                    InputProps={{ onKeyDown: (e) => e.stopPropagation() }}
                    inputProps={{ maxLength: 200, type: 'text', style: { textTransform: 'none' } }}
                    helperText={`${title.length}/200 caracteres`}
                    required
                />

                {/* Descripción */}
                <TextField
                    label="Descripción"
                    fullWidth
                    multiline
                    rows={4}
                    disabled={!sessionData}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    onKeyDown={(e) => e.key === ' ' && e.stopPropagation()}
                    placeholder="Describe qué hace especial esta sesión y qué se puede aprender de ella..."
                    sx={{
                        mb: TOKENS.spacing,
                        '& .MuiOutlinedInput-root': {
                            bgcolor: TOKENS.surface,
                            borderRadius: 0,
                            '& fieldset': { borderColor: TOKENS.border },
                            '&:hover fieldset': { borderColor: '#cbd5e1' },
                            '&.Mui-focused fieldset': { borderColor: TOKENS.headerBg, borderWidth: 1 }
                        },
                        '& .MuiOutlinedInput-input': { textTransform: 'none' },
                        '& .MuiFormHelperText-root': { color: '#64748b' }
                    }}
                    InputProps={{ onKeyDown: (e) => e.stopPropagation() }}
                    inputProps={{ maxLength: 500, type: 'text', style: { textTransform: 'none' } }}
                    helperText={`${description.length}/500 caracteres`}
                />

                {/* Tipo de caso */}
                <FormControl
                    fullWidth
                    disabled={!sessionData}
                    sx={{
                        mb: TOKENS.spacing,
                        '& .MuiOutlinedInput-root': {
                            bgcolor: TOKENS.surface,
                            borderRadius: 0,
                            '& fieldset': { borderColor: TOKENS.border },
                            '&:hover fieldset': { borderColor: '#cbd5e1' },
                            '&.Mui-focused fieldset': { borderColor: TOKENS.headerBg, borderWidth: 1 }
                        }
                    }}
                >
                    <InputLabel>Tipo de caso *</InputLabel>
                    <Select
                        value={type}
                        onChange={(e) => {
                            const v = e.target.value;
                            if (isCaseStudySaveType(v)) setType(v);
                        }}
                        label="Tipo de caso *"
                    >
                        {typeOptions.map((option) => (
                            <MenuItem key={option.value} value={option.value}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <Box sx={{ color: option.color, display: 'flex' }}>{option.icon}</Box>
                                    {option.label}
                                </Box>
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>

                {/* Puntuación */}
                <Box sx={{ mb: 3 }}>
                    <Typography variant="caption" sx={{ fontWeight: 600, color: '#64748b', display: 'block', mb: 1 }}>
                        Puntuación (0-100)
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <TextField
                            type="number"
                            value={score}
                            disabled={!sessionData}
                            onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                if (!isNaN(val) && val >= 0 && val <= 100) setScore(val);
                            }}
                            inputProps={{ min: 0, max: 100 }}
                            size="small"
                            sx={{
                                width: 100,
                                '& .MuiOutlinedInput-root': {
                                    bgcolor: TOKENS.surface,
                                    borderRadius: 0,
                                    '& fieldset': { borderColor: TOKENS.border }
                                }
                            }}
                        />
                        <Chip
                            label={`${score} pts`}
                            size="small"
                            sx={{
                                bgcolor: selectedTypeConfig?.color,
                                color: 'white',
                                fontWeight: 600,
                                borderRadius: 0
                            }}
                        />
                    </Box>
                </Box>

                {/* Tags */}
                <Box sx={{ mb: 0 }}>
                    <Typography variant="caption" sx={{ fontWeight: 600, color: '#64748b', display: 'block', mb: 1 }}>
                        Etiquetas
                    </Typography>
                    <Autocomplete
                        multiple
                        freeSolo
                        disabled={!sessionData}
                        options={commonTags}
                        value={tags}
                        onChange={(_, newValue) => setTags(newValue)}
                        renderTags={(value, getTagProps) =>
                            value.map((option, index) => {
                                const { key, ...tagProps } = getTagProps({ index });
                                return <Chip key={key ?? `tag-${index}`} {...tagProps} label={option} size="small" sx={{ borderRadius: 0, border: `1px solid ${TOKENS.border}` }} />;
                            })
                        }
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                placeholder="Añade etiquetas..."
                                size="small"
                                    sx={{
                                        '& .MuiOutlinedInput-root': {
                                            bgcolor: TOKENS.surface,
                                            borderRadius: 0,
                                            '& fieldset': { borderColor: TOKENS.border },
                                            '&:hover fieldset': { borderColor: '#cbd5e1' }
                                        }
                                    }}
                            />
                        )}
                    />
                </Box>
            </DialogContent>

            <DialogActions
                sx={{
                    px: 3,
                    py: 2,
                    gap: 1.5,
                    borderTop: `1px solid ${TOKENS.border}`,
                    bgcolor: TOKENS.surface
                }}
            >
                <Button
                    onClick={onClose}
                    disabled={saving}
                    startIcon={<CloseIcon />}
                    variant="outlined"
                    sx={{
                        borderColor: TOKENS.border,
                        color: '#475569',
                        '&:hover': { borderColor: '#cbd5e1', bgcolor: '#f8fafc' },
                        '&:disabled': { opacity: 0.6 }
                    }}
                >
                    Cancelar
                </Button>
                <Button
                    onClick={handleSave}
                    variant="contained"
                    disabled={saving || !sessionData || !title.trim()}
                    startIcon={saving ? <CircularProgress size={18} color="inherit" /> : <SaveIcon sx={{ fontSize: '1.1rem' }} />}
                    sx={{
                        bgcolor: selectedTypeConfig?.color ?? '#1e3a8a',
                        color: 'white',
                        boxShadow: 'none',
                        '&:hover': {
                            bgcolor: selectedTypeConfig?.color ?? '#1e3a8a',
                            boxShadow: 'none',
                            filter: 'brightness(0.92)'
                        },
                        '&:disabled': { opacity: 0.7 }
                    }}
                >
                    {saving ? 'Guardando...' : 'Guardar caso'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default SaveCaseStudyModal;
