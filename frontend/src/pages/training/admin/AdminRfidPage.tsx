import React, { useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import AddIcon from '@mui/icons-material/Add';
import BlockIcon from '@mui/icons-material/Block';
import { toast } from 'react-hot-toast';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, API_CONFIG, trainingFetch } from '../../../config/api';
import { designTokens } from '../designTokens';
import { PageHeader } from '../components/PageHeader';
import Paper from '@mui/material/Paper';


interface RfidCard {
    id: string;
    uid: string;
    active: boolean;
    createdAt: string;
    TrainingUser?: { id: string; identifier: string; displayName: string };
}

interface TrainingUser {
    id: string;
    identifier: string;
    displayName: string;
}

export const AdminRfidPage: React.FC = () => {
    const { token } = useTrainingAuth();
    const [cards, setCards] = useState<RfidCard[]>([]);
    const [users, setUsers] = useState<TrainingUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [form, setForm] = useState({ uid: '', trainingUserId: '' });
    const [saving, setSaving] = useState(false);
    const [revokeConfirm, setRevokeConfirm] = useState<string | null>(null);
    const [fetchError, setFetchError] = useState(false);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    const fetchData = useCallback(async () => {
        if (!token) return;
        setLoading(true);
        setFetchError(false);
        try {
            const [rfidRes, usersRes] = await Promise.all([
                trainingFetch(`${TRAINING_ENDPOINTS.ADMIN_RFID}?page=${page}&limit=50`, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }),
                trainingFetch(TRAINING_ENDPOINTS.ADMIN_USERS, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }),
            ]);
            if (rfidRes.ok) {
                const d = await rfidRes.json();
                setCards((d.cards || []) as RfidCard[]);
                setTotalPages(d.pagination?.totalPages ?? 1);
            }
            if (usersRes.ok) {
                const d = await usersRes.json();
                setUsers((d.users || []) as TrainingUser[]);
            }
        } catch {
            setCards([]);
            setFetchError(true);
        } finally {
            setLoading(false);
        }
    }, [token, page]);

    useEffect(() => {
        let cancelled = false;
        fetchData().then(() => {
            if (cancelled) return;
        });
        return () => { cancelled = true; };
    }, [fetchData]);

    const handleOpenCreate = () => {
        setForm({ uid: '', trainingUserId: users[0]?.id ?? '' });
        setDialogOpen(true);
    };

    const handleCreate = async () => {
        if (!token || !form.uid.trim() || !form.trainingUserId) return;
        setSaving(true);
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_RFID, {
                method: 'POST',
                headers: createTrainingAuthHeaders(token),
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
                body: JSON.stringify({ uid: form.uid.trim(), trainingUserId: form.trainingUserId }),
            });
            const data = await res.json();
            if (res.ok) {
                toast.success('Tarjeta RFID creada');
                setDialogOpen(false);
                fetchData();
            } else {
                toast.error(data.error || 'Error al crear');
            }
        } catch {
            toast.error('Error de conexión');
        } finally {
            setSaving(false);
        }
    };

    const handleRevoke = async () => {
        if (!token || !revokeConfirm) return;
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_RFID_CARD(revokeConfirm), {
                method: 'DELETE',
                headers: createTrainingAuthHeaders(token),
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
            });
            if (res.ok) {
                toast.success('Tarjeta revocada');
                fetchData();
            } else {
                const data = await res.json();
                toast.error(data.error || 'Error al revocar');
            }
        } catch {
            toast.error('Error de conexión');
        } finally {
            setRevokeConfirm(null);
        }
    };

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', width: '100%' }}>
            <PageHeader
                title="RFID"
                backTo="/training/instructor/students"
                hideBack
                action={!loading && cards.length > 0 ? (
                    <Button size="small" variant="contained" startIcon={<AddIcon sx={{ fontSize: 16 }} />} onClick={handleOpenCreate}
                        sx={{ minHeight: 44, py: 0.5, px: 1, fontSize: '0.75rem', ...designTokens.btnPrimary, borderRadius: 0 }}>
                        Crear tarjeta
                    </Button>
                ) : undefined}
            />
            {loading ? (
                <Box className="training-body-full" sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CircularProgress sx={{ color: '#0d47a1' }} />
                </Box>
            ) : fetchError ? (
                <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
                    <Alert severity="error" action={<Button size="small" onClick={fetchData} sx={{ minHeight: 36 }}>Reintentar</Button>}>
                        Error al cargar las tarjetas RFID
                    </Alert>
                </Box>
            ) : cards.length === 0 ? (
                <Box className="training-body-full" sx={{ flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
                    <Box sx={{ textAlign: 'center', ...designTokens.paper, p: 4 }}>
                        <Typography variant="body1" color="text.secondary" gutterBottom>
                            No hay tarjetas RFID registradas
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Crea una tarjeta y asígnala a un alumno para que pueda iniciar sesión en el kiosk
                        </Typography>
                        <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate} sx={{ ...designTokens.btnPrimary, fontWeight: 600, borderRadius: 0 }}>
                            Crear tarjeta
                        </Button>
                    </Box>
                </Box>
            ) : (
                <>
                    <TableContainer component={Paper} variant="outlined" className="training-table-container-with-action-bar" sx={{ flex: 1, minHeight: 0, overflow: 'auto', width: '100%', display: { xs: 'none', md: 'block' }, ...designTokens.paper, bgcolor: '#ffffff' }}>
                        <Table size="small" sx={{ width: '100%' }}>
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={designTokens.tableHeader}>UID</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Alumno</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Activa</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Fecha</TableCell>
                                    <TableCell align="right" sx={designTokens.tableHeader}>Acciones</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {cards.map((c) => (
                                    <TableRow key={c.id} sx={{ '&:hover': { bgcolor: 'rgba(13,71,161,0.04)' } }}>
                                        <TableCell sx={{ py: 0.5, px: 1 }}>{c.uid}</TableCell>
                                        <TableCell sx={{ py: 0.5, px: 1 }}>{c.TrainingUser?.displayName || c.TrainingUser?.identifier || '-'}</TableCell>
                                        <TableCell sx={{ py: 0.5, px: 1 }}>{c.active ? 'Sí' : 'No'}</TableCell>
                                        <TableCell sx={{ py: 0.5, px: 1 }}>
                                            {c.createdAt ? new Date(c.createdAt).toLocaleString('es-ES', { dateStyle: 'short' }) : '-'}
                                        </TableCell>
                                        <TableCell align="right" sx={{ py: 0.5, px: 1 }}>
                                            {c.active && (
                                                <IconButton size="small" onClick={() => setRevokeConfirm(c.id)} aria-label="Revocar" sx={{ color: 'error.main' }}>
                                                    <BlockIcon fontSize="small" />
                                                </IconButton>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>

                    <Box sx={{ flexShrink: 0, display: { xs: 'block', md: 'none' } }}>
                        {cards.map((c) => (
                            <Box key={c.id} sx={{ p: 2, mb: 1, border: '1px solid', borderColor: 'divider', borderRadius: 0 }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                                    <Typography variant="subtitle2" sx={{ fontFamily: 'monospace' }}>{c.uid}</Typography>
                                    <Chip
                                        label={c.active ? 'Activa' : 'Inactiva'}
                                        color={c.active ? 'success' : 'default'}
                                        size="small"
                                        variant={c.active ? 'filled' : 'outlined'}
                                    />
                                </Box>
                                <Typography variant="body2">
                                    {c.TrainingUser?.displayName || c.TrainingUser?.identifier || '-'}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                    {c.createdAt ? new Date(c.createdAt).toLocaleString('es-ES', { dateStyle: 'short' }) : '-'}
                                </Typography>
                                {c.active && (
                                    <Box sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                        <Button
                                            size="small"
                                            startIcon={<BlockIcon />}
                                            color="error"
                                            onClick={() => setRevokeConfirm(c.id)}
                                            sx={{ minHeight: 44, textTransform: 'none' }}
                                        >
                                            Revocar
                                        </Button>
                                    </Box>
                                )}
                            </Box>
                        ))}
                    </Box>
                </>
            )}

            {totalPages > 1 && (
                <Box sx={{ flexShrink: 0, display: 'flex', gap: 1, justifyContent: 'center', alignItems: 'center', py: 1, borderTop: `1px solid ${designTokens.tableBorder}` }}>
                    <Button size="small" variant="outlined" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))} sx={{ minHeight: 36, textTransform: 'none', borderRadius: 0 }}>Anterior</Button>
                    <Typography variant="body2" color="text.secondary">{page} / {totalPages}</Typography>
                    <Button size="small" variant="outlined" disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)} sx={{ minHeight: 36, textTransform: 'none', borderRadius: 0 }}>Siguiente</Button>
                </Box>
            )}

            <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 0 } }}>
                <DialogTitle sx={{ fontFamily: designTokens.typography.fontFamily, fontWeight: 600 }}>Crear tarjeta RFID</DialogTitle>
                <DialogContent>
                    <TextField
                        fullWidth
                        label="UID"
                        value={form.uid}
                        onChange={(e) => setForm((f) => ({ ...f, uid: e.target.value }))}
                        helperText="Escanea la tarjeta en el kiosk o introduce el UID manualmente (ej: A1B2C3D4)"
                        sx={{ mt: 1 }}
                    />
                    <FormControl fullWidth sx={{ mt: 2 }}>
                        <InputLabel>Alumno</InputLabel>
                        <Select
                            value={form.trainingUserId}
                            label="Alumno"
                            onChange={(e) => setForm((f) => ({ ...f, trainingUserId: e.target.value }))}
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
                    <Button onClick={() => setDialogOpen(false)} sx={{ borderRadius: 0 }}>Cancelar</Button>
                    <Button variant="contained" onClick={handleCreate} disabled={saving || !form.uid.trim() || !form.trainingUserId} sx={{ ...designTokens.btnPrimary, borderRadius: 0 }}>
                        {saving ? 'Guardando...' : 'Crear'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={!!revokeConfirm} onClose={() => setRevokeConfirm(null)} PaperProps={{ sx: { borderRadius: 0 } }}>
                <DialogTitle>Confirmar revocación</DialogTitle>
                <DialogContent>
                    <Typography variant="body2">¿Revocar esta tarjeta RFID? El alumno no podrá iniciar sesiones con ella.</Typography>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setRevokeConfirm(null)} sx={{ borderRadius: 0 }}>Cancelar</Button>
                    <Button variant="contained" color="error" onClick={handleRevoke} sx={{ borderRadius: 2 }}>
                        Revocar
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};
