import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import React from 'react';
import { SessionsAndRoutesView } from '../components/sessions/SessionsAndRoutesView';
import { useAuth } from '../contexts/AuthContext';

/**
 * Página del Visor Operativo - Solo para Formación
 * 
 * Esta página muestra únicamente el visor operativo (timeline + mapa + eventos)
 * sin acceso al resto de módulos de DobackSoft.
 * 
 * Acceso: /visor (protegido por login)
 */
export const VisorPage: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
    const { logout, user } = useAuth();

    return (
        <Box sx={{ minHeight: '100vh', bgcolor: '#f5f5f5' }}>
            {/* Header simple */}
            <Box sx={{
                bgcolor: 'white',
                p: 2,
                boxShadow: 1,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
            }}>
                <h1 style={{ margin: 0 }}>📊 Visor Operativo - Formación</h1>
                <Box>
                    <span style={{ marginRight: 16 }}>
                        👤 {user?.name || user?.email}
                    </span>
                    <Button
                        variant="outlined"
                        color="error"
                        onClick={logout}
                    >
                        Cerrar Sesión
                    </Button>
                </Box>
            </Box>

            {/* Contenido: Visor operativo completo */}
            <Box sx={{ p: 3 }}>
                <SessionsAndRoutesView />
            </Box>
        </Box>
    );
};

export default VisorPage;
