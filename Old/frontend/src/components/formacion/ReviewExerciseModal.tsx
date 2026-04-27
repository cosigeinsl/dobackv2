/**
 * ReviewExerciseModal - Modal para que instructores revisen ejercicios de conductores
 * 
 * Permite a instructores:
 * - Ver lo que identificó el estudiante
 * - Comparar con respuestas correctas
 * - Ver estadísticas de aciertos/errores
 * - Calificar y crear evaluación
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import CancelIcon from '@mui/icons-material/Cancel';
import { default as CheckCircleIcon, default as CheckIcon } from '@mui/icons-material/CheckCircle';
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
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Rating from '@mui/material/Rating';
import Slider from '@mui/material/Slider';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';

interface ReviewExerciseModalProps {
    open: boolean;
    onClose: () => void;
    exerciseId: string;
    onSuccess?: () => void;
}

interface ExerciseData {
    id: string;
    caseStudyId: string;
    conductorId?: string;
    conductorName?: string;
    identifiedEvents: string[];
    identifiedIssues: string[];
    status: string;
    submittedAt: string;
}

interface ComparisonData {
    correctEvents: number;
    totalCorrectEvents: number;
    missedEvents: string[];
    falsePositives: string[];
    identifiedIssues: string[];
    correctIssues?: string[];
}

const STRONG_POINTS_OPTIONS = [
    'Identificó eventos críticos correctamente',
    'Buen análisis de fallos',
    'Identificó todos los eventos principales',
    'Análisis detallado',
    'Buen ojo para detectar problemas'
];

type ReviewExerciseStatus = 'aprobado' | 'mejorable' | 'suspendido';

function isReviewExerciseStatus(v: string): v is ReviewExerciseStatus {
    return v === 'aprobado' || v === 'mejorable' || v === 'suspendido';
}

const IMPROVEMENT_AREAS_OPTIONS = [
    'Se perdió eventos críticos importantes',
    'Identificó eventos incorrectos',
    'Análisis superficial',
    'Necesita mejorar detección de eventos',
    'Faltó identificar fallos principales'
];

export const ReviewExerciseModal: React.FC<ReviewExerciseModalProps> = ({
    open,
    onClose,
    exerciseId,
    onSuccess
}) => {
    const { user: _user } = useAuth();
    const [exercise, setExercise] = useState<ExerciseData | null>(null);
    const [comparison, setComparison] = useState<ComparisonData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Estados de evaluación
    const [score, setScore] = useState<number>(75);
    const [status, setStatus] = useState<ReviewExerciseStatus>('mejorable');
    const [rating, setRating] = useState<number>(3);
    const [notes, setNotes] = useState<string>('');
    const [strongPoints, setStrongPoints] = useState<string[]>([]);
    const [improvementAreas, setImprovementAreas] = useState<string[]>([]);
    const [saving, setSaving] = useState(false);

    // Cargar ejercicio y comparación
    useEffect(() => {
        if (open && exerciseId) {
            loadExerciseData();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadExerciseData stable; open/exerciseId triggers
    }, [open, exerciseId]);

    const loadExerciseData = async () => {
        setLoading(true);
        setError(null);
        try {
            // Cargar ejercicio
            const exerciseResponse = await apiService.get<ExerciseData>(`/api/conductor-exercises/${exerciseId}`);
            if (!exerciseResponse.success) {
                throw new Error('No se pudo cargar el ejercicio');
            }
            setExercise(exerciseResponse.data as ExerciseData);

            // Cargar comparación
            const compareResponse = await apiService.get<ComparisonData>(`/api/conductor-exercises/${exerciseId}/compare`);
            if (compareResponse.success) {
                const compData = compareResponse.data as ComparisonData;
                setComparison(compData);

                // Auto-calcular score basado en comparación
                const accuracy = compData.totalCorrectEvents > 0
                    ? (compData.correctEvents / compData.totalCorrectEvents) * 100
                    : 0;
                const calculatedScore = Math.round(accuracy * 0.7 + 30); // Base 30 + hasta 70 por precisión
                setScore(Math.max(0, Math.min(100, calculatedScore)));
            }
        } catch (err: unknown) {
            logger.error('❌ Error cargando ejercicio:', err);
            setError(err instanceof Error ? err.message : 'Error al cargar el ejercicio');
        } finally {
            setLoading(false);
        }
    };

    // Auto-determinar status basado en score
    useEffect(() => {
        if (score >= 80) {
            setStatus('aprobado');
        } else if (score >= 60) {
            setStatus('mejorable');
        } else {
            setStatus('suspendido');
        }
    }, [score]);

    const handleSave = async () => {
        if (!exercise || !notes.trim()) {
            setError('Los comentarios son obligatorios');
            return;
        }

        setSaving(true);
        setError(null);

        try {
            logger.info('📝 Revisando y calificando ejercicio:', {
                exerciseId,
                score,
                status
            });

            const response = await apiService.post(`/api/conductor-exercises/${exerciseId}/review`, {
                score,
                status,
                notes: notes.trim(),
                rating,
                strongPoints: strongPoints.filter(p => p.trim()),
                improvementAreas: improvementAreas.filter(a => a.trim())
            });

            if (response.success) {
                logger.info('✅ Ejercicio revisado y calificado exitosamente');
                onSuccess?.();
                onClose();
            } else {
                throw new Error(response.error || 'Error desconocido');
            }
        } catch (err: unknown) {
            logger.error('❌ Error revisando ejercicio:', err);
            setError(err instanceof Error ? err.message : 'Error al revisar el ejercicio');
        } finally {
            setSaving(false);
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

    if (loading) {
        return (
            <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
                <DialogContent sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
                    <CircularProgress />
                </DialogContent>
            </Dialog>
        );
    }

    if (!exercise) {
        return (
            <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
                <DialogContent>
                    <Alert severity="error">No se pudo cargar el ejercicio</Alert>
                </DialogContent>
            </Dialog>
        );
    }

    const accuracy = comparison && comparison.totalCorrectEvents > 0
        ? (comparison.correctEvents / comparison.totalCorrectEvents) * 100
        : 0;

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="lg"
            fullWidth
            PaperProps={{
                sx: { borderRadius: 2, maxHeight: '90vh' }
            }}
        >
            <DialogTitle sx={{
                bgcolor: 'primary.main',
                color: 'white',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
            }}>
                <Typography variant="h6" component="span">
                    Revisar Ejercicio - {exercise.conductorName || 'Conductor'}
                </Typography>
                <Button onClick={onClose} sx={{ color: 'white' }}>
                    <CloseIcon />
                </Button>
            </DialogTitle>

            <DialogContent sx={{ mt: 2 }}>
                {error && (
                    <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setError(null)}>
                        {error}
                    </Alert>
                )}

                <Grid container spacing={3}>
                    {/* Columna izquierda: Análisis del estudiante */}
                    <Grid item xs={12} md={6}>
                        <Typography variant="h6" gutterBottom>
                            Lo que Identificó el Estudiante
                        </Typography>

                        {/* Estadísticas rápidas */}
                        {comparison && (
                            <Paper sx={{ p: 2, mb: 2, bgcolor: 'background.default' }}>
                                <Typography variant="subtitle2" gutterBottom>
                                    Precisión en Eventos
                                </Typography>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 1 }}>
                                    <LinearProgress
                                        variant="determinate"
                                        value={accuracy}
                                        sx={{ flex: 1, height: 8, borderRadius: 1 }}
                                        color={accuracy >= 80 ? 'success' : accuracy >= 60 ? 'warning' : 'error'}
                                    />
                                    <Typography variant="body2" fontWeight="bold">
                                        {accuracy.toFixed(0)}%
                                    </Typography>
                                </Box>
                                <Typography variant="caption" color="text.secondary">
                                    {comparison.correctEvents} de {comparison.totalCorrectEvents} eventos correctos
                                </Typography>
                            </Paper>
                        )}

                        {/* Eventos identificados */}
                        <Paper sx={{ p: 2, mb: 2 }}>
                            <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
                                Eventos Marcados ({exercise.identifiedEvents.length})
                            </Typography>
                            {exercise.identifiedEvents.length > 0 ? (
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                    {exercise.identifiedEvents.map((eventId) => {
                                        const isCorrect = comparison?.missedEvents?.includes(eventId) === false;
                                        const isFalsePositive = comparison?.falsePositives?.includes(eventId);

                                        return (
                                            <Chip
                                                key={eventId}
                                                label={`Evento ${eventId.slice(0, 8)}...`}
                                                size="small"
                                                icon={isCorrect ? <CheckIcon /> : isFalsePositive ? <CancelIcon /> : undefined}
                                                color={isCorrect ? 'success' : isFalsePositive ? 'error' : 'default'}
                                                variant={isCorrect ? 'filled' : 'outlined'}
                                            />
                                        );
                                    })}
                                </Box>
                            ) : (
                                <Typography variant="body2" color="text.secondary">
                                    No marcó ningún evento
                                </Typography>
                            )}
                        </Paper>

                        {/* Fallos identificados */}
                        <Paper sx={{ p: 2 }}>
                            <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
                                Fallos Escritos ({exercise.identifiedIssues.length})
                            </Typography>
                            {exercise.identifiedIssues.length > 0 ? (
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                    {exercise.identifiedIssues.map((issue, index) => (
                                        <Chip
                                            key={index}
                                            label={issue}
                                            size="small"
                                            color="warning"
                                            variant="outlined"
                                        />
                                    ))}
                                </Box>
                            ) : (
                                <Typography variant="body2" color="text.secondary">
                                    No escribió ningún fallo
                                </Typography>
                            )}
                        </Paper>
                    </Grid>

                    {/* Columna derecha: Comparación y Calificación */}
                    <Grid item xs={12} md={6}>
                        <Typography variant="h6" gutterBottom>
                            Comparación y Calificación
                        </Typography>

                        {/* Eventos perdidos */}
                        {comparison && comparison.missedEvents.length > 0 && (
                            <Alert severity="warning" sx={{ mb: 2 }}>
                                <Typography variant="subtitle2" gutterBottom>
                                    Eventos que se Perdió ({comparison.missedEvents.length})
                                </Typography>
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                    {comparison.missedEvents.map((eventId) => (
                                        <Chip
                                            key={eventId}
                                            label={`Evento ${eventId.slice(0, 8)}...`}
                                            size="small"
                                            color="warning"
                                        />
                                    ))}
                                </Box>
                            </Alert>
                        )}

                        {/* Falsos positivos */}
                        {comparison && comparison.falsePositives.length > 0 && (
                            <Alert severity="error" sx={{ mb: 2 }}>
                                <Typography variant="subtitle2" gutterBottom>
                                    Eventos Incorrectos ({comparison.falsePositives.length})
                                </Typography>
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                                    {comparison.falsePositives.map((eventId) => (
                                        <Chip
                                            key={eventId}
                                            label={`Evento ${eventId.slice(0, 8)}...`}
                                            size="small"
                                            color="error"
                                        />
                                    ))}
                                </Box>
                            </Alert>
                        )}

                        {/* Puntuación */}
                        <Box sx={{ mb: 3 }}>
                            <Typography variant="subtitle2" gutterBottom>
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
                                        { value: 50, label: '50' },
                                        { value: 100, label: '100' }
                                    ]}
                                    sx={{ flex: 1 }}
                                />
                                <Typography
                                    variant="h5"
                                    fontWeight="bold"
                                    sx={{ color: getStatusColor(status), minWidth: '60px', textAlign: 'center' }}
                                >
                                    {score}
                                </Typography>
                            </Box>
                        </Box>

                        {/* Estado */}
                        <Box sx={{ mb: 3 }}>
                            <Typography variant="subtitle2" gutterBottom>
                                Estado
                            </Typography>
                            <RadioGroup
                                row
                                value={status}
                                onChange={(e) => {
                                    const v = e.target.value;
                                    if (isReviewExerciseStatus(v)) setStatus(v);
                                }}
                            >
                                <FormControlLabel
                                    value="aprobado"
                                    control={<Radio />}
                                    label={
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: getStatusColor('aprobado') }}>
                                            <CheckCircleIcon fontSize="small" />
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

                        {/* Rating */}
                        <Box sx={{ mb: 3 }}>
                            <Typography variant="subtitle2" gutterBottom>
                                Valoración
                            </Typography>
                            <Rating
                                value={rating}
                                onChange={(_, value) => setRating(value || 3)}
                                size="large"
                            />
                        </Box>

                        <Divider sx={{ my: 2 }} />

                        {/* Comentarios */}
                        <TextField
                            label="Comentarios del Instructor *"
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
                                    helperText="Aspectos positivos del análisis"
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
                                    helperText="Aspectos a mejorar en futuros ejercicios"
                                />
                            )}
                        />
                    </Grid>
                </Grid>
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
                    disabled={saving || !notes.trim()}
                    startIcon={saving ? <CircularProgress size={20} /> : <SaveIcon />}
                    sx={{
                        bgcolor: getStatusColor(status),
                        '&:hover': {
                            bgcolor: getStatusColor(status),
                            filter: 'brightness(0.9)'
                        }
                    }}
                >
                    {saving ? 'Guardando...' : 'Calificar y Crear Evaluación'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default ReviewExerciseModal;
