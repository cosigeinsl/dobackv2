import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import React, { Suspense, lazy, useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { DashboardErrorBoundary } from '../components/Dashboard/DashboardErrorBoundary';
import FilteredPageWrapper from '../components/filters/FilteredPageWrapper';
import { OptimizedLoadingSpinner } from '../components/ui/OptimizedLoadingSpinner';
import { useAuth } from '../contexts/AuthContext';
import { useVisorOperativo } from '../contexts/VisorOperativoContext';
import { useOptimizedDashboard } from '../hooks/useOptimizedDashboard';
import { usePermissions } from '../hooks/usePermissions';
import { Permission } from '../types/permissions';
import { logger } from '../utils/logger';

// Lazy loading para componentes pesados
const EstadosYTiemposTab = lazy(() => import('../components/Dashboard/EstadosYTiemposTab'));
const BlackSpotsTab = lazy(() => import('../components/stability/BlackSpotsTab'));
const SpeedAnalysisTab = lazy(() => import('../components/speed/SpeedAnalysisTab'));
const KPIsTab = lazy(() => import('../components/Dashboard/ExecutiveDashboard/tabs/KPIsTab'));
const _GeofencesReportTab = lazy(() =>
    import('../components/Dashboard/ExecutiveDashboard/tabs/GeofencesReportTab')
        .then(module => ({ default: module.GeofencesReportTab }))
);
const _KPIDocumentationTab = lazy(() =>
    import('../components/kpi/KPIDocumentationTab').then(module => ({ default: module.KPIDocumentationTab }))
);
const TrendsTab = lazy(() => import('../components/Dashboard/TrendsTab'));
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
    '/dashboard/tendencias': { tabIndex: 6, permission: Permission.DASHBOARD_VIEW_MANAGER },
} as const;

interface TabPanelProps {
    children?: React.ReactNode;
    index: number;
    value: number;
}

// Contenedor consistente para todas las pestañas del Panel de Control (misma interfaz)
const TAB_PANEL_CONTAINER_CLASS = 'w-full min-h-0 bg-slate-50 p-0 m-0';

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
            {value === index && (
                <div className={TAB_PANEL_CONTAINER_CLASS} style={{ width: '100%' }}>
                    {children}
                </div>
            )}
        </div>
    );
}

const UnifiedDashboard: React.FC = () => {
    const theme = useTheme();
    const _isMobile = useMediaQuery(theme.breakpoints.down('md'));
    const { user: _user, isAuthenticated } = useAuth();
    const { isAdmin, isManager, hasPermission } = usePermissions();
    const location = useLocation();
    const navigate = useNavigate();
    const [searchParams, _setSearchParams] = useSearchParams();

    const [activeTab, setActiveTab] = useState(0);
    const { setIsVisorOperativoTab } = useVisorOperativo();
    // ✅ Índice del tab Visor Operativo (solo existe para ADMIN)
    const visorOperativoTabIndex = isManager() ? 4 : 5;
    // ✅ CORRECCIÓN: Ocultar filtros del FilteredPageWrapper en Visor Operativo tanto para ADMIN (index 4) como para MANAGER (index 3)
    const visorOperativoIndex = isManager() ? 3 : 4;
    const shouldShowFilters = activeTab !== visorOperativoIndex;

    // Sincronizar contexto para mostrar botón Vista Básica/Avanzada en la barra de filtros
    useEffect(() => {
        setIsVisorOperativoTab(isAdmin() && activeTab === visorOperativoTabIndex);
    }, [activeTab, isAdmin, visorOperativoTabIndex, setIsVisorOperativoTab]);

    // Usar hooks optimizados - SIN AUTO REFRESH. Datos del Panel (tab 0) los carga KPIsTab vía useKPIsData (una sola fuente).
    const {
        isInitializing,
        isReady
    } = useOptimizedDashboard({
        enableAutoRefresh: false,
        refreshInterval: 0,
        enableOptimisticUpdates: false
    });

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
            const hasFallbackPermission = (() => {
                const fp = 'fallbackPermission' in routeConfig ? (routeConfig as { fallbackPermission?: Permission }).fallbackPermission : undefined;
                return fp ? hasPermission(fp) : false;
            })();

            logger.info('Verificando permisos para ruta', {
                currentPath,
                tabIndex: routeConfig.tabIndex,
                hasRequiredPermission,
                hasFallbackPermission,
                permission: routeConfig.permission,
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

                // Para managers: display index = tabIndex - 1 (salvo 0). Tendencias (tabIndex 6) → display 5.
                adjustedTabIndex = (routeConfig.tabIndex > 0 ? routeConfig.tabIndex - 1 : 0) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
            }

            logger.info('Permisos OK, estableciendo tab', {
                currentPath,
                originalTabIndex: routeConfig.tabIndex,
                adjustedTabIndex,
                isManager: isManager()
            });

            setActiveTab(adjustedTabIndex as 0 | 1 | 2 | 3 | 4 | 5 | 6);
            return;
        }

        // Retrocompatibilidad: leer de query params
        const tabFromUrl = searchParams.get('tab');
        if (tabFromUrl) {
            const tabIndex = parseInt(tabFromUrl, 10);
            if (!isNaN(tabIndex) && tabIndex >= 0 && tabIndex <= 7) {
                const validTabIndex = tabIndex as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
                // Validar permisos para tabs accedidos por query params
                if (tabIndex === 1 && !isAdmin()) {
                    // Tab 1 (Estados & Tiempos) solo para ADMIN
                    navigate('/dashboard', { replace: true });
                    setActiveTab(0);
                    return;
                }
                if (tabIndex === 6 && !hasPermission(Permission.DASHBOARD_VIEW_MANAGER)) {
                    // Tab 6 (Tendencias) requiere permiso dashboard
                    navigate('/dashboard', { replace: true });
                    setActiveTab(0);
                    return;
                }
                setActiveTab(validTabIndex);
                return;
            }
        }

        // Default: Panel de Control
        setActiveTab(0);
    }, [location.pathname, searchParams, hasPermission, isAdmin, isManager, navigate]);

    // ✅ Mapeo de display tab index a ruta amigable (ADMIN: display = tabIndex; MANAGER: display 5 → tabIndex 6)
    const getRouteForTab = (displayTabIndex: number): string => {
        const routes = Object.entries(DASHBOARD_ROUTES);
        const canonicalIndex = isManager() ? (displayTabIndex === 0 ? 0 : displayTabIndex + 1) : displayTabIndex;
        const routeEntry = routes.find(([_, config]) => config.tabIndex === canonicalIndex);
        return routeEntry ? routeEntry[0] : '/dashboard';
    };

    const _handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
        // Validar permisos antes de cambiar de tab
        const routeConfig = Object.values(DASHBOARD_ROUTES).find(config => config.tabIndex === newValue);
        if (routeConfig) {
            const hasRequiredPermission = routeConfig.permission
                ? hasPermission(routeConfig.permission)
                : false;
            const hasFallbackPermission = (() => {
                const fp = 'fallbackPermission' in routeConfig ? (routeConfig as { fallbackPermission?: Permission }).fallbackPermission : undefined;
                return fp ? hasPermission(fp) : false;
            })();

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
                message="Inicializando panel de control"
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
                message="Preparando datos del panel"
                variant="skeleton"
            />
        );
    }

    // ✅ TODOS los usuarios (ADMIN y MANAGER) ven el dashboard con pestañas. Errores de KPIs se muestran en KPIsTab.
    return (
        <FilteredPageWrapper showFilters={shouldShowFilters}>
            <DashboardErrorBoundary>
                <div className="w-full min-h-0 bg-slate-50 pt-0 px-0 pb-0 m-0">
                    {/* ✅ Pestañas eliminadas: la navegación principal ya gestiona las secciones.
                         Las TabPanel siguen funcionando por rutas (DASHBOARD_ROUTES). */}

                    {/* Panel 1: Panel de Control (interfaz tipo Grafana) */}
                    <TabPanel value={activeTab} index={0}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Preparando KPIs e indicadores" variant="skeleton" />}>
                            <KPIsTab />
                        </Suspense>
                    </TabPanel>

                    {/* Panel 2: Estados & Tiempos (gráficos) - SOLO ADMIN */}
                    {!isManager() && (
                        <TabPanel value={activeTab} index={1}>
                            <Suspense fallback={<OptimizedLoadingSpinner message="Preparando estados y tiempos" variant="skeleton" />}>
                                <EstadosYTiemposTab />
                            </Suspense>
                        </TabPanel>
                    )}

                    {/* Panel 2/3: Puntos Negros */}
                    <TabPanel value={activeTab} index={isManager() ? 1 : 2}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Preparando análisis de puntos negros" variant="skeleton" />}>
                            <BlackSpotsTab />
                        </Suspense>
                    </TabPanel>

                    {/* Panel 3/4: Velocidad */}
                    <TabPanel value={activeTab} index={isManager() ? 2 : 3}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Preparando análisis de velocidad" variant="skeleton" />}>
                            <SpeedAnalysisTab />
                        </Suspense>
                    </TabPanel>

                    {/* Panel 4/5: Sesiones y Recorridos (Simple) */}
                    <TabPanel value={activeTab} index={isManager() ? 3 : 4}>
                        <SessionsSimpleView />
                    </TabPanel>

                    {/* Panel 5/6: Visor Operativo - SOLO ADMIN */}
                    {isAdmin() && (
                        <TabPanel value={activeTab} index={isManager() ? 4 : 5}>
                            <SessionsAndRoutesView onSessionDataChange={() => { /* noop */ }} />
                        </TabPanel>
                    )}

                    {/* Panel 6/5: Tendencias KPIs (M4-2) — datos reales desde /api/trends/kpis */}
                    <TabPanel value={activeTab} index={isManager() ? 5 : 6}>
                        <Suspense fallback={<OptimizedLoadingSpinner message="Preparando tendencias de KPIs" variant="skeleton" />}>
                            <TrendsTab />
                        </Suspense>
                    </TabPanel>
                </div>
            </DashboardErrorBoundary>
        </FilteredPageWrapper>
    );
};

export default UnifiedDashboard;