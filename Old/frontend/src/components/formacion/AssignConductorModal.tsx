/**
 * AssignConductorModal - Modal para asignar conductor a sesión
 *
 * Permite:
 * - Seleccionar conductor existente de la organización
 * - Crear conductor nuevo y asignarlo
 *
 * @version 1.0
 * @date 2026-02-10
 */

import PersonAddIcon from '@mui/icons-material/PersonAdd';
import Alert from '@mui/material/Alert';
import Autocomplete from '@mui/material/Autocomplete';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useState } from 'react';
import { apiService } from '../../services/api';
import { conductoresService, type Conductor } from '../../services/conductores';
import { logger } from '../../utils/logger';

interface AssignConductorModalProps {
    open: boolean;
    onClose: () => void;
    sessionId: string;
    sessionLabel?: string;
    onSuccess?: () => void;
}

export const AssignConductorModal: React.FC<AssignConductorModalProps> = ({
    open,
    onClose,
    sessionId,
    sessionLabel,
    onSuccess
}) => {
    const [tab, setTab] = useState<0 | 1>(0);
    const [conductores, setConductores] = useState<Conductor[]>([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [selectedConductor, setSelectedConductor] = useState<Conductor | null>(null);

    // Crear conductor
    const [newName, setNewName] = useState('');
    const [newEmail, setNewEmail] = useState('');

    const loadConductores = useCallback(async () => {
        if (!open) return;
        setLoading(true);
        setError(null);
        try {
            const result = await conductoresService.list({ limit: 100 });
            setConductores(result.conductores);
        } catch (err: unknown) {
            logger.error('Error cargando conductores:', err);
            setError(err instanceof Error ? err.message : 'Error al cargar conductores');
        } finally {
            setLoading(false);
        }
    }, [open]);

    useEffect(() => {
        if (open) {
            loadConductores();
            setTab(0);
            setSelectedConductor(null);
            setNewName('');
            setNewEmail('');
        }
    }, [open, loadConductores]);

    const handleAssignExisting = async () => {
        if (!selectedConductor?.id) {
            setError('Selecciona un conductor');
            return;
        }
        setSaving(true);
        setError(null);
        try {
            const response = await apiService.patch(`/api/sessions/${sessionId}/conductor`, {
                conductorId: selectedConductor.id
            });
            if (response.success) {
                logger.info('Conductor asignado correctamente');
                onSuccess?.();
                onClose();
            } else {
                throw new Error(response.message || 'Error al asignar');
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Error al asignar conductor');
        } finally {
            setSaving(false);
        }
    };

    const handleCreateAndAssign = async () => {
        if (!newName.trim()) {
            setError('El nombre es obligatorio');
            return;
        }
        setSaving(true);
        setError(null);
        try {
            const conductor = await conductoresService.create({
                name: newName.trim(),
                email: newEmail.trim() || undefined
            });
            const response = await apiService.patch(`/api/sessions/${sessionId}/conductor`, {
                conductorId: conductor.id
            });
            if (response.success) {
                logger.info('Conductor creado y asignado correctamente');
                onSuccess?.();
                onClose();
            } else {
                throw new Error(response.message || 'Error al asignar');
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Error al crear y asignar');
        } finally {
            setSaving(false);
        }
    };

    const handleClearConductor = async () => {
        setSaving(true);
        setError(null);
        try {
            const response = await apiService.patch(`/api/sessions/${sessionId}/conductor`, {
                conductorId: null
            });
            if (response.success) {
                logger.info('Conductor desasignado');
                onSuccess?.();
                onClose();
            } else {
                throw new Error(response.message || 'Error al desasignar');
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Error al desasignar');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onClose={() => !saving && onClose()} maxWidth="sm" fullWidth>
            <DialogTitle>
                Asignar conductor a sesión
                {sessionLabel && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {sessionLabel}
                    </Typography>
                )}
            </DialogTitle>
            <DialogContent dividers>
                {error && (
                    <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
                        {error}
                    </Alert>
                )}

                <Tabs value={tab} onChange={(_, v) => setTab(v as 0 | 1)} sx={{ mb: 2 }}>
                    <Tab label="Seleccionar existente" />
                    <Tab label="Crear nuevo" />
                </Tabs>

                {tab === 0 && (
                    <Box>
                        <Autocomplete
                            options={conductores}
                            getOptionLabel={(option) => `${option.name}${option.email ? ` (${option.email})` : ''}${option.dni ? ` - ${option.dni}` : ''}`}
                            value={selectedConductor}
                            onChange={(_, newValue) => setSelectedConductor(newValue)}
                            loading={loading}
                            filterOptions={(options, { inputValue }) => {
                                const search = inputValue.trim().toLowerCase();
                                if (!search) return options;
                                return options.filter(
                                    (c) =>
                                        c.name.toLowerCase().includes(search) ||
                                        (c.email && c.email.toLowerCase().includes(search)) ||
                                        (c.dni && c.dni.toLowerCase().includes(search))
                                );
                            }}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    placeholder="Buscar por nombre, email o DNI..."
                                    label="Conductor"
                                    helperText="Escribe para buscar en la lista de conductores"
                                />
                            )}
                            noOptionsText="No hay conductores registrados. Crea uno en la pestaña Crear nuevo."
                        />
                    </Box>
                )}

                {tab === 1 && (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <TextField
                            label="Nombre *"
                            fullWidth
                            value={newName}
                            onChange={(e) => setNewName(e.target.value)}
                            placeholder="Nombre completo del conductor"
                        />
                        <TextField
                            label="Email"
                            fullWidth
                            type="email"
                            value={newEmail}
                            onChange={(e) => setNewEmail(e.target.value)}
                            placeholder="email@ejemplo.com"
                        />
                    </Box>
                )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
                <Button onClick={onClose} disabled={saving}>
                    Cancelar
                </Button>
                {tab === 0 ? (
                    <>
                        <Button
                            variant="outlined"
                            color="warning"
                            onClick={handleClearConductor}
                            disabled={saving}
                        >
                            Desasignar
                        </Button>
                        <Button
                            variant="contained"
                            onClick={handleAssignExisting}
                            disabled={saving || !selectedConductor}
                        >
                            {saving ? 'Asignando...' : 'Asignar'}
                        </Button>
                    </>
                ) : (
                    <Button
                        variant="contained"
                        startIcon={<PersonAddIcon />}
                        onClick={handleCreateAndAssign}
                        disabled={saving || !newName.trim()}
                    >
                        {saving ? 'Creando...' : 'Crear y asignar'}
                    </Button>
                )}
            </DialogActions>
        </Dialog>
    );
};

export default AssignConductorModal;
