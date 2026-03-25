import { useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { usePDFExport } from './usePDFExport';
import { usePDFExportOptions } from '../contexts/PDFExportOptionsContext';
import { useRouteExportFunction } from './useRouteExportFunction';
import { useGlobalFilters } from './useGlobalFilters';
import { useAuth } from './useAuth';
import { formatSelectedVehicleLabel as _formatSelectedVehicleLabel } from '../components/kpi/utils/kpiAnalysis';
import { generateKPIAnalysisComment } from '../components/kpi/utils/kpiAnalysis';
import { logger } from '../utils/logger';
import { EnhancedKPIData, EnhancedTabExportData } from '../services/enhancedPDFExportService';
import { generateReportId } from '../utils/report/getSystemVersion';
import type { Session, SessionRoutePayloadState } from '../components/sessions/sessionsAndRoutesTypes';

interface UseDashboardExportProps {
    activeTab: number;
    kpisData: Record<string, unknown>;
    heatmapData: Record<string, unknown>;
    speedViolations: Record<string, unknown>[];
    blackSpotsData: Record<string, unknown>;
    vehicleFilterLabel: string;
    selectedSessionData: {
        session: Session;
        routeData: SessionRoutePayloadState | null;
    } | null;
}

export const useDashboardExport = ({
    activeTab,
    kpisData,
    heatmapData,
    speedViolations,
    blackSpotsData,
    vehicleFilterLabel,
    selectedSessionData
}: UseDashboardExportProps) => {
    const { exportEnhancedTabToPDF, captureElementEnhanced: _captureElementEnhanced, isExporting } = usePDFExport();
    const { getOptions } = usePDFExportOptions();
    const exportRouteFunction = useRouteExportFunction();
    const { filters } = useGlobalFilters();
    const { user } = useAuth();

    const handleExportEnhancedPDF = useCallback(async () => {
        try {
            const exportOptions = getOptions();
            logger.info('Iniciando exportación de PDF mejorado', { activeTab, filters, includeCharts: exportOptions.includeCharts });

            const appliedFilters = {
                vehicles: filters.vehicles && filters.vehicles.length > 0
                    ? `${filters.vehicles.length} vehículo(s) seleccionado(s)`
                    : 'Todos los vehículos',
                dateRange: filters.dateRange && filters.dateRange.start
                    ? `${filters.dateRange.start} a ${filters.dateRange.end || 'Hoy'}`
                    : 'Todo el período',
                rotativo: filters.rotativo !== 'all'
                    ? `Rotativo: ${filters.rotativo.toUpperCase()}`
                    : 'Rotativo: Todos',
                severity: filters.severity && filters.severity.length < 3
                    ? `Severidad: ${filters.severity.join(', ')}`
                    : 'Severidad: Todas'
            };

            const normalizedSpeedViolations = (speedViolations || []).map((v: Record<string, unknown>, idx: number) => ({
                timestamp: String(v.timestamp || v.time || new Date().toISOString()),
                vehicleName: String(v.vehicleName || v.vehicle || 'Vehículo'),
                vehicleIdentifier: v.vehicleIdentifier as string | undefined,
                vehicleLicensePlate: v.vehicleLicensePlate as string | undefined,
                location: String(v.location || (v.lat && v.lng ? `Coordenadas: ${v.lat}, ${v.lng}` : 'Ubicación no disponible')),
                speed: Number(v.speed ?? 0),
                speedLimit: Number(v.speedLimit ?? v.limit ?? 0),
                excess: Number(v.excess ?? (Number(v.speed ?? 0) - Number(v.speedLimit ?? v.limit ?? 0))),
                violationType: (['grave', 'moderada', 'leve'].includes(v.violationType as string) ? v.violationType : 'leve') as 'grave' | 'moderada' | 'leve',
                rotativoOn: Boolean(v.rotativoOn),
                roadType: String(v.roadType || 'N/D'),
                coordinates: (Number.isFinite(Number(v.lat)) && Number.isFinite(Number(v.lng)))
                    ? { lat: Number(v.lat), lng: Number(v.lng) }
                    : undefined,
                id: String(v.id || `v-${idx}`)
            }));

            const normalizedBlackSpots = ((blackSpotsData as { ranking?: Record<string, unknown>[] })?.ranking || []).map((spot, idx: number) => ({
                rank: Number(spot.rank ?? idx + 1),
                location: String(spot.location || spot.name || 'Ubicación no disponible'),
                totalEvents: Number(spot.totalEvents ?? spot.count ?? 0),
                grave: Number(spot.grave ?? 0),
                moderada: Number(spot.moderada ?? 0),
                leve: Number(spot.leve ?? 0),
                frequency: Number(spot.frequency ?? 0),
                dominantSeverity: String(spot.dominantSeverity || 'leve'),
                coordinates: ((): { lat: number; lng: number } | undefined => {
                    const coords = spot.coordinates as { lat?: unknown; lng?: unknown } | null | undefined;
                    return coords && Number.isFinite(Number(coords.lat)) && Number.isFinite(Number(coords.lng))
                        ? { lat: Number(coords.lat), lng: Number(coords.lng) }
                        : undefined;
                })()
            }));

            let exportData: EnhancedTabExportData;

            switch (activeTab) {
                case 0: { // Estados & Tiempos
                    const activity = kpisData?.activity as Record<string, unknown> | undefined;
                    const stability = kpisData?.stability as Record<string, unknown> | undefined;
                    const avgSpeed = activity?.km_total && activity?.driving_hours
                        ? (Number(activity.km_total) / Number(activity.driving_hours)).toFixed(2)
                        : '0';

                    const kpisEstados: EnhancedKPIData[] = [
                        { title: 'Horas de Conducción', value: (activity?.driving_hours_formatted as string) || '00:00', category: 'info' },
                        { title: 'Kilómetros Recorridos', value: `${Number(activity?.km_total) || 0} km`, category: 'success' },
                        { title: 'Tiempo en Parque', value: (activity?.time_in_park_formatted as string) || '00:00', category: 'info' },
                        { title: '% Rotativo', value: `${Number(activity?.rotativo_on_percentage) || 0}%`, category: 'warning' },
                        { title: 'Total Incidencias', value: Number(stability?.total_incidents) || 0, category: 'danger' },
                        { title: 'Incidencias Graves', value: Number(stability?.critical) || 0, category: 'danger' }
                    ];

                    exportData = {
                        tabName: 'Estados & Tiempos',
                        tabIndex: 0,
                        subtitle: 'Análisis Operativo de la Flota',
                        description: 'Este reporte presenta un análisis detallado de los estados operacionales y métricas de tiempo de la flota de vehículos de emergencia.',
                        kpis: kpisEstados,
                        sections: [
                            {
                                title: 'Análisis de Disponibilidad',
                                type: 'text',
                                content: `La flota ha registrado ${activity?.driving_hours_formatted || '00:00'} horas de conducción con ${activity?.km_total || 0} km recorridos. El ${activity?.rotativo_on_percentage || 0}% del tiempo operativo fue en emergencias con rotativo activo. Se detectaron ${stability?.total_incidents || 0} eventos de inestabilidad, de los cuales ${stability?.critical || 0} fueron clasificados como graves.`
                            },
                            {
                                title: 'Comentarios y Recomendaciones',
                                type: 'text',
                                content: generateKPIAnalysisComment(
                                    Number(activity?.driving_hours) || 0,
                                    Number(activity?.km_total) || 0,
                                    parseFloat(avgSpeed),
                                    Number(activity?.rotativo_on_percentage) || 0,
                                    Number(stability?.total_incidents) || 0,
                                    Number(stability?.critical) || 0
                                )
                            }
                        ],
                        tables: [{
                            title: 'Resumen operativo',
                            headers: ['Indicador', 'Valor'],
                            rows: [
                                ['Horas de conducción', activity?.driving_hours_formatted || '00:00'],
                                ['Km recorridos', `${activity?.km_total || 0} km`],
                                ['% rotativo', `${activity?.rotativo_on_percentage || 0}%`],
                                ['Incidencias totales', `${stability?.total_incidents || 0}`],
                                ['Incidencias graves', `${stability?.critical || 0}`]
                            ]
                        }],
                        filters: {
                            vehicle: vehicleFilterLabel,
                            dateRange: filters.dateRange?.start && filters.dateRange?.end ? {
                                start: new Date(filters.dateRange.start).toLocaleDateString('es-ES'),
                                end: new Date(filters.dateRange.end).toLocaleDateString('es-ES')
                            } : undefined
                        },
                        // ✅ NUEVO: Metadatos del reporte
                        reportId: generateReportId(),
                        generatedAt: new Date(),
                        generatedBy: user?.email || 'Sistema',
                        organizationName: undefined,
                        appliedFilters
                    };
                    break;
                }

                case 1: { // Puntos Negros
                    const ranking = ((blackSpotsData?.ranking || []) as Record<string, unknown>[]);
                    const totalBlackSpotsEvents = ranking.reduce((sum: number, spot: Record<string, unknown>) => sum + (Number(spot.totalEvents) || 0), 0);
                    const graveSpots = ranking.filter((spot: Record<string, unknown>) => (spot.grave as number) > 0).length;

                    const kpisPuntosNegros: EnhancedKPIData[] = [
                        {
                            title: 'Zonas Críticas Identificadas',
                            value: ranking.length,
                            category: (ranking.length > 10 ? 'warning' : 'success') as 'success' | 'warning',
                            description: 'Número total de zonas identificadas como puntos negros.'
                        },
                        {
                            title: 'Total de Eventos Registrados',
                            value: totalBlackSpotsEvents,
                            category: (totalBlackSpotsEvents > 100 ? 'danger' : 'success') as 'success' | 'danger',
                            description: 'Suma total de eventos de inestabilidad registrados en todas las zonas críticas.'
                        },
                        {
                            title: 'Zonas con Eventos Graves',
                            value: graveSpots,
                            category: 'danger',
                            description: 'Zonas que registraron al menos un evento de alta severidad.'
                        }
                    ];

                    exportData = {
                        tabName: 'Puntos Negros',
                        tabIndex: 1,
                        subtitle: 'Análisis de Zonas Críticas',
                        description: 'Análisis detallado de puntos negros identificados en la red viaria.',
                        kpis: kpisPuntosNegros,
                        sections: [{
                            title: 'Lectura rápida de riesgo',
                            type: 'text',
                            content: `Se identificaron ${ranking.length} zonas críticas con ${totalBlackSpotsEvents} eventos acumulados. ${graveSpots} zonas presentaron eventos graves.`
                        }],
                        blackSpots: normalizedBlackSpots,
                        filters: {
                            vehicle: vehicleFilterLabel,
                            dateRange: filters.dateRange?.start && filters.dateRange?.end ? {
                                start: new Date(filters.dateRange.start).toLocaleDateString('es-ES'),
                                end: new Date(filters.dateRange.end).toLocaleDateString('es-ES')
                            } : undefined
                        },
                        // ✅ NUEVO: Metadatos del reporte
                        reportId: generateReportId(),
                        generatedAt: new Date(),
                        generatedBy: user?.email || 'Sistema',
                        organizationName: undefined,
                        appliedFilters
                    };
                    break;
                }

                case 2: { // Velocidad
                    const graveViolations = speedViolations.filter((v: Record<string, unknown>) => v.violationType === 'grave');
                    const moderadaViolations = speedViolations.filter((v: Record<string, unknown>) => v.violationType === 'moderada');
                    const leveViolations = speedViolations.filter((v: Record<string, unknown>) => v.violationType === 'leve');
                    const avgExcess = speedViolations.length > 0
                        ? speedViolations.reduce((sum: number, v: Record<string, unknown>) => sum + (Number(v.speed) - Number(v.speedLimit)), 0) / speedViolations.length
                        : 0;

                    const kpisVelocidad: EnhancedKPIData[] = [
                        {
                            title: 'Total Excesos Detectados',
                            value: speedViolations.length,
                            category: (speedViolations.length > 20 ? 'danger' : 'success') as 'success' | 'danger',
                            description: 'Total de excesos de velocidad detectados durante el periodo.'
                        },
                        {
                            title: 'Excesos Graves (>20 km/h)',
                            value: graveViolations.length,
                            category: 'danger',
                            description: 'Excesos superiores a 20 km/h sobre el límite permitido.'
                        },
                        {
                            title: 'Excesos Moderados (10-20 km/h)',
                            value: moderadaViolations.length,
                            category: 'warning',
                            description: 'Excesos entre 10-20 km/h.'
                        },
                        {
                            title: 'Excesos Leves (1-10 km/h)',
                            value: leveViolations.length,
                            category: 'success',
                            description: 'Excesos de 1-10 km/h.'
                        }
                    ];

                    exportData = {
                        tabName: 'Análisis de Velocidad',
                        tabIndex: 2,
                        subtitle: 'Control de Excesos de Velocidad según Normativa DGT',
                        description: 'Análisis detallado de excesos de velocidad detectados en la flota.',
                        kpis: kpisVelocidad,
                        sections: [{
                            title: 'Lectura rápida de velocidad',
                            type: 'text',
                            content: `Se registraron ${speedViolations.length} excesos con un exceso medio de ${avgExcess.toFixed(2)} km/h.`
                        }],
                        speedViolations: normalizedSpeedViolations,
                        filters: {
                            vehicle: vehicleFilterLabel,
                            dateRange: filters.dateRange?.start && filters.dateRange?.end ? {
                                start: new Date(filters.dateRange.start).toLocaleDateString('es-ES'),
                                end: new Date(filters.dateRange.end).toLocaleDateString('es-ES')
                            } : undefined
                        },
                        // ✅ NUEVO: Metadatos del reporte
                        reportId: generateReportId(),
                        generatedAt: new Date(),
                        generatedBy: user?.email || 'Sistema',
                        organizationName: undefined,
                        appliedFilters
                    };
                    break;
                }

                default:
                    throw new Error(`Tab ${activeTab} no soporta exportación mejorada`);
            }

            // ✅ CRÍTICO: Pasar opciones de exportación para que el servicio las respete
            exportData.exportOptions = exportOptions || {
                includeKPIs: true,
                includeCharts: true,
                includeMaps: true,
                includeEvents: true,
                includeTables: true,
                includeAllEvents: true
            };

            await exportEnhancedTabToPDF(exportData);
            logger.info('PDF exportado exitosamente');
        } catch (error) {
            logger.error('Error exportando PDF:', error);
            throw error;
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- user fields stable for export metadata
    }, [activeTab, kpisData, heatmapData, speedViolations, blackSpotsData, vehicleFilterLabel, filters, exportEnhancedTabToPDF, getOptions]);

    const handleExportRoute = useCallback(async () => {
        try {
            if (selectedSessionData?.session && selectedSessionData?.routeData) {
            logger.info('Exportando sesión desde dashboard', {
                sessionId: selectedSessionData.session.id,
                hasRouteData: !!selectedSessionData.routeData
            });
            await exportRouteFunction(
                selectedSessionData.session,
                selectedSessionData.routeData,
                'session'
            );
            logger.info('Sesión exportada exitosamente');
        } else {
            logger.warn('No hay sesión seleccionada para exportar');
            toast.error('Por favor, selecciona una sesión o recorrido para exportar.');
        }
        } catch (error) {
            logger.error('Error exportando sesión desde dashboard', { error });
            toast.error(`Error al exportar: ${error instanceof Error ? error.message : 'Error desconocido'}`);
        }
    }, [selectedSessionData, exportRouteFunction]);

    return {
        handleExportEnhancedPDF,
        handleExportRoute,
        isExporting
    };
};
