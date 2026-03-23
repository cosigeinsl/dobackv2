import { useCallback, useMemo, useState } from 'react';
import { useAppMode } from '../../../../contexts/AppModeContext';
import { useAuth } from '../../../../hooks/useAuth';
import { useGlobalFilters } from '../../../../hooks/useGlobalFilters';
import { useKPIsData } from '../../../../hooks/useUnifiedDataLoader';
import { usePDFExport } from '../../../../hooks/usePDFExport';
import { usePDFExportOptions } from '../../../../contexts/PDFExportOptionsContext';
import { apiService } from '../../../../services/api';
import {
    BlackSpotDetail,
    ChartData,
    EnhancedKPIData,
    EnhancedTabExportData,
    EnhancedTableData,
    PDFSection,
    SpeedViolationDetail
} from '../../../../services/enhancedPDFExportService';
import {
    GeofencesInsight,
    GeofencesInsightSeverity,
    GeofencesReport,
    GeofencesReportSummaryEntry,
    StateInterval,
    kpiService
} from '../../../../services/kpiService';
import { getParkDisplayName, getVehicleDisplayName } from '../../../../utils/displayNames';
import { logger } from '../../../../utils/logger';
import { normalizeStabilityMetrics } from '../../../../utils/normalizeKPIs';
import { PDF_BLACKSPOT_LIMITS, PDF_SPEED_VIOLATION_LIMITS, PDF_TABLE_LIMITS } from '../../../../utils/pdfLimits';
import type { PDFExportOptions } from '../../../../types/pdfExport';
import { BlackSpotsData, HeatmapData, ParksKPIs, SpeedViolation } from '../types';

/** Fila de tabla PDF de incidencias (`/api/stability-events`). */
type StabilityIncidentPdfRow = [string, string, string, string, string];

interface StabilityEventListItem {
    vehicle_name?: string;
    vehicleName?: string;
    vehicle_id?: string;
    vehicleId?: string;
    vehicle_identifier?: string;
    vehicleIdentifier?: string;
    event_type?: string;
    type?: string;
    si?: number | null;
    timestamp?: string;
    createdAt?: string;
    severity?: string;
}

const TAB_LABELS: Record<number, string> = {
    0: 'Panel General',
    1: 'Puntos Negros',
    2: 'Análisis de Velocidad',
    3: 'Claves Operacionales',
    4: 'Visor Operativo',
    5: 'Geocercas + Rotativo + GPS'
};

const OPERATIONAL_KEY_DETAILS: Record<number, { label: string; description: string }> = {
    0: { label: 'Clave 0 · Taller', description: 'Vehículo fuera de servicio por mantenimiento o reparación.' },
    1: { label: 'Clave 1 · Parque', description: 'Unidad disponible dentro del parque o base operativa.' },
    2: { label: 'Clave 2 · Emergencia en movimiento', description: 'Salida urgente con rotativo activo y prioridad de paso.' },
    3: { label: 'Clave 3 · Emergencia detenida', description: 'Intervención en el punto del incidente con personal en terreno.' },
    5: { label: 'Clave 5 · Fuera de parque sin rotativo', description: 'Desplazamiento operativo sin prioridad, tareas logísticas o retorno.' }
};

const EMPTY_PARKS_KPIS: ParksKPIs = {
    vehiclesInParks: 0,
    vehiclesOutOfParks: 0,
    averageTimeOutside: 0,
    parkEntriesToday: 0,
    parkExitsToday: 0,
    parksData: []
};

const getOperationalKeyDetail = (key: number) => {
    return OPERATIONAL_KEY_DETAILS[key] ?? {
        label: `Clave ${key}`,
        description: 'Clave operativa no documentada en la guía actual.'
    };
};

const formatNumber = (value: number, options?: Intl.NumberFormatOptions): string => {
    const safeNumber = Number.isFinite(value) ? value : 0;
    return new Intl.NumberFormat('es-ES', options).format(safeNumber);
};

const formatKm = (value: number | null | undefined): string => {
    const safeNumber = typeof value === 'number' && Number.isFinite(value) ? value : 0;
    const decimals = safeNumber >= 100 ? 0 : 2;
    return `${formatNumber(safeNumber, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} km`;
};

const formatPercent = (value: number | null | undefined): string => {
    if (typeof value !== 'number' || Number.isNaN(value)) {
        return '0,0 %';
    }
    const normalized = value > 1 ? value : value * 100;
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

const formatSecondsToClock = (seconds: number | null | undefined): string => {
    if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
        return '00:00:00';
    }
    const totalSeconds = Math.round(seconds);
    const hours = Math.floor(totalSeconds / 3600).toString().padStart(2, '0');
    const minutes = Math.floor((totalSeconds % 3600) / 60).toString().padStart(2, '0');
    const secs = Math.floor(totalSeconds % 60).toString().padStart(2, '0');
    return `${hours}:${minutes}:${secs}`;
};

/**
 * ✅ CORRECCIÓN: Formatea el nombre del vehículo mostrando nombre + matrícula
 * Nunca muestra IDs, siempre muestra información legible para el cliente
 * Con anonymize usa getVehicleDisplayName para Modo Feria
 */
const formatVehicleLabel = (
    vehicle: {
        id?: string;
        vehicleId?: string;
        vehicleName?: string;
        name?: string;
        plate?: string;
        licensePlate?: string;
        identifier?: string;
    },
    anonymize?: boolean
): string => {
    if (anonymize && (vehicle.id || vehicle.vehicleId)) {
        return getVehicleDisplayName(
            { id: vehicle.id || vehicle.vehicleId || '', name: vehicle.vehicleName || vehicle.name },
            true
        );
    }
    const name = vehicle.vehicleName || vehicle.name || '';
    const plate = vehicle.plate || vehicle.licensePlate || '';

    if (name && plate) return `${name} (${plate})`;
    if (name) return name;
    if (plate) return plate;
    if (vehicle.identifier) return vehicle.identifier;
    return 'Vehículo sin identificar';
};

// ✅ CORRECCIÓN P0: Estandarizar a 'moderada' (consistente con backend)
const classifySpeedViolation = (excess: number): 'grave' | 'moderada' | 'leve' => {
    if (excess > 20) return 'grave';
    if (excess > 10) return 'moderada';
    return 'leve';
};

const mapClusterSeverity = (severity: string | undefined): 'grave' | 'moderada' | 'leve' => {
    switch (severity) {
        case 'CRITICO':
            return 'grave';
        case 'GRAVE':
            return 'moderada';
        default:
            return 'leve';
    }
};

const clusterSeverityLabel = (severity: string | undefined): string => {
    switch (severity) {
        case 'CRITICO':
            return 'Crítica';
        case 'GRAVE':
            return 'Alerta';
        case 'MODERADO':
            return 'Seguimiento';
        default:
            return 'Sin clasificar';
    }
};

const buildAlertSummary = (insights?: GeofencesInsight[]): string => {
    if (!insights || insights.length === 0) {
        return 'Sin alertas';
    }
    const accumulator: Record<GeofencesInsightSeverity, number> = {
        info: 0,
        warn: 0,
        critical: 0
    };
    insights.forEach(insight => {
        accumulator[insight.severity] = (accumulator[insight.severity] || 0) + 1;
    });
    const parts: string[] = [];
    if (accumulator.critical) parts.push(`${accumulator.critical} críticas`);
    if (accumulator.warn) parts.push(`${accumulator.warn} avisos`);
    if (accumulator.info) parts.push(`${accumulator.info} info`);
    return parts.join(' · ');
};

interface ExportData {
    heatmapData: HeatmapData;
    speedViolations: SpeedViolation[];
    blackSpotsData: BlackSpotsData;
    parksKPIs: ParksKPIs;
}

type ExtendedSpeedViolation = SpeedViolation & {
    vehicleName?: string;
    vehicleIdentifier?: string;
    vehicleId?: string;
    rotativoOn?: boolean;
    roadType?: string;
};

type KeyAggregate = {
    samples: number;
    duration: number;
    distance: number;
    rotativoOn: number;
    geofences: Set<string>;
};

/**
 * Hook personalizado para gestionar exportación de PDF del dashboard
 */
export const useDashboardExport = () => {
    const { exportEnhancedTabToPDF } = usePDFExport();
    const { getOptions } = usePDFExportOptions();
    const { data: kpisData } = useKPIsData();
    const states = kpisData?.states;
    const activity = kpisData?.activity;
    const stability = kpisData?.stability;
    const { filters } = useGlobalFilters();
    const { user: _user } = useAuth();
    const { anonymize } = useAppMode();

    const normalizedStability = useMemo(() => normalizeStabilityMetrics(stability), [stability]);
    const stateIntervals = useMemo<StateInterval[]>(() => states?.states ?? [], [states]);

    const [exporting, setExporting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const buildExportData = useCallback(
        async (
            tabIndex: number,
            exportInputs: Partial<ExportData> & { exportOptions?: PDFExportOptions }
        ): Promise<EnhancedTabExportData> => {
        const defaultSubtitle = `Generado: ${formatDateTime(new Date())}`;

        const buildPanelGeneralExport = async (): Promise<EnhancedTabExportData> => {
            const totalKm = activity?.km_total ?? 0;
            const outsideTime = states?.time_outside_formatted ?? '00:00:00';
            const rotativoPercentage = activity?.rotativo_on_percentage ?? 0;
            const drivingHours = activity?.driving_hours_formatted ?? '00:00:00';
            const totalIncidents = normalizedStability.total_incidents;
            const criticalIncidents = normalizedStability.critical;
            const moderateIncidents = normalizedStability.moderate;
            const lightIncidents = normalizedStability.light;
            const heatmapPoints = exportInputs.heatmapData?.points?.length ?? 0;

            const dominantKey = stateIntervals.reduce<StateInterval | null>((winner, interval) => {
                if (!winner) return interval;
                return interval.duration_seconds > winner.duration_seconds ? interval : winner;
            }, null);
            const dominantDetail = dominantKey ? getOperationalKeyDetail(dominantKey.key) : null;

            const kpis: EnhancedKPIData[] = [
                {
                    title: 'Horas de conducción',
                    value: drivingHours,
                    subtitle: 'Tiempo efectivo frente al volante',
                    description: 'Horas acumuladas con señal GPS válida y disponibilidad operacional.',
                    icon: '⏱️',
                    category: 'info'
                },
                {
                    title: 'Kilómetros recorridos',
                    value: formatKm(totalKm),
                    subtitle: 'Distancia consolidada',
                    description: 'Incluye todos los desplazamientos registrados en el periodo seleccionado.',
                    icon: '🛣️',
                    category: 'info'
                },
                {
                    title: 'Rotativo activo',
                    value: formatPercent(rotativoPercentage),
                    subtitle: 'Uso de señal prioritaria',
                    description: 'Porcentaje de tiempo con rotativo encendido frente al total de conducción.',
                    icon: '🚨',
                    category: rotativoPercentage >= 60 ? 'success' : 'warning'
                },
                {
                    title: 'Incidencias detectadas',
                    value: totalIncidents,
                    subtitle: 'Eventos con SI < 0.50',
                    description: `Críticas: ${criticalIncidents} · Moderadas: ${moderateIncidents} · Leves: ${lightIncidents}`,
                    icon: '⚠️',
                    category: totalIncidents > 0 ? 'danger' : 'success'
                },
                {
                    title: 'Tiempo fuera de parque',
                    value: outsideTime,
                    subtitle: 'Claves 2 + 5',
                    description: 'Tiempo total en operaciones fuera de base sin estar en taller.',
                    icon: '📍',
                    category: 'warning'
                }
            ];

            const keyRows = stateIntervals.map(interval => {
                const detail = getOperationalKeyDetail(interval.key);
                return [
                    detail.label,
                    detail.description,
                    interval.duration_formatted,
                    formatNumber(interval.count)
                ];
            });

            // ✅ CORRECCIÓN: Ya no usamos el resumen por tipo, usaremos todas las incidencias individuales
            // Mantenemos incidentRows solo para compatibilidad, pero no lo usaremos en la tabla
            const incidentRows = Object.entries(normalizedStability.por_tipo ?? {}).map(([tipo, count]) => [
                tipo.toUpperCase(),
                formatNumber(count)
            ]);

            const sections: PDFSection[] = [
                {
                    title: 'Resumen ejecutivo',
                    type: 'analysis',
                    content: `Durante el periodo analizado la flota acumuló ${drivingHours} de conducción y recorrió ${formatKm(totalKm)}. El rotativo permaneció activo ${formatPercent(rotativoPercentage)} y se detectaron ${formatNumber(totalIncidents)} incidencias (críticas ${formatNumber(criticalIncidents)}, moderadas ${formatNumber(moderateIncidents)}, leves ${formatNumber(lightIncidents)}).`
                },
                {
                    title: 'Indicadores operativos clave',
                    type: 'list',
                    content: [
                        dominantDetail ? `Clave con mayor dedicación: ${dominantDetail.label} con ${dominantKey?.duration_formatted ?? '00:00:00'} y ${formatNumber(dominantKey?.count ?? 0)} ocurrencias.` : 'Aún no hay claves registradas en el periodo seleccionado.',
                        `Cobertura GPS: ${heatmapPoints > 0 ? `${formatNumber(heatmapPoints)} muestras válidas procesadas.` : 'Sin muestras válidas en el periodo seleccionado.'}`,
                        `Tiempo fuera de parque (Claves 2 + 5): ${outsideTime}.`
                    ]
                }
            ];

            // ✅ CORRECCIÓN: Obtener TODAS las incidencias individuales del backend
            let allIncidentsRows: StabilityIncidentPdfRow[] = [];
            try {
                const params = new URLSearchParams();
                if (filters.dateRange?.start) {
                    params.append('startDate', filters.dateRange.start);
                }
                if (filters.dateRange?.end) {
                    params.append('endDate', filters.dateRange.end);
                }
                if (filters.vehicles && filters.vehicles.length > 0) {
                    filters.vehicles.forEach(id => params.append('vehicleIds[]', id));
                }
                params.append('limit', 'all'); // Obtener todas las incidencias

                logger.info('Obteniendo todas las incidencias para PDF', {
                    startDate: filters.dateRange?.start,
                    endDate: filters.dateRange?.end,
                    vehicleCount: filters.vehicles?.length || 0
                });

                const response = await apiService.get<StabilityEventListItem[]>(
                    `/api/stability-events?${params.toString()}`
                );

                const incidentsList = Array.isArray(response.data) ? response.data : [];
                if (response.success && incidentsList.length > 0) {
                    logger.info('Incidencias obtenidas para PDF', { count: incidentsList.length });
                    allIncidentsRows = incidentsList.map((event): StabilityIncidentPdfRow => {
                        const vehicleLabel = formatVehicleLabel({
                            vehicleName: event.vehicle_name || event.vehicleName,
                            vehicleId: event.vehicle_id || event.vehicleId,
                            identifier: event.vehicle_identifier || event.vehicleIdentifier
                        }, anonymize);
                        // Formatear el tipo de evento para que sea más legible
                        const eventType = (event.event_type || event.type || 'N/A').toString().replace(/_/g, ' ');
                        return [
                            vehicleLabel,
                            eventType,
                            event.si !== undefined && event.si !== null ? event.si.toFixed(2) : 'N/A',
                            formatDateTime(event.timestamp || event.createdAt || new Date().toISOString()),
                            (event.severity || 'N/A').toString().toUpperCase()
                        ];
                    });
                } else {
                    logger.warn('No se obtuvieron incidencias del backend', { response });
                }
            } catch (error) {
                logger.error('Error obteniendo todas las incidencias para PDF', { error });
            }

            const tables: EnhancedTableData[] = [];
            if (keyRows.length > 0) {
                tables.push({
                    title: 'Distribución por clave operacional',
                    headers: ['Clave', 'Descripción', 'Duración acumulada', 'Ocurrencias'],
                    rows: keyRows,
                    // ✅ CORRECCIÓN: Anchos de columna redistribuidos - más espacio para primeras columnas
                    // Ancho total disponible ~180mm, dar más espacio a Clave y Descripción
                    // Distribución: 25% Clave, 50% Descripción, 20% Duración, 5% Ocurrencias
                    columnWidths: [45, 90, 36, 9] // Total: 180mm exacto, más espacio para primeras columnas
                });
            }

            // ✅ MEJORA: Tablas de eventos categorizados por severidad
            if (allIncidentsRows.length > 0) {
                // Agrupar eventos por severidad
                const eventsBySeverity = {
                    grave: allIncidentsRows.filter(row => row[4] === 'GRAVE' || row[4] === 'CRITICAL'),
                    moderada: allIncidentsRows.filter(row => row[4] === 'MODERADA' || row[4] === 'MODERATE'),
                    leve: allIncidentsRows.filter(row => row[4] === 'LEVE' || row[4] === 'LIGHT')
                };

                // Tabla de eventos por severidad (resumen)
                tables.push({
                    title: 'Eventos por Severidad',
                    headers: ['Severidad', 'Cantidad', 'Porcentaje'],
                    rows: [
                        ['Grave', formatNumber(eventsBySeverity.grave.length), formatPercent((eventsBySeverity.grave.length / allIncidentsRows.length) * 100)],
                        ['Moderada', formatNumber(eventsBySeverity.moderada.length), formatPercent((eventsBySeverity.moderada.length / allIncidentsRows.length) * 100)],
                        ['Leve', formatNumber(eventsBySeverity.leve.length), formatPercent((eventsBySeverity.leve.length / allIncidentsRows.length) * 100)]
                    ],
                    footerText: `Total: ${formatNumber(allIncidentsRows.length)} eventos`,
                    columnWidths: [60, 50, 70]
                });

                // Tabla de eventos por tipo (agrupados)
                const eventsByType: Record<string, { grave: number; moderada: number; leve: number; total: number }> = {};
                allIncidentsRows.forEach(row => {
                    const eventType = row[1] as string;
                    const severity = row[4] as string;
                    if (!eventsByType[eventType]) {
                        eventsByType[eventType] = { grave: 0, moderada: 0, leve: 0, total: 0 };
                    }
                    eventsByType[eventType].total++;
                    if (severity === 'GRAVE' || severity === 'CRITICAL') {
                        eventsByType[eventType].grave++;
                    } else if (severity === 'MODERADA' || severity === 'MODERATE') {
                        eventsByType[eventType].moderada++;
                    } else {
                        eventsByType[eventType].leve++;
                    }
                });

                const typeTableRows = Object.entries(eventsByType)
                    .sort((a, b) => b[1].total - a[1].total)
                    .map(([type, counts]) => [
                        type,
                        formatNumber(counts.grave),
                        formatNumber(counts.moderada),
                        formatNumber(counts.leve),
                        formatNumber(counts.total)
                    ]);

                if (typeTableRows.length > 0) {
                    tables.push({
                        title: 'Eventos por Tipo',
                        headers: ['Tipo de Evento', 'Graves', 'Moderadas', 'Leves', 'Total'],
                        rows: typeTableRows,
                        footerText: `Total tipos: ${formatNumber(typeTableRows.length)}`,
                        columnWidths: [70, 25, 25, 25, 25]
                    });
                }

                // Tabla detallada de todos los eventos (si se solicita)
                tables.push({
                    title: 'Desglose de incidencias según tipo',
                    headers: ['Vehículo', 'Tipo de Evento', 'Índice SI', 'Hora Evento', 'Severidad'],
                    rows: allIncidentsRows,
                    footerText: `Total incidencias: ${formatNumber(allIncidentsRows.length)}`,
                    columnWidths: [45, 70, 20, 40, 5]
                });
            } else if (incidentRows.length > 0) {
                // Fallback: si no se pudieron obtener las incidencias individuales, mostrar resumen
                tables.push({
                    title: 'Incidencias por tipología (resumen)',
                    headers: ['Tipo de evento', 'Total'],
                    rows: incidentRows,
                    footerText: `Total incidencias: ${formatNumber(totalIncidents)}`,
                    subtitle: 'Nota: No se pudieron obtener las incidencias individuales. Mostrando resumen.',
                    columnWidths: [150, 30]
                });
            }

            // ✅ MEJORA: Generar gráficas si se solicitan
            const charts: ChartData[] = [];
            // Las opciones de exportación se pasan desde el componente que llama a exportTab
            // Por ahora generamos gráficas si hay datos disponibles
            const shouldIncludeCharts = exportInputs.exportOptions?.includeCharts !== false;
            if (shouldIncludeCharts) {
                try {
                    // Gráfica de distribución por severidad
                    if (totalIncidents > 0) {
                        const chartUrl = `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify({
                            type: 'pie',
                            data: {
                                labels: ['Graves', 'Moderadas', 'Leves'],
                                datasets: [{
                                    data: [criticalIncidents, moderateIncidents, lightIncidents],
                                    backgroundColor: ['#dc2626', '#f97316', '#eab308']
                                }]
                            },
                            options: {
                                title: {
                                    display: true,
                                    text: 'Distribución de Eventos por Severidad',
                                    fontSize: 16
                                },
                                legend: {
                                    position: 'bottom'
                                }
                            }
                        }))}`;

                        try {
                            const response = await fetch(chartUrl);
                            if (!response.ok) throw new Error(`QuickChart: ${response.status}`);
                            const blob = await response.blob();
                            const reader = new FileReader();
                            const base64Image = await new Promise<string>((resolve, reject) => {
                                reader.onloadend = () => resolve(reader.result as string);
                                reader.onerror = reject;
                                reader.readAsDataURL(blob);
                            });

                            charts.push({
                                type: 'pie',
                                title: 'Distribución de Eventos por Severidad',
                                subtitle: `Total: ${formatNumber(totalIncidents)} eventos`,
                                data: [],
                                image: base64Image
                            });
                        } catch (fetchError) {
                            logger.warn('Error obteniendo gráfica de severidad (QuickChart)', { fetchError });
                            charts.push({
                                type: 'pie',
                                title: 'Distribución de Eventos por Severidad',
                                subtitle: 'Gráfica no disponible – comprobar conexión',
                                data: []
                            });
                        }
                    }

                    // Gráfica temporal de KPIs (si hay datos de actividad)
                    if (activity && Object.keys(activity).length > 0) {
                        const chartUrl = `https://quickchart.io/chart?c=${encodeURIComponent(JSON.stringify({
                            type: 'bar',
                            data: {
                                labels: ['Horas Conducción', 'Km Recorridos', 'Rotativo %', 'Incidencias'],
                                datasets: [{
                                    label: 'Valores',
                                    data: [
                                        parseFloat(drivingHours.replace(':', '.')) || 0,
                                        totalKm / 100, // Escalar para visualización
                                        rotativoPercentage,
                                        totalIncidents
                                    ],
                                    backgroundColor: ['#3b82f6', '#10b981', '#f59e0b', '#ef4444']
                                }]
                            },
                            options: {
                                title: {
                                    display: true,
                                    text: 'KPIs Principales del Periodo',
                                    fontSize: 16
                                },
                                scales: {
                                    yAxes: [{
                                        ticks: {
                                            beginAtZero: true
                                        }
                                    }]
                                }
                            }
                        }))}`;

                        try {
                            const response = await fetch(chartUrl);
                            if (!response.ok) throw new Error(`QuickChart: ${response.status}`);
                            const blob = await response.blob();
                            const reader = new FileReader();
                            const base64Image = await new Promise<string>((resolve, reject) => {
                                reader.onloadend = () => resolve(reader.result as string);
                                reader.onerror = reject;
                                reader.readAsDataURL(blob);
                            });

                            charts.push({
                                type: 'bar',
                                title: 'KPIs Principales del Periodo',
                                subtitle: 'Resumen de métricas clave',
                                data: [],
                                image: base64Image
                            });
                        } catch (fetchError) {
                            logger.warn('Error obteniendo gráfica de KPIs (QuickChart)', { fetchError });
                            charts.push({
                                type: 'bar',
                                title: 'KPIs Principales del Periodo',
                                subtitle: 'Gráfica no disponible – comprobar conexión',
                                data: []
                            });
                        }
                    }
                } catch (error) {
                    logger.warn('Error generando gráficas para PDF del panel', { error });
                }
            }

            return {
                tabName: TAB_LABELS[0],
                tabIndex: 0,
                subtitle: defaultSubtitle,
                description: 'Visión ejecutiva del desempeño de la flota y su impacto en estabilidad operativa.',
                kpis,
                sections,
                tables,
                charts: charts.length > 0 ? charts : undefined
            };
        };

        const buildBlackSpotsExport = (): EnhancedTabExportData => {
            const dataset = exportInputs.blackSpotsData;
            const clusters = dataset?.clusters ?? [];
            const ranking = dataset?.ranking ?? [];

            const totalZones = clusters.length;
            const totalEvents = clusters.reduce((sum, cluster) => sum + (cluster.count ?? 0), 0);
            const criticalZones = clusters.filter(cluster => cluster.severity === 'CRITICO').length;
            const warningZones = clusters.filter(cluster => cluster.severity === 'GRAVE').length;
            const monitoringZones = clusters.filter(cluster => cluster.severity === 'MODERADO').length;
            const _topZone = ranking[0];

            const kpis: EnhancedKPIData[] = [
                {
                    title: 'Zonas críticas detectadas',
                    value: totalZones,
                    description: 'Clusters con densidad de eventos de inestabilidad.',
                    icon: '📍',
                    category: totalZones > 0 ? 'warning' : 'success'
                },
                {
                    title: 'Eventos totales asociados',
                    value: formatNumber(totalEvents),
                    description: 'Sumatoria de incidentes vinculados a los puntos negros identificados.',
                    icon: '⚠️',
                    category: totalEvents > 0 ? 'danger' : 'success'
                },
                {
                    title: 'Clusters críticos',
                    value: criticalZones,
                    description: 'Zonas con severidad crítica y riesgo inmediato.',
                    icon: '🛑',
                    category: criticalZones > 0 ? 'danger' : 'success'
                },
                {
                    title: 'Clusters en alerta',
                    value: warningZones,
                    description: 'Zonas que requieren seguimiento y mitigación.',
                    icon: '🟠',
                    category: warningZones > 0 ? 'warning' : 'info'
                },
                {
                    title: 'Clusters en observación',
                    value: monitoringZones,
                    description: 'Áreas con actividad leve/moderada para monitorización continua.',
                    icon: '🟡',
                    category: 'info'
                }
            ];

            const blackSpotDetails: BlackSpotDetail[] = clusters.slice(0, PDF_BLACKSPOT_LIMITS.MAX_BLACKSPOTS_IN_TABLE).map((cluster, index) => {
                const severity = mapClusterSeverity(cluster.severity);
                const matchingRank = ranking[index];
                const location = matchingRank?.location ?? `${cluster.lat.toFixed(4)}, ${cluster.lng.toFixed(4)}`;
                const total = cluster.count ?? 0;

                return {
                    rank: matchingRank?.position ?? index + 1,
                    location,
                    totalEvents: total,
                    grave: severity === 'grave' ? total : 0,
                    moderada: severity === 'moderada' ? total : 0,
                    leve: severity === 'leve' ? total : 0,
                    frequency: total,
                    dominantSeverity: severity,
                    coordinates: { lat: cluster.lat, lng: cluster.lng }
                };
            });

            const rankingRows = ranking.slice(0, PDF_BLACKSPOT_LIMITS.MAX_BLACKSPOTS_IN_TABLE).map((entry, index) => {
                const cluster = clusters[index] ?? clusters.find(candidate => {
                    const location = `${candidate.lat.toFixed(4)}, ${candidate.lng.toFixed(4)}`;
                    return location === entry.location;
                });
                const severityLabel = clusterSeverityLabel(cluster?.severity);
                return [
                    entry.position,
                    entry.location,
                    formatNumber(entry.events),
                    severityLabel
                ];
            });

            const sections: PDFSection[] = [
                {
                    title: 'Resumen ejecutivo',
                    type: 'analysis',
                    content: totalZones > 0
                        ? `Se identificaron ${formatNumber(totalZones)} zonas con concentración de incidencias (${formatNumber(criticalZones)} críticas, ${formatNumber(warningZones)} en alerta y ${formatNumber(monitoringZones)} en observación).`
                        : 'No se identificaron agrupaciones de incidencias en el periodo seleccionado.'
                },
                {
                    title: 'Acciones recomendadas',
                    type: 'list',
                    content: totalZones > 0
                        ? [
                            'Priorizar inspecciones en las zonas críticas para validar señalización, accesos y visibilidad.',
                            'Reforzar formación de conducción en áreas con excesos recurrentes y establecer límites operativos.',
                            'Compartir con Operaciones el ranking adjunto para planificar medidas correctivas y seguimiento semanal.'
                        ]
                        : ['Sin acciones pendientes: los datos no muestran concentración de incidencias en el periodo.']
                }
            ];

            const tables: EnhancedTableData[] = [];
            if (rankingRows.length > 0) {
                tables.push({
                    title: 'Ranking de puntos críticos',
                    headers: ['#', 'Ubicación', 'Eventos', 'Severidad'],
                    rows: rankingRows,
                    // ✅ CORRECCIÓN: Anchos de columna aumentados
                    columnWidths: [15, 120, 25, 40] // Total: 200mm, se escalará a 180mm
                });
            }

            return {
                tabName: TAB_LABELS[1],
                tabIndex: 1,
                subtitle: defaultSubtitle,
                description: 'Identificación y priorización de zonas con alta concentración de eventos de inestabilidad.',
                kpis,
                sections,
                blackSpots: blackSpotDetails,
                tables
            };
        };

        const buildSpeedExport = (): EnhancedTabExportData => {
            const violations = (exportInputs.speedViolations ?? []) as ExtendedSpeedViolation[];
            const total = violations.length;

            const graveCount = violations.filter(v => classifySpeedViolation(v.excess) === 'grave').length;
            // ✅ CORRECCIÓN P0: Usar 'moderada' en lugar de 'moderado'
            const moderadaCount = violations.filter(v => classifySpeedViolation(v.excess) === 'moderada').length;
            const leveCount = violations.filter(v => classifySpeedViolation(v.excess) === 'leve').length;
            const withRotativo = violations.filter(v => Boolean(v.rotativoOn)).length;
            // ✅ FASE 10.6: Para excesos de velocidad, el porcentaje de rotativo debería venir del backend
            // Por ahora usamos un cálculo temporal basado en los datos disponibles
            // TODO: Backend debe proporcionar rotativoPercentage en el endpoint de excesos de velocidad
            const rotativoRatio = total > 0 ? (withRotativo / total) * 100 : 0;
            const averageExcess = total > 0 ? violations.reduce((sum, v) => sum + v.excess, 0) / total : 0;

            const topExcess = [...violations].sort((a, b) => b.excess - a.excess)[0];

            const kpis: EnhancedKPIData[] = [
                {
                    title: 'Excesos detectados',
                    value: formatNumber(total),
                    description: 'Eventos con exceso de velocidad respecto al límite DGT.',
                    icon: '🚨',
                    category: total > 0 ? 'danger' : 'success'
                },
                {
                    title: 'Excesos graves (>20 km/h)',
                    value: graveCount,
                    description: 'Situaciones de riesgo alto que requieren acción inmediata.',
                    icon: '🛑',
                    category: graveCount > 0 ? 'danger' : 'success'
                },
                {
                    title: 'Exceso promedio',
                    value: `${formatNumber(averageExcess, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km/h`,
                    description: 'Brecha media respecto al límite permitido en el periodo.',
                    icon: '📊',
                    category: averageExcess > 15 ? 'warning' : 'success'
                },
                {
                    title: 'Eventos con rotativo ON',
                    value: formatPercent(rotativoRatio),
                    description: 'Porcentaje de excesos ocurridos con prioridad activa.',
                    icon: '⚡',
                    category: 'info'
                },
                {
                    title: 'Excesos moderados (10-20 km/h)',
                    value: moderadaCount,
                    description: 'Situaciones de riesgo medio con potencial de repetición.',
                    icon: '🟠',
                    category: 'warning'
                }
            ];

            const violationDetails: SpeedViolationDetail[] = violations.slice(0, PDF_SPEED_VIOLATION_LIMITS.MAX_VIOLATIONS_IN_TABLE).map(violation => {
                const locationLabel = `${violation.location.lat.toFixed(4)}, ${violation.location.lng.toFixed(4)}`;
                const vehicleLabel = formatVehicleLabel({
                    vehicleName: violation.vehicleName,
                    vehicleId: violation.vehicleId || violation.id,
                    identifier: violation.vehicleIdentifier
                }, anonymize);

                return {
                    timestamp: violation.timestamp instanceof Date ? violation.timestamp.toISOString() : new Date(violation.timestamp).toISOString(),
                    vehicleName: vehicleLabel,
                    location: locationLabel,
                    speed: violation.speed,
                    speedLimit: violation.speedLimit,
                    excess: violation.excess,
                    violationType: classifySpeedViolation(violation.excess),
                    rotativoOn: Boolean(violation.rotativoOn),
                    roadType: violation.roadType ?? 'No especificado',
                    coordinates: { lat: violation.location.lat, lng: violation.location.lng }
                };
            });

            const severityTable: EnhancedTableData = {
                title: 'Desglose por severidad',
                headers: ['Severidad', 'Eventos'],
                rows: [
                    ['Graves (>20 km/h)', formatNumber(graveCount)],
                    ['Moderados (10-20 km/h)', formatNumber(moderadaCount)],
                    ['Leves (0-10 km/h)', formatNumber(leveCount)]
                ],
                footerText: `Total analizado: ${formatNumber(total)}`
            };

            const topRows = violations.slice(0, Math.min(PDF_TABLE_LIMITS.MAX_ROWS_IN_TABLE, violations.length)).map((violation, index) => {
                const vehicleLabel = formatVehicleLabel({
                    vehicleName: violation.vehicleName,
                    vehicleId: violation.vehicleId || violation.id,
                    identifier: violation.vehicleIdentifier
                }, anonymize);
                return [
                    index + 1,
                    vehicleLabel,
                    formatDateTime(violation.timestamp),
                    `${formatNumber(violation.speed, { maximumFractionDigits: 1 })} km/h`,
                    `${formatNumber(violation.speedLimit, { maximumFractionDigits: 1 })} km/h`,
                    `+${formatNumber(violation.excess, { maximumFractionDigits: 1 })} km/h`,
                    violation.rotativoOn ? 'Rotativo ON' : 'Rotativo OFF'
                ];
            });

            const tables: EnhancedTableData[] = [severityTable];
            if (topRows.length > 0) {
                tables.push({
                    title: 'Top 15 excesos recientes',
                    headers: ['#', 'Vehículo', 'Fecha/Hora', 'Velocidad', 'Límite', 'Exceso', 'Estado rotativo'],
                    rows: topRows,
                    // ✅ CORRECCIÓN: Anchos de columna aumentados
                    columnWidths: [12, 60, 50, 30, 30, 30, 40] // Total: 252mm, se escalará a 180mm
                });
            }

            const sections: PDFSection[] = [
                {
                    title: 'Resumen ejecutivo',
                    type: 'analysis',
                    content: total > 0
                        ? `Se detectaron ${formatNumber(total)} excesos de velocidad. ${formatNumber(graveCount)} superaron los 20 km/h y ${formatPercent(rotativoRatio)} ocurrieron con rotativo encendido.`
                        : 'No se detectaron excesos de velocidad en el periodo seleccionado.'
                },
                {
                    title: 'Observaciones clave',
                    type: 'list',
                    content: [
                        topExcess ? `Exceso máximo registrado: ${formatNumber(topExcess.excess, { maximumFractionDigits: 1 })} km/h por ${formatVehicleLabel({
                            vehicleName: topExcess.vehicleName,
                            vehicleId: topExcess.vehicleId || topExcess.id,
                            identifier: topExcess.vehicleIdentifier
                        }, anonymize)}.` : 'Sin registros destacados.',
                        `Promedio de exceso global: ${formatNumber(averageExcess, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} km/h.`,
                        `${formatNumber(withRotativo)} eventos se produjeron con prioridad activada.`
                    ]
                }
            ];

            return {
                tabName: TAB_LABELS[2],
                tabIndex: 2,
                subtitle: 'Control de excedentes de velocidad según normativa DGT',
                description: 'Análisis detallado de excesos de velocidad clasificados por severidad, contexto operativo y rotativo.',
                kpis,
                sections,
                speedViolations: violationDetails,
                tables
            };
        };

        const buildOperationalKeysExport = (): EnhancedTabExportData => {
            const parks = exportInputs.parksKPIs ?? EMPTY_PARKS_KPIS;

            const totalClaves = stateIntervals.reduce((sum, interval) => sum + interval.count, 0);
            const dominantKey = stateIntervals.reduce<StateInterval | null>((winner, interval) => {
                if (!winner) return interval;
                return interval.duration_seconds > winner.duration_seconds ? interval : winner;
            }, null);
            const dominantDetail = dominantKey ? getOperationalKeyDetail(dominantKey.key) : null;

            const kpis: EnhancedKPIData[] = [
                {
                    title: 'Claves registradas',
                    value: formatNumber(totalClaves),
                    description: 'Eventos detectados entre claves 0, 1, 2, 3 y 5.',
                    icon: '🔑',
                    category: 'info'
                },
                {
                    title: 'Tiempo total analizado',
                    value: states?.total_time_formatted ?? '00:00:00',
                    description: 'Duración cubierta con datos válidos en el periodo filtrado.',
                    icon: '🕒',
                    category: 'info'
                },
                {
                    title: 'Tiempo fuera de parque',
                    value: states?.time_outside_formatted ?? '00:00:00',
                    description: 'Suma de claves 2 y 5. Referencia para disponibilidad operativa.',
                    icon: '🚐',
                    category: 'warning'
                },
                {
                    title: 'Salidas en emergencia',
                    value: activity?.emergency_departures ?? 0,
                    description: 'Activaciones en clave 2 registradas en el periodo.',
                    icon: '🚨',
                    category: (activity?.emergency_departures ?? 0) > 0 ? 'warning' : 'info'
                },
                {
                    title: 'Vehículos en parque',
                    value: `${formatNumber(parks.vehiclesInParks)} / ${formatNumber(parks.vehiclesInParks + parks.vehiclesOutOfParks)}`,
                    description: 'Disponibilidad actual dentro de geocercas de parque.',
                    icon: '🏠',
                    category: 'success'
                }
            ];

            const keyRows = stateIntervals.map(interval => {
                const detail = getOperationalKeyDetail(interval.key);
                return [
                    detail.label,
                    interval.duration_formatted,
                    formatNumber(interval.count),
                    detail.description
                ];
            });

            const parksSorted = [...parks.parksData].sort((a, b) => (a.id || '').localeCompare(b.id || ''));
            const parkIndexMap = new Map(parksSorted.map((p, i) => [p.id, i]));
            const parkRows = parksSorted.slice(0, 12).map(park => [
                getParkDisplayName(park, anonymize, parkIndexMap.get(park.id)),
                formatNumber(park.vehiclesCount),
                formatNumber(park.entriesToday),
                formatNumber(park.exitsToday)
            ]);

            const averageOutside = parks.averageTimeOutside > 0
                ? `${formatNumber(parks.averageTimeOutside, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} h`
                : 'Sin datos';

            const sections: PDFSection[] = [
                {
                    title: 'Resumen ejecutivo',
                    type: 'analysis',
                    content: dominantDetail
                        ? `La clave dominante fue ${dominantDetail.label} con ${dominantKey?.duration_formatted ?? '00:00:00'} acumulados y ${formatNumber(dominantKey?.count ?? 0)} ocurrencias.`
                        : 'No se detectaron claves operacionales en el periodo seleccionado.'
                },
                {
                    title: 'Observaciones clave',
                    type: 'list',
                    content: [
                        `Promedio de permanencia fuera de parque: ${averageOutside}.`,
                        `Disponibilidad en parque: ${formatNumber(parks.vehiclesInParks)} vehículos dentro / ${formatNumber(parks.vehiclesOutOfParks)} fuera.`,
                        `Entradas registradas hoy: ${formatNumber(parks.parkEntriesToday)}, salidas: ${formatNumber(parks.parkExitsToday)}.`
                    ]
                }
            ];

            const tables: EnhancedTableData[] = [];
            if (keyRows.length > 0) {
                tables.push({
                    title: 'Resumen de claves operacionales',
                    headers: ['Clave', 'Duración acumulada', 'Ocurrencias', 'Descripción'],
                    rows: keyRows,
                    // ✅ CORRECCIÓN: Anchos de columna aumentados significativamente
                    columnWidths: [40, 80, 35, 85] // Total: 240mm, se escalará a 180mm
                });
            }
            if (parkRows.length > 0) {
                tables.push({
                    title: 'Actividad por parque (últimas 24h)',
                    headers: ['Parque', 'Vehículos asignados', 'Entradas', 'Salidas'],
                    rows: parkRows,
                    subtitle: 'Incluye solo parques con actividad en el periodo consultado.',
                    // ✅ CORRECCIÓN: Anchos de columna aumentados
                    columnWidths: [100, 40, 30, 30] // Total: 200mm, se escalará a 180mm
                });
            }

            return {
                tabName: TAB_LABELS[3],
                tabIndex: 3,
                subtitle: defaultSubtitle,
                description: 'Seguimiento de claves operacionales con foco en disponibilidad, emergencias y movimientos por parque.',
                kpis,
                sections,
                tables
            };
        };

        const buildGeofencesExport = async (): Promise<EnhancedTabExportData> => {
            let report: GeofencesReport | null = null;
            try {
                report = await kpiService.getGeofencesReport();
            } catch (serviceError) {
                logger.error('Error obteniendo reporte de geocercas', { error: serviceError });
                throw new Error('No fue posible obtener el reporte de geocercas para el PDF.');
            }

            if (!report || !Array.isArray(report.vehicles) || report.vehicles.length === 0) {
                return {
                    tabName: TAB_LABELS[5],
                    tabIndex: 5,
                    subtitle: defaultSubtitle,
                    description: 'Reporte combinado de geocercas, rotativo y GPS.',
                    kpis: [
                        {
                            title: 'Reporte no disponible',
                            value: 'Sin datos',
                            description: 'El backend no entregó información para el periodo seleccionado.',
                            category: 'warning'
                        }
                    ],
                    sections: [
                        {
                            title: 'Acción sugerida',
                            type: 'text',
                            content: 'Revise si existen sesiones procesadas recientemente o intente refrescar el módulo de geocercas.'
                        }
                    ]
                };
            }

            const vehicles = report.vehicles;
            const totalVehicles = vehicles.length;
            const totalSegments = vehicles.reduce((sum, vehicle) => sum + (vehicle.segmentos?.length ?? 0), 0);
            const totalSamples = vehicles.reduce((sum, vehicle) => sum + (vehicle.resumen ?? []).reduce((acc, entry) => acc + (entry.muestras ?? 0), 0), 0);
            const insights = vehicles.flatMap(vehicle => vehicle.insights ?? []);
            const criticalInsights = insights.filter(insight => insight.severity === 'critical').length;
            const warningInsights = insights.filter(insight => insight.severity === 'warn').length;
            const infoInsights = insights.filter(insight => insight.severity === 'info').length;

            const geofenceKPIs: EnhancedKPIData[] = [
                {
                    title: 'Vehículos analizados',
                    value: totalVehicles,
                    description: 'Unidades con sesiones correlacionadas con geocercas.',
                    icon: '🚛',
                    category: 'info'
                },
                {
                    title: 'Segmentos procesados',
                    value: totalSegments,
                    description: 'Tramos validados dentro/fuera de geocercas durante el periodo.',
                    icon: '🛰️',
                    category: 'info'
                },
                {
                    title: 'Muestras GPS correlacionadas',
                    value: formatNumber(totalSamples),
                    description: 'Puntos válidos con geocerca y estado de rotativo asociado.',
                    icon: '📡',
                    category: 'info'
                },
                {
                    title: 'Alertas críticas',
                    value: criticalInsights,
                    description: 'Cobertura insuficiente, rotativo sin datos o gaps prolongados.',
                    icon: '⚠️',
                    category: criticalInsights > 0 ? 'danger' : 'success'
                }
            ];

            const sortedVehicles = [...vehicles].sort((a, b) => {
                const totalSamplesA = (a.resumen ?? []).reduce((acc, entry) => acc + (entry.muestras ?? 0), 0);
                const totalSamplesB = (b.resumen ?? []).reduce((acc, entry) => acc + (entry.muestras ?? 0), 0);
                return totalSamplesB - totalSamplesA;
            }).slice(0, 10);

            const vehicleRows = sortedVehicles.map(vehicle => {
                const resumen = vehicle.resumen ?? [];
                const samples = resumen.reduce((acc, entry) => acc + (entry.muestras ?? 0), 0);
                const duration = resumen.reduce((acc, entry) => acc + (entry.duracionSegundos ?? 0), 0);
                // ✅ FASE 10.6: Usar totalDistanceKm del backend (ya no se calcula en frontend)
                const distance = vehicle.totalDistanceKm ?? 0;
                const dominantEntry = resumen.reduce<GeofencesReportSummaryEntry | null>((winner, entry) => {
                    if (!winner) return entry;
                    return (entry.muestras ?? 0) > (winner.muestras ?? 0) ? entry : winner;
                }, null);

                const dominantLabel = dominantEntry
                    ? `${dominantEntry.clave.toUpperCase()} (${formatNumber(dominantEntry.muestras ?? 0)} muestras)`
                    : 'Sin datos';

                const v = vehicle as { id?: string; name?: string | null; plate?: string | null; licensePlate?: string | null; identifier?: string | null };
                const vehicleLabel = formatVehicleLabel({
                    id: vehicle.vehicleId || v.id,
                    vehicleName: vehicle.vehicleName != null ? vehicle.vehicleName : undefined,
                    vehicleId: vehicle.vehicleId != null ? vehicle.vehicleId : undefined,
                    name: v.name != null ? v.name : undefined,
                    plate: v.plate != null ? v.plate : undefined,
                    licensePlate: v.licensePlate != null ? v.licensePlate : undefined,
                    identifier: v.identifier != null ? v.identifier : undefined
                }, anonymize);

                const firstCell = (vehicleLabel == null || vehicleLabel === '') ? undefined : String(vehicleLabel);
                return [
                    firstCell ?? undefined,
                    formatNumber(samples),
                    formatSecondsToClock(duration),
                    formatKm(distance),
                    dominantLabel,
                    buildAlertSummary(vehicle.insights)
                ];
            });

            const keyAggregates = new Map<string, KeyAggregate>();

            vehicles.forEach(vehicle => {
                const resumen = vehicle.resumen ?? [];
                resumen.forEach(entry => {
                    const aggregate = keyAggregates.get(entry.clave) ?? {
                        samples: 0,
                        duration: 0,
                        distance: 0,
                        rotativoOn: 0,
                        geofences: new Set<string>()
                    };

                    aggregate.samples += entry.muestras ?? 0;
                    aggregate.duration += entry.duracionSegundos ?? 0;
                    aggregate.distance += entry.distanciaKm ?? 0;
                    aggregate.rotativoOn += entry.rotativoEncendido ?? 0;
                    (entry.geocercas ?? []).forEach(name => aggregate.geofences.add(name));

                    keyAggregates.set(entry.clave, aggregate);
                });
            });

            // ✅ FASE 10.6: Obtener porcentajes de rotativo del primer vehículo (o agregar de todos)
            // Por ahora usamos el primer vehículo como referencia, idealmente debería venir agregado
            const firstVehicle = vehicles[0];
            const vehicleRotativoByKey = firstVehicle?.rotativoMeasuredPercentageByKey ?? null;

            const keyRowsData = Array.from(keyAggregates.entries()).map(([clave, aggregate]) => {
                const numericKey = Number.parseInt(clave.replace(/\D/g, ''), 10);
                const detail = Number.isFinite(numericKey)
                    ? getOperationalKeyDetail(numericKey)
                    : { label: clave.toUpperCase(), description: 'Clave combinada o sin identificar.' };

                // ✅ FASE 10.6: Usar rotativoMeasuredPercentageByKey del backend
                // Mapear clave a índice en rotativoMeasuredPercentageByKey
                let rotativoRatio = 0;
                if (vehicleRotativoByKey) {
                    if (clave === 'clave2' || clave.includes('2')) {
                        rotativoRatio = vehicleRotativoByKey['2'] ?? 0;
                    } else if (clave === 'clave3' || clave.includes('3')) {
                        rotativoRatio = vehicleRotativoByKey['3'] ?? 0;
                    } else {
                        rotativoRatio = vehicleRotativoByKey.otros ?? 0;
                    }
                } else {
                    // Fallback temporal: calcular desde agregados si no hay datos del backend
                    // TODO: Backend debe proporcionar rotativoMeasuredPercentageByKey agregado
                    rotativoRatio = aggregate.samples > 0 ? (aggregate.rotativoOn / aggregate.samples) * 100 : 0;
                }

                return {
                    label: detail.label,
                    samples: aggregate.samples,
                    duration: aggregate.duration,
                    distance: aggregate.distance,
                    rotativoRatio,
                    geofences: aggregate.geofences
                };
            }).sort((a, b) => b.samples - a.samples);

            const keyRows: string[][] = keyRowsData.map((item) => [
                item.label,
                formatNumber(item.samples),
                formatSecondsToClock(item.duration),
                formatKm(item.distance),
                formatPercent(item.rotativoRatio),
                Array.from(item.geofences).slice(0, 3).join(', ') || 'N/D'
            ]);

            const topKeySummary = keyRowsData[0];

            const sections: PDFSection[] = [
                {
                    title: 'Resumen ejecutivo',
                    type: 'analysis',
                    content: `Se analizaron ${formatNumber(totalVehicles)} vehículos y ${formatNumber(totalSegments)} segmentos asociados a geocercas, con ${formatNumber(totalSamples)} muestras GPS correlacionadas.${topKeySummary ? ` La clave con mayor presencia fue ${topKeySummary.label} con ${formatNumber(topKeySummary.samples)} muestras.` : ''}`
                },
                {
                    title: 'Alertas y hallazgos',
                    type: 'list',
                    content: [
                        `${formatNumber(criticalInsights)} alertas críticas requieren revisión inmediata.`,
                        `${formatNumber(warningInsights)} avisos de cobertura o rotativo pendientes.`,
                        `${formatNumber(infoInsights)} mensajes informativos registrados en el análisis.`
                    ]
                }
            ];

            const tables: EnhancedTableData[] = [];
            if (vehicleRows.length > 0) {
                tables.push({
                    title: 'Top vehículos con mayor actividad en geocercas',
                    headers: ['Vehículo', 'Muestras', 'Duración', 'Distancia', 'Clave dominante', 'Alertas'],
                    rows: vehicleRows,
                    // ✅ CORRECCIÓN: Anchos de columna aumentados
                    columnWidths: [60, 25, 35, 35, 60, 45] // Total: 260mm, se escalará a 180mm
                });
            }
            if (keyRows.length > 0) {
                tables.push({
                    title: 'Claves operacionales dentro de geocercas',
                    headers: ['Clave', 'Muestras', 'Duración acumulada', 'Distancia', 'Rotativo ON', 'Geocercas asociadas'],
                    rows: keyRows,
                    // ✅ CORRECCIÓN: Anchos de columna aumentados significativamente
                    columnWidths: [35, 25, 75, 25, 35, 80] // Total: 275mm, se escalará a 180mm
                });
            }

            return {
                tabName: TAB_LABELS[5],
                tabIndex: 5,
                subtitle: report.generadoEn ? `Reporte generado: ${formatDateTime(report.generadoEn)}` : defaultSubtitle,
                description: 'Reporte combinado de geocercas, rotativo y GPS para validar cobertura y consistencia operacional.',
                kpis: geofenceKPIs,
                sections,
                tables
            };
        };

        switch (tabIndex) {
            case 1:
                return buildBlackSpotsExport();
            case 2:
                return buildSpeedExport();
            case 3:
                return buildOperationalKeysExport();
            case 5:
                return buildGeofencesExport();
            case 0:
            default:
                return await buildPanelGeneralExport();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filters intentionally omitted to avoid export rebuild loops
    }, [activity, normalizedStability, stateIntervals, states, anonymize]);

    const exportTab = useCallback(async (tabIndex: number, data: Partial<ExportData>) => {
        try {
            setExporting(true);
            setError(null);

            const tabLabel = TAB_LABELS[tabIndex] ?? TAB_LABELS[0];
            const exportOptions = getOptions();
            logger.info('Exportando pestaña del dashboard', { tabIndex, tabLabel, includeCharts: exportOptions.includeCharts });

            const exportPayload = await buildExportData(tabIndex, { ...data, exportOptions });
            exportPayload.exportOptions = exportOptions;
            await exportEnhancedTabToPDF(exportPayload);

            logger.info('Pestaña exportada exitosamente', { tabLabel });
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Error desconocido exportando';
            setError(errorMessage);
            logger.error('Error exportando pestaña del dashboard', { tabIndex, error: err });
            throw err;
        } finally {
            setExporting(false);
        }
    }, [buildExportData, exportEnhancedTabToPDF, getOptions]);

    const exportFullDashboard = useCallback(async (data: ExportData) => {
        try {
            setExporting(true);
            setError(null);

            logger.info('Exportando dashboard completo...');
            await exportTab(0, data);
            logger.info('Dashboard completo exportado exitosamente');
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Error exportando dashboard';
            setError(errorMessage);
            logger.error('Error exportando dashboard completo', { error: err });
            throw err;
        } finally {
            setExporting(false);
        }
    }, [exportTab]);

    return {
        exportTab,
        exportFullDashboard,
        exporting,
        error
    };
};

