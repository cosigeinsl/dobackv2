import { Box, CircularProgress, useMediaQuery, useTheme } from '@mui/material';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router-dom';
import Navigation from '../Navigation';

export const MainLayout: React.FC = () => {
    const { ready } = useTranslation();
    const location = useLocation();
    const [isI18nReady, setIsI18nReady] = useState(false);
    const [outletKey, setOutletKey] = useState(location.pathname);
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const [isNavigationOpen, setIsNavigationOpen] = useState(false);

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
        // Scroll to top cuando cambia la ruta
        window.scrollTo(0, 0);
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

    return (
        <div className="app-layout" style={{ gap: 0, margin: 0, padding: 0 }}>
            {/* Navegación fija */}
            <div className="navigation-container" style={{ margin: 0, padding: 0 }}>
                <Navigation
                    isMobile={isMobile}
                    isOpen={isNavigationOpen}
                    onToggle={handleNavigationToggle}
                />
            </div>

            {/* Contenido principal */}
            <div className="main-content" style={{ margin: 0, padding: 0, width: '100%', backgroundColor: '#dbeafe' }}>
                <Outlet key={outletKey} />
            </div>
        </div>
    );
};