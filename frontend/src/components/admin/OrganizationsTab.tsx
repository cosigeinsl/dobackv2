import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import RefreshIcon from '@mui/icons-material/Refresh';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useState } from 'react';
import { AdminAPI } from '../../api/admin';
import { OrganizationDTO, ViewMode } from '../../types/admin';
import { logger } from '../../utils/logger';

const OrganizationsTab: React.FC = () => {
    const [organizations, setOrganizations] = useState<OrganizationDTO[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editingOrg, setEditingOrg] = useState<OrganizationDTO | null>(null);
    const [formData, setFormData] = useState<{ name: string; viewMode: ViewMode; anonymize: boolean }>({ name: '', viewMode: 'STANDARD', anonymize: false });

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await AdminAPI.getOrganizations();
            setOrganizations(data);
        } catch (err) {
            logger.error('Error cargando organizaciones', { err });
            setError('Error al cargar organizaciones');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleOpenDialog = (org?: OrganizationDTO) => {
        if (org) {
            setEditingOrg(org);
            setFormData({ name: org.name, viewMode: org.viewMode || 'STANDARD', anonymize: org.anonymize || false });
        } else {
            setEditingOrg(null);
            setFormData({ name: '', viewMode: 'STANDARD', anonymize: false });
        }
        setDialogOpen(true);
    };

    const handleCloseDialog = () => {
        setDialogOpen(false);
        setEditingOrg(null);
    };

    const handleSave = async () => {
        try {
            if (editingOrg) {
                await AdminAPI.updateOrganization(editingOrg.id, formData);
                setSuccess('Organización actualizada correctamente');
            } else {
                await AdminAPI.createOrganization(formData);
                setSuccess('Organización creada correctamente');
            }
            handleCloseDialog();
            await loadData();
        } catch (err) {
            logger.error('Error guardando organización', { err });
            setError('Error al guardar organización');
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('¿Estás seguro de eliminar esta organización?')) return;
        try {
            await AdminAPI.deleteOrganization(id);
            setSuccess('Organización eliminada correctamente');
            await loadData();
        } catch (err) {
            logger.error('Error eliminando organización', { err });
            setError('Error al eliminar organización');
        }
    };

    const formatDate = (dateString: string): string => {
        return new Date(dateString).toLocaleString('es-ES', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    };

    if (loading) {
        return (
            <Box display="flex" justifyContent="center" alignItems="center" minHeight="200px">
                <CircularProgress />
            </Box>
        );
    }

    return (
        <Box>
            <Typography variant="h6" gutterBottom>
                Organizaciones
            </Typography>

            {/* Acciones */}
            <Paper sx={{ p: 2, mb: 3 }}>
                <Stack direction="row" spacing={2}>
                    <Button
                        variant="contained"
                        startIcon={<AddIcon />}
                        onClick={() => handleOpenDialog()}
                    >
                        Nueva Organización
                    </Button>
                    <Button
                        variant="outlined"
                        startIcon={<RefreshIcon />}
                        onClick={loadData}
                        disabled={loading}
                    >
                        Actualizar
                    </Button>
                </Stack>
            </Paper>

            {/* Tabla */}
            <TableContainer component={Paper}>
                <Table>
                    <TableHead>
                        <TableRow>
                            <TableCell>Nombre</TableCell>
                            <TableCell>ID</TableCell>
                            <TableCell>Modo Vista</TableCell>
                            <TableCell>Anonimizado</TableCell>
                            <TableCell>Creada</TableCell>
                            <TableCell>Acciones</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {organizations.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={6} align="center">
                                    <Typography color="text.secondary">No hay organizaciones</Typography>
                                </TableCell>
                            </TableRow>
                        ) : (
                            organizations.map((org) => (
                                <TableRow key={org.id}>
                                    <TableCell>{org.name}</TableCell>
                                    <TableCell>
                                        <Typography variant="caption" sx={{ fontFamily: 'monospace' }}>
                                            {org.id.substring(0, 8)}...
                                        </Typography>
                                    </TableCell>
                                    <TableCell>
                                        <Chip label={org.viewMode || 'STANDARD'} size="small" />
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            label={org.anonymize ? 'Sí' : 'No'}
                                            color={org.anonymize ? 'warning' : 'default'}
                                            size="small"
                                        />
                                    </TableCell>
                                    <TableCell>{formatDate(org.createdAt)}</TableCell>
                                    <TableCell>
                                        <Stack direction="row" spacing={1}>
                                            <IconButton size="small" onClick={() => handleOpenDialog(org)}>
                                                <EditIcon fontSize="small" />
                                            </IconButton>
                                            <IconButton size="small" onClick={() => handleDelete(org.id)} color="error">
                                                <DeleteIcon fontSize="small" />
                                            </IconButton>
                                        </Stack>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Dialog */}
            <Dialog open={dialogOpen} onClose={handleCloseDialog} maxWidth="sm" fullWidth>
                <DialogTitle>{editingOrg ? 'Editar Organización' : 'Nueva Organización'}</DialogTitle>
                <DialogContent>
                    <Stack spacing={3} sx={{ mt: 1 }}>
                        <TextField
                            label="Nombre"
                            value={formData.name}
                            onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                            fullWidth
                            required
                        />
                        <TextField
                            label="Modo Vista"
                            value={formData.viewMode}
                            onChange={(e) => setFormData(prev => ({ ...prev, viewMode: e.target.value as ViewMode }))}
                            fullWidth
                            select
                            SelectProps={{ native: true }}
                        >
                            <option value="STANDARD">Standard</option>
                            <option value="OPERATIVO">Operativo</option>
                            <option value="EVALUACION">Evaluación</option>
                            <option value="ANALISTA">Analista</option>
                            <option value="COMPLETO">Completo</option>
                        </TextField>
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={handleCloseDialog}>Cancelar</Button>
                    <Button onClick={handleSave} variant="contained" disabled={!formData.name}>
                        {editingOrg ? 'Guardar' : 'Crear'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Snackbars */}
            {error && (
                <Alert severity="error" sx={{ mt: 2 }} onClose={() => setError(null)}>
                    {error}
                </Alert>
            )}
            {success && (
                <Alert severity="success" sx={{ mt: 2 }} onClose={() => setSuccess(null)}>
                    {success}
                </Alert>
            )}
        </Box>
    );
};

export default OrganizationsTab;