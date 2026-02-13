/**
 * EvaluateSessionModal - Modal para evaluar sesiones de conducción
 * 
 * Permite a instructores evaluar sesiones con:
 * - Puntuación (0-100)
 * - Estado (aprobado/mejorable/suspendido)
 * - Rating (1-5 estrellas)
 * - Comentarios
 * - Puntos fuertes
 * - Áreas de mejora
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import CheckIcon from '@mui/icons-material/CheckCircle';
import CloseIcon from '@mui/icons-material/Close';
import ErrorIcon from '@mui/icons-material/Error';
import StarIcon from '@mui/icons-material/Star';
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
import Divider from '@mui/material/Divider';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Rating from '@mui/material/Rating';
import Slider from '@mui/material/Slider';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useState } from 'react';
import { apiService } from '../../services/api';
import { conductoresService, type Conductor } from '../../services/conductores';
import { logger } from '../../utils/logger';

interface EvaluateSessionModalProps {
    open: boolean;
    onClose: () => void;
    sessionData: {
        sessionId: string;
        vehicleId: string;
        vehicleName: string;
        date: string;
        duration: number;
        distance: number;
        avgSpeed: number;
        maxSpeed: number;
        eventCount: number;
        rotativoTime?: number;
    };
    /** IDs de todas las sesiones del mismo día/vehículo; si se indica "todas del día son de este conductor", se asignará el conductor a todas */
    sessionIdsOfDay?: string[];
    onSuccess?: () => void;
}

const STRONG_POINTS_OPTIONS = [
    'Control de velocidad',
    'Conducción suave',
    'Buen uso del rotativo',
    'Respeto de normas',
    'Anticipación',
    'Estabilidad',
    'Tiempo de respuesta',
    'Manejo de emergencias',
    'Conducción eficiente',
    'Seguridad'
];

const IMPROVEMENT_AREAS_OPTIONS = [
    'Exceso de velocidad',
    'Frenadas bruscas',
    'Giros bruscos',
    'Uso del rotativo',
    'Respeto de señales',
    'Anticipación',
    'Estabilidad en curvas',
    'Tiempo de reacción',
    'Conducción agresiva',
    'Eficiencia de ruta'
];

export const EvaluateSessionModal: React.FC<EvaluateSessionModalProps> = ({
    open,
    onClose,
    sessionData,
    sessionIdsOfDay,
    onSuccess
}) => {
    const [score, setScore] = useState<number>(75);
    const [status, setStatus] = useState<'aprobado' | 'mejorable' | 'suspendido'>('mejorable');
    const [rating, setRating] = useState<number>(3);
    const [notes, setNotes] = useState<string>('');
    const [strongPoints, setStrongPoints] = useState<string[]>([]);
    const [improvementAreas, setImprovementAreas] = useState<string[]>([]);
    const [conductorValue, setConductorValue] = useState<Conductor | string | null>(null);
    const [conductores, setConductores] = useState<Conductor[]>([]);
    const [loadingConductores, setLoadingConductores] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [applyConductorToAllSessionsOfDay, setApplyConductorToAllSessionsOfDay] = useState(false);

    const conductorName = typeof conductorValue === 'string' ? conductorValue : (conductorValue?.name ?? '');
    const conductorId = typeof conductorValue === 'object' && conductorValue?.id ? conductorValue.id : undefined;

    const loadConductores = useCallback(async () => {
        setLoadingConductores(true);
        try {
            const result = await conductoresService.list({ limit: 200 });
            setConductores(result.conductores);
        } catch (err) {
            logger.warn('No se pudieron cargar conductores para el desplegable:', err);
        } finally {
            setLoadingConductores(false);
        }
    }, []);

    useEffect(() => {
        if (open) {
            loadConductores();
            setConductorValue(null);
            setApplyConductorToAllSessionsOfDay(false);
        }
    }, [open, loadConductores]);

    // Auto-determinar status basado en score
    React.useEffect(() => {
        if (score >= 80) {
            setStatus('aprobado');
        } else if (score >= 60) {
            setStatus('mejorable');
        } else {
            setStatus('suspendido');
        }
    }, [score]);

    const handleSubmit = async () => {
        try {
            setLoading(true);
            setError(null);

            // Validar campos obligatorios
            if (!notes.trim()) {
                setError('Los comentarios son obligatorios');
                return;
            }

            if (!conductorName.trim()) {
                setError('El nombre del conductor es obligatorio');
                return;
            }

            logger.info('📝 Creando evaluación', {
                sessionId: sessionData.sessionId,
                score,
                status,
                rating
            });

            const evaluationData = {
                sessionId: sessionData.sessionId,
                conductorId: typeof conductorValue === 'object' && conductorValue?.id ? conductorValue.id : undefined,
                conductorName: conductorName.trim(),
                score: Number(score), // Asegurar que es número
                status,
                rating: Number(rating), // Asegurar que es número
                notes: notes.trim(),
                strongPoints: strongPoints.filter(p => p.trim()),
                improvementAreas: improvementAreas.filter(a => a.trim()),
                eventCount: sessionData.eventCount || 0,
                duration: sessionData.duration || 0,
                vehicleId: sessionData.vehicleId,
                vehicleName: sessionData.vehicleName,
                sessionDate: sessionData.date
            };

            logger.info('📤 Enviando evaluación al backend:', evaluationData);

            const response = await apiService.post('/api/evaluations', evaluationData);

            logger.info('📥 Respuesta del backend:', response);

            if (response.success) {
                logger.info('✅ Evaluación creada exitosamente');
                if (applyConductorToAllSessionsOfDay && conductorId && sessionIdsOfDay && sessionIdsOfDay.length > 0) {
                    try {
                        for (const sid of sessionIdsOfDay) {
                            await apiService.patch(`/api/sessions/${sid}/conductor`, { conductorId });
                        }
                        logger.info('✅ Conductor asignado a todas las sesiones del día', { count: sessionIdsOfDay.length });
                    } catch (assignErr: any) {
                        logger.warn('No se pudo asignar conductor a todas las sesiones (no crítico):', assignErr);
                    }
                }
                onSuccess?.();
                onClose();
            } else {
                throw new Error(response.message || 'Error creando evaluación');
            }
        } catch (err: any) {
            logger.error('❌ Error creando evaluación:', err);
            setError(err.message || 'Error al crear la evaluación');
        } finally {
            setLoading(false);
        }
    };

    const getStatusColor = (s: string) => {
        switch (s) {
            case 'aprobado': return '#4caf50';
            case 'mejorable': return '#ff9800';
            case 'suspendido': return '#f44336';
            default: return '#9e9e9e';
        }
    };

    const getStatusIcon = (s: string) => {
        switch (s) {
            case 'aprobado': return <CheckIcon />;
            case 'mejorable': return <WarningIcon />;
            case 'suspendido': return <ErrorIcon />;
            default: return null;
        }
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="md"
            fullWidth
            PaperProps={{
                sx: {
                    borderRadius: 2,
                    maxHeight: '90vh'
                }
            }}
        >
            <DialogTitle sx={{
                bgcolor: 'primary.main',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                py: 1.5
            }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <StarIcon />
                    <Typography variant="h6" component="span">
                        Evaluar Sesión
                    </Typography>
                </Box>
                <IconButton onClick={onClose} sx={{ color: 'white' }}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>

            <DialogContent sx={{ p: 3 }}>
                {error && (
                    <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
                        {error}
                    </Alert>
                )}

                {/* Resumen de sesión */}
                <Paper elevation={2} sx={{ p: 2, mb: 3, bgcolor: '#f5f5f5' }}>
                    <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                        📊 Resumen de Sesión
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 1 }}>
                        <Chip label={`🚒 ${sessionData.vehicleName || 'N/A'}`} size="small" />
                        <Chip label={`📅 ${sessionData.date ? new Date(sessionData.date).toLocaleDateString('es-ES') : 'N/A'}`} size="small" />
                        <Chip label={`⏱️ ${sessionData.duration ? Math.floor(sessionData.duration / 60) : 0} min`} size="small" />
                        <Chip label={`📍 ${(sessionData.distance ?? 0).toFixed(1)} km`} size="small" />
                        <Chip label={`🚨 ${sessionData.eventCount ?? 0} eventos`} size="small" color="warning" />
                    </Box>
                </Paper>

                {/* Nombre del conductor - desplegable con búsqueda */}
                <Autocomplete<Conductor | string, false, true, true>
                    options={conductores}
                    getOptionLabel={(option) => (typeof option === 'string' ? option : `${option.name}${option.email ? ` (${option.email})` : ''}`)}
                    value={conductorValue}
                    onChange={(_, newValue) => setConductorValue(newValue)}
                    isOptionEqualToValue={(option, value) => {
                        if (!value) return false;
                        if (typeof value === 'string') return option.name === value || (option.email && `${option.name} (${option.email})` === value);
                        return option.id === value.id;
                    }}
                    freeSolo
                    loading={loadingConductores}
                    filterOptions={(options, { inputValue }) => {
                        const search = inputValue.trim().toLowerCase();
                        if (!search) return options;
                        return options.filter(
                            (c) =>
                                c.name.toLowerCase().includes(search) ||
                                (c.email && c.email.toLowerCase().includes(search)) ||
                                (c.dni && c.dni.toLowerCase().includes(search))
                        );
                    }}
                    renderInput={(params) => (
                        <TextField
                            {...params}
                            label="Nombre del Conductor/Estudiante"
                            required
                            placeholder="Buscar o escribir nombre..."
                            helperText="Selecciona de la lista o escribe un nombre nuevo"
                        />
                    )}
                    sx={{ mb: 3 }}
                />

                {/* Opción: todas las sesiones del día son de este conductor */}
                {sessionIdsOfDay && sessionIdsOfDay.length > 1 && (
                    <FormControlLabel
                        control={
                            <Checkbox
                                checked={applyConductorToAllSessionsOfDay}
                                onChange={(e) => setApplyConductorToAllSessionsOfDay(e.target.checked)}
                                disabled={!conductorId}
                                color="primary"
                            />
                        }
                        label={
                            <Typography variant="body2">
                                Todas las sesiones del día son de este conductor ({sessionIdsOfDay.length} sesiones) — se asignará el conductor a todas
                            </Typography>
                        }
                        sx={{ mb: 2 }}
                    />
                )}

                {/* Puntuación con slider */}
                <Box sx={{ mb: 3 }}>
                    <Typography variant="subtitle1" gutterBottom fontWeight="bold">
                        Puntuación (0-100)
                    </Typography>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                        <Slider
                            value={score}
                            onChange={(_, value) => setScore(value as number)}
                            min={0}
                            max={100}
                            marks={[
                                { value: 0, label: '0' },
                                { value: 25, label: '25' },
                                { value: 50, label: '50' },
                                { value: 75, label: '75' },
                                { value: 100, label: '100' }
                            ]}
                            valueLabelDisplay="on"
                            sx={{ flex: 1 }}
                        />
                        <Typography
                            variant="h4"
                            fontWeight="bold"
                            sx={{ color: getStatusColor(status), minWidth: '60px', textAlign: 'center' }}
                        >
                            {score}
                        </Typography>
                    </Box>
                </Box>

                {/* Estado */}
                <Box sx={{ mb: 3 }}>
                    <Typography variant="subtitle1" gutterBottom fontWeight="bold">
                        Estado
                    </Typography>
                    <RadioGroup
                        row
                        value={status}
                        onChange={(e) => setStatus(e.target.value as any)}
                    >
                        <FormControlLabel
                            value="aprobado"
                            control={<Radio />}
                            label={
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: getStatusColor('aprobado') }}>
                                    <CheckIcon fontSize="small" />
                                    Aprobado
                                </Box>
                            }
                        />
                        <FormControlLabel
                            value="mejorable"
                            control={<Radio />}
                            label={
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: getStatusColor('mejorable') }}>
                                    <WarningIcon fontSize="small" />
                                    Mejorable
                                </Box>
                            }
                        />
                        <FormControlLabel
                            value="suspendido"
                            control={<Radio />}
                            label={
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: getStatusColor('suspendido') }}>
                                    <ErrorIcon fontSize="small" />
                                    Suspendido
                                </Box>
                            }
                        />
                    </RadioGroup>
                </Box>

                {/* Rating con estrellas */}
                <Box sx={{ mb: 3 }}>
                    <Typography variant="subtitle1" gutterBottom fontWeight="bold">
                        Valoración
                    </Typography>
                    <Rating
                        value={rating}
                        onChange={(_, value) => setRating(value || 3)}
                        size="large"
                    />
                </Box>

                <Divider sx={{ my: 3 }} />

                {/* Comentarios */}
                <TextField
                    label="Comentarios del Instructor"
                    fullWidth
                    required
                    multiline
                    rows={4}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Describe el desempeño, observaciones importantes, recomendaciones..."
                    sx={{ mb: 3 }}
                    helperText={`${notes.length} caracteres`}
                />

                {/* Puntos fuertes */}
                <Autocomplete
                    multiple
                    options={STRONG_POINTS_OPTIONS}
                    value={strongPoints}
                    onChange={(_, newValue) => setStrongPoints(newValue)}
                    freeSolo
                    renderTags={(value, getTagProps) =>
                        value.map((option, index) => {
                            const { key, ...tagProps } = getTagProps({ index });
                            return <Chip key={key ?? `strong-${index}`} {...tagProps} label={option} color="success" size="small" />;
                        })
                    }
                    renderInput={(params) => (
                        <TextField
                            {...params}
                            label="Puntos Fuertes"
                            placeholder="Selecciona o escribe..."
                            helperText="Aspectos positivos de la conducción"
                        />
                    )}
                    sx={{ mb: 3 }}
                />

                {/* Áreas de mejora */}
                <Autocomplete
                    multiple
                    options={IMPROVEMENT_AREAS_OPTIONS}
                    value={improvementAreas}
                    onChange={(_, newValue) => setImprovementAreas(newValue)}
                    freeSolo
                    renderTags={(value, getTagProps) =>
                        value.map((option, index) => {
                            const { key, ...tagProps } = getTagProps({ index });
                            return <Chip key={key ?? `improve-${index}`} {...tagProps} label={option} color="warning" size="small" />;
                        })
                    }
                    renderInput={(params) => (
                        <TextField
                            {...params}
                            label="Áreas de Mejora"
                            placeholder="Selecciona o escribe..."
                            helperText="Aspectos a mejorar en futuras sesiones"
                        />
                    )}
                />
            </DialogContent>

            <DialogActions sx={{ p: 2, gap: 1 }}>
                <Button onClick={onClose} disabled={loading}>
                    Cancelar
                </Button>
                <Button
                    variant="contained"
                    onClick={handleSubmit}
                    disabled={loading || !notes.trim() || !conductorName.trim()}
                    startIcon={loading ? <CircularProgress size={20} /> : getStatusIcon(status)}
                    sx={{
                        bgcolor: getStatusColor(status),
                        '&:hover': {
                            bgcolor: getStatusColor(status),
                            filter: 'brightness(0.9)'
                        }
                    }}
                >
                    {loading ? 'Guardando...' : 'Guardar Evaluación'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default EvaluateSessionModal;
