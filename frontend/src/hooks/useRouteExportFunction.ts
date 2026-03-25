import { useCallback } from 'react';
import { GEOCODING_ENDPOINTS } from '../config/api';
import { useAppMode } from '../contexts/AppModeContext';
import { useAuth } from '../contexts/AuthContext';
import { usePDFExportContext } from '../contexts/PDFExportContext';
import { usePDFExportOptions } from '../contexts/PDFExportOptionsContext';
import { useGlobalFilters } from '../hooks/useGlobalFilters';
import { getVehicleDisplayName } from '../utils/displayNames';
import { logger } from '../utils/logger';
import { generateReportId } from '../utils/report/getSystemVersion';
import { usePDFExport } from './usePDFExport';

interface Session {
    id: string;
    vehicleId: string;
    vehicleName: string;
    startTime: string;
    endTime: string;
    duration: string;
    durationSeconds?: number; // ✅ Añadir durationSeconds al tipo
    distance: number;
    avgSpeed: number;
    maxSpeed: number;
    events?: unknown[];
}

/**
 * Hook para exportar recorridos a PDF
 * Maneja la captura del mapa, geocodificación de eventos y generación del PDF
 */
export const useRouteExportFunction = () => {
    const { exportRouteReport } = usePDFExport();
    const { captureElementEnhanced: _captureElementEnhanced } = usePDFExportContext();
    const { getOptions } = usePDFExportOptions();
    const { vehicles = [], filters } = useGlobalFilters();
    const { user } = useAuth();
    const { anonymize } = useAppMode();

    return useCallback(async (selectedSession: { id: string; vehicleId?: string; vehicleName?: string; startTime?: string; endTime?: string; durationSeconds?: number; duration?: string; distance?: number; avgSpeed?: number; maxSpeed?: number } | null, routeData: { route?: unknown[]; events?: unknown[]; stats?: { validRoutePoints?: number; validEvents?: number; totalGpsPoints?: number; totalEvents?: number } }, viewMode?: 'session' | 'day', allSessions?: Session[], eventDisplayMode?: 'none' | 'stability' | 'speed') => {
        const exportOptions = getOptions();
        // ✅ CORRECCIÓN: Validación más robusta con logging detallado
        logger.info('🔍 [useRouteExportFunction] Validando datos para exportación', {
            hasSelectedSession: !!selectedSession,
            hasRouteData: !!routeData,
            routeDataIsArray: Array.isArray(routeData?.route),
            routeDataRouteLength: routeData?.route?.length || 0,
            routeDataEventsLength: routeData?.events?.length || 0,
            selectedSessionId: selectedSession?.id,
            viewMode,
            eventDisplayMode,
            routeDataKeys: routeData ? Object.keys(routeData) : []
        });

        if (!selectedSession) {
            const errorMsg = 'No hay sesión seleccionada para exportar';
            logger.warn('❌ [useRouteExportFunction] ' + errorMsg);
            throw new Error(errorMsg);
        }

        if (!routeData) {
            const errorMsg = 'No hay datos de ruta para exportar';
            logger.warn('❌ [useRouteExportFunction] ' + errorMsg);
            throw new Error(errorMsg);
        }

        // ✅ CORRECCIÓN: Verificar que routeData tenga puntos válidos
        if (!Array.isArray(routeData.route) || routeData.route.length === 0) {
            const errorMsg = 'La ruta no tiene puntos GPS válidos para exportar';
            logger.warn('❌ [useRouteExportFunction] ' + errorMsg, {
                routeDataType: typeof routeData.route,
                routeDataRouteLength: routeData.route?.length || 0,
                routeDataKeys: Object.keys(routeData)
            });
            throw new Error(errorMsg);
        }

        try {
            logger.info('✅ [useRouteExportFunction] Iniciando exportación de recorrido', {
                sessionId: selectedSession.id,
                viewMode,
                eventDisplayMode,
                routePoints: routeData.route?.length || 0,
                events: routeData.events?.length || 0
            });

            // ✅ CORRECCIÓN: Capturar el mapa específico de sesiones usando ID único
            // ✅ CORRECCIÓN: Usar el mismo selector simple que BlackSpotsTab y SpeedAnalysisTab
            const mapElement = document.querySelector('.comparison-shared-map .leaflet-container') || document.querySelector('.leaflet-container');

            logger.info('Buscando elemento del mapa', {
                hasSessionsRouteMap: !!document.querySelector('#sessions-route-map-container'),
                hasRouteMapContainer: !!document.querySelector('.route-map-container'),
                hasComparatorMap: !!document.querySelector('.comparison-shared-map .leaflet-container'),
                hasLeafletContainer: !!document.querySelector('.leaflet-container'),
                foundMapElement: !!mapElement,
                eventDisplayMode
            });

            // ✅ CORRECCIÓN: Log del contexto de eventos para debugging
            logger.info('Capturando mapa según contexto', {
                eventDisplayMode,
                hasMapElement: !!mapElement,
                routePoints: routeData.route?.length || 0,
                eventsCount: routeData.events?.length || 0
            });
            let mapImage: string | null = null;

            // ✅ SOLUCIÓN EXHAUSTIVA: Intentar múltiples métodos de captura
            // El problema: html2canvas no captura correctamente Polylines SVG de Leaflet
            // Solución: Probar TODOS los métodos posibles y usar el primero que funcione
            if (routeData.route && routeData.route.length > 0) {
                try {
                    const validPoints = (routeData.route as Record<string, unknown>[]).filter((p) =>
                        p.lat && p.lng &&
                        !isNaN(Number(p.lat)) && !isNaN(Number(p.lng)) &&
                        Number(p.lat) >= -90 && Number(p.lat) <= 90 &&
                        Number(p.lng) >= -180 && Number(p.lng) <= 180
                    );

                    if (validPoints.length > 0) {
                        logger.info('🔬 Iniciando captura con múltiples métodos', {
                            routePoints: validPoints.length,
                            events: routeData.events?.length || 0
                        });

                        // Obtener instancia del mapa Leaflet
                        const win = window as unknown as { sessionsRouteMap?: unknown; L?: { map?: { _instances?: unknown[] }; latLngBounds?: (coords: [number, number][]) => { isValid: () => boolean; pad: (n: number) => unknown }; fitBounds?: (b: unknown, o: object) => void; invalidateSize?: () => void } };
                        let leafletMap: unknown = win.sessionsRouteMap;
                        if (!leafletMap && win.L?.map?._instances) {
                            const allMaps = win.L.map._instances as unknown[];
                            for (const map of allMaps) {
                                const container = (map as { getContainer: () => HTMLElement }).getContainer();
                                if (mapElement && (container === mapElement || container.contains(mapElement as Node))) {
                                    leafletMap = map;
                                    break;
                                }
                            }
                        }

                        // Ajustar mapa a los bounds de la ruta (para métodos que lo necesiten)
                        if (leafletMap && win.L?.latLngBounds) {
                            const coords = validPoints.map((p) => [Number(p.lat), Number(p.lng)] as [number, number]);
                            const bounds = win.L.latLngBounds(coords);
                            if (bounds.isValid()) {
                                (leafletMap as { fitBounds: (b: unknown, o: object) => void; invalidateSize?: () => void }).fitBounds(bounds.pad(0.1), {
                                    padding: [50, 50],
                                    animate: false,
                                    maxZoom: 15
                                });
                                (leafletMap as { invalidateSize?: () => void }).invalidateSize?.();
                                await new Promise(resolve => setTimeout(resolve, 1000));
                            }
                        }

                        // Preparar eventos para los métodos
                        const events = (routeData.events as Record<string, unknown>[] || []).map((e) => ({
                            lat: e.lat as number,
                            lng: e.lng as number,
                            type: e.type as string,
                            severity: e.severity as string
                        })).filter((e) => e.lat && e.lng);

                        // Preparar puntos de ruta
                        const routePoints = validPoints.map((p) => ({
                            lat: p.lat as number,
                            lng: p.lng as number
                        }));

                        // Importar y usar el sistema de múltiples métodos
                        const { captureWithAllMethods } = await import('../utils/mapCaptureMethods');

                        mapImage = await captureWithAllMethods(
                            routePoints,
                            events,
                            {
                                width: 1200,
                                height: 800,
                                padding: 50,
                                mapElement: mapElement as HTMLElement || null,
                                leafletMap: (leafletMap || null) as import('leaflet').Map | null
                            }
                        );

                        if (mapImage) {
                            logger.info('✅✅✅ MAPA CAPTURADO EXITOSAMENTE ✅✅✅', {
                                imageLength: mapImage.length,
                                method: 'Sistema de múltiples métodos - ver logs anteriores para método específico'
                            });
                        } else {
                            logger.warn('⚠️ Todos los métodos de captura fallaron, el PDF se generará sin mapa');
                        }
                    }
                } catch (error: unknown) {
                    const err = error as { message?: string; stack?: string };
                    logger.error('❌ Error en sistema de captura múltiple', {
                        error: err?.message || error,
                        stack: err?.stack
                    });
                }
            }

            // ✅ OPTIMIZADO: Preparar eventos con geocodificación usando endpoint batch del backend
            logger.info('Preparando eventos para exportación con geocodificación batch...', { totalEvents: routeData.events?.length ?? 0 });

            type EventWithLocation = { id: string; lat: number; lng: number; location?: string; type: string; severity: string; timestamp: Date };
            const eventsWithLocations: EventWithLocation[] = [];

            // ✅ Función helper para mapear severidad
            const mapSeverity = (severity: string): string => {
                const severityLower = (severity || '').toLowerCase();
                if (severityLower === 'grave' || severityLower === 'high' || severityLower === 'critical') {
                    return 'grave';
                } else if (severityLower === 'moderada' || severityLower === 'medium') {
                    return 'moderada';
                }
                return 'leve';
            };

            // ✅ Función helper para formatear tipo de evento
            const formatEventType = (type: string): string => {
                return type?.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (l: string) => l.toUpperCase()) || 'Evento';
            };

            // ✅ Usar endpoint batch para geocodificar coordenadas únicas (máximo 100 por request)
            const MAX_BATCH_SIZE = 100;

            // Obtener coordenadas únicas (muchos eventos pueden tener la misma coordenada)
            const uniqueCoordinates = new Map<string, { lat: number; lng: number }>();
            const coordinateToEvents = new Map<string, Record<string, unknown>[]>();

            (routeData.events as Record<string, unknown>[] || []).forEach((event) => {
                const lat = Number(event.lat);
                const lng = Number(event.lng);
                const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
                if (!uniqueCoordinates.has(key)) {
                    uniqueCoordinates.set(key, { lat, lng });
                }
                if (!coordinateToEvents.has(key)) {
                    coordinateToEvents.set(key, []);
                }
                const arr = coordinateToEvents.get(key);
                if (arr) arr.push(event);
            });

            const coordinatesArray = Array.from(uniqueCoordinates.values());

            // Procesar en lotes de máximo 100 coordenadas
            for (let i = 0; i < coordinatesArray.length; i += MAX_BATCH_SIZE) {
                const batch = coordinatesArray.slice(i, i + MAX_BATCH_SIZE);
                logger.info(`Geocodificando batch ${Math.floor(i / MAX_BATCH_SIZE) + 1}/${Math.ceil(coordinatesArray.length / MAX_BATCH_SIZE)}`, {
                    batchSize: batch.length,
                    totalUniqueCoordinates: coordinatesArray.length
                });

                try {
                    const response = await fetch(GEOCODING_ENDPOINTS.REVERSE_BATCH, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({ coordinates: batch })
                    });

                    if (response.ok) {
                        const data = await response.json();

                        if (data.results && Array.isArray(data.results)) {
                            // Mapear resultados a eventos
                            data.results.forEach((result: Record<string, unknown>, resultIndex: number) => {
                                if (resultIndex < batch.length) {
                                    const coord = batch[resultIndex];
                                    const key = `${coord.lat.toFixed(4)},${coord.lng.toFixed(4)}`;
                                    const eventsForCoord = coordinateToEvents.get(key) || [];

                                    eventsForCoord.forEach((event) => {
                                        // ✅ CORRECCIÓN: Usar formato "Coordenadas: lat, lng" si falla geocodificación
                                        const eLat = event.lat as number;
                                        const eLng = event.lng as number;
                                        const location = result.success && result.address
                                            ? result.address as string
                                            : `Coordenadas: ${eLat.toFixed(4)}, ${eLng.toFixed(4)}`;
                                        eventsWithLocations.push({
                                            id: event.id as string,
                                            lat: eLat,
                                            lng: eLng,
                                            location: location,
                                            type: formatEventType(event.type as string),
                                            severity: mapSeverity(event.severity as string),
                                            timestamp: new Date(event.timestamp as string)
                                        });
                                    });
                                }
                            });

                            logger.debug(`Batch ${Math.floor(i / MAX_BATCH_SIZE) + 1} completado: ${data.cached}/${data.total} desde caché`);
                        }
                    } else {
                        logger.warn('Error en geocodificación batch, usando fallback', { status: response.status });
                        // Fallback: usar coordenadas para este batch
                        batch.forEach((coord) => {
                            const key = `${coord.lat.toFixed(4)},${coord.lng.toFixed(4)}`;
                            const eventsForCoord = coordinateToEvents.get(key) || [];

                            eventsForCoord.forEach((event) => {
                                // ✅ CORRECCIÓN: Usar formato "Coordenadas: lat, lng" en lugar de solo números
                                const eLat2 = event.lat as number;
                                const eLng2 = event.lng as number;
                                eventsWithLocations.push({
                                    id: event.id as string,
                                    lat: eLat2,
                                    lng: eLng2,
                                    location: `Coordenadas: ${eLat2.toFixed(4)}, ${eLng2.toFixed(4)}`,
                                    type: formatEventType(event.type as string),
                                    severity: mapSeverity(event.severity as string),
                                    timestamp: new Date(event.timestamp as string)
                                });
                            });
                        });
                    }
                } catch (error) {
                    logger.error('Error en geocodificación batch, usando fallback', { error });
                    // Fallback: usar coordenadas para este batch
                    batch.forEach((coord) => {
                        const key = `${coord.lat.toFixed(4)},${coord.lng.toFixed(4)}`;
                        const eventsForCoord = coordinateToEvents.get(key) || [];

                        eventsForCoord.forEach((event) => {
                            // ✅ CORRECCIÓN: Usar formato "Coordenadas: lat, lng" en lugar de solo números
                            const eLat3 = event.lat as number;
                            const eLng3 = event.lng as number;
                            eventsWithLocations.push({
                                id: event.id as string,
                                lat: eLat3,
                                lng: eLng3,
                                location: `Coordenadas: ${eLat3.toFixed(4)}, ${eLng3.toFixed(4)}`,
                                type: formatEventType(event.type as string),
                                severity: mapSeverity(event.severity as string),
                                timestamp: new Date(event.timestamp as string)
                            });
                        });
                    });
                }
            }

            logger.info('Geocodificación batch completada', {
                processedEvents: eventsWithLocations.length,
                totalEvents: routeData.events?.length ?? 0,
                uniqueCoordinates: coordinatesArray.length
            });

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

            // ✅ CORRECCIÓN: Usar ID legible y asegurar formato de duración correcto
            const normalizeDuration = (duration: string | number | undefined): string => {
                if (!duration) return '00:00:00';

                // Si es número (segundos), formatear
                if (typeof duration === 'number') {
                    const hours = Math.floor(duration / 3600);
                    const minutes = Math.floor((duration % 3600) / 60);
                    const seconds = duration % 60;
                    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
                }

                // Si es string, verificar formato
                if (typeof duration === 'string') {
                    // Si ya está en formato HH:MM:SS, devolverlo
                    if (duration.match(/^\d{2}:\d{2}:\d{2}$/)) {
                        return duration;
                    }
                    // Si está en formato "Xh Ym", convertir
                    if (duration.match(/^\d+h\s+\d+m$/)) {
                        const match = duration.match(/(\d+)h\s+(\d+)m/);
                        if (match) {
                            const hours = parseInt(match[1]);
                            const minutes = parseInt(match[2]);
                            return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:00`;
                        }
                    }
                    // Si está en formato "HH:MM:SS" con posibles espacios
                    const cleaned = duration.trim();
                    if (cleaned.match(/^\d{1,2}:\d{2}:\d{2}$/)) {
                        const parts = cleaned.split(':');
                        return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}:${parts[2].padStart(2, '0')}`;
                    }
                }

                return '00:00:00';
            };

            // ✅ CORRECCIÓN: Obtener identificador y matrícula del vehículo desde el contexto
            const getVehicleDisplayInfo = (vehicleId: string): { identifier: string; licensePlate: string; displayText: string } => {
                if (!vehicleId) {
                    logger.warn('⚠️ [getVehicleDisplayInfo] vehicleId vacío');
                    return { identifier: 'N/A', licensePlate: 'N/A', displayText: 'Vehículo Desconocido' };
                }
                const vehicleRaw = vehicles.find(v => v.id === vehicleId);
                type VehicleInfo = { id?: string; identifier?: string; name?: string | null; licensePlate?: string; plate?: string; plateNumber?: string };
                const vehicle = vehicleRaw as VehicleInfo | undefined;
                const displayName = vehicle ? getVehicleDisplayName(vehicle as { id: string; name?: string | null }, anonymize) : 'Vehículo Desconocido';
                if (anonymize) {
                    return { identifier: displayName, licensePlate: 'N/A', displayText: displayName };
                }
                const identifier = vehicle?.identifier ||
                    (vehicle?.name && /^\d+\.\d+$/.test(vehicle.name!) ? vehicle.name : null) ||
                    vehicle?.id?.substring(0, 8) ||
                    'N/A';
                const licensePlate = vehicle?.licensePlate ||
                    vehicle?.plate ||
                    vehicle?.plateNumber ||
                    'N/A';
                const displayText = licensePlate !== 'N/A' && licensePlate ? `${identifier} - ${licensePlate}` : identifier;
                
                logger.info('🔍 [getVehicleDisplayInfo] Buscando vehículo', {
                    vehicleId,
                    found: !!vehicle,
                    vehicleName: displayName,
                    identifier,
                    licensePlate,
                    displayText,
                    totalVehicles: vehicles.length,
                    vehicleKeys: vehicle ? Object.keys(vehicle) : []
                });
                
                if (!vehicle) {
                    logger.warn('⚠️ [getVehicleDisplayInfo] No se encontró vehículo con ID', { vehicleId, availableIds: vehicles.map(v => v.id) });
                }
                
                return { identifier, licensePlate, displayText };
            };

            // ✅ Formatear fecha legible
            const formatDateReadable = (dateStr: string): string => {
                try {
                    const date = new Date(dateStr);
                    return date.toLocaleDateString('es-ES', {
                        day: '2-digit',
                        month: '2-digit',
                        year: 'numeric'
                    });
                } catch {
                    return dateStr;
                }
            };

            // ✅ CORRECCIÓN: SIEMPRE usar getVehicleDisplayInfo directamente, no confiar en selectedSession.vehicleName
            const vehicleInfo = getVehicleDisplayInfo(selectedSession.vehicleId || '');
            const sessionDate = selectedSession.startTime ? formatDateReadable(selectedSession.startTime) :
                (selectedSession.endTime ? formatDateReadable(selectedSession.endTime) : '');
            const sessionId = sessionDate ? `${vehicleInfo.identifier}_${sessionDate}` : vehicleInfo.identifier;

            // ✅ CORRECCIÓN: Calcular duración correctamente - verificar todos los casos
            let finalDuration = '00:00:00';

            // Log para debugging
            logger.info('🔍 Calculando duración', {
                hasDurationSeconds: selectedSession.durationSeconds !== undefined,
                durationSeconds: selectedSession.durationSeconds,
                hasDuration: !!selectedSession.duration,
                duration: selectedSession.duration,
                isDailyMode,
                allSessionsCount: allSessions?.length || 0,
                routeDataPoints: routeData.route?.length || 0
            });

            // ✅ PRIORIDAD 1: Calcular desde timestamps GPS si durationSeconds es 0 o no está disponible
            if (routeData.route && routeData.route.length > 0) {
                // ✅ CORRECCIÓN: Ordenar puntos por timestamp y usar el mínimo y máximo, no el primero y último
                const pointsWithTimestamps = (routeData.route as Record<string, unknown>[])
                    .filter((p) => p.timestamp)
                    .map((p) => ({
                        ...p,
                        timestamp: new Date(p.timestamp as string)
                    }))
                    .filter((p) => !isNaN(p.timestamp.getTime()))
                    .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

                logger.info('🔍 Intentando calcular duración desde GPS', {
                    totalPoints: routeData.route.length,
                    pointsWithTimestamps: pointsWithTimestamps.length,
                    firstTimestamp: pointsWithTimestamps[0]?.timestamp,
                    lastTimestamp: pointsWithTimestamps[pointsWithTimestamps.length - 1]?.timestamp
                });

                if (pointsWithTimestamps.length >= 2) {
                    try {
                        const startTime = pointsWithTimestamps[0].timestamp;
                        const endTime = pointsWithTimestamps[pointsWithTimestamps.length - 1].timestamp;
                        const durationSeconds = Math.max(0, Math.floor((endTime.getTime() - startTime.getTime()) / 1000));
                        logger.info('🔍 Duración calculada desde timestamps ordenados', {
                            startTime: startTime.toISOString(),
                            endTime: endTime.toISOString(),
                            durationSeconds,
                            isValid: !isNaN(durationSeconds) && durationSeconds > 0
                        });
                        if (durationSeconds > 0 && !isNaN(durationSeconds)) {
                            finalDuration = normalizeDuration(durationSeconds);
                            logger.info('✅ Duración calculada desde timestamps GPS', {
                                durationSeconds,
                                finalDuration,
                                startTime: startTime.toISOString(),
                                endTime: endTime.toISOString()
                            });
                        } else {
                            logger.warn('⚠️ Duración calculada desde GPS es inválida', { durationSeconds });
                        }
                    } catch (error) {
                        logger.error('❌ Error calculando duración desde timestamps GPS', { error });
                    }
                } else {
                    logger.warn('⚠️ No hay suficientes puntos con timestamps válidos', {
                        totalPoints: routeData.route.length,
                        pointsWithTimestamps: pointsWithTimestamps.length
                    });
                }
            }

            // ✅ PRIORIDAD 2: Si no se calculó desde GPS y hay durationSeconds válido, usarlo
            if (finalDuration === '00:00:00' && selectedSession.durationSeconds !== undefined && selectedSession.durationSeconds > 0) {
                finalDuration = normalizeDuration(selectedSession.durationSeconds);
                logger.info('✅ Duración calculada desde durationSeconds', { durationSeconds: selectedSession.durationSeconds, finalDuration });
            }
            // ✅ PRIORIDAD 3: Si no se calculó y hay duration string válido, usarlo
            else if (finalDuration === '00:00:00' && selectedSession.duration && selectedSession.duration !== '00:00:00' && selectedSession.duration !== '0h 0m') {
                finalDuration = normalizeDuration(selectedSession.duration);
                logger.info('✅ Duración calculada desde duration', { duration: selectedSession.duration, finalDuration });
            }
            // ✅ PRIORIDAD 4: Si es modo día completo, calcular desde todas las sesiones
            else if (finalDuration === '00:00:00' && isDailyMode && allSessions && allSessions.length > 0) {
                const totalSeconds = allSessions.reduce((total, s) => {
                    if (s.durationSeconds !== undefined && s.durationSeconds > 0) {
                        return total + s.durationSeconds;
                    }
                    if (s.duration) {
                        const parts = s.duration.split(':');
                        const seconds = (parseInt(parts[0]) || 0) * 3600 +
                            (parseInt(parts[1]) || 0) * 60 +
                            (parseInt(parts[2]) || 0);
                        return total + seconds;
                    }
                    return total;
                }, 0);
                if (totalSeconds > 0) {
                    finalDuration = normalizeDuration(totalSeconds);
                    logger.info('✅ Duración calculada desde todas las sesiones', { totalSeconds, finalDuration });
                }
            }

            if (finalDuration === '00:00:00') {
                logger.warn('⚠️ No se pudo calcular la duración, usando 00:00:00', {
                    selectedSession: {
                        duration: selectedSession.duration,
                        durationSeconds: selectedSession.durationSeconds,
                        hasStartTime: !!selectedSession.startTime,
                        hasEndTime: !!selectedSession.endTime
                    },
                    routeDataPoints: routeData.route?.length || 0
                });
            }

            const exportData = {
                sessionId, // ✅ ID legible
                vehicleName: vehicleInfo.displayText, // ✅ Identificador y matrícula
                vehicleIdentifier: vehicleInfo.identifier, // ✅ Identificador numérico
                vehicleLicensePlate: vehicleInfo.licensePlate, // ✅ Matrícula
                startTime: formatDateForExport(selectedSession.startTime,
                    isDailyMode && allSessions && allSessions.length > 0
                        ? new Date(allSessions[0].startTime)
                        : undefined),
                endTime: formatDateForExport(selectedSession.endTime,
                    isDailyMode && allSessions && allSessions.length > 0
                        ? new Date(allSessions[allSessions.length - 1].endTime)
                        : undefined),
                duration: finalDuration, // ✅ Duración normalizada en formato HH:MM:SS
                distance: selectedSession.distance || (isDailyMode && allSessions && allSessions.length > 0
                    ? allSessions.reduce((total, s) => total + (s.distance || 0), 0)
                    : (routeData.route as Record<string, unknown>[]).reduce((total: number, point) => total + (Number(point.distance) || 0), 0)),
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
                        for (const rawPoint of routeData.route) {
                            const point = rawPoint as Record<string, unknown>;
                            const spd = Number(point.speed);
                            if (spd && spd > 0 && spd < 200) {
                                realMaxSpeed = Math.max(realMaxSpeed, spd);
                            }
                        }
                        return realMaxSpeed > 0 ? realMaxSpeed : 0;
                    }

                    return rawMaxSpeed > 0 && rawMaxSpeed < 200 ? rawMaxSpeed : 0;
                })(),
                route: (routeData.route as Record<string, unknown>[]).map((point) => ({
                    lat: point.lat as number,
                    lng: point.lng as number,
                    speed: point.speed as number,
                    timestamp: new Date(point.timestamp as string)
                })),
                events: eventsWithLocations,
                stats: {
                    validRoutePoints: routeData.stats?.validRoutePoints || routeData.route?.length || 0,
                    validEvents: routeData.stats?.validEvents || routeData.events?.length || 0,
                    totalGpsPoints: routeData.stats?.totalGpsPoints || routeData.route?.length || 0,
                    totalEvents: routeData.stats?.totalEvents || routeData.events?.length || 0
                },
                mapImage: (exportOptions?.includeFullDayMap && fullDayMapImage) ? fullDayMapImage : (mapImage || undefined),
                // ✅ Pasar todas las imágenes de mapa para comparación
                allMapImages: (routeData as Record<string, unknown>).allMapImages || undefined,
                // ✅ Fase 1.5: Datos de estabilidad para gráficas SI, Roll/Pitch, Angular
                stabilityChartData: (routeData as Record<string, unknown>).stabilityChartData || undefined,
                // ✅ Narrativas del día (expandir sección Narrativas antes de exportar para incluirlas)
                narrativas: (routeData as Record<string, unknown>).narrativas || undefined,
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
                } : {}),
                exportOptions: exportOptions ? { ...exportOptions } : undefined,
                // Metadatos para portada unificada
                reportId: generateReportId(),
                generatedAt: new Date(),
                generatedBy: user?.name || user?.email || '',
                organizationName: user?.organizationName || '',
                filters: {
                    vehicle: vehicleInfo.displayText,
                    dateRange: filters?.dateRange?.start && (filters.dateRange.end || filters.dateRange.start)
                        ? {
                            start: new Date(filters.dateRange.start).toLocaleDateString('es-ES'),
                            end: new Date(filters.dateRange.end || filters.dateRange.start).toLocaleDateString('es-ES')
                        }
                        : undefined
                }
            };

            logger.info('Llamando a exportRouteReport', {
                sessionId: exportData.sessionId,
                vehicleName: exportData.vehicleName,
                duration: exportData.duration,
                durationSeconds: selectedSession.durationSeconds,
                routePoints: exportData.route?.length || 0,
                eventsCount: exportData.events?.length || 0,
                selectedSessionDuration: selectedSession.duration,
                selectedSessionDurationSeconds: selectedSession.durationSeconds
            });

            await exportRouteReport(exportData);

            logger.info('Recorrido exportado exitosamente', { sessionId: exportData.sessionId });
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);
            const errorStack = error instanceof Error ? error.stack : undefined;

            logger.error('❌ [useRouteExportFunction] Error exportando recorrido', {
                error: errorMessage,
                stack: errorStack,
                sessionId: selectedSession?.id,
                hasRouteData: !!routeData,
                routeDataRouteLength: routeData?.route?.length || 0,
                viewMode,
                eventDisplayMode
            });

            logger.error('❌ [useRouteExportFunction] Error completo:', {
                message: errorMessage,
                stack: errorStack,
                error,
                sessionId: selectedSession?.id,
                routeData: routeData ? {
                    hasRoute: !!routeData.route,
                    routeLength: routeData.route?.length || 0,
                    hasEvents: !!routeData.events,
                    eventsLength: routeData.events?.length || 0,
                    keys: Object.keys(routeData)
                } : null
            });

            // Re-lanzar el error para que se muestre al usuario
            throw error;
        }
    }, [exportRouteReport, getOptions, vehicles, user, filters, anonymize]);
};

