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

    const isFormacionRoute = location.pathname.startsWith('/formacion');

    const layoutContent = (
        <div className="app-layout" style={{ gap: 0, margin: 0, padding: 0 }}>
            {/* Skip link: visible solo al enfocar (teclado/lectores de pantalla) */}
            <a
                href="#main-content"
                className="skip-link"
                style={{
                    position: 'fixed',
                    left: '-9999px',
                    top: '16px',
                    zIndex: 10001,
                    padding: '12px 16px',
                    backgroundColor: '#1e3a8a',
                    color: '#fff',
                    fontWeight: 600,
                    borderRadius: '4px',
                    textDecoration: 'none',
                    fontSize: '0.875rem'
                }}
                onFocus={(e) => {
                    (e.target as HTMLElement).style.left = '16px';
                }}
                onBlur={(e) => {
                    (e.target as HTMLElement).style.left = '-9999px';
                }}
            >
                Saltar al contenido
            </a>
            {/* Navegación fija */}
            <div className="navigation-container" style={{ margin: 0, padding: 0 }}>
                <Navigation
                    key={viewMode}
                    isMobile={isMobile}
                    isOpen={isNavigationOpen}
                    onToggle={handleNavigationToggle}
                />
            </div>

            {/* Overlay modo TV Wall (cuando está activo) */}
            {isTVWall && <TVWallOverlay />}

            {/* Contenido principal: padding-top para nav; barra sticky dentro del scroll */}
            <div
                id="main-content"
                className="main-content"
                tabIndex={-1}
                style={{
                    padding: '60px 0 0 0',
                    width: '100%',
                    backgroundColor: '#ffffff'
                }}
                role="main"
            >
                {shouldShowFiltersBar && (
                    <Box
                        className="filter-bar-section"
                        component="section"
                    role="region"
                    aria-label="Filtros de búsqueda"
                    data-tour={(location.pathname === '/formacion/visor' || location.pathname === '/formacion/visor-operativo' || location.pathname === '/dashboard/visor-operativo') ? 'formacion-filters' : undefined}
                    sx={{
                        position: 'sticky',
                        top: 0,
                        left: 0,
                        right: 0,
                        width: '100%',
                        zIndex: 999,
                        flexShrink: 0,
                        height: 'fit-content',
                        backgroundColor: '#ffffff',
                        borderBottom: '1px solid rgba(0,0,0,0.06)',
                        boxShadow: 'none',
                        padding: 0,
                        margin: 0
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', px: 0, py: 0, gap: 0, width: '100%', flexShrink: 0, padding: 0, margin: 0, minHeight: 0 }}>
                        <Box sx={{ flex: 1, minWidth: 0, minHeight: 0, padding: 0, margin: 0 }}>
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
                        </Box>
                    </Box>
                </Box>
                )}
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