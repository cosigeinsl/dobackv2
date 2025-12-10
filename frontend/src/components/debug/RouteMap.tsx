/**
 * 🗺️ RouteMap - Mapa del recorrido
 * 
 * Muestra el mapa del recorrido con ruta GPS, eventos de estabilidad y excesos de velocidad.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

import { Route as RouteIcon, Speed as SpeedIcon, Warning as WarningIcon } from '@mui/icons-material';
import { Box, Card, CardContent, Chip, Typography } from '@mui/material';
import React, { memo, useMemo } from 'react';
import { MapContainer, TileLayer, Polyline, CircleMarker, Tooltip } from 'react-leaflet';
import type { RouteMetrics } from '../../../backend/src/services/debug/types';

interface RouteMapProps {
    ruta: RouteMetrics;
}

export const RouteMap: React.FC<RouteMapProps> = memo(({ ruta }) => {
    const center: [number, number] = useMemo(() => [
        (ruta.bounds.north + ruta.bounds.south) / 2,
        (ruta.bounds.east + ruta.bounds.west) / 2
    ], [ruta.bounds]);

    const polylinePositions = useMemo(() => 
        ruta.puntos.map(p => [p.lat, p.lon] as [number, number]),
        [ruta.puntos]
    );

    if (!ruta.puntos || ruta.puntos.length === 0) {
        return null;
    }

    return (
        <Card>
            <CardContent>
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
                </Box>
                
                <Box sx={{ height: 400, borderRadius: 2, overflow: 'hidden', border: '1px solid #ddd' }}>
                    <MapContainer
                        center={center}
                        zoom={13}
                        style={{ height: '100%', width: '100%' }}
                    >
                        <TileLayer
                            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                            attribution='&copy; OpenStreetMap contributors'
                        />
                        
                        {/* Ruta del recorrido coloreada por velocidad */}
                        <Polyline
                            positions={polylinePositions}
                            color="#3388ff"
                            weight={3}
                            opacity={0.7}
                        />
                        
                        {/* Eventos de estabilidad */}
                        {ruta.eventosEstabilidad?.map((evento, idx) => (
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
                            >
                                <Tooltip>
                                    <strong>{evento.tipo}</strong><br/>
                                    Severidad: {evento.severidad}<br/>
                                    SI: {(evento.si * 100).toFixed(1)}%<br/>
                                    {new Date(evento.timestamp).toLocaleTimeString('es-ES')}
                                </Tooltip>
                            </CircleMarker>
                        ))}
                        
                        {/* Eventos de velocidad */}
                        {ruta.eventosVelocidad?.map((evento, idx) => (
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
                            >
                                <Tooltip>
                                    <strong>Exceso de Velocidad</strong><br/>
                                    {evento.velocidad.toFixed(0)} km/h (límite: {evento.limite})<br/>
                                    Exceso: +{evento.exceso.toFixed(0)} km/h<br/>
                                    {new Date(evento.timestamp).toLocaleTimeString('es-ES')}
                                </Tooltip>
                            </CircleMarker>
                        ))}
                    </MapContainer>
                </Box>
                
                <Box sx={{ mt: 2 }}>
                    <Typography variant="caption" color="text.secondary">
                        🔵 Ruta GPS | 🟡🟠🔴 Eventos estabilidad (por severidad) | 🟣 Excesos de velocidad
                    </Typography>
                </Box>
            </CardContent>
        </Card>
    );
});

RouteMap.displayName = 'RouteMap';

