import { Box, CircularProgress, useMediaQuery, useTheme } from '@mui/material';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router-dom';
import { VisorOperativoProvider } from '../../contexts/VisorOperativoContext';
import { useShouldShowFiltersBar } from '../../hooks/useShouldShowFiltersBar';
import Navigation from '../Navigation';
import GlobalFiltersBar from '../filters/GlobalFiltersBar';

export const MainLayout: React.FC = () => {
    const { ready } = useTranslation();
    const location = useLocation();
    const [isI18nReady, setIsI18nReady] = useState(false);
    const [outletKey, setOutletKey] = useState(location.pathname);
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const [isNavigationOpen, setIsNavigationOpen] = useState(false);
    const shouldShowFiltersBar = useShouldShowFiltersBar();

    const handleNavigationToggle = () => {
        setIsNavigationOpen(!isNavigationOpen);
    };

    useEffect(() => {
        if (ready) {
            setIsI18nReady(true);
        }
    }, [ready]);

    // Forzar actualización del Outlet cuando cambia la ruta
    useEffect(() => {
        setOutletKey(`${location.pathname}-${Date.now()}`);
        // Scroll to top del contenedor (el scroll está en .main-content, no en window)
        const main = document.querySelector('.main-content');
        if (main) main.scrollTo(0, 0);
    }, [location.pathname, location.search]);

    if (!isI18nReady) {
        return (
            <Box sx={{
                height: '100vh',
                width: '100vw',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: 'background.default'
            }}>
                <CircularProgress />
            </Box>
        );
    }

    // Calcular margin-top dinámico: 120px si hay barra (60px nav + 60px filters), 60px si no
    const mainContentMarginTop = shouldShowFiltersBar ? 120 : 60;

    return (
        <VisorOperativoProvider>
            <div className="app-layout" style={{ gap: 0, margin: 0, padding: 0 }}>
                {/* Navegación fija */}
                <div className="navigation-container" style={{ margin: 0, padding: 0 }}>
                    <Navigation
                        isMobile={isMobile}
                        isOpen={isNavigationOpen}
                        onToggle={handleNavigationToggle}
                    />
                </div>

                {/* Barra de filtros global - Centralizada en el layout */}
                {/* El selector de vehículos debe ser visible en todas las rutas */}
                {shouldShowFiltersBar && (
                    <div style={{
                        position: 'fixed',
                        top: '60px',
                        left: 0,
                        right: 0,
                        width: '100%',
                        zIndex: 999
                    }}>
                        <GlobalFiltersBar
                            hideVehicles={false}
                            hideVehiclesInfo={location.pathname === '/dashboard/sesiones' ||
                                location.pathname === '/formacion/visor-operativo' ||
                                location.pathname === '/formacion/visor'}
                            hideEndDate={location.pathname === '/dashboard/sesiones' ||
                                location.pathname === '/formacion/visor-operativo' ||
                                location.pathname === '/formacion/visor'}
                            singleVehicle={location.pathname === '/dashboard/sesiones' ||
                                location.pathname === '/formacion/visor-operativo' ||
                                location.pathname === '/formacion/visor'}
                        />
                    </div>
                )}

                {/* Contenido principal: margin-top dinámico según si hay barra de filtros */}
                <div
                    className="main-content"
                    style={{
                        marginTop: `${mainContentMarginTop}px`,
                        padding: 0,
                        width: '100%',
                        backgroundColor: '#ffffff'
                    }}
                    role="main"
                >
                    <Outlet key={outletKey} />
                </div>
            </div>
        </VisorOperativoProvider>
    );
};