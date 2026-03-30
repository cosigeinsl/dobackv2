import React, { useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import Select from '@mui/material/Select';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import { toast } from 'react-hot-toast';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, API_CONFIG, trainingFetch } from '../../../config/api';
import { designTokens } from '../designTokens';
import { PageHeader } from '../components/PageHeader';

interface TrainingUser {
    id: string;
    identifier: string;
    displayName: string;
    role: 'ALUMNO' | 'INSTRUCTOR' | 'ADMIN_TRAINING';
    active: boolean;
    defaultVehicleId: string | null;
    defaultVehicle: { id: string; identifier: string; name: string } | null;
    createdAt: string;
}

interface Vehicle {
    id: string;
    identifier: string;
    name: string;
}

const ROLE_LABELS: Record<string, string> = {
    ALUMNO: 'Alumno',
    INSTRUCTOR: 'Instructor',
    ADMIN_TRAINING: 'Admin',
};

const ROLE_COLORS: Record<string, 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning'> = {
    ALUMNO: 'info',
    INSTRUCTOR: 'warning',
    ADMIN_TRAINING: 'error',
};

export const AdminUsersPage: React.FC = () => {
    const { token } = useTrainingAuth();
    const [users, setUsers] = useState<TrainingUser[]>([]);
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState(false);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editing, setEditing] = useState<TrainingUser | null>(null);
    const [form, setForm] = useState({ identifier: '', displayName: '', role: 'ALUMNO' as string, defaultVehicleId: '' });
    const [saving, setSaving] = useState(false);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    const fetchData = useCallback(async () => {
        if (!token) return;
        setLoading(true);
        setFetchError(false);
        try {
            const [usersRes, vehiclesRes] = await Promise.all([
                trainingFetch(`${TRAINING_ENDPOINTS.ADMIN_USERS}?includeInactive=true&page=${page}&limit=50`, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }),
                trainingFetch(TRAINING_ENDPOINTS.ADMIN_VEHICLES, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }),
            ]);
            if (usersRes.ok) {
                const d = await usersRes.json();
                setUsers((d.users || []) as TrainingUser[]);
                setTotalPages(d.pagination?.totalPages ?? 1);
            }
            if (vehiclesRes.ok) {
                const d = await vehiclesRes.json();
                setVehicles((d.vehicles || []) as Vehicle[]);
            }
        } catch {
            setUsers([]);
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
        setEditing(null);
        setForm({ identifier: '', displayName: '', role: 'ALUMNO', defaultVehicleId: '' });
        setDialogOpen(true);
    };

    const handleOpenEdit = (u: TrainingUser) => {
        setEditing(u);
        setForm({
            identifier: u.identifier,
            displayName: u.displayName,
            role: u.role,
            defaultVehicleId: u.defaultVehicleId || '',
        });
        setDialogOpen(true);
    };

    const handleSave = async () => {
        if (!token) return;
        setSaving(true);
        try {
            if (editing) {
                const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_USER(editing.id), {
                    method: 'PUT',
                    headers: createTrainingAuthHeaders(token),
                    timeout: API_CONFIG.TIMEOUTS.REQUEST,
                    body: JSON.stringify({
                        displayName: form.displayName.trim(),
                        role: form.role,
                        defaultVehicleId: form.defaultVehicleId || null,
                    }),
                });
                if (res.ok) {
                    toast.success('Usuario actualizado');
                    fetchData();
                    setDialogOpen(false);
                } else {
                    const data = await res.json();
                    toast.error(data.error || 'Error al actualizar');
                }
            } else {
                const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_USERS, {
                    method: 'POST',
                    headers: createTrainingAuthHeaders(token),
                    timeout: API_CONFIG.TIMEOUTS.REQUEST,
                    body: JSON.stringify({
                        identifier: form.identifier.trim(),
                        displayName: form.displayName.trim(),
                        role: form.role,
                        defaultVehicleId: form.defaultVehicleId || null,
                    }),
                });
                if (res.ok) {
                    toast.success('Usuario creado');
                    fetchData();
                    setDialogOpen(false);
                } else {
                    const data = await res.json();
                    toast.error(data.error || 'Error al crear');
                }
            }
        } catch {
            toast.error('Error de conexión');
        } finally {
            setSaving(false);
        }
    };

    const handleToggleActive = async (u: TrainingUser) => {
        if (!token) return;
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_USER(u.id), {
                method: 'PUT',
                headers: createTrainingAuthHeaders(token),
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
                body: JSON.stringify({ active: !u.active }),
            });
            if (res.ok) {
                toast.success(u.active ? 'Usuario desactivado' : 'Usuario activado');
                fetchData();
            } else {
                const data = await res.json();
                toast.error(data.error || 'Error al cambiar estado');
            }
        } catch {
            toast.error('Error de conexión');
        }
    };

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', width: '100%' }}>
            <PageHeader
                title="Usuarios"
                backTo="/training/instructor/students"
                hideBack
                action={!loading && !fetchError ? (
                    <Button size="small" variant="contained" startIcon={<AddIcon sx={{ fontSize: 16 }} />} onClick={handleOpenCreate}
                        sx={{ minHeight: 44, py: 0.5, px: 1, fontSize: '0.75rem', fontWeight: 600, ...designTokens.btnPrimary, borderRadius: 0 }}>
                        Crear usuario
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
                        Error al cargar los usuarios
                    </Alert>
                </Box>
            ) : users.length === 0 ? (
                <Box className="training-body-full" sx={{ flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
                    <Box sx={{ textAlign: 'center', ...designTokens.paper, p: 4 }}>
                        <Typography variant="body1" color="text.secondary" gutterBottom>
                            No hay usuarios de formación
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Crea el primer usuario para que pueda acceder al sistema
                        </Typography>
                        <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate} sx={{ ...designTokens.btnPrimary, borderRadius: 0 }}>
                            Crear usuario
                        </Button>
                    </Box>
                </Box>
            ) : (
                <>
                    <TableContainer component={Paper} variant="outlined" className="training-table-container-with-action-bar" sx={{ flex: 1, minHeight: 0, overflow: 'auto', width: '100%', display: { xs: 'none', md: 'block' }, ...designTokens.paper, bgcolor: '#ffffff' }}>
                        <Table size="small" sx={{ width: '100%' }}>
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={designTokens.tableHeader}>Identificador</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Nombre</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Rol</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Vehículo</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Estado</TableCell>
                                    <TableCell sx={designTokens.tableHeader} align="right">Acciones</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {users.map((u) => (
                                    <TableRow key={u.id} sx={{ '&:hover': { bgcolor: 'rgba(13,71,161,0.04)' }, opacity: u.active ? 1 : 0.5 }}>
                                        <TableCell sx={{ py: 0.5, px: 1, fontFamily: 'monospace' }}>{u.identifier}</TableCell>
                                        <TableCell sx={{ py: 0.5, px: 1 }}>{u.displayName}</TableCell>
                                        <TableCell sx={{ py: 0.5, px: 1 }}>
                                            <Chip label={ROLE_LABELS[u.role] || u.role} color={ROLE_COLORS[u.role] || 'default'} size="small" />
                                        </TableCell>
                                        <TableCell sx={{ py: 0.5, px: 1 }}>{u.defaultVehicle?.name || u.defaultVehicle?.identifier || '-'}</TableCell>
                                        <TableCell sx={{ py: 0.5, px: 1 }}>
                                            <Chip
                                                label={u.active ? 'Activo' : 'Inactivo'}
                                                color={u.active ? 'success' : 'default'}
                                                size="small"
                                                variant={u.active ? 'filled' : 'outlined'}
                                                onClick={() => handleToggleActive(u)}
                                                sx={{ cursor: 'pointer', minHeight: 28 }}
                                            />
                                        </TableCell>
                                        <TableCell sx={{ py: 0.5, px: 1 }} align="right">
                                            <IconButton size="small" onClick={() => handleOpenEdit(u)} aria-label="Editar" sx={{ color: '#0d47a1' }}>
                                                <EditIcon fontSize="small" />
                                            </IconButton>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>

                    <Box sx={{ flexShrink: 0, display: { xs: 'block', md: 'none' } }}>
                        {users.map((u) => (
                            <Box key={u.id} sx={{ p: 2, mb: 1, border: '1px solid', borderColor: 'divider', borderRadius: 0, opacity: u.active ? 1 : 0.5 }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                                    <Typography variant="subtitle2" sx={{ fontFamily: 'monospace' }}>{u.identifier}</Typography>
                                    <Box sx={{ display: 'flex', gap: 0.5 }}>
                                        <Chip label={ROLE_LABELS[u.role] || u.role} color={ROLE_COLORS[u.role] || 'default'} size="small" />
                                        <Chip
                                            label={u.active ? 'Activo' : 'Inactivo'}
                                            color={u.active ? 'success' : 'default'}
                                            size="small"
                                            variant={u.active ? 'filled' : 'outlined'}
                                            onClick={() => handleToggleActive(u)}
                                            sx={{ cursor: 'pointer' }}
                                        />
                                    </Box>
                                </Box>
                                <Typography variant="body2">{u.displayName}</Typography>
                                {u.defaultVehicle && (
                                    <Typography variant="caption" color="text.secondary">
                                        Vehículo: {u.defaultVehicle.name || u.defaultVehicle.identifier}
                                    </Typography>
                                )}
                                <Box sx={{ mt: 1 }}>
                                    <Button size="small" startIcon={<EditIcon />} onClick={() => handleOpenEdit(u)} sx={{ minHeight: 44, textTransform: 'none' }}>
                                        Editar
                                    </Button>
                                </Box>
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

            <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 0, width: { xs: '95vw', sm: 'auto' }, margin: { xs: 1, sm: 3 } } }}>
                <DialogTitle sx={{ fontFamily: designTokens.typography.fontFamily, fontWeight: 600 }}>
                    {editing ? 'Editar usuario' : 'Crear usuario'}
                </DialogTitle>
                <DialogContent>
                    <TextField
                        fullWidth
                        label="Identificador"
                        value={form.identifier}
                        onChange={(e) => setForm((f) => ({ ...f, identifier: e.target.value }))}
                        disabled={!!editing}
                        sx={{ mt: 1 }}
                        helperText={editing ? 'No se puede cambiar el identificador' : 'Ej: DNI, código empleado, etc.'}
                    />
                    <TextField
                        fullWidth
                        label="Nombre para mostrar"
                        value={form.displayName}
                        onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
                        sx={{ mt: 2 }}
                    />
                    <FormControl fullWidth sx={{ mt: 2 }}>
                        <InputLabel>Rol</InputLabel>
                        <Select
                            value={form.role}
                            label="Rol"
                            onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
                        >
                            <MenuItem value="ALUMNO">Alumno</MenuItem>
                            <MenuItem value="INSTRUCTOR">Instructor</MenuItem>
                            <MenuItem value="ADMIN_TRAINING">Admin Training</MenuItem>
                        </Select>
                    </FormControl>
                    <FormControl fullWidth sx={{ mt: 2 }}>
                        <InputLabel>Vehículo por defecto</InputLabel>
                        <Select
                            value={form.defaultVehicleId}
                            label="Vehículo por defecto"
                            onChange={(e) => setForm((f) => ({ ...f, defaultVehicleId: e.target.value }))}
                        >
                            <MenuItem value="">Ninguno</MenuItem>
                            {vehicles.map((v) => (
                                <MenuItem key={v.id} value={v.id}>
                                    {v.name || v.identifier}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setDialogOpen(false)} sx={{ borderRadius: 0 }}>Cancelar</Button>
                    <Button
                        variant="contained"
                        onClick={handleSave}
                        disabled={saving || !form.displayName.trim() || (!editing && !form.identifier.trim())}
                        sx={{ ...designTokens.btnPrimary, borderRadius: 2 }}
                    >
                        {saving ? 'Guardando...' : 'Guardar'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};
