/**
 * Detalle de sesión Training - datos completos y acciones.
 * Usa React Query para deduplicación, caché y refetch (Vercel best practices).
 */
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import DescriptionIcon from '@mui/icons-material/Description';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import ReplayIcon from '@mui/icons-material/Replay';
import VisibilityIcon from '@mui/icons-material/Visibility';
import WarningIcon from '@mui/icons-material/Warning';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, API_CONFIG, trainingFetch } from '../../../config/api';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { useTrainingSessionDetail, type TrainingStatus } from '../../../hooks/useTrainingSessionDetail';
import { useTrainingSessionExam } from '../../../hooks/useTrainingSessionExam';
import { designTokens } from '../designTokens';
import { PageHeader } from '../components/PageHeader';


const LOADING_SKELETON = (
    <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
        <CircularProgress sx={{ color: '#0d47a1' }} />
    </Box>
);

function StatusBadge({ status, hasMetrics }: { status: TrainingStatus | null; hasMetrics: boolean }) {
    if (!status) return null;
    if (status === 'RUNNING' && hasMetrics) return <Chip label="En curso + Datos" size="small" color="info" sx={{ fontSize: '0.7rem' }} />;
    if (status === 'RUNNING') return <Chip label="En curso" size="small" color="default" variant="outlined" sx={{ fontSize: '0.7rem' }} />;
    if (status === 'FINISHED') return <Chip label="Finalizado" size="small" color="warning" variant="outlined" sx={{ fontSize: '0.7rem' }} />;
    if (status === 'PROCESSED') return <Chip label="Completado" size="small" color="success" sx={{ fontSize: '0.7rem' }} />;
    if (status === 'ERROR') return <Chip label="Error" size="small" color="error" sx={{ fontSize: '0.7rem' }} />;
    if (status === 'INVALIDATED') return <Chip label="Invalidado" size="small" color="error" variant="outlined" sx={{ fontSize: '0.7rem' }} />;
    if (status === 'UNASSIGNED') return <Chip label="Sin asignar" size="small" color="default" variant="outlined" sx={{ fontSize: '0.7rem' }} />;
    return <Typography variant="caption">{status}</Typography>;
}

export const SessionDetailPage: React.FC = () => {
    const { token, user } = useTrainingAuth();
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();
    const [invalidateModal, setInvalidateModal] = useState(false);
    const [invalidateReason, setInvalidateReason] = useState('');
    const [invalidateConfirm, setInvalidateConfirm] = useState('');
    const [pdfLoading, setPdfLoading] = useState(false);
    const [exportMenuAnchor, setExportMenuAnchor] = useState<null | HTMLElement>(null);

    const isAdminTraining = user?.role === 'ADMIN_TRAINING';
    const { summary, auditItems, events, isLoading, invalidateMutation, reprocessMutation, validateMutation } = useTrainingSessionDetail(
        id ?? undefined,
        token,
        isAdminTraining
    );
    const { data: examResult } = useTrainingSessionExam(id ?? undefined, token);

    const handleExportReport = useCallback(async (format: 'pdf' | 'word') => {
        if (!token || !id) return;
        setExportMenuAnchor(null);
        setPdfLoading(true);
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.INSTRUCTOR_SESSION_PDF(id), {
                method: 'POST',
                headers: { ...createTrainingAuthHeaders(token), 'Content-Type': 'application/json' },
                body: JSON.stringify({ format }),
                timeout: API_CONFIG.TIMEOUTS.UPLOAD,
            });
            const data = await res.json();
            if (res.ok && data.fileName) {
                const downloadUrl = TRAINING_ENDPOINTS.INSTRUCTOR_SESSION_PDF_DOWNLOAD(id, data.fileName);
                const dlRes = await trainingFetch(downloadUrl, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.UPLOAD });
                if (dlRes.ok) {
                    const blob = await dlRes.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = data.fileName || `informe.${format === 'word' ? 'docx' : 'pdf'}`;
                    a.click();
                    URL.revokeObjectURL(url);
                } else {
                    toast.error('Error al descargar el informe');
                }
            } else {
                toast.error(data.error || 'Error al generar el informe');
            }
        } catch {
            toast.error('Error de conexión al exportar');
        } finally {
            setPdfLoading(false);
        }
    }, [token, id]);

    const canInvalidate =
        invalidateReason.trim().length >= 20 &&
        invalidateConfirm.trim().toUpperCase() === 'ENTENDIDO';

    const handleInvalidate = useCallback(() => {
        if (invalidateReason.trim().length < 20 || invalidateConfirm.trim().toUpperCase() !== 'ENTENDIDO') return;
        invalidateMutation.mutate(
            { reason: invalidateReason.trim(), confirm: invalidateConfirm.trim().toUpperCase() },
            {
                onSuccess: () => {
                    setInvalidateModal(false);
                    setInvalidateReason('');
                    setInvalidateConfirm('');
                },
            }
        );
    }, [invalidateReason, invalidateConfirm, invalidateMutation]);

    const handleReprocess = useCallback(() => {
        reprocessMutation.mutate();
    }, [reprocessMutation]);

    const handleValidate = useCallback(() => {
        validateMutation.mutate();
    }, [validateMutation]);

    if (isLoading) return LOADING_SKELETON;

    if (!summary) {
        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, p: 4, gap: 2 }}>
                <Typography color="error">Sesión no encontrada o sin acceso</Typography>
                <Button variant="outlined" onClick={() => navigate('/training/instructor/students')} sx={{ borderRadius: 0, textTransform: 'none' }}>
                    Volver a alumnos
                </Button>
            </Box>
        );
    }

    const sessionTitle = `${summary.trainingRouteCode || summary.trainingRouteName || 'Sesión'} • ${summary.studentDisplayName || summary.studentIdentifier || 'Alumno'}`;
    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', width: '100%' }}>
            <PageHeader title={sessionTitle} backTo="/training/instructor/students" hideBack />
        <Box className="training-body-full" sx={{ p: 2, flex: 1, minHeight: 0, overflow: 'auto', bgcolor: 'background.paper', width: '100%', maxWidth: '100%', ...designTokens.paper }}>
            <Card variant="outlined" sx={{ mb: 2, ...designTokens.contentCard }}>
                <CardContent>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignItems: 'center', mb: 2 }}>
                        <StatusBadge status={summary.trainingStatus} hasMetrics={summary.hasMetrics} />
                        {examResult && (
                            <Tooltip
                                title={
                                    <>
                                        Estabilidad: L {examResult.stabilityFaltas.leve}/{examResult.thresholds.maxStabilityLeve}, M {examResult.stabilityFaltas.moderada}/{examResult.thresholds.maxStabilityModerada}, G {examResult.stabilityFaltas.grave}/{examResult.thresholds.maxStabilityGrave}
                                        <br />
                                        Velocidad: L {examResult.speedFaltas.leveSeconds}s/{examResult.thresholds.maxSpeedLeveSeconds}s, M {examResult.speedFaltas.moderadaSeconds}s/{examResult.thresholds.maxSpeedModeradaSeconds}s, G {examResult.speedFaltas.graveSeconds}s/{examResult.thresholds.maxSpeedGraveSeconds}s
                                    </>
                                }
                            >
                                <Chip
                                    label={examResult.result}
                                    size="small"
                                    color={examResult.result === 'APTO' ? 'success' : 'error'}
                                    sx={{ fontSize: '0.7rem' }}
                                />
                            </Tooltip>
                        )}
                        <Typography variant="body2" color="text.secondary">
                            {summary.trainingRouteCode || summary.trainingRouteName || 'Ruta'} • {summary.studentDisplayName || summary.studentIdentifier || 'Alumno'}
                        </Typography>
                    </Box>
                    <Typography variant="body2">
                        <strong>Inicio:</strong> {summary.startTime ? new Date(summary.startTime).toLocaleString('es-ES') : '-'}
                    </Typography>
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                        <strong>Fin:</strong> {summary.endTime ? new Date(summary.endTime).toLocaleString('es-ES') : '-'}
                    </Typography>
                    {summary.durationSeconds != null && summary.durationSeconds > 0 ? (
                        <Typography variant="body2" sx={{ mt: 0.5 }}>
                            <strong>Duración:</strong> {Math.floor(summary.durationSeconds / 60)} min {summary.durationSeconds % 60} s
                        </Typography>
                    ) : null}
                    {summary.hasMetrics ? (
                        <>
                            {summary.stabilityBySeverity && Object.keys(summary.stabilityBySeverity).length > 0 ? (
                                <Typography variant="body2" sx={{ mt: 1 }}>
                                    Incidencias estabilidad: {Object.entries(summary.stabilityBySeverity).map(([k, v]) => `${k}: ${v}`).join(', ')}
                                </Typography>
                            ) : null}
                            {(summary.speedViolationCount ?? 0) > 0 ? (
                                <Typography variant="body2" sx={{ mt: 0.5 }}>
                                    Excesos de velocidad: {summary.speedViolationCount} infracciones
                                    {(summary.speedOverLimitSecondsApprox ?? 0) > 0 ? (
                                        <> · ~{Math.round((summary.speedOverLimitSecondsApprox ?? 0) / 60)} min con exceso</>
                                    ) : null}
                                </Typography>
                            ) : null}
                            {summary.matcheddistance != null && summary.matcheddistance > 0 ? (
                                <Typography variant="body2" sx={{ mt: 0.5 }}>
                                    Distancia recorrida: {(summary.matcheddistance / 1000).toFixed(2)} km
                                </Typography>
                            ) : null}
                        </>
                    ) : null}
                </CardContent>
            </Card>

            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: { xs: 0.5, sm: 1 }, mb: 1.5 }}>
                <Button
                    variant="contained"
                    size="small"
                    startIcon={<VisibilityIcon />}
                    onClick={() => navigate(`/training/viewer/${id}`)}
                    sx={{ minHeight: 44 }}
                >
                    Visor sesión
                </Button>
                <Button
                    variant="outlined"
                    size="small"
                    startIcon={pdfLoading ? <CircularProgress size={16} /> : <PictureAsPdfIcon />}
                    onClick={(e) => setExportMenuAnchor(e.currentTarget)}
                    disabled={pdfLoading || summary.trainingStatus === 'INVALIDATED'}
                    sx={{ minHeight: 44 }}
                >
                    {pdfLoading ? 'Generando...' : 'Exportar informe'}
                </Button>
                <Menu
                    anchorEl={exportMenuAnchor}
                    open={!!exportMenuAnchor}
                    onClose={() => setExportMenuAnchor(null)}
                    anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                >
                    <MenuItem onClick={() => handleExportReport('pdf')}>
                        <ListItemIcon><PictureAsPdfIcon fontSize="small" /></ListItemIcon>
                        <ListItemText primary="PDF" />
                    </MenuItem>
                    <MenuItem onClick={() => handleExportReport('word')}>
                        <ListItemIcon><DescriptionIcon fontSize="small" /></ListItemIcon>
                        <ListItemText primary="Word" />
                    </MenuItem>
                </Menu>
                {summary.trainingStatus !== 'INVALIDATED' ? (
                    <Button
                        color="error"
                        variant="outlined"
                        size="small"
                        startIcon={<WarningIcon />}
                        onClick={() => setInvalidateModal(true)}
                        sx={{ minHeight: 44 }}
                    >
                        Invalidar
                    </Button>
                ) : null}
                {isAdminTraining && (summary.trainingStatus === 'ERROR' || summary.trainingStatus === 'FINISHED') ? (
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<ReplayIcon />}
                        onClick={handleReprocess}
                        disabled={reprocessMutation.isPending}
                        sx={{ minHeight: 44 }}
                    >
                        {reprocessMutation.isPending ? '...' : 'Reprocesar'}
                    </Button>
                ) : null}
                {isAdminTraining && summary.trainingStatus === 'INVALIDATED' ? (
                    <Button
                        color="success"
                        variant="outlined"
                        size="small"
                        startIcon={<CheckCircleIcon />}
                        onClick={handleValidate}
                        disabled={validateMutation.isPending}
                        sx={{ minHeight: 44 }}
                    >
                        {validateMutation.isPending ? '...' : 'Validar sesión'}
                    </Button>
                ) : null}
            </Box>

                    {(events.stability.length > 0 || events.speed.length > 0) ? (
                <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>Eventos</Typography>
                    {events.stability.length > 0 ? (
                        <TableContainer component={Paper} variant="outlined" sx={{ mb: 1, display: { xs: 'none', md: 'block' }, maxHeight: { xs: 160, sm: 200 }, overflow: 'auto', ...designTokens.paper }}>
                            <Table size="small" stickyHeader>
                                <TableHead>
                                    <TableRow>
                                        <TableCell sx={designTokens.tableHeader}>Hora</TableCell>
                                        <TableCell sx={designTokens.tableHeader}>Severidad</TableCell>
                                        <TableCell sx={designTokens.tableHeader}>Tipo</TableCell>
                                        <TableCell align="right" sx={designTokens.tableHeader}>Vel (km/h)</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {events.stability.map((e) => (
                                        <TableRow key={e.id}>
                                            <TableCell>{new Date(e.timestamp).toLocaleTimeString('es-ES')}</TableCell>
                                            <TableCell>{e.severity}</TableCell>
                                            <TableCell>{e.type || '-'}</TableCell>
                                            <TableCell align="right">{e.speed != null ? e.speed.toFixed(0) : '-'}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    ) : null}
                    {events.speed.length > 0 ? (
                        <TableContainer component={Paper} variant="outlined" sx={{ display: { xs: 'none', md: 'block' }, maxHeight: { xs: 160, sm: 200 }, overflow: 'auto', ...designTokens.paper }}>
                            <Table size="small" stickyHeader>
                                <TableHead>
                                    <TableRow>
                                        <TableCell sx={designTokens.tableHeader}>Hora</TableCell>
                                        <TableCell align="right" sx={designTokens.tableHeader}>Vel (km/h)</TableCell>
                                        <TableCell align="right" sx={designTokens.tableHeader}>Límite</TableCell>
                                        <TableCell align="right" sx={designTokens.tableHeader}>Exceso</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {events.speed.map((e) => (
                                        <TableRow key={e.id}>
                                            <TableCell>{new Date(e.timestamp).toLocaleTimeString('es-ES')}</TableCell>
                                            <TableCell align="right">{e.speed.toFixed(0)}</TableCell>
                                            <TableCell align="right">{e.speedLimit}</TableCell>
                                            <TableCell align="right">+{e.excess.toFixed(0)}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    ) : null}
                    {/* Mobile card view — shown only on xs */}
                    <Box sx={{ display: { xs: 'block', md: 'none' } }}>
                        {events.stability.map((e) => (
                            <Box key={`m-st-${e.id}`} sx={{ py: 0.75, borderBottom: '1px solid', borderColor: 'divider' }}>
                                <Typography variant="caption" color="text.secondary">
                                    {new Date(e.timestamp).toLocaleTimeString('es-ES')}
                                </Typography>
                                <Typography variant="body2">
                                    Estabilidad · {e.severity}{e.type ? ` · ${e.type}` : ''}{e.speed != null ? ` · ${e.speed.toFixed(0)} km/h` : ''}
                                </Typography>
                            </Box>
                        ))}
                        {events.speed.map((e) => (
                            <Box key={`m-sp-${e.id}`} sx={{ py: 0.75, borderBottom: '1px solid', borderColor: 'divider' }}>
                                <Typography variant="caption" color="text.secondary">
                                    {new Date(e.timestamp).toLocaleTimeString('es-ES')}
                                </Typography>
                                <Typography variant="body2">
                                    Velocidad · {e.speed.toFixed(0)} km/h · límite {e.speedLimit} km/h · +{e.excess.toFixed(0)}
                                </Typography>
                            </Box>
                        ))}
                    </Box>
                </Box>
            ) : null}

            {auditItems.length > 0 ? (
                <>
                    <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 1 }}>Audit log</Typography>
                    <List dense>
                        {auditItems.map((a) => (
                            <ListItem key={a.id}>
                                <ListItemText
                                    primary={a.action}
                                    secondary={`${a.actorDisplayName || a.actorIdentifier || '-'} • ${new Date(a.createdAt).toLocaleString('es-ES')}`}
                                />
                            </ListItem>
                        ))}
                    </List>
                </>
            ) : null}

            <Dialog
                open={invalidateModal}
                onClose={() => setInvalidateModal(false)}
                maxWidth="xs"
                fullWidth
                PaperProps={{
                    sx: {
                        borderRadius: 0,
                        bgcolor: 'background.paper',
                        boxShadow: 24,
                    },
                }}
                BackdropProps={{ sx: { bgcolor: 'rgba(0,0,0,0.5)' } }}
            >
                <DialogTitle><WarningIcon sx={{ verticalAlign: 'middle', mr: 1 }} />Invalidar sesión</DialogTitle>
                <DialogContent sx={{ maxHeight: { xs: '75vh', md: '60vh' }, overflow: 'auto' }}>
                    <TextField
                        fullWidth
                        label="Motivo (mín. 20 caracteres)"
                        value={invalidateReason}
                        onChange={(e) => setInvalidateReason(e.target.value)}
                        multiline
                        rows={3}
                        sx={{ mt: 1, mb: 2 }}
                        error={invalidateReason.trim().length > 0 && invalidateReason.trim().length < 20}
                        helperText={
                            invalidateReason.trim().length > 0 && invalidateReason.trim().length < 20
                                ? 'Mínimo 20 caracteres'
                                : ''
                        }
                    />
                    <TextField
                        fullWidth
                        label='Escriba "ENTENDIDO" para confirmar'
                        value={invalidateConfirm}
                        onChange={(e) => setInvalidateConfirm(e.target.value)}
                        error={invalidateConfirm.trim().length > 0 && invalidateConfirm.trim().toUpperCase() !== 'ENTENDIDO'}
                        helperText={
                            invalidateConfirm.trim().length > 0 && invalidateConfirm.trim().toUpperCase() !== 'ENTENDIDO'
                                ? 'Debe escribir exactamente ENTENDIDO'
                                : ''
                        }
                    />
                </DialogContent>
                <DialogActions sx={{ '& .MuiButton-root': { minHeight: 44 } }}>
                    <Button onClick={() => setInvalidateModal(false)}>Cancelar</Button>
                    <Button
                        color="error"
                        variant="contained"
                        onClick={handleInvalidate}
                        disabled={invalidateMutation.isPending || !canInvalidate}
                    >
                        {invalidateMutation.isPending ? '...' : 'Invalidar'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
        </Box>
    );
};
