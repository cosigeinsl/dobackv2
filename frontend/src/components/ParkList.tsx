import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Paper from '@mui/material/Paper';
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
import { useParks } from '../hooks/useParks';
import type { Park } from '../contexts/FiltersContext';
import { getParkDisplayName } from '../utils/displayNames';

interface ParkListProps {
    token: string;
    onEdit?: (park: Park) => void;
    onDelete?: (park: Park) => void;
}

export const ParkList: React.FC<ParkListProps> = ({ token, onEdit, onDelete }) => {
    const { anonymize } = useAppMode();
    const { parks, loading, error, refetch } = useParks(token);
    // Filtros persistentes
    const [filterName, setFilterName] = useState('');
    const [filterIdentifier, setFilterIdentifier] = useState('');
    const [search, setSearch] = useState('');

    const parksSorted = useMemo(() => [...parks].sort((a: Park, b: Park) => a.id.localeCompare(b.id)), [parks]);
    const parkIndexMap = useMemo(() => new Map(parksSorted.map((p: Park, i: number) => [p.id, i])), [parksSorted]);
    const filteredParks = useMemo(() => {
        return parksSorted.filter((park: Park) => {
            const displayName = getParkDisplayName(park, anonymize, parkIndexMap.get(park.id));
            const matchesName = filterName ? displayName.toLowerCase().includes(filterName.toLowerCase()) : true;
            const matchesIdentifier = filterIdentifier ? (park as { identifier?: string }).identifier?.toLowerCase().includes(filterIdentifier.toLowerCase()) : true;
            const matchesSearch = search ? (
                displayName.toLowerCase().includes(search.toLowerCase()) ||
                (park as { identifier?: string }).identifier?.toLowerCase().includes(search.toLowerCase())
            ) : true;
            return matchesName && matchesIdentifier && matchesSearch;
        });
    }, [parksSorted, filterName, filterIdentifier, search, anonymize, parkIndexMap]);

    const handleDelete = async (park: Park) => {
        if (window.confirm(`¿Eliminar parque "${getParkDisplayName(park, anonymize, parkIndexMap.get(park.id))}"?`)) {
            if (onDelete) await onDelete(park);
            refetch();
        }
    };

    if (loading) return <div>Cargando parques...</div>;
    if (error) return <div style={{ color: 'red' }}>Error: {error}</div>;

    return (
        <Paper sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>Listado de Parques</Typography>
            <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
                <TextField label="Nombre" value={filterName} onChange={e => setFilterName(e.target.value)} size="small" />
                <TextField label="Identificador" value={filterIdentifier} onChange={e => setFilterIdentifier(e.target.value)} size="small" />
                <TextField label="Búsqueda rápida" value={search} onChange={e => setSearch(e.target.value)} size="small" />
                <Button onClick={() => { setFilterName(''); setFilterIdentifier(''); setSearch(''); }} variant="outlined">Limpiar filtros</Button>
                <Button onClick={refetch} variant="contained">Refrescar</Button>
            </Box>
            <TableContainer>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Nombre</TableCell>
                            <TableCell>Identificador</TableCell>
                            <TableCell>Acciones</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {filteredParks.map((park: Park & { identifier?: string }) => (
                            <TableRow key={park.id}>
                                <TableCell>{getParkDisplayName(park, anonymize, parkIndexMap.get(park.id))}</TableCell>
                                <TableCell>{park.identifier}</TableCell>
                                <TableCell>
                                    {onEdit && <Button size="small" onClick={() => onEdit(park)}>Editar</Button>}
                                    {onDelete && <Button size="small" color="error" onClick={() => handleDelete(park)}>Eliminar</Button>}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Paper>
    );
}; 