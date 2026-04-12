import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import RefreshIcon from '@mui/icons-material/Refresh';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useState } from 'react';
import { AdminAPI } from '../../api/admin';
import { logger } from '../../utils/logger';

interface AlertRule {
    id: string;
    name: string;
    description?: string;
    type: string;
    severity: string;
    enabled: boolean;
    conditions: unknown;
    createdAt: string;
    updatedAt: string;
}

const AlertRulesTab: React.FC = () => {
    const [rules, setRules] = useState<AlertRule[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState<string | null>(null);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await AdminAPI.getAlertRules();
            setRules(data as AlertRule[]);
        } catch (err) {
            logger.error('Error cargando reglas de alerta', { err });
            setError('Error al cargar reglas de alerta');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const handleToggle = async (id: string, enabled: boolean) => {
        try {
            await AdminAPI.toggleAlertRule(id, enabled);
            setRules(prev => prev.map(r => r.id === id ? { ...r, enabled } : r));
            setSuccess(`Regla ${enabled ? 'activada' : 'desactivada'} correctamente`);
        } catch (err) {
            logger.error('Error cambiando estado de regla', { err, id, enabled });
            setError('Error al cambiar estado de regla');
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('¿Estás seguro de eliminar esta regla?')) return;
        try {
            await AdminAPI.deleteAlertRule(id);
            setRules(prev => prev.filter(r => r.id !== id));
            setSuccess('Regla eliminada correctamente');
        } catch (err) {
            logger.error('Error eliminando regla', { err, id });
            setError('Error al eliminar regla');
        }
    };

    const getSeverityColor = (severity: string) => {
        switch (severity) {
            case 'critical': return 'error';
            case 'high': return 'warning';
            case 'medium': return 'info';
            case 'low': return 'success';
            default: return 'default';
        }
    };

    const getTypeLabel = (type: string) => {
        switch (type) {
            case 'speed': return 'Velocidad';
            case 'geofence': return 'Geocerca';
            case 'stability': return 'Estabilidad';
            case 'maintenance': return 'Mantenimiento';
            case 'emergency': return 'Emergencia';
            case 'custom': return 'Personalizada';
            default: return type;
        }
    };

    const formatDate = (dateString: string): string => {
        return new Date(dateString).toLocaleString('es-ES', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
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
                Reglas de Alerta
            </Typography>

            {/* Acciones */}
            <Paper sx={{ p: 2, mb: 3 }}>
                <Stack direction="row" spacing={2} alignItems="center">
                    <Button
                        variant="contained"
                        startIcon={<AddIcon />}
                        disabled={loading}
                    >
                        Nueva Regla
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

            {/* Tabla de Reglas */}
            <TableContainer component={Paper}>
                <Table>
                    <TableHead>
                        <TableRow>
                            <TableCell>Nombre</TableCell>
                            <TableCell>Tipo</TableCell>
                            <TableCell>Severidad</TableCell>
                            <TableCell>Estado</TableCell>
                            <TableCell>Creada</TableCell>
                            <TableCell>Acciones</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {rules.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={6} align="center">
                                    <Typography color="text.secondary">No hay reglas de alerta</Typography>
                                </TableCell>
                            </TableRow>
                        ) : (
                            rules.map((rule) => (
                                <TableRow key={rule.id}>
                                    <TableCell>
                                        <Typography variant="body2">{rule.name}</Typography>
                                        {rule.description && (
                                            <Typography variant="caption" color="text.secondary">
                                                {rule.description}
                                            </Typography>
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        <Chip label={getTypeLabel(rule.type)} size="small" />
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            label={rule.severity}
                                            color={getSeverityColor(rule.severity)}
                                            size="small"
                                        />
                                    </TableCell>
                                    <TableCell>
                                        <Chip
                                            label={rule.enabled ? 'Activa' : 'Inactiva'}
                                            color={rule.enabled ? 'success' : 'default'}
                                            size="small"
                                            onClick={() => handleToggle(rule.id, !rule.enabled)}
                                            sx={{ cursor: 'pointer' }}
                                        />
                                    </TableCell>
                                    <TableCell>{formatDate(rule.createdAt)}</TableCell>
                                    <TableCell>
                                        <Stack direction="row" spacing={1}>
                                            <IconButton size="small" disabled>
                                                <EditIcon fontSize="small" />
                                            </IconButton>
                                            <IconButton
                                                size="small"
                                                onClick={() => handleDelete(rule.id)}
                                                color="error"
                                            >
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

export default AlertRulesTab;