import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { useTrainingAuth } from '../contexts/TrainingAuthContext';

export const PrivateTrainingRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { isAuthenticated, isLoading } = useTrainingAuth();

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

    return <>{children}</>;
};
