import {
    ArrowsPointingInIcon,
    ArrowsPointingOutIcon
} from '@heroicons/react/24/outline';
import { Box } from '@mui/material';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import React, { useEffect, useRef, useMemo, useState, useCallback } from 'react';
import { logger } from '../../utils/logger';

// Extender la interfaz Window para incluir propiedades globales
declare global {
    interface Window {
        currentPopup?: L.Popup;
        mapInstance?: L.Map;
        routeBounds?: L.LatLngBounds;
        popupIsOpen?: boolean;
    }
}

// CSS personalizado para popups de eventos
const customPopupStyles = `
<style>
.custom-event-popup .leaflet-popup-content-wrapper {
    border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.15);
    border: 2px solid #e0e0e0;
    padding: 0;
    overflow: hidden;
}

.custom-event-popup .leaflet-popup-content {
    margin: 0;
    padding: 0;
    width: auto !important;
    max-width: 450px;
    max-height: 600px;
    overflow-y: auto;
}

.custom-event-popup .leaflet-popup-tip {
    background: white;
    border: 2px solid #e0e0e0;
    border-top: none;
    border-right: none;
}

.custom-event-popup .leaflet-popup-close-button {
    display: none;
}

.segment-marker-container {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
}

.segment-label-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 2px 6px;
    border-radius: 9999px;
    background: rgba(255, 255, 255, 0.95);
    color: #1f2937;
    font-size: 11px;
    font-weight: 700;
    border: 1px solid rgba(15, 23, 42, 0.12);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);
    min-width: 22px;
}
</style>
`;

// Inyectar estilos en el documento
if (typeof document !== 'undefined' && !document.getElementById('custom-popup-styles')) {
    const styleElement = document.createElement('div');
    styleElement.id = 'custom-popup-styles';
    styleElement.innerHTML = customPopupStyles;
    document.head.appendChild(styleElement);
}

// Configuración de iconos personalizados para Leaflet
const createCustomIcon = (color: string, iconType: 'route' | 'alert' | 'start' | 'end', label?: string) => {
    const iconMap = {
        route: '📍',
        alert: '⚠️',
        start: '⚪', // Cambiado de 🟢 a ⚪ para gris claro
        end: '⚫' // Cambiado de 🔴 a ⚫ para gris oscuro
    };

    return L.divIcon({
        className: 'custom-marker',
        html: `
            <div class="segment-marker-container">
                <div style="
                    background-color: ${color};
                    width: 30px;
                    height: 30px;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    border: 3px solid white;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
                    font-size: 16px;
                ">
                    ${iconMap[iconType]}
                </div>
                ${label ? `<div class="segment-label-badge">${label}</div>` : ''}
            </div>
        `,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        popupAnchor: [0, -15]
    });
};

interface RoutePoint {
    lat: number;
    lng: number;
    speed: number;
    timestamp: Date | string;
    sessionId?: string;
}

interface EventPoint {
    id: string;
    lat?: number;
    lng?: number;
    type: string;
    severity: string;
    timestamp: Date | string;
    si?: number;
    roll?: number;
    ay?: number;
    gx?: number;
    speed?: number;
    rotativoState?: number;
    gpsTimeDiff?: number;
}

interface RouteMapComponentProps {
    center: [number, number];
    zoom: number;
    height: string;
    route: RoutePoint[];
    events: EventPoint[];
    vehicleName: string;
}

interface RouteSegment {
    startPoint: RoutePoint;
    endPoint: RoutePoint;
    startTime: Date;
    endTime: Date;
    durationMs: number;
    distanceMeters: number;
}

const SEGMENT_TIME_GAP_MS = 15 * 60 * 1000; // 15 minutos

const toDate = (value: Date | string | undefined): Date | null => {
    if (!value) {
        return null;
    }
    if (value instanceof Date) {
        return new Date(value.getTime());
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const getTimestamp = (point: RoutePoint | undefined): number | null => {
    if (!point) {
        return null;
    }
    const date = toDate(point.timestamp);
    return date ? date.getTime() : null;
};

const haversineDistance = (a: RoutePoint, b: RoutePoint): number => {
    const R = 6371000; // Radio de la Tierra en metros
    const lat1 = a.lat * Math.PI / 180;
    const lat2 = b.lat * Math.PI / 180;
    const dLat = (b.lat - a.lat) * Math.PI / 180;
    const dLon = (b.lng - a.lng) * Math.PI / 180;

    const sinDLat = Math.sin(dLat / 2);
    const sinDLon = Math.sin(dLon / 2);

    const calc = sinDLat * sinDLat +
        Math.cos(lat1) * Math.cos(lat2) *
        sinDLon * sinDLon;
    const c = 2 * Math.atan2(Math.sqrt(calc), Math.sqrt(1 - calc));
    return R * c;
};

const formatDuration = (ms: number): string => {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
        return `${hours}h ${minutes.toString().padStart(2, '0')}m`;
    }
    if (minutes > 0) {
        return `${minutes}m ${seconds.toString().padStart(2, '0')}s`;
    }
    return `${seconds}s`;
};

const formatDistance = (meters: number): string => {
    if (meters >= 1000) {
        return `${(meters / 1000).toFixed(1)} km`;
    }
    return `${Math.round(meters)} m`;
};

const buildRouteSegments = (route: RoutePoint[]): RouteSegment[] => {
    if (!route || route.length === 0) {
        return [];
    }

    const segments: RouteSegment[] = [];
    let segmentStartIndex = 0;

    const finalizeSegment = (startIndex: number, endIndex: number) => {
        if (startIndex > endIndex || !route[startIndex] || !route[endIndex]) {
            return;
        }

        const startPoint = route[startIndex];
        const endPoint = route[endIndex];
        const startTime = toDate(startPoint.timestamp);
        const endTime = toDate(endPoint.timestamp);

        if (!startTime || !endTime) {
            return;
        }

        let distanceMeters = 0;
        for (let i = startIndex + 1; i <= endIndex; i++) {
            const prev = route[i - 1];
            const curr = route[i];
            if (!prev || !curr) {
                continue;
            }
            distanceMeters += haversineDistance(prev, curr);
        }

        segments.push({
            startPoint,
            endPoint,
            startTime,
            endTime,
            durationMs: Math.max(0, endTime.getTime() - startTime.getTime()),
            distanceMeters
        });
    };

    for (let i = 1; i < route.length; i++) {
        const prevTimestamp = getTimestamp(route[i - 1]);
        const currTimestamp = getTimestamp(route[i]);

        if (prevTimestamp === null || currTimestamp === null) {
            continue;
        }

        const timeDiff = Math.abs(currTimestamp - prevTimestamp);
        if (timeDiff > SEGMENT_TIME_GAP_MS) {
            finalizeSegment(segmentStartIndex, i - 1);
            segmentStartIndex = i;
        }
    }

    finalizeSegment(segmentStartIndex, route.length - 1);
    return segments;
};

const RouteMapComponent: React.FC<RouteMapComponentProps> = ({
    center,
    zoom,
    height,
    route,
    events,
    vehicleName
}) => {
    const mapRef = useRef<L.Map | null>(null);
    const mapContainerRef = useRef<HTMLDivElement | null>(null);
    const isInitializingRef = useRef<boolean>(false);
    const initTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const lastRouteHashRef = useRef<string>('');
    const [isFullscreen, setIsFullscreen] = useState(false);
    const initialCenterRef = useRef<[number, number]>(center);
    const initialZoomRef = useRef<number>(zoom);

    // Crear un hash de los datos para detectar cambios reales
    const routeHash = useMemo(() => {
        if (!route || route.length === 0) return '';
        // Usar longitud + primer punto + último punto como hash
        const first = route[0];
        const last = route[route.length - 1];
        return `${route.length}-${first?.lat}-${first?.lng}-${last?.lat}-${last?.lng}-${events?.length || 0}`;
    }, [route, events]);

    // Actualizar referencias de centro y zoom iniciales
    useEffect(() => {
        initialCenterRef.current = center;
        initialZoomRef.current = zoom;
    }, [center, zoom]);

    // Manejar pantalla completa
    const handleFullscreen = useCallback(() => {
        if (!mapContainerRef.current) return;

        if (!document.fullscreenElement) {
            mapContainerRef.current.requestFullscreen().then(() => {
                setIsFullscreen(true);
                // Redimensionar mapa después de entrar en pantalla completa
                setTimeout(() => {
                    if (mapRef.current) {
                        mapRef.current.invalidateSize();
                    }
                }, 100);
            }).catch((err) => {
                logger.error('Error entrando en pantalla completa:', err);
            });
        } else {
            document.exitFullscreen().then(() => {
                setIsFullscreen(false);
                // Redimensionar mapa después de salir de pantalla completa
                setTimeout(() => {
                    if (mapRef.current) {
                        mapRef.current.invalidateSize();
                    }
                }, 100);
            }).catch((err) => {
                logger.error('Error saliendo de pantalla completa:', err);
            });
        }
    }, []);

    // Manejar reset de vista
    const handleResetView = useCallback(() => {
        if (mapRef.current) {
            mapRef.current.setView(initialCenterRef.current, initialZoomRef.current, {
                animate: true,
                duration: 0.5
            });
        }
    }, []);

    // Detectar cambios en fullscreen
    useEffect(() => {
        const handleFullscreenChange = () => {
            setIsFullscreen(!!document.fullscreenElement);
            if (mapRef.current) {
                setTimeout(() => {
                    mapRef.current?.invalidateSize();
                }, 100);
            }
        };

        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => {
            document.removeEventListener('fullscreenchange', handleFullscreenChange);
        };
    }, []);

    // Log de debugging
    logger.info('RouteMapComponent renderizado', {
        center,
        zoom,
        routeLength: route?.length,
        eventsLength: events?.length,
        vehicleName,
        routeHash
    });

    useEffect(() => {
        logger.info('RouteMapComponent useEffect ejecutado', {
            hasRoute: !!route,
            routeLength: route?.length,
            hasMapContainer: !!mapContainerRef.current,
            isInitializing: isInitializingRef.current,
            routeHash,
            lastRouteHash: lastRouteHashRef.current
        });

        // Solo inicializar si tenemos datos de ruta
        if (!route || route.length === 0) {
            logger.warn('RouteMapComponent: No hay datos de ruta, saltando inicialización');
            // Limpiar mapa si había datos antes
            if (mapRef.current) {
                try {
                    mapRef.current.remove();
                } catch (e) {
                    logger.warn('Error removing map:', e);
                }
                mapRef.current = null;
            }
            lastRouteHashRef.current = '';
            return;
        }

        // Si el hash no cambió, no hacer nada (evitar re-inicializaciones innecesarias)
        if (routeHash === lastRouteHashRef.current && mapRef.current) {
            logger.info('RouteMapComponent: Datos no han cambiado, saltando re-inicialización');
            return;
        }

        if (!mapContainerRef.current) {
            logger.warn('RouteMapComponent: No hay contenedor del mapa');
            return;
        }

        // Si está inicializando, esperar a que termine
        if (isInitializingRef.current) {
            logger.info('RouteMapComponent: Esperando a que termine la inicialización anterior');
            // Cancelar timeout anterior y esperar un poco más
            if (initTimeoutRef.current) {
                clearTimeout(initTimeoutRef.current);
            }
            initTimeoutRef.current = setTimeout(() => {
                // Reintentar después de un delay
                if (routeHash !== lastRouteHashRef.current) {
                    logger.info('RouteMapComponent: Reintentando después de esperar');
                    // Forzar re-ejecución del efecto
                    lastRouteHashRef.current = '';
                }
            }, 500);
            return;
        }

        logger.info('RouteMapComponent: Iniciando creación del mapa');
        // Marcar como inicializando y actualizar hash
        isInitializingRef.current = true;
        lastRouteHashRef.current = routeHash;

        // Cancelar cualquier timeout pendiente
        if (initTimeoutRef.current) {
            clearTimeout(initTimeoutRef.current);
            initTimeoutRef.current = null;
        }

        // Limpiar mapa existente con mejor manejo de errores
        if (mapRef.current) {
            try {
                // Verificar si el mapa está en el DOM antes de removerlo
                if (mapContainerRef.current && mapContainerRef.current.contains(mapRef.current.getContainer())) {
                    mapRef.current.remove();
                }
            } catch (e) {
                logger.warn('Error removing map:', e);
            }
            mapRef.current = null;
        }

        // Limpiar contenedor DOM
        if (mapContainerRef.current) {
            mapContainerRef.current.innerHTML = '';
        }

        // Pequeño delay para asegurar que el contenedor esté listo
        initTimeoutRef.current = setTimeout(() => {
            if (!mapContainerRef.current) {
                isInitializingRef.current = false;
                return;
            }

            try {
                logger.info('RouteMapComponent: Creando instancia del mapa Leaflet');
                // Crear mapa con configuración mejorada
                mapRef.current = L.map(mapContainerRef.current, {
                    center: center,
                    zoom: zoom,
                    zoomControl: true,
                    attributionControl: true,
                    scrollWheelZoom: true,
                    doubleClickZoom: true,
                    boxZoom: true,
                    keyboard: true,
                    dragging: true,
                    touchZoom: true,
                    zoomAnimation: true,
                    fadeAnimation: true,
                    markerZoomAnimation: true
                });

                // Agregar capa de tiles
                L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
                    attribution: '© OpenStreetMap contributors',
                    maxZoom: 19,
                    minZoom: 1
                }).addTo(mapRef.current);

                logger.info('RouteMapComponent: Capa de tiles añadida al mapa');

                // Agregar controles personalizados (zoom, reset, fullscreen)
                const createControlButton = (onClick: () => void, title: string, icon: string) => {
                    const button = L.DomUtil.create('button', 'leaflet-control-button');
                    button.innerHTML = icon;
                    button.title = title;
                    button.style.cssText = `
                        width: 40px;
                        height: 40px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        background: white;
                        border: 1px solid #e2e8f0;
                        cursor: pointer;
                        transition: background-color 0.2s;
                    `;
                    button.onmouseover = () => { button.style.backgroundColor = '#f1f5f9'; };
                    button.onmouseout = () => { button.style.backgroundColor = 'white'; };
                    L.DomEvent.on(button, 'click', (e) => {
                        L.DomEvent.stopPropagation(e);
                        L.DomEvent.preventDefault(e);
                        onClick();
                    });
                    L.DomEvent.disableClickPropagation(button);
                    return button;
                };

                const controlsContainer = L.DomUtil.create('div', 'leaflet-top leaflet-right');
                controlsContainer.style.cssText = 'z-index: 1000;';
                const controlsBar = L.DomUtil.create('div', 'leaflet-control leaflet-bar');
                controlsBar.style.cssText = 'background: white; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.15); border: 1px solid #e2e8f0; overflow: hidden;';

                // Botón Zoom In
                const zoomInButton = createControlButton(
                    () => mapRef.current?.zoomIn(),
                    'Acercar',
                    '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>'
                );
                controlsBar.appendChild(zoomInButton);

                // Botón Zoom Out
                const zoomOutButton = createControlButton(
                    () => mapRef.current?.zoomOut(),
                    'Alejar',
                    '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 12H4" /></svg>'
                );
                zoomOutButton.style.borderTop = '1px solid #e2e8f0';
                controlsBar.appendChild(zoomOutButton);

                // Botón Reset View
                const resetButton = createControlButton(
                    handleResetView,
                    'Restablecer vista',
                    '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>'
                );
                resetButton.style.borderTop = '1px solid #e2e8f0';
                controlsBar.appendChild(resetButton);

                // Botón Fullscreen
                const fullscreenButton = createControlButton(
                    () => {
                        handleFullscreen();
                    },
                    isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa',
                    isFullscreen 
                        ? '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" /></svg>'
                        : '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" /></svg>'
                );
                fullscreenButton.style.borderTop = '1px solid #e2e8f0';
                controlsBar.appendChild(fullscreenButton);

                controlsContainer.appendChild(controlsBar);
                mapRef.current.getContainer().appendChild(controlsContainer);

                // Función para actualizar el icono del botón fullscreen
                const updateFullscreenButton = () => {
                    const currentFullscreen = !!document.fullscreenElement;
                    const fullscreenIcon = currentFullscreen 
                        ? '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 9V4.5M9 9H4.5M9 9L3.75 3.75M9 15v4.5M9 15H4.5M9 15l-5.25 5.25M15 9h4.5M15 9V4.5M15 9l5.25-5.25M15 15h4.5M15 15v4.5m0-4.5l5.25 5.25" /></svg>'
                        : '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" /></svg>';
                    fullscreenButton.innerHTML = fullscreenIcon;
                    fullscreenButton.title = currentFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa';
                };

                // Actualizar botón fullscreen cuando cambie el estado del documento
                const handleFullscreenChange = () => {
                    updateFullscreenButton();
                };
                
                document.addEventListener('fullscreenchange', handleFullscreenChange);

                // Agrupar puntos por sesión ANTES de dibujar (para usar los mismos datos)
                const sessionPointsMap = new Map<string, RoutePoint[]>();
                if (route.length > 0) {
                    route.forEach(point => {
                        const sessionId = (point as any).sessionId || (route[0] as any).sessionId || 'default';
                        if (!sessionPointsMap.has(sessionId)) {
                            sessionPointsMap.set(sessionId, []);
                        }
                        sessionPointsMap.get(sessionId)?.push(point);
                    });

                    // Ordenar puntos de cada sesión por timestamp para asegurar orden correcto
                    sessionPointsMap.forEach((points, sessionId) => {
                        points.sort((a, b) => {
                            const timeA = getTimestamp(a);
                            const timeB = getTimestamp(b);
                            if (timeA === null && timeB === null) return 0;
                            if (timeA === null) return 1;
                            if (timeB === null) return -1;
                            return timeA - timeB;
                        });
                    });
                }

                // Agregar línea de ruta coloreada por sesión y marcadores de inicio/fin
                if (route.length > 1 && sessionPointsMap.size > 0) {
                    // Paleta de colores mejorada para asegurar que cada recorrido sea único
                    const palette = [
                        '#1976d2', // Azul
                        '#ef4444', // Rojo
                        '#16a34a', // Verde
                        '#f97316', // Naranja
                        '#8b5cf6', // Púrpura
                        '#06b6d4', // Cian
                        '#d97706', // Ámbar
                        '#0ea5e9', // Azul claro
                        '#dc2626', // Rojo oscuro
                        '#059669', // Verde esmeralda
                        '#7c3aed', // Violeta
                        '#f43f5e', // Rosa
                        '#10b981', // Verde esmeralda claro
                        '#3b82f6', // Azul
                        '#f59e0b', // Ámbar
                        '#ec4899'  // Rosa
                    ];
                    const sessionPolylines: L.Polyline[] = [];

                    let colorIndex = 0;
                    let sessionIndex = 0;
                    sessionPointsMap.forEach((points, sessionId) => {
                        if (!points || points.length < 2) {
                            return;
                        }

                        // Asignar color único a cada recorrido
                        const color = palette[colorIndex % palette.length];
                        colorIndex++;
                        sessionIndex++;

                        // Obtener hora de inicio y final del recorrido
                        const firstPoint = points[0];
                        const lastPoint = points[points.length - 1];
                        const startTime = firstPoint.timestamp ? toDate(firstPoint.timestamp) : null;
                        const endTime = lastPoint.timestamp ? toDate(lastPoint.timestamp) : null;
                        
                        const formatTime = (date: Date | null): string => {
                            if (!date) return '--:--';
                            return date.toLocaleTimeString('es-ES', {
                                hour: '2-digit',
                                minute: '2-digit'
                            });
                        };

                        const tooltipText = startTime && endTime
                            ? `${formatTime(startTime)} - ${formatTime(endTime)}`
                            : `Recorrido ${sessionId.substring(0, 8)}...`;

                        // Dibujar polyline del recorrido
                        const coordinates = points.map(p => [p.lat, p.lng] as [number, number]);
                        const polyline = L.polyline(coordinates, {
                            color,
                            weight: 3,
                            opacity: 0.9,
                            smoothFactor: 1.0
                        }).addTo(mapRef.current);

                        polyline.on('mouseover', () => polyline.setStyle({ weight: 5, opacity: 1 }));
                        polyline.on('mouseout', () => polyline.setStyle({ weight: 3, opacity: 0.9 }));
                        polyline.bindTooltip(tooltipText, {
                            sticky: true,
                            direction: 'top',
                            opacity: 0.9,
                        });

                        sessionPolylines.push(polyline);

                        // Marcar inicio de la sesión (gris claro)
                        if (firstPoint && firstPoint.lat && firstPoint.lng && mapRef.current) {
                            const formattedStartTime = startTime 
                                ? startTime.toLocaleTimeString('es-ES', {
                                    hour: '2-digit',
                                    minute: '2-digit'
                                })
                                : '--';
                            
                            // Gris claro para inicio
                            const startIcon = createCustomIcon('#d3d3d3', 'start', sessionIndex.toString());
                            L.marker([firstPoint.lat, firstPoint.lng], { icon: startIcon })
                                .addTo(mapRef.current)
                                .bindPopup(`
                                    <div>
                                        <h4>⚪ Inicio Recorrido ${sessionIndex}</h4>
                                        <p><strong>Vehículo:</strong> ${vehicleName || 'N/A'}</p>
                                        <p><strong>Hora:</strong> ${formattedStartTime}</p>
                                        <p><strong>Color:</strong> <span style="color: ${color};">●</span> ${color}</p>
                                    </div>
                                `);
                        }

                        // Marcar fin de la sesión (gris oscuro) - solo si es diferente del inicio
                        const isSamePoint = firstPoint.lat === lastPoint.lat && firstPoint.lng === lastPoint.lng;
                        if (lastPoint && lastPoint.lat && lastPoint.lng && mapRef.current && !isSamePoint) {
                            const formattedEndTime = endTime 
                                ? endTime.toLocaleTimeString('es-ES', {
                                    hour: '2-digit',
                                    minute: '2-digit'
                                })
                                : '--';
                            
                            // Gris oscuro para fin
                            const endIcon = createCustomIcon('#696969', 'end', sessionIndex.toString());
                            L.marker([lastPoint.lat, lastPoint.lng], { icon: endIcon })
                                .addTo(mapRef.current)
                                .bindPopup(`
                                    <div>
                                        <h4>⚫ Fin Recorrido ${sessionIndex}</h4>
                                        <p><strong>Vehículo:</strong> ${vehicleName || 'N/A'}</p>
                                        <p><strong>Hora:</strong> ${formattedEndTime}</p>
                                        <p><strong>Color:</strong> <span style="color: ${color};">●</span> ${color}</p>
                                    </div>
                                `);
                        }
                    });

                    logger.info('RouteMapComponent: Rutas por sesión añadidas con marcadores', {
                        sessionCount: sessionPointsMap.size,
                        totalPoints: route.length
                    });

                    if (sessionPolylines.length > 0) {
                        const group = L.featureGroup(sessionPolylines);
                        const routeBounds = group.getBounds().pad(0.1);
                        mapRef.current.fitBounds(routeBounds);
                        window.routeBounds = routeBounds;
                    }
                }

                // Prevenir cierre automático de popups
                if (mapRef.current) {
                    // Desactivar scroll zoom cuando hay popup abierto
                    mapRef.current.on('popupopen', () => {
                        if (mapRef.current) {
                            mapRef.current.scrollWheelZoom.disable();
                        }
                    });

                    mapRef.current.on('popupclose', () => {
                        if (mapRef.current) {
                            mapRef.current.scrollWheelZoom.enable();
                        }
                    });
                }

                // Agregar eventos si existen
                logger.info('RouteMapComponent: Añadiendo eventos al mapa', {
                    eventsCount: events.length
                });
                events.forEach(event => {
                    if (event.lat && event.lng) {
                        const eventIcon = createCustomIcon('#ff9800', 'alert');
                        const eventTimestamp = event.timestamp ?
                            (event.timestamp instanceof Date ?
                                event.timestamp.toLocaleString() :
                                new Date(event.timestamp).toLocaleString()) :
                            'N/A';

                        const marker = L.marker([event.lat, event.lng], { icon: eventIcon });
                        if (mapRef.current) {
                            marker.addTo(mapRef.current);
                        }

                        const popup = L.popup({
                            autoClose: false, // No cerrar automáticamente
                            closeOnClick: false, // No cerrar al hacer clic en el mapa
                            className: 'custom-event-popup', // Clase CSS personalizada
                            maxWidth: 450, // Ancho máximo del popup
                            maxHeight: 600, // Altura máxima del popup
                            keepInView: true, // Mantener popup visible
                            closeButton: false, // No mostrar botón X por defecto
                            autoPan: false, // No mover el mapa automáticamente
                            autoPanPaddingTopLeft: [0, 0],
                            autoPanPaddingBottomRight: [0, 0]
                        }).setContent(`
                                <div style="
                                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                                    max-width: 400px;
                                    background: white;
                                    border-radius: 12px;
                                    box-shadow: 0 8px 32px rgba(0,0,0,0.15);
                                    overflow: hidden;
                                    border: 2px solid #e0e0e0;
                                ">
                                    <!-- Header con gradiente -->
                                    <div style="
                                        background: linear-gradient(135deg, 
                                            ${event.severity === 'critical' ? '#ff4444' :
                                event.severity === 'high' ? '#ff8800' : '#ffaa00'}, 
                                            ${event.severity === 'critical' ? '#cc0000' :
                                event.severity === 'high' ? '#cc6600' : '#cc8800'});
                                        color: white;
                                        padding: 16px 20px;
                                        text-align: center;
                                        font-weight: bold;
                                        font-size: 18px;
                                        text-shadow: 0 2px 4px rgba(0,0,0,0.3);
                                    ">
                                        🚨 ${event.type === 'rollover_risk' ? 'Riesgo de Vuelco' :
                                event.type === 'rollover_imminent' ? 'Vuelco Inminente' :
                                    event.type === 'dangerous_drift' ? 'Deriva Peligrosa' :
                                        event.type === 'abrupt_maneuver' ? 'Maniobra Brusca' :
                                            event.type}
                                    </div>
                                    
                                    <!-- Severidad -->
                                    <div style="
                                        padding: 12px 20px;
                                        text-align: center;
                                        font-weight: bold;
                                        font-size: 14px;
                                        color: ${event.severity === 'critical' ? '#d32f2f' :
                                event.severity === 'high' ? '#f57c00' : '#388e3c'};
                                        background: ${event.severity === 'critical' ? '#ffebee' :
                                event.severity === 'high' ? '#fff3e0' : '#e8f5e8'};
                                        border-bottom: 1px solid #eee;
                                    ">
                                        Severidad: ${event.severity.toUpperCase()}
                                    </div>
                                    
                                    <!-- Hora -->
                                    <div style="
                                        padding: 8px 20px;
                                        text-align: center;
                                        color: #666;
                                        font-size: 13px;
                                        border-bottom: 1px solid #eee;
                                    ">
                                        🕐 Hora: ${eventTimestamp}
                                    </div>
                                    
                                    <!-- Datos técnicos en grid -->
                                    <div style="
                                        padding: 16px 20px;
                                        display: grid;
                                        grid-template-columns: 1fr 1fr;
                                        gap: 12px;
                                    ">
                                        <!-- Índice Estabilidad -->
                                        <div style="
                                            padding: 8px 12px;
                                            border-radius: 8px;
                                            text-align: center;
                                            background: ${(event.si || 0) < 0.30 ? '#ffebee' : (event.si || 0) < 0.50 ? '#fff3e0' : '#e8f5e8'};
                                            border: 2px solid ${(event.si || 0) < 0.30 ? '#f44336' : (event.si || 0) < 0.50 ? '#ff9800' : '#4caf50'};
                                        ">
                                            <div style="font-size: 11px; color: #666; margin-bottom: 4px;">ÍNDICE ESTABILIDAD</div>
                                            <div style="font-size: 16px; font-weight: bold; color: ${(event.si || 0) < 0.30 ? '#d32f2f' : (event.si || 0) < 0.50 ? '#f57c00' : '#388e3c'};">
                                                ${((event.si || 0) * 100).toFixed(1)}%
                                            </div>
                                        </div>
                                        
                                        <!-- Roll -->
                                        <div style="
                                            padding: 8px 12px;
                                            border-radius: 8px;
                                            text-align: center;
                                            background: ${Math.abs(event.roll || 0) > 10 ? '#ffebee' : '#f5f5f5'};
                                            border: 2px solid ${Math.abs(event.roll || 0) > 10 ? '#f44336' : '#e0e0e0'};
                                        ">
                                            <div style="font-size: 11px; color: #666; margin-bottom: 4px;">ROLL</div>
                                            <div style="font-size: 16px; font-weight: bold; color: ${Math.abs(event.roll || 0) > 10 ? '#d32f2f' : '#666'};">
                                                ${(event.roll || 0).toFixed(1)}°
                                            </div>
                                        </div>
                                        
                                        <!-- Aceleración Lateral -->
                                        <div style="
                                            padding: 8px 12px;
                                            border-radius: 8px;
                                            text-align: center;
                                            background: ${Math.abs(event.ay || 0) > 3000 ? '#ffebee' : '#f5f5f5'};
                                            border: 2px solid ${Math.abs(event.ay || 0) > 3000 ? '#f44336' : '#e0e0e0'};
                                        ">
                                            <div style="font-size: 11px; color: #666; margin-bottom: 4px;">ACEL. LATERAL</div>
                                            <div style="font-size: 16px; font-weight: bold; color: ${Math.abs(event.ay || 0) > 3000 ? '#d32f2f' : '#666'};">
                                                ${(() => {
                                const ayValue = event.ay || 0;
                                // Validar valor físicamente posible (máximo 50 m/s² = 5g)
                                if (Math.abs(ayValue) > 50000) {
                                    return '❌ Error';
                                }
                                return (ayValue / 1000).toFixed(2) + ' m/s²';
                            })()}
                                            </div>
                                        </div>
                                        
                                        <!-- Giro (gx) -->
                                        <div style="
                                            padding: 8px 12px;
                                            border-radius: 8px;
                                            text-align: center;
                                            background: ${Math.abs(event.gx || 0) > 45 ? '#ffebee' : '#f5f5f5'};
                                            border: 2px solid ${Math.abs(event.gx || 0) > 45 ? '#f44336' : '#e0e0e0'};
                                        ">
                                            <div style="font-size: 11px; color: #666; margin-bottom: 4px;">GIRO (gx)</div>
                                            <div style="font-size: 16px; font-weight: bold; color: ${Math.abs(event.gx || 0) > 45 ? '#d32f2f' : '#666'};">
                                                ${(() => {
                                const gxValue = event.gx || 0;
                                // ✅ CORRECCIÓN: Aumentar límite a 720°/s (2 vueltas por segundo) para casos extremos
                                // Valores > 720°/s son físicamente imposibles para un vehículo
                                if (Math.abs(gxValue) > 720) {
                                    return '❌ Error';
                                }
                                return gxValue.toFixed(1) + '°/s';
                            })()}
                                            </div>
                                        </div>
                                    </div>
                                    
                                    <!-- Velocidad y Rotativo -->
                                    <div style="
                                        padding: 16px 20px;
                                        border-top: 1px solid #eee;
                                        display: grid;
                                        grid-template-columns: 1fr 1fr;
                                        gap: 12px;
                                    ">
                                        <!-- Velocidad -->
                                        <div style="
                                            padding: 8px 12px;
                                            border-radius: 8px;
                                            text-align: center;
                                            background: ${(event.speed || 0) > 80 ? '#ffebee' : '#e3f2fd'};
                                            border: 2px solid ${(event.speed || 0) > 80 ? '#f44336' : '#2196f3'};
                                        ">
                                            <div style="font-size: 11px; color: #666; margin-bottom: 4px;">VELOCIDAD</div>
                                            <div style="font-size: 16px; font-weight: bold; color: ${(event.speed || 0) > 80 ? '#d32f2f' : '#1976d2'};">
                                                ${(event.speed || 0).toFixed(1)} km/h
                                            </div>
                                        </div>
                                        
                                        <!-- Rotativo -->
                                        <div style="
                                            padding: 8px 12px;
                                            border-radius: 8px;
                                            text-align: center;
                                            background: ${event.rotativoState === 1 ? '#ffebee' : '#e8f5e8'};
                                            border: 2px solid ${event.rotativoState === 1 ? '#f44336' : '#4caf50'};
                                        ">
                                            <div style="font-size: 11px; color: #666; margin-bottom: 4px;">ROTATIVO</div>
                                            <div style="font-size: 16px; font-weight: bold; color: ${event.rotativoState === 1 ? '#d32f2f' : '#388e3c'};">
                                                ${event.rotativoState === 1 ? '🔴 ENCENDIDO' : '🟢 APAGADO'}
                                            </div>
                                        </div>
                                    </div>
                                    
                                    <!-- GPS Correlacionado -->
                                    <div style="
                                        padding: 8px 20px;
                                        text-align: center;
                                        color: #666;
                                        font-size: 12px;
                                        border-top: 1px solid #eee;
                                        background: #f8f9fa;
                                        position: relative;
                                    ">
                                        📍 GPS correlacionado: ±${Math.floor((event.gpsTimeDiff || 0) / 1000)}s
                                        
                                        <!-- Botón cerrar -->
                                        <button onclick="
                                            try {
                                                // Cerrar popup
                                                if (window.currentPopup) {
                                                    window.currentPopup.remove();
                                                    window.currentPopup = null;
                                                }
                                                window.popupIsOpen = false;
                                                
                                                // Zoom out a la vista completa
                                                setTimeout(() => {
                                                    if (window.mapInstance && window.routeBounds && !window.mapInstance._removed) {
                                                        window.mapInstance.fitBounds(window.routeBounds, { 
                                                            padding: [20, 20],
                                                            animate: true,
                                                            duration: 0.8
                                                        });
                                                    }
                                                }, 100);
                                            } catch (error) {
                                                logger.warn('Error cerrando popup:', error);
                                            }
                                        " style="
                                            position: absolute;
                                            top: 4px;
                                            right: 8px;
                                            background: #f44336;
                                            color: white;
                                            border: none;
                                            border-radius: 50%;
                                            width: 24px;
                                            height: 24px;
                                            cursor: pointer;
                                            font-size: 14px;
                                            font-weight: bold;
                                            display: flex;
                                            align-items: center;
                                            justify-content: center;
                                            box-shadow: 0 2px 4px rgba(0,0,0,0.2);
                                        " title="Cerrar">×</button>
                                    </div>
                                </div>
                            `);

                        // Vincular popup al marker con configuración mejorada
                        marker.bindPopup(popup, {
                            autoClose: false,
                            closeOnClick: false,
                            autoPan: true,
                            keepInView: true,
                            closeButton: false,
                            maxWidth: 450,
                            maxHeight: 600,
                            className: 'custom-event-popup'
                        });

                        // Manejar el evento de apertura del popup
                        marker.on('popupopen', () => {
                            try {
                                // Guardar referencias globales
                                window.currentPopup = popup;
                                window.mapInstance = mapRef.current || undefined;
                                window.popupIsOpen = true;

                                // Zoom al evento con mejor posicionamiento
                                if (mapRef.current && event.lat && event.lng) {
                                    // Pequeño delay para asegurar que el popup se renderice
                                    setTimeout(() => {
                                        if (mapRef.current) {
                                            mapRef.current.setView([event.lat!, event.lng!], 16, {
                                                animate: true,
                                                duration: 0.5
                                            });
                                        }
                                    }, 100);
                                }
                            } catch (error) {
                                logger.warn('⚠️ Error en zoom al evento:', error);
                            }
                        });

                        // Manejar el evento de cierre del popup
                        marker.on('popupclose', () => {
                            try {
                                // Limpiar referencias globales
                                window.currentPopup = undefined;
                                window.popupIsOpen = false;
                            } catch (error) {
                                logger.warn('⚠️ Error cerrando popup:', error);
                            }
                        });
                    }
                });

                // Forzar redibujado del mapa con mejor manejo de errores
                setTimeout(() => {
                    try {
                        if (mapRef.current) {
                            mapRef.current.invalidateSize();
                        }
                    } catch (error) {
                        logger.warn('Error invalidando tamaño del mapa', { error });
                    }
                }, 100);
            } catch (error) {
                logger.error('Error inicializando mapa', { error });
            } finally {
                logger.info('RouteMapComponent: Inicialización del mapa completada');
                isInitializingRef.current = false;
            }
        }, 100);

        // Cleanup
        return () => {
            logger.info('RouteMapComponent: Limpiando mapa');

            // Cancelar timeout pendiente
            if (initTimeoutRef.current) {
                clearTimeout(initTimeoutRef.current);
                initTimeoutRef.current = null;
            }

            // Limpiar listener de fullscreen si existe
            if (mapRef.current && (mapRef.current as any).__fullscreenHandler) {
                document.removeEventListener('fullscreenchange', (mapRef.current as any).__fullscreenHandler);
            }

            // Limpiar mapa
            if (mapRef.current) {
                try {
                    mapRef.current.remove();
                } catch (e) {
                    logger.warn('Error removing map on cleanup:', e);
                }
                mapRef.current = null;
            }

            // Resetear el flag de inicialización para permitir re-inicialización
            isInitializingRef.current = false;
        };
    }, [routeHash, center, zoom, vehicleName, isFullscreen, handleFullscreen, handleResetView]); // ✅ CORRECCIÓN: Usar hash en lugar de arrays para evitar re-renders innecesarios

    return (
        <div
            ref={mapContainerRef}
            className={isFullscreen ? 'fixed inset-0 z-[9999]' : ''}
            style={{
                width: '100%',
                height: height,
                position: 'relative',
                ...(isFullscreen ? {
                    height: '100vh',
                    width: '100vw',
                    backgroundColor: 'white'
                } : {})
            }}
        />
    );
};

export default RouteMapComponent;