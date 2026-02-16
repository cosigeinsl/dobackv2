import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router-dom';
import { useAppMode } from '../../contexts/AppModeContext';
import { FormacionProvider } from '../../contexts/FormacionContext';
import { MaintenanceModeProvider } from '../../contexts/MaintenanceModeContext';
import { useTVWallMode } from '../../contexts/TVWallModeContext';
import { VisorOperativoProvider } from '../../contexts/VisorOperativoContext';
import { useShouldShowFiltersBar } from '../../hooks/useShouldShowFiltersBar';
import { MaintenanceGate } from '../MaintenanceGate';
import Navigation from '../Navigation';
import GlobalFiltersBar from '../filters/GlobalFiltersBar';
import { TVWallOverlay } from '../Dashboard/TVWallOverlay';

export const MainLayout: React.FC = () => {
    const { ready } = useTranslation();
    const { viewMode } = useAppMode();
    const { isTVWall } = useTVWallMode();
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

    // Calcular margin-top dinámico: 130px si hay barra (60px nav + 65px filters + 5px separación) para evitar que títulos se corten
    const mainContentMarginTop = shouldShowFiltersBar ? 130 : 60;
    const isFormacionRoute = location.pathname.startsWith('/formacion');

    const layoutContent = (
        <div className="app-layout" style={{ gap: 0, margin: 0, padding: 0 }}>
            {/* Navegación fija */}
            <div className="navigation-container" style={{ margin: 0, padding: 0 }}>
                <Navigation
                    key={viewMode}
                    isMobile={isMobile}
                    isOpen={isNavigationOpen}
                    onToggle={handleNavigationToggle}
                />
            </div>

            {/* Barra de filtros global - Centralizada en el layout */}
            {/* En rutas /formacion la barra debe estar dentro de FormacionProvider para que "Añadir nuevo caso" abra el modal */}
            {shouldShowFiltersBar && (
                <div
                    data-tour={(location.pathname === '/formacion/visor' || location.pathname === '/formacion/visor-operativo' || location.pathname === '/dashboard/visor-operativo') ? 'formacion-filters' : undefined}
                    style={{
                    position: 'fixed',
                    top: '60px',
                    left: 0,
                    right: 0,
                    width: '100%',
                    zIndex: 999,
                    backgroundColor: '#ffffff',
                    background: '#ffffff',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.08)'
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

            {/* Overlay modo TV Wall (cuando está activo) */}
            {isTVWall && <TVWallOverlay />}

            {/* Contenido principal: margin-top dinámico según si hay barra de filtros */}
            <div
                className="main-content"
                style={{
                    marginTop: `${mainContentMarginTop}px`,
                    padding: '16px 0 0 0',
                    width: '100%',
                    backgroundColor: '#ffffff'
                }}
                role="main"
            >
                <Outlet key={outletKey} />
            </div>
        </div>
    );

    return (
        <MaintenanceModeProvider>
            <MaintenanceGate>
                <VisorOperativoProvider>
                {isFormacionRoute ? (
                    <FormacionProvider>
                        {layoutContent}
                    </FormacionProvider>
                ) : (
                    layoutContent
                )}
                </VisorOperativoProvider>
            </MaintenanceGate>
        </MaintenanceModeProvider>
    );
};