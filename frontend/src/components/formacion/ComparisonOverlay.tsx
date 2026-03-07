/**
 * 🗺️ ComparisonOverlay - Mapa con dos rutas superpuestas
 * 
 * Muestra dos recorridos en el mismo mapa con colores distintos
 * para facilitar la comparación visual.
 * 
 * @version 1.0
 * @date 2026-01-12
 */

import DotIcon from '@mui/icons-material/FiberManualRecord';
import PauseIcon from '@mui/icons-material/Pause';
import PlayIcon from '@mui/icons-material/PlayArrow';
import ShowIcon from '@mui/icons-material/Visibility';
import HideIcon from '@mui/icons-material/VisibilityOff';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Slider from '@mui/material/Slider';
import Switch from '@mui/material/Switch';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import L from 'leaflet';
import React, { useCallback, useMemo, useState } from 'react';
import { CircleMarker, MapContainer, Tooltip as MapTooltip, Polyline, Popup, TileLayer } from 'react-leaflet';

// Fix para iconos de Leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

interface TimelineData {
    timeline: Array<{
        lat: number;
        lon: number;
        tMs: number;
        timestamp: string;
        speedKmh: number | null;
        rotativo: 'ON' | 'OFF' | 'UNKNOWN';
        opKey: number;
    }>;
    ruta?: {
        puntos: Array<{ lat: number; lon: number; timestamp: string }>;
        bounds?: { north: number; south: number; east: number; west: number };
    };
    stabilityEvents?: Array<{
        timestamp: string;
        tipo: string;
        severidad: string;
        anchorIdx?: number;
    }>;
}

interface ComparisonOverlayProps {
    primaryTimeline: TimelineData;
    comparisonTimeline: TimelineData;
    primaryLabel: string;
    comparisonLabel: string;
}

const PRIMARY_COLOR = '#2563eb'; // Azul
const COMPARISON_COLOR = '#f97316'; // Naranja

export const ComparisonOverlay: React.FC<ComparisonOverlayProps> = ({
    primaryTimeline,
    comparisonTimeline,
    primaryLabel,
    comparisonLabel
}) => {
    const [showPrimary, setShowPrimary] = useState(true);
    const [showComparison, setShowComparison] = useState(true);
    const [showEvents, setShowEvents] = useState(true);
    const [currentTimePercent, setCurrentTimePercent] = useState(100);
    const [isPlaying, setIsPlaying] = useState(false);

    // Convertir timeline a coordenadas para polyline
    const primaryPositions = useMemo(() => {
        const points = primaryTimeline.timeline || [];
        const filtered = points
            .filter(p => p.lat && p.lon && !isNaN(p.lat) && !isNaN(p.lon))
            .slice(0, Math.floor(points.length * currentTimePercent / 100));
        return filtered.map(p => [p.lat, p.lon] as [number, number]);
    }, [primaryTimeline.timeline, currentTimePercent]);

    const comparisonPositions = useMemo(() => {
        const points = comparisonTimeline.timeline || [];
        const filtered = points
            .filter(p => p.lat && p.lon && !isNaN(p.lat) && !isNaN(p.lon))
            .slice(0, Math.floor(points.length * currentTimePercent / 100));
        return filtered.map(p => [p.lat, p.lon] as [number, number]);
    }, [comparisonTimeline.timeline, currentTimePercent]);

    // Calcular centro del mapa
    const center = useMemo((): [number, number] => {
        const allPositions = [...primaryPositions, ...comparisonPositions];
        if (allPositions.length === 0) return [40.4168, -3.7038]; // Madrid por defecto

        const avgLat = allPositions.reduce((sum, p) => sum + p[0], 0) / allPositions.length;
        const avgLon = allPositions.reduce((sum, p) => sum + p[1], 0) / allPositions.length;
        return [avgLat, avgLon];
    }, [primaryPositions, comparisonPositions]);

    // Calcular bounds para ajustar el zoom
    const bounds = useMemo(() => {
        const allPositions = [...primaryPositions, ...comparisonPositions];
        if (allPositions.length < 2) return undefined;

        const lats = allPositions.map(p => p[0]);
        const lons = allPositions.map(p => p[1]);

        return L.latLngBounds(
            [Math.min(...lats), Math.min(...lons)],
            [Math.max(...lats), Math.max(...lons)]
        );
    }, [primaryPositions, comparisonPositions]);

    // Obtener eventos de estabilidad con coordenadas
    const primaryEvents = useMemo(() => {
        if (!showEvents || !primaryTimeline.stabilityEvents) return [];
        return primaryTimeline.stabilityEvents
            .filter(e => e.anchorIdx !== undefined && e.anchorIdx < primaryTimeline.timeline.length)
            .map(e => {
                const point = primaryTimeline.timeline[e.anchorIdx ?? 0];
                return {
                    ...e,
                    lat: point?.lat,
                    lon: point?.lon,
                    color: PRIMARY_COLOR
                };
            })
            .filter(e => e.lat && e.lon);
    }, [primaryTimeline, showEvents]);

    const comparisonEvents = useMemo(() => {
        if (!showEvents || !comparisonTimeline.stabilityEvents) return [];
        return comparisonTimeline.stabilityEvents
            .filter(e => e.anchorIdx !== undefined && e.anchorIdx < comparisonTimeline.timeline.length)
            .map(e => {
                const point = comparisonTimeline.timeline[e.anchorIdx ?? 0];
                return {
                    ...e,
                    lat: point?.lat,
                    lon: point?.lon,
                    color: COMPARISON_COLOR
                };
            })
            .filter(e => e.lat && e.lon);
    }, [comparisonTimeline, showEvents]);

    // Posiciones actuales (marcadores)
    const primaryCurrentPos = primaryPositions.length > 0 ? primaryPositions[primaryPositions.length - 1] : null;
    const comparisonCurrentPos = comparisonPositions.length > 0 ? comparisonPositions[comparisonPositions.length - 1] : null;

    // Control de reproducción
    const togglePlayback = useCallback(() => {
        setIsPlaying(!isPlaying);
        if (!isPlaying) {
            // Iniciar reproducción
            const interval = setInterval(() => {
                setCurrentTimePercent(prev => {
                    if (prev >= 100) {
                        clearInterval(interval);
                        setIsPlaying(false);
                        return 100;
                    }
                    return prev + 1;
                });
            }, 100);
        }
    }, [isPlaying]);

    return (
        <Box sx={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%' }}>
            {/* Controles */}
            <Paper
                elevation={0}
                sx={{
                    p: 1.5,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 2,
                    borderBottom: '1px solid',
                    borderColor: 'divider'
                }}
            >
                {/* Leyenda y toggles */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                    {/* Ruta principal */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <IconButton
                            size="small"
                            onClick={() => setShowPrimary(!showPrimary)}
                            sx={{ color: PRIMARY_COLOR }}
                        >
                            {showPrimary ? <ShowIcon /> : <HideIcon />}
                        </IconButton>
                        <DotIcon sx={{ color: PRIMARY_COLOR, fontSize: 12 }} />
                        <Typography variant="caption" fontWeight="medium">
                            {primaryLabel}
                        </Typography>
                    </Box>

                    {/* Ruta comparación */}
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <IconButton
                            size="small"
                            onClick={() => setShowComparison(!showComparison)}
                            sx={{ color: COMPARISON_COLOR }}
                        >
                            {showComparison ? <ShowIcon /> : <HideIcon />}
                        </IconButton>
                        <DotIcon sx={{ color: COMPARISON_COLOR, fontSize: 12 }} />
                        <Typography variant="caption" fontWeight="medium">
                            {comparisonLabel}
                        </Typography>
                    </Box>

                    {/* Eventos */}
                    <FormControlLabel
                        control={
                            <Switch
                                size="small"
                                checked={showEvents}
                                onChange={(e) => setShowEvents(e.target.checked)}
                            />
                        }
                        label={<Typography variant="caption">Eventos</Typography>}
                    />
                </Box>

                {/* Control de tiempo */}
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, minWidth: 300 }}>
                    <Tooltip title={isPlaying ? 'Pausar' : 'Reproducir'}>
                        <IconButton size="small" onClick={togglePlayback}>
                            {isPlaying ? <PauseIcon /> : <PlayIcon />}
                        </IconButton>
                    </Tooltip>
                    <Slider
                        value={currentTimePercent}
                        onChange={(_, value) => setCurrentTimePercent(value as number)}
                        min={0}
                        max={100}
                        sx={{ flex: 1 }}
                    />
                    <Typography variant="caption" sx={{ minWidth: 40 }}>
                        {currentTimePercent}%
                    </Typography>
                </Box>
            </Paper>

            {/* Mapa */}
            <Box sx={{ flex: 1, position: 'relative' }}>
                <MapContainer
                    center={center}
                    zoom={13}
                    style={{ height: '100%', width: '100%' }}
                    bounds={bounds}
                >
                    <TileLayer
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />

                    {/* Ruta principal */}
                    {showPrimary && primaryPositions.length > 1 && (
                        <Polyline
                            positions={primaryPositions}
                            pathOptions={{
                                color: PRIMARY_COLOR,
                                weight: 4,
                                opacity: 0.8
                            }}
                        />
                    )}

                    {/* Ruta comparación */}
                    {showComparison && comparisonPositions.length > 1 && (
                        <Polyline
                            positions={comparisonPositions}
                            pathOptions={{
                                color: COMPARISON_COLOR,
                                weight: 4,
                                opacity: 0.8,
                                dashArray: '10, 10' // Línea discontinua para diferenciar
                            }}
                        />
                    )}

                    {/* Marcador posición actual principal */}
                    {showPrimary && primaryCurrentPos && (
                        <CircleMarker
                            center={primaryCurrentPos}
                            radius={8}
                            pathOptions={{
                                color: PRIMARY_COLOR,
                                fillColor: PRIMARY_COLOR,
                                fillOpacity: 1,
                                weight: 3
                            }}
                        >
                            <MapTooltip permanent direction="top" offset={[0, -10]}>
                                <Typography variant="caption">Principal</Typography>
                            </MapTooltip>
                        </CircleMarker>
                    )}

                    {/* Marcador posición actual comparación */}
                    {showComparison && comparisonCurrentPos && (
                        <CircleMarker
                            center={comparisonCurrentPos}
                            radius={8}
                            pathOptions={{
                                color: COMPARISON_COLOR,
                                fillColor: COMPARISON_COLOR,
                                fillOpacity: 1,
                                weight: 3
                            }}
                        >
                            <MapTooltip permanent direction="top" offset={[0, -10]}>
                                <Typography variant="caption">Comparación</Typography>
                            </MapTooltip>
                        </CircleMarker>
                    )}

                    {/* Eventos de estabilidad - Principal */}
                    {primaryEvents.map((event, idx) => (
                        <CircleMarker
                            key={`primary-event-${idx}`}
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
                                <Typography variant="caption">
                                    <strong>{event.tipo}</strong><br />
                                    Severidad: {event.severidad}<br />
                                    Ruta: {primaryLabel}
                                </Typography>
                            </Popup>
                        </CircleMarker>
                    ))}

                    {/* Eventos de estabilidad - Comparación */}
                    {comparisonEvents.map((event, idx) => (
                        <CircleMarker
                            key={`comparison-event-${idx}`}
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
                                <Typography variant="caption">
                                    <strong>{event.tipo}</strong><br />
                                    Severidad: {event.severidad}<br />
                                    Ruta: {comparisonLabel}
                                </Typography>
                            </Popup>
                        </CircleMarker>
                    ))}
                </MapContainer>

                {/* Estadísticas comparativas */}
                <Paper
                    elevation={3}
                    sx={{
                        position: 'absolute',
                        bottom: 16,
                        left: 16,
                        p: 1.5,
                        bgcolor: 'background.paper',
                        borderRadius: 2,
                        minWidth: 200
                    }}
                >
                    <Typography variant="caption" fontWeight="bold" gutterBottom>
                        Comparativa
                    </Typography>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, mt: 1 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography variant="caption">Puntos GPS:</Typography>
                            <Box>
                                <Chip
                                    label={primaryTimeline.timeline?.length || 0}
                                    size="small"
                                    sx={{ bgcolor: PRIMARY_COLOR, color: 'white', height: 18, mr: 0.5 }}
                                />
                                <Chip
                                    label={comparisonTimeline.timeline?.length || 0}
                                    size="small"
                                    sx={{ bgcolor: COMPARISON_COLOR, color: 'white', height: 18 }}
                                />
                            </Box>
                        </Box>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography variant="caption">Eventos:</Typography>
                            <Box>
                                <Chip
                                    label={primaryTimeline.stabilityEvents?.length || 0}
                                    size="small"
                                    sx={{ bgcolor: PRIMARY_COLOR, color: 'white', height: 18, mr: 0.5 }}
                                />
                                <Chip
                                    label={comparisonTimeline.stabilityEvents?.length || 0}
                                    size="small"
                                    sx={{ bgcolor: COMPARISON_COLOR, color: 'white', height: 18 }}
                                />
                            </Box>
                        </Box>
                    </Box>
                </Paper>
            </Box>
        </Box>
    );
};

export default ComparisonOverlay;
