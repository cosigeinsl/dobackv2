import { Alert, Box, Tab, Tabs, useMediaQuery, useTheme } from '@mui/material';
import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DashboardErrorBoundary } from '../components/Dashboard/DashboardErrorBoundary';
import FilteredPageWrapper from '../components/filters/FilteredPageWrapper';
import { OptimizedLoadingSpinner } from '../components/ui/OptimizedLoadingSpinner';
import { useAuth } from '../contexts/AuthContext';
import { useFilteredDashboardData } from '../hooks/useFilteredData';
import { useGlobalFilters } from '../hooks/useGlobalFilters';
import { useOptimizedDashboard } from '../hooks/useOptimizedDashboard';
import { usePermissions } from '../hooks/usePermissions';

// Lazy loading para componentes pesados
const EstadosYTiemposTab = lazy(() => import('../components/Dashboard/EstadosYTiemposTab'));
const BlackSpotsTab = lazy(() => import('../components/stability/BlackSpotsTab'));
const SpeedAnalysisTab = lazy(() => import('../components/speed/SpeedAnalysisTab'));
const KPIsTab = lazy(() => import('../components/Dashboard/ExecutiveDashboard/tabs/KPIsTab'));
const GeofencesReportTab = lazy(() =>
    import('../components/Dashboard/ExecutiveDashboard/tabs/GeofencesReportTab')
        .then(module => ({ default: module.GeofencesReportTab }))
);
const KPIDocumentationTab = lazy(() =>
    import('../components/kpi/KPIDocumentationTab').then(module => ({ default: module.KPIDocumentationTab }))
);

// Import directo de SessionsAndRoutesView (no lazy por named export)
import { SessionsAndRoutesView } from '../components/sessions/SessionsAndRoutesView';

interface TabPanelProps {
    children?: React.ReactNode;
    index: number;
    value: number;
}

function TabPanel(props: TabPanelProps) {
    const { children, value, index, ...other } = props;
    return (
        <div
            role="tabpanel"
            hidden={value !== index}
            id={`dashboard-tabpanel-${index}`}
            aria-labelledby={`dashboard-tab-${index}`}
            {...other}
        >
            {value === index && <Box sx={{ py: 0, px: 0, margin: 0, padding: 0, width: '100%', backgroundColor: '#dbeafe' }}>{children}</Box>}
        </div>
    );
}

const UnifiedDashboard: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const { user, isAuthenticated } = useAuth();  // ✅ Añadido user
    const { isAdmin, isManager } = usePermissions();
    const [searchParams, setSearchParams] = useSearchParams();
    // ✅ P0 CRÍTICO: Los componentes ahora usan useGlobalFilters() directamente, no necesitamos pasar props
    // const { filters } = useGlobalFilters(); // Ya no necesario aquí

    // ✅ Leer el parámetro tab de la URL para MANAGER
    const tabFromUrl = searchParams.get('tab');
    const initialTab = tabFromUrl ? parseInt(tabFromUrl, 10) : 0;

    const [activeTab, setActiveTab] = useState(initialTab);
    const shouldFetchSummary = activeTab === 0;
    const shouldShowFilters = activeTab !== 4;

    // Usar hooks optimizados - SIN AUTO REFRESH
    const {
        isInitializing,
        isReady
    } = useOptimizedDashboard({
        enableAutoRefresh: false,
        refreshInterval: 0,
        enableOptimisticUpdates: false
    });

    // Usar datos filtrados del dashboard únicamente cuando se necesitan los KPIs
    const {
        error: dashboardError
    } = useFilteredDashboardData(shouldFetchSummary);

    // Estados
    const [isVerifying, setIsVerifying] = useState(true);
    const [authError, setAuthError] = useState<string | null>(null);

    // Verificación de autenticación optimizada
    useEffect(() => {
        if (!isAuthenticated) {
            setAuthError('No autorizado');
            setIsVerifying(false);
            return;
        }

        const timer = setTimeout(() => {
            setIsVerifying(false);
        }, 1000);

        return () => clearTimeout(timer);
    }, [isAuthenticated]);

    // ✅ Actualizar tab activa cuando cambie el parámetro URL
    useEffect(() => {
        if (tabFromUrl !== null) {
            const tabIndex = parseInt(tabFromUrl, 10);
            if (!isNaN(tabIndex) && tabIndex >= 0 && tabIndex <= 6) {
                // ✅ Si es MANAGER y intenta acceder a tab=1 (Estados & Tiempos), redirigir a tab=0
                if (isManager && tabIndex === 1) {
                    setSearchParams({ tab: '0' });
                    setActiveTab(0);
                    return;
                }
                setActiveTab(tabIndex);
            }
        }
    }, [tabFromUrl, isManager, setSearchParams]);

    const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
        setActiveTab(newValue);
        // ✅ Actualizar URL para MANAGER
        if (isManager) {
            setSearchParams({ tab: newValue.toString() });
        }
    };


    // Estados de carga optimizados
    if (isVerifying || isInitializing) {
        return (
            <OptimizedLoadingSpinner
                message="Inicializando dashboard..."
                variant="spinner"
            />
        );
    }

    if (authError) {
        return (
            <Box sx={{ p: 3 }}>
                <Alert severity="error">
                    {authError}
                </Alert>
            </Box>
        );
    }

    if (!isReady) {
        return (
            <OptimizedLoadingSpinner
                message="Cargando datos del dashboard..."
                variant="skeleton"
            />
        );
    }

    // Mostrar error del dashboard si existe
    if (dashboardError && shouldFetchSummary) {
        return (
            <FilteredPageWrapper showFilters={shouldShowFilters}>
                <Box sx={{ p: 3 }}>
                    <Alert severity="error">
                        Error cargando datos del dashboard: {dashboardError instanceof Error ? dashboardError.message : String(dashboardError)}
                    </Alert>
                </Box>
            </FilteredPageWrapper>
        );
    }

    // ✅ TODOS los usuarios (ADMIN y MANAGER) ven el dashboard con pestañas
    return (
        <FilteredPageWrapper showFilters={shouldShowFilters}>
            <DashboardErrorBoundary>
                <Box sx={{ 
                    minHeight: 'auto', 
                    height: 'auto', 
                    pb: 0, 
                    mb: 0,
                    pt: 0,
                    px: 0,
                    margin: 0,
                    padding: 0,
                    width: '100%',
                    backgroundColor: '#dbeafe'
                }}>
                    {/* Pestañas solo para ADMIN (MANAGER las tiene en el menú superior) */}
                    {!isManager && (
                        <Tabs
                            value={activeTab}
                            onChange={handleTabChange}
                            aria-label="dashboard tabs"
                            variant={isMobile ? "scrollable" : "standard"}
                            scrollButtons={isMobile ? "auto" : false}
                            sx={{ 
                                borderBottom: 1, 
                                borderColor: 'divider', 
                                mb: 2,
                                '& .MuiTab-root': {
                                    minWidth: isMobile ? 120 : 'auto',
                                    fontSize: isMobile ? '0.75rem' : '0.875rem',
                                    padding: isMobile ? theme.spacing(1, 1.5) : theme.spacing(1.5, 2)
                                }
                            }}
                        >
                            <Tab label={isMobile ? "KPIs" : "Panel de Control"} />
                            <Tab label={isMobile ? "Estados" : "Estados & Tiempos"} />
                            <Tab label={isMobile ? "Puntos" : "Puntos Negros"} />
                            <Tab label="Velocidad" />
                            <Tab label={isMobile ? "Sesiones" : "Sesiones & Recorridos"} />
                            <Tab label={isMobile ? "Docs" : "Documentación KPIs"} />
                            <Tab label={isMobile ? "Geocercas" : "Geocercas + Rotativo + GPS"} />
                        </Tabs>
                    )}

                    {/* Panel 1: Panel de Control (interfaz tipo Grafana) */}
                    <TabPanel value={activeTab} index={0}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Cargando KPIs..." variant="skeleton" />}>
                            <KPIsTab />
                        </Suspense>
                    </TabPanel>

                    {/* Panel 2: Estados & Tiempos (gráficos) - SOLO ADMIN */}
                    {!isManager && (
                        <TabPanel value={activeTab} index={1}>
                            <Suspense fallback={<OptimizedLoadingSpinner message="Cargando estados..." variant="skeleton" />}>
                                <EstadosYTiemposTab />
                            </Suspense>
                        </TabPanel>
                    )}

                    {/* Panel 3: Puntos Negros */}
                    <TabPanel value={activeTab} index={2}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Cargando puntos negros..." variant="skeleton" />}>
                            <BlackSpotsTab />
                        </Suspense>
                    </TabPanel>

                    {/* Panel 4: Velocidad */}
                    <TabPanel value={activeTab} index={3}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Cargando análisis de velocidad..." variant="skeleton" />}>
                            <SpeedAnalysisTab />
                        </Suspense>
                    </TabPanel>

                    {/* Panel 5: Sesiones & Recorridos */}
                    <TabPanel value={activeTab} index={4}>
                        <SessionsAndRoutesView onSessionDataChange={() => { }} />
                    </TabPanel>

                    {/* Panel 6: Documentación KPIs */}
                    <TabPanel value={activeTab} index={5}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Cargando documentación de KPIs..." variant="skeleton" />}>
                            <KPIDocumentationTab />
                        </Suspense>
                    </TabPanel>

                    {/* Panel 7: Geocercas + Rotativo + GPS */}
                    <TabPanel value={activeTab} index={6}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Cargando reporte de geocercas..." variant="skeleton" />}>
                            <GeofencesReportTab />
                        </Suspense>
                    </TabPanel>
                </Box>
            </DashboardErrorBoundary>
        </FilteredPageWrapper>
    );
};

export default UnifiedDashboard;