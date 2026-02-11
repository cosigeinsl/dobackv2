/**
 * 📝 EvaluacionPage - Página de evaluaciones de formación
 * 
 * Página para gestionar las evaluaciones realizadas:
 * - Historial de evaluaciones
 * - Progreso del alumno
 * - Estadísticas generales
 * 
 * @version 1.0
 * @date 2026-01-12
 */

import PersonAddIcon from '@mui/icons-material/PersonAdd';
import AssessmentIcon from '@mui/icons-material/Assessment';
import DownloadIcon from '@mui/icons-material/Download';
import TrophyIcon from '@mui/icons-material/EmojiEvents';
import SchoolIcon from '@mui/icons-material/School';
import StarIcon from '@mui/icons-material/Star';
import TimelineIcon from '@mui/icons-material/Timeline';
import TrendingDownIcon from '@mui/icons-material/TrendingDown';
import TrendingFlatIcon from '@mui/icons-material/TrendingFlat';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import ViewIcon from '@mui/icons-material/Visibility';
import Alert from '@mui/material/Alert';
import Avatar from '@mui/material/Avatar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { AssignConductorModal } from '../../components/formacion';
import { evaluationsService } from '../../services/evaluations';
import { logger } from '../../utils/logger';

interface Evaluation {
    id: string;
    sessionId: string;
    vehicleId?: string;
    vehicleName?: string;
    sessionDate?: string;
    date: string;
    score: number;
    previousScore: number | null;
    eventCount: number;
    duration?: number;
    instructorName: string;
    rating: number | null;
    notes?: string;
    status: 'aprobado' | 'mejorable' | 'suspendido';
}

const statusConfig = {
    aprobado: { label: 'Aprobado', color: '#22c55e', bgcolor: '#22c55e15' },
    mejorable: { label: 'Mejorable', color: '#f59e0b', bgcolor: '#f59e0b15' },
    suspendido: { label: 'No Superado', color: '#ef4444', bgcolor: '#ef444415' }
};

export const EvaluacionPage: React.FC = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [assignConductorOpen, setAssignConductorOpen] = useState(false);
    const [assignConductorSession, setAssignConductorSession] = useState<{ id: string; label: string } | null>(null);

    // Cargar evaluaciones desde la API
    const loadEvaluations = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);

            logger.info('📋 Cargando evaluaciones desde API');
            const result = await evaluationsService.list();

            const transformedEvaluations: Evaluation[] = result.evaluations.map((evaluation, index, arr) => {
                const previousEval = arr.slice(index + 1).find(e =>
                    e.conductorId === evaluation.conductorId ||
                    e.vehicleId === evaluation.vehicleId
                );

                return {
                    id: evaluation.id,
                    sessionId: evaluation.sessionId,
                    vehicleId: evaluation.vehicleId,
                    vehicleName: evaluation.vehicleName || evaluation.vehicleId || 'Sin vehículo',
                    date: evaluation.sessionDate
                        ? new Date(evaluation.sessionDate).toISOString().split('T')[0]
                        : evaluation.createdAt.split('T')[0],
                    sessionDate: evaluation.sessionDate,
                    score: evaluation.score,
                    previousScore: previousEval?.score || null,
                    eventCount: evaluation.eventCount || 0,
                    duration: evaluation.duration,
                    instructorName: user?.name || 'Instructor',
                    rating: evaluation.rating || null,
                    notes: evaluation.notes || undefined,
                    status: evaluation.status
                };
            });

            setEvaluations(transformedEvaluations);
            logger.info('✅ Evaluaciones cargadas', { count: transformedEvaluations.length });
        } catch (err: any) {
            logger.error('❌ Error cargando evaluaciones:', err);
            setError(err.message || 'Error al cargar evaluaciones');
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        loadEvaluations();
    }, [loadEvaluations]);

    // Calcular estadísticas
    const stats = useMemo(() => {
        if (evaluations.length === 0) {
            return { avgScore: 0, totalSessions: 0, improvement: 0, bestScore: 0 };
        }

        const avgScore = Math.round(
            evaluations.reduce((sum, e) => sum + e.score, 0) / evaluations.length
        );

        const withPrevious = evaluations.filter(e => e.previousScore !== null);
        const improvement = withPrevious.length > 0
            ? Math.round(
                withPrevious.reduce((sum, e) => sum + (e.score - (e.previousScore || 0)), 0) / withPrevious.length
            )
            : 0;

        const bestScore = Math.max(...evaluations.map(e => e.score));

        return {
            avgScore,
            totalSessions: evaluations.length,
            improvement,
            bestScore
        };
    }, [evaluations]);

    // Obtener icono de tendencia
    const getTrendIcon = (current: number, previous: number | null) => {
        if (previous === null) return <TrendingFlatIcon sx={{ color: 'text.secondary' }} />;
        const diff = current - previous;
        if (diff > 0) return <TrendingUpIcon sx={{ color: 'success.main' }} />;
        if (diff < 0) return <TrendingDownIcon sx={{ color: 'error.main' }} />;
        return <TrendingFlatIcon sx={{ color: 'text.secondary' }} />;
    };

    if (loading) {
        return (
            <Box sx={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                height: '100%',
                flexDirection: 'column',
                gap: 2
            }}>
                <CircularProgress />
                <Typography variant="body2" color="text.secondary">
                    Cargando evaluaciones...
                </Typography>
            </Box>
        );
    }

    if (error) {
        return (
            <Box sx={{ p: 2 }}>
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error}
                </Alert>
                <Button variant="contained" onClick={() => window.location.reload()}>
                    Reintentar
                </Button>
            </Box>
        );
    }

    return (
        <Box sx={{ p: 3, height: '100%', overflow: 'auto', bgcolor: 'background.default' }}>
            {/* Header */}
            <Box sx={{ mb: 3 }}>
                <Typography variant="h5" fontWeight="bold" gutterBottom>
                    Mis Evaluaciones
                </Typography>
                <Typography variant="body2" color="text.secondary">
                    Historial de evaluaciones y progreso de formación
                </Typography>
            </Box>

            {/* Tarjetas de resumen */}
            <Grid container spacing={2} sx={{ mb: 4 }}>
                <Grid item xs={6} md={3}>
                    <Card sx={{ bgcolor: 'primary.main', color: 'white' }}>
                        <CardContent>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <Box>
                                    <Typography variant="overline" sx={{ opacity: 0.8 }}>
                                        Puntuación Media
                                    </Typography>
                                    <Typography variant="h3" fontWeight="bold">
                                        {stats.avgScore}
                                    </Typography>
                                </Box>
                                <Avatar sx={{ bgcolor: 'rgba(255,255,255,0.2)' }}>
                                    <AssessmentIcon />
                                </Avatar>
                            </Box>
                            <LinearProgress
                                variant="determinate"
                                value={stats.avgScore}
                                sx={{
                                    mt: 2,
                                    bgcolor: 'rgba(255,255,255,0.2)',
                                    '& .MuiLinearProgress-bar': { bgcolor: 'white' }
                                }}
                            />
                        </CardContent>
                    </Card>
                </Grid>

                <Grid item xs={6} md={3}>
                    <Card>
                        <CardContent>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <Box>
                                    <Typography variant="overline" color="text.secondary">
                                        Sesiones Evaluadas
                                    </Typography>
                                    <Typography variant="h3" fontWeight="bold">
                                        {stats.totalSessions}
                                    </Typography>
                                </Box>
                                <Avatar sx={{ bgcolor: 'action.selected' }}>
                                    <TimelineIcon />
                                </Avatar>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>

                <Grid item xs={6} md={3}>
                    <Card sx={{ bgcolor: stats.improvement >= 0 ? '#22c55e15' : '#ef444415' }}>
                        <CardContent>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <Box>
                                    <Typography variant="overline" color="text.secondary">
                                        Mejora Media
                                    </Typography>
                                    <Typography
                                        variant="h3"
                                        fontWeight="bold"
                                        sx={{ color: stats.improvement >= 0 ? '#22c55e' : '#ef4444' }}
                                    >
                                        {stats.improvement > 0 ? '+' : ''}{stats.improvement}
                                    </Typography>
                                </Box>
                                <Avatar sx={{ bgcolor: stats.improvement >= 0 ? '#22c55e' : '#ef4444' }}>
                                    {stats.improvement >= 0 ? <TrendingUpIcon /> : <TrendingDownIcon />}
                                </Avatar>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>

                <Grid item xs={6} md={3}>
                    <Card sx={{ bgcolor: '#ffc10715' }}>
                        <CardContent>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <Box>
                                    <Typography variant="overline" color="text.secondary">
                                        Mejor Puntuación
                                    </Typography>
                                    <Typography variant="h3" fontWeight="bold" sx={{ color: '#f59e0b' }}>
                                        {stats.bestScore}
                                    </Typography>
                                </Box>
                                <Avatar sx={{ bgcolor: '#ffc107' }}>
                                    <TrophyIcon />
                                </Avatar>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>

            {/* Tabla de evaluaciones */}
            <Paper elevation={1} sx={{ border: '1px solid', borderColor: 'divider' }}>
                <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
                    <Typography variant="h6" fontWeight="bold">
                        Historial de Evaluaciones
                    </Typography>
                </Box>
                <TableContainer>
                    <Table>
                        <TableHead>
                            <TableRow>
                                <TableCell>Fecha</TableCell>
                                <TableCell>Vehículo</TableCell>
                                <TableCell align="center">Puntuación</TableCell>
                                <TableCell align="center">Tendencia</TableCell>
                                <TableCell align="center">Eventos</TableCell>
                                <TableCell align="center">Estado</TableCell>
                                <TableCell align="center">Valoración</TableCell>
                                <TableCell>Instructor</TableCell>
                                <TableCell align="right">Acciones</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {evaluations.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={9} align="center" sx={{ py: 4 }}>
                                        <Typography variant="body2" color="text.secondary">
                                            No hay evaluaciones disponibles
                                        </Typography>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                evaluations.map((evaluation) => {
                                    const config = statusConfig[evaluation.status];
                                    return (
                                        <TableRow key={evaluation.id} hover>
                                            <TableCell>
                                                <Typography variant="body2" fontWeight="medium">
                                                    {new Date(evaluation.date).toLocaleDateString()}
                                                </Typography>
                                            </TableCell>
                                            <TableCell>
                                                <Typography variant="body2">
                                                    {evaluation.vehicleName}
                                                </Typography>
                                                <Typography variant="caption" color="text.secondary">
                                                    {evaluation.vehicleId}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="center">
                                                <Typography
                                                    variant="h6"
                                                    fontWeight="bold"
                                                    sx={{ color: config.color }}
                                                >
                                                    {evaluation.score}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="center">
                                                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5 }}>
                                                    {getTrendIcon(evaluation.score, evaluation.previousScore)}
                                                    {evaluation.previousScore !== null && (
                                                        <Typography variant="caption" color="text.secondary">
                                                            ({evaluation.score - evaluation.previousScore > 0 ? '+' : ''}
                                                            {evaluation.score - evaluation.previousScore})
                                                        </Typography>
                                                    )}
                                                </Box>
                                            </TableCell>
                                            <TableCell align="center">
                                                <Chip
                                                    label={evaluation.eventCount}
                                                    size="small"
                                                    color={evaluation.eventCount > 5 ? 'error' : evaluation.eventCount > 3 ? 'warning' : 'success'}
                                                />
                                            </TableCell>
                                            <TableCell align="center">
                                                <Chip
                                                    label={config.label}
                                                    size="small"
                                                    sx={{ bgcolor: config.bgcolor, color: config.color, fontWeight: 'medium' }}
                                                />
                                            </TableCell>
                                            <TableCell align="center">
                                                {evaluation.rating ? (
                                                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                        {[...Array(5)].map((_, i) => (
                                                            <StarIcon
                                                                key={i}
                                                                sx={{
                                                                    fontSize: 16,
                                                                    color: i < evaluation.rating! ? '#ffc107' : 'action.disabled'
                                                                }}
                                                            />
                                                        ))}
                                                    </Box>
                                                ) : (
                                                    <Typography variant="caption" color="text.secondary">
                                                        Sin valorar
                                                    </Typography>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <Typography variant="body2">
                                                    {evaluation.instructorName}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="right">
                                                <Tooltip title="Ver sesión">
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => navigate(`/formacion/visor?session=${evaluation.sessionId}`)}
                                                    >
                                                        <ViewIcon />
                                                    </IconButton>
                                                </Tooltip>
                                                <Tooltip title="Asignar conductor">
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => {
                                                            setAssignConductorSession({
                                                                id: evaluation.sessionId,
                                                                label: `${evaluation.vehicleName || evaluation.vehicleId} - ${new Date(evaluation.date).toLocaleDateString()}`
                                                            });
                                                            setAssignConductorOpen(true);
                                                        }}
                                                    >
                                                        <PersonAddIcon />
                                                    </IconButton>
                                                </Tooltip>
                                                <Tooltip title="Descargar informe">
                                                    <IconButton size="small">
                                                        <DownloadIcon />
                                                    </IconButton>
                                                </Tooltip>
                                            </TableCell>
                                        </TableRow>
                                    );
                                }))}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Paper>

            {/* Notas del instructor (si hay) */}
            {evaluations.filter(e => e.notes).length > 0 && (
                <Paper elevation={1} sx={{ mt: 3, p: 2, border: '1px solid', borderColor: 'divider' }}>
                    <Typography variant="h6" fontWeight="bold" gutterBottom>
                        <SchoolIcon sx={{ mr: 1, verticalAlign: 'middle' }} />
                        Comentarios del Instructor
                    </Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2 }}>
                        {evaluations.filter(e => e.notes).map((evaluation) => (
                            <Box
                                key={evaluation.id}
                                sx={{
                                    p: 2,
                                    bgcolor: 'background.default',
                                    borderRadius: 2,
                                    borderLeft: '4px solid',
                                    borderColor: statusConfig[evaluation.status].color
                                }}
                            >
                                <Typography variant="body2">{evaluation.notes}</Typography>
                                <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                                    — {evaluation.instructorName} · {new Date(evaluation.date).toLocaleDateString()}
                                </Typography>
                            </Box>
                        ))}
                    </Box>
                </Paper>
            )}

            {assignConductorSession && (
                <AssignConductorModal
                    open={assignConductorOpen}
                    onClose={() => {
                        setAssignConductorOpen(false);
                        setAssignConductorSession(null);
                    }}
                    sessionId={assignConductorSession.id}
                    sessionLabel={assignConductorSession.label}
                    onSuccess={() => loadEvaluations()}
                />
            )}
        </Box>
    );
};

export default EvaluacionPage;
