import {
    BookOpenIcon,
    ChartBarIcon,
    ClockIcon,
    CpuChipIcon,
    DocumentTextIcon,
    ExclamationTriangleIcon,
    KeyIcon,
    MapIcon,
    TruckIcon
} from '@heroicons/react/24/outline';
import React, { useEffect, useMemo, useState } from 'react';
import { getOrganizationId } from '../../config/organization';
import { logger } from '../../utils/logger';
import { useAppMode } from '../../contexts/AppModeContext';
import { useAuth } from '../../hooks/useAuth';
import { useDashboardExport } from '../../hooks/useDashboardExport';
import { useExecutiveDashboardData } from '../../hooks/useExecutiveDashboardData';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import AlertSystemManager from '../alerts/AlertSystemManager';
import DiagnosticPanel from '../DiagnosticPanel';
import OperationalKeysTab from '../operations/OperationalKeysTab';
import DeviceMonitoringPanel from '../panel/DeviceMonitoringPanel';
import { ProcessingTrackingDashboard } from '../processing/ProcessingTrackingDashboard';
import { DashboardReportsTab } from './DashboardReportsTab';
import { SessionsAndRoutesView } from '../sessions/SessionsAndRoutesView';
import SpeedAnalysisTab from '../speed/SpeedAnalysisTab';
import BlackSpotsTab from '../stability/BlackSpotsTab';
import GlobalFiltersBar from '../filters/GlobalFiltersBar';
import type { Session, SessionRoutePayloadState } from '../sessions/sessionsAndRoutesTypes';
import { Button } from '../ui/Button';
import { KPIDocumentationTab } from './KPIDocumentationTab';
import type { StateInterval } from '../../services/kpiService';
import { EstadosTiemposTab } from './tabs/EstadosTiemposTab';
import { formatSelectedVehicleLabel } from './utils/kpiAnalysis';

// Componente principal del dashboard TV Wall
export const NewExecutiveKPIDashboard: React.FC = () => {
    const { user } = useAuth();
    const { anonymize } = useAppMode();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState(0);
    const [selectedSessionData, setSelectedSessionData] = useState<{
        session: Session;
        routeData: SessionRoutePayloadState | null;
    } | null>(null);

    const { filters, updateFilters, vehicles } = useGlobalFilters();
    const vehicleFilterLabel = useMemo(
        () => formatSelectedVehicleLabel(filters.vehicles, vehicles, anonymize),
        [filters.vehicles, vehicles, anonymize]
    );

    const {
        kpisData,
        kpisLoading,
        kpisError,
        heatmapData,
        speedViolations,
        blackSpotsData,
        parksKPIs: _parksKPIs,
        setBlackSpotsData,
        fetchHeatmapData,
        fetchSpeedViolations
    } = useExecutiveDashboardData();

    const {
        handleExportEnhancedPDF: _handleExportEnhancedPDF,
        handleExportRoute,
        isExporting
    } = useDashboardExport({
        activeTab,
        kpisData: kpisData as unknown as Record<string, unknown>,
        heatmapData: heatmapData as unknown as Record<string, unknown>,
        speedViolations: speedViolations as unknown as Record<string, unknown>[],
        blackSpotsData: blackSpotsData as unknown as Record<string, unknown>,
        vehicleFilterLabel,
        selectedSessionData
    });

    // Combinar loading de KPIs con loading local
    const isLoading = loading || kpisLoading;
    const hasError = error || (kpisError ? (kpisError instanceof Error ? kpisError.message : 'Error cargando KPIs') : null);

    // Transformar datos del formato unificado
    const states = useMemo(() => {
        if (!kpisData?.states) return undefined;
        return kpisData.states;
    }, [kpisData]);

    const activity = useMemo(() => {
        if (!kpisData?.activity) return undefined;
        return kpisData.activity;
    }, [kpisData]);

    const stability = useMemo(() => {
        if (!kpisData?.stability) return undefined;
        return kpisData.stability;
    }, [kpisData]);

    const quality = useMemo(() => {
        if (!kpisData?.quality) return undefined;
        return kpisData.quality;
    }, [kpisData]);

    const getStateDuration = useMemo(() => {
        if (!states) return (_key: number) => '0d:00h:00m';

        // ✅ CORRECCIÓN: states.states es un array, no un objeto
        const stateIntervals = states.states || [];
        
        // Verificar qué datos se están recibiendo (debug)
        logger.debug('Panel de Control - Estados recibidos:', {
            states: stateIntervals.map((s: StateInterval) => ({
                key: s.key,
                name: s.name,
                duration_seconds: s.duration_seconds,
                duration_formatted: s.duration_formatted
            })),
            total_time_seconds: states.total_time_seconds,
            total_time_formatted: states.total_time_formatted
        });
        
        return (key: number) => {
            const state = stateIntervals.find((s: StateInterval) => s.key === key);
            if (!state) {
                logger.warn(`Panel de Control - No se encontró estado para clave ${key}`);
                return '0d:00h:00m';
            }

            // Usar duration_formatted que ya viene del backend en formato correcto
            const result = state.duration_formatted || '0d:00h:00m';
            logger.debug(`Panel de Control - Clave ${key} (${state.name}): ${result} (${state.duration_seconds}s)`);
            return result;
        };
    }, [states]);

    const fetchDashboardData = async () => {
        try {
            setLoading(true);
            await new Promise(resolve => setTimeout(resolve, 1000));
            setError(null);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error desconocido');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDashboardData();
    }, []);

    // Cargar datos específicos según la pestaña activa
    useEffect(() => {
        if (activeTab === 1) {
            fetchHeatmapData();
        } else if (activeTab === 2) {
            fetchSpeedViolations();
        }
    }, [activeTab, fetchHeatmapData, fetchSpeedViolations]);

    // Renderizar contenido de Estados & Tiempos
    const renderEstadosTiempos = () => {
        return (
            <>
                <EstadosTiemposTab
                    states={states}
                    activity={activity}
                    stability={stability as Parameters<typeof EstadosTiemposTab>[0]['stability']}
                    quality={quality as Parameters<typeof EstadosTiemposTab>[0]['quality']}
                    getStateDuration={getStateDuration}
                />
                <div className="mt-6">
                    <DeviceMonitoringPanel
                        organizationId={getOrganizationId(user?.organizationId)}
                        onDeviceClick={(_device) => {
                            // Handler opcional
                        }}
                    />
                </div>
            </>
        );
    };

    // Pestañas del dashboard
    const tabs = [
        { label: 'Estados & Tiempos', icon: <ClockIcon className="h-5 w-5" /> },
        { label: 'Puntos Negros', icon: <MapIcon className="h-5 w-5" /> },
        { label: 'Velocidad', icon: <ChartBarIcon className="h-5 w-5" /> },
        { label: 'Claves Operacionales', icon: <KeyIcon className="h-5 w-5" /> },
        { label: 'Visor Operativo', icon: <TruckIcon className="h-5 w-5" /> },
        { label: 'Sistema de Alertas', icon: <ExclamationTriangleIcon className="h-5 w-5" /> },
        { label: 'Tracking de Procesamiento', icon: <CpuChipIcon className="h-5 w-5" /> },
        { label: 'Reportes', icon: <DocumentTextIcon className="h-5 w-5" /> },
        { label: 'Documentación KPIs', icon: <BookOpenIcon className="h-5 w-5" /> }
    ];

    if (isLoading) {
        return (
            <div className="h-full w-full flex items-center justify-center bg-slate-50">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
                    <p className="mt-4 text-slate-600">Cargando dashboard...</p>
                </div>
            </div>
        );
    }

    if (hasError) {
        return (
            <div className="h-full w-full flex items-center justify-center bg-slate-50">
                <div className="text-center">
                    <ExclamationTriangleIcon className="h-12 w-12 text-red-600 mx-auto" />
                    <p className="mt-4 text-red-600">Error: {hasError}</p>
                    <Button
                        onClick={fetchDashboardData}
                        variant="outline"
                        size="sm"
                        className="mt-4"
                    >
                        Reintentar
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="dashboard-layout">
            {/* Filtros globales */}
            <div className="filters-container" style={{
                backgroundColor: 'transparent',
                boxShadow: 'none',
                padding: '12px 20px 0 20px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '16px'
            }}>
                <GlobalFiltersBar />
            </div>

            {/* Pestañas del dashboard con filtros unificados */}
            <div className="tabs-container">
                <div className="flex items-center justify-between bg-white border-b border-slate-200 px-3 py-1 h-full">
                    <div className="flex items-center space-x-4">
                        <div className="flex space-x-1">
                            {tabs.map((tab, index) => (
                                <button
                                    key={index}
                                    onClick={() => setActiveTab(index)}
                                    className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium transition-colors ${activeTab === index
                                        ? 'bg-blue-100 text-blue-700 border border-blue-200'
                                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                                        }`}
                                >
                                    {tab.icon}
                                    {tab.label}
                                </button>
                            ))}
                        </div>

                        {/* Panel de Diagnóstico (solo ADMIN) */}
                        <DiagnosticPanel />
                    </div>

                    {/* Filtros de fecha unificados en la misma fila */}
                    <div className="flex items-center space-x-2">
                        <button
                            onClick={() => {
                                const today = new Date();
                                updateFilters({
                                    dateRange: {
                                        start: today.toISOString().split('T')[0] || '',
                                        end: today.toISOString().split('T')[0] || ''
                                    }
                                });
                            }}
                            className="px-2 py-1 text-xs font-bold rounded border border-amber-300 bg-amber-100 text-amber-700 hover:bg-amber-200 transition-colors"
                        >
                            HOY
                        </button>
                        <button
                            onClick={() => {
                                const today = new Date();
                                const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
                                updateFilters({
                                    dateRange: {
                                        start: weekAgo.toISOString().split('T')[0] || '',
                                        end: today.toISOString().split('T')[0] || ''
                                    }
                                });
                            }}
                            className="px-2 py-1 text-xs font-bold rounded border border-blue-300 bg-blue-100 text-blue-700 hover:bg-blue-200 transition-colors"
                        >
                            ESTA SEMANA
                        </button>
                        <button
                            onClick={() => {
                                const today = new Date();
                                const monthAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
                                updateFilters({
                                    dateRange: {
                                        start: monthAgo.toISOString().split('T')[0] || '',
                                        end: today.toISOString().split('T')[0] || ''
                                    }
                                });
                            }}
                            className="px-2 py-1 text-xs font-bold rounded border border-sky-300 bg-sky-100 text-sky-700 hover:bg-sky-200 transition-colors"
                        >
                            ESTE MES
                        </button>
                        <button
                            onClick={() => {
                                updateFilters({
                                    dateRange: {
                                        start: '',
                                        end: ''
                                    },
                                    vehicles: [],
                                    severity: []
                                });
                            }}
                            className="px-2 py-1 text-xs font-bold rounded border border-green-300 bg-green-100 text-green-700 hover:bg-green-200 transition-colors"
                        >
                            TODO
                        </button>

                        {/* ✅ ELIMINADO: Botón de exportación duplicado - usar el botón PDF de GlobalFiltersBar */}
                        {activeTab === 4 ? (
                            <Button
                                variant="outline"
                                size="sm"
                                className="flex items-center gap-1 text-xs px-2 py-1 ml-2"
                                onClick={handleExportRoute}
                                disabled={isExporting}
                            >
                                <ChartBarIcon className="h-3 w-3" />
                                {isExporting ? 'GENERANDO...' : 'EXPORTAR RECORRIDO'}
                            </Button>
                        ) : null}
                    </div>
                </div>
            </div>

            {/* Contenido del dashboard */}
            <div className="dashboard-content h-[calc(100vh-140px)]">
                {activeTab === 0 && (
                    <div className="h-full w-full bg-white p-2 overflow-auto">
                        {renderEstadosTiempos()}
                    </div>
                )}
                {activeTab === 1 && (
                    <div className="h-full w-full bg-white overflow-auto">
                        <BlackSpotsTab
                            onDataLoaded={(data) => setBlackSpotsData(data)}
                        />
                    </div>
                )}
                {activeTab === 2 && (
                    <div className="h-full w-full bg-white overflow-auto">
                        <SpeedAnalysisTab />
                    </div>
                )}
                {activeTab === 3 && (
                    <div className="h-full w-full bg-white overflow-auto">
                        <OperationalKeysTab
                            organizationId={getOrganizationId(user?.organizationId)}
                            vehicleIds={filters.vehicles && filters.vehicles.length > 0 ? filters.vehicles : undefined}
                            startDate={filters.dateRange?.start}
                            endDate={filters.dateRange?.end}
                        />
                    </div>
                )}
                {activeTab === 4 && (
                    <div className="h-full w-full bg-white overflow-auto">
                        <SessionsAndRoutesView
                            onSessionDataChange={(session, routeData) => {
                                setSelectedSessionData({ session, routeData });
                            }}
                        />
                    </div>
                )}
                {activeTab === 5 && (
                    <div className="h-full w-full bg-white p-4">
                        <h3 className="text-lg font-semibold text-slate-800 mb-4">Sistema de Alertas</h3>
                        <AlertSystemManager />
                    </div>
                )}
                {activeTab === 6 && (
                    <div className="h-full w-full bg-white overflow-auto">
                        <div className="p-4">
                            <h3 className="text-lg font-semibold text-slate-800 mb-4">Tracking de Procesamiento de Archivos</h3>
                            <ProcessingTrackingDashboard
                                autoRefresh={true}
                                refreshInterval={30000}
                            />
                        </div>
                    </div>
                )}
                {activeTab === 7 && (
                    <div className="h-full w-full bg-white overflow-auto">
                        <DashboardReportsTab />
                    </div>
                )}
                {activeTab === 8 && (
                    <div className="h-full w-full bg-white overflow-auto">
                        <KPIDocumentationTab />
                    </div>
                )}
            </div>
        </div>
    );
};

export default NewExecutiveKPIDashboard;
