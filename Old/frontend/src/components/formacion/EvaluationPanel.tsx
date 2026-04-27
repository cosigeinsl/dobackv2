/**
 * 📊 EvaluationPanel - Panel de evaluación de jornadas
 * 
 * Muestra métricas automáticas y permite anotaciones del instructor:
 * - Puntuación de estabilidad (0-100)
 * - Número de eventos críticos
 * - Tiempo en exceso de velocidad
 * - Comparación con media del equipo
 * - Anotaciones y comentarios
 * 
 * @version 1.0
 * @date 2026-01-12
 */

import AddIcon from '@mui/icons-material/Add';
import CheckIcon from '@mui/icons-material/CheckCircle';
import DeleteIcon from '@mui/icons-material/Delete';
import ExportIcon from '@mui/icons-material/Download';
import ErrorIcon from '@mui/icons-material/Error';
import SpeedIcon from '@mui/icons-material/Speed';
import StarIcon from '@mui/icons-material/Star';
import WarningIcon from '@mui/icons-material/Warning';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemSecondaryAction from '@mui/material/ListItemSecondaryAction';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import Rating from '@mui/material/Rating';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useMemo, useState } from 'react';
import { useSessionsData, useSessionsTimeline } from '../../hooks/useUnifiedDataLoader';

interface EvaluationPanelProps {
    vehicleId: string;
    date: string;
}

interface Annotation {
    id: string;
    timestamp: string;
    text: string;
    type: 'positive' | 'negative' | 'neutral';
    severity?: 'leve' | 'moderado' | 'grave';
}

type StabilitySeverityLabel = 'grave' | 'moderada' | 'leve';

interface StabilityEventWithSeveridad {
    severidad?: string;
}

interface SessionListRowLike {
    id?: string;
    sessionId?: string;
    vehicleId?: string;
    startTime?: string | Date;
}

function getEventSeveridad(e: unknown): string | undefined {
    if (typeof e !== 'object' || e === null) return undefined;
    return (e as StabilityEventWithSeveridad).severidad;
}

function countEventsBySeverity(events: unknown[], s: StabilitySeverityLabel): number {
    return events.filter((e) => getEventSeveridad(e) === s).length;
}

/** Normaliza la respuesta de useSessionsData a un array de sesiones */
function extractSessionsArray(raw: unknown): SessionListRowLike[] {
    if (Array.isArray(raw)) return raw as SessionListRowLike[];
    if (raw && typeof raw === 'object' && 'sessions' in raw) {
        const inner = (raw as { sessions: unknown }).sessions;
        if (Array.isArray(inner)) return inner as SessionListRowLike[];
    }
    return [];
}

// Función para calcular puntuación de estabilidad
const calculateStabilityScore = (events: unknown[], timeline: unknown[]): number => {
    if (!timeline || timeline.length === 0) return 100;
    if (!events || events.length === 0) return 95;

    const graveCount = countEventsBySeverity(events, 'grave');
    const moderadaCount = countEventsBySeverity(events, 'moderada');
    const leveCount = countEventsBySeverity(events, 'leve');

    // Penalizaciones
    const penalty = (graveCount * 15) + (moderadaCount * 5) + (leveCount * 2);
    return Math.max(0, Math.min(100, 100 - penalty));
};

// Función para obtener color según puntuación
const getScoreColor = (score: number): string => {
    if (score >= 80) return '#22c55e'; // Verde
    if (score >= 60) return '#eab308'; // Amarillo
    if (score >= 40) return '#f97316'; // Naranja
    return '#ef4444'; // Rojo
};

// Función para obtener nivel según puntuación
const getScoreLevel = (score: number): string => {
    if (score >= 90) return 'Excelente';
    if (score >= 80) return 'Muy bueno';
    if (score >= 70) return 'Bueno';
    if (score >= 60) return 'Aceptable';
    if (score >= 50) return 'Mejorable';
    return 'Deficiente';
};

export const EvaluationPanel: React.FC<EvaluationPanelProps> = ({
    vehicleId,
    date
}) => {
    const [annotations, setAnnotations] = useState<Annotation[]>([]);
    const [newAnnotation, setNewAnnotation] = useState('');
    const [overallRating, setOverallRating] = useState<number | null>(null);

    // Obtener datos de sesiones
    const { data: sessionsDataRaw } = useSessionsData({
        page: 1,
        limit: 100,
        enabled: !!vehicleId
    });

interface SessionData {
    startTime?: string;
    vehicleId: string;
    id?: string;
    sessionId?: string;
}

    // Asegurar que sessionsData sea siempre un array
    const sessionsData = useMemo(() => extractSessionsArray(sessionsDataRaw), [sessionsDataRaw]);

    // Filtrar sesiones del día y vehículo
    const sessionIds = useMemo(() => {
        return sessionsData
            .filter((s) => {
                const sessionDate = s.startTime ? new Date(s.startTime).toISOString().split('T')[0] : '';
                return s.vehicleId === vehicleId && sessionDate === date;
            })
            .map((s) => s.id || s.sessionId)
            .filter((id): id is string => typeof id === 'string' && id.length > 0);
    }, [sessionsData, vehicleId, date]);

    // Cargar timeline
    const { data: timelineData } = useSessionsTimeline({
        sessionIds,
        enabled: sessionIds.length > 0
    });

    // Tipo para la respuesta del timeline (puede venir en data o en raíz según backend)
    const timelinePayload = (timelineData as { data?: { stabilityEvents?: unknown[]; timeline?: unknown[]; speedViolations?: unknown[] }; stabilityEvents?: unknown[]; timeline?: unknown[]; speedViolations?: unknown[] } | null) ?? null;
    /* eslint-disable react-hooks/exhaustive-deps -- timelineStabilityEvents/Points/SpeedViolations derived from timelinePayload */
    const timelineStabilityEvents = timelinePayload?.stabilityEvents ?? timelinePayload?.data?.stabilityEvents ?? [];
    const timelinePoints = timelinePayload?.timeline ?? timelinePayload?.data?.timeline ?? [];
    const timelineSpeedViolations = timelinePayload?.speedViolations ?? timelinePayload?.data?.speedViolations ?? [];
    /* eslint-enable react-hooks/exhaustive-deps */

    // Calcular métricas
    const metrics = useMemo(() => {
        if (!timelinePayload) {
            return {
                stabilityScore: 0,
                eventCount: { grave: 0, moderada: 0, leve: 0 },
                speedViolations: 0,
                totalPoints: 0,
                duration: 0
            };
        }

        const events = Array.isArray(timelineStabilityEvents) ? timelineStabilityEvents : [];
        const timeline = Array.isArray(timelinePoints) ? timelinePoints : [];
        const speedViolations = Array.isArray(timelineSpeedViolations) ? timelineSpeedViolations : [];

        const lastPoint = timeline.length > 0 ? (timeline[timeline.length - 1] as { tMs?: number })?.tMs : undefined;
        const firstPoint = timeline.length > 0 ? (timeline[0] as { tMs?: number })?.tMs : undefined;
        return {
            stabilityScore: calculateStabilityScore(events, timeline),
            eventCount: {
                grave: countEventsBySeverity(events, 'grave'),
                moderada: countEventsBySeverity(events, 'moderada'),
                leve: countEventsBySeverity(events, 'leve')
            },
            speedViolations: speedViolations.length,
            totalPoints: timeline.length,
            duration: lastPoint != null && firstPoint != null ? Math.round((lastPoint - firstPoint) / 60000) : 0
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- timelineStabilityEvents/Points/SpeedViolations derived from timelinePayload
    }, [timelinePayload, timelineStabilityEvents, timelinePoints, timelineSpeedViolations]);

    // Agregar anotación
    const handleAddAnnotation = () => {
        if (!newAnnotation.trim()) return;

        const annotation: Annotation = {
            id: Date.now().toString(),
            timestamp: new Date().toISOString(),
            text: newAnnotation,
            type: 'neutral'
        };

        setAnnotations([...annotations, annotation]);
        setNewAnnotation('');
    };

    // Eliminar anotación
    const handleDeleteAnnotation = (id: string) => {
        setAnnotations(annotations.filter(a => a.id !== id));
    };

    // Exportar evaluación
    const handleExport = () => {
        const evaluation = {
            vehicleId,
            date,
            metrics,
            overallRating,
            annotations,
            exportedAt: new Date().toISOString()
        };

        const blob = new Blob([JSON.stringify(evaluation, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `evaluacion_${vehicleId}_${date}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    // Sin datos seleccionados
    if (!vehicleId || !date) {
        return (
            <Box sx={{ p: 2, height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Alert severity="info" sx={{ borderRadius: 2 }}>
                    Selecciona un vehículo y fecha para ver la evaluación
                </Alert>
            </Box>
        );
    }

    const scoreColor = getScoreColor(metrics.stabilityScore);
    const scoreLevel = getScoreLevel(metrics.stabilityScore);

    return (
        <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            {/* Header */}
            <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
                <Typography variant="h6" fontWeight="bold">
                    Evaluación
                </Typography>
                <Typography variant="caption" color="text.secondary">
                    {vehicleId} · {date}
                </Typography>
            </Box>

            {/* Contenido scrollable */}
            <Box sx={{ flex: 1, overflow: 'auto', p: 2 }}>
                {/* Puntuación principal */}
                <Paper
                    elevation={0}
                    sx={{
                        p: 2,
                        mb: 2,
                        bgcolor: 'background.default',
                        border: '1px solid',
                        borderColor: 'divider',
                        textAlign: 'center'
                    }}
                >
                    <Typography variant="overline" color="text.secondary">
                        Puntuación de Estabilidad
                    </Typography>
                    <Typography
                        variant="h2"
                        sx={{ fontWeight: 700, color: scoreColor, my: 1 }}
                    >
                        {metrics.stabilityScore}
                    </Typography>
                    <Chip
                        label={scoreLevel}
                        sx={{
                            bgcolor: scoreColor,
                            color: 'white',
                            fontWeight: 'bold'
                        }}
                    />
                    <LinearProgress
                        variant="determinate"
                        value={metrics.stabilityScore}
                        sx={{
                            mt: 2,
                            height: 8,
                            borderRadius: 4,
                            bgcolor: 'action.hover',
                            '& .MuiLinearProgress-bar': {
                                bgcolor: scoreColor,
                                borderRadius: 4
                            }
                        }}
                    />
                </Paper>

                {/* Métricas detalladas */}
                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                    Eventos de Estabilidad
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                    <Chip
                        icon={<ErrorIcon />}
                        label={`${metrics.eventCount.grave} Graves`}
                        color="error"
                        size="small"
                    />
                    <Chip
                        icon={<WarningIcon />}
                        label={`${metrics.eventCount.moderada} Moderados`}
                        color="warning"
                        size="small"
                    />
                    <Chip
                        icon={<CheckIcon />}
                        label={`${metrics.eventCount.leve} Leves`}
                        color="success"
                        size="small"
                    />
                </Box>

                <Divider sx={{ my: 2 }} />

                {/* Otras métricas */}
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <SpeedIcon sx={{ color: 'warning.main', fontSize: 20 }} />
                            <Typography variant="body2">Excesos velocidad</Typography>
                        </Box>
                        <Chip
                            label={metrics.speedViolations}
                            size="small"
                            color={metrics.speedViolations > 3 ? 'error' : 'default'}
                        />
                    </Box>

                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Typography variant="body2">Puntos GPS</Typography>
                        <Typography variant="body2" fontWeight="medium">
                            {metrics.totalPoints.toLocaleString()}
                        </Typography>
                    </Box>

                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Typography variant="body2">Duración</Typography>
                        <Typography variant="body2" fontWeight="medium">
                            {metrics.duration} min
                        </Typography>
                    </Box>
                </Box>

                <Divider sx={{ my: 2 }} />

                {/* Valoración del instructor */}
                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                    Valoración del Instructor
                </Typography>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexWrap: 'wrap' }}>
                    <Rating
                        value={overallRating}
                        onChange={(_, value) => setOverallRating(value)}
                        max={5}
                        size="large"
                        icon={<StarIcon fontSize="inherit" sx={{ color: '#ffc107' }} />}
                        emptyIcon={<StarIcon fontSize="inherit" />}
                    />
                    {overallRating && (
                        <Typography variant="body2" color="text.secondary">
                            ({overallRating}/5)
                        </Typography>
                    )}
                </Box>

                <Divider sx={{ my: 2 }} />

                {/* Anotaciones */}
                <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 1 }}>
                    Anotaciones
                </Typography>
                <Box sx={{ display: 'flex', gap: 1, mb: 2, alignItems: 'center', flexWrap: 'wrap' }}>
                    <TextField
                        fullWidth
                        size="small"
                        placeholder="Añadir comentario..."
                        value={newAnnotation}
                        onChange={(e) => setNewAnnotation(e.target.value)}
                        onKeyPress={(e) => e.key === 'Enter' && handleAddAnnotation()}
                    />
                    <IconButton
                        color="primary"
                        onClick={handleAddAnnotation}
                        disabled={!newAnnotation.trim()}
                        sx={{ minWidth: 44, minHeight: 44 }}
                    >
                        <AddIcon />
                    </IconButton>
                </Box>

                {annotations.length > 0 ? (
                    <List dense sx={{ bgcolor: 'background.default', borderRadius: 2 }}>
                        {annotations.map((annotation) => (
                            <ListItem key={annotation.id}>
                                <ListItemText
                                    primary={annotation.text}
                                    secondary={new Date(annotation.timestamp).toLocaleString()}
                                    primaryTypographyProps={{ variant: 'body2' }}
                                    secondaryTypographyProps={{ variant: 'caption' }}
                                />
                                <ListItemSecondaryAction>
                                    <IconButton
                                        edge="end"
                                        size="small"
                                        onClick={() => handleDeleteAnnotation(annotation.id)}
                                        sx={{ minWidth: 44, minHeight: 44 }}
                                    >
                                        <DeleteIcon fontSize="small" />
                                    </IconButton>
                                </ListItemSecondaryAction>
                            </ListItem>
                        ))}
                    </List>
                ) : (
                    <Typography variant="caption" color="text.secondary">
                        Sin anotaciones
                    </Typography>
                )}
            </Box>

            {/* Footer con exportar */}
            <Box sx={{ p: 2, borderTop: '1px solid', borderColor: 'divider' }}>
                <Button
                    fullWidth
                    variant="outlined"
                    startIcon={<ExportIcon />}
                    onClick={handleExport}
                    sx={{ minHeight: 44 }}
                >
                    Exportar Evaluación
                </Button>
            </Box>
        </Box>
    );
};

export default EvaluationPanel;
