import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Paper from '@mui/material/Paper';
import type { SelectChangeEvent } from '@mui/material/Select';
import Select from '@mui/material/Select';
import Typography from '@mui/material/Typography';
import React from 'react';

interface SessionFiltersProps {
    page: number;
    limit: number;
    totalPages: number;
    totalItems: number;
    onPageChange: (newPage: number) => void;
    onLimitChange: (newLimit: number) => void;
    selectedVehicleId?: string;
    selectedDay?: string;
    vehicleCount?: number;
    sessionCount?: number;
}

export const SessionFilters: React.FC<SessionFiltersProps> = ({
    page,
    limit,
    totalPages,
    totalItems,
    onPageChange,
    onLimitChange,
    selectedVehicleId,
    selectedDay,
    vehicleCount,
    sessionCount
}) => {
    const handleLimitChange = (event: SelectChangeEvent<number>) => {
        onLimitChange(Number(event.target.value));
        onPageChange(1); // Reset to first page when changing limit
    };

    const startItem = (page - 1) * limit + 1;
    const endItem = Math.min(page * limit, totalItems);

    return (
        <Paper sx={{ p: 2, mb: 2 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <Typography variant="body2" color="text.secondary">
                        Mostrando {startItem}-{endItem} de {totalItems} sesiones
                        {selectedVehicleId && ` para vehículo ${selectedVehicleId}`}
                        {selectedDay && ` en ${selectedDay}`}
                    </Typography>

                    {vehicleCount !== undefined && (
                        <Chip
                            label={`${vehicleCount} vehículo${vehicleCount !== 1 ? 's' : ''}`}
                            size="small"
                            color="primary"
                            variant="outlined"
                        />
                    )}

                    {sessionCount !== undefined && (
                        <Chip
                            label={`${sessionCount} sesión${sessionCount !== 1 ? 'es' : ''}`}
                            size="small"
                            color="secondary"
                            variant="outlined"
                        />
                    )}
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <FormControl size="small" sx={{ minWidth: 80 }}>
                        <InputLabel>Mostrar</InputLabel>
                        <Select
                            value={limit}
                            label="Mostrar"
                            onChange={handleLimitChange}
                        >
                            <MenuItem value={25}>25</MenuItem>
                            <MenuItem value={50}>50</MenuItem>
                            <MenuItem value={100}>100</MenuItem>
                        </Select>
                    </FormControl>

                    <Typography variant="body2" color="text.secondary">
                        Página {page} de {totalPages}
                    </Typography>
                </Box>
            </Box>
        </Paper>
    );
};