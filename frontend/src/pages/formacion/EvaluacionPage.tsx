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

            // Deduplicar: por id y por clave compuesta (date+vehicleId+score+notes) para capturar duplicados lógicos
            const seenIds = new Set<string>();
            const seenKeys = new Set<string>();
            const deduped = transformedEvaluations.filter((e) => {
                if (seenIds.has(e.id)) return false;
                const compositeKey = `${e.date}-${e.vehicleId || ''}-${e.score}-${(e.notes || '').slice(0, 50)}`;
                if (seenKeys.has(compositeKey)) return false;
                seenIds.add(e.id);
                seenKeys.add(compositeKey);
                return true;
            });

            setEvaluations(deduped);
            if (deduped.length < transformedEvaluations.length) {
                logger.info('✅ Evaluaciones cargadas (duplicados filtrados)', {
                    original: transformedEvaluations.length,
                    deduped: deduped.length
                });
            } else {
                logger.info('✅ Evaluaciones cargadas', { count: deduped.length });
            }
        } catch (err: unknown) {
            logger.error('❌ Error cargando evaluaciones:', err);
            setError(err instanceof Error ? err.message : 'Error al cargar evaluaciones');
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
                gap: 2,
                bgcolor: '#f8fafc'
            }}>
                <CircularProgress size={32} sx={{ color: 'primary.main' }} />
                <Typography variant="body2" color="text.secondary">
                    Cargando evaluaciones...
                </Typography>
            </Box>
        );
    }

    if (error) {
        return (
            <Box sx={{ p: 3, bgcolor: '#f8fafc', minHeight: '100%' }}>
                <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setError(null)}>
                    {error}
                </Alert>
                <Button variant="contained" size="small" onClick={() => window.location.reload()} sx={{ borderRadius: 2, minHeight: 44 }}>
                    Reintentar
                </Button>
            </Box>
        );
    }

    const cardSx = {
        borderRadius: 2,
        border: '1px solid',
        borderColor: 'rgba(0,0,0,0.06)',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        transition: 'box-shadow 0.15s ease, border-color 0.15s ease',
        '&:hover': { boxShadow: '0 2px 8px rgba(0,0,0,0.06)' }
    };

    return (
        <Box sx={{ p: { xs: 2, sm: 3 }, height: '100%', overflow: 'auto', bgcolor: '#f8fafc' }}>
            {/* Header */}
            <Box sx={{ mb: 4 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 0.5, flexWrap: 'wrap' }}>
                    <AssessmentIcon sx={{ color: 'primary.main', fontSize: 28 }} />
                    <Typography variant="h5" fontWeight={600} color="text.primary" letterSpacing="-0.02em">
                        Mis Evaluaciones
                    </Typography>
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ ml: { xs: 0, sm: 4.5 } }}>
                    Historial de evaluaciones y progreso de formación
                </Typography>
            </Box>

            {/* Tarjetas de resumen */}
            <Grid container spacing={2} sx={{ mb: 4 }}>
                <Grid item xs={6} md={3}>
                    <Card sx={{ ...cardSx, bgcolor: 'primary.main', color: 'white', borderColor: 'transparent' }}>
                        <CardContent sx={{ py: 2.5, '&:last-child': { pb: 2.5 } }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <Box>
                                    <Typography variant="overline" sx={{ opacity: 0.85, letterSpacing: 0.8, fontSize: '0.7rem' }}>
                                        Puntuación Media
                                    </Typography>
                                    <Typography variant="h3" fontWeight={700} sx={{ mt: 0.5, letterSpacing: '-0.03em' }}>
                                        {stats.avgScore}
                                    </Typography>
                                </Box>
                                <Avatar sx={{ bgcolor: 'rgba(255,255,255,0.2)', width: 44, height: 44 }}>
                                    <AssessmentIcon sx={{ fontSize: 24 }} />
                                </Avatar>
                            </Box>
                            <LinearProgress
                                variant="determinate"
                                value={stats.avgScore}
                                sx={{
                                    mt: 2,
                                    height: 6,
                                    borderRadius: 3,
                                    bgcolor: 'rgba(255,255,255,0.25)',
                                    '& .MuiLinearProgress-bar': { bgcolor: 'white', borderRadius: 3 }
                                }}
                            />
                        </CardContent>
                    </Card>
                </Grid>

                <Grid item xs={6} md={3}>
                    <Card sx={cardSx}>
                        <CardContent sx={{ py: 2.5, '&:last-child': { pb: 2.5 } }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <Box>
                                    <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.8, fontSize: '0.7rem' }}>
                                        Sesiones Evaluadas
                                    </Typography>
                                    <Typography variant="h3" fontWeight={700} color="text.primary" sx={{ mt: 0.5, letterSpacing: '-0.03em' }}>
                                        {stats.totalSessions}
                                    </Typography>
                                </Box>
                                <Avatar sx={{ bgcolor: 'rgba(25,118,210,0.1)', width: 44, height: 44 }}>
                                    <TimelineIcon sx={{ color: 'primary.main', fontSize: 24 }} />
                                </Avatar>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>

                <Grid item xs={6} md={3}>
                    <Card sx={{ ...cardSx, bgcolor: stats.improvement >= 0 ? 'rgba(34,197,94,0.06)' : 'rgba(239,68,68,0.06)' }}>
                        <CardContent sx={{ py: 2.5, '&:last-child': { pb: 2.5 } }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <Box>
                                    <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.8, fontSize: '0.7rem' }}>
                                        Mejora Media
                                    </Typography>
                                    <Typography
                                        variant="h3"
                                        fontWeight={700}
                                        sx={{ mt: 0.5, letterSpacing: '-0.03em', color: stats.improvement >= 0 ? '#16a34a' : '#dc2626' }}
                                    >
                                        {stats.improvement > 0 ? '+' : ''}{stats.improvement}
                                    </Typography>
                                </Box>
                                <Avatar sx={{ bgcolor: stats.improvement >= 0 ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)', width: 44, height: 44 }}>
                                    {stats.improvement >= 0 ? <TrendingUpIcon sx={{ color: '#16a34a', fontSize: 24 }} /> : <TrendingDownIcon sx={{ color: '#dc2626', fontSize: 24 }} />}
                                </Avatar>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>

                <Grid item xs={6} md={3}>
                    <Card sx={{ ...cardSx, bgcolor: 'rgba(245,158,11,0.06)' }}>
                        <CardContent sx={{ py: 2.5, '&:last-child': { pb: 2.5 } }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <Box>
                                    <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.8, fontSize: '0.7rem' }}>
                                        Mejor Puntuación
                                    </Typography>
                                    <Typography variant="h3" fontWeight={700} sx={{ mt: 0.5, letterSpacing: '-0.03em', color: '#d97706' }}>
                                        {stats.bestScore}
                                    </Typography>
                                </Box>
                                <Avatar sx={{ bgcolor: 'rgba(245,158,11,0.15)', width: 44, height: 44 }}>
                                    <TrophyIcon sx={{ color: '#d97706', fontSize: 24 }} />
                                </Avatar>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>

            {/* Tarjetas de resumen */}
            <Grid container spacing={2} sx={{ mb: 4 }}>
                <Grid item xs={6} md={3}>
                    <Card sx={{ ...cardSx, bgcolor: 'primary.main', color: 'white', borderColor: 'transparent' }}>
                        <CardContent sx={{ py: 2.5, '&:last-child': { pb: 2.5 } }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <Box>
                                    <Typography variant="overline" sx={{ opacity: 0.85, letterSpacing: 0.8, fontSize: '0.7rem' }}>
                                        Puntuación Media
                                    </Typography>
                                    <Typography variant="h3" fontWeight={700} sx={{ mt: 0.5, letterSpacing: '-0.03em', fontSize: { xs: '1.75rem', md: '3rem' } }}>
                                        {stats.avgScore}
                                    </Typography>
                                </Box>
                                <Avatar sx={{ bgcolor: 'rgba(255,255,255,0.2)', width: 44, height: 44 }}>
                                    <AssessmentIcon sx={{ fontSize: 24 }} />
                                </Avatar>
                            </Box>
                            <LinearProgress
                                variant="determinate"
                                value={stats.avgScore}
                                sx={{
                                    mt: 2,
                                    height: 6,
                                    borderRadius: 3,
                                    bgcolor: 'rgba(255,255,255,0.25)',
                                    '& .MuiLinearProgress-bar': { bgcolor: 'white', borderRadius: 3 }
                                }}
                            />
                        </CardContent>
                    </Card>
                </Grid>

                <Grid item xs={6} md={3}>
                    <Card sx={cardSx}>
                        <CardContent sx={{ py: 2.5, '&:last-child': { pb: 2.5 } }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <Box>
                                    <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.8, fontSize: '0.7rem' }}>
                                        Sesiones Evaluadas
                                    </Typography>
                                    <Typography variant="h3" fontWeight={700} color="text.primary" sx={{ mt: 0.5, letterSpacing: '-0.03em', fontSize: { xs: '1.75rem', md: '3rem' } }}>
                                        {stats.totalSessions}
                                    </Typography>
                                </Box>
                                <Avatar sx={{ bgcolor: 'rgba(25,118,210,0.1)', width: 44, height: 44 }}>
                                    <TimelineIcon sx={{ color: 'primary.main', fontSize: 24 }} />
                                </Avatar>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>

                <Grid item xs={6} md={3}>
                    <Card sx={{ ...cardSx, bgcolor: stats.improvement >= 0 ? 'rgba(34,197,94,0.06)' : 'rgba(239,68,68,0.06)' }}>
                        <CardContent sx={{ py: 2.5, '&:last-child': { pb: 2.5 } }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <Box>
                                    <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.8, fontSize: '0.7rem' }}>
                                        Mejora Media
                                    </Typography>
                                    <Typography
                                        variant="h3"
                                        fontWeight={700}
                                        sx={{ mt: 0.5, letterSpacing: '-0.03em', color: stats.improvement >= 0 ? '#16a34a' : '#dc2626', fontSize: { xs: '1.75rem', md: '3rem' } }}
                                    >
                                        {stats.improvement > 0 ? '+' : ''}{stats.improvement}
                                    </Typography>
                                </Box>
                                <Avatar sx={{ bgcolor: stats.improvement >= 0 ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)', width: 44, height: 44 }}>
                                    {stats.improvement >= 0 ? <TrendingUpIcon sx={{ color: '#16a34a', fontSize: 24 }} /> : <TrendingDownIcon sx={{ color: '#dc2626', fontSize: 24 }} />}
                                </Avatar>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>

                <Grid item xs={6} md={3}>
                    <Card sx={{ ...cardSx, bgcolor: 'rgba(245,158,11,0.06)' }}>
                        <CardContent sx={{ py: 2.5, '&:last-child': { pb: 2.5 } }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                <Box>
                                    <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.8, fontSize: '0.7rem' }}>
                                        Mejor Puntuación
                                    </Typography>
                                    <Typography variant="h3" fontWeight={700} sx={{ mt: 0.5, letterSpacing: '-0.03em', color: '#d97706', fontSize: { xs: '1.75rem', md: '3rem' } }}>
                                        {stats.bestScore}
                                    </Typography>
                                </Box>
                                <Avatar sx={{ bgcolor: 'rgba(245,158,11,0.15)', width: 44, height: 44 }}>
                                    <TrophyIcon sx={{ color: '#d97706', fontSize: 24 }} />
                                </Avatar>
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>

            {/* Historial de Evaluaciones */}
            <Paper
                elevation={0}
                sx={{
                    borderRadius: 2,
                    border: '1px solid',
                    borderColor: 'rgba(0,0,0,0.06)',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
                    overflow: 'hidden'
                }}
            >
                <Box sx={{ px: { xs: 2, sm: 3 }, py: 2, borderBottom: '1px solid', borderColor: 'rgba(0,0,0,0.06)', bgcolor: '#fafbfc' }}>
                    <Typography variant="subtitle1" fontWeight={600} color="text.primary">
                        Historial de Evaluaciones
                    </Typography>
                </Box>

                {/* Tabla — solo visible en md+ */}
                <Box sx={{ display: { xs: 'none', md: 'block' } }}>
                    <TableContainer data-tour="evaluacion-list">
                        <Table size="medium">
                            <TableHead>
                                <TableRow sx={{ bgcolor: 'transparent' }}>
                                    <TableCell sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Fecha</TableCell>
                                    <TableCell sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Vehículo</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Puntuación</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Tendencia</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Eventos</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Estado</TableCell>
                                    <TableCell align="center" sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Valoración</TableCell>
                                    <TableCell sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Instructor</TableCell>
                                    <TableCell align="right" sx={{ fontWeight: 600, color: 'text.secondary', fontSize: '0.8rem', py: 2 }}>Acciones</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {evaluations.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={9} align="center" sx={{ py: 8 }}>
                                            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                                                <AssessmentIcon sx={{ fontSize: 48, color: 'action.disabled' }} />
                                                <Typography variant="body2" color="text.secondary">
                                                    No hay evaluaciones disponibles
                                                </Typography>
                                                <Typography variant="caption" color="text.secondary">
                                                    Las evaluaciones aparecerán aquí cuando completes sesiones
                                                </Typography>
                                            </Box>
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
                                                    <Typography variant="body2">{evaluation.vehicleName}</Typography>
                                                    <Typography variant="caption" color="text.secondary">{evaluation.vehicleId}</Typography>
                                                </TableCell>
                                                <TableCell align="center">
                                                    <Typography variant="h6" fontWeight="bold" sx={{ color: config.color }}>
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
                                                        sx={{
                                                            bgcolor: evaluation.eventCount > 5 ? 'rgba(239,68,68,0.1)' : evaluation.eventCount > 3 ? 'rgba(245,158,11,0.1)' : 'rgba(34,197,94,0.1)',
                                                            color: evaluation.eventCount > 5 ? '#dc2626' : evaluation.eventCount > 3 ? '#d97706' : '#16a34a',
                                                            fontWeight: 500,
                                                            border: 'none'
                                                        }}
                                                    />
                                                </TableCell>
                                                <TableCell align="center">
                                                    <Chip
                                                        label={config.label}
                                                        size="small"
                                                        sx={{ bgcolor: config.bgcolor, color: config.color, fontWeight: 500, border: 'none', fontSize: '0.75rem' }}
                                                    />
                                                </TableCell>
                                                <TableCell align="center">
                                                    {evaluation.rating ? (
                                                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                            {[...Array(5)].map((_, i) => (
                                                                <StarIcon key={i} sx={{ fontSize: 16, color: i < (evaluation.rating ?? 0) ? '#ffc107' : 'action.disabled' }} />
                                                            ))}
                                                        </Box>
                                                    ) : (
                                                        <Typography variant="caption" color="text.secondary">Sin valorar</Typography>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <Typography variant="body2">{evaluation.instructorName}</Typography>
                                                </TableCell>
                                                <TableCell align="right">
                                                    <Tooltip title="Ver sesión">
                                                        <IconButton
                                                            size="small"
                                                            sx={{ width: 44, height: 44 }}
                                                            onClick={() => navigate(`/formacion/visor?session=${evaluation.sessionId}`)}
                                                        >
                                                            <ViewIcon sx={{ fontSize: 18 }} />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Asignar conductor">
                                                        <IconButton
                                                            size="small"
                                                            sx={{ width: 44, height: 44 }}
                                                            onClick={() => {
                                                                setAssignConductorSession({
                                                                    id: evaluation.sessionId,
                                                                    label: `${evaluation.vehicleName || evaluation.vehicleId} - ${new Date(evaluation.date).toLocaleDateString()}`
                                                                });
                                                                setAssignConductorOpen(true);
                                                            }}
                                                        >
                                                            <PersonAddIcon sx={{ fontSize: 18 }} />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Descargar informe">
                                                        <IconButton size="small" sx={{ width: 44, height: 44 }}>
                                                            <DownloadIcon sx={{ fontSize: 18 }} />
                                                        </IconButton>
                                                    </Tooltip>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </Box>

                {/* Cards móvil — solo visible en xs/sm */}
                <Box sx={{ display: { xs: 'flex', md: 'none' }, flexDirection: 'column', gap: 0 }} data-tour="evaluacion-list">
                    {evaluations.length === 0 ? (
                        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, py: 6 }}>
                            <AssessmentIcon sx={{ fontSize: 48, color: 'action.disabled' }} />
                            <Typography variant="body2" color="text.secondary">No hay evaluaciones disponibles</Typography>
                            <Typography variant="caption" color="text.secondary" textAlign="center">
                                Las evaluaciones aparecerán aquí cuando completes sesiones
                            </Typography>
                        </Box>
                    ) : (
                        evaluations.map((evaluation, idx) => {
                            const config = statusConfig[evaluation.status];
                            return (
                                <Box
                                    key={evaluation.id}
                                    sx={{
                                        px: 2,
                                        py: 2,
                                        borderBottom: idx < evaluations.length - 1 ? '1px solid rgba(0,0,0,0.06)' : 'none',
                                    }}
                                >
                                    {/* Fila 1: fecha + vehículo + puntuación */}
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 1 }}>
                                        <Box>
                                            <Typography variant="body2" fontWeight={600} color="text.primary">
                                                {evaluation.vehicleName}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {new Date(evaluation.date).toLocaleDateString()} · {evaluation.instructorName}
                                            </Typography>
                                        </Box>
                                        <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
                                            <Typography variant="h5" fontWeight={700} sx={{ color: config.color, lineHeight: 1 }}>
                                                {evaluation.score}
                                            </Typography>
                                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 0.25, mt: 0.25 }}>
                                                {getTrendIcon(evaluation.score, evaluation.previousScore)}
                                                {evaluation.previousScore !== null && (
                                                    <Typography variant="caption" color="text.secondary">
                                                        {evaluation.score - evaluation.previousScore > 0 ? '+' : ''}
                                                        {evaluation.score - evaluation.previousScore}
                                                    </Typography>
                                                )}
                                            </Box>
                                        </Box>
                                    </Box>

                                    {/* Fila 2: chips estado + eventos + estrellas */}
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
                                        <Chip
                                            label={config.label}
                                            size="small"
                                            sx={{ bgcolor: config.bgcolor, color: config.color, fontWeight: 500, border: 'none', fontSize: '0.72rem' }}
                                        />
                                        <Chip
                                            label={`${evaluation.eventCount} eventos`}
                                            size="small"
                                            sx={{
                                                bgcolor: evaluation.eventCount > 5 ? 'rgba(239,68,68,0.1)' : evaluation.eventCount > 3 ? 'rgba(245,158,11,0.1)' : 'rgba(34,197,94,0.1)',
                                                color: evaluation.eventCount > 5 ? '#dc2626' : evaluation.eventCount > 3 ? '#d97706' : '#16a34a',
                                                fontWeight: 500,
                                                border: 'none',
                                                fontSize: '0.72rem'
                                            }}
                                        />
                                        {evaluation.rating ? (
                                            <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                                {[...Array(5)].map((_, i) => (
                                                    <StarIcon key={i} sx={{ fontSize: 14, color: i < (evaluation.rating ?? 0) ? '#ffc107' : 'action.disabled' }} />
                                                ))}
                                            </Box>
                                        ) : null}
                                    </Box>

                                    {/* Fila 3: botones de acción */}
                                    <Box sx={{ display: 'flex', gap: 0.5 }}>
                                        <Tooltip title="Ver sesión">
                                            <IconButton
                                                size="small"
                                                sx={{ width: 44, height: 44, bgcolor: 'rgba(0,0,0,0.03)', borderRadius: 1 }}
                                                onClick={() => navigate(`/formacion/visor?session=${evaluation.sessionId}`)}
                                            >
                                                <ViewIcon sx={{ fontSize: 18 }} />
                                            </IconButton>
                                        </Tooltip>
                                        <Tooltip title="Asignar conductor">
                                            <IconButton
                                                size="small"
                                                sx={{ width: 44, height: 44, bgcolor: 'rgba(0,0,0,0.03)', borderRadius: 1 }}
                                                onClick={() => {
                                                    setAssignConductorSession({
                                                        id: evaluation.sessionId,
                                                        label: `${evaluation.vehicleName || evaluation.vehicleId} - ${new Date(evaluation.date).toLocaleDateString()}`
                                                    });
                                                    setAssignConductorOpen(true);
                                                }}
                                            >
                                                <PersonAddIcon sx={{ fontSize: 18 }} />
                                            </IconButton>
                                        </Tooltip>
                                        <Tooltip title="Descargar informe">
                                            <IconButton size="small" sx={{ width: 44, height: 44, bgcolor: 'rgba(0,0,0,0.03)', borderRadius: 1 }}>
                                                <DownloadIcon sx={{ fontSize: 18 }} />
                                            </IconButton>
                                        </Tooltip>
                                    </Box>
                                </Box>
                            );
                        })
                    )}
                </Box>
            </Paper>

            {/* Notas del instructor (si hay) */}
            {evaluations.filter(e => e.notes).length > 0 && (
                <Paper
                    elevation={0}
                    sx={{
                        mt: 3,
                        p: 3,
                        borderRadius: 2,
                        border: '1px solid',
                        borderColor: 'rgba(0,0,0,0.06)',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                        <SchoolIcon sx={{ color: 'primary.main', fontSize: 22 }} />
                        <Typography variant="subtitle1" fontWeight={600} color="text.primary">
                            Comentarios del Instructor
                        </Typography>
                    </Box>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {evaluations.filter(e => e.notes).map((evaluation) => (
                            <Box
                                key={evaluation.id}
                                sx={{
                                    p: 2,
                                    bgcolor: '#fafbfc',
                                    borderRadius: 1.5,
                                    borderLeft: '3px solid',
                                    borderColor: statusConfig[evaluation.status].color
                                }}
                            >
                                <Typography variant="body2" sx={{ lineHeight: 1.6 }}>{evaluation.notes}</Typography>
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
