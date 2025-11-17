import {
    ChartBarIcon,
    ClockIcon,
    ExclamationTriangleIcon,
    KeyIcon,
    TruckIcon
} from '@heroicons/react/24/outline';
import React, { useEffect, useState } from 'react';
import { usePDFExportContext } from '../../../../contexts/PDFExportContext';
import { useKPIs } from '../../../../hooks/useKPIs';
import { usePDFExport } from '../../../../hooks/usePDFExport';
import { EnhancedKPIData, EnhancedTabExportData, EnhancedTableData, PDFSection } from '../../../../services/enhancedPDFExportService';
import { ActivityMetrics, EventDetail, StatesSummary } from '../../../../services/kpiService';
import { NormalizedStabilityMetrics, normalizeStabilityMetrics } from '../../../../utils/normalizeKPIs';
import { KPICard } from '../components/KPICard';

const OPERATIONAL_KEY_DETAILS: Record<number, { label: string; description: string }> = {
    0: { label: 'Clave 0 · Taller', description: 'Vehículo fuera de servicio por mantenimiento o reparación programada.' },
    1: { label: 'Clave 1 · Parque', description: 'Unidad disponible dentro del parque/estación esperando intervención.' },
    2: { label: 'Clave 2 · Emergencia en movimiento', description: 'Salida urgente con rotativo activo y prioridad de paso.' },
    3: { label: 'Clave 3 · Emergencia detenida', description: 'Intervención en el punto del incidente con recursos desplegados.' },
    5: { label: 'Clave 5 · Fuera de parque sin rotativo', description: 'Desplazamientos operativos/logísticos sin prioridad.' }
};

const getOperationalKeyDetail = (key: number) => {
    return OPERATIONAL_KEY_DETAILS[key] ?? {
        label: `Clave ${key}`,
        description: 'Clave operativa no documentada en la guía actual.'
    };
};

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

const buildKPIsExportData = (
    activity: ActivityMetrics | undefined,
    avgSpeed: number,
    states: StatesSummary | undefined,
    stability: NormalizedStabilityMetrics
): EnhancedTabExportData => {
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
            title: 'Rotativo activo',
            value: formatPercent(rotativoPercentage),
            subtitle: 'Uso de prioridad',
            description: 'Porcentaje del tiempo de conducción con rotativo encendido.',
            icon: '🚨',
            category: rotativoPercentage >= 60 ? 'success' : 'warning'
        },
        {
            title: 'Incidencias detectadas',
            value: formatNumber(totalIncidents),
            subtitle: 'SI < 0.50',
            description: `Críticas: ${formatNumber(criticalIncidents)} · Moderadas: ${formatNumber(moderateIncidents)} · Leves: ${formatNumber(lightIncidents)}`,
            icon: '⚠️',
            category: totalIncidents > 0 ? 'danger' : 'success'
        },
        {
            title: 'Tiempo fuera de parque',
            value: outsideTime,
            subtitle: 'Claves 2 + 5',
            description: 'Tiempo acumulado en operaciones fuera de base sin estar en taller.',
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
                    ? `Clave dominante: ${dominantDetail.label} (${dominantKey?.duration_formatted ?? '00:00:00'} y ${formatNumber(dominantKey?.count ?? 0)} activaciones).`
                    : 'Aún no se registran claves operativas en el periodo seleccionado.',
                `Rotativo activo el ${formatPercent(rotativoPercentage)} del tiempo de conducción.`,
                `Tiempo fuera de parque acumulado (claves 2+5): ${outsideTime}.`
            ]
        }
    ];

    const tables: EnhancedTableData[] = [];
    if (keyRows.length > 0) {
        tables.push({
            title: 'Distribución por clave operacional',
            headers: ['Clave', 'Descripción', 'Duración acumulada', 'Ocurrencias'],
            rows: keyRows
        });
    }
    if (incidentRows.length > 0) {
        tables.push({
            title: 'Incidencias por tipo de evento',
            headers: ['Tipo de evento', 'Total'],
            rows: incidentRows,
            footerText: `Total incidencias: ${formatNumber(totalIncidents)}`
        });
    }

    return {
        tabName: 'KPIs Ejecutivos',
        tabIndex: 0,
        subtitle: `Generado: ${formatDateTime(exportDate)}`,
        description: 'Visión ejecutiva con los indicadores críticos de estabilidad y desempeño operativo.',
        kpis,
        sections,
        tables
    };
};

/**
 * Tab principal de KPIs ejecutivos
 * Muestra métricas generales, claves operacionales e incidencias
 */
export const KPIsTab: React.FC = () => {
    const {
        loading,
        getStateDuration,
        states,
        activity,
        stability
    } = useKPIs();

    // ✅ Normalizar métricas de estabilidad
    const stabilityNormalized = normalizeStabilityMetrics(stability);

    // Estado para modal de eventos detallados
    const [selectedSeverity, setSelectedSeverity] = useState<'critical' | 'moderate' | 'light' | null>(null);
    const [showEventsModal, setShowEventsModal] = useState(false);

    // Hook para exportación PDF
    const { exportEnhancedTabToPDF } = usePDFExport();
    const { registerExportFunction, unregisterExportFunction, setIsExporting: setContextExporting } = usePDFExportContext();

    // Usar velocidad promedio del backend (ya calculada correctamente)
    const avgSpeed = (activity as any)?.average_speed || 0;

    // Registrar función de exportar en el contexto
    useEffect(() => {
        const handleExport = () => {
            setContextExporting(true);
            const exportData = buildKPIsExportData(activity as ActivityMetrics | undefined, avgSpeed, states as StatesSummary | undefined, stabilityNormalized);
            exportEnhancedTabToPDF(exportData).finally(() => {
                setContextExporting(false);
            });
        };

        registerExportFunction(handleExport);
        return () => {
            unregisterExportFunction();
        };
    }, [activity, states, stabilityNormalized, avgSpeed, exportEnhancedTabToPDF, registerExportFunction, unregisterExportFunction, setContextExporting]);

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

    // ✅ Función para calcular tiempo con rotativo fuera del parque (Clave 2 + Clave 3)
    const getRotativoOutsideTime = (): string => {
        const state2 = states?.states?.find(s => s.key === 2);
        const state3 = states?.states?.find(s => s.key === 3);

        const seconds2 = state2?.duration_seconds || 0;
        const seconds3 = state3?.duration_seconds || 0;
        const totalSeconds = seconds2 + seconds3;

        if (totalSeconds === 0) return '00:00:00';

        // Formato: d:h:m (días:horas:minutos) si hay días, o h:m:s si es menos de un día
        const days = Math.floor(totalSeconds / 86400);
        const hours = Math.floor((totalSeconds % 86400) / 3600);
        const minutes = Math.floor((totalSeconds % 3600) / 60);
        const seconds = totalSeconds % 60;

        if (days > 0) {
            return `${days}d:${String(hours).padStart(2, '0')}h:${String(minutes).padStart(2, '0')}m`;
        } else {
            return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
        }
    };

    return (
        <div className="relative flex w-full px-5 pt-4 pb-0 bg-white" id="kpis-tab-content" style={{ minHeight: 'auto', height: 'auto' }}>
            {loading && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-white/80 backdrop-blur-sm">
                    <div className="h-16 w-16 rounded-full border-4 border-blue-200 border-t-blue-500 animate-spin" />
                    <p className="mt-4 text-sm font-semibold text-slate-600 uppercase tracking-wide">
                        Cargando KPIs…
                    </p>
                </div>
            )}
            <div className={`grid w-full grid-cols-1 xl:grid-cols-3 gap-5 transition-opacity ${loading ? 'opacity-40 pointer-events-none' : 'opacity-100'}`} id="kpis-main-grid">
                {/* COLUMNA 1: MÉTRICAS GENERALES */}
                <div className="bg-slate-50/50 rounded-lg p-3 border-l-4 border-blue-500 shadow-sm overflow-hidden flex flex-col">
                    <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-2 flex-shrink-0">
                        <ChartBarIcon className="h-5 w-5" />
                        Métricas Generales
                    </h3>
                    <div className="grid grid-cols-1 gap-3 flex-1 overflow-hidden">
                        <KPICard
                            title="Horas de Conducción"
                            value={activity?.driving_hours_formatted || '00:00:00'}
                            icon={<ClockIcon className="h-5 w-5" />}
                            colorClass="text-blue-600"
                            subtitle="Tiempo total de conducción"
                        />
                        <KPICard
                            title="Kilómetros Recorridos"
                            value={`${activity?.km_total || 0} km`}
                            icon={<TruckIcon className="h-5 w-5" />}
                            colorClass="text-green-600"
                            subtitle="Distancia total recorrida"
                        />
                        <KPICard
                            title="Velocidad Promedio"
                            value={`${avgSpeed} km/h`}
                            icon={<ChartBarIcon className="h-5 w-5" />}
                            colorClass="text-blue-600"
                            subtitle="Velocidad media de la flota"
                        />
                    </div>
                </div>

                {/* COLUMNA 2: CLAVES OPERACIONALES */}
                <div className="bg-slate-50/50 rounded-lg p-3 border-l-4 border-orange-500 shadow-sm overflow-hidden flex flex-col">
                    <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-2 flex-shrink-0">
                        <KeyIcon className="h-5 w-5" />
                        Claves Operacionales
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 overflow-hidden">
                        <KPICard
                            title="Clave 0"
                            value={getStateDuration(0)}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-red-600"
                            subtitle="Taller"
                        />
                        <KPICard
                            title="Clave 1"
                            value={getStateDuration(1)}
                            icon={<ClockIcon className="h-5 w-5" />}
                            colorClass="text-blue-600"
                            subtitle="Parque"
                        />
                        <KPICard
                            title="Clave 2"
                            value={getStateDuration(2)}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-red-600"
                            subtitle="Emergencia en movimiento"
                        />
                        <KPICard
                            title="Clave 3"
                            value={getStateDuration(3)}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-orange-600"
                            subtitle="Emergencia parado"
                        />
                        <KPICard
                            title="Clave 5"
                            value={getStateDuration(5)}
                            icon={<ClockIcon className="h-5 w-5" />}
                            colorClass="text-green-600"
                            subtitle="Fuera de parque sin rotativo"
                        />
                        <KPICard
                            title="Tiempo con Rotativo Fuera del Parque"
                            value={getRotativoOutsideTime()}
                            icon={<ClockIcon className="h-5 w-5" />}
                            colorClass="text-slate-600"
                            subtitle="Clave 2 + Clave 3"
                        />
                    </div>
                </div>

                {/* COLUMNA 3: INCIDENCIAS */}
                <div className="bg-slate-50/50 rounded-lg p-3 border-l-4 border-red-500 shadow-sm overflow-hidden flex flex-col">
                    <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3 flex items-center gap-2 flex-shrink-0">
                        <ExclamationTriangleIcon className="h-5 w-5" />
                        Incidencias de Estabilidad
                    </h3>
                    <div className="grid grid-cols-1 gap-3 flex-1 overflow-hidden">
                        <KPICard
                            title="Graves (SI < 0.20)"
                            value={stabilityNormalized.critical}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-red-600"
                            subtitle="Alta severidad (clic para ver)"
                            onClick={() => handleIncidentClick('critical')}
                        />
                        <KPICard
                            title="Moderadas (0.20-0.35)"
                            value={stabilityNormalized.moderate}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-orange-600"
                            subtitle="Severidad media (clic para ver)"
                            onClick={() => handleIncidentClick('moderate')}
                        />
                        <KPICard
                            title="Leves (0.35-0.50)"
                            value={stabilityNormalized.light}
                            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                            colorClass="text-green-600"
                            subtitle="Baja severidad (clic para ver)"
                            onClick={() => handleIncidentClick('light')}
                        />
                    </div>
                </div>
            </div>

            {/* Modal de eventos detallados */}
            {showEventsModal && (
                <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={() => setShowEventsModal(false)}>
                    <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[80vh] overflow-hidden" onClick={(e) => e.stopPropagation()}>
                        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50">
                            <h3 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
                                <ExclamationTriangleIcon className="h-6 w-6" />
                                Eventos {selectedSeverity === 'critical' ? 'Críticos' : selectedSeverity === 'moderate' ? 'Moderados' : 'Leves'}
                                ({getSelectedEvents().length})
                            </h3>
                            <button
                                onClick={() => setShowEventsModal(false)}
                                className="text-slate-500 hover:text-slate-700 text-2xl font-bold"
                            >
                                ×
                            </button>
                        </div>
                        <div className="p-4 overflow-y-auto max-h-[calc(80vh-80px)]">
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
                                    <tbody className="bg-white divide-y divide-slate-200">
                                        {getSelectedEvents().map((evento, idx) => (
                                            <tr key={idx} className="hover:bg-slate-50">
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

