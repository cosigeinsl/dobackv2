import { useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { usePDFExport } from './usePDFExport';
import { useRouteExportFunction } from './useRouteExportFunction';
import { logger } from '../utils/logger';

interface UseDashboardExportProps {
    activeTab: number;
    kpisData: any;
    heatmapData: any;
    speedViolations: any[];
    blackSpotsData: any;
    vehicleFilterLabel: string;
    selectedSessionData: {
        session: any;
        routeData: any;
    } | null;
}

export const useDashboardExport = ({
    activeTab,
    selectedSessionData
}: UseDashboardExportProps) => {
    const { exportV2PDF, isExporting } = usePDFExport();
    const exportRouteFunction = useRouteExportFunction();

    // Tab index → v2 report type mapping
    const TAB_INDEX_TO_V2: Record<number, 'dashboard' | 'blackspots' | 'speed'> = {
        0: 'dashboard',   // Estados & Tiempos
        1: 'blackspots',  // Puntos Negros
        2: 'speed',       // Velocidad
    };

    const handleExportEnhancedPDF = useCallback(async () => {
        try {
            const reportType = TAB_INDEX_TO_V2[activeTab];
            if (!reportType) {
                throw new Error(`Tab ${activeTab} no soporta exportación v2`);
            }

            logger.info('Iniciando exportación PDF v2 desde dashboard', { activeTab, reportType });
            await exportV2PDF(reportType);
            logger.info('PDF v2 exportado exitosamente', { reportType });
        } catch (error) {
            logger.error('Error exportando PDF v2:', error);
            throw error;
        }
    }, [activeTab, exportV2PDF]);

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
