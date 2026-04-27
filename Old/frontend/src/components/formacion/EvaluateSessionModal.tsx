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

export interface SessionItemForEvaluation {
    sessionId: string;
    vehicleId: string;
    vehicleName: string;
    date: string;
    /** Hora de inicio (ISO string) para mostrar en la lista */
    startTime?: string;
    /** Hora de fin (ISO string) para mostrar en la lista */
    endTime?: string;
    duration: number;
    distance: number;
    avgSpeed: number;
    maxSpeed: number;
    eventCount: number;
    rotativoTime?: number;
}

interface EvaluateSessionModalProps {
    open: boolean;
    onClose: () => void;
    /** Una sola sesión (compatibilidad) o null si se usa solo sessionsOfDay */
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
    } | null;
    /** Lista de sesiones del día con detalles; si se pasa, el usuario puede elegir qué sesión(es) evaluar */
    sessionsOfDay?: SessionItemForEvaluation[];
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
    sessionsOfDay,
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
    const [selectedSessionIds, setSelectedSessionIds] = useState<string[]>([]);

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
            if (sessionsOfDay && sessionsOfDay.length > 0) {
                setSelectedSessionIds(sessionsOfDay.map((s) => s.sessionId));
            } else if (sessionData?.sessionId) {
                setSelectedSessionIds([sessionData.sessionId]);
            } else {
                setSelectedSessionIds([]);
            }
        }
    }, [open, loadConductores, sessionsOfDay, sessionData?.sessionId]);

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

    const sessionsToEvaluate = React.useMemo(() => {
        if (sessionsOfDay && sessionsOfDay.length > 0) {
            return sessionsOfDay.filter((s) => selectedSessionIds.includes(s.sessionId));
        }
        if (sessionData && selectedSessionIds.includes(sessionData.sessionId)) {
            return [{
                sessionId: sessionData.sessionId,
                vehicleId: sessionData.vehicleId,
                vehicleName: sessionData.vehicleName,
                date: sessionData.date,
                duration: sessionData.duration,
                distance: sessionData.distance,
                avgSpeed: sessionData.avgSpeed,
                maxSpeed: sessionData.maxSpeed,
                eventCount: sessionData.eventCount,
                rotativoTime: sessionData.rotativoTime
            }];
        }
        return [];
    }, [sessionsOfDay, sessionData, selectedSessionIds]);

    const handleSubmit = async () => {
        if (sessionsToEvaluate.length === 0) {
            setError('Selecciona al menos una sesión para evaluar');
            return;
        }
        try {
            setLoading(true);
            setError(null);

            if (!notes.trim()) {
                setError('Los comentarios son obligatorios');
                return;
            }

            if (!conductorName.trim()) {
                setError('El nombre del conductor es obligatorio');
                return;
            }

            let successCount = 0;
            for (const session of sessionsToEvaluate) {
                const evaluationData = {
                    sessionId: session.sessionId,
                    conductorId,
                    conductorName: conductorName.trim(),
                    score: Number(score),
                    status,
                    rating: Number(rating),
                    notes: notes.trim(),
                    strongPoints: strongPoints.filter(p => p.trim()),
                    improvementAreas: improvementAreas.filter(a => a.trim()),
                    eventCount: session.eventCount || 0,
                    duration: session.duration || 0,
                    vehicleId: session.vehicleId,
                    vehicleName: session.vehicleName,
                    sessionDate: session.date
                };

                const response = await apiService.post('/api/evaluations', evaluationData);
                if (response.success) {
                    successCount += 1;
                } else {
                    throw new Error(response.message || 'Error creando evaluación');
                }
            }

            logger.info('✅ Evaluaciones creadas', { count: successCount });
            if (applyConductorToAllSessionsOfDay && conductorId && sessionIdsOfDay && sessionIdsOfDay.length > 0) {
                try {
                    for (const sid of sessionIdsOfDay) {
                        await apiService.patch(`/api/sessions/${sid}/conductor`, { conductorId });
                    }
                    logger.info('✅ Conductor asignado a todas las sesiones del día', { count: sessionIdsOfDay.length });
                } catch (assignErr: unknown) {
                    logger.warn('No se pudo asignar conductor a todas las sesiones (no crítico):', assignErr);
                }
            }
            onSuccess?.();
            onClose();
        } catch (err: unknown) {
            logger.error('❌ Error creando evaluación:', err);
            setError(err instanceof Error ? err.message : 'Error al crear la evaluación');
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
                <IconButton onClick={onClose} sx={{ color: 'white', minWidth: 44, minHeight: 44 }}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>

            <DialogContent sx={{ p: 3 }}>
                {error && (
                    <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
                        {error}
                    </Alert>
                )}

                {!sessionData && (!sessionsOfDay || sessionsOfDay.length === 0) && (
                    <Box
                        sx={{
                            mb: 2,
                            p: 2,
                            borderRadius: 1,
                            border: '1px solid #fcd34d',
                            bgcolor: '#fffbeb',
                            color: '#92400e'
                        }}
                    >
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            Selecciona un vehículo y un día con sesiones en el visor para poder evaluar.
                        </Typography>
                    </Box>
                )}

                {(sessionData || (sessionsOfDay && sessionsOfDay.length > 0)) && (
                    <>
                {/* Selección de sesiones a evaluar */}
                {sessionsOfDay && sessionsOfDay.length >= 1 && (
                    <Paper elevation={1} sx={{ p: 2, mb: 2, bgcolor: '#f8fafc' }}>
                        <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
                            Sesiones a evaluar
                        </Typography>
                        <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 1 }}>
                            Marca la o las sesiones del día que corresponden a esta evaluación.
                        </Typography>
                        <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
                            <Button
                                size="small"
                                variant="outlined"
                                onClick={() => setSelectedSessionIds(sessionsOfDay.map((s) => s.sessionId))}
                                sx={{ minHeight: 44 }}
                            >
                                Seleccionar todas
                            </Button>
                            <Button
                                size="small"
                                variant="outlined"
                                onClick={() => setSelectedSessionIds([])}
                                sx={{ minHeight: 44 }}
                            >
                                Desmarcar todas
                            </Button>
                        </Box>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
                            {sessionsOfDay.map((s, index) => {
                                const formatTime = (iso?: string) => {
                                    if (!iso) return '';
                                    try {
                                        const d = new Date(iso);
                                        return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
                                    } catch {
                                        return '';
                                    }
                                };
                                const startStr = formatTime(s.startTime);
                                const endStr = formatTime(s.endTime);
                                const timeLabel = startStr && endStr ? `${startStr} - ${endStr}` : startStr || endStr || `Sesión ${index + 1}`;
                                return (
                                    <FormControlLabel
                                        key={s.sessionId}
                                        control={
                                            <Checkbox
                                                checked={selectedSessionIds.includes(s.sessionId)}
                                                onChange={(e) => {
                                                    if (e.target.checked) {
                                                        setSelectedSessionIds((prev) => [...prev, s.sessionId]);
                                                    } else {
                                                        setSelectedSessionIds((prev) => prev.filter((id) => id !== s.sessionId));
                                                    }
                                                }}
                                                color="primary"
                                                size="small"
                                            />
                                        }
                                        label={
                                            <Typography variant="body2">
                                                {timeLabel} — {Math.floor((s.duration || 0) / 60)} min · {(s.distance ?? 0).toFixed(1)} km · {(s.eventCount ?? 0)} eventos
                                            </Typography>
                                        }
                                    />
                                );
                            })}
                        </Box>
                        {selectedSessionIds.length === 0 && (
                            <Typography variant="caption" color="error">
                                Selecciona al menos una sesión
                            </Typography>
                        )}
                    </Paper>
                )}

                {/* Resumen de sesión(es) */}
                <Paper elevation={2} sx={{ p: 2, mb: 3, bgcolor: '#f5f5f5' }}>
                    <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                        📊 Resumen {sessionsToEvaluate.length > 1 ? `(${sessionsToEvaluate.length} sesiones)` : 'de sesión'}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 1 }}>
                        <Chip label={`🚒 ${sessionsToEvaluate[0]?.vehicleName || sessionData?.vehicleName || 'N/A'}`} size="small" />
                        <Chip label={`📅 ${(sessionsToEvaluate[0]?.date || sessionData?.date) ? new Date(sessionsToEvaluate[0]?.date || sessionData?.date || '').toLocaleDateString('es-ES') : 'N/A'}`} size="small" />
                        <Chip label={`⏱️ ${Math.floor((sessionsToEvaluate.reduce((a, s) => a + (s.duration || 0), 0)) / 60)} min`} size="small" />
                        <Chip label={`📍 ${sessionsToEvaluate.reduce((a, s) => a + (s.distance ?? 0), 0).toFixed(1)} km`} size="small" />
                        <Chip label={`🚨 ${sessionsToEvaluate.reduce((a, s) => a + (s.eventCount ?? 0), 0)} eventos`} size="small" color="warning" />
                    </Box>
                </Paper>

                {/* Nombre del conductor - desplegable con búsqueda */}
                <Autocomplete<Conductor | string, false, true, true>
                    options={conductores}
                    getOptionLabel={(option) => (typeof option === 'string' ? option : `${option.name}${option.email ? ` (${option.email})` : ''}`)}
                    value={conductorValue ?? undefined}
                    onChange={(_, newValue) => setConductorValue(newValue ?? null)}
                    isOptionEqualToValue={(option, value) => {
                        if (!value) return false;
                        if (typeof value === 'string') return typeof option !== 'string' && (option.name === value || (option.email ? `${option.name} (${option.email})` === value : false));
                        return typeof option !== 'string' && option.id === value.id;
                    }}
                    freeSolo
                    loading={loadingConductores}
                    filterOptions={(options, { inputValue }) => {
                        const search = inputValue.trim().toLowerCase();
                        if (!search) return options;
                        return options.filter(
                            (c): c is Conductor => typeof c !== 'string' && (
                                c.name.toLowerCase().includes(search) ||
                                (c.email ? c.email.toLowerCase().includes(search) : false) ||
                                (c.dni ? c.dni.toLowerCase().includes(search) : false)
                            )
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
                    <Box sx={{ display: 'flex', alignItems: { xs: 'stretch', sm: 'center' }, flexDirection: { xs: 'column', sm: 'row' }, gap: 2 }}>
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
                        onChange={(e) => {
                            const v = e.target.value;
                            if (v === 'aprobado' || v === 'mejorable' || v === 'suspendido') {
                                setStatus(v);
                            }
                        }}
                        sx={{ flexWrap: 'wrap', gap: { xs: 0, sm: 1 } }}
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
                    onKeyDown={(e) => e.key === ' ' && e.stopPropagation()}
                    InputProps={{ onKeyDown: (e) => e.stopPropagation() }}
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
                    </>
                )}
            </DialogContent>

            <DialogActions sx={{ p: 2, gap: 1, flexWrap: 'wrap' }}>
                <Button onClick={onClose} disabled={loading} sx={{ minHeight: 44 }}>
                    Cancelar
                </Button>
                <Button
                    variant="contained"
                    onClick={handleSubmit}
                    disabled={loading || sessionsToEvaluate.length === 0 || !notes.trim() || !conductorName.trim()}
                    startIcon={loading ? <CircularProgress size={20} /> : getStatusIcon(status)}
                    sx={{
                        minHeight: 44,
                        bgcolor: getStatusColor(status),
                        width: { xs: '100%', sm: 'auto' },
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
