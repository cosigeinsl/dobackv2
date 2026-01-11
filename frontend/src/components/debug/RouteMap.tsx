/**
 * 🗺️ RouteMap - Mapa del recorrido
 * 
 * Muestra el mapa del recorrido con ruta GPS, eventos de estabilidad y excesos de velocidad.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import { Map as MapIcon, Route as RouteIcon, Speed as SpeedIcon, Warning as WarningIcon } from '@mui/icons-material';
import { Box, Chip, Typography } from '@mui/material';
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
    const containerRef = React.useRef<HTMLDivElement | null>(null);

    // Calcular centro: si hay currentIdx y timeline, centrar en ese punto
    const center: [number, number] = useMemo(() => {
        if (currentIdx !== undefined && timeline && timeline.length > 0 && currentIdx < timeline.length) {
            const currentPoint = timeline[currentIdx];
            return [currentPoint.lat, currentPoint.lon];
        }
        // Si hay puntos GPS, calcular centro desde los puntos
        if (ruta.puntos && ruta.puntos.length > 0) {
            const validPoints = ruta.puntos.filter(p => p.lat !== 0 && p.lon !== 0);
            if (validPoints.length > 0) {
                const avgLat = validPoints.reduce((sum, p) => sum + p.lat, 0) / validPoints.length;
                const avgLon = validPoints.reduce((sum, p) => sum + p.lon, 0) / validPoints.length;
                return [avgLat, avgLon];
            }
        }
        // Fallback a bounds si están disponibles
        if (ruta.bounds && ruta.bounds.north !== 0 && ruta.bounds.south !== 0) {
            return [
                (ruta.bounds.north + ruta.bounds.south) / 2,
                (ruta.bounds.east + ruta.bounds.west) / 2
            ];
        }
        // Fallback por defecto (Madrid)
        return [40.4168, -3.7038];
    }, [ruta.bounds, ruta.puntos, currentIdx, timeline]);

    // Polyline hasta currentIdx si showRouteUntilCurrent está activo
    const polylinePositions = useMemo(() => {
        // Si showRouteUntilCurrent está activo Y currentIdx es significativo (> 10), mostrar hasta ese punto
        // Si currentIdx es 0 o muy pequeño, mostrar toda la ruta para que se vea el mapa completo
        if (showRouteUntilCurrent && currentIdx !== undefined && timeline && currentIdx > 10 && currentIdx < timeline.length) {
            // Subsampling: cada 10 puntos si hay muchos
            const points = timeline.slice(0, currentIdx + 1);
            const subsampled = points.length > 1000
                ? points.filter((_, idx) => idx % 10 === 0 || idx === points.length - 1)
                : points;
            const filtered = subsampled
                .filter(p => p.lat !== 0 && p.lon !== 0 && !isNaN(p.lat) && !isNaN(p.lon));
            return filtered.map(p => [p.lat, p.lon] as [number, number]);
        }
        // Usar puntos de ruta (todos o desde timeline si está disponible), filtrando coordenadas inválidas
        let puntosFuente = ruta.puntos;

        // Si hay timeline y es más completo que ruta.puntos, usar timeline
        if (timeline && timeline.length > 0 && timeline.length >= ruta.puntos.length) {
            puntosFuente = timeline.map(tp => ({
                lat: tp.lat,
                lon: tp.lon,
                timestamp: tp.timestamp,
                speed: tp.speedKmh
            }));
        }

        // Subsampling: si hay muchos puntos, mostrar cada N puntos para rendimiento
        const subsampled = puntosFuente.length > 2000
            ? puntosFuente.filter((_, idx) => idx % 5 === 0 || idx === puntosFuente.length - 1)
            : puntosFuente;

        const filtered = subsampled
            .filter(p => p.lat !== 0 && p.lon !== 0 && !isNaN(p.lat) && !isNaN(p.lon));

        return filtered.map(p => [p.lat, p.lon] as [number, number]);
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

    // Componente interno para invalidar el tamaño del mapa cuando se monte o cambie el tamaño
    const MapSizeHandler: React.FC = () => {
        const map = useMap();

        React.useEffect(() => {
            // Guardar referencia del mapa
            mapRef.current = map;

            // Función para invalidar tamaño - siempre invalidar, no verificar
            const invalidateSize = () => {
                if (map) {
                    map.invalidateSize();
                }
            };

            // Invalidar tamaño múltiples veces para asegurar que se ajuste correctamente
            const timers: NodeJS.Timeout[] = [];

            // Primera invalidación inmediata
            timers.push(setTimeout(invalidateSize, 0));

            // Segunda invalidación después de un breve delay
            timers.push(setTimeout(invalidateSize, 50));

            // Tercera invalidación después de un delay más largo
            timers.push(setTimeout(invalidateSize, 100));
            timers.push(setTimeout(invalidateSize, 200));
            timers.push(setTimeout(invalidateSize, 500));

            // Observar cambios de tamaño del contenedor del mapa
            const resizeObserver = new ResizeObserver((entries) => {
                for (const entry of entries) {
                    const { width, height } = entry.contentRect;
                    if (width > 0 && height > 0) {
                        // Usar requestAnimationFrame para asegurar que el DOM esté actualizado
                        requestAnimationFrame(() => {
                            invalidateSize();
                        });
                    }
                }
            });

            const mapContainer = map.getContainer();
            if (mapContainer) {
                resizeObserver.observe(mapContainer);

                // También observar el contenedor padre si existe
                const parentContainer = mapContainer.parentElement;
                if (parentContainer) {
                    resizeObserver.observe(parentContainer);
                }
            }

            // También observar el contenedor externo si existe
            if (containerRef.current) {
                resizeObserver.observe(containerRef.current);
            }

            return () => {
                timers.forEach(timer => clearTimeout(timer));
                resizeObserver.disconnect();
            };
        }, [map]);

        return null;
    };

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

    // Debug: Log datos recibidos
    React.useEffect(() => {
        console.log('🔍 RouteMap - Datos recibidos:', {
            puntosCount: ruta.puntos?.length || 0,
            eventosEstabilidad: ruta.eventosEstabilidad?.length || 0,
            eventosVelocidad: ruta.eventosVelocidad?.length || 0,
            eventosGeocerca: ruta.eventosGeocerca?.length || 0,
            geocercas: ruta.geocercas?.length || 0,
            geofences: geofences.length,
            geofenceEvents: geofenceEvents.length,
            timelineLength: timeline?.length || 0,
            polylinePositionsLength: polylinePositions.length,
            bounds: ruta.bounds,
            center
        });
    }, [ruta, geofences, geofenceEvents, timeline, polylinePositions, center]);

    if (!ruta.puntos || ruta.puntos.length === 0) {
        console.warn('⚠️ RouteMap - No hay puntos GPS, retornando null');
        return null;
    }

    return (
        <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0, padding: '0' }}>
                {/* Contenedor mapa con altura flexible */}
                <Box
                    ref={containerRef}
                    sx={{
                        flex: 1,
                        minHeight: 400,
                        height: '100%',
                        borderRadius: 1,
                        overflow: 'hidden',
                        border: '1px solid #e0e0e0',
                        position: 'relative'
                    }}
                >
                    <MapContainer
                        center={center}
                        zoom={13}
                        style={{ height: '100%', width: '100%' }}
                        whenReady={(map) => {
                            // Guardar referencia
                            mapRef.current = map.target;

                            // Invalidar tamaño cuando el mapa esté listo - múltiples intentos
                            const invalidate = () => {
                                if (map.target) {
                                    map.target.invalidateSize();
                                }
                            };

                            // Invalidar inmediatamente
                            invalidate();

                            // Invalidar después de múltiples delays para asegurar que el contenedor tenga su tamaño final
                            const delays = [0, 50, 100, 200, 300, 500, 750, 1000, 1500];
                            delays.forEach(delay => {
                                setTimeout(invalidate, delay);
                            });

                            // También usar requestAnimationFrame múltiples veces
                            requestAnimationFrame(() => {
                                invalidate();
                                requestAnimationFrame(() => {
                                    invalidate();
                                });
                            });
                        }}
                    >
                        <MapSizeHandler />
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

                        {/* Ruta del recorrido coloreada por velocidad/clave operativa - puntos clickeables */}
                        {/* Optimización: Solo mostrar puntos individuales si hay pocos, sino solo la polyline */}
                        {ruta.puntos.length <= 500 ? (
                            ruta.puntos
                                .filter((_, idx) => {
                                    // Subsampling más agresivo: cada 20 puntos si hay muchos
                                    if (ruta.puntos.length > 200) {
                                        return idx % 20 === 0 || idx === ruta.puntos.length - 1;
                                    }
                                    // Cada 10 puntos si hay pocos
                                    return idx % 10 === 0 || idx === ruta.puntos.length - 1;
                                })
                                .map((punto, idx) => {

                                    // ✅ Colorear según clave operativa si hay timeline, sino por velocidad
                                    let fillColor = "#3388ff"; // Azul por defecto
                                    if (timeline && timeline.length > 0) {
                                        // Buscar punto correspondiente en timeline por timestamp
                                        const timelinePoint = timeline.find(tp => {
                                            const tpTime = new Date(tp.timestamp).getTime();
                                            const puntoTime = new Date(punto.timestamp).getTime();
                                            return Math.abs(tpTime - puntoTime) < 1000; // 1 segundo de tolerancia
                                        });

                                        if (timelinePoint) {
                                            // Colorear según clave operativa
                                            const opKey = timelinePoint.opKey;
                                            if (opKey === 0) fillColor = "#6366f1"; // TALLER - indigo
                                            else if (opKey === 1) fillColor = "#10b981"; // PARQUE - green
                                            else if (opKey === 2) fillColor = "#ef4444"; // EMERGENCIA - red
                                            else if (opKey === 3) fillColor = "#f97316"; // INCENDIO - orange
                                            else fillColor = "#6b7280"; // REGRESO - gray
                                        } else if (punto.speed !== null && punto.speed !== undefined) {
                                            // Fallback: colorear por velocidad si no hay timeline
                                            const speed = punto.speed;
                                            if (speed < 10) fillColor = "#10b981"; // Verde - lento
                                            else if (speed < 30) fillColor = "#3b82f6"; // Azul - medio
                                            else if (speed < 60) fillColor = "#f59e0b"; // Amarillo - rápido
                                            else fillColor = "#ef4444"; // Rojo - muy rápido
                                        }
                                    } else if (punto.speed !== null && punto.speed !== undefined) {
                                        // Colorear por velocidad si no hay timeline
                                        const speed = punto.speed;
                                        if (speed < 10) fillColor = "#10b981"; // Verde - lento
                                        else if (speed < 30) fillColor = "#3b82f6"; // Azul - medio
                                        else if (speed < 60) fillColor = "#f59e0b"; // Amarillo - rápido
                                        else fillColor = "#ef4444"; // Rojo - muy rápido
                                    }

                                    return (
                                        <CircleMarker
                                            key={`gps-${idx}`}
                                            center={[punto.lat, punto.lon]}
                                            radius={3}
                                            fillColor={fillColor}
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
                                                Velocidad: {punto.speed !== undefined && punto.speed !== null ? `${punto.speed.toFixed(1)} km/h` : 'N/A'}
                                            </Tooltip>
                                        </CircleMarker>
                                    );
                                })
                        ) : null}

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
                                        {new Date(evento.timestamp).toLocaleTimeString('es-ES')}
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
                                        {evento.velocidad !== undefined ? `${evento.velocidad.toFixed(0)} km/h` : 'N/A'} (límite: {evento.limite ?? 'N/A'})<br />
                                        Exceso: +{evento.exceso !== undefined ? `${evento.exceso.toFixed(0)} km/h` : '0 km/h'}<br />
                                        {new Date(evento.timestamp).toLocaleTimeString('es-ES')}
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

                <Box sx={{ mt: 0.125, textAlign: 'center' }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.6rem' }}>
                        🔵 GPS | 🟡🟠🔴 Estabilidad | 🟣 Velocidad | 🟢🔴 Geocerca
                    </Typography>
                </Box>
            </Box>
        </Box>
    );
});

RouteMap.displayName = 'RouteMap';

