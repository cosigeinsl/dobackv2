import { useCallback } from 'react';
import { usePDFExport } from './usePDFExport';
import { usePDFExportOptions } from '../contexts/PDFExportOptionsContext';
import { geocodingService } from '../services/geocodingService';
import { logger } from '../utils/logger';

interface Session {
    id: string;
    vehicleId: string;
    vehicleName: string;
    startTime: string;
    endTime: string;
    duration: string;
    distance: number;
    avgSpeed: number;
    maxSpeed: number;
    events?: any[];
}

/**
 * Hook para exportar recorridos a PDF
 * Maneja la captura del mapa, geocodificación de eventos y generación del PDF
 */
export const useRouteExportFunction = () => {
    const { exportRouteReport, captureElementEnhanced } = usePDFExport();
    const { options: exportOptions } = usePDFExportOptions();

    return useCallback(async (selectedSession: any, routeData: any, viewMode?: 'session' | 'day', allSessions?: Session[]) => {
        if (!selectedSession || !routeData) {
            logger.warn('No hay sesión o ruta seleccionada para exportar');
            return;
        }

        try {
            logger.info('Iniciando exportación de recorrido', { sessionId: selectedSession.id });

            // Capturar mapa usando html2canvas directamente sin modificar el DOM
            const mapElement = document.querySelector('.leaflet-container');
            let mapImage: string | null = null;

            if (mapElement) {
                try {
                    // Importar html2canvas dinámicamente
                    const html2canvas = (await import('html2canvas')).default;

                    // Esperar a que el mapa esté completamente renderizado
                    // Verificar que el mapa tenga contenido antes de capturar
                    let attempts = 0;
                    const maxAttempts = 10;

                    while (attempts < maxAttempts) {
                        // Verificar que el mapa tenga tiles cargados
                        const mapTiles = mapElement.querySelectorAll('.leaflet-tile');
                        const routeLine = mapElement.querySelector('.leaflet-interactive');

                        if (mapTiles.length > 0 && routeLine) {
                            logger.info('Mapa completamente renderizado', {
                                tiles: mapTiles.length,
                                hasRoute: !!routeLine,
                                attempt: attempts + 1
                            });
                            break;
                        }

                        logger.info(`Esperando renderizado del mapa... intento ${attempts + 1}/${maxAttempts}`);
                        await new Promise(resolve => setTimeout(resolve, 500));
                        attempts++;
                    }

                    // Esperar un poco más para asegurar que todo esté estable
                    await new Promise(resolve => setTimeout(resolve, 1000));

                    // ✅ Capturar el mapa con mejor configuración para que se ajuste correctamente
                    const canvas = await html2canvas(mapElement as HTMLElement, {
                        scale: 2,
                        useCORS: true,
                        allowTaint: true,
                        backgroundColor: '#ffffff',
                        logging: false,
                        width: mapElement.clientWidth,
                        height: mapElement.clientHeight,
                        scrollX: 0,
                        scrollY: 0,
                        windowWidth: mapElement.clientWidth,
                        windowHeight: mapElement.clientHeight,
                        x: 0,
                        y: 0,
                        ignoreElements: (element) => {
                            // Ignorar elementos que pueden causar problemas
                            return element.classList.contains('leaflet-control') ||
                                element.classList.contains('leaflet-popup') ||
                                element.classList.contains('leaflet-zoom-animated');
                        },
                        onclone: (clonedDoc) => {
                            // Asegurar que el mapa clonado tenga el tamaño correcto
                            const clonedMap = clonedDoc.querySelector('.leaflet-container');
                            if (clonedMap) {
                                (clonedMap as HTMLElement).style.width = `${mapElement.clientWidth}px`;
                                (clonedMap as HTMLElement).style.height = `${mapElement.clientHeight}px`;
                            }
                        }
                    });

                    mapImage = canvas.toDataURL('image/png');
                    logger.info('Mapa capturado exitosamente');
                } catch (error) {
                    logger.warn('Error capturando mapa', { error });
                }
            }

            // Preparar eventos con geocodificación usando el servicio backend (TODOS los eventos)
            logger.info('Preparando eventos para exportación con geocodificación...', { totalEvents: routeData.events.length });

            // Procesar eventos en lotes para evitar sobrecarga
            const batchSize = 10;
            const eventsWithLocations = [];

            for (let i = 0; i < routeData.events.length; i += batchSize) {
                const batch = routeData.events.slice(i, i + batchSize);
                logger.info(`Procesando lote ${Math.floor(i / batchSize) + 1}/${Math.ceil(routeData.events.length / batchSize)}`, {
                    batchStart: i,
                    batchEnd: i + batch.length
                });

                const batchResults = await Promise.all(
                    batch.map(async (event: any) => {
                        try {
                            // Usar el servicio de geocodificación que funciona a través del backend
                            const location = await geocodingService.reverseGeocode(event.lat, event.lng);

                            // Mapear severidad (soporta múltiples formatos del backend)
                            const severityLower = (event.severity || '').toLowerCase();
                            let mappedSeverity = 'leve';
                            if (severityLower === 'grave' || severityLower === 'high' || severityLower === 'critical') {
                                mappedSeverity = 'grave';
                            } else if (severityLower === 'moderada' || severityLower === 'medium') {
                                mappedSeverity = 'moderada';
                            } else if (severityLower === 'leve' || severityLower === 'low') {
                                mappedSeverity = 'leve';
                            }

                            return {
                                id: event.id,
                                lat: event.lat,
                                lng: event.lng,
                                location: location,
                                type: event.type?.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (l: string) => l.toUpperCase()) || 'Evento',
                                severity: mappedSeverity,
                                timestamp: new Date(event.timestamp)
                            };
                        } catch (error) {
                            logger.warn('Error geocodificando evento', { error, event });

                            // Mapear severidad (soporta múltiples formatos del backend)
                            const severityLower = (event.severity || '').toLowerCase();
                            let mappedSeverity = 'leve';
                            if (severityLower === 'grave' || severityLower === 'high' || severityLower === 'critical') {
                                mappedSeverity = 'grave';
                            } else if (severityLower === 'moderada' || severityLower === 'medium') {
                                mappedSeverity = 'moderada';
                            } else if (severityLower === 'leve' || severityLower === 'low') {
                                mappedSeverity = 'leve';
                            }

                            return {
                                id: event.id,
                                lat: event.lat,
                                lng: event.lng,
                                location: `${event.lat.toFixed(4)}, ${event.lng.toFixed(4)}`,
                                type: event.type?.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (l: string) => l.toUpperCase()) || 'Evento',
                                severity: mappedSeverity,
                                timestamp: new Date(event.timestamp)
                            };
                        }
                    })
                );

                eventsWithLocations.push(...batchResults);

                // Pequeña pausa entre lotes para no sobrecargar el servicio
                if (i + batchSize < routeData.events.length) {
                    await new Promise(resolve => setTimeout(resolve, 500));
                }
            }

            logger.info('Geocodificación completada', { processedEvents: eventsWithLocations.length });

            // Si es modo día completo y se solicita mapa del día completo, capturar mapa más grande
            let fullDayMapImage: string | null = null;
            if (exportOptions?.includeFullDayMap) {
                try {
                    const fullDayMapElement = document.querySelector('.leaflet-container');
                    if (fullDayMapElement) {
                        const html2canvas = (await import('html2canvas')).default;
                        await new Promise(resolve => setTimeout(resolve, 2000)); // Esperar renderizado completo
                        const canvas = await html2canvas(fullDayMapElement as HTMLElement, {
                            scale: 3,
                            useCORS: true,
                            allowTaint: true,
                            backgroundColor: '#ffffff',
                            logging: false
                        });
                        fullDayMapImage = canvas.toDataURL('image/png');
                        logger.info('Mapa del día completo capturado exitosamente');
                    }
                } catch (error) {
                    logger.warn('Error capturando mapa del día completo', { error });
                }
            }

            // Preparar datos para el PDF con nombres reales y formato correcto
            // Si es modo día completo, usar los datos del día completo
            const isDailyMode = viewMode === 'day' && exportOptions?.includeFullDayMap;

            // ✅ Formatear fechas correctamente (evitar problemas de zona horaria)
            const formatDateForExport = (dateStr: string | undefined, fallbackDate?: Date): string => {
                if (!dateStr) {
                    return fallbackDate ? fallbackDate.toISOString() : new Date().toISOString();
                }
                
                try {
                    // Si es formato YYYY-MM-DD, crear fecha en hora local
                    if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
                        const date = new Date(`${dateStr}T00:00:00`);
                        return date.toISOString();
                    }
                    
                    // Si ya es ISO, parsear y reformatear para evitar problemas UTC
                    const date = new Date(dateStr);
                    if (isNaN(date.getTime())) {
                        return fallbackDate ? fallbackDate.toISOString() : new Date().toISOString();
                    }
                    
                    return date.toISOString();
                } catch {
                    return fallbackDate ? fallbackDate.toISOString() : new Date().toISOString();
                }
            };
            
            const exportData = {
                sessionId: selectedSession.id || `day-${selectedSession.vehicleId || 'unknown'}`,
                vehicleName: selectedSession.vehicleName || `Vehículo ${selectedSession.vehicleId || 'Desconocido'}`,
                startTime: formatDateForExport(selectedSession.startTime, 
                    isDailyMode && allSessions && allSessions.length > 0
                        ? new Date(allSessions[0].startTime)
                        : undefined),
                endTime: formatDateForExport(selectedSession.endTime,
                    isDailyMode && allSessions && allSessions.length > 0
                        ? new Date(allSessions[allSessions.length - 1].endTime)
                        : undefined),
                duration: selectedSession.duration || (isDailyMode && allSessions && allSessions.length > 0
                    ? allSessions.reduce((total, s) => total + (parseInt(s.duration?.split(':')[0]) || 0) * 3600 +
                        (parseInt(s.duration?.split(':')[1]) || 0) * 60 + (parseInt(s.duration?.split(':')[2]) || 0), 0)
                    : '00:00:00'),
                distance: selectedSession.distance || (isDailyMode && allSessions && allSessions.length > 0
                    ? allSessions.reduce((total, s) => total + (s.distance || 0), 0)
                    : routeData.route.reduce((total: number, point: any) => total + (point.distance || 0), 0)),
                avgSpeed: selectedSession.avgSpeed || (isDailyMode && allSessions && allSessions.length > 0
                    ? allSessions.reduce((total, s) => total + (s.avgSpeed || 0), 0) / allSessions.length
                    : 0),
                // ✅ Filtrar velocidad máxima incorrecta (valores > 200 km/h son errores GPS)
                maxSpeed: (() => {
                    const rawMaxSpeed = selectedSession.maxSpeed || (isDailyMode && allSessions && allSessions.length > 0
                        ? Math.max(...allSessions.map(s => s.maxSpeed || 0))
                        : 0);
                    
                    // Si la velocidad máxima es > 200 km/h, calcular desde puntos GPS reales
                    if (rawMaxSpeed > 200 && routeData.route && routeData.route.length > 0) {
                        let realMaxSpeed = 0;
                        for (const point of routeData.route) {
                            if (point.speed && point.speed > 0 && point.speed < 200) {
                                realMaxSpeed = Math.max(realMaxSpeed, point.speed);
                            }
                        }
                        return realMaxSpeed > 0 ? realMaxSpeed : 0;
                    }
                    
                    return rawMaxSpeed > 0 && rawMaxSpeed < 200 ? rawMaxSpeed : 0;
                })(),
                route: routeData.route.map((point: any) => ({
                    lat: point.lat,
                    lng: point.lng,
                    speed: point.speed,
                    timestamp: new Date(point.timestamp)
                })),
                events: eventsWithLocations,
                stats: {
                    validRoutePoints: routeData.stats?.validRoutePoints || routeData.route?.length || 0,
                    validEvents: routeData.stats?.validEvents || routeData.events?.length || 0,
                    totalGpsPoints: routeData.stats?.totalGpsPoints || routeData.route?.length || 0,
                    totalEvents: routeData.stats?.totalEvents || routeData.events?.length || 0
                },
                mapImage: (exportOptions?.includeFullDayMap && fullDayMapImage) ? fullDayMapImage : (mapImage || undefined),
                // Si se solicita análisis de sesiones, incluir información adicional
                ...(exportOptions?.includeSessionAnalysis && allSessions ? {
                    dailyMode: true,
                    totalSessions: allSessions.length,
                    sessionAnalyses: allSessions.map((session: Session, index: number) => ({
                        sessionId: session.id,
                        sessionNumber: index + 1,
                        startTime: session.startTime,
                        endTime: session.endTime,
                        duration: session.duration,
                        distance: session.distance,
                        avgSpeed: session.avgSpeed,
                        maxSpeed: session.maxSpeed,
                        eventsCount: session.events?.length || 0
                    }))
                } : {})
            };

            logger.info('Llamando a exportRouteReport', {
                sessionId: exportData.sessionId,
                vehicleName: exportData.vehicleName,
                routePoints: exportData.route?.length || 0,
                eventsCount: exportData.events?.length || 0
            });

            await exportRouteReport(exportData);

            logger.info('Recorrido exportado exitosamente', { sessionId: exportData.sessionId });
        } catch (error) {
            logger.error('Error exportando recorrido', { 
                error: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? error.stack : undefined,
                sessionId: selectedSession?.id
            });
            // Re-lanzar el error para que se muestre al usuario
            throw error;
        }
    }, [captureElementEnhanced, exportRouteReport, exportOptions]);
};

