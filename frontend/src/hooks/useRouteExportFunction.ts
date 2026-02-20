import { useCallback } from 'react';
import { logger } from '../utils/logger';
import { usePDFExport } from './usePDFExport';

interface Session {
    id: string;
    vehicleId: string;
    vehicleName: string;
    startTime: string;
    endTime: string;
    duration: string;
    durationSeconds?: number;
    distance: number;
    avgSpeed: number;
    maxSpeed: number;
    events?: any[];
}

/**
 * Hook para exportar recorridos a PDF via v2 backend engine.
 * El backend se encarga de mapas, geocodificación y generación del PDF.
 */
export const useRouteExportFunction = () => {
    const { exportSessionPDF } = usePDFExport();

    return useCallback(async (selectedSession: any, routeData: any, _viewMode?: 'session' | 'day', _allSessions?: Session[], _eventDisplayMode?: 'none' | 'stability' | 'speed') => {
        if (!selectedSession) {
            const errorMsg = 'No hay sesión seleccionada para exportar';
            logger.warn('[useRouteExportFunction] ' + errorMsg);
            throw new Error(errorMsg);
        }

        if (!routeData) {
            const errorMsg = 'No hay datos de ruta para exportar';
            logger.warn('[useRouteExportFunction] ' + errorMsg);
            throw new Error(errorMsg);
        }

        try {
            const sessionId = selectedSession.id || selectedSession.sessionId;
            logger.info('[useRouteExportFunction] Exportando sesión via PDF v2 backend', {
                sessionId,
                routePoints: routeData.route?.length || 0,
                events: routeData.events?.length || 0
            });

            await exportSessionPDF(sessionId);

            logger.info('[useRouteExportFunction] Sesión exportada exitosamente via v2', { sessionId });
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('[useRouteExportFunction] Error exportando sesión via v2', {
                error: errorMessage,
                sessionId: selectedSession?.id
            });
            throw error;
        }
    }, [exportSessionPDF]);
};
