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
 * Hook legacy para exportar recorridos a PDF profesional (cliente) con mapas/eventos completos.
 */
export const useRouteExportFunction = () => {
    const { exportRouteReport } = usePDFExport();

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
            logger.info('[useRouteExportFunction] Exportando sesión via motor legacy', {
                sessionId,
                routePoints: routeData.route?.length || 0,
                events: routeData.events?.length || 0
            });

            await exportRouteReport({
                sessionId,
                vehicleName: selectedSession.vehicleName || selectedSession.vehicleId || 'Vehículo',
                startTime: selectedSession.startTime || selectedSession.startDateIso || '',
                endTime: selectedSession.endTime || selectedSession.endDateIso || '',
                duration: selectedSession.duration || '',
                distance: Number(selectedSession.distance || 0),
                avgSpeed: Number(selectedSession.avgSpeed || 0),
                maxSpeed: Number(selectedSession.maxSpeed || 0),
                route: (routeData.route || []).map((point: any) => ({
                    lat: point.lat,
                    lng: point.lng,
                    speed: Number(point.speed || 0),
                    timestamp: new Date(point.timestamp || point.time || Date.now())
                })),
                events: (routeData.events || []).map((event: any) => ({
                    id: event.id || `${event.type || 'event'}-${event.timestamp || Date.now()}`,
                    lat: event.lat,
                    lng: event.lng,
                    type: event.type || 'EVENT',
                    severity: event.severity || 'LEVE',
                    timestamp: new Date(event.timestamp || Date.now()),
                    location: event.location
                })),
                stats: {
                    validRoutePoints: routeData.route?.length || 0,
                    validEvents: routeData.events?.length || 0,
                    totalGpsPoints: routeData.route?.length || 0,
                    totalEvents: routeData.events?.length || 0
                }
            });

            logger.info('[useRouteExportFunction] Sesión exportada exitosamente via legacy', { sessionId });
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error('[useRouteExportFunction] Error exportando sesión via legacy', {
                error: errorMessage,
                sessionId: selectedSession?.id
            });
            throw error;
        }
    }, [exportRouteReport]);
};
