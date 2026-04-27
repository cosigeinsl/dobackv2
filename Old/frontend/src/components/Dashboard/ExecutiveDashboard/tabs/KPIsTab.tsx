import {
    ChartBarIcon,
    ClockIcon,
    ExclamationTriangleIcon,
    KeyIcon,
    TruckIcon
} from '@heroicons/react/24/outline';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { toast } from 'react-hot-toast';
import { useAppMode } from '../../../../contexts/AppModeContext';
import { useAuth } from '../../../../contexts/AuthContext';
import { usePDFExportContext } from '../../../../contexts/PDFExportContext';
import { usePDFExportOptions } from '../../../../contexts/PDFExportOptionsContext';
import { useGlobalFilters } from '../../../../hooks/useGlobalFilters';
import { usePDFExport } from '../../../../hooks/usePDFExport';
import { useKPIsData, useTimeDistribution } from '../../../../hooks/useUnifiedDataLoader';
import { ChartData, EnhancedKPIData, EnhancedTabExportData, EnhancedTableData, PDFSection } from '../../../../services/enhancedPDFExportService';
import { ActivityMetrics, EventDetail, StatesSummary } from '../../../../services/kpiService';
import { getVehicleDisplayName } from '../../../../utils/displayNames';
import { logger } from '../../../../utils/logger';
import { NormalizedStabilityMetrics, normalizeStabilityMetrics } from '../../../../utils/normalizeKPIs';
import { KPICard } from '../components/KPICard';

/** Backend puede incluir `average_speed` en el bloque de actividad (ver kpiService comentarios FASE 10.6). */
type ActivityMetricsWithAvgSpeed = ActivityMetrics & { average_speed?: number };

const OPERATIONAL_KEY_DETAILS: Record<number, { label: string; description: string; formula: string }> = {
    0: {
        label: 'Clave 0 · Taller',
        description: 'Vehículo detectado dentro de la geocerca Taller. Estado de mantenimiento/preparación.',
        formula: 'geocerca_taller = verdadero'
    },
    1: {
        label: 'Clave 1 · Parque',
        description: 'Unidad detectada dentro de la geocerca del parque (velocidad irrelevante).',
        formula: 'geocerca_parque = verdadero'
    },
    2: {
        label: 'Clave 2 · Emergencia en movimiento',
        description: 'Salida urgente fuera del parque con señalización prioritaria activa.',
        formula: 'velocidad_kmh > 0 Y rotativo_encendido = verdadero'
    },
    3: {
        label: 'Clave 3 · Emergencia detenida',
        // ✅ CORRECCIÓN: Reemplazar caracteres especiales que causan problemas de encoding
        description: 'Intervención fija fuera de cualquier geocerca. Consideramos detenido si velocidad_kmh < 5 durante >=60 s aunque el GPS genere micro-variaciones.',
        formula: '0 <= velocidad_kmh < 5 (promedio 60s) Y rotativo_encendido = verdadero Y geocerca = falso'
    },
    5: {
        label: 'Clave 5 · Fuera de parque sin rotativo',
        description: 'Servicios o traslados fuera de parque sin prioridad.',
        formula: 'rotativo_encendido = falso Y geocerca = falso'
    }
};

const getOperationalKeyDetail = (key: number) => {
    return OPERATIONAL_KEY_DETAILS[key] ?? {
        label: `Clave ${key}`,
        description: 'Clave operativa no documentada en la guía actual.'
    };
};

// Tokens de interfaz — Panel de Control (interface-design: elevación sutil, bordes ligeros)
const PANEL_UI = {
    // Identidad
    headerBg: '#1e3a8a',
    headerText: 'text-white',
    headerIcon: 'h-5 w-5 text-white',
    headerPadding: 'px-3 py-1.5',
    headerTitle: 'text-sm font-semibold uppercase tracking-wide text-white',
    // Superficie elevada: sombra única suave + borde apenas visible (craft: subtle layering)
    cardWrapper: 'rounded-lg overflow-hidden flex flex-col bg-white border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.06)]',
    contentPadding: 'p-3',
    contentGap: 'gap-1.5',
    // Barra de contexto: misma jerarquía sutil
    barBorder: 'border border-slate-100',
    barBg: 'bg-white',
    barRadius: 'rounded-lg',
    barShadow: 'shadow-[0_1px_2px_rgba(0,0,0,0.04)]',
} as const;

const formatNumber = (value: number | null | undefined, options?: Intl.NumberFormatOptions): string => {
    const safe = typeof value === 'number' && Number.isFinite(value) ? value : 0;
    return new Intl.NumberFormat('es-ES', options).format(safe);
};

const formatKm = (value: number | null | undefined): string => {
    const safe = typeof value === 'number' && Number.isFinite(value) ? value : 0;
    const decimals = safe >= 100 ? 0 : 2;
    return `${formatNumber(safe, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} km`;
};

const formatPercent = (value: number | null | undefined): string => {
    if (typeof value !== 'number' || Number.isNaN(value)) {
        return '0,0 %';
    }
    // ✅ CORRECCIÓN: El backend siempre envía valores entre 0-100
    // Si viene > 100, es un error y lo limitamos a 100
    // Si viene < 0, es un error y lo limitamos a 0
    // Si viene entre 0-1, asumimos que es decimal y lo convertimos a porcentaje
    let normalized: number;
    if (value < 0) {
        normalized = 0;
    } else if (value > 100) {
        normalized = 100; // Limitar a 100% máximo
    } else if (value > 1) {
        normalized = value; // Ya está en porcentaje (0-100)
    } else {
        normalized = value * 100; // Está en decimal (0-1), convertir a porcentaje
    }
    return `${formatNumber(normalized, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
};

const formatDateTime = (value: Date | string): string => {
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
        return 'Fecha no disponible';
    }
    return date.toLocaleString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
};

const waitForChartRendering = (delayMs = 400) =>
    new Promise(resolve => setTimeout(resolve, delayMs));

const buildKPIsExportData = async (
    activity: ActivityMetrics | undefined,
    avgSpeed: number,
    states: StatesSummary | undefined,
    stability: NormalizedStabilityMetrics,
    exportOptions?: { includeAllEvents?: boolean; includeOperationalKeys?: boolean; includeCharts?: boolean },
    captureElementEnhanced?: (elementId: string, scale?: number) => Promise<string | null>,
    anonymize?: boolean
): Promise<EnhancedTabExportData> => {
    const exportDate = new Date();
    const stateIntervals = states?.states ?? [];

    const totalKm = activity?.km_total ?? 0;
    const drivingHours = activity?.driving_hours_formatted ?? '00:00:00';
    const rotativoPercentage = activity?.rotativo_on_percentage ?? 0;
    const outsideTime = states?.time_outside_formatted ?? '00:00:00';

    const totalIncidents = stability.total_incidents;
    const criticalIncidents = stability.critical;
    const moderateIncidents = stability.moderate;
    const lightIncidents = stability.light;

    const dominantKey = stateIntervals.reduce<typeof stateIntervals[number] | null>((winner, interval) => {
        if (!winner) return interval;
        return interval.duration_seconds > winner.duration_seconds ? interval : winner;
    }, null);
    const dominantDetail = dominantKey ? getOperationalKeyDetail(dominantKey.key) : null;

    const kpis: EnhancedKPIData[] = [
        {
            title: 'Horas de conducción',
            value: drivingHours,
            subtitle: 'Tiempo efectivo frente al volante',
            description: 'Incluye solo sesiones con telemetría válida y cobertura GPS verificada.',
            icon: '⏱️',
            category: 'info'
        },
        {
            title: 'Kilómetros recorridos',
            value: formatKm(totalKm),
            subtitle: 'Distancia consolidada',
            description: 'Suma de la distancia recorrida por toda la flota en el periodo.',
            icon: '🛣️',
            category: 'info'
        },
        {
            // ✅ CORRECCIÓN: Añadir Velocidad Promedio a los KPIs
            title: 'Velocidad Promedio',
            value: `${avgSpeed.toFixed(1)} km/h`,
            subtitle: 'Velocidad media de la flota',
            description: 'Velocidad promedio calculada sobre todas las sesiones del periodo.',
            icon: '📊',
            category: 'info'
        },
        {
            title: 'Tiempo con Rotativo',
            value: formatPercent(rotativoPercentage),
            subtitle: 'Uso de prioridad',
            description: 'Porcentaje del tiempo de conducción con rotativo encendido.',
            icon: '🚨',
            category: rotativoPercentage >= 60 ? 'success' : 'warning'
        },
        {
            title: 'Incidencias Detectadas',
            value: formatNumber(totalIncidents),
            subtitle: 'Eventos de inestabilidad detectados',
            description: `Críticas: ${formatNumber(criticalIncidents)} · Moderadas: ${formatNumber(moderateIncidents)} · Leves: ${formatNumber(lightIncidents)}`,
            icon: '⚠️',
            category: totalIncidents > 0 ? 'danger' : 'success'
        },
        {
            title: 'Tiempo Fuera de Parque',
            value: outsideTime,
            subtitle: 'Tiempo en Operaciones Fuera de Parque',
            description: 'Tiempo acumulado en operaciones fuera de base sin estar en taller.',
            icon: '📍',
            category: 'warning'
        }
    ];

    // ✅ CORRECCIÓN: Eliminar columna "Descripción" y "Ocurrencias" de la tabla de claves operacionales
    const keyRows = stateIntervals.map(interval => {
        const detail = getOperationalKeyDetail(interval.key);
        return [
            detail.label,
            interval.duration_formatted
        ];
    });

    const incidentRows = Object.entries(stability.por_tipo ?? {}).map(([tipo, count]) => [
        tipo.toUpperCase(),
        formatNumber(count)
    ]);

    const sections: PDFSection[] = [
        {
            title: 'Resumen ejecutivo',
            type: 'analysis',
            content: `La flota acumuló ${drivingHours} de conducción y recorrió ${formatKm(totalKm)}. La velocidad promedio fue ${avgSpeed.toFixed(1)} km/h y se detectaron ${formatNumber(totalIncidents)} incidencias (críticas ${formatNumber(criticalIncidents)}, moderadas ${formatNumber(moderateIncidents)}, leves ${formatNumber(lightIncidents)}).`
        },
        {
            title: 'Observaciones clave',
            type: 'list',
            content: [
                dominantDetail
                    ? `Clave dominante: ${dominantDetail.label} (${dominantKey?.duration_formatted ?? '00:00:00'}).`
                    : 'Aún no se registran claves operativas en el periodo seleccionado.',
                `Rotativo activo el ${formatPercent(rotativoPercentage)} del tiempo de conducción.`,
                `Tiempo fuera de parque acumulado (claves 2+5): ${outsideTime}.`
            ]
        }
    ];

    const tables: EnhancedTableData[] = [];

    // Tabla de claves operacionales (si está habilitada)
    if (keyRows.length > 0 && (exportOptions?.includeOperationalKeys !== false)) {
        tables.push({
            title: 'Distribución por Clave Operacional',
            subtitle: 'Todos los estados operacionales registrados',
            // ✅ CORRECCIÓN: Eliminar columnas "Descripción" y "Ocurrencias"
            headers: ['Clave', 'Duración Acumulada'],
            rows: keyRows,
            columnWidths: [50, 50] // Ajustar anchos sin las columnas eliminadas
        });
    }

    // Tabla de incidencias por tipo
    if (incidentRows.length > 0) {
        tables.push({
            title: 'Incidencias por Tipo de Evento',
            subtitle: 'Desglose de incidencias según tipo',
            headers: ['Tipo de Evento', 'Total'],
            rows: exportOptions?.includeAllEvents ? incidentRows : incidentRows, // Ya incluye todos
            footerText: `Total incidencias: ${formatNumber(totalIncidents)}`,
            columnWidths: [70, 30]
        });
    }

    // ✅ CORRECCIÓN: Incluir eventos detallados siempre que estén disponibles (no depender del checkbox)
    // Tabla detallada de eventos críticos
    // ✅ DIAGNÓSTICO: Log para verificar disponibilidad de eventos_detallados
    if (stability.eventos_detallados) {
        logger.info('📊 Eventos detallados disponibles para PDF', {
            hasCritical: (stability.eventos_detallados.critical?.length || 0) > 0,
            hasModerate: (stability.eventos_detallados.moderate?.length || 0) > 0,
            hasLight: (stability.eventos_detallados.light?.length || 0) > 0,
            criticalCount: stability.eventos_detallados.critical?.length || 0,
            moderateCount: stability.eventos_detallados.moderate?.length || 0,
            lightCount: stability.eventos_detallados.light?.length || 0
        });

        // Helper para nombre de vehículo (modo feria)
        const getVehicleName = (event: EventDetail) =>
            anonymize
                ? getVehicleDisplayName(
                    { id: event.vehicle_identifier || 'unknown', name: event.vehicle_name || event.vehicle_identifier || '' },
                    true
                )
                : (event.vehicle_identifier || 'N/A');

        // Eventos críticos
        const criticalEvents = stability.eventos_detallados.critical || [];
        if (criticalEvents.length > 0) {
            const criticalRows = criticalEvents.map((event: EventDetail) => [
                getVehicleName(event),
                event.tipo || 'N/A',
                event.si ? event.si.toFixed(3) : 'N/A',
                event.timestamp ? formatDateTime(event.timestamp) : 'N/A',
                event.session_date ? formatDateTime(event.session_date) : 'N/A'
            ]);

            tables.push({
                title: `Eventos Críticos Detallados (${criticalEvents.length} eventos)`,
                subtitle: 'Todos los eventos con SI < 0.20 (severidad grave)',
                headers: ['Vehículo', 'Tipo', 'Índice SI', 'Hora Evento', 'Fecha Sesión'],
                rows: criticalRows,
                columnWidths: [20, 25, 15, 20, 20]
            });
        }

        // Eventos moderados
        const moderateEvents = stability.eventos_detallados.moderate || [];
        if (moderateEvents.length > 0) {
            const moderateRows = moderateEvents.map((event: EventDetail) => [
                getVehicleName(event),
                event.tipo || 'N/A',
                event.si ? event.si.toFixed(3) : 'N/A',
                event.timestamp ? formatDateTime(event.timestamp) : 'N/A',
                event.session_date ? formatDateTime(event.session_date) : 'N/A'
            ]);

            tables.push({
                title: `Eventos Moderados Detallados (${moderateEvents.length} eventos)`,
                // ✅ CORRECCIÓN: Reemplazar caracteres especiales que causan problemas de encoding
                subtitle: 'Todos los eventos con 0.20 <= SI < 0.35 (severidad moderada)',
                headers: ['Vehículo', 'Tipo', 'Índice SI', 'Hora Evento', 'Fecha Sesión'],
                rows: moderateRows,
                columnWidths: [20, 25, 15, 20, 20]
            });
        }

        // Eventos leves
        const lightEvents = stability.eventos_detallados.light || [];
        if (lightEvents.length > 0) {
            const lightRows = lightEvents.map((event: EventDetail) => [
                getVehicleName(event),
                event.tipo || 'N/A',
                event.si ? event.si.toFixed(3) : 'N/A',
                event.timestamp ? formatDateTime(event.timestamp) : 'N/A',
                event.session_date ? formatDateTime(event.session_date) : 'N/A'
            ]);

            tables.push({
                title: `Eventos Leves Detallados (${lightEvents.length} eventos)`,
                // ✅ CORRECCIÓN: Reemplazar caracteres especiales que causan problemas de encoding
                subtitle: 'Todos los eventos con 0.35 <= SI < 0.50 (severidad leve)',
                headers: ['Vehículo', 'Tipo', 'Índice SI', 'Hora Evento', 'Fecha Sesión'],
                rows: lightRows,
                columnWidths: [20, 25, 15, 20, 20]
            });
        }
    }

    // Incluir gráficas si la opción no está desactivada (por defecto sí)
    const charts: ChartData[] = [];
    if (exportOptions?.includeCharts !== false && captureElementEnhanced) {
        await waitForChartRendering();
        try {
            // Capturar gráfica de pastel de claves operacionales
            const pieChartImage = await captureElementEnhanced('kpis-pie-chart-canvas', 2);
            if (pieChartImage) {
                charts.push({
                    type: 'pie',
                    title: 'Distribución por Clave Operacional',
                    subtitle: 'Porcentaje de tiempo en cada estado operacional',
                    data: [],
                    image: pieChartImage
                });
            }

            // Capturar gráfica de barras de eventos por severidad
            const barChartImage = await captureElementEnhanced('kpis-bar-chart-canvas', 2);
            if (barChartImage) {
                charts.push({
                    type: 'bar',
                    title: 'Eventos por Severidad',
                    subtitle: 'Distribución de eventos de estabilidad según severidad',
                    data: [],
                    image: barChartImage
                });
            }

        } catch (error) {
            logger.warn('Error capturando gráficas para PDF de KPIs', { error });
        }
    }

    return {
        tabName: 'Panel de Control',
        tabIndex: 0,
        subtitle: `Generado: ${formatDateTime(exportDate)}`,
        description: 'Visión ejecutiva con los indicadores críticos de estabilidad y desempeño operativo.',
        kpis,
        sections,
        tables,
        charts
    };
};

/**
 * Tab principal de KPIs ejecutivos
 * Muestra métricas generales, claves operacionales e incidencias
 */
export const KPIsTab: React.FC<{ tvWallMode?: boolean }> = ({ tvWallMode = false }) => {
    const theme = useTheme();
    const { user } = useAuth();
    const { anonymize } = useAppMode();
    const { filters, updateTrigger: _updateTrigger, vehicles, selectedFireStation: _selectedFireStation } = useGlobalFilters();

    // Usar hook unificado para cargar KPIs (refetchWithForce para Actualizar/Reintentar y bypass de caché)
    const {
        data: kpisData,
        isLoading: loading,
        error: queryError,
        refetch: _reload,
        refetchWithForce
    } = useKPIsData({
        enabled: !!user?.organizationId
    });

    // Extraer datos del formato unificado
    const kpis = kpisData;
    const states = kpisData?.states;
    const activity = kpisData?.activity;
    const stability = kpisData?.stability;

    // Función para obtener duración de estado (compatibilidad)
    const getStateDuration = useCallback((key: number): string => {
        if (!states?.states) return '00:00:00';
        const state = states.states.find(s => s.key === key);
        return state?.duration_formatted || '00:00:00';
    }, [states]);

    // Manejar error
    const error = queryError ? (queryError instanceof Error ? queryError.message : 'Error desconocido cargando KPIs') : null;

    // ✅ Normalizar métricas de estabilidad
    const stabilityNormalized = normalizeStabilityMetrics(stability);

    // Estado para modal de eventos detallados
    const [selectedSeverity, setSelectedSeverity] = useState<'critical' | 'moderate' | 'light' | null>(null);
    const [showEventsModal, setShowEventsModal] = useState(false);

    // ✅ CORRECCIÓN P1: Usar hook unificado para distribución temporal
    const { timeDistribution = [] } = useTimeDistribution({
        enabled: !!user?.organizationId
    });

    // Hook para exportación PDF
    const { exportEnhancedTabToPDF, captureElementEnhanced } = usePDFExport();
    const { registerExportFunction, unregisterExportFunction, setIsExporting: setContextExporting } = usePDFExportContext();
    const { getOptions } = usePDFExportOptions();

    // ✅ OPTIMIZACIÓN: Memoizar velocidad promedio
    const avgSpeed = useMemo(() => {
        const a = activity as ActivityMetricsWithAvgSpeed | undefined;
        const v = a?.average_speed;
        return typeof v === 'number' && Number.isFinite(v) ? v : 0;
    }, [activity]);

    // ✅ OPTIMIZACIÓN: Memoizar state intervals
    const stateIntervals = useMemo(() => (states as StatesSummary | undefined)?.states ?? [], [states]);

    // ✅ OPTIMIZACIÓN: Datos para gráfica de pastel de claves operacionales (ya memoizado)
    const { pieData, pieDataMap: _pieDataMap } = useMemo(() => {
        const orderedKeys = [0, 1, 2, 3, 5];
        const keyColorMap: { [key: number]: string } = {
            0: theme.palette.error.main,
            1: theme.palette.info.main,
            2: theme.palette.error.main,
            3: theme.palette.warning.main,
            5: theme.palette.success.main
        };

        const pieDataArray: { name: string; value: number; color: string }[] = [];
        const dataMap: { [index: number]: typeof stateIntervals[number] } = {};
        let _totalDuration = 0;
        let index = 0;

        orderedKeys.forEach(key => {
            const interval = stateIntervals.find(s => s.key === key);
            if (interval && interval.duration_seconds > 0) {
                const detail = getOperationalKeyDetail(key);
                pieDataArray.push({
                    name: detail.label,
                    value: (interval.duration_seconds / 3600),
                    color: keyColorMap[key] || theme.palette.grey?.[400] || '#9E9E9E'
                });
                _totalDuration += interval.duration_seconds;
                dataMap[index] = interval;
                index++;
            }
        });

        return {
            pieData: pieDataArray,
            pieDataMap: dataMap
        };
    }, [stateIntervals, theme]);

    // ✅ OPTIMIZACIÓN: Opciones de gráfica de pastel para Recharts
    const _pieOptions = useMemo(() => ({
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                position: 'right' as const,
                labels: {
                    font: {
                        size: 16,
                        weight: 'bold' as const
                    },
                    padding: 15,
                    usePointStyle: true,
                    pointStyle: 'circle'
                }
            },
            tooltip: {
                callbacks: {
                    label: function (this: unknown, context: { label?: string; parsed: number; dataIndex: number }) {
                        const label = context.label || '';
                        const raw = context.parsed;
                        const value = typeof raw === 'number' ? raw : 0;
                        const index = context.dataIndex;
                        const interval = _pieDataMap[index];
                        const hours = interval ? (interval.duration_seconds / 3600).toFixed(2) : '0';
                        return `${label}: ${value.toFixed(2)}% (${hours}h)`;
                    }
                }
            }
        }
    }), []);

    // ✅ OPTIMIZACIÓN: Datos para gráfica de barras de eventos por severidad (ya memoizado)
    const barChartData = useMemo(() => [
        { name: 'Críticos', value: stabilityNormalized.critical || 0, fill: `${theme.palette.error.main}CC`, stroke: theme.palette.error.main },
        { name: 'Moderados', value: stabilityNormalized.moderate || 0, fill: `${theme.palette.warning.main}CC`, stroke: theme.palette.warning.main },
        { name: 'Leves', value: stabilityNormalized.light || 0, fill: `${theme.palette.success.main}CC`, stroke: theme.palette.success.main }
    ], [stabilityNormalized, theme]);

    const _barOptions = useMemo(() => ({
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
            legend: {
                display: false
            },
            tooltip: {
                enabled: true,
                callbacks: {
                    label: function (this: unknown, context: { parsed: { y: number } }) {
                        const y = context.parsed.y;
                        const n = typeof y === 'number' ? y : Number(y);
                        return `Eventos: ${Number.isFinite(n) ? n : 0}`;
                    }
                }
            }
        },
        scales: {
            x: {
                ticks: {
                    font: {
                        size: 16,
                        weight: 'bold' as const
                    },
                    // ✅ CORRECCIÓN: Forzar los labels correctos
                    callback: function (tickValue: string | number, index: number) {
                        void tickValue;
                        const labels = ['Críticos', 'Moderados', 'Leves'];
                        return labels[index] || '';
                    }
                }
            },
            y: {
                beginAtZero: true,
                title: {
                    display: true,
                    text: 'Número de Eventos'
                }
            }
        }
    }), []);

    // Datos para gráfica de barras temporal (distribución por día)
    const hasTimeDistribution = timeDistribution && Array.isArray(timeDistribution) && timeDistribution.length > 0;

    const formatHours = (value: number | undefined | null) => Number(((value ?? 0)).toFixed(2));

    const temporalBarChartData = useMemo(() => {
        if (!hasTimeDistribution) {
            return [];
        }

        return timeDistribution.map(d => {
            const item = d as { date?: string; parque?: number; taller?: number; emergencia?: number; incendio?: number; regreso?: number };
            try {
                const date = new Date(item.date ?? '');
                const dateStr = date.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
                return {
                    name: dateStr,
                    Parque: formatHours(item.parque),
                    Taller: formatHours(item.taller),
                    Emergencia: formatHours(item.emergencia),
                    Incendio: formatHours(item.incendio),
                    'Fuera Parque sin Rotativo': formatHours(item.regreso)
                };
            } catch {
                return { name: item.date };
            }
        });
    }, [timeDistribution, hasTimeDistribution]);

    // ✅ OPTIMIZACIÓN: Memoizar opciones de gráfica temporal
    const _temporalBarOptions = useMemo(() => ({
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
                    callback: function (value: string | number) {
                        return `${value} h`;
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
                    label: function (this: unknown, context: { parsed: { y: number }; dataset: { label?: string } }) {
                        const y = context.parsed.y;
                        const n = typeof y === 'number' ? y : Number(y);
                        const label = context.dataset.label ?? '';
                        return `${label}: ${Number.isFinite(n) ? n.toFixed(2) : '0.00'} horas`;
                    }
                }
            }
        }
    }), []);

    // Registrar función de exportar en el contexto
    useEffect(() => {
        const handleExport = async () => {
            const exportOptions = getOptions();
            setContextExporting(true);
            try {
                const exportData = await buildKPIsExportData(
                    activity as ActivityMetrics | undefined,
                    avgSpeed,
                    states as StatesSummary | undefined,
                    stabilityNormalized,
                    exportOptions,
                    captureElementEnhanced,
                    anonymize
                );
                // ✅ CORRECCIÓN: Pasar opciones de exportación al exportData
                exportData.exportOptions = exportOptions;
                await exportEnhancedTabToPDF(exportData);
                logger.info('PDF de KPIs ejecutivos exportado exitosamente');
            } catch (error) {
                logger.error('Error exportando PDF de KPIs ejecutivos', { error });
                toast.error('Error al exportar PDF. Por favor, inténtelo de nuevo.');
            } finally {
                setContextExporting(false);
            }
        };

        registerExportFunction(handleExport);
        return () => {
            unregisterExportFunction();
        };
    }, [activity, states, stabilityNormalized, avgSpeed, anonymize, getOptions, exportEnhancedTabToPDF, captureElementEnhanced, registerExportFunction, unregisterExportFunction, setContextExporting]);

    // Función para manejar clic en incidencias
    const handleIncidentClick = (severity: 'critical' | 'moderate' | 'light') => {
        setSelectedSeverity(severity);
        setShowEventsModal(true);
    };

    // Obtener eventos según severidad seleccionada
    const getSelectedEvents = (): EventDetail[] => {
        if (!selectedSeverity || !stabilityNormalized.eventos_detallados) return [];
        return stabilityNormalized.eventos_detallados[selectedSeverity] || [];
    };

    // ✅ P0 CRÍTICO: Función de validación de límites para KPIs
    const validateKPIValue = (value: number | null | undefined, type: 'percentage' | 'speed' | 'distance'): {
        isValid: boolean;
        warning?: string;
        clampedValue: number;
    } => {
        const safeValue = value ?? 0;

        switch (type) {
            case 'percentage':
                if (safeValue < 0 || safeValue > 100) {
                    return {
                        isValid: false,
                        warning: `Porcentaje fuera de rango (0-100%): ${safeValue.toFixed(1)}%`,
                        clampedValue: Math.max(0, Math.min(100, safeValue))
                    };
                }
                return { isValid: true, clampedValue: safeValue };

            case 'speed':
                if (safeValue < 0 || safeValue > 160) {
                    return {
                        isValid: false,
                        warning: `Velocidad fuera de rango esperado (0-160 km/h): ${safeValue.toFixed(1)} km/h`,
                        clampedValue: Math.max(0, Math.min(160, safeValue))
                    };
                }
                return { isValid: true, clampedValue: safeValue };

            case 'distance':
                if (safeValue < 0) {
                    return {
                        isValid: false,
                        warning: `Distancia negativa detectada: ${safeValue.toFixed(1)} km`,
                        clampedValue: Math.max(0, safeValue)
                    };
                }
                return { isValid: true, clampedValue: safeValue };

            default:
                return { isValid: true, clampedValue: safeValue };
        }
    };

    // ✅ Función para obtener porcentaje de tiempo con rotativo encendido con validación
    const getRotativoPercentage = (): { value: string; warning?: string } => {
        const percentage = activity?.rotativo_on_percentage ?? 0;
        const validation = validateKPIValue(percentage, 'percentage');
        return {
            value: formatPercent(validation.clampedValue),
            warning: validation.isValid ? undefined : validation.warning
        };
    };

    // ✅ Función para obtener velocidad promedio con validación
    const getAverageSpeed = (): { value: number; warning?: string } => {
        const speed = avgSpeed || 0;
        const validation = validateKPIValue(speed, 'speed');
        return {
            value: validation.clampedValue,
            warning: validation.isValid ? undefined : validation.warning
        };
    };

    // ✅ Función para obtener distancia total con validación
    const getTotalDistance = (): { value: number; warning?: string } => {
        const distance = activity?.km_total ?? 0;
        const validation = validateKPIValue(distance, 'distance');
        return {
            value: validation.clampedValue,
            warning: validation.isValid ? undefined : validation.warning
        };
    };

    return (
        <div
            className={`relative flex flex-col w-full min-h-0 overflow-auto ${tvWallMode ? 'bg-transparent text-slate-100' : 'bg-slate-50'}`}
            id="kpis-tab-content"
            style={{
                padding: 0,
                margin: 0,
                width: '100%',
                scrollbarWidth: 'none',
                msOverflowStyle: 'none'
            }}
        >
            {loading && (
                <div
                    className="absolute inset-0 z-10 flex flex-col items-center justify-center backdrop-blur-sm"
                    style={{ backgroundColor: 'rgba(219, 234, 254, 0.8)' }}
                >
                    <div
                        className="h-16 w-16 rounded-full border-4 animate-spin"
                        style={{
                            borderColor: `${theme.palette.primary.light}80`,
                            borderTopColor: theme.palette.primary.main
                        }}
                    />
                    <p
                        className="mt-4 text-sm font-semibold uppercase tracking-wide text-center max-w-full break-words"
                        style={{ color: theme.palette.text.secondary }}
                    >
                        Preparando indicadores del panel
                    </p>
                    <p
                        className="mt-1 text-xs text-center max-w-full opacity-90"
                        style={{ color: theme.palette.text.secondary }}
                    >
                        Cargando KPIs y métricas…
                    </p>
                </div>
            )}

            {/* ✅ Manejo de errores */}
            {error && !loading && (
                <Alert
                    severity="error"
                    sx={{
                        mb: 3,
                        backgroundColor: '#ffffff',
                        '& .MuiAlert-message': {
                            width: '100%'
                        }
                    }}
                    action={
                        <Button
                            color="inherit"
                            size="small"
                            onClick={() => {
                                logger.info('Reintentando cargar KPIs después de error (force para bypass caché)');
                                refetchWithForce();
                            }}
                        >
                            Reintentar
                        </Button>
                    }
                >
                    <Typography variant="body1" fontWeight="medium" gutterBottom>
                        Error al cargar KPIs
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                        {error}
                    </Typography>
                </Alert>
            )}

            {/* ✅ Barra compacta unificada: vehículos + fechas + estado datos (oculta en TV Wall) */}
            {!tvWallMode && (() => {
                // Calcular info de vehículos
                const vehicleCount = vehicles.length;
                const selectedCount = filters.vehicles?.length || 0;
                const vehicleText = selectedCount === 0 || selectedCount === vehicleCount
                    ? `Todos los vehículos (${vehicleCount})`
                    : (() => {
                        const selected = vehicles.filter(v =>
                            (v.id !== undefined && filters.vehicles.includes(v.id)) ||
                            (v.identifier !== undefined && filters.vehicles.includes(v.identifier)) ||
                            (v.dobackId !== undefined && filters.vehicles.includes(v.dobackId))
                        );
                        if (selected.length === 1) {
                            const v = selected[0] as { id: string; identifier?: string; dobackId?: string; name?: string };
                            return v.name || v.identifier || v.id;
                        }
                        return `${selected.length} vehículos seleccionados`;
                    })();

                // Calcular info de fechas
                let dateText = '';
                try {
                    if (filters.dateRange?.start) {
                        const startFormatted = format(new Date(filters.dateRange.start), 'dd/MM/yyyy', { locale: es });
                        if (filters.dateRange?.end && filters.dateRange.end !== filters.dateRange.start) {
                            const endFormatted = format(new Date(filters.dateRange.end), 'dd/MM/yyyy', { locale: es });
                            dateText = `${startFormatted} - ${endFormatted}`;
                        } else {
                            dateText = startFormatted;
                        }
                    }
                } catch { /* fecha inválida */ }

                // Detectar si no hay datos
                const hasNoData = !loading && !error && kpis && (
                    ((!activity || (activity.km_total === 0 && activity.driving_hours === 0)) &&
                        (!states || states.states.length === 0) &&
                        (!stability || stability.total_incidents === 0))
                );

                return (
                    <div
                        className={`${PANEL_UI.barBorder} ${PANEL_UI.barRadius} ${PANEL_UI.barBg} ${PANEL_UI.barShadow} mx-1 mt-0 flex flex-wrap items-center py-0 px-1.5 gap-x-3 gap-y-0 text-xs leading-normal`}
                    >
                        {/* Vehículos */}
                        {vehicleCount > 0 && (
                            <span className="flex items-center gap-1 whitespace-nowrap">
                                <span className="font-bold text-blue-800">Vehículos:</span>
                                <span className="font-medium text-slate-800">{vehicleText}</span>
                            </span>
                        )}

                        {/* Fechas */}
                        {dateText && (
                            <span className="flex items-center gap-1 whitespace-nowrap">
                                <span className="font-bold text-blue-800">Fechas:</span>
                                <span className="font-medium text-slate-800">{dateText}</span>
                            </span>
                        )}

                        {/* No hay datos */}
                        {hasNoData && (
                            <span className="text-blue-600 font-medium flex items-center gap-1">
                                <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                No hay datos disponibles. No se encontraron datos para el rango de fechas y filtros seleccionados.
                            </span>
                        )}
                    </div>
                );
            })()}

            {/* Grid de cajas de KPIs */}
            <div
                className={`grid w-full grid-cols-1 md:grid-cols-2 xl:grid-cols-3 transition-opacity gap-2 ${loading ? 'opacity-40 pointer-events-none' : 'opacity-100'} ${tvWallMode ? 'xl:grid-cols-2 gap-8 text-lg' : ''}`}
                id="kpis-main-grid"
                data-tour="kpis-grid"
                style={{ padding: tvWallMode ? 32 : 2, paddingBottom: 0 }}
            >
                {/* COLUMNA 1: MÉTRICAS GENERALES */}
                <div className={PANEL_UI.cardWrapper}>
                    <div
                        className={`${PANEL_UI.headerPadding} flex items-center gap-2 flex-shrink-0 border-b border-white/20 ${PANEL_UI.headerText}`}
                        style={{ backgroundColor: PANEL_UI.headerBg }}
                    >
                        <ChartBarIcon className={PANEL_UI.headerIcon} />
                        <h3 className={PANEL_UI.headerTitle}>
                            Métricas Generales
                        </h3>
                    </div>
                    <div
                        className={`grid grid-cols-1 ${PANEL_UI.contentGap} flex-1 overflow-hidden ${PANEL_UI.contentPadding}`}
                    >
                        {(() => {
                            const clave2Interval = stateIntervals.find(s => s.key === 2);
                            const clave5Interval = stateIntervals.find(s => s.key === 5);
                            const segundosPorClaves = (clave2Interval?.duration_seconds || 0) + (clave5Interval?.duration_seconds || 0);
                            const horasPorClaves = segundosPorClaves / 3600;
                            // TODO: Cuando el backend proporcione un campo específico para "horas por velocidad > 5", usar ese valor
                            // Por ahora, usamos el mismo valor que "Por claves" ya que velocidad > 5 debería coincidir con Clave 2 + Clave 5
                            const horasPorVelocidad = horasPorClaves;
                            const diferencia = Math.abs(horasPorClaves - horasPorVelocidad);
                            const diferenciaPorcentual = horasPorClaves > 0 ? (diferencia / horasPorClaves) * 100 : 0;

                            let _statusColor = 'bg-emerald-100 text-emerald-800';
                            let statusText = 'Coherente';
                            if (diferenciaPorcentual > 10) {
                                _statusColor = 'bg-rose-100 text-rose-800';
                                statusText = 'Inconsistente';
                            } else if (diferenciaPorcentual > 5) {
                                _statusColor = 'bg-amber-100 text-amber-800';
                                statusText = 'Revisar';
                            }

                            const _formatHours = (hours: number) => {
                                const h = Math.floor(hours);
                                const m = Math.floor((hours - h) * 60);
                                return `${h}h ${m}m`;
                            };

                            // Formatear duración en formato 0d:02h:39m (igual que backend)
                            const formatDuration = (seconds: number): string => {
                                if (seconds < 0) seconds = 0;
                                const totalMinutes = Math.floor(seconds / 60);
                                const days = Math.floor(totalMinutes / (24 * 60));
                                const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
                                const minutes = totalMinutes % 60;
                                return `${days}d:${hours.toString().padStart(2, '0')}h:${minutes.toString().padStart(2, '0')}m`;
                            };

                            const _shouldExplain = statusText !== 'Coherente';

                            return (
                                <KPICard
                                    title="Horas de Conducción"
                                    value={formatDuration(segundosPorClaves)}
                                    icon={<ClockIcon className="h-5 w-5" />}
                                    colorClass="text-sky-600"
                                    subtitle="Tiempo total de conducción"
                                    subtitleInline={false}
                                />
                            );
                        })()}
                        {(() => {
                            const distanceData = getTotalDistance();
                            return (
                                <>
                                    {distanceData.warning && (
                                        <Alert severity="warning" sx={{ mb: 1, backgroundColor: '#ffffff' }}>
                                            <Typography variant="caption">{distanceData.warning}</Typography>
                                        </Alert>
                                    )}
                                    <KPICard
                                        title="Kilómetros Recorridos"
                                        value={`${distanceData.value.toFixed(1)} km`}
                                        icon={<TruckIcon className="h-5 w-5" />}
                                        colorClass="text-sky-600"
                                        subtitle="Distancia total recorrida"
                                        subtitleInline={false}
                                    />
                                </>
                            );
                        })()}
                        {(() => {
                            const speedData = getAverageSpeed();
                            return (
                                <>
                                    {speedData.warning && (
                                        <Alert severity="warning" sx={{ mb: 1, backgroundColor: '#ffffff' }}>
                                            <Typography variant="caption">{speedData.warning}</Typography>
                                        </Alert>
                                    )}
                                    <KPICard
                                        title="Velocidad Promedio"
                                        value={`${speedData.value.toFixed(1)} km/h`}
                                        icon={<ChartBarIcon className="h-5 w-5" />}
                                        colorClass="text-sky-600"
                                        subtitle="Velocidad media de la flota"
                                        subtitleInline={false}
                                    />
                                </>
                            );
                        })()}
                    </div>
                </div>

                {/* COLUMNA 2: ESTADOS OPERACIONALES */}
                <div className={PANEL_UI.cardWrapper}>
                    <div
                        className={`${PANEL_UI.headerPadding} flex items-center gap-2 flex-shrink-0 border-b border-white/20 ${PANEL_UI.headerText}`}
                        style={{ backgroundColor: PANEL_UI.headerBg }}
                    >
                        <KeyIcon className={PANEL_UI.headerIcon} />
                        <h3 className={PANEL_UI.headerTitle}>
                            Estados Operacionales
                        </h3>
                    </div>
                    <div
                        className={`grid grid-cols-1 sm:grid-cols-2 ${PANEL_UI.contentGap} flex-1 overflow-hidden ${PANEL_UI.contentPadding}`}
                    >
                        <KPICard
                            title="Clave 0"
                            value={getStateDuration(0)}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-sky-600"
                            subtitle="Taller"
                            subtitleInline={false}
                        />
                        <KPICard
                            title="Clave 1"
                            value={getStateDuration(1)}
                            icon={<ClockIcon className="h-5 w-5" />}
                            colorClass="text-sky-600"
                            subtitle="Parque"
                            subtitleInline={false}
                        />
                        <KPICard
                            title="Clave 2"
                            value={getStateDuration(2)}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-sky-600"
                            subtitle="Emergencia en movimiento"
                            subtitleInline={false}
                        />
                        <KPICard
                            title="Clave 3"
                            value={getStateDuration(3)}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-sky-600"
                            subtitle="Emergencia parado"
                            subtitleInline={false}
                        />
                        <KPICard
                            title="Clave 5"
                            value={getStateDuration(5)}
                            icon={<ClockIcon className="h-5 w-5" />}
                            colorClass="text-sky-600"
                            subtitle="Fuera de parque sin rotativo"
                            subtitleInline={false}
                        />
                        {(() => {
                            const rotativoData = getRotativoPercentage();
                            return (
                                <>
                                    {rotativoData.warning && (
                                        <Alert severity="warning" sx={{ mb: 1, backgroundColor: '#ffffff' }}>
                                            <Typography variant="caption">{rotativoData.warning}</Typography>
                                        </Alert>
                                    )}
                                    <KPICard
                                        title="% Tiempo rotativo encendido"
                                        value={rotativoData.value}
                                        icon={<ClockIcon className="h-5 w-5" />}
                                        colorClass="text-sky-600"
                                        subtitle="Porcentaje del tiempo total"
                                        subtitleInline={false}
                                    />
                                </>
                            );
                        })()}
                    </div>
                </div>

                {/* COLUMNA 3: INCIDENCIAS */}
                <div className={PANEL_UI.cardWrapper}>
                    <div
                        className={`${PANEL_UI.headerPadding} flex items-center gap-2 flex-shrink-0 border-b border-white/20 ${PANEL_UI.headerText}`}
                        style={{ backgroundColor: PANEL_UI.headerBg }}
                    >
                        <ExclamationTriangleIcon className={PANEL_UI.headerIcon} />
                        <h3 className={PANEL_UI.headerTitle}>
                            Incidencias de Estabilidad
                        </h3>
                    </div>
                    <div
                        className={`grid grid-cols-1 ${PANEL_UI.contentGap} flex-1 overflow-hidden ${PANEL_UI.contentPadding}`}
                    >
                        <KPICard
                            title="Graves (SI < 0.20)"
                            value={stabilityNormalized.critical}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-sky-600"
                            subtitle="Alta severidad (clic para ver)"
                            subtitleInline={false}
                            onClick={() => handleIncidentClick('critical')}
                        />
                        <KPICard
                            title="Moderadas (0.20-0.35)"
                            value={stabilityNormalized.moderate}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-sky-600"
                            subtitle="Severidad media (clic para ver)"
                            subtitleInline={false}
                            onClick={() => handleIncidentClick('moderate')}
                        />
                        <KPICard
                            title="Leves (0.35-0.50)"
                            value={stabilityNormalized.light}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-sky-600"
                            subtitle="Baja severidad (clic para ver)"
                            subtitleInline={false}
                            onClick={() => handleIncidentClick('light')}
                        />
                    </div>
                </div>
            </div>

            {/* GRÁFICAS OCULTAS - Solo para exportación PDF */}
            {(stateIntervals.length > 0 || stabilityNormalized.total_incidents > 0) && (
                <div style={{ position: 'absolute', left: '-9999px', top: '-9999px', visibility: 'hidden', pointerEvents: 'none', opacity: 0, overflow: 'hidden', width: 0, height: 0 }}>
                    {/* Gráfica de pastel: Claves Operacionales */}
                    {stateIntervals.length > 0 && (
                        <div style={{ width: '800px', height: '600px', backgroundColor: '#ffffff' }}>
                            <div id="kpis-pie-chart-canvas" style={{ width: '100%', height: '100%' }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie
                                            data={pieData}
                                            dataKey="value"
                                            nameKey="name"
                                            cx="50%"
                                            cy="50%"
                                            outerRadius={200}
                                            label
                                        >
                                            {pieData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={entry.color} />
                                            ))}
                                        </Pie>
                                        <Tooltip />
                                        <Legend />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    )}

                    {/* Gráfica de barras: Eventos por Severidad */}
                    {stabilityNormalized.total_incidents > 0 && (
                        <div style={{ width: '800px', height: '600px', backgroundColor: '#ffffff' }}>
                            <div id="kpis-bar-chart-canvas" style={{ width: '100%', height: '100%' }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={barChartData}>
                                        <CartesianGrid strokeDasharray="3 3" />
                                        <XAxis dataKey="name" tick={{ fontSize: 16 }} />
                                        <YAxis />
                                        <Tooltip />
                                        <Bar dataKey="value" name="Eventos">
                                            {barChartData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={entry.fill} stroke={entry.stroke} strokeWidth={2} />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    )}

                    {/* Gráfica de barras temporal: Evolución por día */}
                    {hasTimeDistribution && temporalBarChartData.length > 0 && (
                        <div style={{ width: '1200px', height: '600px', backgroundColor: '#ffffff' }}>
                            <div id="kpis-temporal-bar-chart-canvas" style={{ width: '100%', height: '100%' }}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={temporalBarChartData}>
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
                        </div>
                    )}
                </div>
            )}

            {/* Modal de eventos detallados */}
            {showEventsModal && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={() => setShowEventsModal(false)}>
                    <div className={`${PANEL_UI.cardWrapper} max-w-4xl w-full max-h-[90dvh] mx-2`} onClick={(e) => e.stopPropagation()}>
                        <div className={`${PANEL_UI.headerPadding} flex justify-between items-center flex-wrap gap-2 ${PANEL_UI.headerText}`} style={{ backgroundColor: PANEL_UI.headerBg }}>
                            <h3 className={`text-lg font-semibold flex items-center gap-2 ${PANEL_UI.headerText}`}>
                                <ExclamationTriangleIcon className="h-6 w-6" />
                                Eventos {selectedSeverity === 'critical' ? 'Críticos' : selectedSeverity === 'moderate' ? 'Moderados' : 'Leves'}
                                ({getSelectedEvents().length})
                            </h3>
                            <button
                                onClick={() => setShowEventsModal(false)}
                                className="text-slate-500 hover:text-slate-700 text-2xl font-bold w-11 h-11 flex items-center justify-center rounded"
                                aria-label="Cerrar"
                            >
                                ×
                            </button>
                        </div>
                        <div className="p-4 overflow-y-auto overflow-x-auto max-h-[calc(90dvh-80px)]">
                            {getSelectedEvents().length > 0 ? (
                                <table className="min-w-full divide-y divide-slate-200">
                                    <thead className="bg-slate-50 sticky top-0">
                                        <tr>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                                Vehículo
                                            </th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                                Fecha Sesión
                                            </th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                                Tipo de Evento
                                            </th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                                Índice SI
                                            </th>
                                            <th className="px-4 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                                                Hora Evento
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200" style={{ backgroundColor: '#ffffff' }}>
                                        {getSelectedEvents().map((evento, idx) => (
                                            <tr key={(evento as { id?: string }).id ?? `ev-${evento.vehicle_identifier}-${evento.session_date}-${idx}`} className="hover:bg-slate-50">
                                                <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold text-slate-900">
                                                    {evento.vehicle_identifier}
                                                    {evento.vehicle_name && (
                                                        <span className="text-xs text-slate-500 block">{evento.vehicle_name}</span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-700">
                                                    {evento.session_date ? new Date(evento.session_date).toLocaleDateString('es-ES', {
                                                        day: '2-digit',
                                                        month: '2-digit',
                                                        year: 'numeric'
                                                    }) : 'N/A'}
                                                </td>
                                                <td className="px-4 py-3 text-sm text-slate-700">
                                                    {evento.tipo || 'Sin tipo'}
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-sm">
                                                    <span className={`px-2 py-1 rounded font-semibold ${evento.si < 0.20 ? 'bg-red-100 text-red-800' :
                                                        evento.si < 0.35 ? 'bg-orange-100 text-orange-800' :
                                                            'bg-green-100 text-green-800'
                                                        }`}>
                                                        {evento.si.toFixed(3)}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 whitespace-nowrap text-sm text-slate-500">
                                                    {evento.timestamp ? new Date(evento.timestamp).toLocaleTimeString('es-ES', {
                                                        hour: '2-digit',
                                                        minute: '2-digit',
                                                        second: '2-digit'
                                                    }) : 'N/A'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            ) : (
                                <div className="text-center py-8 text-slate-500">
                                    No hay eventos para mostrar
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default KPIsTab;

