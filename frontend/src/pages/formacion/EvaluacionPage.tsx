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

import React, { useState, useMemo } from 'react';
import {
    Box,
    Grid,
    Paper,
    Typography,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Chip,
    LinearProgress,
    Button,
    Card,
    CardContent,
    Avatar,
    IconButton,
    Tooltip
} from '@mui/material';
import {
    TrendingUp as TrendingUpIcon,
    TrendingDown as TrendingDownIcon,
    TrendingFlat as TrendingFlatIcon,
    Download as DownloadIcon,
    Visibility as ViewIcon,
    Star as StarIcon,
    EmojiEvents as TrophyIcon,
    School as SchoolIcon,
    Timeline as TimelineIcon,
    Assessment as AssessmentIcon
} from '@mui/icons-material';
import { useAuth } from '../../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';

interface Evaluation {
    id: string;
    sessionId: string;
    vehicleId: string;
    vehicleName: string;
    date: string;
    score: number;
    previousScore: number | null;
    eventCount: number;
    duration: number;
    instructorName: string;
    rating: number | null;
    notes?: string;
    status: 'aprobado' | 'mejorable' | 'suspendido';
}

// Datos de ejemplo
const mockEvaluations: Evaluation[] = [
    {
        id: 'eval-1',
        sessionId: 'sess-1',
        vehicleId: 'BOMBA-01',
        vehicleName: 'Bomba Urbana 01',
        date: '2026-01-10',
        score: 85,
        previousScore: 78,
        eventCount: 3,
        duration: 45,
        instructorName: 'García',
        rating: 4,
        notes: 'Buena mejora en control de velocidad',
        status: 'aprobado'
    },
    {
        id: 'eval-2',
        sessionId: 'sess-2',
        vehicleId: 'BOMBA-02',
        vehicleName: 'Bomba Rural 02',
        date: '2026-01-08',
        score: 72,
        previousScore: 75,
        eventCount: 5,
        duration: 38,
        instructorName: 'López',
        rating: 3,
        notes: 'Necesita mejorar frenado suave',
        status: 'mejorable'
    },
    {
        id: 'eval-3',
        sessionId: 'sess-3',
        vehicleId: 'ESCALA-01',
        vehicleName: 'Auto Escala 01',
        date: '2026-01-05',
        score: 55,
        previousScore: null,
        eventCount: 12,
        duration: 28,
        instructorName: 'Martínez',
        rating: 2,
        notes: 'Primera evaluación, muchos eventos críticos',
        status: 'suspendido'
    },
    {
        id: 'eval-4',
        sessionId: 'sess-4',
        vehicleId: 'BOMBA-01',
        vehicleName: 'Bomba Urbana 01',
        date: '2026-01-03',
        score: 78,
        previousScore: 70,
        eventCount: 4,
        duration: 52,
        instructorName: 'García',
        rating: 4,
        status: 'aprobado'
    }
];

const statusConfig = {
    aprobado: { label: 'Aprobado', color: '#22c55e', bgcolor: '#22c55e15' },
    mejorable: { label: 'Mejorable', color: '#f59e0b', bgcolor: '#f59e0b15' },
    suspendido: { label: 'No Superado', color: '#ef4444', bgcolor: '#ef444415' }
};

export const EvaluacionPage: React.FC = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [evaluations] = useState<Evaluation[]>(mockEvaluations);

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

    return (
        <Box sx={{ p: 2, height: '100%', overflow: 'auto', bgcolor: 'background.default' }}>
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
            <Paper elevation={0} sx={{ border: '1px solid', borderColor: 'divider' }}>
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
                            {evaluations.map((evaluation) => {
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
                                            <Tooltip title="Descargar informe">
                                                <IconButton size="small">
                                                    <DownloadIcon />
                                                </IconButton>
                                            </Tooltip>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </TableContainer>
            </Paper>

            {/* Notas del instructor (si hay) */}
            {evaluations.filter(e => e.notes).length > 0 && (
                <Paper elevation={0} sx={{ mt: 3, p: 2, border: '1px solid', borderColor: 'divider' }}>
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
        </Box>
    );
};

export default EvaluacionPage;
