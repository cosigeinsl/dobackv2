// @ts-nocheck
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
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
import React, { useMemo, useState } from 'react';
import { useAppMode } from '../contexts/AppModeContext';
import { useVehicles, Vehicle as VehicleType } from '../hooks/useVehicles';
import { getVehicleDisplayName } from '../utils/displayNames';

interface VehicleListProps {
    onEdit?: (vehicle: VehicleType) => void;
    onDelete?: (vehicle: VehicleType) => void;
}

const vehicleTypes = [
    'TRUCK', 'VAN', 'CAR', 'BUS', 'MOTORCYCLE', 'OTHER'
];
const vehicleStatuses = [
    'ACTIVE', 'MAINTENANCE', 'INACTIVE', 'REPAIR'
];

export const VehicleList: React.FC<VehicleListProps> = ({ onEdit, onDelete }) => {
    const { anonymize } = useAppMode();
    const { data: vehicles = [], isLoading: loading, error, refetch } = useVehicles();
    // Filtros persistentes
    const [filterName, setFilterName] = useState('');
    const [filterIdentifier, setFilterIdentifier] = useState('');
    const [filterType, setFilterType] = useState('');
    const [filterStatus, setFilterStatus] = useState('');
    const [search, setSearch] = useState('');

    const filteredVehicles = useMemo(() => {
        const safeVehicles = Array.isArray(vehicles) ? vehicles : [];
        return safeVehicles.filter((vehicle: VehicleType) => {
            const displayName = getVehicleDisplayName(vehicle, anonymize);
            const matchesName = filterName ? displayName.toLowerCase().includes(filterName.toLowerCase()) : true;
            const matchesIdentifier = filterIdentifier ? (vehicle.identifier || '').toLowerCase().includes(filterIdentifier.toLowerCase()) : true;
            const matchesType = filterType ? vehicle.type === filterType : true;
            const matchesStatus = filterStatus ? vehicle.status === filterStatus : true;
            const matchesSearch = search ? (
                displayName.toLowerCase().includes(search.toLowerCase()) ||
                (vehicle.identifier || '').toLowerCase().includes(search.toLowerCase()) ||
                (vehicle.plate || displayName || '').toLowerCase().includes(search.toLowerCase())
            ) : true;
            return matchesName && matchesIdentifier && matchesType && matchesStatus && matchesSearch;
        });
    }, [vehicles, filterName, filterIdentifier, filterType, filterStatus, search, anonymize]);

    const handleDelete = async (vehicle: VehicleType) => {
        if (window.confirm(`¿Eliminar vehículo "${getVehicleDisplayName(vehicle, anonymize)}"?`)) {
            if (onDelete) await onDelete(vehicle);
            refetch();
        }
    };

    if (loading) return <div>Cargando vehículos...</div>;
    if (error) return <div style={{ color: 'red' }}>Error: {error instanceof Error ? error.message : String(error)}</div>;

    return (
        <Paper sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>Listado de Vehículos</Typography>
            <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
                <TextField label="Nombre" value={filterName} onChange={e => setFilterName(e.target.value)} size="small" />
                <TextField label="Identificador" value={filterIdentifier} onChange={e => setFilterIdentifier(e.target.value)} size="small" />
                <Select value={filterType} onChange={e => setFilterType(e.target.value)} displayEmpty size="small" sx={{ minWidth: 120 }}>
                    <MenuItem value="">Tipo</MenuItem>
                    {vehicleTypes.map(type => <MenuItem key={type} value={type}>{type}</MenuItem>)}
                </Select>
                <Select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} displayEmpty size="small" sx={{ minWidth: 120 }}>
                    <MenuItem value="">Estado</MenuItem>
                    {vehicleStatuses.map(status => <MenuItem key={status} value={status}>{status}</MenuItem>)}
                </Select>
                <TextField label="Búsqueda rápida" value={search} onChange={e => setSearch(e.target.value)} size="small" />
                <Button onClick={() => { setFilterName(''); setFilterIdentifier(''); setFilterType(''); setFilterStatus(''); setSearch(''); }} variant="outlined">Limpiar filtros</Button>
                <Button onClick={() => refetch()} variant="contained">Refrescar</Button>
            </Box>
            <TableContainer>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Nombre</TableCell>
                            <TableCell>Identificador</TableCell>
                            <TableCell>Matrícula</TableCell>
                            <TableCell>Tipo</TableCell>
                            <TableCell>Estado</TableCell>
                            <TableCell>Acciones</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {filteredVehicles.map((vehicle: VehicleType) => (
                            <TableRow key={vehicle.id}>
                                <TableCell>{getVehicleDisplayName(vehicle, anonymize)}</TableCell>
                                <TableCell>{vehicle.identifier}</TableCell>
                                <TableCell>{vehicle.plate ?? vehicle.name}</TableCell>
                                <TableCell>{vehicle.type}</TableCell>
                                <TableCell>{vehicle.status}</TableCell>
                                <TableCell>
                                    {onEdit && <Button size="small" onClick={() => onEdit(vehicle)}>Editar</Button>}
                                    {onDelete && <Button size="small" color="error" onClick={() => handleDelete(vehicle)}>Eliminar</Button>}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Paper>
    );
}; 