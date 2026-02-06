/**
 * 🗺️ SharedRouteMap - Mapa compartido con dos rutas superpuestas
 * 
 * Muestra ambas rutas en el mismo mapa para comparación visual.
 * Sincronizado con currentIdx de ambas sesiones.
 * 
 * @version 1.0
 * @date 2026-01-13
 */

import React, { useMemo, useRef, useEffect } from 'react';
import { Box, Typography } from '@mui/material';
import L from 'leaflet';
import { MapContainer, TileLayer, Polyline, CircleMarker, Marker, Popup, Tooltip, useMap } from 'react-leaflet';
import { isPointInMadrid } from '../../utils/mapHelpers';
import { logger } from '../../utils/logger';

// Fix para iconos de Leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

interface TimelinePoint {
    idx: number;
    tMs: number;
    timestamp: string;
    lat: number;
    lon: number;
    speedKmh: number | null;
}

interface RouteData {
    puntos: Array<{
        lat: number;
        lon: number;
        timestamp: string;
        speed?: number | null;
    }>;
    eventosEstabilidad?: Array<{
        lat: number;
        lon: number;
        timestamp: string;
        tipo: string;
        severidad: string;
        anchorIdx?: number;
    }>;
    eventosVelocidad?: Array<{
        lat: number;
        lon: number;
        timestamp: string;
        velocidad: number;
        limite: number;
        exceso: number;
        anchorIdx?: number;
    }>;
    eventosGeocerca?: Array<{
        geofenceId: string;
        geofenceName?: string;
        type: 'ENTER' | 'EXIT';
        lat: number;
        lon: number;
        timestamp: string;
        anchorIdx?: number;
    }>;
    geocercas?: Array<{
        id: string;
        name: string;
        polygon?: Array<[number, number]>;
        color?: string;
        type?: string;
    }>;
    bounds?: {
        north: number;
        south: number;
        east: number;
        west: number;
    };
}

interface SharedRouteMapProps {
    rutaA: RouteData;
    rutaB: RouteData;
    timelineA: TimelinePoint[];
    timelineB: TimelinePoint[];
    currentIdxA?: number;
    currentIdxB?: number;
    onPointClickA?: (anchorIdx: number) => void;
    onPointClickB?: (anchorIdx: number) => void;
}

const PRIMARY_COLOR = '#2563eb'; // Azul para sesión A
const COMPARISON_COLOR = '#f97316'; // Naranja para sesión B

// Componente interno para invalidar tamaño del mapa
const MapSizeHandler: React.FC = () => {
    const map = useMap();

    React.useEffect(() => {
        const invalidateSize = () => {
            if (map) {
                map.invalidateSize();
            }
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
                    requestAnimationFrame(() => {
                        invalidateSize();
                    });
                }
            }
        });

        const mapContainer = map.getContainer();
        if (mapContainer) {
            resizeObserver.observe(mapContainer);
            const parentContainer = mapContainer.parentElement;
            if (parentContainer) {
                resizeObserver.observe(parentContainer);
            }
        }

        return () => {
            timers.forEach(timer => clearTimeout(timer));
            resizeObserver.disconnect();
        };
    }, [map]);

    return null;
};

export const SharedRouteMap: React.FC<SharedRouteMapProps> = ({
    rutaA,
    rutaB,
    timelineA,
    timelineB,
    currentIdxA,
    currentIdxB,
    onPointClickA,
    onPointClickB
}) => {
    const containerRef = useRef<HTMLDivElement | null>(null);

    // Calcular polyline positions para ambas rutas
    const polylinePositionsA = useMemo(() => {
        if (!rutaA.puntos || rutaA.puntos.length === 0) return [];
        
        // Si hay timeline y es más completo, usar timeline
        let puntosFuente = rutaA.puntos;
        if (timelineA && timelineA.length > 0 && timelineA.length >= rutaA.puntos.length) {
            puntosFuente = timelineA.map(tp => ({
                lat: tp.lat,
                lon: tp.lon,
                timestamp: tp.timestamp,
                speed: tp.speedKmh
            }));
        }

        // Subsampling para rendimiento
        const subsampled = puntosFuente.length > 2000
            ? puntosFuente.filter((_, idx) => idx % 5 === 0 || idx === puntosFuente.length - 1)
            : puntosFuente;

        const filtered = subsampled
            .filter(p => p.lat !== 0 && p.lon !== 0 && !isNaN(p.lat) && !isNaN(p.lon))
            .filter(p => isPointInMadrid(p.lat, p.lon));

        return filtered.map(p => [p.lat, p.lon] as [number, number]);
    }, [rutaA.puntos, timelineA]);

    const polylinePositionsB = useMemo(() => {
        if (!rutaB.puntos || rutaB.puntos.length === 0) return [];
        
        let puntosFuente = rutaB.puntos;
        if (timelineB && timelineB.length > 0 && timelineB.length >= rutaB.puntos.length) {
            puntosFuente = timelineB.map(tp => ({
                lat: tp.lat,
                lon: tp.lon,
                timestamp: tp.timestamp,
                speed: tp.speedKmh
            }));
        }

        const subsampled = puntosFuente.length > 2000
            ? puntosFuente.filter((_, idx) => idx % 5 === 0 || idx === puntosFuente.length - 1)
            : puntosFuente;

        const filtered = subsampled
            .filter(p => p.lat !== 0 && p.lon !== 0 && !isNaN(p.lat) && !isNaN(p.lon))
            .filter(p => isPointInMadrid(p.lat, p.lon));

        return filtered.map(p => [p.lat, p.lon] as [number, number]);
    }, [rutaB.puntos, timelineB]);

    // Calcular centro del mapa (promedio de ambas rutas)
    const center: [number, number] = useMemo(() => {
        const allPositions = [...polylinePositionsA, ...polylinePositionsB];
        if (allPositions.length === 0) return [40.4168, -3.7038]; // Madrid por defecto
        
        const avgLat = allPositions.reduce((sum, p) => sum + p[0], 0) / allPositions.length;
        const avgLon = allPositions.reduce((sum, p) => sum + p[1], 0) / allPositions.length;
        return [avgLat, avgLon];
    }, [polylinePositionsA, polylinePositionsB]);

    // Calcular bounds para ajustar zoom
    const bounds = useMemo(() => {
        const allPositions = [...polylinePositionsA, ...polylinePositionsB];
        if (allPositions.length < 2) return undefined;
        
        const lats = allPositions.map(p => p[0]);
        const lons = allPositions.map(p => p[1]);
        
        return L.latLngBounds(
            [Math.min(...lats), Math.min(...lons)],
            [Math.max(...lats), Math.max(...lons)]
        );
    }, [polylinePositionsA, polylinePositionsB]);

    // Posiciones actuales (marcadores) — solo si están en Madrid
    const currentPosA = useMemo(() => {
        if (currentIdxA !== undefined && timelineA && currentIdxA < timelineA.length) {
            const point = timelineA[currentIdxA];
            if (!isPointInMadrid(point.lat, point.lon)) return null;
            return [point.lat, point.lon] as [number, number];
        }
        return null;
    }, [currentIdxA, timelineA]);

    const currentPosB = useMemo(() => {
        if (currentIdxB !== undefined && timelineB && currentIdxB < timelineB.length) {
            const point = timelineB[currentIdxB];
            if (!isPointInMadrid(point.lat, point.lon)) return null;
            return [point.lat, point.lon] as [number, number];
        }
        return null;
    }, [currentIdxB, timelineB]);

    // Debug: Log para verificar datos
    useEffect(() => {
        logger.info('🔍 SharedRouteMap - Datos recibidos', {
            hasRutaA: !!rutaA,
            puntosA: rutaA?.puntos?.length || 0,
            hasRutaB: !!rutaB,
            puntosB: rutaB?.puntos?.length || 0,
            timelineALength: timelineA?.length || 0,
            timelineBLength: timelineB?.length || 0,
            polylinePositionsALength: polylinePositionsA.length,
            polylinePositionsBLength: polylinePositionsB.length,
            currentIdxA,
            currentIdxB
        });
    }, [rutaA, rutaB, timelineA, timelineB, polylinePositionsA.length, polylinePositionsB.length, currentIdxA, currentIdxB]);

    if (polylinePositionsA.length === 0 && polylinePositionsB.length === 0) {
        logger.warn('⚠️ SharedRouteMap: No hay puntos para renderizar');
        return (
            <Box sx={{ 
                flex: 1, 
                minHeight: 200, 
                height: '100%', 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'center',
                bgcolor: '#f5f5f5',
                border: '1px solid #e0e0e0'
            }}>
                <Typography variant="body2" color="text.secondary">
                    No hay datos de ruta para mostrar
                </Typography>
            </Box>
        );
    }

    return (
        <Box
            ref={containerRef}
            sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                minHeight: 200,
                height: '100%',
                width: '100%',
                borderRadius: 0,
                overflow: 'hidden',
                border: 'none',
                bgcolor: '#f5f5f5'
            }}
        >
            <MapContainer
                center={center}
                zoom={13}
                style={{ height: '100%', width: '100%' }}
                bounds={bounds}
                whenReady={(map) => {
                    const invalidate = () => {
                        if (map.target) {
                            map.target.invalidateSize();
                        }
                    };
                    invalidate();
                    const delays = [0, 50, 100, 200, 300, 500, 750, 1000];
                    delays.forEach(delay => {
                        setTimeout(invalidate, delay);
                    });
                }}
            >
                <MapSizeHandler />
                <TileLayer
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    attribution='&copy; OpenStreetMap contributors'
                />

                {/* Ruta A (azul) */}
                {polylinePositionsA.length > 1 && (
                    <Polyline
                        positions={polylinePositionsA}
                        pathOptions={{
                            color: PRIMARY_COLOR,
                            weight: 4,
                            opacity: 0.8
                        }}
                    />
                )}

                {/* Ruta B (naranja, línea discontinua) */}
                {polylinePositionsB.length > 1 && (
                    <Polyline
                        positions={polylinePositionsB}
                        pathOptions={{
                            color: COMPARISON_COLOR,
                            weight: 4,
                            opacity: 0.8,
                            dashArray: '10, 10'
                        }}
                    />
                )}

                {/* Marcador posición actual Sesión A */}
                {currentPosA && (
                    <CircleMarker
                        center={currentPosA}
                        radius={8}
                        pathOptions={{
                            color: PRIMARY_COLOR,
                            fillColor: PRIMARY_COLOR,
                            fillOpacity: 1,
                            weight: 3
                        }}
                    >
                        <Tooltip permanent direction="top" offset={[0, -10]}>
                            Sesión A
                        </Tooltip>
                    </CircleMarker>
                )}

                {/* Marcador posición actual Sesión B */}
                {currentPosB && (
                    <CircleMarker
                        center={currentPosB}
                        radius={8}
                        pathOptions={{
                            color: COMPARISON_COLOR,
                            fillColor: COMPARISON_COLOR,
                            fillOpacity: 1,
                            weight: 3
                        }}
                    >
                        <Tooltip permanent direction="top" offset={[0, -10]}>
                            Sesión B
                        </Tooltip>
                    </CircleMarker>
                )}

                {/* Eventos de estabilidad Sesión A (solo Madrid) */}
                {rutaA.eventosEstabilidad?.map((event, idx) => {
                    if (!event.lat || !event.lon || !isPointInMadrid(event.lat, event.lon)) return null;
                    return (
                        <CircleMarker
                            key={`event-a-${idx}`}
                            center={[event.lat, event.lon]}
                            radius={6}
                            pathOptions={{
                                color: '#fff',
                                fillColor: event.severidad === 'grave' || event.severidad === 'GRAVE' ? '#dc2626' :
                                    event.severidad === 'moderada' || event.severidad === 'MODERADA' ? '#ea580c' : '#facc15',
                                fillOpacity: 1,
                                weight: 2
                            }}
                        >
                            <Popup>
                                <strong>{event.tipo}</strong><br />
                                Severidad: {event.severidad}<br />
                                Sesión A
                            </Popup>
                        </CircleMarker>
                    );
                })}

                {/* Eventos de estabilidad Sesión B (solo Madrid) */}
                {rutaB.eventosEstabilidad?.map((event, idx) => {
                    if (!event.lat || !event.lon || !isPointInMadrid(event.lat, event.lon)) return null;
                    return (
                        <CircleMarker
                            key={`event-b-${idx}`}
                            center={[event.lat, event.lon]}
                            radius={6}
                            pathOptions={{
                                color: COMPARISON_COLOR,
                                fillColor: event.severidad === 'grave' || event.severidad === 'GRAVE' ? '#dc2626' :
                                    event.severidad === 'moderada' || event.severidad === 'MODERADA' ? '#ea580c' : '#facc15',
                                fillOpacity: 1,
                                weight: 2
                            }}
                        >
                            <Popup>
                                <strong>{event.tipo}</strong><br />
                                Severidad: {event.severidad}<br />
                                Sesión B
                            </Popup>
                        </CircleMarker>
                    );
                })}
            </MapContainer>
        </Box>
    );
};

export default SharedRouteMap;
