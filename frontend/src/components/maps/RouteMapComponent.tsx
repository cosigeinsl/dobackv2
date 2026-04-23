import {
    ArrowsPointingInIcon,
    ArrowsPointingOutIcon
} from '@heroicons/react/24/outline';
import Box from '@mui/material/Box';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import React, { useCallback, useMemo, useState } from 'react';
import {
    CircleMarker,
    Tooltip as LeafletTooltip,
    MapContainer,
    Marker,
    Polyline,
    Popup,
    TileLayer,
} from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { logger } from '../../utils/logger';
import { filterPointsInMadridLatLng, isPointInMadrid } from '../../utils/mapHelpers';
import ClusterPopup from '../ClusterPopup';
import EventDetailsErrorBoundary from '../EventDetailsErrorBoundary';
import EventDetailsModal from '../EventDetailsModal';
import SpeedViolationPopup from '../SpeedViolationPopup';

// Extender la interfaz Window para incluir propiedades globales
declare global {
    interface Window {
        routeBounds?: L.LatLngBounds;
        /** Expuesto para captura PDF / export de ruta de sesión. */
        sessionsRouteMap?: L.Map;
    }
}

type LeafletWithCanvas = typeof L & {
    canvas?: (options?: { padding?: number }) => L.Renderer;
};

interface RoutePoint {
    lat: number;
    lng: number;
    speed: number;
    timestamp: Date | string;
    sessionId?: string;
}

interface EventPoint {
    id?: string;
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
    clusterFrequency?: number;
    groupedCount?: number;
    clusterId?: string;
    vehicleIds?: string[]; // ✅ IDs de vehículos
    vehicleNames?: string[]; // ✅ Nombres de vehículos
    eventType?: 'stability' | 'speed'; // ✅ Tipo de evento
    speedLimit?: number; // ✅ Límite de velocidad (para eventos de velocidad)
    roadType?: string; // ✅ Tipo de vía (para eventos de velocidad)
    rotativoOn?: boolean;
    inPark?: boolean;
    vehicleId?: string;
    vehicleName?: string;
    durationSeconds?: number;
    distanceKm?: number;
    totalViolations?: number;
    avgExcess?: number;
    avgSpeed?: number;
    /** Sub-eventos cuando el punto representa un cluster agregado. */
    allClusterEvents?: EventPoint[];
}

/** Datos del cluster para `ClusterPopup` / modal de detalle. */
export interface RouteMapClusterData {
    id: string;
    lat: number;
    lng: number;
    frequency: number;
    dominantSeverity: string;
    location: string;
    lastOccurrence: Date | string;
    severity_counts: { grave: number; moderada: number; leve: number };
    events: EventPoint[];
    vehicleIds: string[];
    vehicleNames: string[];
}

interface RouteMapComponentProps {
    center: [number, number];
    zoom: number;
    height: string;
    route: RoutePoint[];
    events: EventPoint[];
    vehicleName: string;
}

/** Expone la instancia del mapa en window para useRouteExportFunction */
const SessionsRouteMapExposer: React.FC = () => {
    const map = useMap();
    React.useEffect(() => {
        if (map && !window.sessionsRouteMap) {
            window.sessionsRouteMap = map;
            logger.info('Instancia del mapa de sesiones expuesta en window');
        }
    }, [map]);
    return null;
};

const toDate = (value: Date | string | undefined): Date | null => {
    if (!value) return null;
    if (value instanceof Date) return new Date(value.getTime());
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};

// Componente para actualizar el mapa
const MapUpdater: React.FC<{ center: [number, number]; zoom: number }> = ({ center, zoom }) => {
    const map = useMap();

    React.useEffect(() => {
        if (map && center && center[0] !== undefined && center[1] !== undefined && !isNaN(center[0]) && !isNaN(center[1])) {
            map.setView(center, zoom, { animate: false });
        }
    }, [center, zoom, map]);

    return null;
};

// Componente para crear y exponer el Canvas Renderer
const CanvasRendererProvider: React.FC<{ onRendererReady: (renderer: L.Renderer | undefined) => void }> = ({
    onRendererReady
}) => {
    const map = useMap();

    React.useEffect(() => {
        try {
            // Crear renderer de Canvas dentro del contexto del mapa
            // Nota: L.canvas puede no estar disponible en todas las versiones de Leaflet
            const Leaf = L as LeafletWithCanvas;
            if (Leaf && typeof Leaf.canvas === 'function') {
                const renderer = Leaf.canvas({ padding: 0.5 });
                onRendererReady(renderer);
                logger.info('✅ Canvas renderer creado dentro del contexto del mapa');
            } else {
                // Si no está disponible, usar undefined (SVG por defecto)
                logger.info('ℹ️ L.canvas no está disponible, usando SVG por defecto');
                onRendererReady(undefined);
            }
        } catch (error) {
            logger.error('❌ Error creando canvas renderer, usando SVG por defecto', { error });
            onRendererReady(undefined);
        }
    }, [map, onRendererReady]);

    return null;
};

// Componente para controles del mapa
const MapControls: React.FC<{
    onFullscreen: () => void;
    isFullscreen: boolean;
    onResetView: () => void;
}> = ({ onFullscreen, isFullscreen, onResetView }) => {
    const map = useMap();

    return (
        <div className="leaflet-top leaflet-right" style={{ zIndex: 1000 }}>
            <div className="leaflet-control leaflet-bar bg-white rounded-lg shadow-lg border border-slate-200 overflow-hidden">
                <button
                    onClick={() => map.zoomIn()}
                    className="leaflet-control-zoom-in flex items-center justify-center w-10 h-10 hover:bg-slate-100 transition-colors"
                    title="Acercar"
                    type="button"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    </svg>
                </button>
                <button
                    onClick={() => map.zoomOut()}
                    className="leaflet-control-zoom-out flex items-center justify-center w-10 h-10 hover:bg-slate-100 transition-colors border-t border-slate-200"
                    title="Alejar"
                    type="button"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 12H4" />
                    </svg>
                </button>
                <button
                    onClick={onResetView}
                    className="flex items-center justify-center w-10 h-10 hover:bg-slate-100 transition-colors border-t border-slate-200"
                    title="Restablecer vista"
                    type="button"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                    </svg>
                </button>
                <button
                    onClick={onFullscreen}
                    className="flex items-center justify-center w-10 h-10 hover:bg-slate-100 transition-colors border-t border-slate-200"
                    title={isFullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
                    type="button"
                >
                    {isFullscreen ? (
                        <ArrowsPointingInIcon className="w-5 h-5" />
                    ) : (
                        <ArrowsPointingOutIcon className="w-5 h-5" />
                    )}
                </button>
            </div>
        </div>
    );
};

// Colores de severidad unificados (leyenda, popups, pastillas)
const getSeverityColor = (severity: string, eventType?: 'stability' | 'speed'): string => {
    return eventType === 'speed' ? getSpeedSeverityColor(severity) : getStabilitySeverityColor(severity);
};

// Taxonomía final (4 eventos operativos, español) + tabla de compatibilidad
// para tipos legacy (M3/M4) persistidos en BD. Cualquier label fuera de
// ambas tablas cae al fallback raw del tipo original.
const FINAL_LABELS: Record<string, string> = {
    MANIOBRA_BRUSCA: 'Maniobra Brusca',
    MANIOBRA_BRUSCA_SEVERA: 'Maniobra Brusca (severa)',
    CARGA_LATERAL_ELEVADA: 'Carga Lateral Elevada',
    CARGA_LATERAL_ELEVADA_ESTRICTA: 'Carga Lateral Elevada (estricta)',
    INCLINACION_LATERAL_EXCESIVA: 'Inclinación Lateral',
    INCLINACION_LATERAL_EXCESIVA_CRITICA: 'Inclinación Crítica',
    RIESGO_COMPUESTO_DE_VUELCO: 'Riesgo Compuesto',
    ESTABILIDAD_BAJA: 'Estabilidad Baja',
};

const LEGACY_LABELS: Record<string, string> = {
    VUELCO_INMINENTE: 'Inclinación Crítica',
    ROLLOVER_IMMINENT: 'Inclinación Crítica',
    VUELCO_LATERAL: 'Inclinación Crítica',
    VUELCO_LATERAL_DERECHA: 'Inclinación Crítica',
    VUELCO_LATERAL_IZQUIERDA: 'Inclinación Crítica',
    VUELCO_FRONTAL: 'Maniobra Brusca (severa)',
    VUELCO_FRONTAL_CRITICO: 'Maniobra Brusca (severa)',
    RIESGO_VUELCO: 'Inclinación Lateral',
    ROLLOVER_RISK: 'Inclinación Lateral',
    DERIVA_PELIGROSA: 'Maniobra Brusca (severa)',
    DANGEROUS_DRIFT: 'Maniobra Brusca (severa)',
    DERIVA_LATERAL_SIGNIFICATIVA: 'Carga Lateral Elevada',
    FRENADA_BRUSCA: 'Maniobra Brusca',
    FRENADA_SEVERA: 'Maniobra Brusca (severa)',
    ACELERACION_FUERTE: 'Maniobra Brusca',
    ACELERACION_SEVERA: 'Maniobra Brusca (severa)',
    CAMBIO_CARGA: 'Inclinación Lateral',
    CURVA_PELIGROSA: 'Carga Lateral Elevada',
    ZONA_INESTABLE: 'Inclinación Lateral',
    ABRUPT_MANEUVER: 'Maniobra Brusca',
    HARSH_MANEUVER: 'Maniobra Brusca',
    // Legacy M4 intermedio
    CURVA_EXIGENTE: 'Carga Lateral Elevada',
    CURVA_EXIGENTE_ESTRICTA: 'Carga Lateral Elevada (estricta)',
};

const getEventTypeName = (type: string): string => {
    const firstType = (type || '').toString().toUpperCase().split(',')[0].trim();
    return FINAL_LABELS[firstType] ?? LEGACY_LABELS[firstType] ?? type ?? 'Evento';
};

// Función para obtener nombre de severidad
const getSeverityName = (severity: string): string => {
    const sev = severity?.toLowerCase() || 'medium';
    if (sev === 'grave' || sev === 'critical') return 'CRÍTICA';
    if (sev === 'moderada' || sev === 'high') return 'MODERADA';
    return 'LEVE';
};

// ✅ Función para obtener texto del tipo de vía (igual que SpeedAnalysisTab)
const getRoadTypeText = (roadType: string): string => {
    const ROAD_TYPE_LABELS: Record<string, string> = {
        'AUTOPISTA_AUTOVIA': 'Autovía',
        'AUTOPISTA_URBANA': 'Autopista Urbana',
        'CARRETERA_ARCEN_PAVIMENTADO': 'Carretera con arcén pavimentado',
        'RESTO_VIAS_FUERA_POBLADO': 'Resto de vías fuera de poblado',
        'CONVENCIONAL_SEPARACION_FISICA': 'Carretera convencional dividida',
        'CONVENCIONAL_SIN_SEPARACION': 'Carretera convencional',
        'VIA_SIN_PAVIMENTAR': 'Vía sin pavimentar'
    };
    return ROAD_TYPE_LABELS[roadType] || roadType || 'Desconocido';
};

const RouteMapComponent: React.FC<RouteMapComponentProps> = ({
    center,
    zoom,
    height,
    route,
    events,
    vehicleName
}) => {
    // Solo puntos dentro de la Comunidad de Madrid (ni mapa ni comparador muestran puntos fuera)
    const routeMadrid = useMemo(() => filterPointsInMadridLatLng(route || []), [route]);
    const eventsMadrid = useMemo(() =>
        (events || []).filter((e) => e.lat != null && e.lng != null && isPointInMadrid(e.lat, e.lng)),
        [events]
    );

    // ✅ SOLUCIÓN DEFINITIVA: Estado para el Canvas Renderer
    // Se creará dentro del contexto del mapa usando CanvasRendererProvider
    const [canvasRenderer, setCanvasRenderer] = React.useState<L.Renderer | undefined>(undefined);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [mapCenter, _setMapCenter] = useState<[number, number]>(center);
    const [mapZoom, _setMapZoom] = useState(zoom);
    const mapRef = React.useRef<L.Map | null>(null);

    // ✅ Estados para modal de detalles (igual que BlackSpotsTab)
    const [selectedCluster, setSelectedCluster] = useState<RouteMapClusterData | null>(null);
    const [showEventDetails, setShowEventDetails] = useState(false);

    // ✅ Handler para mostrar detalles del cluster
    const handleShowEventDetails = useCallback((cluster: RouteMapClusterData) => {
        setSelectedCluster(cluster);
        setShowEventDetails(true);
    }, []);

    // ✅ Handler para cerrar modal
    const handleCloseEventDetails = useCallback(() => {
        setShowEventDetails(false);
        setSelectedCluster(null);
    }, []);

    // Manejar pantalla completa
    const handleFullscreen = useCallback(() => {
        const container = document.querySelector('.route-map-container') as HTMLElement;
        if (!container) return;

        if (!document.fullscreenElement) {
            container.requestFullscreen().then(() => {
                setIsFullscreen(true);
                setTimeout(() => {
                    mapRef.current?.invalidateSize();
                }, 100);
            }).catch((err) => {
                logger.error('Error entrando en pantalla completa:', err);
            });
        } else {
            document.exitFullscreen().then(() => {
                setIsFullscreen(false);
                setTimeout(() => {
                    mapRef.current?.invalidateSize();
                }, 100);
            }).catch((err) => {
                logger.error('Error saliendo de pantalla completa:', err);
            });
        }
    }, []);

    // Manejar reset de vista
    const handleResetView = useCallback(() => {
        if (mapRef.current) {
            mapRef.current.setView(center, zoom, {
                animate: true,
                duration: 0.5
            });
        }
    }, [center, zoom]);

    // Detectar cambios en fullscreen
    React.useEffect(() => {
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

    // Agrupar puntos por sesión (solo Madrid)
    const sessionPointsMap = useMemo(() => {
        const map = new Map<string, RoutePoint[]>();
        if (routeMadrid.length > 0) {
            routeMadrid.forEach(point => {
                const sessionId = point.sessionId || routeMadrid[0]?.sessionId || 'default';
                if (!map.has(sessionId)) {
                    map.set(sessionId, []);
                }
                map.get(sessionId)?.push(point);
            });

            // Ordenar puntos de cada sesión por timestamp
            map.forEach((points) => {
                points.sort((a, b) => {
                    const timeA = toDate(a.timestamp)?.getTime() || 0;
                    const timeB = toDate(b.timestamp)?.getTime() || 0;
                    return timeA - timeB;
                });
            });
        }
        return map;
    }, [routeMadrid]);

    // Paleta de colores para recorridos
    // eslint-disable-next-line react-hooks/exhaustive-deps -- palette is constant array
    const palette = [
        '#1976d2', '#ef4444', '#16a34a', '#f97316', '#8b5cf6',
        '#06b6d4', '#d97706', '#0ea5e9', '#dc2626', '#059669',
        '#7c3aed', '#f43f5e', '#10b981', '#3b82f6', '#f59e0b', '#ec4899'
    ];

    // Crear marcadores de eventos (solo Madrid)
    const eventMarkers = useMemo(() => {
        const filteredEvents = eventsMadrid.filter(event => event.lat && event.lng);

        return filteredEvents.map((event, index) => {
            const isCluster = (event.clusterFrequency && event.clusterFrequency > 1) || (event.groupedCount && event.groupedCount > 1);
            const eventCount = event.clusterFrequency || event.groupedCount || 1;
            const eventLat = event.lat ?? 0;
            const eventLng = event.lng ?? 0;
            const severityColor = getSeverityColor(event.severity, event.eventType);
            const eventTimestamp = event.timestamp ?
                (event.timestamp instanceof Date ?
                    event.timestamp.toLocaleString() :
                    new Date(event.timestamp).toLocaleString()) :
                'N/A';

            // ✅ Si es evento de velocidad, usar SpeedViolationPopup (igual que SpeedAnalysisTab)
            if (event.eventType === 'speed') {
                // ✅ CORRECCIÓN P0: Mapear evento al formato estandarizado
                // El backend devuelve violationType: 'grave' | 'moderada' | 'leve'
                // El evento puede venir con severity: 'critical' | 'high' | 'medium' o 'grave' | 'moderada' | 'leve'
                const violationType = event.severity === 'critical' || event.severity === 'grave' ? 'grave' :
                    event.severity === 'high' || event.severity === 'moderada' ? 'moderada' : 'leve';

                // ✅ Extraer datos del evento (puede venir como objeto plano o con propiedades adicionales)
                const violationData = {
                    id: event.id || `speed-${index}`,
                    lat: eventLat,
                    lng: eventLng,
                    speed: event.speed || 0,
                    speedLimit: event.speedLimit || 0,
                    violationType: violationType,
                    rotativoOn: event.rotativoOn !== undefined ? event.rotativoOn : false, // Viene del backend
                    inPark: event.inPark !== undefined ? event.inPark : false, // Viene del backend
                    roadType: event.roadType || 'RESTO_VIAS_FUERA_POBLADO',
                    timestamp: event.timestamp instanceof Date ? event.timestamp.toISOString() :
                        typeof event.timestamp === 'string' ? event.timestamp : new Date().toISOString(),
                    vehicleId: event.vehicleId || '',
                    vehicleName: event.vehicleName || (event.vehicleNames && event.vehicleNames[0]) || vehicleName || 'Vehículo',
                    excess: event.speed && event.speedLimit ? event.speed - event.speedLimit : 0,
                    // ✅ Campos adicionales de episodios (si vienen del backend)
                    durationSeconds: event.durationSeconds,
                    distanceKm: event.distanceKm,
                    totalViolations: event.totalViolations,
                    avgExcess: event.avgExcess,
                    avgSpeed: event.avgSpeed
                };

                return (
                    <CircleMarker
                        key={`speed-event-${index}-${event.id || index}`}
                        center={[eventLat, eventLng]}
                        radius={8}
                        pathOptions={{
                            color: severityColor,
                            fillColor: severityColor,
                            fillOpacity: 0.7,
                            weight: 2
                        }}
                    >
                        <Popup maxWidth={320} autoPan={true} closeOnClick={false}>
                            <SpeedViolationPopup
                                violation={violationData}
                                getRoadTypeText={getRoadTypeText}
                            />
                        </Popup>
                        <LeafletTooltip>
                            {violationData.vehicleName} - {violationData.speed.toFixed(1)} km/h ({violationType.toUpperCase()})
                        </LeafletTooltip>
                    </CircleMarker>
                );
            }

            // Si es un cluster, crear un cluster object para ClusterPopup
            if (isCluster) {
                // ✅ CORRECCIÓN: Usar todos los eventos del cluster si están disponibles
                const allEvents = event.allClusterEvents || [event];

                // ✅ CORRECCIÓN: Extraer vehículos de todos los eventos del cluster
                const vehicleIdsSet = new Set<string>();
                const vehicleNamesSet = new Set<string>();

                allEvents.forEach((evt: EventPoint) => {
                    // ✅ Extraer vehicleId y vehicleName de cada evento
                    if (evt.vehicleId) vehicleIdsSet.add(evt.vehicleId);
                    if (evt.vehicleName) vehicleNamesSet.add(evt.vehicleName);

                    // Si el evento tiene vehicleIds o vehicleNames del cluster, usarlos
                    if (evt.vehicleIds && Array.isArray(evt.vehicleIds)) {
                        evt.vehicleIds.forEach((vid: string) => vehicleIdsSet.add(vid));
                    }
                    if (evt.vehicleNames && Array.isArray(evt.vehicleNames)) {
                        evt.vehicleNames.forEach((vname: string) => vehicleNamesSet.add(vname));
                    }
                });

                // Si el evento tiene vehicleIds/vehicleNames directamente, usarlos
                if (event.vehicleIds && Array.isArray(event.vehicleIds)) {
                    event.vehicleIds.forEach((vid: string) => vehicleIdsSet.add(vid));
                }
                if (event.vehicleNames && Array.isArray(event.vehicleNames)) {
                    event.vehicleNames.forEach((vname: string) => vehicleNamesSet.add(vname));
                }

                // ✅ Si no hay vehículos en los eventos, usar el vehicleName del componente como fallback
                if (vehicleNamesSet.size === 0 && vehicleName) {
                    vehicleNamesSet.add(vehicleName);
                }

                // Calcular severity_counts de todos los eventos
                const severityCounts = {
                    grave: 0,
                    moderada: 0,
                    leve: 0
                };

                allEvents.forEach((evt: EventPoint) => {
                    const sev = (evt.severity || '').toLowerCase();
                    if (sev === 'grave' || sev === 'critical') severityCounts.grave++;
                    else if (sev === 'moderada' || sev === 'high') severityCounts.moderada++;
                    else severityCounts.leve++;
                });

                const clusterData = {
                    id: event.clusterId || `cluster-${index}`,
                    lat: eventLat,
                    lng: eventLng,
                    frequency: eventCount,
                    dominantSeverity: event.severity,
                    location: `${eventLat.toFixed(4)}, ${eventLng.toFixed(4)}`,
                    lastOccurrence: event.timestamp,
                    severity_counts: severityCounts,
                    events: allEvents, // ✅ Todos los eventos del cluster
                    vehicleIds: Array.from(vehicleIdsSet), // ✅ IDs de vehículos únicos
                    vehicleNames: Array.from(vehicleNamesSet) // ✅ Nombres de vehículos únicos
                };

                return (
                    <CircleMarker
                        key={`event-cluster-${index}-${event.id || index}`}
                        center={[eventLat, eventLng]}
                        radius={Math.max(8, Math.min(eventCount * 2, 30))}
                        pathOptions={{
                            color: severityColor,
                            fillColor: severityColor,
                            fillOpacity: 0.7,
                            weight: 2
                        }}
                    >
                        <Popup maxWidth={400} className="custom-popup" autoPan={true}>
                            <ClusterPopup
                                cluster={clusterData}
                                onShowDetails={() => handleShowEventDetails(clusterData)}
                            />
                        </Popup>
                        <LeafletTooltip>
                            {getEventTypeName(event.type)} - {eventCount} eventos
                        </LeafletTooltip>
                    </CircleMarker>
                );
            }

            // Evento individual - Popup detallado igual que antes
            const severityGradient = event.severity === 'critical' || event.severity === 'grave'
                ? 'linear-gradient(135deg, #ff4444, #cc0000)'
                : event.severity === 'high' || event.severity === 'moderada'
                    ? 'linear-gradient(135deg, #ff8800, #cc6600)'
                    : 'linear-gradient(135deg, #ffaa00, #cc8800)';

            return (
                <CircleMarker
                    key={`event-${index}-${event.id || index}`}
                    center={[eventLat, eventLng]}
                    radius={8}
                    pathOptions={{
                        color: severityColor,
                        fillColor: severityColor,
                        fillOpacity: 0.7,
                        weight: 2
                    }}
                >
                    <Popup maxWidth={450} className="custom-event-popup" autoPan={true} closeOnClick={false}>
                        <div style={{
                            fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif",
                            maxWidth: '400px',
                            background: 'white',
                            borderRadius: '12px',
                            boxShadow: '0 8px 32px rgba(0,0,0,0.15)',
                            overflow: 'hidden',
                            border: '2px solid #e0e0e0'
                        }}>
                            {/* Header con gradiente */}
                            <div style={{
                                background: severityGradient,
                                color: 'white',
                                padding: '16px 20px',
                                textAlign: 'center',
                                fontWeight: 'bold',
                                fontSize: '18px',
                                textShadow: '0 2px 4px rgba(0,0,0,0.3)'
                            }}>
                                🚨 {getEventTypeName(event.type)}
                            </div>

                            {/* Severidad */}
                            <div style={{
                                padding: '12px 20px',
                                textAlign: 'center',
                                fontWeight: 'bold',
                                fontSize: '14px',
                                color: event.severity === 'critical' || event.severity === 'grave' ? '#d32f2f' :
                                    event.severity === 'high' || event.severity === 'moderada' ? '#f57c00' : '#388e3c',
                                background: event.severity === 'critical' || event.severity === 'grave' ? '#ffebee' :
                                    event.severity === 'high' || event.severity === 'moderada' ? '#fff3e0' : '#e8f5e8',
                                borderBottom: '1px solid #eee'
                            }}>
                                Severidad: {getSeverityName(event.severity)}
                            </div>

                            {/* Hora */}
                            <div style={{
                                padding: '8px 20px',
                                textAlign: 'center',
                                color: '#666',
                                fontSize: '13px',
                                borderBottom: '1px solid #eee'
                            }}>
                                🕐 Hora: {eventTimestamp}
                            </div>

                            {/* Datos técnicos en grid */}
                            <div style={{
                                padding: '16px 20px',
                                display: 'grid',
                                gridTemplateColumns: '1fr 1fr',
                                gap: '12px'
                            }}>
                                {/* Índice Estabilidad */}
                                <div style={{
                                    padding: '8px 12px',
                                    borderRadius: '8px',
                                    textAlign: 'center',
                                    background: (event.si || 0) < 0.30 ? '#ffebee' : (event.si || 0) < 0.50 ? '#fff3e0' : '#e8f5e8',
                                    border: `2px solid ${(event.si || 0) < 0.30 ? '#f44336' : (event.si || 0) < 0.50 ? '#ff9800' : '#4caf50'}`
                                }}>
                                    <div style={{ fontSize: '11px', color: '#666', marginBottom: '4px' }}>ÍNDICE ESTABILIDAD</div>
                                    <div style={{
                                        fontSize: '16px',
                                        fontWeight: 'bold',
                                        color: (event.si || 0) < 0.30 ? '#d32f2f' : (event.si || 0) < 0.50 ? '#f57c00' : '#388e3c'
                                    }}>
                                        {((event.si || 0) * 100).toFixed(1)}%
                                    </div>
                                </div>

                                {/* Roll */}
                                <div style={{
                                    padding: '8px 12px',
                                    borderRadius: '8px',
                                    textAlign: 'center',
                                    background: Math.abs(event.roll || 0) > 10 ? '#ffebee' : '#f5f5f5',
                                    border: `2px solid ${Math.abs(event.roll || 0) > 10 ? '#f44336' : '#e0e0e0'}`
                                }}>
                                    <div style={{ fontSize: '11px', color: '#666', marginBottom: '4px' }}>ROLL</div>
                                    <div style={{
                                        fontSize: '16px',
                                        fontWeight: 'bold',
                                        color: Math.abs(event.roll || 0) > 10 ? '#d32f2f' : '#666'
                                    }}>
                                        {(event.roll || 0).toFixed(1)}°
                                    </div>
                                </div>

                                {/* Aceleración Lateral */}
                                <div style={{
                                    padding: '8px 12px',
                                    borderRadius: '8px',
                                    textAlign: 'center',
                                    background: Math.abs(event.ay || 0) > 3000 ? '#ffebee' : '#f5f5f5',
                                    border: `2px solid ${Math.abs(event.ay || 0) > 3000 ? '#f44336' : '#e0e0e0'}`
                                }}>
                                    <div style={{ fontSize: '11px', color: '#666', marginBottom: '4px' }}>ACEL. LATERAL</div>
                                    <div style={{
                                        fontSize: '16px',
                                        fontWeight: 'bold',
                                        color: Math.abs(event.ay || 0) > 3000 ? '#d32f2f' : '#666'
                                    }}>
                                        {(() => {
                                            const ayValue = event.ay || 0;
                                            if (Math.abs(ayValue) > 50000) return '❌ Error';
                                            return (ayValue / 1000).toFixed(2) + ' m/s²';
                                        })()}
                                    </div>
                                </div>

                                {/* Giro (gx) */}
                                <div style={{
                                    padding: '8px 12px',
                                    borderRadius: '8px',
                                    textAlign: 'center',
                                    background: Math.abs(event.gx || 0) > 45 ? '#ffebee' : '#f5f5f5',
                                    border: `2px solid ${Math.abs(event.gx || 0) > 45 ? '#f44336' : '#e0e0e0'}`
                                }}>
                                    <div style={{ fontSize: '11px', color: '#666', marginBottom: '4px' }}>GIRO (gx)</div>
                                    <div style={{
                                        fontSize: '16px',
                                        fontWeight: 'bold',
                                        color: Math.abs(event.gx || 0) > 45 ? '#d32f2f' : '#666'
                                    }}>
                                        {(() => {
                                            const gxValue = event.gx || 0;
                                            if (!gxValue || gxValue === 0 || Math.abs(gxValue) > 720) return 'N/A';
                                            return gxValue.toFixed(1) + '°/s';
                                        })()}
                                    </div>
                                </div>
                            </div>

                            {/* Rotativo - velocidad quitada por ahora */}
                            <div style={{
                                padding: '16px 20px',
                                borderTop: '1px solid #eee',
                                display: 'flex',
                                justifyContent: 'center'
                            }}>
                                {/* Rotativo */}
                                <div style={{
                                    padding: '8px 12px',
                                    borderRadius: '8px',
                                    textAlign: 'center',
                                    background: event.rotativoState === 1 ? '#ffebee' : '#e8f5e8',
                                    border: `2px solid ${event.rotativoState === 1 ? '#f44336' : '#4caf50'}`
                                }}>
                                    <div style={{ fontSize: '11px', color: '#666', marginBottom: '4px' }}>ROTATIVO</div>
                                    <div style={{
                                        fontSize: '16px',
                                        fontWeight: 'bold',
                                        color: event.rotativoState === 1 ? '#d32f2f' : '#388e3c'
                                    }}>
                                        {event.rotativoState === 1 ? '🔴 ENCENDIDO' : '🟢 APAGADO'}
                                    </div>
                                </div>
                            </div>

                            {/* GPS Correlacionado */}
                            {event.gpsTimeDiff !== undefined && (
                                <div style={{
                                    padding: '8px 20px',
                                    textAlign: 'center',
                                    color: '#666',
                                    fontSize: '12px',
                                    borderTop: '1px solid #eee',
                                    background: '#f8f9fa'
                                }}>
                                    📍 GPS correlacionado: ±{Math.floor((event.gpsTimeDiff || 0) / 1000)}s
                                </div>
                            )}
                        </div>
                    </Popup>
                    <LeafletTooltip>
                        {getEventTypeName(event.type)} - {getSeverityName(event.severity)}
                    </LeafletTooltip>
                </CircleMarker>
            );
        });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleShowEventDetails/vehicleName stable
    }, [eventsMadrid]);

    // Crear polylines y marcadores de inicio/fin
    // ✅ Incluir canvasRenderer en las dependencias para re-renderizar cuando esté disponible
    const routeElements = useMemo(() => {
        const elements: React.ReactNode[] = [];

        if (routeMadrid.length < 2 || sessionPointsMap.size === 0) {
            return elements;
        }

        let colorIndex = 0;
        let sessionIndex = 0;

        sessionPointsMap.forEach((points, sessionId) => {
            if (!points || points.length < 2) return;

            const color = palette[colorIndex % palette.length];
            colorIndex++;
            sessionIndex++;

            const firstPoint = points[0];
            const lastPoint = points[points.length - 1];
            const startTime = toDate(firstPoint.timestamp);
            const endTime = toDate(lastPoint.timestamp);

            const formatTime = (date: Date | null): string => {
                if (!date) return '--:--';
                return date.toLocaleTimeString('es-ES', {
                    hour: '2-digit',
                    minute: '2-digit'
                });
            };

            // Verificar si hay eventos en las posiciones de inicio/fin
            const hasEventAtStartPoint = eventsMadrid.some((e: EventPoint) =>
                e.lat && e.lng &&
                Math.abs(e.lat - firstPoint.lat) < 0.0001 &&
                Math.abs(e.lng - firstPoint.lng) < 0.0001
            );

            const hasEventAtEndPoint = eventsMadrid.some((e: EventPoint) =>
                e.lat && e.lng &&
                Math.abs(e.lat - lastPoint.lat) < 0.0001 &&
                Math.abs(e.lng - lastPoint.lng) < 0.0001
            );

            const isSamePoint = firstPoint.lat === lastPoint.lat && firstPoint.lng === lastPoint.lng;

            // Partir por hueco temporal: no dibujar línea recta entre sesiones (ej. 15:00 → 18:00)
            const MAX_GAP_MS = 15 * 60 * 1000;
            const segments: RoutePoint[][] = [];
            let current: RoutePoint[] = [];
            for (let i = 0; i < points.length; i++) {
                const p = points[i];
                if (current.length === 0) {
                    current.push(p);
                    continue;
                }
                const prev = current[current.length - 1];
                const t1 = toDate(prev.timestamp)?.getTime() ?? 0;
                const t2 = toDate(p.timestamp)?.getTime() ?? 0;
                if (t2 - t1 > MAX_GAP_MS) {
                    if (current.length > 0) segments.push([...current]);
                    current = [p];
                } else {
                    current.push(p);
                }
            }
            if (current.length > 0) segments.push(current);

            // Una Polyline por segmento (evita línea recta en huecos)
            segments.forEach((seg, segIdx) => {
                if (seg.length < 2) return;
                const coordinates = seg.map(p => [p.lat, p.lng] as [number, number]);
                const segStart = toDate(seg[0].timestamp);
                const segEnd = toDate(seg[seg.length - 1].timestamp);
                const polylineProps: {
                    positions: [number, number][];
                    pathOptions: L.PathOptions;
                    renderer?: L.Renderer;
                } = {
                    positions: coordinates,
                    pathOptions: {
                        color,
                        weight: 3,
                        opacity: 0.9
                    }
                };
                if (canvasRenderer) {
                    try {
                        polylineProps.renderer = canvasRenderer;
                    } catch (e) {
                        logger.warn('Error asignando canvas renderer, usando SVG por defecto', { e });
                    }
                }
                elements.push(
                    <Polyline
                        key={`route-${sessionId}-${segIdx}`}
                        {...polylineProps}
                    >
                        <LeafletTooltip>
                            {formatTime(segStart)} - {formatTime(segEnd)}
                        </LeafletTooltip>
                    </Polyline>
                );
            });

            // Marcador de inicio
            if (firstPoint.lat && firstPoint.lng && !hasEventAtStartPoint) {
                const startIcon = L.divIcon({
                    className: 'custom-marker',
                    html: `
                        <div style="
                            background-color: #d3d3d3;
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
                            ⚪
                        </div>
                    `,
                    iconSize: [30, 30],
                    iconAnchor: [15, 15]
                });

                elements.push(
                    <Marker
                        key={`start-${sessionId}`}
                        position={[firstPoint.lat, firstPoint.lng]}
                        icon={startIcon}
                    >
                        <Popup>
                            <div>
                                <h4>⚪ Inicio Recorrido {sessionIndex}</h4>
                                <p><strong>Vehículo:</strong> {vehicleName || 'N/A'}</p>
                                <p><strong>Hora:</strong> {formatTime(startTime)}</p>
                                <p><strong>Color:</strong> <span style={{ color }}>●</span> {color}</p>
                            </div>
                        </Popup>
                    </Marker>
                );
            }

            // Marcador de fin
            if (lastPoint.lat && lastPoint.lng && !isSamePoint && !hasEventAtEndPoint) {
                const endIcon = L.divIcon({
                    className: 'custom-marker',
                    html: `
                        <div style="
                            background-color: #696969;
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
                            ⚫
                        </div>
                    `,
                    iconSize: [30, 30],
                    iconAnchor: [15, 15]
                });

                elements.push(
                    <Marker
                        key={`end-${sessionId}`}
                        position={[lastPoint.lat, lastPoint.lng]}
                        icon={endIcon}
                    >
                        <Popup>
                            <div>
                                <h4>⚫ Fin Recorrido {sessionIndex}</h4>
                                <p><strong>Vehículo:</strong> {vehicleName || 'N/A'}</p>
                                <p><strong>Hora:</strong> {formatTime(endTime)}</p>
                                <p><strong>Color:</strong> <span style={{ color }}>●</span> {color}</p>
                            </div>
                        </Popup>
                    </Marker>
                );
            }
        });

        return elements;
        // eslint-disable-next-line react-hooks/exhaustive-deps -- palette is stable constant array
    }, [routeMadrid, sessionPointsMap, eventsMadrid, vehicleName, palette, canvasRenderer]);

    // Calcular bounds para fitBounds - ESPERAR a que el Polyline se renderice (solo Madrid)
    React.useEffect(() => {
        if (routeMadrid.length > 0 && mapRef.current) {
            // ✅ CORRECCIÓN: Esperar a que el Polyline se renderice antes de hacer fitBounds
            // Esto evita que el mapa se desplace cuando el Polyline se renderiza después
            const waitForPolylineAndFitBounds = async () => {
                // Esperar un frame para que React renderice el Polyline
                await new Promise(resolve => requestAnimationFrame(resolve));
                // Esperar otro frame para asegurar que el Polyline esté en el DOM
                await new Promise(resolve => requestAnimationFrame(resolve));
                // Esperar un poco más para que Leaflet procese el Polyline
                await new Promise(resolve => setTimeout(resolve, 100));

                if (mapRef.current) {
                    const bounds = L.latLngBounds(
                        routeMadrid.map(p => [p.lat, p.lng] as [number, number])
                    );

                    // Invalidar tamaño antes de fitBounds
                    mapRef.current.invalidateSize();

                    // Hacer fitBounds con padding
                    mapRef.current.fitBounds(bounds.pad(0.1), {
                        animate: false,
                        padding: [50, 50]
                    });

                    window.routeBounds = bounds;
                }
            };

            waitForPolylineAndFitBounds();
        }
    }, [routeMadrid]);

    if (!routeMadrid || routeMadrid.length === 0) {
        return (
            <div className="h-full flex items-center justify-center" style={{ backgroundColor: '#ffffff' }}>
                <div className="flex flex-col items-center gap-2 text-slate-600 p-3">
                    <Box sx={{ fontSize: 64 }}>
                        📍
                    </Box>
                    <h6 className="text-lg font-semibold">No hay datos de ruta</h6>
                </div>
            </div>
        );
    }

    return (
        <div
            className={`route-map-container ${isFullscreen ? 'fixed inset-0 z-[9999]' : ''}`}
            id="sessions-route-map-container"
            style={{
                width: '100%',
                height: height,
                position: 'relative',
                ...(isFullscreen ? {
                    height: 'calc(100vh - 60px)',
                    width: '100vw',
                    backgroundColor: 'white'
                } : {})
            }}
        >
            <MapContainer
                center={mapCenter}
                zoom={mapZoom}
                className="h-full w-full"
                style={{ height: '100%', width: '100%' }}
                zoomControl={false}
                ref={mapRef}
            >
                <SessionsRouteMapExposer />
                <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution='© OpenStreetMap contributors'
                />

                <MapUpdater center={mapCenter} zoom={mapZoom} />
                <CanvasRendererProvider onRendererReady={setCanvasRenderer} />
                <MapControls
                    onFullscreen={handleFullscreen}
                    isFullscreen={isFullscreen}
                    onResetView={handleResetView}
                />

                {/* Rutas */}
                {routeElements}

                {/* Eventos con MarkerClusterGroup (igual que Puntos Negros) */}
                {eventMarkers.length > 0 && (
                    <MarkerClusterGroup
                        chunkedLoading
                        zoomToBoundsOnClick={false}
                        spiderfyOnMaxZoom={true}
                        maxClusterRadius={80}
                    >
                        {eventMarkers}
                    </MarkerClusterGroup>
                )}
            </MapContainer>

            {/* Modal de detalles de eventos (igual que BlackSpotsTab) */}
            {selectedCluster && (
                <EventDetailsErrorBoundary>
                    <EventDetailsModal
                        open={showEventDetails}
                        onClose={handleCloseEventDetails}
                        events={selectedCluster.events || []}
                        location={selectedCluster.location || `${selectedCluster.lat?.toFixed(4)}, ${selectedCluster.lng?.toFixed(4)}`}
                        coordinates={{ lat: selectedCluster.lat, lng: selectedCluster.lng }}
                    />
                </EventDetailsErrorBoundary>
            )}
        </div>
    );
};

export default RouteMapComponent;
