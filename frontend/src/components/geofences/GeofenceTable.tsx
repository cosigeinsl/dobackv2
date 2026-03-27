import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import LocationIcon from '@mui/icons-material/LocationOn';
import CircleIcon from '@mui/icons-material/RadioButtonUnchecked';
import RectangleIcon from '@mui/icons-material/RectangleOutlined';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TablePagination from '@mui/material/TablePagination';
import TableRow from '@mui/material/TableRow';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import React from 'react';
import { Geofence } from '../../types/geofence';
import { formatDateTZ } from '../../utils/formatDateTZ';

function geofenceListedEventCount(geofence: Geofence): number {
    const row = geofence as Geofence & { _count?: { events?: number } };
    const n = row._count?.events;
    return typeof n === 'number' ? n : 0;
}

interface GeofenceTableProps {
    geofences: Geofence[];
    page: number;
    rowsPerPage: number;
    userTimezone: string;
    getGeofenceColor: (geofence: Geofence) => string;
    getPriorityFromTag: (tag?: string) => 'low' | 'medium' | 'high' | 'critical';
    getDepartmentFromTag: (tag?: string) => string;
    getModeText: (mode: string) => string;
    onPageChange: (page: number) => void;
    onRowsPerPageChange: (rowsPerPage: number) => void;
    onEditGeofence: (geofence: Geofence) => void;
    onDeleteGeofence: (geofenceId: string) => void;
    onToggleGeofence: (geofenceId: string) => void;
}

export const GeofenceTable: React.FC<GeofenceTableProps> = ({
    geofences,
    page,
    rowsPerPage,
    userTimezone,
    getGeofenceColor,
    getPriorityFromTag,
    getDepartmentFromTag,
    getModeText,
    onPageChange,
    onRowsPerPageChange,
    onEditGeofence,
    onDeleteGeofence,
    onToggleGeofence
}) => {
    const getTypeIcon = (type: string) => {
        switch (type.toLowerCase()) {
            case 'circle': return <CircleIcon />;
            case 'rectangle': return <RectangleIcon />;
            case 'polygon': return <LocationIcon />;
            default: return <LocationIcon />;
        }
    };

    const getPriorityColor = (priority: string) => {
        switch (priority) {
            case 'critical': return 'error';
            case 'high': return 'warning';
            case 'medium': return 'info';
            case 'low': return 'default';
            default: return 'default';
        }
    };

    // Aplicar paginación correctamente
    const paginatedGeofences = geofences.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage);

    return (
        <>
            {/* Mobile card list — visible only on xs */}
            <Box sx={{ display: { xs: 'block', sm: 'none' } }}>
                {paginatedGeofences.map((geofence) => (
                    <Paper
                        key={geofence.id}
                        variant="outlined"
                        sx={{ p: 1.5, mb: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                    >
                        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ minWidth: 0 }}>
                            <Box sx={{ color: getGeofenceColor(geofence), flexShrink: 0 }}>
                                {getTypeIcon(geofence.type)}
                            </Box>
                            <Box sx={{ minWidth: 0 }}>
                                <Typography variant="body2" fontWeight="medium" noWrap>
                                    {geofence.name}
                                </Typography>
                                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                                    <Chip label={geofence.type} size="small" color="primary" />
                                    <Chip
                                        label={geofence.enabled ? 'Activo' : 'Inactivo'}
                                        size="small"
                                        color={geofence.enabled ? 'success' : 'default'}
                                    />
                                </Stack>
                            </Box>
                        </Stack>
                        <Stack direction="row" spacing={0.5} flexShrink={0}>
                            <Tooltip title="Editar">
                                <IconButton size="small" color="primary" onClick={() => onEditGeofence(geofence)}>
                                    <EditIcon />
                                </IconButton>
                            </Tooltip>
                            <Tooltip title="Eliminar">
                                <IconButton size="small" color="error" onClick={() => onDeleteGeofence(geofence.id)}>
                                    <DeleteIcon />
                                </IconButton>
                            </Tooltip>
                        </Stack>
                    </Paper>
                ))}
            </Box>

            {/* Desktop table — hidden on xs */}
            <TableContainer sx={{ overflowX: 'auto', display: { xs: 'none', sm: 'block' } }}>
                <Table>
                    <TableHead>
                        <TableRow>
                            <TableCell>Geofence</TableCell>
                            <TableCell>Tipo</TableCell>
                            <TableCell>Prioridad</TableCell>
                            <TableCell>Estado</TableCell>
                            <TableCell>Alertas</TableCell>
                            <TableCell>Departamento</TableCell>
                            <TableCell>Eventos</TableCell>
                            <TableCell>Última Actualización</TableCell>
                            <TableCell align="center">Acciones</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {paginatedGeofences.map((geofence) => {
                            const listedEvents = geofenceListedEventCount(geofence);
                            return (
                            <TableRow key={geofence.id} hover>
                                <TableCell>
                                    <Stack direction="row" alignItems="center" spacing={2}>
                                        <Box sx={{ color: getGeofenceColor(geofence) }}>
                                            {getTypeIcon(geofence.type)}
                                        </Box>
                                        <Box>
                                            <Typography variant="body2" fontWeight="medium">
                                                {geofence.name}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {geofence.description || 'Sin descripción'}
                                            </Typography>
                                        </Box>
                                    </Stack>
                                </TableCell>
                                <TableCell>
                                    <Chip
                                        label={geofence.type}
                                        size="small"
                                        color="primary"
                                    />
                                </TableCell>
                                <TableCell>
                                    <Chip
                                        label={getPriorityFromTag(geofence.tag).toUpperCase()}
                                        size="small"
                                        color={getPriorityColor(getPriorityFromTag(geofence.tag))}
                                    />
                                </TableCell>
                                <TableCell>
                                    <Stack direction="row" alignItems="center" spacing={1}>
                                        <Switch
                                            checked={geofence.enabled}
                                            onChange={() => onToggleGeofence(geofence.id)}
                                            size="small"
                                        />
                                        <Chip
                                            label={geofence.enabled ? 'Activo' : 'Inactivo'}
                                            size="small"
                                            color={geofence.enabled ? 'success' : 'default'}
                                        />
                                    </Stack>
                                </TableCell>
                                <TableCell>
                                    <Chip
                                        label={getModeText(geofence.mode)}
                                        size="small"
                                        color="info"
                                    />
                                </TableCell>
                                <TableCell>{getDepartmentFromTag(geofence.tag)}</TableCell>
                                <TableCell>
                                    <Chip
                                        label={listedEvents}
                                        size="small"
                                        color={listedEvents > 0 ? 'secondary' : 'default'}
                                    />
                                </TableCell>
                                <TableCell>
                                    {formatDateTZ(geofence.updatedAt, userTimezone, { preset: 'medium' })}
                                </TableCell>
                                <TableCell align="center">
                                    <Stack direction="row" spacing={1} justifyContent="center">
                                        <Tooltip title="Editar">
                                            <IconButton
                                                size="small"
                                                color="primary"
                                                onClick={() => onEditGeofence(geofence)}
                                            >
                                                <EditIcon />
                                            </IconButton>
                                        </Tooltip>
                                        <Tooltip title="Eliminar">
                                            <IconButton
                                                size="small"
                                                color="error"
                                                onClick={() => onDeleteGeofence(geofence.id)}
                                            >
                                                <DeleteIcon />
                                            </IconButton>
                                        </Tooltip>
                                    </Stack>
                                </TableCell>
                            </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            </TableContainer>

            <TablePagination
                rowsPerPageOptions={[5, 10, 25]}
                component="div"
                count={geofences.length}
                rowsPerPage={rowsPerPage}
                page={page}
                onPageChange={(_, newPage) => onPageChange(newPage)}
                onRowsPerPageChange={(e) => onRowsPerPageChange(parseInt(e.target.value, 10))}
                labelRowsPerPage="Filas por página:"
            />
        </>
    );
};

