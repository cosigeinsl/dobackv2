/**
 * StudentExerciseModal - Modal para que estudiantes hagan ejercicios sobre casos de estudio
 * 
 * Permite a estudiantes:
 * - Reproducir la misión del caso
 * - Marcar eventos críticos
 * - Escribir fallos identificados
 * - Enviar el ejercicio
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import React, { useState, useEffect } from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    TextField,
    Box,
    Typography,
    Alert,
    CircularProgress,
    Autocomplete,
    Chip,
    Paper,
    Divider,
    Checkbox,
    List,
    ListItem,
    ListItemText,
    ListItemButton,
    IconButton
} from '@mui/material';
import {
    Close as CloseIcon,
    Send as SendIcon,
    School as SchoolIcon,
    CheckCircle as CheckIcon,
    PlayArrow as PlayIcon
} from '@mui/icons-material';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';
import { useAuth } from '../../contexts/AuthContext';

interface StudentExerciseModalProps {
    open: boolean;
    onClose: () => void;
    caseStudy: {
        id: string;
        title: string;
        sessionId?: string;
        vehicleId: string;
        vehicleName?: string;
        sessionDate?: string;
    };
    onSuccess?: () => void;
}

const commonIssues = [
    'Exceso de velocidad',
    'Frenada brusca',
    'Curva tomada demasiado rápido',
    'Aceleración brusca',
    'Inclinación peligrosa',
    'No uso del rotativo cuando correspondía',
    'Manejo agresivo',
    'Falta de anticipación',
    'Velocidad inadecuada para condiciones',
    'Cambio de dirección brusco'
];

export const StudentExerciseModal: React.FC<StudentExerciseModalProps> = ({
    open,
    onClose,
    caseStudy,
    onSuccess
}) => {
    const { user } = useAuth();
    const [identifiedEvents, setIdentifiedEvents] = useState<string[]>([]);
    const [identifiedIssues, setIdentifiedIssues] = useState<string[]>([]);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [availableEvents, setAvailableEvents] = useState<Array<{id: string; description: string; severity: string}>>([]);
    const [loadingEvents, setLoadingEvents] = useState(false);

    // Cargar eventos de la sesión
    useEffect(() => {
        if (open && caseStudy.sessionId) {
            loadSessionEvents();
        }
    }, [open, caseStudy.sessionId]);

    const loadSessionEvents = async () => {
        if (!caseStudy.sessionId) return;
        
        setLoadingEvents(true);
        try {
            const response = await apiService.get(`/api/telemetry-v2/sessions/timeline`, {
                params: {
                    sessionIds: caseStudy.sessionId
                }
            });

            if (response.success && response.data?.stabilityEvents) {
                const events = response.data.stabilityEvents.map((e: any) => ({
                    id: e.id || e.anchorIdx?.toString() || Math.random().toString(),
                    description: `${e.tipo || 'Evento'} - ${e.severidad || 'crítico'} - SI: ${e.si?.toFixed(2) || 'N/A'}`,
                    severity: e.severidad || 'medium'
                }));
                setAvailableEvents(events);
                logger.info('✅ Eventos cargados para ejercicio:', events.length);
            } else {
                setAvailableEvents([]);
            }
        } catch (err: any) {
            logger.warn('⚠️ No se pudieron cargar eventos:', err);
            setAvailableEvents([]);
        } finally {
            setLoadingEvents(false);
        }
    };

    const handleSubmit = async () => {
        // Validar que haya identificado algo
        if (identifiedEvents.length === 0 && identifiedIssues.length === 0) {
            setError('Debes identificar al menos un evento crítico o escribir un fallo');
            return;
        }

        setSubmitting(true);
        setError(null);

        try {
            logger.info('📝 Enviando ejercicio de estudiante:', {
                caseStudyId: caseStudy.id,
                identifiedEvents: identifiedEvents.length,
                identifiedIssues: identifiedIssues.length
            });

            const response = await apiService.post('/api/student-exercises', {
                caseStudyId: caseStudy.id,
                studentId: user?.id,
                studentName: user?.name || user?.email,
                identifiedEvents,
                identifiedIssues: identifiedIssues.filter(i => i.trim())
            });

            if (response.success) {
                logger.info('✅ Ejercicio enviado exitosamente');
                
                // Reset form
                setIdentifiedEvents([]);
                setIdentifiedIssues([]);
                
                onSuccess?.();
                onClose();
            } else {
                throw new Error(response.error || 'Error desconocido');
            }
        } catch (err: any) {
            logger.error('❌ Error enviando ejercicio:', err);
            setError(err.message || 'Error al enviar el ejercicio');
        } finally {
            setSubmitting(false);
        }
    };

    const handleOpenVisor = () => {
        // Abrir el visor en una nueva pestaña o navegar
        const params = new URLSearchParams();
        if (caseStudy.vehicleId) params.set('vehicleId', caseStudy.vehicleId);
        if (caseStudy.sessionDate) params.set('date', caseStudy.sessionDate);
        window.open(`/formacion/visor-operativo?${params.toString()}`, '_blank');
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="md"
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
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <SchoolIcon />
                    <Typography variant="h6" component="span">
                        Hacer Ejercicio: {caseStudy.title}
                    </Typography>
                </Box>
                <IconButton onClick={onClose} sx={{ color: 'white' }}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>

            <DialogContent sx={{ mt: 2 }}>
                {error && (
                    <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setError(null)}>
                        {error}
                    </Alert>
                )}

                <Alert severity="info" sx={{ mb: 3, borderRadius: 2 }}>
                    <Typography variant="body2" fontWeight="bold" gutterBottom>
                        Instrucciones:
                    </Typography>
                    <Typography variant="caption" component="div">
                        1. Reproduce la misión en el visor para analizarla
                        <br />
                        2. Marca los eventos críticos que identifiques
                        <br />
                        3. Escribe los fallos principales que detectes
                        <br />
                        4. Envía tu análisis
                    </Typography>
                </Alert>

                {/* Botón para abrir visor */}
                <Paper sx={{ p: 2, mb: 3, bgcolor: 'background.default', border: '1px solid', borderColor: 'divider' }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Box>
                            <Typography variant="body2" fontWeight="bold" gutterBottom>
                                Reproducir Misión
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                Abre el visor operativo para analizar la misión completa
                            </Typography>
                        </Box>
                        <Button
                            variant="outlined"
                            startIcon={<PlayIcon />}
                            onClick={handleOpenVisor}
                        >
                            Abrir Visor
                        </Button>
                    </Box>
                </Paper>

                <Divider sx={{ my: 2 }} />

                {/* Eventos Críticos */}
                <Box sx={{ mb: 3 }}>
                    <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
                        1. Marca los Eventos Críticos que Identifiques:
                    </Typography>
                    {loadingEvents ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}>
                            <CircularProgress size={24} />
                        </Box>
                    ) : availableEvents.length > 0 ? (
                        <>
                            <List dense sx={{ maxHeight: 250, overflow: 'auto', border: '1px solid', borderColor: 'divider', borderRadius: 1, mt: 1 }}>
                                {availableEvents.map((event) => (
                                    <ListItem key={event.id} disablePadding>
                                        <ListItemButton
                                            onClick={() => {
                                                if (identifiedEvents.includes(event.id)) {
                                                    setIdentifiedEvents(identifiedEvents.filter(id => id !== event.id));
                                                } else {
                                                    setIdentifiedEvents([...identifiedEvents, event.id]);
                                                }
                                            }}
                                        >
                                            <Checkbox
                                                checked={identifiedEvents.includes(event.id)}
                                                edge="start"
                                                color={event.severity === 'critical' || event.severity === 'grave' ? 'error' : 'warning'}
                                            />
                                            <ListItemText
                                                primary={event.description}
                                                primaryTypographyProps={{ variant: 'body2' }}
                                            />
                                        </ListItemButton>
                                    </ListItem>
                                ))}
                            </List>
                            {identifiedEvents.length > 0 && (
                                <Typography variant="caption" color="success.main" sx={{ mt: 1, display: 'block' }}>
                                    <CheckIcon sx={{ fontSize: 14, verticalAlign: 'middle', mr: 0.5 }} />
                                    {identifiedEvents.length} evento(s) marcado(s)
                                </Typography>
                            )}
                        </>
                    ) : (
                        <Alert severity="warning" sx={{ mt: 1 }}>
                            No se encontraron eventos en esta sesión. Puedes escribir los fallos que identifiques abajo.
                        </Alert>
                    )}
                </Box>

                <Divider sx={{ my: 2 }} />

                {/* Fallos Identificados */}
                <Box>
                    <Typography variant="subtitle2" fontWeight="bold" gutterBottom>
                        2. Escribe los Fallos Principales que Identifiques:
                    </Typography>
                    <Autocomplete
                        multiple
                        freeSolo
                        options={commonIssues}
                        value={identifiedIssues}
                        onChange={(_, newValue) => setIdentifiedIssues(newValue)}
                        renderTags={(value, getTagProps) =>
                            value.map((option, index) => (
                                <Chip
                                    label={option}
                                    {...getTagProps({ index })}
                                    size="small"
                                    color="warning"
                                />
                            ))
                        }
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                placeholder="Escribe los fallos que identificas en esta misión..."
                                helperText="Puedes seleccionar de la lista o escribir tus propios fallos"
                                sx={{ mt: 1 }}
                            />
                        )}
                    />
                    {identifiedIssues.length > 0 && (
                        <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                            {identifiedIssues.length} fallo(s) identificado(s)
                        </Typography>
                    )}
                </Box>
            </DialogContent>

            <DialogActions sx={{ px: 3, pb: 2 }}>
                <Button
                    onClick={onClose}
                    disabled={submitting}
                    startIcon={<CloseIcon />}
                >
                    Cancelar
                </Button>
                <Button
                    onClick={handleSubmit}
                    variant="contained"
                    disabled={submitting || (identifiedEvents.length === 0 && identifiedIssues.length === 0)}
                    startIcon={submitting ? <CircularProgress size={20} /> : <SendIcon />}
                    color="primary"
                >
                    {submitting ? 'Enviando...' : 'Enviar Ejercicio'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default StudentExerciseModal;
