import React, { useCallback, useEffect, useState } from 'react';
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
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import Alert from '@mui/material/Alert';
import Chip from '@mui/material/Chip';
import AddIcon from '@mui/icons-material/Add';
import BuildIcon from '@mui/icons-material/Build';
import { toast } from 'react-hot-toast';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, API_CONFIG, trainingFetch } from '../../../config/api';
import { designTokens } from '../designTokens';
import { PageHeader } from '../components/PageHeader';
import Paper from '@mui/material/Paper';


interface Kiosk {
    id: string;
    kioskCode: string;
    vehicleId: string;
    vehicle?: { id: string; identifier: string; name: string };
    active: boolean;
    lastSeenAt: string | null;
    createdAt: string;
}

interface Vehicle {
    id: string;
    identifier: string;
    name: string;
}

export const AdminKiosksPage: React.FC = () => {
    const { token } = useTrainingAuth();
    const [kiosks, setKiosks] = useState<Kiosk[]>([]);
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [loading, setLoading] = useState(true);
    const [createOpen, setCreateOpen] = useState(false);
    const [repairOpen, setRepairOpen] = useState<{ kiosk: Kiosk } | null>(null);
    const [createForm, setCreateForm] = useState({ kioskCode: '', vehicleId: '' });
    const [repairForm, setRepairForm] = useState({ vehicleId: '', pin: '' });
    const [saving, setSaving] = useState(false);
    const [fetchError, setFetchError] = useState(false);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);

    const fetchData = useCallback(async () => {
        if (!token) return;
        setLoading(true);
        setFetchError(false);
        try {
            const [kiosksRes, vehiclesRes] = await Promise.all([
                trainingFetch(TRAINING_ENDPOINTS.ADMIN_KIOSKS, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }),
                trainingFetch(TRAINING_ENDPOINTS.ADMIN_VEHICLES, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.REQUEST }),
            ]);
            if (kiosksRes.ok) {
                const d = await kiosksRes.json();
                setKiosks((d.kiosks || []) as Kiosk[]);
                setPage(d.pagination?.page ?? 1);
                setTotalPages(d.pagination?.totalPages ?? 1);
            }
            if (vehiclesRes.ok) {
                const d = await vehiclesRes.json();
                setVehicles((d.vehicles || []) as Vehicle[]);
            }
        } catch {
            setKiosks([]);
            setFetchError(true);
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleOpenCreate = () => {
        setCreateForm({ kioskCode: '', vehicleId: vehicles[0]?.id ?? '' });
        setCreateOpen(true);
    };

    const handleCreate = async () => {
        if (!token || !createForm.kioskCode.trim() || !createForm.vehicleId) return;
        setSaving(true);
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_KIOSKS, {
                method: 'POST',
                headers: createTrainingAuthHeaders(token),
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
                body: JSON.stringify({
                    kioskCode: createForm.kioskCode.trim(),
                    vehicleId: createForm.vehicleId,
                }),
            });
            const data = await res.json();
            if (res.ok) {
                toast.success('Kiosk creado');
                setCreateOpen(false);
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

    const handleOpenRepair = (kiosk: Kiosk) => {
        setRepairForm({ vehicleId: kiosk.vehicleId, pin: '' });
        setRepairOpen({ kiosk });
    };

    const handleRepair = async () => {
        if (!token || !repairOpen || !repairForm.vehicleId || !repairForm.pin.trim()) return;
        setSaving(true);
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_KIOSK_REPAIR(repairOpen.kiosk.id), {
                method: 'POST',
                headers: createTrainingAuthHeaders(token),
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
                body: JSON.stringify({
                    vehicleId: repairForm.vehicleId,
                    pin: repairForm.pin.trim(),
                }),
            });
            const data = await res.json();
            if (res.ok) {
                toast.success('Kiosk re-asignado');
                setRepairOpen(null);
                fetchData();
            } else {
                toast.error(data.error || 'Error al re-pair');
            }
        } catch {
            toast.error('Error de conexión');
        } finally {
            setSaving(false);
        }
    };

    const formatDate = (s: string | null) => (s ? new Date(s).toLocaleString() : '—');

    const handleToggleActive = async (k: Kiosk) => {
        if (!token) return;
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ADMIN_KIOSK(k.id), {
                method: 'PUT',
                headers: createTrainingAuthHeaders(token),
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
                body: JSON.stringify({ active: !k.active }),
            });
            if (res.ok) {
                toast.success(k.active ? 'Kiosk desactivado' : 'Kiosk activado');
                fetchData();
            } else {
                const data = await res.json();
                toast.error(data.error || 'Error al cambiar estado');
            }
        } catch {
            toast.error('Error de conexión');
        }
    };

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flex: 1, py: 6 }}>
                <CircularProgress sx={{ color: '#0d47a1' }} />
            </Box>
        );
    }

    if (fetchError) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flex: 1, py: 6 }}>
                <Alert severity="error" action={<Button size="small" onClick={fetchData} sx={{ minHeight: 36 }}>Reintentar</Button>}>
                    Error al cargar los kiosks
                </Alert>
            </Box>
        );
    }

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, overflow: 'hidden', width: '100%' }}>
            <PageHeader
                title="Kiosks"
                backTo="/training/instructor/students"
                hideBack
                action={kiosks.length > 0 ? (
                    <Button size="small" startIcon={<AddIcon sx={{ fontSize: 16 }} />} variant="contained" onClick={handleOpenCreate}
                        sx={{ minHeight: 44, py: 0.5, px: 1, fontSize: '0.75rem', ...designTokens.btnPrimary, borderRadius: 0 }}>
                        Crear kiosk
                    </Button>
                ) : undefined}
            />
            {kiosks.length === 0 ? (
                <Box className="training-body-full" sx={{ flex: 1, overflow: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
                    <Box sx={{ textAlign: 'center', ...designTokens.paper, p: 4 }}>
                        <Typography variant="body1" color="text.secondary" gutterBottom>
                            No hay kiosks registrados
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                            Crea uno para asignar un dispositivo físico a un vehículo
                        </Typography>
                        <Button variant="contained" startIcon={<AddIcon />} onClick={handleOpenCreate} sx={{ ...designTokens.btnPrimary, borderRadius: 0 }}>
                            Crear kiosk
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
                                <TableCell sx={designTokens.tableHeader}>Vehículo</TableCell>
                                <TableCell sx={designTokens.tableHeader}>Última actividad</TableCell>
                                <TableCell sx={designTokens.tableHeader}>Activo</TableCell>
                                <TableCell align="right" sx={designTokens.tableHeader}>Acciones</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {kiosks.map((k) => (
                                <TableRow key={k.id} sx={{ '&:hover': { bgcolor: 'rgba(13,71,161,0.04)' } }}>
                                    <TableCell sx={{ py: 0.5, px: 1 }}>
                                        <Typography fontWeight="medium">{k.kioskCode}</Typography>
                                    </TableCell>
                                    <TableCell sx={{ py: 0.5, px: 1 }}>
                                        {k.vehicle?.identifier ?? k.vehicle?.name ?? k.vehicleId}
                                    </TableCell>
                                    <TableCell sx={{ py: 0.5, px: 1 }}>{formatDate(k.lastSeenAt)}</TableCell>
                                    <TableCell sx={{ py: 0.5, px: 1 }}>
                                        <Chip
                                            label={k.active ? 'Activo' : 'Inactivo'}
                                            color={k.active ? 'success' : 'default'}
                                            size="small"
                                            variant={k.active ? 'filled' : 'outlined'}
                                            onClick={() => handleToggleActive(k)}
                                            sx={{ cursor: 'pointer', minHeight: 28 }}
                                        />
                                    </TableCell>
                                    <TableCell align="right" sx={{ py: 0.5, px: 1 }}>
                                        <Button
                                            size="small"
                                            startIcon={<BuildIcon />}
                                            onClick={() => handleOpenRepair(k)}
                                            sx={{ minHeight: 44, borderRadius: 0 }}
                                        >
                                            Re-pair
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </TableContainer>

                <Box sx={{ flexShrink: 0, display: { xs: 'block', md: 'none' } }}>
                    {kiosks.map((k) => (
                        <Box key={k.id} sx={{ p: 2, mb: 1, border: '1px solid', borderColor: 'divider', borderRadius: 0 }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.5 }}>
                                <Typography variant="subtitle2" sx={{ fontFamily: 'monospace' }}>{k.kioskCode}</Typography>
                                <Chip
                                    label={k.active ? 'Activo' : 'Inactivo'}
                                    color={k.active ? 'success' : 'default'}
                                    size="small"
                                    variant={k.active ? 'filled' : 'outlined'}
                                    onClick={() => handleToggleActive(k)}
                                    sx={{ cursor: 'pointer' }}
                                />
                            </Box>
                            <Typography variant="body2" color="text.secondary">
                                Vehículo: {k.vehicle?.identifier ?? k.vehicle?.name ?? k.vehicleId}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                Última actividad: {formatDate(k.lastSeenAt)}
                            </Typography>
                            <Box sx={{ mt: 1, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                <Button
                                    size="small"
                                    startIcon={<BuildIcon />}
                                    onClick={() => handleOpenRepair(k)}
                                    sx={{ minHeight: 44, textTransform: 'none' }}
                                >
                                    Re-pair
                                </Button>
                            </Box>
                        </Box>
                    ))}
                </Box>
            </>
            )}

            <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 0 } }}>
                <DialogTitle sx={{ fontFamily: designTokens.typography.fontFamily, fontWeight: 600 }}>Crear kiosk</DialogTitle>
                <DialogContent>
                    <TextField
                        fullWidth
                        label="Código kiosk"
                        value={createForm.kioskCode}
                        onChange={(e) => setCreateForm((f) => ({ ...f, kioskCode: e.target.value }))}
                        placeholder="KIOSK_01"
                        sx={{ mt: 1 }}
                        inputProps={{ style: { minHeight: 44 } }}
                    />
                    <FormControl fullWidth sx={{ mt: 2 }}>
                        <InputLabel>Vehículo</InputLabel>
                        <Select
                            value={createForm.vehicleId}
                            onChange={(e) => setCreateForm((f) => ({ ...f, vehicleId: e.target.value }))}
                            label="Vehículo"
                        >
                            {vehicles.map((v) => (
                                <MenuItem key={v.id} value={v.id}>
                                    {v.identifier} — {v.name}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setCreateOpen(false)} sx={{ borderRadius: 0 }}>Cancelar</Button>
                    <Button variant="contained" onClick={handleCreate} disabled={saving || !createForm.kioskCode.trim()} sx={{ ...designTokens.btnPrimary, borderRadius: 0 }}>
                        {saving ? 'Guardando...' : 'Crear'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={!!repairOpen} onClose={() => setRepairOpen(null)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 0 } }}>
                <DialogTitle sx={{ fontFamily: designTokens.typography.fontFamily, fontWeight: 600 }}>Re-pair kiosk {repairOpen?.kiosk.kioskCode}</DialogTitle>
                <DialogContent>
                    <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                        Reasigna este kiosk a otro vehículo. Requiere PIN de administrador.
                    </Typography>
                    <FormControl fullWidth sx={{ mb: 2 }}>
                        <InputLabel>Nuevo vehículo</InputLabel>
                        <Select
                            value={repairForm.vehicleId}
                            onChange={(e) => setRepairForm((f) => ({ ...f, vehicleId: e.target.value }))}
                            label="Nuevo vehículo"
                        >
                            {vehicles.map((v) => (
                                <MenuItem key={v.id} value={v.id}>
                                    {v.identifier} — {v.name}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <TextField
                        fullWidth
                        type="password"
                        label="PIN de administrador"
                        value={repairForm.pin}
                        onChange={(e) => setRepairForm((f) => ({ ...f, pin: e.target.value }))}
                        placeholder="TRAINING_ADMIN_PIN"
                        inputProps={{ style: { minHeight: 44 } }}
                    />
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setRepairOpen(null)} sx={{ borderRadius: 0 }}>Cancelar</Button>
                    <Button
                        variant="contained"
                        onClick={handleRepair}
                        disabled={saving || !repairForm.vehicleId || !repairForm.pin.trim()}
                        sx={{ ...designTokens.btnPrimary, borderRadius: 0 }}
                    >
                        {saving ? 'Guardando...' : 'Re-pair'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};
