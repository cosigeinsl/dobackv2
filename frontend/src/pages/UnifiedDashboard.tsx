import { Alert, Box, Tab, Tabs, useMediaQuery, useTheme } from '@mui/material';
import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { DashboardErrorBoundary } from '../components/Dashboard/DashboardErrorBoundary';
import FilteredPageWrapper from '../components/filters/FilteredPageWrapper';
import { OptimizedLoadingSpinner } from '../components/ui/OptimizedLoadingSpinner';
import { useAuth } from '../contexts/AuthContext';
import { useFilteredDashboardData } from '../hooks/useFilteredData';
import { useOptimizedDashboard } from '../hooks/useOptimizedDashboard';
import { usePermissions } from '../hooks/usePermissions';
import { Permission } from '../types/permissions';
import { logger } from '../utils/logger';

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
// ✅ OCULTADO TEMPORALMENTE: Informe Diario Operativo
// const DailyOperativeReportTab = lazy(() =>
//     import('../components/Dashboard/DailyOperativeReportTab').then(module => ({ default: module.DailyOperativeReportTab }))
// );

// Import directo de SessionsAndRoutesView (no lazy por named export)
import { SessionsAndRoutesView } from '../components/sessions/SessionsAndRoutesView';
import { SessionsSimpleView } from '../components/sessions/SessionsSimpleView';

// Mapeo de rutas amigables a índices de tabs y permisos requeridos
const DASHBOARD_ROUTES = {
    '/dashboard': { tabIndex: 0, permission: Permission.DASHBOARD_VIEW_MANAGER },
    '/dashboard/panel': { tabIndex: 0, permission: Permission.DASHBOARD_VIEW_MANAGER },
    '/dashboard/estados-tiempos': { tabIndex: 1, permission: Permission.DASHBOARD_VIEW_MANAGER },
    '/dashboard/puntos-negros': { tabIndex: 2, permission: Permission.STABILITY_VIEW_BLACK_SPOTS },
    '/dashboard/velocidad': { tabIndex: 3, permission: Permission.STABILITY_VIEW_BLACK_SPOTS },
    '/dashboard/sesiones': { tabIndex: 4, permission: Permission.SESSIONS_VIEW },
    '/dashboard/visor-operativo': { tabIndex: 5, permission: Permission.SESSIONS_VIEW },
    '/dashboard/documentacion-kpis': { tabIndex: 6, permission: Permission.DASHBOARD_VIEW_MANAGER },
    '/dashboard/geocercas': { tabIndex: 7, permission: Permission.GEOFENCES_VIEW },
    // ✅ OCULTADO TEMPORALMENTE: Informe Diario Operativo
    // '/dashboard/informe-diario': { tabIndex: 8, permission: Permission.SESSIONS_VIEW, fallbackPermission: Permission.DASHBOARD_VIEW_MANAGER },
} as const;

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
            {value === index && <Box sx={{ py: 0, px: 0, margin: 0, padding: 0, width: '100%', backgroundColor: '#ffffff' }}>{children}</Box>}
        </div>
    );
}

const UnifiedDashboard: React.FC = () => {
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const { user, isAuthenticated } = useAuth();
    const { isAdmin, isManager, hasPermission } = usePermissions();
    const location = useLocation();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    const [activeTab, setActiveTab] = useState(0);
    const shouldFetchSummary = activeTab === 0;
    // ✅ CORRECCIÓN: Ocultar filtros del FilteredPageWrapper en Visor Operativo tanto para ADMIN (index 4) como para MANAGER (index 3)
    const visorOperativoIndex = isManager() ? 3 : 4;
    const shouldShowFilters = activeTab !== visorOperativoIndex;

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

    // ✅ Determinar tab desde la ruta amigable o query param (retrocompatibilidad)
    useEffect(() => {
        const currentPath = location.pathname;
        const routeConfig = DASHBOARD_ROUTES[currentPath as keyof typeof DASHBOARD_ROUTES];

        if (routeConfig) {
            // Validar permisos antes de permitir acceso
            const hasRequiredPermission = routeConfig.permission
                ? hasPermission(routeConfig.permission)
                : false;
            const hasFallbackPermission = routeConfig.fallbackPermission
                ? hasPermission(routeConfig.fallbackPermission)
                : false;

            logger.info('Verificando permisos para ruta', {
                currentPath,
                tabIndex: routeConfig.tabIndex,
                hasRequiredPermission,
                hasFallbackPermission,
                permission: routeConfig.permission,
                fallbackPermission: routeConfig.fallbackPermission,
                isManager: isManager(),
                isAdmin: isAdmin()
            });

            if (!hasRequiredPermission && !hasFallbackPermission) {
                // Sin permisos: redirigir a dashboard principal
                logger.warn('Sin permisos para acceder a ruta, redirigiendo', {
                    currentPath,
                    tabIndex: routeConfig.tabIndex
                });
                navigate('/dashboard', { replace: true });
                setActiveTab(0);
                return;
            }

            // ✅ CORRECCIÓN: Ajustar tabIndex según rol del usuario
            // Los managers no tienen la pestaña "Estados & Tiempos" (index 1)
            let adjustedTabIndex = routeConfig.tabIndex;
            if (isManager()) {
                // Si la ruta requiere la pestaña "Estados & Tiempos" (index 1), bloquear acceso
                if (routeConfig.tabIndex === 1) {
                    logger.warn('Manager intentando acceder a pestaña bloqueada, redirigiendo', {
                        currentPath,
                        originalTabIndex: routeConfig.tabIndex
                    });
                    navigate('/dashboard', { replace: true });
                    setActiveTab(0);
                    return;
                }

                // Para managers: decrementar índices mayores que 0
                adjustedTabIndex = routeConfig.tabIndex > 0 ? routeConfig.tabIndex - 1 : 0;
            }

            logger.info('Permisos OK, estableciendo tab', {
                currentPath,
                originalTabIndex: routeConfig.tabIndex,
                adjustedTabIndex,
                isManager: isManager()
            });

            setActiveTab(adjustedTabIndex);
            return;
        }

        // Retrocompatibilidad: leer de query params
        const tabFromUrl = searchParams.get('tab');
        if (tabFromUrl) {
            const tabIndex = parseInt(tabFromUrl, 10);
            if (!isNaN(tabIndex) && tabIndex >= 0 && tabIndex <= 7) {
                // Validar permisos para tabs accedidos por query params
                if (tabIndex === 1 && !isAdmin()) {
                    // Tab 1 (Estados & Tiempos) solo para ADMIN
                    navigate('/dashboard', { replace: true });
                    setActiveTab(0);
                    return;
                }
                if (tabIndex === 6 && !hasPermission(Permission.GEOFENCES_VIEW)) {
                    // Tab 6 (Geocercas) solo para ADMIN
                    navigate('/dashboard', { replace: true });
                    setActiveTab(0);
                    return;
                }
                setActiveTab(tabIndex);
                return;
            }
        }

        // Default: Panel de Control
        setActiveTab(0);
    }, [location.pathname, searchParams, hasPermission, isAdmin, navigate]);

    // ✅ Mapeo de tab index a ruta amigable
    const getRouteForTab = (tabIndex: number): string => {
        const routes = Object.entries(DASHBOARD_ROUTES);
        const routeEntry = routes.find(([_, config]) => config.tabIndex === tabIndex);
        return routeEntry ? routeEntry[0] : '/dashboard';
    };

    const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
        // Validar permisos antes de cambiar de tab
        const routeConfig = Object.values(DASHBOARD_ROUTES).find(config => config.tabIndex === newValue);
        if (routeConfig) {
            const hasRequiredPermission = routeConfig.permission
                ? hasPermission(routeConfig.permission)
                : false;
            const hasFallbackPermission = routeConfig.fallbackPermission
                ? hasPermission(routeConfig.fallbackPermission)
                : false;

            if (!hasRequiredPermission && !hasFallbackPermission) {
                // Sin permisos: no cambiar de tab
                return;
            }
        }

        setActiveTab(newValue);
        // Navegar a ruta amigable
        const route = getRouteForTab(newValue);
        navigate(route, { replace: true });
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
                    backgroundColor: '#ffffff'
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
                            {!isManager && <Tab label={isMobile ? "Estados" : "Estados & Tiempos"} />}
                            <Tab label={isMobile ? "Puntos" : "Puntos Negros"} />
                            <Tab label="Velocidad" />
                            <Tab label={isMobile ? "Sesiones" : "Sesiones y Recorridos"} />
                            {user?.email === 'ahermoso@rugexport.de' && <Tab label={isMobile ? "Visor" : "Visor Operativo"} />}
                            <Tab label={isMobile ? "Docs" : "Documentación KPIs"} />
                            <Tab label={isMobile ? "Geocercas" : "Geocercas + Rotativo + GPS"} />
                            {/* ✅ OCULTADO TEMPORALMENTE: Informe Diario Operativo */}
                            {/* <Tab label={isMobile ? "Informe" : "Informe Diario Operativo"} /> */}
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

                    {/* Panel 2/3: Puntos Negros */}
                    <TabPanel value={activeTab} index={isManager ? 1 : 2}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Cargando puntos negros..." variant="skeleton" />}>
                            <BlackSpotsTab />
                        </Suspense>
                    </TabPanel>

                    {/* Panel 3/4: Velocidad */}
                    <TabPanel value={activeTab} index={isManager ? 2 : 3}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Cargando análisis de velocidad..." variant="skeleton" />}>
                            <SpeedAnalysisTab />
                        </Suspense>
                    </TabPanel>

                    {/* Panel 4/5: Sesiones y Recorridos (Simple) */}
                    <TabPanel value={activeTab} index={isManager ? 3 : 4}>
                        <SessionsSimpleView />
                    </TabPanel>

                    {/* Panel 5/6: Visor Operativo - SOLO ahermoso@rugexport.de */}
                    {user?.email === 'ahermoso@rugexport.de' && (
                        <TabPanel value={activeTab} index={isManager ? 4 : 5}>
                            <SessionsAndRoutesView onSessionDataChange={() => { }} />
                        </TabPanel>
                    )}

                    {/* Panel 6/7: Documentación KPIs */}
                    <TabPanel value={activeTab} index={user?.email === 'ahermoso@rugexport.de' ? (isManager ? 5 : 6) : (isManager ? 4 : 5)}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Cargando documentación de KPIs..." variant="skeleton" />}>
                            <KPIDocumentationTab />
                        </Suspense>
                    </TabPanel>

                    {/* Panel 7/8: Geocercas + Rotativo + GPS */}
                    <TabPanel value={activeTab} index={user?.email === 'ahermoso@rugexport.de' ? (isManager ? 6 : 7) : (isManager ? 5 : 6)}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Cargando reporte de geocercas..." variant="skeleton" />}>
                            <GeofencesReportTab />
                        </Suspense>
                    </TabPanel>

                    {/* ✅ OCULTADO TEMPORALMENTE: Panel 9: Informe Diario Operativo */}
                    {/* <TabPanel value={activeTab} index={8}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Cargando informe diario..." variant="skeleton" />}>
                            <DailyOperativeReportTab />
                        </Suspense>
                    </TabPanel> */}
                </Box>
            </DashboardErrorBoundary>
        </FilteredPageWrapper>
    );
};

export default UnifiedDashboard;