import React from 'react';
import { Navigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { useTrainingAuth, type TrainingRole } from '../contexts/TrainingAuthContext';

export interface PrivateTrainingRouteProps {
    children: React.ReactNode;
    /** Si el rol del usuario no está en la lista, se redirige al flujo que le corresponde. */
    allowedRoles: TrainingRole[];
}

export const PrivateTrainingRoute: React.FC<PrivateTrainingRouteProps> = ({ children, allowedRoles }) => {
    const { user, isAuthenticated, isLoading } = useTrainingAuth();

    if (isLoading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 200, width: '100%' }}>
                <CircularProgress aria-label="Cargando" />
            </Box>
        );
    }

    if (!isAuthenticated || !user) {
        return <Navigate to="/training/kiosk" replace />;
    }

    if (!allowedRoles.includes(user.role)) {
        const to = user.role === 'ALUMNO' ? '/training/student' : '/training/instructor/students';
        return <Navigate to={to} replace />;
    }

    return <>{children}</>;
};
