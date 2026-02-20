import { useCallback, useMemo, useState } from 'react';
import { enhancedPDFExportService, EnhancedTabExportData } from '../services/enhancedPDFExportService';
import { pdfExportService, TabExportData } from '../services/pdfExportService';
import { reportApi, ReportGenerationResult, MultiSessionReportOptions, ReportDateRange } from '../services/reportApiService';
import { logger } from '../utils/logger';
import { useAppMode } from '../contexts/AppModeContext';
import { useAuth } from './useAuth';
import { getVehicleDisplayName } from '../utils/displayNames';
import { useGlobalFilters } from './useGlobalFilters';

// ── V2 Report Type mapping ──
export type V2ReportType = 'session' | 'comparison' | 'dashboard' | 'speed' | 'blackspots' | 'kpis' | 'events';

const TAB_TO_REPORT_TYPE: Record<string, V2ReportType> = {
    'Estados & Tiempos': 'dashboard',
    'Estados y Tiempos': 'dashboard',
    'Panel de Control': 'dashboard',
    'Panel General': 'dashboard',
    'Informe Diario Operativo': 'dashboard',
    'Puntos Negros': 'blackspots',
    'Puntos Negros - Zonas Críticas': 'blackspots',
    'Análisis de Velocidad': 'speed',
    'Tendencias KPIs': 'kpis',
    'KPIs Avanzados': 'kpis',
    'Reporte Geocercas + Rotativo + GPS': 'events',
    'Eventos de Estabilidad': 'events',
    'Claves Operacionales': 'dashboard',
    'Geocercas': 'events',
};

const formatVehicleFilterLabel = (selectedIds?: string[], vehiclesList?: any[], anonymize = false) => {
    if (!selectedIds || selectedIds.length === 0) {
        return undefined;
    }

    const labels = selectedIds
        .map(id => {
            const vehicle = vehiclesList?.find(v => v.id === id);
            if (!vehicle) {
                return id;
            }
            const name = getVehicleDisplayName(vehicle, anonymize);
            const plate = vehicle.licensePlate || vehicle.plate;
            if (name && plate) {
                return `${name} (${plate})`;
            }
            return name || plate || id;
        })
        .filter(Boolean);

    return labels.length > 0 ? labels.join(', ') : undefined;
};

export const usePDFExport = () => {
    const [isExporting, setIsExporting] = useState(false);
    const [exportError, setExportError] = useState<string | null>(null);
    const { filters, vehicles } = useGlobalFilters();
    const { user } = useAuth();
    const { anonymize } = useAppMode();
    const vehicleFilterLabel = useMemo(
        () => formatVehicleFilterLabel(filters.vehicles, vehicles, anonymize),
        [filters.vehicles, vehicles, anonymize]
    );

    /**
     * Exporta una pestaña específica a PDF
     */
    const exportTabToPDF = useCallback(async (exportData: TabExportData) => {
        try {
            setIsExporting(true);
            setExportError(null);

            // Agregar filtros globales al exportData
            exportData.filters = {
                ...exportData.filters,
                vehicle: vehicleFilterLabel,
                dateRange: filters.dateRange?.start && filters.dateRange?.end ? {
                    start: new Date(filters.dateRange.start).toLocaleDateString('es-ES'),
                    end: new Date(filters.dateRange.end).toLocaleDateString('es-ES')
                } : undefined
            };

            await pdfExportService.generateTabPDF(exportData);

            logger.info('PDF exportado exitosamente', { tabName: exportData.tabName });
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Error desconocido al exportar PDF';
            setExportError(errorMessage);
            logger.error('Error exportando PDF', { error });
            throw error;
        } finally {
            setIsExporting(false);
        }
    }, [filters]);

    /**
     * Exporta el dashboard completo a PDF
     */
    const exportFullDashboard = useCallback(async (tabsData: TabExportData[]) => {
        try {
            setIsExporting(true);
            setExportError(null);

            // Agregar filtros a todas las pestañas
            const tabsWithFilters = tabsData.map(tab => ({
                ...tab,
                filters: {
                    ...tab.filters,
                    vehicle: vehicleFilterLabel,
                    dateRange: filters.dateRange?.start && filters.dateRange?.end ? {
                        start: new Date(filters.dateRange.start).toLocaleDateString('es-ES'),
                        end: new Date(filters.dateRange.end).toLocaleDateString('es-ES')
                    } : undefined
                }
            }));

            await pdfExportService.generateFullDashboardPDF(tabsWithFilters);

            logger.info('Dashboard completo exportado exitosamente');
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Error desconocido al exportar dashboard completo';
            setExportError(errorMessage);
            logger.error('Error exportando dashboard completo', { error });
            throw error;
        } finally {
            setIsExporting(false);
        }
    }, [filters]);

    /**
     * Captura un elemento HTML y lo prepara para exportación
     */
    const captureElement = useCallback(async (elementId: string): Promise<string | null> => {
        try {
            return await pdfExportService.captureElement(elementId);
        } catch (error) {
            logger.error('Error capturando elemento', { elementId, error });
            return null;
        }
    }, []);

    /**
     * Captura múltiples elementos HTML
     */
    const captureElements = useCallback(async (elementIds: string[]): Promise<{ [key: string]: string }> => {
        try {
            return await pdfExportService.captureElements(elementIds);
        } catch (error) {
            logger.error('Error capturando elementos', { elementIds, error });
            return {};
        }
    }, []);

    /**
     * Exporta datos a CSV
     */
    const exportToCSV = useCallback((data: any[], filename: string) => {
        try {
            pdfExportService.exportToCSV(data, filename);
            logger.info('Datos exportados a CSV', { filename });
        } catch (error) {
            logger.error('Error exportando a CSV', { error });
            throw error;
        }
    }, []);

    /**
     * Exporta datos a Excel
     */
    const exportToExcel = useCallback(async (data: any[], filename: string) => {
        try {
            await pdfExportService.exportToExcel(data, filename);
            logger.info('Datos exportados a Excel', { filename });
        } catch (error) {
            logger.error('Error exportando a Excel', { error });
            throw error;
        }
    }, []);

    /**
     * Exporta una pestaña con el servicio mejorado
     */
    const BIG_PDF_THRESHOLD = 500;

    const exportEnhancedTabToPDF = useCallback(async (exportData: EnhancedTabExportData) => {
        try {
            if (exportData.exportOptions?.includeAllEvents) {
                const totalItems =
                    (exportData.speedViolations?.length ?? 0) +
                    (exportData.blackSpots?.length ?? 0) +
                    (exportData.timelineEvents?.length ?? 0);
                if (totalItems > BIG_PDF_THRESHOLD && !window.confirm('El PDF puede ser muy grande y tardar varios minutos. ¿Continuar?')) {
                    return;
                }
            }

            setIsExporting(true);
            setExportError(null);

            exportData.filters = {
                ...exportData.filters,
                vehicle: vehicleFilterLabel,
                dateRange: filters.dateRange?.start && filters.dateRange?.end ? {
                    start: new Date(filters.dateRange.start).toLocaleDateString('es-ES'),
                    end: new Date(filters.dateRange.end).toLocaleDateString('es-ES')
                } : undefined
            };

            exportData.generatedBy = user?.name || user?.email || 'Usuario';

            await enhancedPDFExportService.generateEnhancedTabPDF(exportData);

            logger.info('PDF mejorado exportado exitosamente', { tabName: exportData.tabName });
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Error desconocido al exportar PDF';
            setExportError(errorMessage);
            logger.error('Error exportando PDF mejorado', { error });
            throw error;
        } finally {
            setIsExporting(false);
        }
    }, [filters, user]);

    /**
     * Captura elemento con el servicio mejorado (mayor calidad)
     */
    const captureElementEnhanced = useCallback(async (elementId: string, scale: number = 3): Promise<string | null> => {
        try {
            return await enhancedPDFExportService.captureElement(elementId, scale);
        } catch (error) {
            logger.error('Error capturando elemento mejorado', { elementId, error });
            return null;
        }
    }, []);

    /**
     * Exporta reporte individual de un vehículo
     */
    const exportVehicleReport = useCallback(async (vehicleData: {
        vehicleName: string;
        vehicleId: string;
        totalEvents: number;
        speedViolations: any[];
        stabilityEvents?: any[];
        period: { start: string; end: string };
        stats: {
            totalKm: number;
            totalHours: string;
            avgSpeed: number;
            rotativoPercentage: number;
        };
    }) => {
        try {
            setIsExporting(true);
            setExportError(null);

            await enhancedPDFExportService.generateVehicleReport(vehicleData);

            logger.info('PDF de vehiculo exportado exitosamente', { vehicleName: vehicleData.vehicleName });
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Error desconocido al exportar vehiculo';
            setExportError(errorMessage);
            logger.error('Error exportando PDF de vehiculo', { error });
            throw error;
        } finally {
            setIsExporting(false);
        }
    }, []);

    /**
     * Exporta reporte de recorrido completo con mapa
     */
    const exportRouteReport = useCallback(async (routeData: {
        sessionId: string;
        vehicleName: string;
        startTime: string;
        endTime: string;
        duration: string;
        distance: number;
        avgSpeed: number;
        maxSpeed: number;
        route: Array<{ lat: number; lng: number; speed: number; timestamp: Date }>;
        events: Array<{ id: string; lat: number; lng: number; type: string; severity: string; timestamp: Date; location?: string }>;
        stats: {
            validRoutePoints: number;
            validEvents: number;
            totalGpsPoints: number;
            totalEvents: number;
        };
        mapImage?: string;
    }) => {
        try {
            setIsExporting(true);
            setExportError(null);

            await enhancedPDFExportService.generateRouteReport(routeData);

            logger.info('PDF de recorrido exportado exitosamente', { sessionId: routeData.sessionId });
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Error desconocido al exportar recorrido';
            setExportError(errorMessage);
            logger.error('Error exportando PDF de recorrido', { error });
            throw error;
        } finally {
            setIsExporting(false);
        }
    }, []);

    // ── V2 Backend PDF Engine methods ──

    /**
     * Builds the v2 multi-session options from global filters.
     */
    const buildV2Options = useCallback((): MultiSessionReportOptions => {
        const opts: MultiSessionReportOptions = {};
        if (filters.dateRange?.start && filters.dateRange?.end) {
            opts.dateRange = {
                from: filters.dateRange.start,
                to: filters.dateRange.end,
            } as ReportDateRange;
        }
        if (filters.vehicles?.length) {
            opts.vehicleIds = filters.vehicles;
        }
        return opts;
    }, [filters]);

    /**
     * Genera PDF v2 por tipo de informe (backend-only, sin jsPDF).
     * Usa reportApi.generateAndDownload que genera + descarga en un solo paso.
     */
    const exportV2PDF = useCallback(async (
        reportType: V2ReportType,
        extraOptions?: Record<string, any>
    ): Promise<ReportGenerationResult> => {
        try {
            setIsExporting(true);
            setExportError(null);

            const baseOptions = buildV2Options();
            const options = { ...baseOptions, ...extraOptions };

            logger.info('usePDFExport: generating v2 PDF', { reportType, options });

            const result = await reportApi.generateAndDownload(reportType, options);

            if (!result.success) {
                throw new Error(result.error || 'Error desconocido al generar PDF v2');
            }

            logger.info('usePDFExport: v2 PDF generated and downloaded', { reportType });
            return result;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Error desconocido al exportar PDF v2';
            setExportError(errorMessage);
            logger.error('usePDFExport: v2 PDF export failed', { reportType, error });
            throw error;
        } finally {
            setIsExporting(false);
        }
    }, [buildV2Options]);

    /**
     * Genera PDF de sesión individual via v2 backend.
     */
    const exportSessionPDF = useCallback(async (sessionId: string): Promise<ReportGenerationResult> => {
        try {
            setIsExporting(true);
            setExportError(null);

            logger.info('usePDFExport: generating session PDF v2', { sessionId });

            const result = await reportApi.generateAndDownload('session', { sessionId });

            if (!result.success) {
                throw new Error(result.error || 'Error al generar PDF de sesión');
            }

            return result;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Error desconocido al exportar sesión';
            setExportError(errorMessage);
            logger.error('usePDFExport: session PDF v2 failed', { sessionId, error });
            throw error;
        } finally {
            setIsExporting(false);
        }
    }, []);

    /**
     * Genera PDF comparativo via v2 backend.
     */
    const exportComparisonPDF = useCallback(async (
        sessionIdA: string,
        sessionIdB: string
    ): Promise<ReportGenerationResult> => {
        try {
            setIsExporting(true);
            setExportError(null);

            logger.info('usePDFExport: generating comparison PDF v2', { sessionIdA, sessionIdB });

            const result = await reportApi.generateAndDownload('comparison', { sessionIdA, sessionIdB });

            if (!result.success) {
                throw new Error(result.error || 'Error al generar PDF comparativo');
            }

            return result;
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : 'Error desconocido al exportar comparación';
            setExportError(errorMessage);
            logger.error('usePDFExport: comparison PDF v2 failed', { sessionIdA, sessionIdB, error });
            throw error;
        } finally {
            setIsExporting(false);
        }
    }, []);

    /**
     * Resuelve tipo de informe v2 a partir de tabName y genera PDF.
     * Útil para migrar exportEnhancedTabToPDF sin cambiar la estructura del caller.
     */
    const exportTabV2 = useCallback(async (
        tabName: string,
        extraOptions?: Record<string, any>
    ): Promise<ReportGenerationResult> => {
        const reportType = TAB_TO_REPORT_TYPE[tabName];
        if (!reportType) {
            const err = `Tab "${tabName}" no tiene mapeo a tipo de informe v2`;
            logger.warn('usePDFExport: unmapped tab for v2', { tabName });
            setExportError(err);
            return { success: false, error: err };
        }
        return exportV2PDF(reportType, extraOptions);
    }, [exportV2PDF]);

    return {
        isExporting,
        exportError,
        exportTabToPDF,
        exportFullDashboard,
        captureElement,
        captureElements,
        exportToCSV,
        exportToExcel,
        // Funciones legacy mejoradas (jsPDF client-side)
        exportEnhancedTabToPDF,
        captureElementEnhanced,
        exportVehicleReport,
        exportRouteReport,
        // ── V2 Backend PDF Engine ──
        exportV2PDF,
        exportSessionPDF,
        exportComparisonPDF,
        exportTabV2,
    };
};
