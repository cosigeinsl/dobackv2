import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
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
import { useZones } from '../hooks/useZones';

/**
 * Fila de zona en el listado: campos mínimos tipados + resto del payload API
 * (p. ej. `geometry`) para que `onEdit` reciba datos completos.
 */
export type ZoneListRow = Record<string, unknown> & {
    id: string;
    name: string;
    type: string;
};

function normalizeZoneRow(raw: unknown): ZoneListRow | null {
    if (!raw || typeof raw !== 'object') return null;
    const o = raw as Record<string, unknown>;
    if (typeof o.id !== 'string') return null;
    const name = typeof o.name === 'string' ? o.name : String(o.name ?? '');
    const type = typeof o.type === 'string' ? o.type : String(o.type ?? '');
    return { ...o, id: o.id, name, type };
}

interface ZoneListProps {
    token: string;
    onEdit?: (zone: ZoneListRow) => void;
    onDelete?: (zone: ZoneListRow) => void;
}

export const ZoneList: React.FC<ZoneListProps> = ({ token, onEdit, onDelete }) => {
    const { zones, loading, error, refetch } = useZones(token);

    const normalizedZones = useMemo(
        () =>
            zones
                .map(normalizeZoneRow)
                .filter((z): z is ZoneListRow => z !== null),
        [zones]
    );
    // Filtros persistentes
    const [filterName, setFilterName] = useState('');
    const [filterType, setFilterType] = useState('');
    const zoneTypes = [
        { value: '', label: 'Todos' },
        { value: 'parque', label: 'Parque' },
        { value: 'taller', label: 'Taller' },
        { value: 'sensible', label: 'Sensible' },
        { value: 'hospital', label: 'Hospital' },
        { value: 'base', label: 'Base' },
        { value: 'otro', label: 'Otro' },
    ];
    const [search, setSearch] = useState('');

    const filteredZones = useMemo(() => {
        return normalizedZones.filter((zone) => {
            const matchesName = filterName ? zone.name.toLowerCase().includes(filterName.toLowerCase()) : true;
            const matchesType = filterType ? zone.type === filterType : true;
            const matchesSearch = search ? (
                zone.name.toLowerCase().includes(search.toLowerCase()) ||
                zone.type.toLowerCase().includes(search.toLowerCase())
            ) : true;
            return matchesName && matchesType && matchesSearch;
        });
    }, [normalizedZones, filterName, filterType, search]);

    const handleDelete = async (zone: ZoneListRow) => {
        if (window.confirm(`¿Eliminar zona "${zone.name}"?`)) {
            if (onDelete) await onDelete(zone);
            refetch();
        }
    };

    if (loading) return <div>Cargando zonas...</div>;
    if (error) return <div style={{ color: 'red' }}>Error: {error}</div>;

    return (
        <Paper sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>Listado de Zonas</Typography>
            <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
                <TextField label="Nombre" value={filterName} onChange={e => setFilterName(e.target.value)} size="small" />
                <Select value={filterType} onChange={e => setFilterType(e.target.value)} displayEmpty size="small" sx={{ minWidth: 120 }}>
                    {zoneTypes.map(type => <MenuItem key={type.value} value={type.value}>{type.label}</MenuItem>)}
                </Select>
                <TextField label="Búsqueda rápida" value={search} onChange={e => setSearch(e.target.value)} size="small" />
                <Button onClick={() => { setFilterName(''); setFilterType(''); setSearch(''); }} variant="outlined">Limpiar filtros</Button>
                <Button onClick={refetch} variant="contained">Refrescar</Button>
            </Box>
            <TableContainer>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Nombre</TableCell>
                            <TableCell>Tipo</TableCell>
                            <TableCell>Acciones</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {filteredZones.map((zone) => (
                            <TableRow key={zone.id}>
                                <TableCell>{zone.name}</TableCell>
                                <TableCell>
                                    {zone.type === 'taller' && <Chip label="Taller" color="warning" icon={<span role="img" aria-label="taller">🛠️</span>} />}
                                    {zone.type === 'parque' && <Chip label="Parque" color="primary" icon={<span role="img" aria-label="parque">🏞️</span>} />}
                                    {zone.type === 'sensible' && <Chip label="Sensible" color="secondary" icon={<span role="img" aria-label="sensible">⚠️</span>} />}
                                    {zone.type === 'hospital' && <Chip label="Hospital" color="success" icon={<span role="img" aria-label="hospital">🏥</span>} />}
                                    {zone.type === 'base' && <Chip label="Base" color="info" icon={<span role="img" aria-label="base">🏢</span>} />}
                                    {zone.type === 'otro' && <Chip label="Otro" color="default" icon={<span role="img" aria-label="otro">❓</span>} />}
                                </TableCell>
                                <TableCell>
                                    {onEdit && <Button size="small" onClick={() => onEdit(zone)}>Editar</Button>}
                                    {onDelete && <Button size="small" color="error" onClick={() => handleDelete(zone)}>Eliminar</Button>}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Paper>
    );
}; 