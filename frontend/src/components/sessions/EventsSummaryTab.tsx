import { MapIcon } from '@heroicons/react/24/outline';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    CircleMarker,
    Tooltip as LeafletTooltip,
    MapContainer,
    Popup,
    TileLayer
} from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { MAP_CONFIG, SESSION_ENDPOINTS } from '../../config/api';
import { useAuth } from '../../contexts/AuthContext';
import { apiService } from '../../services/api';
import { logger } from '../../utils/logger';
import LocationDisplay from '../LocationDisplay';
import { MapControls } from '../maps/MapControls';
import { MapUpdater } from '../maps/MapUpdater';

interface EventsSummaryTabProps {
    sessionId: string | null;
}

/** Evento puntual dentro de un cluster (API events summary) */
interface SummaryMapEvent {
    id?: string;
    lat: number;
    lng: number;
    severity?: string;
    type?: string;
    si?: number;
    roll?: number;
    ay?: number;
    gx?: number;
    speed?: number;
    rotativoState?: number;
    timestamp?: string | number | Date;
}

interface EventsSummaryCluster {
    id?: string;
    lat: number;
    lng: number;
    dominantSeverity?: string;
    events?: SummaryMapEvent[];
    location?: string;
    frequency?: number;
    durationSeconds?: number;
    severity_counts?: { grave?: number; moderada?: number; leve?: number };
}

const EventsSummaryTab: React.FC<EventsSummaryTabProps> = ({ sessionId }) => {
    const { user: _user } = useAuth();
    const [clusters, setClusters] = useState<EventsSummaryCluster[]>([]);
    const [stats, setStats] = useState({ grave: 0, moderada: 0, leve: 0, total: 0 });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [clusterRadius, setClusterRadius] = useState(30);
    const [timeWindow, setTimeWindow] = useState(60);
    const [mapCenter, setMapCenter] = useState<[number, number]>([40.5149, -3.7578]);
    const [mapZoom, setMapZoom] = useState(12);
    const mapRef = useRef<L.Map | null>(null);
    const mapContainerRef = useRef<HTMLDivElement | null>(null);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const loadEventsSummary = useCallback(async () => {
        if (!sessionId) {
            setClusters([]);
            setStats({ grave: 0, moderada: 0, leve: 0, total: 0 });
            return;
        }

        try {
            setLoading(true);
            setError(null);

            const params = new URLSearchParams({
                sessionId,
                clusterRadius: clusterRadius.toString(),
                timeWindow: timeWindow.toString()
            });

            const response = await apiService.get<{
                clusters: EventsSummaryCluster[];
                totalEvents: number;
                stats: { grave: number; moderada: number; leve: number };
            }>(`${SESSION_ENDPOINTS.EVENTS_SUMMARY}?${params.toString()}`);

            if (response.success && response.data) {
                setClusters(response.data.clusters || []);
                setStats({
                    grave: response.data.stats.grave || 0,
                    moderada: response.data.stats.moderada || 0,
                    leve: response.data.stats.leve || 0,
                    total: response.data.totalEvents || 0
                });

                // Centrar mapa en el primer cluster si existe
                if (response.data.clusters && response.data.clusters.length > 0) {
                    const firstCluster = response.data.clusters[0];
                    setMapCenter([firstCluster.lat, firstCluster.lng]);
                    setMapZoom(13);
                }
            }
        } catch (err: unknown) {
            logger.error('Error cargando resumen de eventos:', err);
            setError('Error al cargar resumen de eventos');
        } finally {
            setLoading(false);
        }
    }, [sessionId, clusterRadius, timeWindow]);

    useEffect(() => {
        loadEventsSummary();
    }, [loadEventsSummary]);

    const getSeverityColor = useCallback((severity: string): string => {
        switch (severity) {
            case 'grave':
                return '#EF4444'; // Rojo
            case 'moderada':
                return '#F97316'; // Naranja
            case 'leve':
                return '#F59E0B'; // Amarillo
            default:
                return '#9CA3AF'; // Gris
        }
    }, []);

    const mapMarkers = useMemo(() => {
        return clusters.flatMap((cluster, clusterIndex) => {
            const clusterEvents = Array.isArray(cluster.events) ? cluster.events : [];

            return clusterEvents
                .filter((event: SummaryMapEvent) => event.lat != null && event.lng != null)
                .map((event: SummaryMapEvent, eventIndex: number) => (
                    <CircleMarker
                        key={`event-${clusterIndex}-${eventIndex}-${event.id || eventIndex}`}
                        center={[event.lat, event.lng]}
                        radius={8}
                        pathOptions={{
                            color: getSeverityColor(event.severity || cluster.dominantSeverity || ''),
                            fillColor: getSeverityColor(event.severity || cluster.dominantSeverity || ''),
                            fillOpacity: 0.7,
                            weight: 2
                        }}
                    >
                        <Popup maxWidth={400} autoPan={true}>
                            <div style={{ padding: '8px', minWidth: '300px' }}>
                                <div style={{ fontWeight: 'bold', marginBottom: '8px', fontSize: '14px' }}>
                                    {event.type || 'Evento de Estabilidad'}
                                </div>
                                <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                                    <strong>Severidad:</strong> {event.severity || cluster.dominantSeverity}
                                </div>
                                {event.si !== undefined && (
                                    <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                                        <strong>Índice Estabilidad:</strong> {((event.si || 0) * 100).toFixed(1)}%
                                    </div>
                                )}
                                {event.roll !== undefined && (
                                    <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                                        <strong>Roll:</strong> {(event.roll || 0).toFixed(1)}°
                                    </div>
                                )}
                                {event.ay !== undefined && (
                                    <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                                        <strong>Acel. Lateral:</strong> {((event.ay || 0) / 1000).toFixed(2)} m/s²
                                    </div>
                                )}
                                {event.gx !== undefined && (
                                    <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                                        <strong>Giro (gx):</strong> {(event.gx || 0).toFixed(1)}°/s
                                    </div>
                                )}
                                {event.speed !== undefined && (
                                    <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                                        <strong>Velocidad:</strong> {(event.speed || 0).toFixed(1)} km/h
                                    </div>
                                )}
                                {event.rotativoState !== undefined && (
                                    <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                                        <strong>Rotativo:</strong> {event.rotativoState > 0 ? '🟢 ENCENDIDO' : '⚫ APAGADO'}
                                    </div>
                                )}
                                {event.timestamp && (
                                    <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                                        <strong>Fecha/Hora:</strong> {new Date(event.timestamp).toLocaleString('es-ES')}
                                    </div>
                                )}
                            </div>
                        </Popup>
                        <LeafletTooltip>
                            {event.severity || cluster.dominantSeverity} - {event.type || 'Evento'}
                        </LeafletTooltip>
                    </CircleMarker>
                ));
        });
    }, [clusters, getSeverityColor]);

    const handleFullscreen = useCallback(() => {
        if (!mapContainerRef.current) return;

        if (!document.fullscreenElement) {
            mapContainerRef.current.requestFullscreen().then(() => {
                setIsFullscreen(true);
                setTimeout(() => {
                    if (mapRef.current) {
                        mapRef.current.invalidateSize();
                    }
                }, 100);
            });
        } else {
            document.exitFullscreen().then(() => {
                setIsFullscreen(false);
                setTimeout(() => {
                    if (mapRef.current) {
                        mapRef.current.invalidateSize();
                    }
                }, 100);
            });
        }
    }, []);

    const handleResetView = useCallback(() => {
        setMapCenter([40.5149, -3.7578]);
        setMapZoom(12);
    }, []);

    if (!sessionId) {
        return (
            <div className="flex items-center justify-center p-8">
                <p className="text-slate-600">Selecciona una sesión para ver el resumen de eventos</p>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="flex items-center justify-center p-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500"></div>
                <span className="ml-2 text-slate-600">Cargando resumen de eventos...</span>
            </div>
        );
    }

    if (error) {
        return (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <div className="flex items-center gap-2 text-red-700">
                    <span className="text-sm">{error}</span>
                </div>
            </div>
        );
    }

    return (
        <div style={{ padding: '24px 0', backgroundColor: '#ffffff' }}>
            {/* Filtros */}
            <div className="rounded-xl shadow-sm border border-blue-300 p-2" style={{ margin: '4px 24px 0 24px', backgroundColor: '#ffffff' }}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            Radio Cluster: {clusterRadius}m
                        </label>
                        <input
                            type="range"
                            min="10"
                            max="100"
                            step="5"
                            value={clusterRadius}
                            onChange={(e) => setClusterRadius(parseInt(e.target.value))}
                            className="w-full h-1.5"
                            style={{ accentColor: '#3b82f6' }}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                            Ventana Temporal: {timeWindow}s
                        </label>
                        <input
                            type="range"
                            min="10"
                            max="300"
                            step="10"
                            value={timeWindow}
                            onChange={(e) => setTimeWindow(parseInt(e.target.value))}
                            className="w-full h-1.5"
                            style={{ accentColor: '#3b82f6' }}
                        />
                    </div>
                </div>
            </div>

            {/* Estadísticas */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4" style={{ margin: '0 24px' }}>
                <div className="bg-slate-100 rounded-xl shadow-sm border-2 border-slate-300 p-4">
                    <div className="text-sm font-medium text-slate-700 mb-1">Total Eventos</div>
                    <div className="text-2xl font-bold text-slate-800">{stats.total}</div>
                </div>
                <div className="bg-red-100 rounded-xl shadow-sm border-2 border-red-300 p-4">
                    <div className="text-sm font-medium text-red-700 mb-1">Graves</div>
                    <div className="text-2xl font-bold text-red-600">{stats.grave}</div>
                </div>
                <div className="bg-orange-100 rounded-xl shadow-sm border-2 border-orange-300 p-4">
                    <div className="text-sm font-medium text-orange-700 mb-1">Moderadas</div>
                    <div className="text-2xl font-bold text-orange-600">{stats.moderada}</div>
                </div>
                <div className="bg-yellow-100 rounded-xl shadow-sm border-2 border-yellow-300 p-4">
                    <div className="text-sm font-medium text-yellow-700 mb-1">Leves</div>
                    <div className="text-2xl font-bold text-yellow-600">{stats.leve}</div>
                </div>
            </div>

            {/* Mapa y Ranking */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4" style={{ margin: '0 24px' }}>
                {/* Mapa */}
                <div className="lg:col-span-2">
                    <div className="rounded-xl shadow-sm border border-slate-200 p-4" style={{ backgroundColor: '#ffffff' }}>
                        <div className="flex items-center gap-2 mb-3" style={{ backgroundColor: '#1e3a8a', padding: '12px', borderRadius: '8px' }}>
                            <MapIcon className="h-5 w-5 text-white" />
                            <h3 className="text-base font-semibold text-white">
                                Mapa de Eventos Agrupados
                            </h3>
                        </div>

                        <div className="mb-2 flex gap-3 text-xs">
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-red-500 rounded-full"></div>
                                <span>Graves</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-orange-500 rounded-full"></div>
                                <span>Moderadas</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-yellow-500 rounded-full"></div>
                                <span>Leves</span>
                            </div>
                        </div>

                        <div
                            ref={mapContainerRef}
                            className={`${isFullscreen ? 'fixed inset-0 z-[9999]' : 'h-[500px]'} rounded-lg border border-slate-300 overflow-hidden`}
                            style={isFullscreen ? { height: '100vh', width: '100vw' } : {}}
                        >
                            <MapContainer
                                center={mapCenter}
                                zoom={mapZoom}
                                className="h-full w-full"
                                style={{ height: '100%', width: '100%' }}
                                zoomControl={false}
                                ref={mapRef}
                            >
                                <TileLayer
                                    url={`https://api.tomtom.com/map/1/tile/basic/main/{z}/{x}/{y}.png?key=${MAP_CONFIG.TOMTOM_KEY}`}
                                    attribution='&copy; <a href="https://www.tomtom.com/">TomTom</a>'
                                />

                                <MapUpdater center={mapCenter} zoom={mapZoom} />
                                <MapControls
                                    onFullscreen={handleFullscreen}
                                    isFullscreen={isFullscreen}
                                    onResetView={handleResetView}
                                />

                                <MarkerClusterGroup
                                    chunkedLoading
                                    zoomToBoundsOnClick={false}
                                    spiderfyOnMaxZoom={true}
                                    maxClusterRadius={80}
                                >
                                    {mapMarkers}
                                </MarkerClusterGroup>
                            </MapContainer>
                        </div>
                    </div>
                </div>

                {/* Ranking de Clusters */}
                <div className="lg:col-span-1">
                    <div className="rounded-xl shadow-sm border border-slate-200 p-4" style={{ backgroundColor: '#ffffff' }}>
                        <h3 className="text-sm font-semibold text-white mb-2" style={{ backgroundColor: '#1e3a8a', padding: '12px', borderRadius: '8px', marginBottom: '12px' }}>
                            🏆 Clusters de Eventos
                        </h3>

                        <div className="space-y-3" style={{ backgroundColor: '#ffffff' }}>
                            {clusters.length === 0 ? (
                                <div className="text-center py-8 text-slate-500">
                                    <p>No hay clusters para mostrar</p>
                                </div>
                            ) : (
                                clusters.map((cluster, idx) => (
                                    <div
                                        key={cluster.id || idx}
                                        className="border border-slate-200 rounded-lg p-4 cursor-pointer hover:shadow-md transition-all"
                                        style={{ backgroundColor: '#ffffff' }}
                                        onClick={() => {
                                            setMapCenter([cluster.lat, cluster.lng]);
                                            setMapZoom(15);
                                        }}
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className={`text-2xl font-bold ${idx === 0 ? 'text-yellow-500' :
                                                idx === 1 ? 'text-slate-400' :
                                                    idx === 2 ? 'text-amber-600' :
                                                        'text-slate-600'
                                                }`}>
                                                {idx + 1}
                                            </div>

                                            <div className="flex-1">
                                                <div className="font-semibold text-slate-800 mb-1">
                                                    <LocationDisplay
                                                        lat={cluster.lat}
                                                        lng={cluster.lng}
                                                        fallbackText={cluster.location}
                                                    />
                                                </div>

                                                <div className="text-sm text-slate-600 space-y-1">
                                                    <div className="flex justify-between">
                                                        <span>Eventos:</span>
                                                        <span className="font-bold">{cluster.frequency}</span>
                                                    </div>

                                                    {(cluster.durationSeconds || 0) > 0 && (
                                                        <div className="flex justify-between">
                                                            <span>Duración:</span>
                                                            <span className="font-bold">{(cluster.durationSeconds || 0).toFixed(1)}s</span>
                                                        </div>
                                                    )}

                                                    <div className="flex gap-2 mt-2">
                                                        <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded-lg text-xs font-medium">
                                                            🔴 {cluster.severity_counts?.grave || 0}
                                                        </span>
                                                        <span className="px-2 py-0.5 bg-orange-100 text-orange-700 rounded-lg text-xs font-medium">
                                                            🟠 {cluster.severity_counts?.moderada || 0}
                                                        </span>
                                                        <span className="px-2 py-0.5 bg-yellow-100 text-yellow-700 rounded-lg text-xs font-medium">
                                                            🟡 {cluster.severity_counts?.leve || 0}
                                                        </span>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default EventsSummaryTab;

