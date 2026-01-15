/**
 * SaveCaseStudyModal - Modal para guardar una sesión como caso de estudio
 * 
 * Permite al instructor guardar una sesión visualizada como caso de estudio
 * para formación futura, con categorización y anotaciones.
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import React, { useState } from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    TextField,
    FormControl,
    InputLabel,
    Select,
    MenuItem,
    Chip,
    Box,
    Typography,
    Alert,
    Autocomplete,
    CircularProgress,
} from '@mui/material';
import {
    CheckCircle as CheckIcon,
    Warning as WarningIcon,
    Error as ErrorIcon,
    Save as SaveIcon,
    Close as CloseIcon
} from '@mui/icons-material';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';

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
    const [type, setType] = useState<'buena-practica' | 'error-comun' | 'caso-critico'>('buena-practica');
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
        } catch (err: any) {
            logger.error('❌ Error guardando caso de estudio:', {
                error: err,
                response: err.response?.data,
                message: err.message
            });
            const errorMessage = err.response?.data?.error || err.response?.data?.details || err.message || 'Error al guardar el caso de estudio';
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
                sx: { borderRadius: 2 }
            }}
        >
            <DialogTitle sx={{
                bgcolor: 'primary.main',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                gap: 1
            }}>
                <SaveIcon />
                <Typography variant="h6" component="span">
                    Guardar como Caso de Estudio
                </Typography>
            </DialogTitle>

            <DialogContent sx={{ mt: 2 }}>
                {sessionData && (
                    <Alert severity="info" sx={{ mb: 3, borderRadius: 2 }}>
                        <Typography variant="body2" fontWeight="bold" gutterBottom>
                            Sesión seleccionada:
                        </Typography>
                        <Typography variant="caption" display="block">
                            • Vehículo: {sessionData.vehicleName} ({sessionData.vehicleId})
                        </Typography>
                        <Typography variant="caption" display="block">
                            • Fecha: {new Date(sessionData.date).toLocaleString('es-ES')}
                        </Typography>
                        <Typography variant="caption" display="block">
                            • Duración: {Math.floor(sessionData.duration / 60)} min
                        </Typography>
                        <Typography variant="caption" display="block">
                            • Eventos: {sessionData.eventCount}
                        </Typography>
                    </Alert>
                )}

                {error && (
                    <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setError(null)}>
                        {error}
                    </Alert>
                )}

                {/* Título */}
                <TextField
                    label="Título del caso *"
                    fullWidth
                    value={title}
                    onChange={(e) => {
                        // Asegurar que se permite cualquier carácter incluyendo espacios
                        setTitle(e.target.value);
                    }}
                    onKeyDown={(e) => {
                        // Permitir todos los caracteres, especialmente espacios
                        if (e.key === ' ' || e.key === 'Space') {
                            // No hacer preventDefault, permitir el espacio
                            return;
                        }
                    }}
                    placeholder="Ej: Intervención modelo en accidente de tráfico"
                    sx={{ 
                        mb: 2,
                        '& .MuiOutlinedInput-input': {
                            textTransform: 'none !important',
                            '&::placeholder': {
                                textTransform: 'none !important'
                            }
                        }
                    }}
                    InputProps={{
                        onKeyDown: (e) => {
                            // No bloquear ningún carácter
                            e.stopPropagation();
                        }
                    }}
                    inputProps={{ 
                        maxLength: 200,
                        type: 'text',
                        style: { textTransform: 'none' }
                    }}
                    helperText={`${title.length}/200 caracteres`}
                    required
                />

                {/* Descripción */}
                <TextField
                    label="Descripción"
                    fullWidth
                    multiline
                    rows={4}
                    value={description}
                    onChange={(e) => {
                        // Asegurar que se permite cualquier carácter incluyendo espacios
                        setDescription(e.target.value);
                    }}
                    onKeyDown={(e) => {
                        // Permitir todos los caracteres, especialmente espacios
                        if (e.key === ' ' || e.key === 'Space') {
                            // No hacer preventDefault, permitir el espacio
                            return;
                        }
                    }}
                    placeholder="Describe qué hace especial esta sesión y qué se puede aprender de ella..."
                    sx={{ 
                        mb: 2,
                        '& .MuiOutlinedInput-input': {
                            textTransform: 'none !important',
                            '&::placeholder': {
                                textTransform: 'none !important'
                            }
                        }
                    }}
                    InputProps={{
                        onKeyDown: (e) => {
                            // No bloquear ningún carácter
                            e.stopPropagation();
                        }
                    }}
                    inputProps={{ 
                        maxLength: 500,
                        type: 'text',
                        style: { textTransform: 'none' }
                    }}
                    helperText={`${description.length}/500 caracteres`}
                />

                {/* Tipo de caso */}
                <FormControl fullWidth sx={{ mb: 2 }}>
                    <InputLabel>Tipo de caso *</InputLabel>
                    <Select
                        value={type}
                        onChange={(e) => setType(e.target.value as any)}
                        label="Tipo de caso *"
                    >
                        {typeOptions.map((option) => (
                            <MenuItem key={option.value} value={option.value}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <Box sx={{ color: option.color, display: 'flex' }}>
                                        {option.icon}
                                    </Box>
                                    {option.label}
                                </Box>
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>

                {/* Puntuación */}
                <Box sx={{ mb: 3 }}>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                        Puntuación (0-100)
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <TextField
                            type="number"
                            value={score}
                            onChange={(e) => {
                                const val = parseInt(e.target.value, 10);
                                if (val >= 0 && val <= 100) {
                                    setScore(val);
                                }
                            }}
                            inputProps={{ min: 0, max: 100 }}
                            sx={{ width: 100 }}
                        />
                        <Chip
                            label={`${score} pts`}
                            sx={{
                                bgcolor: selectedTypeConfig?.color,
                                color: 'white',
                                fontWeight: 'bold'
                            }}
                        />
                    </Box>
                </Box>

                {/* Tags */}
                <Box sx={{ mb: 2 }}>
                    <Typography variant="body2" color="text.secondary" gutterBottom>
                        Etiquetas (tags)
                    </Typography>
                    <Autocomplete
                        multiple
                        freeSolo
                        options={commonTags}
                        value={tags}
                        onChange={(_, newValue) => setTags(newValue)}
                        renderTags={(value, getTagProps) =>
                            value.map((option, index) => (
                                <Chip
                                    label={option}
                                    {...getTagProps({ index })}
                                    size="small"
                                    sx={{ borderRadius: 1 }}
                                />
                            ))
                        }
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                placeholder="Añade etiquetas..."
                                helperText="Selecciona de la lista o escribe nuevas etiquetas"
                            />
                        )}
                    />
                </Box>
            </DialogContent>

            <DialogActions sx={{ px: 3, pb: 2 }}>
                <Button
                    onClick={onClose}
                    disabled={saving}
                    startIcon={<CloseIcon />}
                >
                    Cancelar
                </Button>
                <Button
                    onClick={handleSave}
                    variant="contained"
                    disabled={saving || !title.trim()}
                    startIcon={saving ? <CircularProgress size={20} /> : <SaveIcon />}
                    sx={{
                        bgcolor: selectedTypeConfig?.color,
                        '&:hover': {
                            bgcolor: selectedTypeConfig?.color,
                            filter: 'brightness(0.9)'
                        }
                    }}
                >
                    {saving ? 'Guardando...' : 'Guardar Caso'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default SaveCaseStudyModal;
