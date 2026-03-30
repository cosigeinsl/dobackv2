import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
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
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import AssignmentIcon from '@mui/icons-material/Assignment';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { toast } from 'react-hot-toast';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, API_CONFIG, trainingFetch } from '../../../config/api';
import { designTokens } from '../designTokens';
import { PageHeader } from '../components/PageHeader';
import Paper from '@mui/material/Paper';


interface UnassignedSession {
    id: string;
    startTime: string;
    endTime: string | null;
    Vehicle?: { id: string; identifier: string; name: string };
    matcheddistance?: number;
}

interface TrainingRoute {
    id: string;
    code: string;
    name: string;
}

interface TrainingUser {
    id: string;
    identifier: string;
    displayName: string;
}

export const AdminUnassignedPage: React.FC = () => {
    const { token } = useTrainingAuth();
    const navigate = useNavigate();
    const [items, setItems] = useState<UnassignedSession[]>([]);
    const [routes, setRoutes] = useState<TrainingRoute[]>([]);
    const [users, setUsers] = useState<TrainingUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [assignModal, setAssignModal] = useState<UnassignedSession | null>(null);
    const [form, setForm] = useState({ routeId: '', studentId: '' });
    const [saving, setSaving] = useState(false);
    const [fetchError, setFetchError] = useState(false);
    const limit = 50;

    const fetchUnassigned = useCallback(async () => {
        if (!token) return;
        setLoading(true);
        setFetchError(false);
        try {
            const res = await trainingFetch(
                `${TRAINING_ENDPOINTS.ADMIN_SESSIONS_UNASSIGNED}?page=${page}&limit=${limit}`,
                { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }
            );
            if (res.ok) {
                const d = await res.json();
                setItems((d.items || []) as UnassignedSession[]);
                setTotal(d.total ?? 0);
            }
        } catch {
            setItems([]);
            setFetchError(true);
        } finally {
            setLoading(false);
        }
    }, [token, page]);

    const fetchRoutesAndUsers = useCallback(async () => {
        if (!token) return;
        try {
            const [routesRes, usersRes] = await Promise.all([
                trainingFetch(TRAINING_ENDPOINTS.ADMIN_ROUTES, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }),
                trainingFetch(TRAINING_ENDPOINTS.ADMIN_USERS, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }),
            ]);
            if (routesRes.ok) {
                const d = await routesRes.json();
                setRoutes((d.routes || []).filter((r: { active?: boolean }) => r.active).map((r: { id: string; code: string; name: string }) => ({ id: r.id, code: r.code, name: r.name })));
            }
            if (usersRes.ok) {
                const d = await usersRes.json();
                setUsers((d.users || []).filter((u: { role?: string }) => u.role === 'ALUMNO').map((u: { id: string; identifier: string; displayName: string }) => ({ id: u.id, identifier: u.identifier, displayName: u.displayName })));
            }
        } catch {
            setRoutes([]);
            setUsers([]);
        }
    }, [token]);

    useEffect(() => {
        let cancelled = false;
        fetchUnassigned().then(() => {
            if (cancelled) return;
        });
        return () => { cancelled = true; };
    }, [fetchUnassigned]);

    useEffect(() => {
        let cancelled = false;
        fetchRoutesAndUsers().then(() => {
            if (cancelled) return;
        });
        return () => { cancelled = true; };
    }, [fetchRoutesAndUsers]);

    const handleOpenAssign = (session: UnassignedSession) => {
        setAssignModal(session);
        setForm({ routeId: routes[0]?.id ?? '', studentId: users[0]?.id ?? '' });
    };

    const handleAssign = async () => {
        if (!token || !assignModal || !form.routeId || !form.studentId) return;
        setSaving(true);
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_SESSION_ASSIGN(assignModal.id), {
                method: 'POST',
                headers: createTrainingAuthHeaders(token),
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
                body: JSON.stringify({ routeId: form.routeId, studentId: form.studentId }),
            });
            const data = await res.json();
            if (res.ok) {
                toast.success('Sesión asignada');
                setAssignModal(null);
                fetchUnassigned();
            } else {
                toast.error(data.error || 'Error al asignar');
            }
        } catch {
            toast.error('Error de conexión');
        } finally {
            setSaving(false);
        }
    };

    const formatDuration = (start: string, end: string | null) => {
        if (!end) return '-';
        const s = new Date(start).getTime();
        const e = new Date(end).getTime();
        const min = Math.round((e - s) / 60000);
        return `${min} min`;
    };

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', width: '100%' }}>
            <PageHeader title="Sin asignar" backTo="/training/instructor/students" hideBack />
            {loading ? (
                <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CircularProgress sx={{ color: '#0d47a1' }} />
                </Box>
            ) : fetchError ? (
                <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
                    <Alert severity="error" action={<Button size="small" onClick={fetchUnassigned} sx={{ minHeight: 36 }}>Reintentar</Button>}>
                        Error al cargar sesiones sin asignar
                    </Alert>
                </Box>
            ) : (
                <>
                    <TableContainer component={Paper} variant="outlined" className="training-table-container-with-page-header" sx={{ flex: 1, minHeight: 0, overflow: 'auto', width: '100%', ...designTokens.paper, bgcolor: '#ffffff' }}>
                        <Table size="small" sx={{ width: '100%' }}>
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={designTokens.tableHeader}>Fecha</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Vehículo</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Duración</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Distancia</TableCell>
                                    <TableCell align="right" sx={designTokens.tableHeader}>Acciones</TableCell>
                                </TableRow>
                            </TableHead>
                        <TableBody>
                            {items.map((s) => (
                                <TableRow key={s.id} sx={{ '&:hover': { bgcolor: 'rgba(13,71,161,0.04)' } }}>
                                    <TableCell sx={{ py: 0.5, px: 1 }}>
                                        {new Date(s.startTime).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}
                                    </TableCell>
                                    <TableCell sx={{ py: 0.5, px: 1 }}>{s.Vehicle?.name || s.Vehicle?.identifier || '-'}</TableCell>
                                    <TableCell sx={{ py: 0.5, px: 1 }}>{formatDuration(s.startTime, s.endTime)}</TableCell>
                                    <TableCell sx={{ py: 0.5, px: 1 }}>
                                        {s.matcheddistance != null ? `${Math.round(s.matcheddistance)}m` : '-'}
                                    </TableCell>
                                    <TableCell align="right" sx={{ py: 0.5, px: 1 }}>
                                        <Button
                                            size="small"
                                            variant="outlined"
                                            startIcon={<VisibilityIcon />}
                                            onClick={() => navigate(`/training/instructor/sessions/${s.id}`)}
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

                    {items.length === 0 && (
                        <Box sx={{ flexShrink: 0, py: 1 }}>
                            <Typography variant="body2" color="text.secondary">
                                No hay sesiones sin asignar
                            </Typography>
                        </Box>
                    )}

                    {total > limit && (
                        <Box sx={{ flexShrink: 0, mt: 2, display: 'flex', gap: 1, justifyContent: 'center' }}>
                    <Button size="small" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                        Anterior
                    </Button>
                    <Typography variant="body2" sx={{ alignSelf: 'center' }}>
                        Página {page} de {Math.ceil(total / limit)}
                    </Typography>
                    <Button size="small" disabled={page >= Math.ceil(total / limit)} onClick={() => setPage((p) => p + 1)}>
                        Siguiente
                    </Button>
                        </Box>
                    )}
                </>
            )}

            <Dialog open={!!assignModal} onClose={() => setAssignModal(null)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 0 } }}>
                <DialogTitle sx={{ fontFamily: designTokens.typography.fontFamily, fontWeight: 600 }}>Asignar sesión</DialogTitle>
                <DialogContent>
                    <FormControl fullWidth sx={{ mt: 1 }}>
                        <InputLabel>Ruta</InputLabel>
                        <Select
                            value={form.routeId}
                            label="Ruta"
                            onChange={(e) => setForm((f) => ({ ...f, routeId: e.target.value }))}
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
                            value={form.studentId}
                            label="Alumno"
                            onChange={(e) => setForm((f) => ({ ...f, studentId: e.target.value }))}
                        >
                            {users.map((u) => (
                                <MenuItem key={u.id} value={u.id}>
                                    {u.displayName || u.identifier}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setAssignModal(null)} sx={{ borderRadius: 0 }}>Cancelar</Button>
                    <Button variant="contained" onClick={handleAssign} disabled={saving || !form.routeId || !form.studentId} sx={{ ...designTokens.btnPrimary, borderRadius: 0 }}>
                        {saving ? 'Asignando...' : 'Asignar'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};
