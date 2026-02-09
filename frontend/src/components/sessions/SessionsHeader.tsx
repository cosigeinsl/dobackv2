/**
 * Header de la vista de Sesiones y Recorridos
 * Componente modularizado con título y controles principales
 */

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import React from 'react';

interface SessionsHeaderProps {
    totalSessions: number;
    selectedVehicleName?: string;
    selectedDate?: string;
}

export const SessionsHeader: React.FC<SessionsHeaderProps> = ({
    totalSessions,
    selectedVehicleName,
    selectedDate
}) => {
    return (
        <Box sx={{ mb: 3, p: 2, bgcolor: '#f8fafc', borderRadius: 2, border: '1px solid #e2e8f0' }}>
            <Typography variant="h5" sx={{ fontWeight: 600, color: '#1e3a8a', mb: 1 }}>
                📋 Visor Operativo - Sesiones y Recorridos
            </Typography>

            {selectedVehicleName && selectedDate ? (
                <Typography variant="body2" color="text.secondary">
                    Vehículo: <strong>{selectedVehicleName}</strong> · Fecha: <strong>{new Date(selectedDate).toLocaleDateString('es-ES')}</strong> · Total sesiones: <strong>{totalSessions}</strong>
                </Typography>
            ) : (
                <Typography variant="body2" color="text.secondary">
                    Selecciona un vehículo y fecha en los filtros superiores para ver las sesiones
                </Typography>
            )}
        </Box>
    );
};
