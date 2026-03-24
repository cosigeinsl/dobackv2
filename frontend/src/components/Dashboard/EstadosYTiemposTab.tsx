/**
 * EstadosYTiemposTab - Dashboard de Estados Operacionales para Bomberos
 * 
 * Muestra gráficas y tablas de estados operacionales (claves 0-5):
 * - Gráfico de pastel: Distribución por estado
 * - Gráfico de barras: Evolución temporal
 * - Tabla: Resumen de estados con tiempos y porcentajes
 * 
 * Layout modular sin scroll obligatorio (reglas DobackSoft V3)
 * 
 * @version 2.1
 * @date 2025-11-05
 */

import {
    DocumentArrowDownIcon
} from '@heroicons/react/24/outline';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import Grid from '@mui/material/Grid';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import React, { useCallback, useEffect, useState } from 'react';
import type { TooltipItem } from 'chart.js';
import { Bar, Pie } from 'react-chartjs-2';
import { toast } from 'react-hot-toast';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Legend,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from 'recharts';
import { useAppMode } from '../../contexts/AppModeContext';
import { useAuth } from '../../contexts/AuthContext';
import { usePDFExportContext } from '../../contexts/PDFExportContext';
import { usePDFExportOptions } from '../../contexts/PDFExportOptionsContext';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { usePDFExport } from '../../hooks/usePDFExport';
import { apiService } from '../../services/api';
import {
    ChartData,
    EnhancedKPIData,
    EnhancedTabExportData,
    EnhancedTableData,
    PDFSection
} from '../../services/enhancedPDFExportService';
import { formatDuration, formatPercentage } from '../../utils/formatters';
import { logger } from '../../utils/logger';
import SelectedFiltersBar from '../filters/SelectedFiltersBar';
import { formatSelectedVehicleLabel } from '../kpi/utils/kpiAnalysis';
import OperationalKeysTab from '../operations/OperationalKeysTab';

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
            id={`estados-tabpanel-${index}`}
            aria-labelledby={`estados-tab-${index}`}
            {...other}
        >
            {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
        </div>
    );
}

interface EstadosData {
    summary: {
        totalSessions: number;
        totalDuration: number;
        byState: {
            [key: string]: {
                count: number;
                duration: number;
                percentage: number;
            };
        };
    };
    events: unknown[];
    timeDistribution: {
        date: string;
        parque: number;
        taller: number;
        emergencia: number;
        incendio: number;
        regreso: number;
    }[];
}

/** Query params para `/api/operational-keys/estados-summary`. */
interface EstadosSummaryRequestParams {
    organizationId?: string;
    from?: string;
    to?: string;
    'vehicleIds[]'?: string[];
    unified?: string;
}

const EstadosYTiemposTab: React.FC = () => {
    const theme = useTheme();
    const { user } = useAuth();
    const { anonymize } = useAppMode();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [data, setData] = useState<EstadosData | null>(null);
    const [activeTab, setActiveTab] = useState(0);

    // Hook para filtros globales
    const { filters, updateTrigger, vehicles, selectedFireStation } = useGlobalFilters();

    // Hook para exportación PDF (captureElementEnhanced desde contexto para evitar ReferenceError global)
    const { exportEnhancedTabToPDF, isExporting } = usePDFExport();

    // Hook para opciones de exportación (el hook ya tiene fallback si no está disponible)
    const { getOptions } = usePDFExportOptions();

    const { registerExportFunction, unregisterExportFunction, setIsExporting: setContextExporting, captureElementEnhanced } = usePDFExportContext();

    // Función para obtener datos con filtros
    const fetchEstadosData = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);

            // Construir parámetros con filtros
            const params: EstadosSummaryRequestParams = {
                organizationId: user?.organizationId ?? undefined
            };

            // Agregar filtro de fechas
            if (filters.dateRange?.start) {
                params.from = filters.dateRange.start;
            }
            if (filters.dateRange?.end) {
                params.to = filters.dateRange.end;
            }

            // Agregar filtro de vehículos
            // Si hay vehículos seleccionados explícitamente, usar esos
            // Si no hay vehículos seleccionados pero sí hay un parque, usar los vehículos del parque
            let vehicleIdsToUse: string[] | undefined;
            if (filters.vehicles && filters.vehicles.length > 0) {
                vehicleIdsToUse = filters.vehicles.filter((id): id is string => Boolean(id));
            } else if (selectedFireStation && vehicles.length > 0) {
                // Si hay un parque seleccionado pero no vehículos explícitos, usar los vehículos filtrados del parque
                vehicleIdsToUse = vehicles
                    .map((v) => v.id)
                    .filter((id): id is string => typeof id === 'string' && id.length > 0);
            }

            if (vehicleIdsToUse && vehicleIdsToUse.length > 0) {
                params['vehicleIds[]'] = vehicleIdsToUse;
            }

            // ✅ UNIFICACIÓN: Usar servicio unificado para garantizar consistencia con KPIs
            params.unified = 'true';

            logger.info('📊 Cargando estados y tiempos con filtros:', {
                ...params,
                selectedFireStation,
                vehiclesCount: vehicles.length,
                filtersVehiclesCount: filters.vehicles?.length || 0
            });

            const response = await apiService.get('/api/operational-keys/estados-summary', {
                params
            });

            if (response.success) {
                setData(response.data as EstadosData);
                logger.info('✅ Datos de estados y tiempos cargados correctamente');
            } else {
                throw new Error(response.error || 'Error cargando datos');
            }
        } catch (err) {
            logger.error('Error cargando estados y tiempos:', err);
            setError(err instanceof Error ? err.message : 'Error desconocido');
        } finally {
            setLoading(false);
        }
    }, [user?.organizationId, filters.dateRange?.start, filters.dateRange?.end, filters.vehicles, selectedFireStation, vehicles]);

    // Recargar datos cuando cambien los filtros o el usuario
    useEffect(() => {
        fetchEstadosData();
    }, [fetchEstadosData, updateTrigger]);

    const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
        setActiveTab(newValue);
    };

    // Preparar datos para gráfico de pastel con colores correctos por estado (safe cuando !data)
    const stateColorMap: { [key: string]: { bg: string; border: string } } = {
        'PARQUE': { bg: `${theme.palette.info.main}CC`, border: theme.palette.info.main },
        'TALLER': { bg: `${theme.palette.warning.main}CC`, border: theme.palette.warning.main },
        'EMERGENCIA': { bg: `${theme.palette.error.main}CC`, border: theme.palette.error.main },
        'INCENDIO': { bg: `${theme.palette.warning.dark}CC`, border: theme.palette.warning.dark },
        'REGRESO': { bg: `${theme.palette.success.main}CC`, border: theme.palette.success.main },
        'SIN_DATOS': { bg: `${theme.palette.grey?.[400] || '#9E9E9E'}CC`, border: theme.palette.grey?.[400] || '#9E9E9E' },
        'OTRO': { bg: `${theme.palette.grey?.[500] || '#757575'}CC`, border: theme.palette.grey?.[500] || '#757575' }
    };

    const stateNames: { [key: string]: string } = {
        'PARQUE': 'Clave 1 (Parque)',
        'TALLER': 'Clave 0 (Taller)',
        'EMERGENCIA': 'Clave 2 (Emergencia)',
        'INCENDIO': 'Clave 3: Emergencia Detenida',
        'REGRESO': 'Clave 5 (Fuera Parque sin Rotativo)',
        'SIN_DATOS': 'Sin Datos',
        'OTRO': 'Otro'
    };

    // Ordenar estados por clave lógica (Clave 0, 1, 2, 3, 5)
    const orderedStates = ['TALLER', 'PARQUE', 'EMERGENCIA', 'INCENDIO', 'REGRESO', 'SIN_DATOS', 'OTRO'];
    const statesInData = Object.keys(data?.summary?.byState ?? {}).sort((a, b) => {
        const indexA = orderedStates.indexOf(a);
        const indexB = orderedStates.indexOf(b);
        if (indexA === -1 && indexB === -1) return a.localeCompare(b);
        if (indexA === -1) return 1;
        if (indexB === -1) return -1;
        return indexA - indexB;
    });

    const pieChartData = statesInData.map(state => ({
        name: stateNames[state] || state,
        value: data?.summary?.byState?.[state]?.percentage || 0,
        duration: data?.summary?.byState?.[state]?.duration || 0,
        color: stateColorMap[state]?.bg || `${theme.palette.grey?.[400] || '#9E9E9E'}CC`
    }));

    // Preparar datos para gráfico de barras (distribución temporal)
    // Validar que timeDistribution exista y tenga datos
    const hasTimeDistribution = data?.timeDistribution && Array.isArray(data.timeDistribution) && data.timeDistribution.length > 0;

    const barChartData = hasTimeDistribution && data?.timeDistribution
        ? data.timeDistribution.map(d => {
            // Formatear fecha para mostrar solo día/mes
            try {
                const date = new Date(d.date);
                return {
                    name: date.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' }),
                    Parque: d.parque || 0,
                    Taller: d.taller || 0,
                    Emergencia: d.emergencia || 0,
                    Incendio: d.incendio || 0,
                    'Fuera Parque sin Rotativo': d.regreso || 0
                };
            } catch {
                return { name: d.date };
            }
        })
        : [];

    const _barOptions = {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
            x: {
                stacked: true,
                title: {
                    display: true,
                    text: 'Fecha'
                }
            },
            y: {
                stacked: true,
                title: {
                    display: true,
                    text: 'Horas'
                },
                ticks: {
                    callback: function (tickValue: string | number) {
                        return `${tickValue} h`;
                    }
                }
            }
        },
        plugins: {
            legend: {
                position: 'top' as const,
            },
            tooltip: {
                callbacks: {
                    label: function (this: unknown, context: TooltipItem<'bar'>) {
                        const y = context.parsed.y;
                        const n = typeof y === 'number' ? y : Number(y);
                        return `${context.dataset.label}: ${Number.isFinite(n) ? n.toFixed(2) : '0'} horas`;
                    }
                }
            }
        }
    };

    const _pieOptions = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                position: 'right' as const,
            },
            tooltip: {
                callbacks: {
                    label: function (this: unknown, context: TooltipItem<'pie'>) {
                        const label = context.label || '';
                        const raw = context.parsed;
                        const value = typeof raw === 'number' ? raw : 0;
                        const stateData = Object.values(data?.summary?.byState ?? {})[context.dataIndex];
                        const hours = stateData ? (stateData.duration / 3600).toFixed(2) : '0';
                        return `${label}: ${value.toFixed(2)}% (${hours}h)`;
                    }
                }
            }
        }
    };

    // Calcular métricas específicas para bomberos desde los datos disponibles
    const emergenciasState = data?.summary?.byState?.['EMERGENCIA'];
    const numEmergencias = emergenciasState?.count || 0;

    // Calcular tiempo promedio de incidencia (en segundos) desde emergencias
    const tiempoTotalEmergencias = emergenciasState?.duration || 0;
    const tiempoPromedioIncidencia = numEmergencias > 0
        ? tiempoTotalEmergencias / numEmergencias
        : 0;

    const defaultExportOptions = {
        includeKPIs: true,
        includeCharts: true,
        includeMaps: true,
        includeEvents: true,
        includeTables: true,
        includeAllEvents: true,
        includeOperationalKeys: true
    };

    // Función para construir datos de exportación mejorada (opciones pasadas al llamar para evitar closure obsoleta)
    const buildEstadosTiemposExportData = useCallback(async (optionsOverride?: typeof defaultExportOptions): Promise<EnhancedTabExportData> => {
        const options = optionsOverride ?? defaultExportOptions;
        if (!data) {
            return {
                tabName: 'Estados y Tiempos',
                tabIndex: 0,
                subtitle: '',
                description: 'Sin datos',
                kpis: [],
                sections: [],
                tables: [],
                charts: []
            };
        }

        // ✅ FASE 4 - PUNTO 8: Usar formateadores globales (eliminadas funciones locales duplicadas)
        // KPIs principales
        const kpis: EnhancedKPIData[] = [
            {
                title: 'Emergencias Atendidas',
                value: numEmergencias,
                category: numEmergencias > 0 ? 'danger' : 'success',
                description: `Total de emergencias atendidas. Tiempo total acumulado: ${formatDuration(tiempoTotalEmergencias)}`,
                icon: '🔥',
                subtitle: `${formatDuration(tiempoTotalEmergencias)} total`
            },
            {
                title: 'Tiempo Promedio por Emergencia',
                value: numEmergencias > 0 ? formatDuration(tiempoPromedioIncidencia) : '00:00:00',
                category: 'warning',
                description: `Tiempo promedio que se tarda en atender cada emergencia. Calculado desde ${numEmergencias} emergencia(s).`,
                icon: '⏱️',
                subtitle: `Promedio de ${numEmergencias} emergencia(s)`
            },
            {
                title: 'Total de Sesiones',
                value: data?.summary?.totalSessions || 0,
                category: 'info',
                description: 'Número total de sesiones operativas registradas en el período seleccionado.',
                icon: '📊',
                subtitle: `${formatDuration(data?.summary?.totalDuration || 0)} total`
            },
            {
                title: 'Duración Total',
                value: formatDuration(data?.summary?.totalDuration || 0),
                category: 'info',
                description: 'Tiempo total acumulado de todas las sesiones operativas.',
                icon: '🕐',
                subtitle: `${data?.summary?.totalSessions || 0} sesión(es)`
            }
        ];

        // Tabla de distribución por estado (TODOS los estados)
        const stateRows = statesInData.map(state => {
            const stats = data?.summary?.byState?.[state];
            if (!stats) return null;
            return [
                stateNames[state] || state,
                formatDuration(stats.duration),
                formatPercentage(stats.percentage, { decimals: 1 }),
                stats.count.toString()
            ];
        }).filter(row => row !== null) as string[][];

        const tables: EnhancedTableData[] = [];

        if (stateRows.length > 0) {
            tables.push({
                title: 'Distribución Completa por Estado',
                subtitle: 'Todos los estados operacionales registrados',
                headers: ['Estado', 'Duración Total', '% del Tiempo', 'Número de Eventos'],
                rows: stateRows, // Siempre incluir todos los estados
                columnWidths: [35, 25, 20, 20]
            });
        }

        // Tabla de distribución temporal (si hay datos)
        if (hasTimeDistribution && data?.timeDistribution && options.includeCharts !== false) {
            const timeDistributionRows = data.timeDistribution.map(d => {
                const date = new Date(d.date);
                const dateStr = date.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
                return [
                    dateStr,
                    d.parque ? formatDuration(d.parque * 3600) : '00:00:00',
                    d.taller ? formatDuration(d.taller * 3600) : '00:00:00',
                    d.emergencia ? formatDuration(d.emergencia * 3600) : '00:00:00',
                    d.incendio ? formatDuration(d.incendio * 3600) : '00:00:00',
                    d.regreso ? formatDuration(d.regreso * 3600) : '00:00:00'
                ];
            });

            tables.push({
                title: 'Evolución Temporal de Estados',
                subtitle: 'Distribución diaria de tiempos por estado',
                headers: ['Fecha', 'Parque', 'Taller', 'Emergencia', 'Incendio', 'Fuera Parque'],
                rows: timeDistributionRows,
                columnWidths: [20, 16, 16, 16, 16, 16]
            });
        }

        // Incluir gráficas si la opción no está desactivada (por defecto sí)
        const charts: ChartData[] = [];
        if (options.includeCharts !== false && typeof captureElementEnhanced === 'function') {
            try {
                // Capturar gráfica de pastel
                const pieChartImage = await captureElementEnhanced('estados-pie-chart-canvas', 2);
                if (pieChartImage) {
                    charts.push({
                        type: 'pie',
                        title: 'Distribución por Estado',
                        subtitle: 'Porcentaje de tiempo en cada estado operacional',
                        image: pieChartImage,
                        data: []
                    });
                }

                // Capturar gráfica de barras
                const barChartImage = await captureElementEnhanced('estados-bar-chart-canvas', 2);
                if (barChartImage) {
                    charts.push({
                        type: 'bar',
                        title: 'Evolución Temporal',
                        subtitle: 'Distribución temporal de estados por día',
                        image: barChartImage,
                        data: []
                    });
                }
            } catch (error) {
                logger.warn('Error capturando gráficas para PDF', { error });
            }
        }

        // Secciones de análisis
        const sections: PDFSection[] = [
            {
                title: 'Resumen Ejecutivo',
                type: 'analysis',
                content: `El sistema registró ${data?.summary?.totalSessions || 0} sesiones operativas con una duración total de ${formatDuration(data?.summary?.totalDuration || 0)}. Se atendieron ${numEmergencias} emergencias con un tiempo promedio de ${formatDuration(tiempoPromedioIncidencia)} por incidencia.`
            },
            {
                title: 'Distribución de Estados',
                type: 'list',
                content: statesInData.map(state => {
                    const stats = data?.summary?.byState?.[state];
                    if (!stats) return '';
                    return `${stateNames[state]}: ${formatDuration(stats.duration)} (${formatPercentage(stats.percentage, { decimals: 1 })}) - ${stats.count} evento(s)`;
                }).filter(item => item !== '')
            }
        ];

        const vehicleFilterLabel = formatSelectedVehicleLabel(filters.vehicles, vehicles, anonymize);
        return {
            tabName: 'Estados y Tiempos',
            tabIndex: 0,
            subtitle: `Generado: ${new Date().toLocaleString('es-ES')}`,
            description: 'Análisis completo de estados operacionales y tiempos de la flota. Incluye distribución por estados, evolución temporal y métricas de emergencias.',
            kpis,
            sections,
            tables,
            charts,
            filters: {
                vehicle: vehicleFilterLabel,
                dateRange: filters.dateRange?.start && filters.dateRange?.end
                    ? { start: new Date(filters.dateRange.start).toLocaleDateString('es-ES'), end: new Date(filters.dateRange.end).toLocaleDateString('es-ES') }
                    : undefined
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- defaultExportOptions is stable object
    }, [data, numEmergencias, tiempoTotalEmergencias, tiempoPromedioIncidencia, statesInData, stateNames, hasTimeDistribution, captureElementEnhanced, emergenciasState, filters.vehicles, filters.dateRange, vehicles, anonymize]);

    // Registrar función de exportación en el contexto
    useEffect(() => {
        const handleExport = async () => {
            const exportOptions = getOptions();
            setContextExporting(true);
            try {
                const exportData = await buildEstadosTiemposExportData(exportOptions);
                exportData.exportOptions = exportOptions;
                await exportEnhancedTabToPDF(exportData);
                logger.info('PDF de estados y tiempos exportado exitosamente');
            } catch (error) {
                logger.error('Error exportando PDF de estados y tiempos', { error });
                toast.error('Error al exportar PDF. Por favor, inténtelo de nuevo.');
            } finally {
                setContextExporting(false);
            }
        };

        registerExportFunction(handleExport);
        return () => {
            unregisterExportFunction();
        };
    }, [buildEstadosTiemposExportData, exportEnhancedTabToPDF, getOptions, registerExportFunction, unregisterExportFunction, setContextExporting]);

    if (loading) {
        return (
            <Box display="flex" flexDirection="column" justifyContent="center" alignItems="center" minHeight="400px" gap={2} p={3}>
                <CircularProgress />
                <Typography variant="body1" fontWeight={600} color="text.secondary" sx={{ textAlign: 'center', maxWidth: '100%', whiteSpace: 'normal' }}>
                    Preparando estados y tiempos
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', maxWidth: '100%' }}>
                    Cargando gráficos y distribuciones…
                </Typography>
            </Box>
        );
    }

    if (error) {
        return (
            <Box p={3}>
                <Typography color="error">Error: {error}</Typography>
            </Box>
        );
    }

    if (!data) {
        return (
            <Box p={3}>
                <SelectedFiltersBar className="mb-4" />
                <div className="border border-blue-200 rounded-lg p-4" style={{ backgroundColor: '#ffffff' }}>
                    <div className="flex items-center gap-2 text-blue-700">
                        <svg className="h-5 w-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        <Typography variant="body2">
                            No hay datos disponibles
                        </Typography>
                    </div>
                </div>
            </Box>
        );
    }

    return (
        <Box sx={{
            p: 2,
            minHeight: '100vh',  // ✅ Evita cortes en monitores altos
            height: '100%',
            overflow: 'auto'
        }} id="estados-tiempos-tab-content">
            <SelectedFiltersBar className="mb-4" />
            {/* Botón Exportar PDF - Ahora usa la función registrada en el contexto */}
            <div className="mb-4 flex justify-end">
                <button
                    onClick={async () => {
                        const exportOptions = getOptions();
                        setContextExporting(true);
                        try {
                            const exportData = await buildEstadosTiemposExportData(exportOptions);
                            exportData.exportOptions = exportOptions;
                            await exportEnhancedTabToPDF(exportData);
                            logger.info('PDF de estados y tiempos exportado exitosamente');
                        } catch (error) {
                            logger.error('Error exportando PDF de estados y tiempos', { error });
                            toast.error('Error al exportar PDF. Por favor, inténtelo de nuevo.');
                        } finally {
                            setContextExporting(false);
                        }
                    }}
                    disabled={isExporting}
                    className="flex items-center gap-2 rounded-lg transition-colors"
                    style={{
                        padding: theme.spacing(1, 2),
                        backgroundColor: theme.palette.primary.main,
                        color: theme.palette.primary.contrastText,
                        opacity: isExporting ? 0.5 : 1,
                    }}
                    onMouseEnter={(e) => {
                        if (!isExporting) {
                            e.currentTarget.style.backgroundColor = theme.palette.primary.dark;
                        }
                    }}
                    onMouseLeave={(e) => {
                        if (!isExporting) {
                            e.currentTarget.style.backgroundColor = theme.palette.primary.main;
                        }
                    }}
                >
                    <DocumentArrowDownIcon className="h-5 w-5" />
                    {isExporting ? 'Generando PDF...' : 'Exportar Reporte PDF'}
                </button>
            </div>

            {/* FILA 1: Gráficos con altura fija - Layout Modular */}
            <Grid container spacing={2} data-tour="estados-content">
                <Grid item xs={12} md={6}>
                    <Card sx={{ height: 400, minHeight: 400, border: '1px solid', borderColor: 'divider' }}>
                        <CardContent sx={{ p: 3 }}>
                            <Typography variant="h6" gutterBottom className="text-slate-700 font-semibold" sx={{ mb: 2 }}>
                                Distribución por Estado
                            </Typography>
                            <Box sx={{ height: 340 }}>
                                {statesInData.length > 0 ? (
                                    <div id="estados-pie-chart-canvas">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <PieChart>
                                                <Pie
                                                    data={pieChartData}
                                                    dataKey="value"
                                                    nameKey="name"
                                                    cx="50%"
                                                    cy="50%"
                                                    outerRadius={130}
                                                    label
                                                >
                                                    {pieChartData.map((entry, index) => (
                                                        <Cell key={`cell-${index}`} fill={entry.color} />
                                                    ))}
                                                </Pie>
                                                <Tooltip />
                                                <Legend />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>
                                ) : (
                                    <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <Typography variant="body2" color="text.secondary">
                                            No hay datos de estados disponibles
                                        </Typography>
                                    </Box>
                                )}
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>
                <Grid item xs={12} md={6}>
                    <Card sx={{ height: 400, minHeight: 400 }}>
                        <CardContent>
                            <Typography variant="h6" gutterBottom className="text-slate-700 font-semibold">
                                Evolución Temporal
                            </Typography>
                            <Box sx={{ height: 340, overflow: 'auto' }}>
                                {hasTimeDistribution && barChartData.length > 0 ? (
                                    <div id="estados-bar-chart-canvas">
                                        <ResponsiveContainer width="100%" height="100%">
                                            <BarChart data={barChartData}>
                                                <CartesianGrid strokeDasharray="3 3" />
                                                <XAxis dataKey="name" />
                                                <YAxis />
                                                <Tooltip />
                                                <Legend />
                                                <Bar dataKey="Parque" stackId="a" fill={theme.palette.info.main} />
                                                <Bar dataKey="Taller" stackId="a" fill={theme.palette.warning.main} />
                                                <Bar dataKey="Emergencia" stackId="a" fill={theme.palette.error.main} />
                                                <Bar dataKey="Incendio" stackId="a" fill={theme.palette.warning.dark} />
                                                <Bar dataKey="Fuera Parque sin Rotativo" stackId="a" fill={theme.palette.success.main} />
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                ) : (
                                    <Box sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <Typography variant="body2" color="text.secondary">
                                            No hay datos de distribución temporal disponibles
                                        </Typography>
                                    </Box>
                                )}
                            </Box>
                        </CardContent>
                    </Card>
                </Grid>
            </Grid>

            {/* Timeline de Claves Operacionales (Con Scroll) */}
            <Card sx={{ mt: 2, border: '1px solid', borderColor: 'divider' }}>
                <Tabs value={activeTab} onChange={handleTabChange} aria-label="estados tabs">
                    <Tab label="Resumen Estados" />
                    <Tab label="Cronología Detallada" />
                </Tabs>

                {/* Panel 1: Resumen de estados */}
                <TabPanel value={activeTab} index={0}>
                    <Box sx={{ height: 300, overflow: 'auto', p: 3 }}>
                        {statesInData.length > 0 ? (
                            <Grid container spacing={2}>
                                {statesInData.map((state) => {
                                    const stats = data.summary.byState[state];
                                    if (!stats) return null;

                                    const colorInfo = stateColorMap[state] || { border: theme.palette.primary.main };

                                    return (
                                        <Grid item xs={12} md={4} key={state}>
                                            <Card variant="outlined" sx={{ borderLeft: `4px solid ${colorInfo.border}` }}>
                                                <CardContent>
                                                    <Typography variant="subtitle1" color="textSecondary" gutterBottom>
                                                        {stateNames[state] || state.charAt(0) + state.slice(1).toLowerCase()}
                                                    </Typography>
                                                    <Typography variant="h5" sx={{ color: colorInfo.border }} fontWeight="bold">
                                                        {(stats.duration / 3600).toFixed(1)} h
                                                    </Typography>
                                                    <Typography variant="body2" color="textSecondary">
                                                        {stats.percentage.toFixed(1)}% del tiempo total
                                                    </Typography>
                                                    <Typography variant="caption" color="textSecondary" display="block" sx={{ mt: 1 }}>
                                                        {stats.count} evento(s)
                                                    </Typography>
                                                </CardContent>
                                            </Card>
                                        </Grid>
                                    );
                                })}
                            </Grid>
                        ) : (
                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                                <Typography variant="body2" color="text.secondary">
                                    No hay datos de estados disponibles
                                </Typography>
                            </Box>
                        )}
                    </Box>
                </TabPanel>

                {/* Panel 2: Timeline detallado de claves */}
                <TabPanel value={activeTab} index={1}>
                    <Box sx={{ height: 400, overflow: 'auto', p: 3 }}>
                        <OperationalKeysTab organizationId={user?.organizationId || ''} />
                    </Box>
                </TabPanel>
            </Card>
        </Box>
    );
};

export default EstadosYTiemposTab;

