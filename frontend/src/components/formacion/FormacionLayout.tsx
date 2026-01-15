/**
 * FormacionLayout - Layout principal con header compacto
 * 
 * Header único: Logo + Tabs + Usuario
 * Los filtros se manejan en cada página con GlobalFiltersBar
 * 
 * @version 4.0
 * @date 2026-01-12
 */

import React, { useMemo } from 'react';
import {
    Box,
    AppBar,
    Toolbar,
    Typography,
    IconButton,
    Tooltip,
    Tabs,
    Tab,
    CssBaseline,
    ThemeProvider,
    createTheme
} from '@mui/material';
import {
    LocalFireDepartment as FireIcon,
    Logout as LogoutIcon
} from '@mui/icons-material';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { FormacionProvider } from '../../contexts/FormacionContext';

const theme = createTheme({
    palette: {
        mode: 'light',
        primary: { main: '#ff6b35' },
        background: { default: '#f5f7fa', paper: '#ffffff' }
    }
});

const HEADER_HEIGHT = 64; // Header fijo con espacio para filtros sticky

// Componente interno
const FormacionLayoutContent: React.FC = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    // Determinar tab activo según la ruta
    const currentTab = useMemo(() => {
        const path = location.pathname;
        if (path.includes('/formacion/casos')) return 1;
        if (path.includes('/formacion/comparador')) return 2;
        if (path.includes('/formacion/subida-manual')) return 3;
        return 0; // visor por defecto
    }, [location.pathname]);

    const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
        const paths = [
            '/formacion/visor',
            '/formacion/casos',
            '/formacion/comparador',
            '/formacion/subida-manual'
        ];
        navigate(paths[newValue]);
    };

    const handleLogout = async () => {
        await logout();
        navigate('/login-formacion');
    };

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
            {/* AppBar compacto con una sola fila */}
            <AppBar
                position="fixed"
                elevation={3}
                sx={{
                    bgcolor: '#2c3e50',
                    height: HEADER_HEIGHT,
                    backgroundImage: 'linear-gradient(135deg, #2c3e50 0%, #34495e 100%)'
                }}
            >
                <Toolbar
                    sx={{
                        minHeight: HEADER_HEIGHT,
                        height: HEADER_HEIGHT,
                        px: 3,
                        gap: 3
                    }}
                >
                    {/* Logo */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <FireIcon sx={{ color: '#ff6b35', fontSize: 28 }} />
                        <Typography variant="h6" fontWeight="bold" sx={{ fontSize: '1.1rem', letterSpacing: '0.5px' }}>
                            DOBACK TRAINING
                        </Typography>
                    </Box>

                    {/* Tabs de navegación */}
                    <Tabs
                        value={currentTab}
                        onChange={handleTabChange}
                        textColor="inherit"
                        TabIndicatorProps={{
                            style: { 
                                backgroundColor: '#ff6b35',
                                height: 3
                            }
                        }}
                        sx={{
                            flexGrow: 1,
                            '& .MuiTab-root': {
                                color: 'rgba(255,255,255,0.6)',
                                fontWeight: 500,
                                fontSize: '0.9rem',
                                minHeight: HEADER_HEIGHT,
                                textTransform: 'uppercase',
                                letterSpacing: '0.5px',
                                '&.Mui-selected': {
                                    color: 'white',
                                    fontWeight: 600
                                },
                                '&:hover': {
                                    color: 'rgba(255,255,255,0.9)',
                                    backgroundColor: 'rgba(255,255,255,0.05)'
                                }
                            }
                        }}
                    >
                        <Tab label="Visor" />
                        <Tab label="Casos" />
                        <Tab label="Comparador" />
                        <Tab label="Subida manual" />
                    </Tabs>

                    {/* Usuario y logout */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.9)', fontWeight: 500 }}>
                            {user?.name || user?.email}
                        </Typography>
                        <Tooltip title="Cerrar sesión">
                            <IconButton
                                color="inherit"
                                onClick={handleLogout}
                                size="medium"
                                sx={{
                                    '&:hover': {
                                        bgcolor: 'rgba(255, 107, 53, 0.1)',
                                        color: '#ff6b35'
                                    }
                                }}
                            >
                                <LogoutIcon />
                            </IconButton>
                        </Tooltip>
                    </Box>
                </Toolbar>
            </AppBar>

            {/* Contenido principal */}
            <Box
                component="main"
                sx={{
                    flexGrow: 1,
                    mt: `${HEADER_HEIGHT}px`,
                    height: `calc(100vh - ${HEADER_HEIGHT}px)`,
                    overflow: 'auto',
                    bgcolor: 'background.default',
                    p: 0,
                    m: 0
                }}
            >
                <Outlet />
            </Box>
        </Box>
    );
};

// Componente principal que provee el context
export const FormacionLayout: React.FC = () => {
    return (
        <ThemeProvider theme={theme}>
            <CssBaseline />
            <FormacionProvider>
                <FormacionLayoutContent />
            </FormacionProvider>
        </ThemeProvider>
    );
};

export default FormacionLayout;
