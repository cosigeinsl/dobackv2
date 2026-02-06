import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { logger } from '../utils/logger';
import { useEmergencyDashboard } from './useEmergencyDashboard';

interface OptimizedDashboardState {
    // Estados de carga
    isInitializing: boolean;
    isReady: boolean;

    // Datos del dashboard
    stats: any;
    emergencyStats: any;
    vehicles: any[];

    // Estados de error
    errors: {
        stats?: string | null;
        emergency?: string | null;
    };

    // Funciones de control
    refreshData: () => Promise<void>;
    forceRefresh: () => Promise<void>;
}

interface DashboardConfig {
    enableAutoRefresh?: boolean;
    refreshInterval?: number;
    enableOptimisticUpdates?: boolean;
    maxRetries?: number;
}

const DEFAULT_CONFIG: Required<DashboardConfig> = {
    enableAutoRefresh: true,
    refreshInterval: 30000, // 30 segundos
    enableOptimisticUpdates: true,
    maxRetries: 3
};

/**
 * Hook optimizado para el dashboard que maneja:
 * - Carga inicial inteligente
 * - Memoización de datos
 * - Gestión de errores
 * - Auto-refresh configurable
 * - Estados de carga optimizados
 */
export const useOptimizedDashboard = (config: DashboardConfig = {}): OptimizedDashboardState => {
    const finalConfig = { ...DEFAULT_CONFIG, ...config };
    const { isAuthenticated } = useAuth();

    // Estados locales
    const [isInitializing, setIsInitializing] = useState(true);
    const [isReady, setIsReady] = useState(false);
    const [errors, setErrors] = useState<{ stats?: string | null; emergency?: string | null }>({});
    const [retryCount, setRetryCount] = useState(0);

    // Referencias para control de timers y abort controllers
    const refreshTimerRef = useRef<NodeJS.Timeout | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);
    const lastRefreshRef = useRef<number>(0);
    // Evitar múltiples inits por React Strict Mode (double-mount): solo una ejecución de loadDashboardData por montaje
    const initialLoadDoneRef = useRef(false);

    // Una sola fuente: useEmergencyDashboard pide /api/dashboard/vehicles + /api/dashboard/stats (evita doble llamada a stats)
    const {
        vehicles,
        emergencyVehicles,
        availableVehicles,
        stats: dashboardStats,
        loading: emergencyLoading,
        error: emergencyError,
        loadDashboardData
    } = useEmergencyDashboard();

    // stats y emergencyStats comparten la misma respuesta de /api/dashboard/stats (totalVehicles, activeVehicles, totalAlerts, activeAlerts)
    const combinedData = useMemo(() => {
        const stats = dashboardStats && typeof dashboardStats === 'object'
            ? {
                totalVehicles: (dashboardStats as any).totalVehicles ?? 0,
                activeVehicles: (dashboardStats as any).activeVehicles ?? 0,
                totalAlerts: (dashboardStats as any).totalAlerts ?? 0,
                activeAlerts: (dashboardStats as any).activeAlerts ?? 0
            }
            : { totalVehicles: 0, activeVehicles: 0, totalAlerts: 0, activeAlerts: 0 };
        return {
            stats,
            emergencyStats: dashboardStats || {
                total: 0,
                available: 0,
                onEmergency: 0,
                maintenance: 0,
                offline: 0
            },
            vehicles: vehicles || []
        };
    }, [dashboardStats, vehicles]);

    // Función para limpiar timers y abort controllers
    const cleanup = useCallback(() => {
        if (refreshTimerRef.current) {
            clearTimeout(refreshTimerRef.current);
            refreshTimerRef.current = null;
        }
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
            abortControllerRef.current = null;
        }
    }, []);

    // Función para refrescar datos
    const refreshData = useCallback(async (force = false) => {
        // Evitar múltiples refrescos simultáneos
        const now = Date.now();
        if (!force && now - lastRefreshRef.current < 5000) {
            logger.debug('Refresh cancelado por cooldown');
            return;
        }

        lastRefreshRef.current = now;

        try {
            // Cancelar petición anterior si existe
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }

            // Crear nuevo AbortController
            abortControllerRef.current = new AbortController();

            logger.info('Iniciando refresh de datos del dashboard', { force });

            // Cargar datos de emergencia (que también refresca stats)
            await loadDashboardData();

            // Resetear errores en caso de éxito
            setErrors({});
            setRetryCount(0);

            logger.info('Refresh de datos completado exitosamente');

        } catch (error: any) {
            // No mostrar error si fue cancelado
            if (error?.name === 'AbortError' || error?.code === 'ERR_CANCELED') {
                logger.debug('Refresh cancelado');
                return;
            }

            logger.error('Error en refresh de datos:', error);

            // Actualizar errores (stats y emergency comparten la misma fuente)
            setErrors(prev => ({
                ...prev,
                stats: emergencyError || null,
                emergency: emergencyError || null
            }));

            // Incrementar contador de reintentos
            setRetryCount(prev => prev + 1);
        }
    }, [loadDashboardData, emergencyError]);

    // Función para forzar refresh
    const forceRefresh = useCallback(async () => {
        await refreshData(true);
    }, [refreshData]);

    // Inicialización del dashboard (una sola ejecución de loadDashboardData por montaje; evita duplicados por Strict Mode)
    useEffect(() => {
        if (!isAuthenticated) {
            setIsInitializing(false);
            setIsReady(false);
            return;
        }

        if (initialLoadDoneRef.current) {
            // Segundo montaje (ej. React Strict Mode): no volver a pedir datos, solo marcar listo
            setIsInitializing(false);
            setIsReady(true);
            return;
        }
        initialLoadDoneRef.current = true;

        const initializeDashboard = async () => {
            setIsInitializing(true);
            setErrors({});

            try {
                // ✅ CORRECCIÓN: Llamar directamente a loadDashboardData en lugar de refreshData
                // para evitar dependencia circular
                await loadDashboardData();
                setIsReady(true);
                logger.info('Dashboard inicializado exitosamente');
            } catch (error) {
                logger.error('Error inicializando dashboard:', error);
                setIsReady(false);
                initialLoadDoneRef.current = false; // permitir reintento en siguiente mount
            } finally {
                setIsInitializing(false);
            }
        };

        initializeDashboard();
        // ✅ CORRECCIÓN: Solo ejecutar cuando cambie isAuthenticated o loadDashboardData
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAuthenticated, loadDashboardData]);

    // Auto-refresh configurable
    useEffect(() => {
        // ✅ CORRECCIÓN: Deshabilitar auto-refresh si está deshabilitado en config
        if (!finalConfig.enableAutoRefresh || !isReady) {
            cleanup();
            return;
        }

        const scheduleNextRefresh = () => {
            cleanup();
            refreshTimerRef.current = setTimeout(async () => {
                try {
                    await loadDashboardData();
                    scheduleNextRefresh();
                } catch (error) {
                    logger.error('Error en auto-refresh:', error);
                    // No programar siguiente refresh en caso de error
                }
            }, finalConfig.refreshInterval);
        };

        logger.info('📅 Programando auto-refresh del dashboard', { 
            interval: finalConfig.refreshInterval,
            enabled: finalConfig.enableAutoRefresh 
        });
        scheduleNextRefresh();

        return cleanup;
        // ✅ CORRECCIÓN: Solo depender de configuración y loadDashboardData, no de refreshData
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [finalConfig.enableAutoRefresh, finalConfig.refreshInterval, isReady, loadDashboardData]);

    // Limpieza al desmontar
    useEffect(() => {
        return cleanup;
    }, [cleanup]);

    // Memoizar estado del dashboard
    const dashboardState = useMemo<OptimizedDashboardState>(() => ({
        isInitializing,
        isReady,
        stats: combinedData.stats,
        emergencyStats: combinedData.emergencyStats,
        vehicles: combinedData.vehicles,
        errors,
        refreshData: () => refreshData(false),
        forceRefresh
    }), [
        isInitializing,
        isReady,
        combinedData,
        errors,
        refreshData,
        forceRefresh
    ]);

    return dashboardState;
};

/**
 * Hook para datos de emergencia optimizados
 */
export const useOptimizedEmergencyData = () => {
    const { emergencyStats, vehicles } = useOptimizedDashboard();

    return useMemo(() => ({
        emergencyStatus: {
            total: emergencyStats?.total || 0,
            available: emergencyStats?.available || 0,
            onEmergency: emergencyStats?.onEmergency || 0,
            maintenance: emergencyStats?.maintenance || 0,
            offline: emergencyStats?.offline || 0
        },
        vehicles: vehicles || [],
        hasData: vehicles.length > 0
    }), [emergencyStats, vehicles]);
};

/**
 * Hook para estadísticas del sistema optimizadas
 */
export const useOptimizedSystemStats = () => {
    const { stats } = useOptimizedDashboard();

    return useMemo(() => ({
        totalVehicles: stats?.totalVehicles || 0,
        activeVehicles: stats?.activeVehicles || 0,
        totalAlerts: stats?.totalAlerts || 0,
        activeAlerts: stats?.activeAlerts || 0,
        hasData: (stats?.totalVehicles || 0) > 0
    }), [stats]);
};
