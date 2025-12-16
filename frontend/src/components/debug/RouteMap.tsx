/**
 * 🗺️ RouteMap - Mapa del recorrido
 * 
 * Muestra el mapa del recorrido con ruta GPS, eventos de estabilidad y excesos de velocidad.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import { Map as MapIcon, Route as RouteIcon, Speed as SpeedIcon, Warning as WarningIcon } from '@mui/icons-material';
import { Box, Card, CardContent, Chip, Typography } from '@mui/material';
import L from 'leaflet';
import React, { memo, useCallback, useMemo } from 'react';
import { CircleMarker, MapContainer, Marker, Polygon, Polyline, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet';
import type { RouteMetrics } from '../../../backend/src/services/debug/types';

// Fix para iconos de Leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

interface RouteMapProps {
    ruta: RouteMetrics;
    timeline?: Array<{
        idx: number;
        tMs: number;
        timestamp: string;
        lat: number;
        lon: number;
        speedKmh: number | null;
        rotativo: 'ON' | 'OFF' | 'UNKNOWN';
        opKey: 0 | 1 | 2 | 3 | 5;
        inGeofence: boolean;
        geofenceId?: string;
        geofenceName?: string;
        geofenceTag?: string | null;
    }>;
    currentIdx?: number;
    showRouteUntilCurrent?: boolean;
    highlightActiveSegment?: boolean;
    onPointClick?: (anchorIdx: number) => void;
    onEventClick?: (type: 'stability' | 'speed' | 'geofence', anchorIdx?: number, timestamp?: string) => void;
    onMapReady?: (map: L.Map) => void;
}

export const RouteMap: React.FC<RouteMapProps> = memo(({
    ruta,
    timeline,
    currentIdx,
    showRouteUntilCurrent = false,
    highlightActiveSegment = false,
    onPointClick,
    onEventClick,
    onMapReady
}) => {
    const mapRef = React.useRef<L.Map | null>(null);

    // Calcular centro: si hay currentIdx y timeline, centrar en ese punto
    const center: [number, number] = useMemo(() => {
        if (currentIdx !== undefined && timeline && timeline.length > 0 && currentIdx < timeline.length) {
            const currentPoint = timeline[currentIdx];
            return [currentPoint.lat, currentPoint.lon];
        }
        return [
            (ruta.bounds.north + ruta.bounds.south) / 2,
            (ruta.bounds.east + ruta.bounds.west) / 2
        ];
    }, [ruta.bounds, currentIdx, timeline]);

    // Polyline hasta currentIdx si showRouteUntilCurrent está activo
    const polylinePositions = useMemo(() => {
        if (showRouteUntilCurrent && currentIdx !== undefined && timeline && currentIdx < timeline.length) {
            // Subsampling: cada 10 puntos si hay muchos
            const points = timeline.slice(0, currentIdx + 1);
            const subsampled = points.length > 1000
                ? points.filter((_, idx) => idx % 10 === 0 || idx === points.length - 1)
                : points;
            return subsampled.map(p => [p.lat, p.lon] as [number, number]);
        }
        return ruta.puntos.map(p => [p.lat, p.lon] as [number, number]);
    }, [ruta.puntos, showRouteUntilCurrent, currentIdx, timeline]);

    // Función para encontrar índice en timeline por timestamp
    const findTimelineIdx = useCallback((timestamp: string): number | undefined => {
        if (!timeline || timeline.length === 0) return undefined;
        const targetTime = new Date(timestamp).getTime();
        let closestIdx = 0;
        let minDiff = Math.abs(timeline[0].tMs - targetTime);
        for (let i = 1; i < timeline.length; i++) {
            const diff = Math.abs(timeline[i].tMs - targetTime);
            if (diff < minDiff) {
                minDiff = diff;
                closestIdx = i;
            }
        }
        return closestIdx;
    }, [timeline]);

    // Función para manejar click en punto GPS
    const handlePointClick = useCallback((point: typeof ruta.puntos[0], idx: number) => {
        if (!onPointClick) return;
        // Buscar en timeline por timestamp
        if (timeline) {
            const timelineIdx = findTimelineIdx(point.timestamp);
            if (timelineIdx !== undefined) {
                onPointClick(timelineIdx);
                return;
            }
        }
        // Fallback: usar índice del punto GPS si no hay timeline
        if (timeline && idx < timeline.length) {
            onPointClick(idx);
        }
    }, [onPointClick, timeline, findTimelineIdx]);

    // Componente interno para centrar el mapa cuando cambie currentIdx
    const MapCenterHandler: React.FC<{ center: [number, number]; onMapReady?: (map: L.Map) => void }> = ({ center, onMapReady }) => {
        const map = useMap();

        React.useEffect(() => {
            map.setView(center, map.getZoom());
            if (onMapReady) {
                onMapReady(map);
            }
        }, [center, map, onMapReady]);

        return null;
    };

    // ✅ Geocercas y eventos de geocerca opcionales (si backend los expone)
    const geofences: Array<{
        id: string;
        name: string;
        polygon?: Array<[number, number]>;
        color?: string;
        type?: string;
    }> = (ruta as any).geocercas || [];

    const geofenceEvents: Array<{
        geofenceId: string;
        geofenceName?: string;
        type: 'ENTER' | 'EXIT';
        lat: number;
        lon: number;
        timestamp: string;
    }> = (ruta as any).eventosGeocerca || [];

    if (!ruta.puntos || ruta.puntos.length === 0) {
        return null;
    }

    return (
        <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <RouteIcon color="primary" /> Mapa del Recorrido
                </Typography>

                <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
                    <Chip
                        icon={<RouteIcon />}
                        label={`${ruta.puntos.length} puntos GPS`}
                        color="primary"
                        variant="outlined"
                    />
                    <Chip
                        icon={<WarningIcon />}
                        label={`${ruta.eventosEstabilidad?.length || 0} eventos estabilidad`}
                        color="warning"
                        variant="outlined"
                    />
                    <Chip
                        icon={<SpeedIcon />}
                        label={`${ruta.eventosVelocidad?.length || 0} excesos velocidad`}
                        color="error"
                        variant="outlined"
                    />
                    {geofenceEvents.length > 0 && (
                        <Chip
                            icon={<MapIcon />}
                            label={`${geofenceEvents.length} eventos geocerca`}
                            color="secondary"
                            variant="outlined"
                        />
                    )}
                </Box>

                {/* Contenedor mapa con altura fija para evitar cambios de tamaño */}
                <Box
                    sx={{
                        height: 500,
                        minHeight: 500,
                        maxHeight: 500,
                        borderRadius: 2,
                        overflow: 'hidden',
                        border: '1px solid #ddd'
                    }}
                >
                    <MapContainer
                        center={center}
                        zoom={13}
                        style={{ height: '100%', width: '100%' }}
                    >
                        <TileLayer
                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                            attribution='&copy; OpenStreetMap contributors'
                        />

                        {/* Geocercas (si están disponibles) */}
                        {geofences.map((geofence, idx) => (
                            geofence.polygon && geofence.polygon.length > 2 ? (
                                <Polygon
                                    key={`gf-${geofence.id}-${idx}`}
                                    positions={geofence.polygon.map(([lat, lon]) => [lat, lon] as [number, number])}
                                    pathOptions={{
                                        color: geofence.color || '#0ea5e9',
                                        weight: 2,
                                        fillOpacity: 0.1
                                    }}
                                >
                                    <Tooltip>
                                        <strong>{geofence.name}</strong><br />
                                        {geofence.type || 'Geocerca'}
                                    </Tooltip>
                                </Polygon>
                            ) : null
                        ))}

                        {/* Ruta del recorrido coloreada por velocidad - puntos clickeables */}
                        {ruta.puntos.map((punto, idx) => {
                            // Mostrar solo algunos puntos para no saturar (cada 10 puntos)
                            if (idx % 10 !== 0 && idx !== ruta.puntos.length - 1) return null;
                            return (
                                <CircleMarker
                                    key={`gps-${idx}`}
                                    center={[punto.lat, punto.lon]}
                                    radius={3}
                                    fillColor="#3388ff"
                                    fillOpacity={0.6}
                                    color="#fff"
                                    weight={1}
                                    eventHandlers={{
                                        click: () => handlePointClick(punto, idx)
                                    }}
                                >
                                    <Tooltip>
                                        <strong>Punto GPS</strong><br />
                                        {new Date(punto.timestamp).toLocaleTimeString('es-ES')}<br />
                                        Velocidad: {punto.speed.toFixed(1)} km/h<br />
                                        <em>Click para ver detalles</em>
                                    </Tooltip>
                                </CircleMarker>
                            );
                        })}

                        {/* Ruta del recorrido coloreada por velocidad */}
                        <Polyline
                            positions={polylinePositions}
                            color="#3388ff"
                            weight={3}
                            opacity={0.7}
                        />

                        {/* ✅ NUEVO: Marker del punto actual si hay currentIdx */}
                        {currentIdx !== undefined && timeline && currentIdx < timeline.length && (
                            <>
                                <Marker
                                    position={[timeline[currentIdx].lat, timeline[currentIdx].lon]}
                                    icon={L.icon({
                                        iconUrl: 'https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-blue.png',
                                        shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/0.7.7/images/marker-shadow.png',
                                        iconSize: [25, 41],
                                        iconAnchor: [12, 41],
                                        popupAnchor: [1, -34],
                                        shadowSize: [41, 41]
                                    })}
                                >
                                    <Popup>
                                        <strong>Punto Actual</strong><br />
                                        {new Date(timeline[currentIdx].timestamp).toLocaleTimeString('es-ES')}<br />
                                        Clave: {timeline[currentIdx].opKey}<br />
                                        Velocidad: {timeline[currentIdx].speedKmh !== null ? `${timeline[currentIdx].speedKmh.toFixed(1)} km/h` : 'N/A'}
                                    </Popup>
                                </Marker>
                                <MapCenterHandler
                                    center={[timeline[currentIdx].lat, timeline[currentIdx].lon]}
                                    onMapReady={onMapReady}
                                />
                            </>
                        )}

                        {/* Eventos de estabilidad */}
                        {ruta.eventosEstabilidad?.map((evento, idx) => {
                            const eventWithAnchor = evento as any;
                            const anchorIdx = eventWithAnchor.anchorIdx ?? findTimelineIdx(evento.timestamp);
                            return (
                                <CircleMarker
                                    key={`est-${idx}`}
                                    center={[evento.lat, evento.lon]}
                                    radius={8}
                                    fillColor={
                                        evento.severidad === 'GRAVE' ? '#ef4444' :
                                            evento.severidad === 'MODERADA' ? '#f97316' : '#eab308'
                                    }
                                    fillOpacity={0.8}
                                    color="#fff"
                                    weight={2}
                                    eventHandlers={{
                                        click: () => {
                                            if (onEventClick && anchorIdx !== undefined) {
                                                onEventClick('stability', anchorIdx, evento.timestamp);
                                            }
                                        }
                                    }}
                                >
                                    <Tooltip>
                                        <strong>{evento.tipo}</strong><br />
                                        Severidad: {evento.severidad}<br />
                                        SI: {(evento.si * 100).toFixed(1)}%<br />
                                        {new Date(evento.timestamp).toLocaleTimeString('es-ES')}<br />
                                        <em>Click para ver detalles</em>
                                    </Tooltip>
                                </CircleMarker>
                            );
                        })}

                        {/* Eventos de velocidad */}
                        {ruta.eventosVelocidad?.map((evento, idx) => {
                            const eventWithAnchor = evento as any;
                            const anchorIdx = eventWithAnchor.anchorIdx ?? findTimelineIdx(evento.timestamp);
                            return (
                                <CircleMarker
                                    key={`vel-${idx}`}
                                    center={[evento.lat, evento.lon]}
                                    radius={6}
                                    fillColor={
                                        evento.tipo === 'EXCESO_GRAVE' ? '#7c3aed' :
                                            evento.tipo === 'EXCESO_MODERADO' ? '#8b5cf6' : '#a78bfa'
                                    }
                                    fillOpacity={0.8}
                                    color="#fff"
                                    weight={2}
                                    eventHandlers={{
                                        click: () => {
                                            if (onEventClick && anchorIdx !== undefined) {
                                                onEventClick('speed', anchorIdx, evento.timestamp);
                                            }
                                        }
                                    }}
                                >
                                    <Tooltip>
                                        <strong>Exceso de Velocidad</strong><br />
                                        {evento.velocidad.toFixed(0)} km/h (límite: {evento.limite})<br />
                                        Exceso: +{evento.exceso.toFixed(0)} km/h<br />
                                        {new Date(evento.timestamp).toLocaleTimeString('es-ES')}<br />
                                        <em>Click para ver detalles</em>
                                    </Tooltip>
                                </CircleMarker>
                            );
                        })}

                        {/* Eventos de geocerca (ENTER/EXIT) si existen */}
                        {geofenceEvents.map((evt, idx) => {
                            const eventWithAnchor = evt as any;
                            const anchorIdx = eventWithAnchor.anchorIdx ?? findTimelineIdx(evt.timestamp);
                            return (
                                <CircleMarker
                                    key={`gfe-${idx}`}
                                    center={[evt.lat, evt.lon]}
                                    radius={10}
                                    fillColor={evt.type === 'ENTER' ? '#22c55e' : '#ef4444'}
                                    fillOpacity={0.75}
                                    color="#fff"
                                    weight={2}
                                    eventHandlers={{
                                        click: () => {
                                            if (onEventClick && anchorIdx !== undefined) {
                                                onEventClick('geofence', anchorIdx, evt.timestamp);
                                            }
                                        }
                                    }}
                                >
                                    <Tooltip>
                                        <strong>{evt.geofenceName || evt.geofenceId}</strong><br />
                                        {evt.type === 'ENTER' ? 'Entrada' : 'Salida'}<br />
                                        {new Date(evt.timestamp).toLocaleTimeString('es-ES')}<br />
                                        <em>Click para ver detalles</em>
                                    </Tooltip>
                                </CircleMarker>
                            );
                        })}
                    </MapContainer>
                </Box>

                <Box sx={{ mt: 2 }}>
                    <Typography variant="caption" color="text.secondary">
                        🔵 Ruta GPS | 🟡🟠🔴 Eventos estabilidad (por severidad) | 🟣 Excesos de velocidad | 🟢 Entrada geocerca | 🔴 Salida geocerca | 🟦 Polígono geocerca
                    </Typography>
                </Box>
            </CardContent>
        </Card>
    );
});

RouteMap.displayName = 'RouteMap';

