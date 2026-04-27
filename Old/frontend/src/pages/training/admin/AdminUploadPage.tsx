/**
 * Training Admin - Subida manual de archivos para test.
 * Solo ADMIN_TRAINING. Usa organizationId del token.
 * Flujo: subir primero → luego elegir qué sesión asignar a ruta y alumno.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import AssignmentIcon from '@mui/icons-material/Assignment';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import GpsIcon from '@mui/icons-material/Public';
import RotativoIcon from '@mui/icons-material/FlashOn';
import StabilityIcon from '@mui/icons-material/ShowChart';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { toast } from 'react-hot-toast';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, createTrainingAuthHeadersForFormData, API_CONFIG, trainingFetch } from '../../../config/api';
import { formatUploadApiErrorBody } from '../../../utils/uploadApiErrorMessage';
import { logger } from '../../../utils/logger';
import { designTokens } from '../designTokens';
import { PageHeader } from '../components/PageHeader';
import Paper from '@mui/material/Paper';


const FILE_TYPES = [
    { key: 'ESTABILIDAD', label: 'Estabilidad', icon: <StabilityIcon /> },
    { key: 'GPS', label: 'GPS', icon: <GpsIcon /> },
    { key: 'ROTATIVO', label: 'Rotativo', icon: <RotativoIcon /> },
] as const;

interface RouteOption { id: string; code: string; name: string }
interface UserOption { id: string; identifier: string; displayName: string }

interface SessionDetail {
    sessionId: string;
    sessionNumber: number;
    startTime: string;
    endTime?: string;
    durationFormatted?: string;
    durationSeconds?: number;
    status?: string;
    reason?: string;
}

export const AdminUploadPage: React.FC = () => {
    const { token } = useTrainingAuth();
    const navigate = useNavigate();
    const [files, setFiles] = useState<Record<string, File[]>>({ ESTABILIDAD: [], GPS: [], ROTATIVO: [] });
    const [routes, setRoutes] = useState<RouteOption[]>([]);
    const [users, setUsers] = useState<UserOption[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const [speedViolationWarning, setSpeedViolationWarning] = useState<string | null>(null);
    const [lastUploadSessions, setLastUploadSessions] = useState<SessionDetail[]>([]);
    const [assignModal, setAssignModal] = useState<SessionDetail | null>(null);
    const [assignForm, setAssignForm] = useState({ routeId: '', studentId: '' });
    const [saving, setSaving] = useState(false);

    const fetchOptions = useCallback(async () => {
        if (!token) return;
        try {
            const [routesRes, usersRes] = await Promise.all([
                trainingFetch(TRAINING_ENDPOINTS.ADMIN_ROUTES, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }),
                trainingFetch(TRAINING_ENDPOINTS.ADMIN_USERS, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }),
            ]);
            if (routesRes.ok) {
                const d = await routesRes.json();
                setRoutes((d.routes || []).filter((r: { active?: boolean }) => r.active !== false).map((r: { id: string; code: string; name: string }) => ({ id: r.id, code: r.code, name: r.name })));
            }
            if (usersRes.ok) {
                const d = await usersRes.json();
                setUsers((d.users || []).filter((u: { role?: string }) => u.role === 'ALUMNO').map((u: { id: string; identifier: string; displayName: string }) => ({ id: u.id, identifier: u.identifier, displayName: u.displayName })));
            }
        } catch (e) {
            logger.warn('AdminUploadPage fetchOptions', { error: e });
        }
    }, [token]);

    useEffect(() => {
        let cancelled = false;
        fetchOptions().then(() => {
            if (cancelled) return;
        });
        return () => { cancelled = true; };
    }, [fetchOptions]);

    const handleFileChange = (type: keyof typeof files, e: React.ChangeEvent<HTMLInputElement>) => {
        const selected = e.target.files;
        if (!selected?.length) return;
        setFiles((prev) => ({ ...prev, [type]: Array.from(selected) }));
        setError(null);
    };

    const handleUpload = async () => {
        if (!token) return;
        const allFiles = [...files.ESTABILIDAD, ...files.GPS, ...files.ROTATIVO];
        if (allFiles.length === 0) {
            setError('Selecciona al menos un archivo');
            return;
        }
        setLoading(true);
        setError(null);
        setSuccess(null);
        setSpeedViolationWarning(null);
        setLastUploadSessions([]);
        try {
            const formData = new FormData();
            files.ESTABILIDAD.forEach((f) => formData.append('ESTABILIDAD', f));
            files.GPS.forEach((f) => formData.append('GPS', f));
            files.ROTATIVO.forEach((f) => formData.append('ROTATIVO', f));

            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_UPLOAD, {
                method: 'POST',
                headers: createTrainingAuthHeadersForFormData(token),
                body: formData,
                timeout: API_CONFIG.TIMEOUTS.UPLOAD,
            });
            let data: {
                success?: boolean;
                message?: string;
                error?: string;
                code?: string;
                details?: unknown;
                sessionDetails?: SessionDetail[];
                speedViolationWarning?: string;
            } = {};
            try {
                data = await res.json();
            } catch {
                setError(`Respuesta no válida del servidor (${res.status})`);
                return;
            }
            if (res.ok && data.success) {
                setSuccess(data.message || 'Archivos procesados correctamente');
                setSpeedViolationWarning(data.speedViolationWarning ?? null);
                setFiles({ ESTABILIDAD: [], GPS: [], ROTATIVO: [] });
                let sessions = (data.sessionDetails || []).filter(
                    (s: SessionDetail) => s.sessionId && String(s.sessionId).trim() !== ''
                );
                if (sessions.length === 0) {
                    try {
                        const unassignedRes = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_SESSIONS_UNASSIGNED + '?limit=50', {
                            headers: createTrainingAuthHeaders(token),
                            timeout: API_CONFIG.TIMEOUTS.REQUEST,
                        });
                        if (unassignedRes.ok) {
                            const unassignedData = await unassignedRes.json();
                            const items = (unassignedData.items || []).slice(0, 20);
                            sessions = items.map((it: { id: string; sessionNumber?: number; startTime: string; endTime?: string | null }) => {
                                const start = it.startTime ? new Date(it.startTime) : null;
                                const end = it.endTime ? new Date(it.endTime) : null;
                                const durSec = start && end ? Math.round((end.getTime() - start.getTime()) / 1000) : 0;
                                const fmt = durSec >= 3600 ? `${Math.floor(durSec / 3600)}h ${Math.floor((durSec % 3600) / 60)}m` : durSec >= 60 ? `${Math.floor(durSec / 60)}m` : `${durSec}s`;
                                return {
                                    sessionId: it.id,
                                    sessionNumber: it.sessionNumber ?? 1,
                                    startTime: it.startTime,
                                    endTime: it.endTime ?? undefined,
                                    durationFormatted: fmt,
                                    durationSeconds: durSec,
                                    status: 'CREADA',
                                } satisfies SessionDetail;
                            });
                        }
                    } catch {
                        // ignore
                    }
                }
                setLastUploadSessions(sessions);
            } else {
                const fallback =
                    !res.ok ? `Error del servidor (${res.status})` : data.error || 'Error al procesar';
                setError(formatUploadApiErrorBody(data, fallback));
            }
        } catch (e) {
            const msg =
                e instanceof Error && e.name === 'AbortError'
                    ? 'Tiempo de espera agotado al subir. Intenta de nuevo o reduce el tamaño.'
                    : 'Error de conexión';
            setError(msg);
            logger.error('AdminUploadPage handleUpload', { error: e });
        } finally {
            setLoading(false);
        }
    };

    const handleOpenAssign = (session: SessionDetail) => {
        setAssignModal(session);
        setAssignForm({ routeId: routes[0]?.id ?? '', studentId: users[0]?.id ?? '' });
    };

    const handleAssign = async () => {
        if (!token || !assignModal || !assignForm.routeId || !assignForm.studentId) return;
        setSaving(true);
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_SESSION_ASSIGN(assignModal.sessionId), {
                method: 'POST',
                headers: createTrainingAuthHeaders(token),
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
                body: JSON.stringify({ routeId: assignForm.routeId, studentId: assignForm.studentId }),
            });
            let data: { error?: string; message?: string; code?: string; details?: unknown } = {};
            try {
                data = await res.json();
            } catch {
                toast.error(`Respuesta no válida (${res.status})`);
                return;
            }
            if (res.ok) {
                toast.success('Sesión asignada');
                setAssignModal(null);
                setLastUploadSessions((prev) => prev.filter((s) => s.sessionId !== assignModal.sessionId));
            } else {
                toast.error(
                    formatUploadApiErrorBody(data, data.error || `Error al asignar (${res.status})`)
                );
            }
        } catch (e) {
            toast.error(
                e instanceof Error && e.name === 'AbortError'
                    ? 'Tiempo de espera agotado'
                    : 'Error de conexión'
            );
            logger.error('AdminUploadPage handleAssign', { error: e });
        } finally {
            setSaving(false);
        }
    };

    const totalFiles = files.ESTABILIDAD.length + files.GPS.length + files.ROTATIVO.length;

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', width: '100%' }}>
            <PageHeader title="Subida manual" backTo="/training/instructor/students" hideBack />
            <Box className="training-body-full" sx={{ flex: 1, minHeight: 0, overflow: 'auto', p: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                Sube archivos de un día completo (ej. DOBACK777 2026-02-05 Sesión:1). El vehículo se extrae del nombre del archivo.
                Después de subir, podrás elegir qué sesión asignar a cada ruta y alumno.
            </Typography>

            {error && (
                <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
                    {error}
                </Alert>
            )}
            {speedViolationWarning && (
                <Alert severity="warning" sx={{ mb: 2 }} onClose={() => setSpeedViolationWarning(null)}>
                    {speedViolationWarning}
                </Alert>
            )}
            {success && (
                <Alert severity="success" sx={{ mb: 2 }} onClose={() => setSuccess(null)}>
                    {success}
                    {lastUploadSessions.length === 0 && (
                        <Typography component="span" variant="body2" sx={{ display: 'block', mt: 1 }}>
                            Si hay sesiones sin asignar, puedes ir a{' '}
                            <Button size="small" variant="text" onClick={() => navigate('/training/admin/sessions/unassigned')} sx={{ p: 0, minWidth: 0, textTransform: 'none' }}>
                                Sin asignar
                            </Button>
                        </Typography>
                    )}
                </Alert>
            )}

            <Card variant="outlined">
                <CardContent>
                    {FILE_TYPES.map(({ key, label, icon }) => (
                        <Box key={key} sx={{ mb: 2 }}>
                            <Typography variant="subtitle2" sx={{ mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                                {icon}
                                {label}
                            </Typography>
                            <Button
                                variant="outlined"
                                component="label"
                                size="small"
                                disabled={loading}
                                sx={{ minHeight: 44 }}
                            >
                                {files[key as keyof typeof files].length > 0
                                    ? `${files[key as keyof typeof files].length} archivo(s)`
                                    : 'Seleccionar'}
                                <input
                                    type="file"
                                    accept=".txt"
                                    multiple
                                    hidden
                                    onChange={(e) => handleFileChange(key as keyof typeof files, e)}
                                />
                            </Button>
                        </Box>
                    ))}
                    <Button
                        variant="contained"
                        startIcon={<CloudUploadIcon />}
                        onClick={handleUpload}
                        disabled={loading || totalFiles === 0}
                        sx={{ mt: 2, minHeight: 44 }}
                    >
                        {loading ? 'Procesando...' : 'Subir y procesar'}
                    </Button>
                </CardContent>
            </Card>

            {lastUploadSessions.length > 0 && (
                <Card variant="outlined" sx={{ mt: 2, ...designTokens.contentCard }}>
                    <CardContent>
                        <Typography variant="subtitle1" sx={{ mb: 2 }}>
                            Sesiones disponibles para asignar
                        </Typography>
                        <TableContainer component={Paper} variant="outlined" sx={{ ...designTokens.paper, bgcolor: '#ffffff' }}>
                            <Table size="small" sx={{ width: '100%' }}>
                                <TableHead>
                                    <TableRow>
                                        <TableCell sx={designTokens.tableHeader}>Sesión</TableCell>
                                        <TableCell sx={designTokens.tableHeader}>Fecha / hora</TableCell>
                                        <TableCell sx={designTokens.tableHeader}>Duración</TableCell>
                                        <TableCell sx={designTokens.tableHeader}>Estado</TableCell>
                                        <TableCell align="right" sx={designTokens.tableHeader}>Acciones</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {lastUploadSessions.map((s) => (
                                        <TableRow key={s.sessionId}>
                                            <TableCell>Sesión {s.sessionNumber}</TableCell>
                                            <TableCell>
                                                {s.startTime ? new Date(s.startTime).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' }) : '-'}
                                            </TableCell>
                                            <TableCell>{s.durationFormatted || '-'}</TableCell>
                                            <TableCell>
                                                <Typography variant="caption" color={s.status === 'CREADA' ? 'success.main' : 'text.secondary'}>
                                                    {s.status === 'CREADA' ? 'Nueva' : s.status === 'OMITIDA' ? 'Existente' : s.status || '-'}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="right">
                                                <Button
                                                    size="small"
                                                    variant="outlined"
                                                    startIcon={<VisibilityIcon />}
                                                    onClick={() => navigate(`/training/instructor/sessions/${s.sessionId}`)}
                                                    sx={{ mr: 1 }}
                                                >
                                                    Ver
                                                </Button>
                                                <Button
                                                    size="small"
                                                    startIcon={<AssignmentIcon />}
                                                    onClick={() => handleOpenAssign(s)}
                                                >
                                                    Asignar
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </TableContainer>
                    </CardContent>
                </Card>
            )}

            </Box>

            <Dialog open={!!assignModal} onClose={() => setAssignModal(null)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 0 } }}>
                <DialogTitle>Asignar sesión {assignModal?.sessionNumber}</DialogTitle>
                <DialogContent>
                    <FormControl fullWidth sx={{ mt: 1 }}>
                        <InputLabel>Ruta</InputLabel>
                        <Select
                            value={assignForm.routeId}
                            label="Ruta"
                            onChange={(e) => setAssignForm((f) => ({ ...f, routeId: e.target.value }))}
                        >
                            {routes.map((r) => (
                                <MenuItem key={r.id} value={r.id}>
                                    {r.code} - {r.name}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <FormControl fullWidth sx={{ mt: 2 }}>
                        <InputLabel>Alumno</InputLabel>
                        <Select
                            value={assignForm.studentId}
                            label="Alumno"
                            onChange={(e) => setAssignForm((f) => ({ ...f, studentId: e.target.value }))}
                        >
                            {users.map((u) => (
                                <MenuItem key={u.id} value={u.id}>
                                    {u.displayName || u.identifier}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2, '& .MuiButton-root': { minHeight: 44 } }}>
                    <Button onClick={() => setAssignModal(null)} sx={{ borderRadius: 0 }}>Cancelar</Button>
                    <Button variant="contained" onClick={handleAssign} disabled={saving || !assignForm.routeId || !assignForm.studentId} sx={{ ...designTokens.btnPrimary, borderRadius: 2 }}>
                        {saving ? 'Asignando...' : 'Asignar'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};
