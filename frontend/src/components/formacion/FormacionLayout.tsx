/**
 * FormacionLayout - Layout principal con header compacto
 * 
 * Header único: Logo + Tabs + Usuario
 * Los filtros se manejan en cada página con GlobalFiltersBar
 * 
 * @version 4.0
 * @date 2026-01-12
 */

import FilterListIcon from '@mui/icons-material/FilterList';
import FireIcon from '@mui/icons-material/LocalFireDepartment';
import LogoutIcon from '@mui/icons-material/Logout';
import MenuIcon from '@mui/icons-material/Menu';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import CssBaseline from '@mui/material/CssBaseline';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import List from '@mui/material/List';
import ListItem from '@mui/material/ListItem';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { createTheme, ThemeProvider, useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import React, { useMemo, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { FormacionProvider, useFormacionContext } from '../../contexts/FormacionContext';
import GlobalFiltersBar from '../filters/GlobalFiltersBar';

/** Tema Formación: extiende el tema global (tipografía, espaciado) y solo sobrescribe paleta */
function useFormacionTheme() {
    const parentTheme = useTheme();
    return useMemo(() => createTheme({
        ...parentTheme,
        palette: {
            ...parentTheme.palette,
            mode: 'light',
            primary: { main: '#ff6b35', light: '#ff8c5a', dark: '#e55a2b' },
            background: { default: '#f5f7fa', paper: '#ffffff' }
        }
    }), [parentTheme]);
}

const HEADER_HEIGHT = 64;

const NAV_ITEMS = [
    { label: 'Visor', path: '/formacion/visor' },
    { label: 'Casos', path: '/formacion/casos' },
    { label: 'Comparador', path: '/formacion/comparador' },
    { label: 'Subida', path: '/formacion/subida-manual' },
    { label: 'Ir a DobackSoft', path: '/dashboard' },
];

// Componente interno (debe estar dentro de FormacionProvider para usar useFormacionContext)
const FILTER_BAR_HEIGHT_DESKTOP = 60;
const FILTER_BAR_HEIGHT_MOBILE = 100; // En móvil la barra puede hacer wrap a 2 filas

const FormacionLayoutContent: React.FC = () => {
    const theme = useTheme();
    const isMobileOrTablet = useMediaQuery(theme.breakpoints.down('md'));
    const filterBarHeight = isMobileOrTablet ? FILTER_BAR_HEIGHT_MOBILE : FILTER_BAR_HEIGHT_DESKTOP;
    const { user, logout } = useAuth();
    const { daysWithSessions } = useFormacionContext();
    const navigate = useNavigate();
    const location = useLocation();
    const [drawerOpen, setDrawerOpen] = useState(false);

    // Determinar tab activo según la ruta
    const currentTab = useMemo(() => {
        const path = location.pathname;
        if (path.includes('/formacion/casos')) return 1;
        if (path.includes('/formacion/comparador')) return 2;
        if (path.includes('/formacion/subida-manual')) return 3;
        if (path.includes('/dashboard')) return 4;
        return 0; // visor por defecto
    }, [location.pathname]);

    const handleTabChange = (_: React.SyntheticEvent, newValue: number) => {
        navigate(NAV_ITEMS[newValue]?.path ?? '/formacion/visor');
    };

    const handleNavItem = (path: string) => {
        setDrawerOpen(false);
        navigate(path);
    };

    const handleLogout = async () => {
        setDrawerOpen(false);
        await logout();
        navigate('/login-formacion');
    };

    const isVisor = location.pathname === '/formacion/visor' || location.pathname === '/formacion/visor-operativo';

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100dvh' }}>
            {/* AppBar compacto */}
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
                        px: { xs: 1.5, sm: 3 },
                        gap: { xs: 1, sm: 3 }
                    }}
                >
                    {/* Botón hamburguesa — solo xs/sm */}
                    <IconButton
                        color="inherit"
                        edge="start"
                        onClick={() => setDrawerOpen(true)}
                        sx={{
                            display: { xs: 'flex', md: 'none' },
                            minWidth: 44,
                            minHeight: 44,
                        }}
                        aria-label="Abrir menú de navegación"
                    >
                        <MenuIcon />
                    </IconButton>

                    {/* Logo */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
                        <FireIcon sx={{ color: '#ff6b35', fontSize: { xs: 22, sm: 28 } }} />
                        <Typography
                            variant="h6"
                            fontWeight="bold"
                            sx={{
                                fontSize: { xs: '0.9rem', sm: '1.1rem' },
                                letterSpacing: '0.5px',
                                display: { xs: 'none', sm: 'block' }
                            }}
                        >
                            DOBACK TRAINING
                        </Typography>
                        <Typography
                            variant="h6"
                            fontWeight="bold"
                            sx={{
                                fontSize: '0.9rem',
                                letterSpacing: '0.5px',
                                display: { xs: 'block', sm: 'none' }
                            }}
                        >
                            TRAINING
                        </Typography>
                    </Box>

                    {/* Tabs de navegación — solo md+ */}
                    <Tabs
                        value={currentTab}
                        onChange={handleTabChange}
                        textColor="inherit"
                        TabIndicatorProps={{ style: { backgroundColor: '#ff6b35', height: 3 } }}
                        sx={{
                            flexGrow: 1,
                            display: { xs: 'none', md: 'flex' },
                            '& .MuiTab-root': {
                                color: 'rgba(255,255,255,0.6)',
                                fontWeight: 500,
                                fontSize: '0.9rem',
                                minHeight: HEADER_HEIGHT,
                                textTransform: 'uppercase',
                                letterSpacing: '0.5px',
                                '&.Mui-selected': { color: 'white', fontWeight: 600 },
                                '&:hover': { color: 'rgba(255,255,255,0.9)', backgroundColor: 'rgba(255,255,255,0.05)' }
                            }
                        }}
                    >
                        {NAV_ITEMS.map((item) => (
                            <Tab key={item.path} label={item.label} />
                        ))}
                    </Tabs>

                    {/* Espaciador en xs para empujar usuario a la derecha */}
                    <Box sx={{ flexGrow: 1, display: { xs: 'block', md: 'none' } }} />

                    {/* Usuario y logout */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Typography
                            variant="body2"
                            sx={{
                                color: 'rgba(255,255,255,0.9)',
                                fontWeight: 500,
                                display: { xs: 'none', sm: 'block' },
                                maxWidth: { sm: 140, md: 200 },
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                            }}
                        >
                            {user?.name || user?.email}
                        </Typography>
                        <Tooltip title="Cerrar sesión">
                            <IconButton
                                color="inherit"
                                onClick={handleLogout}
                                sx={{
                                    minWidth: 44,
                                    minHeight: 44,
                                    '&:hover': { bgcolor: 'rgba(255, 107, 53, 0.1)', color: '#ff6b35' }
                                }}
                                aria-label="Cerrar sesión"
                            >
                                <LogoutIcon />
                            </IconButton>
                        </Tooltip>
                    </Box>
                </Toolbar>
            </AppBar>

            {/* Drawer móvil — solo visible en xs/sm */}
            <Drawer
                anchor="left"
                open={drawerOpen}
                onClose={() => setDrawerOpen(false)}
                sx={{ display: { xs: 'block', md: 'none' } }}
                PaperProps={{ sx: { width: 260, bgcolor: '#2c3e50', color: 'white' } }}
            >
                <Box sx={{ p: 2, display: 'flex', alignItems: 'center', gap: 1.5 }}>
                    <FireIcon sx={{ color: '#ff6b35', fontSize: 28 }} />
                    <Typography variant="h6" fontWeight="bold" sx={{ color: 'white' }}>
                        DOBACK TRAINING
                    </Typography>
                </Box>
                <Divider sx={{ borderColor: 'rgba(255,255,255,0.1)' }} />
                {user?.name && (
                    <Box sx={{ px: 2, py: 1.5 }}>
                        <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase', letterSpacing: 1 }}>
                            Usuario
                        </Typography>
                        <Typography variant="body2" sx={{ color: 'rgba(255,255,255,0.9)', mt: 0.25 }}>
                            {user.name || user.email}
                        </Typography>
                    </Box>
                )}
                <Divider sx={{ borderColor: 'rgba(255,255,255,0.1)' }} />
                <List sx={{ pt: 1 }}>
                    {NAV_ITEMS.map((item, index) => (
                        <ListItem key={item.path} disablePadding>
                            <ListItemButton
                                onClick={() => handleNavItem(item.path)}
                                selected={currentTab === index}
                                sx={{
                                    minHeight: 52,
                                    px: 2.5,
                                    color: currentTab === index ? '#ff6b35' : 'rgba(255,255,255,0.75)',
                                    bgcolor: currentTab === index ? 'rgba(255,107,53,0.12)' : 'transparent',
                                    '&:hover': { bgcolor: 'rgba(255,255,255,0.06)' },
                                    '&.Mui-selected': { bgcolor: 'rgba(255,107,53,0.12)' },
                                    '&.Mui-selected:hover': { bgcolor: 'rgba(255,107,53,0.18)' },
                                    borderLeft: currentTab === index ? '3px solid #ff6b35' : '3px solid transparent',
                                }}
                            >
                                <ListItemText
                                    primary={item.label}
                                    primaryTypographyProps={{ fontWeight: currentTab === index ? 600 : 400, fontSize: '0.95rem' }}
                                />
                            </ListItemButton>
                        </ListItem>
                    ))}
                </List>
                <Divider sx={{ borderColor: 'rgba(255,255,255,0.1)', mt: 'auto' }} />
                <ListItem disablePadding>
                    <ListItemButton
                        onClick={handleLogout}
                        sx={{ minHeight: 52, px: 2.5, color: 'rgba(255,255,255,0.6)', '&:hover': { bgcolor: 'rgba(255,255,255,0.06)' } }}
                    >
                        <LogoutIcon sx={{ mr: 1.5, fontSize: 20 }} />
                        <ListItemText primary="Cerrar sesión" primaryTypographyProps={{ fontSize: '0.95rem' }} />
                    </ListItemButton>
                </ListItem>
            </Drawer>

            {/* Barra de filtros - Solo para rutas de visores (claramente distinta del menú) */}
            {isVisor && (
                <Box
                    data-tour="formacion-filters"
                    sx={{
                        position: 'fixed',
                        top: `${HEADER_HEIGHT}px`,
                        left: 0,
                        right: 0,
                        width: '100%',
                        zIndex: 998,
                        bgcolor: '#f8fafc',
                        borderBottom: '1px solid rgba(0,0,0,0.08)',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', minHeight: 36, px: { xs: 1, sm: 1.5 }, py: 0.5, gap: 1, flexWrap: 'wrap' }}>
                        <Box sx={{ display: { xs: 'none', sm: 'flex' }, alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
                            <FilterListIcon sx={{ fontSize: 18, color: '#64748b' }} />
                            <Typography variant="caption" sx={{ color: '#64748b', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                                Filtros
                            </Typography>
                        </Box>
                        <Box sx={{ flex: 1, minWidth: 0, minHeight: 0 }}>
                            <GlobalFiltersBar
                                hideVehicles={false}
                                hideVehiclesInfo={true}
                                hideEndDate={true}
                                singleVehicle={true}
                                daysWithSessions={daysWithSessions}
                            />
                        </Box>
                    </Box>
                </Box>
            )}

            {/* Contenido principal */}
            <Box
                component="main"
                sx={{
                    flexGrow: 1,
                    mt: isVisor ? `${HEADER_HEIGHT + filterBarHeight}px` : `${HEADER_HEIGHT}px`,
                    height: isVisor
                        ? `calc(100dvh - ${HEADER_HEIGHT + filterBarHeight}px)`
                        : `calc(100dvh - ${HEADER_HEIGHT}px)`,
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

/** Wrapper que extiende tema global con paleta Formación (tipografía heredada) */
const FormacionThemeWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const formacionTheme = useFormacionTheme();
    return (
        <ThemeProvider theme={formacionTheme}>
            <CssBaseline />
            {children}
        </ThemeProvider>
    );
};

// Componente principal que provee el context
export const FormacionLayout: React.FC = () => {
    return (
        <FormacionThemeWrapper>
            <FormacionProvider>
                <FormacionLayoutContent />
            </FormacionProvider>
        </FormacionThemeWrapper>
    );
};

export default FormacionLayout;
