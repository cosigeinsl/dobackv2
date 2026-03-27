import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import ReplayIcon from '@mui/icons-material/Replay';
import VisibilityIcon from '@mui/icons-material/Visibility';
import WarningIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useCallback, useState } from 'react';
import { toast } from 'react-hot-toast';
import { useNavigate, useParams } from 'react-router-dom';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, trainingFetch } from '../../../config/api';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { useTrainingStudentDetail, type StudentDetail as _StudentDetail, type TrainingStatus } from '../../../hooks/useTrainingStudentDetail';
import { designTokens } from '../designTokens';
import { PageHeader } from '../components/PageHeader';
import Paper from '@mui/material/Paper';


function StatusBadge({ status, hasMetrics, matcheddistance }: { status: TrainingStatus | null; hasMetrics: boolean; matcheddistance?: number }) {
    if (!status) return null;
    if (status === 'RUNNING' && hasMetrics) {
        return (
            <Chip
                label="Datos recibidos (pendiente de finalizar)"
                size="small"
                color="info"
                variant="outlined"
                sx={{ fontSize: '0.7rem' }}
            />
        );
    }
    if (status === 'RUNNING') {
        return (
            <Chip label="En curso" size="small" color="default" variant="outlined" sx={{ fontSize: '0.7rem' }} />
        );
    }
    if (status === 'FINISHED') {
        return (
            <Chip label="Finalizado" size="small" color="warning" variant="outlined" sx={{ fontSize: '0.7rem' }} />
        );
    }
    if (status === 'PROCESSED') {
        return (
            <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                <Chip label="Completado ✓" size="small" color="success" sx={{ fontSize: '0.7rem' }} />
                {matcheddistance != null && matcheddistance > 0 && (
                    <Typography variant="caption" color="text.secondary" sx={{ ml: 0.5 }}>
                        {Math.round(matcheddistance)}m
                    </Typography>
                )}
            </Box>
        );
    }
    if (status === 'ERROR') {
        return <Chip label="Error" size="small" color="error" sx={{ fontSize: '0.7rem' }} />;
    }
    if (status === 'INVALIDATED') {
        return (
            <Chip label="Invalidado" size="small" color="error" variant="outlined" sx={{ fontSize: '0.7rem' }} />
        );
    }
    if (status === 'UNASSIGNED') {
        return (
            <Chip label="Sin asignar" size="small" color="default" variant="outlined" sx={{ fontSize: '0.7rem' }} />
        );
    }
    return <Typography variant="caption">{status}</Typography>;
}

export const StudentDetailPage: React.FC = () => {
    const { token, user } = useTrainingAuth();
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();
    const { student, isLoading: loading, invalidateQueries } = useTrainingStudentDetail(id, token);
    const [invalidateModal, setInvalidateModal] = useState<{ sessionId: string } | null>(null);
    const [invalidateReason, setInvalidateReason] = useState('');
    const [invalidateConfirm, setInvalidateConfirm] = useState('');
    const [invalidating, setInvalidating] = useState(false);
    const [pdfLoading, setPdfLoading] = useState<string | null>(null);
    const [reprocessing, setReprocessing] = useState<string | null>(null);

    const openVisor = useCallback(
        (sessionId: string) => {
            navigate(`/training/viewer/${sessionId}`);
        },
        [navigate]
    );

    const handleGeneratePDF = useCallback(
        async (sessionId: string) => {
            if (!token) return;
            setPdfLoading(sessionId);
            try {
                const res = await trainingFetch(TRAINING_ENDPOINTS.INSTRUCTOR_SESSION_PDF(sessionId), {
                    method: 'POST',
                    headers: createTrainingAuthHeaders(token),
                });
                const data = await res.json();
                if (res.ok && data.fileName) {
                    const downloadUrl = TRAINING_ENDPOINTS.INSTRUCTOR_SESSION_PDF_DOWNLOAD(sessionId, data.fileName);
                    const dlRes = await trainingFetch(downloadUrl, { headers: createTrainingAuthHeaders(token) });
                    if (dlRes.ok) {
                        const blob = await dlRes.blob();
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = data.fileName || 'informe.pdf';
                        a.click();
                        URL.revokeObjectURL(url);
                    } else {
                        toast.error('Error al descargar PDF');
                    }
                } else {
                    toast.error(data.error || 'Error al generar PDF');
                }
            } catch {
                toast.error('Error de conexión');
            } finally {
                setPdfLoading(null);
            }
        },
        [token]
    );

    const handleOpenInvalidate = useCallback((sessionId: string) => {
        setInvalidateModal({ sessionId });
        setInvalidateReason('');
        setInvalidateConfirm('');
    }, []);

    const handleCloseInvalidate = useCallback(() => {
        setInvalidateModal(null);
    }, []);

    const handleInvalidate = useCallback(
        async () => {
            if (!token || !invalidateModal) return;
            if (invalidateReason.trim().length < 20) {
                toast.error('El motivo debe tener al menos 20 caracteres');
                return;
            }
            if (invalidateConfirm.trim().toUpperCase() !== 'ENTENDIDO') {
                toast.error('Debe escribir exactamente ENTENDIDO para confirmar');
                return;
            }
            setInvalidating(true);
            try {
                const res = await trainingFetch(TRAINING_ENDPOINTS.INSTRUCTOR_SESSION_INVALIDATE(invalidateModal.sessionId), {
                    method: 'POST',
                    headers: { ...createTrainingAuthHeaders(token), 'Content-Type': 'application/json' },
                    body: JSON.stringify({ reason: invalidateReason.trim(), confirm: invalidateConfirm.trim().toUpperCase() }),
                });
                if (res.ok) {
                    handleCloseInvalidate();
                    invalidateQueries();
                } else {
                    const data = await res.json();
                    toast.error(data.error || 'Error al invalidar');
                }
            } catch {
                toast.error('Error de conexión');
            } finally {
                setInvalidating(false);
            }
        },
        [token, invalidateModal, invalidateReason, invalidateConfirm, handleCloseInvalidate, invalidateQueries]
    );

    const handleReprocess = useCallback(
        async (sessionId: string) => {
            if (!token) return;
            setReprocessing(sessionId);
            try {
                const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_SESSION_REPROCESS(sessionId), {
                    method: 'POST',
                    headers: createTrainingAuthHeaders(token),
                });
                if (res.ok) {
                    invalidateQueries();
                } else {
                    const data = await res.json();
                    toast.error(data.error || 'Error al reprocesar');
                }
            } catch {
                toast.error('Error de conexión');
            } finally {
                setReprocessing(null);
            }
        },
        [token, invalidateQueries]
    );

    const isAdminTraining = user?.role === 'ADMIN_TRAINING';

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                <CircularProgress sx={{ color: '#0d47a1' }} />
            </Box>
        );
    }

    if (!student) {
        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, p: 4, gap: 2 }}>
                <Typography color="error">Alumno no encontrado o sin acceso</Typography>
                <Button variant="outlined" onClick={() => navigate('/training/instructor/students')} sx={{ borderRadius: 0, textTransform: 'none' }}>
                    Volver a alumnos
                </Button>
            </Box>
        );
    }

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', width: '100%' }}>
            <PageHeader title={student.displayName || student.identifier} backTo="/training/instructor/students" hideBack />
            <Box className="training-body-full" sx={{ flex: 1, minHeight: 0, overflow: 'auto', p: 2 }}>
            <Typography variant="subtitle2" fontWeight={600} color="text.secondary" sx={{ mb: 1 }}>
                Sesiones
            </Typography>

            <TableContainer component={Paper} variant="outlined" sx={{ display: { xs: 'none', md: 'block' }, mb: 2, ...designTokens.paper, bgcolor: '#ffffff' }}>
                <Table size="small" sx={{ width: '100%' }}>
                    <TableHead>
                        <TableRow>
                            <TableCell sx={designTokens.tableHeader}>Ruta</TableCell>
                            <TableCell sx={designTokens.tableHeader}>Estado</TableCell>
                            <TableCell sx={designTokens.tableHeader}>Inicio</TableCell>
                            <TableCell align="right" sx={designTokens.tableHeader}>Acciones</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {student.sessions.map((s) => (
                            <TableRow
                                key={s.id}
                                hover
                                sx={{ cursor: 'pointer', '&:hover': { bgcolor: 'rgba(13,71,161,0.04)' } }}
                                onClick={() => navigate(`/training/instructor/sessions/${s.id}`)}
                            >
                                <TableCell sx={{ py: 0.5, px: 1 }}>
                                    {s.trainingRouteCode || s.trainingRouteName || '-'}
                                </TableCell>
                                <TableCell sx={{ py: 0.5, px: 1 }}>
                                    <StatusBadge status={s.trainingStatus} hasMetrics={s.hasMetrics} matcheddistance={s.matcheddistance} />
                                </TableCell>
                                <TableCell sx={{ py: 0.5, px: 1 }}>
                                    {s.startTime ? new Date(s.startTime).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : '-'}
                                </TableCell>
                                <TableCell align="right" sx={{ py: 0.5, px: 1, display: 'flex', flexWrap: 'wrap', gap: 0.5, minWidth: { xs: 'auto', sm: 180 } }} onClick={(e) => e.stopPropagation()}>
                                    <Button
                                        size="small"
                                        startIcon={<VisibilityIcon fontSize="small" />}
                                        onClick={() => openVisor(s.id)}
                                        sx={{ minHeight: 44 }}
                                    >
                                        Visor
                                    </Button>
                                    <Button
                                        size="small"
                                        startIcon={<PictureAsPdfIcon fontSize="small" />}
                                        onClick={() => handleGeneratePDF(s.id)}
                                        disabled={pdfLoading === s.id || s.trainingStatus === 'INVALIDATED'}
                                        sx={{ minHeight: 44 }}
                                    >
                                        {pdfLoading === s.id ? '...' : 'PDF'}
                                    </Button>
                                    {s.trainingStatus !== 'INVALIDATED' && (
                                        <Button
                                            size="small"
                                            color="error"
                                            startIcon={<WarningIcon fontSize="small" />}
                                            onClick={() => handleOpenInvalidate(s.id)}
                                            sx={{ minHeight: 44 }}
                                        >
                                            Invalidar
                                        </Button>
                                    )}
                                    {isAdminTraining && (s.trainingStatus === 'ERROR' || s.trainingStatus === 'FINISHED') && (
                                        <Button
                                            size="small"
                                            startIcon={<ReplayIcon fontSize="small" />}
                                            onClick={() => handleReprocess(s.id)}
                                            disabled={reprocessing === s.id}
                                            sx={{ minHeight: 44 }}
                                        >
                                            {reprocessing === s.id ? '...' : 'Reprocesar'}
                                        </Button>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>

            <Box sx={{ display: { xs: 'block', md: 'none' }, mt: 1 }}>
                {student.sessions.map((s) => (
                    <Box
                        key={s.id}
                        onClick={() => navigate(`/training/instructor/sessions/${s.id}`)}
                        sx={{
                            p: 2,
                            mb: 1,
                            ...designTokens.contentCard,
                            cursor: 'pointer',
                        }}
                    >
                        <Typography variant="subtitle2">
                            {s.trainingRouteCode || s.trainingRouteName || '-'}
                        </Typography>
                        <Box sx={{ mt: 0.5 }}>
                            <StatusBadge status={s.trainingStatus} hasMetrics={s.hasMetrics} matcheddistance={s.matcheddistance} />
                        </Box>
                        <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
                            {s.startTime ? new Date(s.startTime).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : '-'}
                        </Typography>
                        <Box sx={{ mt: 1, display: 'flex', gap: 0.5, flexWrap: 'wrap' }} onClick={(e) => e.stopPropagation()}>
                            <Button
                                size="small"
                                variant="outlined"
                                startIcon={<VisibilityIcon fontSize="small" />}
                                onClick={() => openVisor(s.id)}
                                sx={{ minHeight: 44 }}
                            >
                                Visor
                            </Button>
                            <Button
                                size="small"
                                variant="outlined"
                                startIcon={<PictureAsPdfIcon fontSize="small" />}
                                onClick={() => handleGeneratePDF(s.id)}
                                disabled={pdfLoading === s.id || s.trainingStatus === 'INVALIDATED'}
                                sx={{ minHeight: 44 }}
                            >
                                {pdfLoading === s.id ? '...' : 'PDF'}
                            </Button>
                            {s.trainingStatus !== 'INVALIDATED' && (
                                <Button
                                    size="small"
                                    color="error"
                                    variant="outlined"
                                    startIcon={<WarningIcon fontSize="small" />}
                                    onClick={() => handleOpenInvalidate(s.id)}
                                    sx={{ minHeight: 44 }}
                                >
                                    Invalidar
                                </Button>
                            )}
                            {isAdminTraining && (s.trainingStatus === 'ERROR' || s.trainingStatus === 'FINISHED') && (
                                <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<ReplayIcon fontSize="small" />}
                                    onClick={() => handleReprocess(s.id)}
                                    disabled={reprocessing === s.id}
                                    sx={{ minHeight: 44 }}
                                >
                                    {reprocessing === s.id ? '...' : 'Reprocesar'}
                                </Button>
                            )}
                        </Box>
                    </Box>
                ))}
            </Box>

            {student.sessions.length === 0 && (
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4, border: '1px solid', borderColor: 'divider', bgcolor: 'background.paper', mt: 1 }}>
                    <Typography variant="body2" color="text.secondary">
                        Este alumno no tiene sesiones registradas aún.
                    </Typography>
                </Box>
            )}

            </Box>

            <Dialog
                open={!!invalidateModal}
                onClose={handleCloseInvalidate}
                maxWidth="xs"
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: 0,
                        border: '2px solid',
                        borderColor: 'error.main',
                        bgcolor: 'rgba(211, 47, 47, 0.04)',
                    },
                }}
            >
                <DialogTitle sx={{ color: 'error.dark', display: 'flex', alignItems: 'center', gap: 1 }}>
                    <WarningIcon /> Invalidar sesión
                </DialogTitle>
                <DialogContent sx={{ maxHeight: '70vh', overflow: 'auto' }}>
                    <Typography variant="body2" sx={{ mb: 2 }}>
                        Esta acción es irreversible. La sesión quedará marcada como invalidada y no podrá modificarse.
                    </Typography>
                    <TextField
                        fullWidth
                        label="Motivo (mín. 20 caracteres)"
                        value={invalidateReason}
                        onChange={(e) => setInvalidateReason(e.target.value)}
                        multiline
                        rows={3}
                        error={invalidateReason.trim().length > 0 && invalidateReason.trim().length < 20}
                        helperText={
                            invalidateReason.trim().length > 0 && invalidateReason.trim().length < 20
                                ? 'Mínimo 20 caracteres'
                                : ''
                        }
                        sx={{ mb: 2 }}
                    />
                    <TextField
                        fullWidth
                        label='Escriba "ENTENDIDO" para confirmar'
                        value={invalidateConfirm}
                        onChange={(e) => setInvalidateConfirm(e.target.value)}
                        error={invalidateConfirm.length > 0 && invalidateConfirm.trim().toUpperCase() !== 'ENTENDIDO'}
                    />
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2, '& .MuiButton-root': { minHeight: 44 } }}>
                    <Button onClick={handleCloseInvalidate}>Cancelar</Button>
                    <Button
                        variant="contained"
                        color="error"
                        onClick={handleInvalidate}
                        disabled={
                            invalidating ||
                            invalidateReason.trim().length < 20 ||
                            invalidateConfirm.trim().toUpperCase() !== 'ENTENDIDO'
                        }
                    >
                        {invalidating ? 'Invalidando...' : 'Invalidar'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};
