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
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import BuildIcon from '@mui/icons-material/Build';
import { toast } from 'react-hot-toast';
import { useTrainingAuth } from '../../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders } from '../../../config/api';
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
    const { token, user } = useTrainingAuth();
    const navigate = useNavigate();
    const [kiosks, setKiosks] = useState<Kiosk[]>([]);
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [loading, setLoading] = useState(true);
    const [createOpen, setCreateOpen] = useState(false);
    const [repairOpen, setRepairOpen] = useState<{ kiosk: Kiosk } | null>(null);
    const [createForm, setCreateForm] = useState({ kioskCode: '', vehicleId: '' });
    const [repairForm, setRepairForm] = useState({ vehicleId: '', pin: '' });
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!user) return;
        if (user.role !== 'ADMIN_TRAINING') {
            navigate('/training/instructor/students', { replace: true });
        }
    }, [user, navigate]);

    const fetchData = useCallback(async () => {
        if (!token) return;
        setLoading(true);
        try {
            const [kiosksRes, vehiclesRes] = await Promise.all([
                fetch(TRAINING_ENDPOINTS.ADMIN_KIOSKS, { headers: createTrainingAuthHeaders(token) }),
                fetch(TRAINING_ENDPOINTS.ADMIN_VEHICLES, { headers: createTrainingAuthHeaders(token) }),
            ]);
            if (kiosksRes.ok) {
                const d = await kiosksRes.json();
                setKiosks((d.kiosks || []) as Kiosk[]);
            }
            if (vehiclesRes.ok) {
                const d = await vehiclesRes.json();
                setVehicles((d.vehicles || []) as Vehicle[]);
            }
        } catch {
            setKiosks([]);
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
            const res = await fetch(TRAINING_ENDPOINTS.ADMIN_KIOSKS, {
                method: 'POST',
                headers: createTrainingAuthHeaders(token),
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
            const res = await fetch(TRAINING_ENDPOINTS.ADMIN_KIOSK_REPAIR(repairOpen.kiosk.id), {
                method: 'POST',
                headers: createTrainingAuthHeaders(token),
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

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
                <Typography color="text.secondary">Cargando...</Typography>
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
            <TableContainer component={Paper} variant="outlined" className={kiosks.length > 0 ? 'training-table-container-with-action-bar' : 'training-table-container-with-page-header'} sx={{ flex: 1, minHeight: 0, overflow: 'auto', width: '100%', ...designTokens.paper, bgcolor: '#ffffff' }}>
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
                                <TableCell sx={{ py: 0.5, px: 1 }}>{k.active ? 'Sí' : 'No'}</TableCell>
                                <TableCell align="right" sx={{ py: 0.5, px: 1 }}>
                                    <Button
                                        size="small"
                                        startIcon={<BuildIcon />}
                                        onClick={() => handleOpenRepair(k)}
                                        sx={{ minHeight: 36, borderRadius: 0 }}
                                    >
                                        Re-pair
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>

            {kiosks.length === 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                    No hay kiosks. Crea uno para asignar un dispositivo a un vehículo.
                </Typography>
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
