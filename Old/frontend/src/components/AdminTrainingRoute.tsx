import React from 'react';
import { Navigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { useTrainingAuth } from '../contexts/TrainingAuthContext';

/**
 * Guard para rutas Admin Training: requiere ADMIN_TRAINING.
 * Redirige a instructor/students si no tiene el rol.
 * Rutas que requieren token training + rol ADMIN_TRAINING (la autenticación la resuelve este guard).
 */
export const AdminTrainingRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user, isAuthenticated, isLoading } = useTrainingAuth();

    if (isLoading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 200, width: '100%' }}>
                <CircularProgress aria-label="Cargando" />
            </Box>
        );
    }

    if (!isAuthenticated) {
        return <Navigate to="/training/kiosk" replace />;
    }

    if (user?.role !== 'ADMIN_TRAINING') {
        return <Navigate to="/training/instructor/students" replace />;
    }

    return <>{children}</>;
};
