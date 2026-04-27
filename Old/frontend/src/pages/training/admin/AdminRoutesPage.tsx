import React, { useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import { toast } from 'react-hot-toast';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, API_CONFIG, trainingFetch, ROUTE_URL_PLACEHOLDER } from '../../../config/api';
import { designTokens } from '../designTokens';
import { PageHeader } from '../components/PageHeader';


interface Route {
    id: string;
    code: string;
    name: string;
    order: number;
    active: boolean;
    routeUrl?: string | null;
    geometry?: { type: string; coordinates: [number, number][] };
    vehicleId?: string | null;
    vehicle?: { id: string; identifier: string; name: string } | null;
}

export const AdminRoutesPage: React.FC = () => {
    const { token } = useTrainingAuth();
    const [routes, setRoutes] = useState<Route[]>([]);
    const [vehicles, setVehicles] = useState<Array<{ id: string; identifier: string; name: string }>>([]);
    const [loading, setLoading] = useState(true);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editing, setEditing] = useState<Route | null>(null);
    const [form, setForm] = useState({ code: '', name: '', description: '', order: 0, vehicleId: '', routeUrl: '', kmzBase64: '' as string });
    const [saving, setSaving] = useState(false);
    const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
    const [fetchError, setFetchError] = useState(false);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    const fetchData = useCallback(async () => {
        if (!token) return;
        setLoading(true);
        setFetchError(false);
        try {
            const [routesRes, vehiclesRes] = await Promise.all([
                trainingFetch(`${TRAINING_ENDPOINTS.ADMIN_ROUTES}?page=${page}&limit=50`, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }),
                trainingFetch(TRAINING_ENDPOINTS.ADMIN_VEHICLES, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }),
            ]);
            if (routesRes.ok) {
                const d = await routesRes.json();
                setRoutes((d.routes || []) as Route[]);
                setTotalPages(d.pagination?.totalPages ?? 1);
            }
            if (vehiclesRes.ok) {
                const d = await vehiclesRes.json();
                setVehicles(d.vehicles || []);
            }
        } catch {
            setRoutes([]);
            setVehicles([]);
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
        setForm({ code: '', name: '', description: '', order: routes.length, vehicleId: '', routeUrl: '', kmzBase64: '' });
        setDialogOpen(true);
    };

    const handleOpenEdit = (r: Route) => {
        setEditing(r);
        setForm({
            code: r.code,
            name: r.name,
            description: '',
            order: r.order,
            vehicleId: r.vehicleId ?? r.vehicle?.id ?? '',
            routeUrl: r.routeUrl ?? '',
            kmzBase64: '',
        });
        setDialogOpen(true);
    };

    const handleKmzChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            const result = reader.result as string;
            const base64 = result.includes(',') ? result.split(',')[1] : result;
            setForm((f) => ({ ...f, kmzBase64: base64 || '' }));
        };
        reader.readAsDataURL(file);
    };

    const handleSave = async () => {
        if (!token || !form.code.trim() || !form.name.trim()) return;
        setSaving(true);
        try {
            const body = {
                code: form.code.trim(),
                name: form.name.trim(),
                description: form.description.trim() || undefined,
                order: form.order,
                vehicleId: form.vehicleId?.trim() || undefined,
                routeUrl: form.routeUrl.trim() || undefined,
                ...(form.kmzBase64 ? { kmzBase64: form.kmzBase64 } : {}),
            };
            if (editing) {
                const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_ROUTE(editing.id), {
                    method: 'PUT',
                    headers: createTrainingAuthHeaders(token),
                    timeout: API_CONFIG.TIMEOUTS.REQUEST,
                    body: JSON.stringify(body),
                });
                const data = await res.json();
                if (res.ok) {
                    toast.success('Ruta actualizada');
                    setDialogOpen(false);
                    fetchData();
                } else {
                    toast.error(data.error || 'Error al actualizar');
                }
            } else {
                const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_ROUTES, {
                    method: 'POST',
                    headers: createTrainingAuthHeaders(token),
                    timeout: API_CONFIG.TIMEOUTS.REQUEST,
                    body: JSON.stringify(body),
                });
                const data = await res.json();
                if (res.ok) {
                    toast.success('Ruta creada');
                    setDialogOpen(false);
                    fetchData();
                } else {
                    toast.error(data.error || 'Error al crear');
                }
            }
        } catch {
            toast.error('Error de conexión');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!token || !deleteConfirm) return;
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_ROUTE(deleteConfirm), {
                method: 'DELETE',
                headers: createTrainingAuthHeaders(token),
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
            });
            if (res.ok) {
                toast.success('Ruta eliminada');
                fetchData();
            } else {
                const data = await res.json();
                toast.error(data.error || 'Error al eliminar');
            }
        } catch {
            toast.error('Error de conexión');
        } finally {
            setDeleteConfirm(null);
        }
    };

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', width: '100%' }}>
            <PageHeader
                title="Rutas"
                backTo="/training/instructor/students"
                hideBack
                action={!loading && routes.length > 0 ? (
                    <Button size="small" variant="contained" startIcon={<AddIcon sx={{ fontSize: 16 }} />} onClick={handleOpenCreate}
                        sx={{ minHeight: 44, py: 0.5, px: 1, fontSize: '0.75rem', fontWeight: 600, ...designTokens.btnPrimary, borderRadius: 0 }}>
                        Crear ruta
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
                        Error al cargar las rutas
                    </Alert>
                </Box>
            ) : routes.length === 0 ? (
                <Box className="training-body-full" sx={{ flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
                    <Box sx={{ textAlign: 'center', ...designTokens.paper, p: 4 }}>
                        <Typography variant="body1" color="text.secondary" gutterBottom>
                            No hay rutas de formación configuradas
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Crea la primera ruta para que los alumnos puedan iniciar sesiones
                        </Typography>
                        <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate} sx={{ ...designTokens.btnPrimary, borderRadius: 0 }}>
                            Crear ruta
                        </Button>
                    </Box>
                </Box>
            ) : (
                <>
                    <TableContainer component={Paper} variant="outlined" className="training-table-container-with-action-bar" sx={{ flex: 1, minHeight: 0, overflow: 'auto', width: '100%', display: { xs: 'none', md: 'block' }, ...designTokens.paper, bgcolor: '#ffffff' }}>
                        <Table size="small" sx={{ width: '100%' }}>
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={designTokens.tableHeader}>Código</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Nombre</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Orden</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Vehículo</TableCell>
                                    <TableCell sx={designTokens.tableHeader}>Activa</TableCell>
                                    <TableCell align="right" sx={designTokens.tableHeader}>Acciones</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {routes.map((r) => (
                                    <TableRow key={r.id} sx={{ '&:hover': { bgcolor: 'rgba(13,71,161,0.04)' } }}>
                                        <TableCell sx={{ py: 0.5, px: 1 }}>{r.code}</TableCell>
                                        <TableCell sx={{ py: 0.5, px: 1 }}>{r.name}</TableCell>
                                        <TableCell sx={{ py: 0.5, px: 1 }}>{r.order}</TableCell>
                                        <TableCell sx={{ py: 0.5, px: 1 }}>{r.vehicle?.name || r.vehicle?.identifier || '—'}</TableCell>
                                        <TableCell sx={{ py: 0.5, px: 1 }}>{r.active ? 'Sí' : 'No'}</TableCell>
                                        <TableCell align="right" sx={{ py: 0.5, px: 1 }}>
                                            <IconButton size="small" onClick={() => handleOpenEdit(r)} aria-label="Editar">
                                                <EditIcon fontSize="small" />
                                            </IconButton>
                                            <IconButton size="small" onClick={() => setDeleteConfirm(r.id)} aria-label="Eliminar" sx={{ color: 'error.main' }}>
                                                <DeleteIcon fontSize="small" />
                                            </IconButton>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>

                    <Box sx={{ flexShrink: 0, display: { xs: 'block', md: 'none' } }}>
                        {routes.map((r) => (
                            <Box key={r.id} sx={{ p: 2, mb: 1, border: '1px solid', borderColor: 'divider', borderRadius: 0 }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                                    <Typography variant="subtitle2" sx={{ fontFamily: 'monospace' }}>{r.code}</Typography>
                                    <Chip
                                        label={r.active ? 'Activa' : 'Inactiva'}
                                        color={r.active ? 'success' : 'default'}
                                        size="small"
                                        variant={r.active ? 'filled' : 'outlined'}
                                    />
                                </Box>
                                <Typography variant="body2">{r.name}</Typography>
                                {r.vehicle && (
                                    <Typography variant="caption" color="text.secondary">
                                        Vehículo: {r.vehicle.name || r.vehicle.identifier}
                                    </Typography>
                                )}
                                <Box sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                    <Button size="small" startIcon={<EditIcon />} onClick={() => handleOpenEdit(r)} sx={{ minHeight: 44, textTransform: 'none' }}>
                                        Editar
                                    </Button>
                                    <Button size="small" startIcon={<DeleteIcon />} color="error" onClick={() => setDeleteConfirm(r.id)} sx={{ minHeight: 44, textTransform: 'none' }}>
                                        Eliminar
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

            <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 0 } }}>
                <DialogTitle sx={{ fontFamily: designTokens.typography.fontFamily, fontWeight: 600 }}>{editing ? 'Editar ruta' : 'Crear ruta'}</DialogTitle>
                <DialogContent>
                    <TextField
                        fullWidth
                        label="Código"
                        value={form.code}
                        onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                        sx={{ mt: 1 }}
                    />
                    <TextField
                        fullWidth
                        label="Nombre"
                        value={form.name}
                        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        sx={{ mt: 2 }}
                    />
                    <TextField
                        fullWidth
                        label="Descripción"
                        value={form.description}
                        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                        sx={{ mt: 2 }}
                    />
                    <TextField
                        fullWidth
                        type="number"
                        label="Orden"
                        value={form.order}
                        onChange={(e) => setForm((f) => ({ ...f, order: parseInt(e.target.value, 10) || 0 }))}
                        sx={{ mt: 2 }}
                    />
                    <FormControl fullWidth sx={{ mt: 2 }}>
                        <InputLabel>Vehículo asignado</InputLabel>
                        <Select
                            value={form.vehicleId}
                            label="Vehículo asignado"
                            onChange={(e) => setForm((f) => ({ ...f, vehicleId: e.target.value }))}
                        >
                            <MenuItem value="">— Sin asignar —</MenuItem>
                            {vehicles.map((v) => (
                                <MenuItem key={v.id} value={v.id}>
                                    {v.name || v.identifier}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <TextField
                        fullWidth
                        label="URL navegación (Google Maps / MyMaps)"
                        placeholder={ROUTE_URL_PLACEHOLDER}
                        value={form.routeUrl}
                        onChange={(e) => setForm((f) => ({ ...f, routeUrl: e.target.value }))}
                        sx={{ mt: 2 }}
                    />
                    <Box sx={{ mt: 2 }}>
                        <Typography variant="body2" color="text.secondary" gutterBottom>
                            Archivo KMZ (opcional)
                        </Typography>
                        <Button variant="outlined" component="label" size="small" fullWidth>
                            {form.kmzBase64 ? 'KMZ seleccionado' : 'Seleccionar KMZ'}
                            <input type="file" accept=".kmz" hidden onChange={handleKmzChange} />
                        </Button>
                    </Box>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setDialogOpen(false)} sx={{ borderRadius: 0 }}>Cancelar</Button>
                    <Button variant="contained" onClick={handleSave} disabled={saving || !form.code.trim() || !form.name.trim()} sx={{ ...designTokens.btnPrimary, borderRadius: 2 }}>
                        {saving ? 'Guardando...' : 'Guardar'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={!!deleteConfirm} onClose={() => setDeleteConfirm(null)} PaperProps={{ sx: { borderRadius: 0 } }}>
                <DialogTitle>Confirmar eliminación</DialogTitle>
                <DialogContent>
                    <Typography variant="body2">¿Está seguro de eliminar esta ruta? Esta acción no se puede deshacer.</Typography>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setDeleteConfirm(null)} sx={{ borderRadius: 0 }}>Cancelar</Button>
                    <Button variant="contained" color="error" onClick={handleDelete} sx={{ borderRadius: 2 }}>
                        Eliminar
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};
