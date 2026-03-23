// @ts-nocheck
import MaintenanceIcon from '@mui/icons-material/Build';
import UploadIcon from '@mui/icons-material/CloudUpload';
import EventsIcon from '@mui/icons-material/Event';
import AlertsIcon from '@mui/icons-material/Notifications';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import { useTheme } from '@mui/material/styles';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ErrorBoundary from '../components/ErrorBoundary';
import { OptimizedLoadingSpinner } from '../components/ui/OptimizedLoadingSpinner';
import { useAuth } from '../hooks/useAuth';
import { logger } from '../utils/logger';

// Lazy loading de componentes
const GestorEventos = lazy(() => import('../components/events/GestorEventos'));
const AlertsManager = lazy(() => import('./AlertsManager'));
const MaintenanceManager = lazy(() => import('./MaintenanceManager'));
const IngestionStatusDashboard = lazy(() => import('../components/operations/IngestionStatusDashboard'));

interface TabPanelProps {
    children?: React.ReactNode;
    index: number;
    value: number;
}

const TabPanel = React.memo<TabPanelProps>(({ children, value, index }) => {
    const isVisible = value === index;

    return (
        <div
            role="tabpanel"
            hidden={!isVisible}
            id={`operations-tabpanel-${index}`}
            aria-labelledby={`operations-tab-${index}`}
        >
            {isVisible && <Box sx={{ py: 2 }}>{children}</Box>}
        </div>
    );
});

TabPanel.displayName = 'TabPanel';

// Rutas amigables por tab
const OPERATIONS_TAB_ROUTES: Record<number, string> = {
    0: '/operations/eventos',
    1: '/operations/alertas',
    2: '/operations/mantenimiento',
    3: '/operations/ingestion',
};
const OPERATIONS_PATH_TO_TAB: Record<string, number> = {
    '/operations': 0,
    '/operations/eventos': 0,
    '/operations/alertas': 1,
    '/operations/mantenimiento': 2,
    '/operations/ingestion': 3,
};

/**
 * Módulo Operaciones - Unifica Eventos, Alertas y Mantenimiento
 * Según estructura V3: Un solo módulo con pestañas internas
 */
const UnifiedOperations: React.FC = () => {
    const theme = useTheme();
    const location = useLocation();
    const navigate = useNavigate();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const pathTab = OPERATIONS_PATH_TO_TAB[location.pathname] ?? 0;
    const [currentTab, setCurrentTab] = useState(pathTab);
    const { user } = useAuth();

    useEffect(() => {
        setCurrentTab(pathTab);
    }, [pathTab]);

    const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
        setCurrentTab(newValue);
        const route = OPERATIONS_TAB_ROUTES[newValue] ?? '/operations';
        navigate(route, { replace: true });
        logger.info(`[UnifiedOperations] Cambio a pestaña: ${newValue}`);
    };

    return (
        <ErrorBoundary>
            <Box sx={{
                display: 'flex',
                flexDirection: 'column',
                minHeight: 'calc(100vh - 80px)',
                width: '100%',
                backgroundColor: 'background.default',
                p: { xs: 2, sm: 3, md: 4 }
            }}>
                {/* Header */}
                <Box sx={{ mb: 4, textAlign: 'center' }}>
                    <Typography variant="h4" fontWeight="bold" gutterBottom sx={{ color: 'primary.main' }}>
                        🛠️ Operaciones
                    </Typography>
                    <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 600, mx: 'auto' }}>
                        Gestión de Eventos, Alertas y Mantenimiento
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                        Estado de Ingesta disponible en el menú lateral
                    </Typography>
                </Box>

                {/* Tabs Navigation */}
                <Card sx={{ mb: 2, borderRadius: 2, boxShadow: 2 }}>
                    <Tabs
                        value={currentTab}
                        onChange={handleTabChange}
                        aria-label="operaciones tabs"
                        variant={isMobile ? "scrollable" : "standard"}
                        scrollButtons={isMobile ? "auto" : false}
                        sx={{
                            borderBottom: 1,
                            borderColor: 'divider',
                            minHeight: 64,
                            '& .MuiTab-root': {
                                minHeight: 64,
                                textTransform: 'none',
                                fontWeight: 500,
                                fontSize: isMobile ? '0.85rem' : '1rem',
                                padding: theme.spacing(1.5, 2.5),
                                minWidth: isMobile ? 100 : 120
                            },
                            '& .MuiTabs-indicator': {
                                height: 3
                            }
                        }}
                    >
                        <Tab
                            icon={<EventsIcon />}
                            label="Eventos"
                            iconPosition="start"
                            id="operations-tab-0"
                            aria-controls="operations-tabpanel-0"
                        />
                        <Tab
                            icon={<AlertsIcon />}
                            label="Alertas"
                            iconPosition="start"
                            id="operations-tab-1"
                            aria-controls="operations-tabpanel-1"
                        />
                        <Tab
                            icon={<MaintenanceIcon />}
                            label="Mantenimiento"
                            iconPosition="start"
                            id="operations-tab-2"
                            aria-controls="operations-tabpanel-2"
                        />
                        <Tab
                            icon={<UploadIcon />}
                            label="Estado Ingesta"
                            iconPosition="start"
                            id="operations-tab-3"
                            aria-controls="operations-tabpanel-3"
                        />
                    </Tabs>
                </Card>

                {/* Tab Content */}
                <Box sx={{
                    flexGrow: 1,
                    overflow: 'auto',
                    backgroundColor: 'background.paper',
                    borderRadius: 2,
                    boxShadow: 1,
                    minHeight: 'calc(100vh - 280px)'
                }}>
                    <TabPanel value={currentTab} index={0}>
                        <Box sx={{ p: { xs: 2, sm: 3, md: 4 } }}>
                            <Suspense fallback={<OptimizedLoadingSpinner />}>
                                <GestorEventos />
                            </Suspense>
                        </Box>
                    </TabPanel>

                    <TabPanel value={currentTab} index={1}>
                        <Box sx={{ p: { xs: 2, sm: 3, md: 4 } }}>
                            <Suspense fallback={<OptimizedLoadingSpinner />}>
                                <AlertsManager />
                            </Suspense>
                        </Box>
                    </TabPanel>

                    <TabPanel value={currentTab} index={2}>
                        <Box sx={{ p: { xs: 2, sm: 3, md: 4 } }}>
                            <Suspense fallback={<OptimizedLoadingSpinner />}>
                                <MaintenanceManager />
                            </Suspense>
                        </Box>
                    </TabPanel>

                    <TabPanel value={currentTab} index={3}>
                        <Box sx={{ p: { xs: 2, sm: 3, md: 4 } }}>
                            <Suspense fallback={<OptimizedLoadingSpinner />}>
                                <IngestionStatusDashboard
                                    organizationId={user?.organizationId || ''}
                                />
                            </Suspense>
                        </Box>
                    </TabPanel>
                </Box>
            </Box>
        </ErrorBoundary>
    );
};

export default UnifiedOperations;

