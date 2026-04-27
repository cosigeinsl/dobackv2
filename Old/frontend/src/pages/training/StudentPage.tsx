import React, { useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import RefreshIcon from '@mui/icons-material/Refresh';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { designTokens } from './designTokens';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';
import Typography from '@mui/material/Typography';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import PlayCircleIcon from '@mui/icons-material/PlayCircle';
import ScheduleIcon from '@mui/icons-material/Schedule';
import ErrorIcon from '@mui/icons-material/Error';
import BlockIcon from '@mui/icons-material/Block';
import { toast } from 'react-hot-toast';
import { useTrainingAuth } from '../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, trainingFetch, DEFAULT_NAVIGATION_URL } from '../../config/api';

type RouteStatus = 'DONE' | 'PENDING' | 'RUNNING' | 'FINISHED' | 'ERROR' | 'INVALIDATED';

interface RouteWithStatus {
    id: string;
    code: string;
    name: string;
    order: number;
    routeUrl?: string | null;
    status: RouteStatus;
    sessionId?: string;
    evaluationResult?: 'APTO' | 'SUSPENSO' | null;
}

function toRouteStatus(trainingStatus: string | null): RouteStatus {
    if (!trainingStatus) return 'PENDING';
    if (trainingStatus === 'PROCESSED') return 'DONE';
    return trainingStatus as RouteStatus;
}

export const StudentPage: React.FC = () => {
    const theme = useTheme();
    const isSm = useMediaQuery(theme.breakpoints.up('sm'));
    const isMd = useMediaQuery(theme.breakpoints.up('md'));
    const isLg = useMediaQuery(theme.breakpoints.up('lg'));
    const gridCols = isLg ? 5 : isMd ? 4 : isSm ? 3 : 2;

    const { token, kioskVehicleId, kioskCode } = useTrainingAuth();
    const [routes, setRoutes] = useState<RouteWithStatus[]>([]);
    const [loading, setLoading] = useState(true);
    const [runningSession, setRunningSession] = useState<{ id: string; routeCode: string; routeUrl?: string | null } | null>(null);
    const [finishing, setFinishing] = useState(false);
    const [startingRouteId, setStartingRouteId] = useState<string | null>(null);

    const [fetchError, setFetchError] = useState<string | null>(null);

    const fetchRoutes = useCallback(async () => {
        if (!token) return;
        setFetchError(null);
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.STUDENT_ROUTES, {
                headers: createTrainingAuthHeaders(token),
            });
            if (res.ok) {
                const data = await res.json();
                const raw = (data.routes || []) as Array<{ id: string; code: string; name: string; order: number; routeUrl?: string | null; trainingStatus: string | null; sessionId?: string; evaluationResult?: 'APTO' | 'SUSPENSO' | null }>;
                const list: RouteWithStatus[] = raw.map((r) => ({
                    ...r,
                    status: toRouteStatus(r.trainingStatus),
                    evaluationResult: r.evaluationResult ?? null,
                }));
                setRoutes(list);
                const running = list.find((r) => r.status === 'RUNNING');
                if (running?.sessionId) {
                    setRunningSession({ id: running.sessionId, routeCode: running.code, routeUrl: running.routeUrl });
                } else {
                    setRunningSession(null);
                }
            } else {
                const err = await res.json().catch(() => ({}));
                setFetchError(err.error || 'Error al cargar rutas');
                setRoutes([]);
            }
        } catch {
            setFetchError('Error de conexión');
            setRoutes([]);
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        fetchRoutes();
    }, [fetchRoutes]);

    const handleStart = useCallback(
        async (routeId: string, routeCode: string, routeUrl?: string | null) => {
            if (!token || startingRouteId) return;
            setStartingRouteId(routeId);
            try {
                const body: { routeId: string; kioskVehicleId?: string; kioskCode?: string } = { routeId };
                if (kioskVehicleId) body.kioskVehicleId = kioskVehicleId;
                if (kioskCode) body.kioskCode = kioskCode;
                const res = await trainingFetch(TRAINING_ENDPOINTS.STUDENT_SESSIONS_START, {
                    method: 'POST',
                    headers: createTrainingAuthHeaders(token),
                    body: JSON.stringify(body),
                });
                const data = await res.json();
                if (res.ok && data.session) {
                    setRunningSession({ id: data.session.id, routeCode, routeUrl: routeUrl ?? null });
                    fetchRoutes();
                } else {
                    if (res.status === 409) {
                        toast.error('Ya hay una sesión en curso');
                    } else {
                        toast.error(data.error || 'Error al iniciar');
                    }
                }
            } catch {
                toast.error('Error de conexión');
            } finally {
                setStartingRouteId(null);
            }
        },
        [token, startingRouteId, fetchRoutes, kioskVehicleId, kioskCode]
    );

    const [justFinished, setJustFinished] = useState<{ routeCode: string } | null>(null);
    const [finishConfirm, setFinishConfirm] = useState<{ forceFinish: boolean } | null>(null);

    const handleFinish = useCallback(async (forceFinish = false) => {
        if (!runningSession || !token) return;
        setFinishing(true);
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.STUDENT_SESSIONS_FINISH(runningSession.id), {
                method: 'POST',
                headers: {
                    ...createTrainingAuthHeaders(token),
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ forceFinish }),
            });
            const data = await res.json();
            if (res.ok) {
                setRunningSession(null);
                fetchRoutes();
                setJustFinished({ routeCode: runningSession.routeCode });
                toast.success('Sesión guardada correctamente');
            } else if (res.status === 409 || (res.status === 400 && (data.error || '').toLowerCase().includes('vehículo'))) {
                toast.error(data.error || 'Apague el vehículo para cerrar sesión');
            } else {
                toast.error(data.error || 'Error al finalizar');
            }
        } catch {
            toast.error('Error de conexión');
        } finally {
            setFinishing(false);
        }
    }, [runningSession, token, fetchRoutes]);

    const handleFinishClick = useCallback((forceFinish: boolean) => {
        setFinishConfirm({ forceFinish });
    }, []);

    const handleFinishConfirm = useCallback(() => {
        if (finishConfirm) {
            handleFinish(finishConfirm.forceFinish);
            setFinishConfirm(null);
        }
    }, [finishConfirm, handleFinish]);

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                <CircularProgress sx={{ color: '#0d47a1' }} />
            </Box>
        );
    }

    if (justFinished) {
        return (
            <Box
                sx={{
                    maxWidth: 420,
                    mx: 'auto',
                    overflowX: 'hidden',
                    textAlign: 'center',
                    py: 4,
                    px: 2,
                    borderRadius: 0,
                    bgcolor: 'background.paper',
                    boxShadow: designTokens.contentCard.boxShadow,
                    border: designTokens.contentCard.border,
                }}
            >
                <CheckCircleIcon sx={{ fontSize: 56, color: 'success.main', mb: 2, filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.1))' }} />
                <Typography variant="h6" gutterBottom fontWeight={600}>
                    Sesión guardada correctamente
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                    La ruta {justFinished.routeCode} se ha finalizado. Los datos se procesarán automáticamente y estarán disponibles para el instructor.
                </Typography>
                <Button
                    variant="contained"
                    onClick={() => setJustFinished(null)}
                    sx={{ minHeight: 44, minWidth: 48, fontWeight: 600, ...designTokens.btnPrimary }}
                >
                    Ver rutas
                </Button>
            </Box>
        );
    }

    if (runningSession) {
        return (
            <Box
                sx={{
                    maxWidth: 420,
                    mx: 'auto',
                    overflowX: 'hidden',
                    p: 2,
                    borderRadius: 0,
                    bgcolor: 'background.paper',
                    boxShadow: designTokens.contentCard.boxShadow,
                    border: designTokens.contentCard.border,
                }}
            >
                <Typography variant="h6" gutterBottom fontWeight={600}>
                    Ruta en curso: {runningSession.routeCode}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                    Abre la navegación en tu dispositivo y finaliza cuando termines.
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                <Button
                    variant="outlined"
                    href={runningSession.routeUrl || DEFAULT_NAVIGATION_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{ minHeight: 48, minWidth: 48 }}
                >
                    Abrir navegación
                </Button>
                <Button
                    variant="contained"
                    onClick={() => handleFinishClick(false)}
                    disabled={finishing}
                    sx={{ minHeight: 48, minWidth: 48, fontWeight: 600, ...designTokens.btnPrimary, borderRadius: 0 }}
                >
                    {finishing ? 'Finalizando...' : 'Finalizar'}
                </Button>
                <Button
                    variant="outlined"
                    color="secondary"
                    onClick={() => handleFinishClick(true)}
                    disabled={finishing}
                    sx={{ minHeight: 48, minWidth: 48 }}
                    title="Simula apagar el motor para finalizar sin vehículo conectado"
                >
                    Apagar motor y finalizar
                </Button>
                </Box>
                <Dialog open={!!finishConfirm} onClose={() => setFinishConfirm(null)} PaperProps={{ sx: { borderRadius: 0 } }}>
                    <DialogTitle sx={{ fontFamily: designTokens.typography.fontFamily, fontWeight: 600 }}>¿Finalizar sesión {runningSession?.routeCode}?</DialogTitle>
                    <DialogContent>
                        <DialogContentText>
                            {finishConfirm?.forceFinish
                                ? 'Se simulará el apagado del motor. ¿Desea finalizar la sesión?'
                                : 'Se guardará la sesión y los datos se procesarán automáticamente.'}
                        </DialogContentText>
                    </DialogContent>
                    <DialogActions sx={{ px: 3, pb: 2, '& .MuiButton-root': { minHeight: 44 } }}>
                        <Button onClick={() => setFinishConfirm(null)} sx={{ borderRadius: 0 }}>Cancelar</Button>
                        <Button onClick={handleFinishConfirm} variant="contained" autoFocus disabled={finishing} sx={{ borderRadius: 2 }}>
                            {finishing ? 'Finalizando...' : 'Sí, finalizar'}
                        </Button>
                    </DialogActions>
                </Dialog>
            </Box>
        );
    }

    const hasRunning = routes.some((r) => r.status === 'RUNNING');

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', width: '100%' }}>
            <Box className="training-content-area" sx={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column', px: { xs: 1.5, sm: 2 }, py: 1.5 }}>
            {fetchError ? (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, flexShrink: 0, p: 1.5, bgcolor: 'background.paper', border: designTokens.contentCard.border, boxShadow: designTokens.contentCard.boxShadow }}>
                    <Typography variant="body2" color="error" sx={{ flex: 1 }}>
                        {fetchError}
                    </Typography>
                    <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        onClick={fetchRoutes}
                        sx={{ minHeight: 36, borderRadius: 0, textTransform: 'none', flexShrink: 0 }}
                    >
                        Reintentar
                    </Button>
                </Box>
            ) : null}
            {routes.length === 0 && !fetchError ? (
                <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{
                        p: 2,
                        bgcolor: 'background.paper',
                        borderRadius: 0,
                        border: designTokens.contentCard.border,
                        boxShadow: designTokens.contentCard.boxShadow,
                    }}
                >
                    No hay rutas disponibles. Contacta al administrador para que configure las rutas de formación en tu organización.
                </Typography>
            ) : null}
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5, flexShrink: 0 }}>
                {hasRunning ? (
                    <Typography variant="body2" color="primary.main" sx={{ fontWeight: 500 }}>
                        Ruta en curso — finaliza antes de iniciar otra
                    </Typography>
                ) : <Box />}
                <Button
                    size="small"
                    variant="text"
                    startIcon={<RefreshIcon sx={{ fontSize: 16 }} />}
                    onClick={fetchRoutes}
                    sx={{ minHeight: 36, borderRadius: 0, textTransform: 'none', color: 'text.secondary', fontSize: '0.75rem', flexShrink: 0 }}
                    aria-label="Actualizar rutas"
                >
                    Actualizar
                </Button>
            </Box>
            <Box
                sx={{
                    flex: 1,
                    minHeight: 0,
                    display: 'grid',
                    gridTemplateColumns: `repeat(${gridCols}, 1fr)`,
                    gridAutoRows: 'minmax(72px, 1fr)',
                    gap: { xs: 1, sm: 1.25 },
                    width: '100%',
                }}
            >
                {routes.map((r) => {
                    const statusConfig =
                        r.status === 'DONE'
                            ? { bg: '#81c784', border: '#2e7d32' }
                            : r.status === 'PENDING'
                            ? { bg: '#bdbdbd', border: '#424242' }
                            : r.status === 'RUNNING'
                            ? { bg: '#ffb74d', border: '#e65100' }
                            : r.status === 'FINISHED'
                            ? { bg: '#4fc3f7', border: '#0277bd' }
                            : r.status === 'ERROR'
                            ? { bg: '#e57373', border: '#c62828' }
                            : { bg: '#9e9e9e', border: '#616161' };
                    return (
                        <Card
                            key={r.id}
                            className="training-route-card"
                            aria-label={`Ruta ${r.code}: ${r.name} — ${r.status === 'DONE' ? 'Completado' : r.status === 'PENDING' ? 'Pendiente' : r.status === 'RUNNING' ? 'En curso' : r.status === 'FINISHED' ? 'Finalizada' : r.status === 'ERROR' ? 'Error' : r.status === 'INVALIDATED' ? 'Anulada' : r.status}`}
                            sx={{
                                '--route-card-bg': statusConfig.bg,
                                minHeight: 0,
                                height: '100%',
                                cursor: r.status === 'PENDING' && !hasRunning ? 'pointer' : 'default',
                                opacity: r.status === 'PENDING' && !hasRunning ? 1 : 0.95,
                                borderLeft: 4,
                                borderColor: statusConfig.border,
                                ...designTokens.card,
                                borderRadius: 0,
                                '&:hover': r.status === 'PENDING' && !hasRunning
                                    ? { boxShadow: '0 4px 12px rgba(0,0,0,0.12)', transform: 'translateY(-2px)' }
                                    : {},
                            }}
                            onClick={() =>
                                r.status === 'PENDING' && !hasRunning && !startingRouteId && handleStart(r.id, r.code, r.routeUrl)
                            }
                        >
                            <CardContent sx={{ textAlign: 'center', py: 1, px: 1, '&:last-child': { pb: 1 }, display: 'flex', flexDirection: 'column', justifyContent: 'center', height: '100%', boxSizing: 'border-box', bgcolor: 'transparent', minHeight: 72 }}>
                                <Typography variant="body2" fontWeight="bold" sx={{ fontSize: { xs: '0.875rem', sm: '0.8rem' }, lineHeight: 1.2 }}>
                                    {r.code}
                                </Typography>
                                <Typography variant="caption" color="text.secondary" display="block" sx={{ fontSize: { xs: '0.7rem', sm: '0.65rem' }, lineHeight: 1.2, mt: 0.25 }}>
                                    {r.name}
                                </Typography>
                                <Box sx={{ mt: 0.5, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 0.25 }}>
                                    {r.status === 'DONE' && (
                                        <>
                                            <CheckCircleIcon sx={{ color: '#2e7d32', fontSize: 16 }} />
                                            <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, color: '#1b5e20' }}>Completado</Typography>
                                        </>
                                    )}
                                    {r.status === 'PENDING' && (
                                        <>
                                            <ScheduleIcon sx={{ color: '#424242', fontSize: 16 }} />
                                            <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, color: '#424242' }}>
                                                {startingRouteId === r.id ? 'Iniciando...' : 'Pendiente'}
                                            </Typography>
                                        </>
                                    )}
                                    {r.status === 'RUNNING' && (
                                        <>
                                            <PlayCircleIcon sx={{ color: '#e65100', fontSize: 16 }} />
                                            <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, color: '#bf360c' }}>En curso</Typography>
                                        </>
                                    )}
                                    {r.status === 'FINISHED' && (
                                        <>
                                            <CheckCircleIcon sx={{ color: '#0277bd', fontSize: 16 }} />
                                            <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, color: '#01579b' }}>Finalizada</Typography>
                                        </>
                                    )}
                                    {r.status === 'ERROR' && (
                                        <>
                                            <ErrorIcon sx={{ color: '#c62828', fontSize: 16 }} />
                                            <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, color: '#b71c1c' }}>Error</Typography>
                                        </>
                                    )}
                                    {r.status === 'INVALIDATED' && (
                                        <>
                                            <BlockIcon sx={{ color: '#616161', fontSize: 16 }} />
                                            <Typography variant="caption" sx={{ fontSize: '0.7rem', fontWeight: 600, color: '#424242' }}>Anulada</Typography>
                                        </>
                                    )}
                                </Box>
                            </CardContent>
                        </Card>
                    );
                })}
            </Box>
            </Box>
        </Box>
    );
};
