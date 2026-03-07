/**
 * 🗺️ RouteMap - Mapa del recorrido
 * 
 * Muestra el mapa del recorrido con ruta GPS, eventos de estabilidad y excesos de velocidad.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import { logger } from '@/utils/logger';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import L from 'leaflet';
import React, { memo, useCallback, useMemo } from 'react';
import { CircleMarker, MapContainer, Marker, Polygon, Polyline, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet';
import type { RouteMetrics } from '../../types/debug';

type RoutePoint = RouteMetrics['puntos'][0];

/** Compatibilidad con lat/lon o latitude/longitude del backend */
const getLat = (p: { lat?: number; latitude?: number } | undefined): number => p?.lat ?? p?.latitude ?? 0;
const getLon = (p: { lon?: number; longitude?: number } | undefined): number => p?.lon ?? p?.longitude ?? 0;

// Fix para iconos de Leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

/** Invalida tamaño del mapa al montar y al cambiar tamaño del contenedor. Definido a nivel de módulo para evitar remounts. */
function MapSizeHandler(props: {
    mapRef: React.MutableRefObject<L.Map | null>;
    containerRef: React.RefObject<HTMLDivElement | null>;
}) {
    const { mapRef, containerRef } = props;
    const map = useMap();

    React.useEffect(() => {
        mapRef.current = map;

        const invalidateSize = () => {
            if (map) map.invalidateSize();
        };

        const timers: NodeJS.Timeout[] = [];
        timers.push(setTimeout(invalidateSize, 0));
        timers.push(setTimeout(invalidateSize, 50));
        timers.push(setTimeout(invalidateSize, 100));
        timers.push(setTimeout(invalidateSize, 200));
        timers.push(setTimeout(invalidateSize, 500));

        const resizeObserver = new ResizeObserver((entries) => {
            for (const entry of entries) {
                const { width, height } = entry.contentRect;
                if (width > 0 && height > 0) {
                    requestAnimationFrame(() => invalidateSize());
                }
            }
        });

        const mapContainer = map.getContainer();
        if (mapContainer) {
            resizeObserver.observe(mapContainer);
            const parentContainer = mapContainer.parentElement;
            if (parentContainer) resizeObserver.observe(parentContainer);
        }
        if (containerRef.current) resizeObserver.observe(containerRef.current);

        return () => {
            timers.forEach(timer => clearTimeout(timer));
            resizeObserver.disconnect();
        };
    }, [map, mapRef, containerRef]);

    return null;
}

/** Centra el mapa y sigue al vehículo cuando cambia currentIdx. Siempre activo para mantener el vehículo en el centro. */
function MapCenterHandler(props: { center: [number, number]; onMapReady?: (map: L.Map) => void }) {
    const { center, onMapReady } = props;
    const map = useMap();
    const onMapReadyRef = React.useRef(onMapReady);
    const isFirstRun = React.useRef(true);
    onMapReadyRef.current = onMapReady;

    React.useEffect(() => {
        const [lat, lon] = center;
        if (typeof lat !== 'number' || typeof lon !== 'number' || isNaN(lat) || isNaN(lon)) return;
        if (lat === 0 && lon === 0) return;
        // Primera vez: setView inmediato sin animación para centrado rápido
        if (isFirstRun.current) {
            isFirstRun.current = false;
            map.setView(center, map.getZoom());
        } else {
            map.panTo(center, { animate: true, duration: 0.3 });
        }
        onMapReadyRef.current?.(map);
    }, [center, map]);

    return null;
}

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
    highlightActiveSegment: _highlightActiveSegment = false,
    onPointClick,
    onEventClick,
    onMapReady
}) => {
    const mapRef = React.useRef<L.Map | null>(null);
    const containerRef = React.useRef<HTMLDivElement | null>(null);

    // Calcular centro: si hay currentIdx y timeline, centrar en ese punto (siempre seguir al vehículo)
    const center: [number, number] = useMemo(() => {
        if (currentIdx !== undefined && timeline && timeline.length > 0 && currentIdx < timeline.length) {
            const currentPoint = timeline[currentIdx] as { lat?: number; lon?: number; latitude?: number; longitude?: number };
            return [getLat(currentPoint), getLon(currentPoint)];
        }
        // Si hay puntos GPS o timeline, calcular centro
        const pts = (ruta.puntos?.length ? ruta.puntos : timeline ?? []) as Array<{ lat?: number; lon?: number; latitude?: number; longitude?: number }>;
        if (pts.length > 0) {
            const validPoints = pts.filter((p) => getLat(p) !== 0 || getLon(p) !== 0);
            if (validPoints.length > 0) {
                const avgLat = validPoints.reduce((sum, p) => sum + getLat(p), 0) / validPoints.length;
                const avgLon = validPoints.reduce((sum, p) => sum + getLon(p), 0) / validPoints.length;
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

    // Segmentos de polyline (partidos por hueco temporal para no dibujar línea recta entre sesiones)
    const MAX_GAP_MS = 15 * 60 * 1000; // 15 minutos
    const polylineSegments = useMemo(() => {
        type PointWithTime = { lat: number; lon: number; tMs: number };
        const toSegments = (points: PointWithTime[]): [number, number][][] => {
            const filtered = points.filter(p => p.lat !== 0 && p.lon !== 0 && !isNaN(p.lat) && !isNaN(p.lon));
            if (filtered.length === 0) return [];
            const segments: [number, number][][] = [];
            let current: PointWithTime[] = [filtered[0]];
            for (let i = 1; i < filtered.length; i++) {
                const p = filtered[i];
                const prev = current[current.length - 1];
                if (p.tMs - prev.tMs > MAX_GAP_MS) {
                    if (current.length > 0) segments.push(current.map(pt => [pt.lat, pt.lon] as [number, number]));
                    current = [p];
                } else current.push(p);
            }
            if (current.length > 0) segments.push(current.map(pt => [pt.lat, pt.lon] as [number, number]));
            return segments;
        };

        // Si showRouteUntilCurrent está activo y hay timeline, mostrar ruta hasta currentIdx (desde el inicio)
        if (showRouteUntilCurrent && currentIdx !== undefined && timeline && timeline.length > 0 && currentIdx < timeline.length) {
            const points = timeline.slice(0, currentIdx + 1);
            const subsampled = points.length > 1000
                ? points.filter((_: unknown, idx: number) => idx % 10 === 0 || idx === points.length - 1)
                : points;
            const withTime: PointWithTime[] = subsampled.map((p: { lat?: number; lon?: number; latitude?: number; longitude?: number; tMs?: number; timestamp?: string }) => ({
                lat: getLat(p),
                lon: getLon(p),
                tMs: (p as { tMs?: number }).tMs ?? (p.timestamp ? new Date(p.timestamp).getTime() : 0)
            }));
            return toSegments(withTime);
        }

        // Usar puntos de ruta o timeline como fallback
        const puntosSrc = (ruta.puntos?.length ? ruta.puntos : (timeline ?? [])) as Array<{ lat?: number; lon?: number; latitude?: number; longitude?: number; timestamp?: string; tMs?: number }>;
        const puntosFuente: PointWithTime[] = puntosSrc.map((p) => ({
            lat: getLat(p),
            lon: getLon(p),
            tMs: p.tMs ?? (p.timestamp ? new Date(p.timestamp).getTime() : 0)
        }));

        const subsampled = puntosFuente.length > 2000
            ? puntosFuente.filter((_, idx) => idx % 5 === 0 || idx === puntosFuente.length - 1)
            : puntosFuente;

        return toSegments(subsampled);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- MAX_GAP_MS constant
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ruta not used in callback
    }, [onPointClick, timeline, findTimelineIdx]);

    // Geocercas y eventos de geocerca opcionales (si backend los expone)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- geofences/geofenceEvents derived from ruta
    const geofences: Array<{
        id: string;
        name: string;
        polygon?: Array<[number, number]>;
        color?: string;
        type?: string;
    }> = (ruta as any).geocercas || [];

    // eslint-disable-next-line react-hooks/exhaustive-deps -- geofenceEvents derived from ruta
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
        logger.info('🔍 RouteMap - Datos recibidos:', {
            puntosCount: ruta.puntos?.length || 0,
            eventosEstabilidad: ruta.eventosEstabilidad?.length || 0,
            eventosVelocidad: ruta.eventosVelocidad?.length || 0,
            eventosGeocerca: ruta.eventosGeocerca?.length || 0,
            geocercas: ruta.geocercas?.length || 0,
            geofences: geofences.length,
            geofenceEvents: geofenceEvents.length,
            timelineLength: timeline?.length || 0,
            polylineSegmentsCount: polylineSegments.length,
            polylinePositionsTotal: polylineSegments.flat().length,
            bounds: ruta.bounds,
            center
        });
    }, [ruta, geofences, geofenceEvents, timeline, polylineSegments, center]);

    // Renderizar mapa si hay puntos en ruta O en timeline (fallback)
    const hasPuntos = ruta.puntos && ruta.puntos.length > 0;
    const hasTimeline = timeline && timeline.length > 0;
    if (!hasPuntos && !hasTimeline) {
        logger.warn('⚠️ RouteMap - No hay puntos GPS ni timeline, retornando null');
        return null;
    }

    const puntosParaRuta = (ruta.puntos?.length ? ruta.puntos : (timeline ?? [])) as Array<{ lat?: number; lon?: number; latitude?: number; longitude?: number; timestamp?: string; speed?: number | null }>;

    return (
        <Box sx={{ height: '100%', width: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <Box sx={{ flex: 1, width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 0, padding: '0' }}>
                {/* Contenedor mapa: ocupa todo el ancho disponible */}
                <Box
                    ref={containerRef}
                    sx={{
                        flex: 1,
                        minHeight: 400,
                        height: '100%',
                        width: '100%',
                        minWidth: 0,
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
                        whenReady={((map: { target: L.Map }) => {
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
                        }) as () => void}
                    >
                        <MapSizeHandler mapRef={mapRef} containerRef={containerRef} />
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
                        {puntosParaRuta.length <= 500 && puntosParaRuta.length > 0 ? (
                            puntosParaRuta
                                .filter((_: unknown, idx: number) => {
                                    if (puntosParaRuta.length > 200) {
                                        return idx % 20 === 0 || idx === puntosParaRuta.length - 1;
                                    }
                                    return idx % 10 === 0 || idx === puntosParaRuta.length - 1;
                                })
                                .map((punto: { lat?: number; lon?: number; latitude?: number; longitude?: number; timestamp?: string; speed?: number | null }, idx: number) => {
                                    const plat = getLat(punto);
                                    const plon = getLon(punto);
                                    if (plat === 0 && plon === 0) return null;

                                    // ✅ Colorear según clave operativa si hay timeline, sino por velocidad
                                    let fillColor = "#3388ff";
                                    if (timeline && timeline.length > 0) {
                                        const timelinePoint = timeline.find((tp: { timestamp?: string }) => {
                                            const tpTime = tp.timestamp ? new Date(tp.timestamp).getTime() : 0;
                                            const puntoTime = punto.timestamp ? new Date(punto.timestamp).getTime() : 0;
                                            return Math.abs(tpTime - puntoTime) < 1000;
                                        }) as { opKey?: number } | undefined;

                                        if (timelinePoint) {
                                            const opKey = timelinePoint.opKey;
                                            if (opKey === 0) fillColor = "#6366f1";
                                            else if (opKey === 1) fillColor = "#0ea5e9";
                                            else if (opKey === 2) fillColor = "#ec4899";
                                            else if (opKey === 3) fillColor = "#f59e0b";
                                            else fillColor = "#6b7280";
                                        } else if (punto.speed != null) {
                                            const speed = punto.speed;
                                            if (speed < 10) fillColor = "#10b981";
                                            else if (speed < 30) fillColor = "#3b82f6";
                                            else if (speed < 60) fillColor = "#f59e0b";
                                            else fillColor = "#ef4444";
                                        }
                                    } else if (punto.speed != null) {
                                        const speed = punto.speed;
                                        if (speed < 10) fillColor = "#10b981";
                                        else if (speed < 30) fillColor = "#3b82f6";
                                        else if (speed < 60) fillColor = "#f59e0b";
                                        else fillColor = "#ef4444";
                                    }

                                    return (
                                        <CircleMarker
                                            key={`gps-${idx}`}
                                            center={[plat, plon]}
                                            radius={3}
                                            fillColor={fillColor}
                                            fillOpacity={0.6}
                                            color="#fff"
                                            weight={1}
                                            eventHandlers={{
                                                click: () => handlePointClick(punto as RoutePoint, idx)
                                            }}
                                        >
                                            <Tooltip>
                                                <strong>Punto GPS</strong><br />
                                                {punto.timestamp ? new Date(punto.timestamp).toLocaleTimeString('es-ES') : 'N/A'}<br />
                                                Velocidad: {punto.speed != null ? `${Number(punto.speed).toFixed(1)} km/h` : 'N/A'}
                                            </Tooltip>
                                        </CircleMarker>
                                    );
                                })
                        ) : null}

                        {/* Ruta por segmentos (sin línea recta entre huecos de tiempo) */}
                        {polylineSegments.map((seg, idx) =>
                            seg.length > 1 ? (
                                <Polyline
                                    key={`route-seg-${idx}`}
                                    positions={seg}
                                    color="#3388ff"
                                    weight={3}
                                    opacity={0.7}
                                />
                            ) : null
                        )}

                        {/* Centrar y seguir siempre al vehículo: cuando hay currentIdx+timeline sigue al vehículo, si no centra en la ruta */}
                        <MapCenterHandler center={center} onMapReady={onMapReady} />

                        {/* Marker del punto actual (posición del vehículo) */}
                        {currentIdx !== undefined && timeline && currentIdx < timeline.length && (
                            <Marker
                                position={[getLat(timeline[currentIdx]), getLon(timeline[currentIdx])]}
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
                                        {(timeline[currentIdx] as { timestamp?: string }).timestamp ? new Date((timeline[currentIdx] as { timestamp: string }).timestamp).toLocaleTimeString('es-ES') : 'N/A'}<br />
                                        Clave: {(timeline[currentIdx] as { opKey?: number }).opKey ?? 'N/A'}<br />
                                        Velocidad: {(timeline[currentIdx] as { speedKmh?: number | null }).speedKmh != null ? `${Number((timeline[currentIdx] as { speedKmh: number }).speedKmh).toFixed(1)} km/h` : 'N/A'}
                                    </Popup>
                            </Marker>
                        )}

                        {/* Eventos de estabilidad */}
                        {(ruta.eventosEstabilidad ?? []).map((evento: NonNullable<RouteMetrics['eventosEstabilidad']>[number], idx: number) => {
                            const eventWithAnchor = evento as NonNullable<RouteMetrics['eventosEstabilidad']>[number] & { anchorIdx?: number };
                            const anchorIdx = eventWithAnchor.anchorIdx ?? findTimelineIdx(evento.timestamp);
                            return (
                                <CircleMarker
                                    key={`est-${idx}`}
                                    center={[evento.lat, evento.lon]}
                                    radius={8}
                                    fillColor={
                                        evento.severidad === 'GRAVE' || evento.severidad === 'grave' ? '#dc2626' :
                                            evento.severidad === 'MODERADA' || evento.severidad === 'moderada' ? '#ea580c' : '#facc15'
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
                                        SI: {evento.si != null ? (evento.si * 100).toFixed(1) : 'N/A'}%<br />
                                        {new Date(evento.timestamp).toLocaleTimeString('es-ES')}
                                    </Tooltip>
                                </CircleMarker>
                            );
                        })}

                        {/* Eventos de velocidad */}
                        {(ruta.eventosVelocidad ?? []).map((evento: NonNullable<RouteMetrics['eventosVelocidad']>[number], idx: number) => {
                            const eventWithAnchor = evento as NonNullable<RouteMetrics['eventosVelocidad']>[number] & { anchorIdx?: number };
                            const anchorIdx = eventWithAnchor.anchorIdx ?? findTimelineIdx(evento.timestamp);
                            return (
                                <CircleMarker
                                    key={`vel-${idx}`}
                                    center={[evento.lat, evento.lon]}
                                    radius={6}
                                    fillColor="#8b5cf6" // Color único para velocidad según leyenda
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
                                    fillColor={evt.type === 'ENTER' ? '#22c55e' : '#1e40af'}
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

