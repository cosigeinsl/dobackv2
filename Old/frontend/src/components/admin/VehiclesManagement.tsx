/**
 * 🚗 GESTIÓN DE VEHÍCULOS - BOMBEROS MADRID
 * CRUD completo con asignación a parques
 */

import Add from '@mui/icons-material/Add';
import Delete from '@mui/icons-material/Delete';
import Edit from '@mui/icons-material/Edit';
import LocalParking from '@mui/icons-material/LocalParking';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import Grid from '@mui/material/Grid';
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
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useAppMode } from '../../contexts/AppModeContext';
import { apiService } from '../../services/api';
import { getParkDisplayName, getVehicleDisplayName } from '../../utils/displayNames';
import { logger } from '../../utils/logger';

interface Vehicle {
    id: string;
    name: string;
    dobackId: string;
    licensePlate: string;
    parkId: string | null;
    park?: {
        id: string;
        name: string;
    };
    status: string;
    type: string;
}

interface Park {
    id: string;
    name: string;
    identifier: string;
}

export const VehiclesManagement: React.FC = () => {
    const { anonymize } = useAppMode();
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [parks, setParks] = useState<Park[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [openDialog, setOpenDialog] = useState(false);
    const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
    const [formData, setFormData] = useState({
        name: '',
        dobackId: '',
        licensePlate: '',
        parkId: '',
        type: 'OTHER',
        status: 'ACTIVE'
    });

    const fetchData = useCallback(async () => {
        try {
            setLoading(true);

            // Cargar vehículos y parques en paralelo
            const [vehiclesResponse, parksResponse] = await Promise.all([
                apiService.get<{ success: boolean; data: Vehicle[] }>('/api/vehicles'),
                apiService.get<{ success: boolean; data: Park[] }>('/api/parks')
            ]);

            if (vehiclesResponse.data?.success) {
                setVehicles(vehiclesResponse.data.data);
            }
            if (parksResponse.data?.success) {
                setParks(parksResponse.data.data);
            }

            setError(null);
        } catch (err) {
            logger.error('Error cargando datos:', err);
            setError(err instanceof Error ? err.message : 'Error desconocido');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleOpenDialog = (vehicle?: Vehicle) => {
        if (vehicle) {
            setSelectedVehicle(vehicle);
            setFormData({
                name: vehicle.name,
                dobackId: vehicle.dobackId,
                licensePlate: vehicle.licensePlate,
                parkId: vehicle.parkId || '',
                type: vehicle.type,
                status: vehicle.status
            });
        } else {
            setSelectedVehicle(null);
            setFormData({
                name: '',
                dobackId: '',
                licensePlate: '',
                parkId: '',
                type: 'OTHER',
                status: 'ACTIVE'
            });
        }
        setOpenDialog(true);
    };

    const handleCloseDialog = () => {
        setOpenDialog(false);
        setSelectedVehicle(null);
    };

    const handleSave = async () => {
        try {
            const vehicleData = {
                name: formData.name,
                dobackId: formData.dobackId,
                licensePlate: formData.licensePlate,
                parkId: formData.parkId || null,
                type: formData.type,
                status: formData.status
            };

            if (selectedVehicle) {
                await apiService.put(`/api/vehicles/${selectedVehicle.id}`, vehicleData);
                logger.info('Vehículo actualizado:', selectedVehicle.id);
            } else {
                await apiService.post('/api/vehicles', vehicleData);
                logger.info('Vehículo creado:', formData.name);
            }

            await fetchData();
            handleCloseDialog();
        } catch (err) {
            logger.error('Error guardando vehículo:', err);
            alert('Error guardando vehículo. Ver consola para detalles.');
        }
    };

    const handleDelete = async (vehicle: Vehicle) => {
        if (!confirm(`¿Eliminar vehículo "${getVehicleDisplayName(vehicle, anonymize)}"?`)) {
            return;
        }

        try {
            await apiService.delete(`/vehicles/${vehicle.id}`);
            logger.info('Vehículo eliminado:', vehicle.id);
            await fetchData();
        } catch (err) {
            logger.error('Error eliminando vehículo:', err);
            alert('Error eliminando vehículo. Ver consola para detalles.');
        }
    };

    // Estadísticas por parque (parques ordenados por id para índice estable en Modo Feria) - hooks antes de cualquier return
    const parksSorted = useMemo(() => [...parks].sort((a, b) => a.id.localeCompare(b.id)), [parks]);
    const parkIndexMap = useMemo(() => new Map(parksSorted.map((p, i) => [p.id, i])), [parksSorted]);
    const vehiclesByPark = parksSorted.map(park => ({
        park,
        count: vehicles.filter(v => v.parkId === park.id).length
    }));

    if (loading) {
        return (
            <Box display="flex" justifyContent="center" alignItems="center" minHeight={400}>
                <CircularProgress />
            </Box>
        );
    }

    return (
        <Box>
            {/* Header */}
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
                <Typography variant="h5" component="h2">
                    Gestión de Vehículos
                </Typography>
                <Button
                    variant="contained"
                    color="primary"
                    startIcon={<Add />}
                    onClick={() => handleOpenDialog()}
                >
                    Nuevo Vehículo
                </Button>
            </Box>

            {error && (
                <Alert severity="error" sx={{ mb: 2 }}>
                    {error}
                </Alert>
            )}

            {/* Estadísticas */}
            <Grid container spacing={2} sx={{ mb: 3 }}>
                <Grid item xs={12} md={3}>
                    <Card>
                        <CardContent>
                            <Typography color="textSecondary" gutterBottom>
                                Total Vehículos
                            </Typography>
                            <Typography variant="h4">
                                {vehicles.length}
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={12} md={3}>
                    <Card>
                        <CardContent>
                            <Typography color="textSecondary" gutterBottom>
                                Activos
                            </Typography>
                            <Typography variant="h4">
                                {vehicles.filter(v => v.status === 'ACTIVE').length}
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={12} md={3}>
                    <Card>
                        <CardContent>
                            <Typography color="textSecondary" gutterBottom>
                                Asignados a Parques
                            </Typography>
                            <Typography variant="h4">
                                {vehicles.filter(v => v.parkId).length}
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={12} md={3}>
                    <Card>
                        <CardContent>
                            <Typography color="textSecondary" gutterBottom>
                                Sin Asignar
                            </Typography>
                            <Typography variant="h4">
                                {vehicles.filter(v => !v.parkId).length}
                            </Typography>
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>

            {/* Vehículos por Parque */}
            <Grid container spacing={2} sx={{ mb: 3 }}>
                {vehiclesByPark.map(({ park, count }) => (
                    <Grid item xs={12} md={6} key={park.id}>
                        <Card>
                            <CardContent>
                                <Box display="flex" alignItems="center" justifyContent="space-between">
                                    <Box>
                                        <Typography variant="h6">{getParkDisplayName(park, anonymize, parkIndexMap.get(park.id))}</Typography>
                                        <Typography color="textSecondary" variant="caption">
                                            {park.identifier}
                                        </Typography>
                                    </Box>
                                    <Chip
                                        icon={<LocalParking />}
                                        label={`${count} vehículos`}
                                        color="primary"
                                    />
                                </Box>
                            </CardContent>
                        </Card>
                    </Grid>
                ))}
            </Grid>

            {/* Tabla de Vehículos */}
            <TableContainer component={Card}>
                <Table>
                    <TableHead>
                        <TableRow>
                            <TableCell>Nombre</TableCell>
                            <TableCell>DOBACK ID</TableCell>
                            <TableCell>Matrícula</TableCell>
                            <TableCell>Parque</TableCell>
                            <TableCell>Tipo</TableCell>
                            <TableCell>Estado</TableCell>
                            <TableCell align="right">Acciones</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {vehicles.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={7} align="center">
                                    <Typography color="textSecondary">
                                        No hay vehículos registrados
                                    </Typography>
                                </TableCell>
                            </TableRow>
                        ) : (
                            vehicles.map((vehicle) => (
                                <TableRow key={vehicle.id} hover>
                                    <TableCell>
                                        <Typography fontWeight="medium">{getVehicleDisplayName(vehicle, anonymize)}</Typography>
                                    </TableCell>
                                    <TableCell>
                                        <Chip label={vehicle.dobackId} size="small" color="primary" variant="outlined" />
                                    </TableCell>
                                    <TableCell>{vehicle.licensePlate}</TableCell>
                                    <TableCell>
                                        {vehicle.park ? (
                                            <Chip label={getParkDisplayName(vehicle.park, anonymize, parkIndexMap.get(vehicle.park.id))} size="small" />
                                        ) : (
                                            <Typography color="textSecondary" variant="caption">
                                                Sin asignar
                                            </Typography>
                                        )}
                                    </TableCell>
                                    <TableCell>{vehicle.type}</TableCell>
                                    <TableCell>
                                        <Chip
                                            label={vehicle.status}
                                            size="small"
                                            color={vehicle.status === 'ACTIVE' ? 'success' : 'default'}
                                        />
                                    </TableCell>
                                    <TableCell align="right">
                                        <Tooltip title="Editar">
                                            <IconButton
                                                size="small"
                                                color="primary"
                                                onClick={() => handleOpenDialog(vehicle)}
                                            >
                                                <Edit />
                                            </IconButton>
                                        </Tooltip>
                                        <Tooltip title="Eliminar">
                                            <IconButton
                                                size="small"
                                                color="error"
                                                onClick={() => handleDelete(vehicle)}
                                            >
                                                <Delete />
                                            </IconButton>
                                        </Tooltip>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </TableContainer>

            {/* Dialog Crear/Editar */}
            <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="sm" fullWidth>
                <DialogTitle>
                    {selectedVehicle ? 'Editar Vehículo' : 'Nuevo Vehículo'}
                </DialogTitle>
                <DialogContent>
                    <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <TextField
                            label="Nombre del Vehículo"
                            fullWidth
                            value={formData.name}
                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                            placeholder="ej: BRP ALCOBENDAS"
                        />
                        <TextField
                            label="DOBACK ID"
                            fullWidth
                            value={formData.dobackId}
                            onChange={(e) => setFormData({ ...formData, dobackId: e.target.value.toUpperCase() })}
                            placeholder="ej: DOBACK024"
                        />
                        <TextField
                            label="Matrícula"
                            fullWidth
                            value={formData.licensePlate}
                            onChange={(e) => setFormData({ ...formData, licensePlate: e.target.value.toUpperCase() })}
                            placeholder="ej: 0696MXZ"
                        />
                        <FormControl fullWidth>
                            <InputLabel>Parque</InputLabel>
                            <Select
                                value={formData.parkId}
                                label="Parque"
                                onChange={(e) => setFormData({ ...formData, parkId: e.target.value })}
                            >
                                <MenuItem value="">
                                    <em>Sin asignar</em>
                                </MenuItem>
                                {parksSorted.map((park) => (
                                    <MenuItem key={park.id} value={park.id}>
                                        {getParkDisplayName(park, anonymize, parkIndexMap.get(park.id))} ({park.identifier})
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                        <FormControl fullWidth>
                            <InputLabel>Tipo</InputLabel>
                            <Select
                                value={formData.type}
                                label="Tipo"
                                onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                            >
                                <MenuItem value="FIRE_TRUCK">Camión Bomberos</MenuItem>
                                <MenuItem value="AMBULANCE">Ambulancia</MenuItem>
                                <MenuItem value="RESCUE">Rescate</MenuItem>
                                <MenuItem value="LADDER">Escalera</MenuItem>
                                <MenuItem value="OTHER">Otro</MenuItem>
                            </Select>
                        </FormControl>
                        <FormControl fullWidth>
                            <InputLabel>Estado</InputLabel>
                            <Select
                                value={formData.status}
                                label="Estado"
                                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                            >
                                <MenuItem value="ACTIVE">Activo</MenuItem>
                                <MenuItem value="MAINTENANCE">Mantenimiento</MenuItem>
                                <MenuItem value="INACTIVE">Inactivo</MenuItem>
                            </Select>
                        </FormControl>
                    </Box>
                </DialogContent>
                <DialogActions>
                    <Button onClick={handleCloseDialog}>Cancelar</Button>
                    <Button
                        onClick={handleSave}
                        variant="contained"
                        disabled={!formData.name || !formData.dobackId}
                    >
                        {selectedVehicle ? 'Actualizar' : 'Crear'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
};

export default VehiclesManagement;

