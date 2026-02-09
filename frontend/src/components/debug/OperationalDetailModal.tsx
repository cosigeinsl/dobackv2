/**
 * 🔍 OperationalDetailModal - Modal de detalle operativo sincronizado con timeline
 * 
 * Muestra detalles de un instante operativo específico usando la timeline unificada.
 * Sincroniza mapa, eventos, geocercas y estado técnico en un solo punto temporal.
 * 
 * @version 1.0
 * @date 2025-12-15
 */

import BuildIcon from '@mui/icons-material/Build';
import CloseIcon from '@mui/icons-material/Close';
import CarIcon from '@mui/icons-material/DirectionsCar';
import HomeIcon from '@mui/icons-material/Home';
import FireIcon from '@mui/icons-material/LocalFireDepartment';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import React, { useMemo } from 'react';
import { CircleMarker, MapContainer, Marker, Polygon, Polyline, Popup, TileLayer, Tooltip } from 'react-leaflet';

// Fix para iconos de Leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

interface OperationalInstant {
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
}

interface OperationalDetailModalProps {
    open: boolean;
    onClose: () => void;
    timeline: OperationalInstant[];
    anchorIdx?: number;
    anchorTMs?: number;
    geofences?: Array<{
        id: string;
        name: string;
        polygon?: Array<[number, number]>;
        type?: string;
    }>;
    events?: Array<{
        type: 'stability' | 'speed' | 'geofence';
        timestamp: string;
        lat?: number;
        lon?: number;
        anchorIdx?: number;
        [key: string]: any;
    }>;
    segments?: Array<{
        clave: number;
        nombre: string;
        startTime: string;
        endTime: string;
        duracionSegundos: number;
        anchorIdx?: number;
    }>;
}

const OP_KEY_NAMES: Record<number, { name: string; icon: React.ReactNode; color: string }> = {
    0: { name: 'TALLER', icon: <BuildIcon />, color: '#6366f1' },
    1: { name: 'PARQUE', icon: <HomeIcon />, color: '#0ea5e9' }, // Cyan (igual que OP_KEY_INFO)
    2: { name: 'EMERGENCIA', icon: <CarIcon />, color: '#ec4899' }, // Rosa (igual que OP_KEY_INFO)
    3: { name: 'INCENDIO', icon: <FireIcon />, color: '#f59e0b' }, // Ámbar (igual que OP_KEY_INFO)
    5: { name: 'REGRESO', icon: <CarIcon />, color: '#6b7280' }
};

export const OperationalDetailModal: React.FC<OperationalDetailModalProps> = ({
    open,
    onClose,
    timeline,
    anchorIdx,
    anchorTMs,
    geofences = [],
    events = [],
    segments = []
}) => {
    // Encontrar el instante operativo usando anchorIdx o anchorTMs
    const instant = useMemo(() => {
        if (anchorIdx !== undefined && anchorIdx >= 0 && anchorIdx < timeline.length) {
            return timeline[anchorIdx];
        }
        if (anchorTMs !== undefined) {
            // Buscar el instante más cercano por tiempo
            let closest = timeline[0];
            let minDiff = Math.abs(closest.tMs - anchorTMs);
            for (const inst of timeline) {
                const diff = Math.abs(inst.tMs - anchorTMs);
                if (diff < minDiff) {
                    minDiff = diff;
                    closest = inst;
                }
            }
            return closest;
        }
        return null;
    }, [timeline, anchorIdx, anchorTMs]);

    // Encontrar eventos relacionados (dentro de ±5 segundos)
    const relatedEvents = useMemo(() => {
        if (!instant) return [];
        const timeWindow = 5000; // 5 segundos
        return events.filter(evt => {
            const evtTime = new Date(evt.timestamp).getTime();
            return Math.abs(evtTime - instant.tMs) <= timeWindow;
        });
    }, [instant, events]);

    // Encontrar segmento activo y siguiente cambio de estado
    const segmentInfo = useMemo(() => {
        if (!instant) return null;

        // Buscar el segmento que contiene este instante
        const currentSegment = segments.find(seg => {
            const segStart = new Date(seg.startTime).getTime();
            const segEnd = new Date(seg.endTime).getTime();
            return instant.tMs >= segStart && instant.tMs <= segEnd && seg.clave === instant.opKey;
        });

        // Si no encontramos segmento exacto, buscar por timeline
        let activeSegment: any = null;
        if (!currentSegment) {
            const window = 10; // ±10 puntos
            const startIdx = Math.max(0, instant.idx - window);
            const endIdx = Math.min(timeline.length - 1, instant.idx + window);

            const segmentPoints = timeline.slice(startIdx, endIdx + 1);
            const sameKeyPoints = segmentPoints.filter(p => p.opKey === instant.opKey);

            if (sameKeyPoints.length > 0) {
                activeSegment = {
                    startTime: sameKeyPoints[0].timestamp,
                    endTime: sameKeyPoints[sameKeyPoints.length - 1].timestamp,
                    duration: sameKeyPoints[sameKeyPoints.length - 1].tMs - sameKeyPoints[0].tMs,
                    points: sameKeyPoints.map(p => [p.lat, p.lon] as [number, number])
                };
            }
        } else {
            // Usar el segmento encontrado
            const segStartIdx = timeline.findIndex(p => Math.abs(p.tMs - new Date(currentSegment.startTime).getTime()) < 1000);
            const segEndIdx = timeline.findIndex(p => Math.abs(p.tMs - new Date(currentSegment.endTime).getTime()) < 1000);
            if (segStartIdx >= 0 && segEndIdx >= 0) {
                const segPoints = timeline.slice(segStartIdx, segEndIdx + 1);
                activeSegment = {
                    startTime: currentSegment.startTime,
                    endTime: currentSegment.endTime,
                    duration: currentSegment.duracionSegundos * 1000,
                    points: segPoints.map(p => [p.lat, p.lon] as [number, number])
                };
            }
        }

        // Calcular tiempo total parado en este estado (suma de todos los segmentos con esta clave)
        const totalTimeInState = segments
            .filter(seg => seg.clave === instant.opKey)
            .reduce((sum, seg) => sum + seg.duracionSegundos, 0);

        // Encontrar siguiente cambio de estado
        const nextSegment = segments.find(seg => {
            const segStart = new Date(seg.startTime).getTime();
            return segStart > instant.tMs && seg.clave !== instant.opKey;
        });

        return {
            currentSegment: currentSegment || null,
            activeSegment,
            totalTimeInState, // segundos totales en este estado
            nextChange: nextSegment ? {
                clave: nextSegment.clave,
                nombre: nextSegment.nombre,
                hora: nextSegment.startTime
            } : null
        };
    }, [instant, timeline, segments]);

    if (!instant) {
        return null;
    }

    const opKeyInfo = OP_KEY_NAMES[instant.opKey] || OP_KEY_NAMES[5];

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="lg"
            fullWidth
            PaperProps={{
                sx: { height: '90vh' }
            }}
        >
            <DialogTitle sx={{
                bgcolor: opKeyInfo.color,
                color: 'white',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
            }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {opKeyInfo.icon}
                    <Typography variant="h6">
                        {opKeyInfo.name} - {new Date(instant.timestamp).toLocaleString('es-ES')}
                    </Typography>
                </Box>
                <IconButton onClick={onClose} sx={{ color: 'white' }}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>

            <DialogContent sx={{ pt: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Grid container spacing={2}>
                    {/* Información del instante */}
                    <Grid item xs={12} md={4}>
                        <Paper sx={{ p: 2 }}>
                            <Typography variant="subtitle2" gutterBottom color="text.secondary">
                                Estado Operativo
                            </Typography>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                                <Box>
                                    <Typography variant="caption" color="text.secondary">Clave Operativa</Typography>
                                    <Chip
                                        label={opKeyInfo.name}
                                        icon={opKeyInfo.icon as React.ReactElement}
                                        sx={{ bgcolor: opKeyInfo.color, color: 'white', mt: 0.5 }}
                                    />
                                </Box>

                                <Box>
                                    <Typography variant="caption" color="text.secondary">Velocidad</Typography>
                                    <Typography variant="h6">
                                        {instant.speedKmh !== null ? `${instant.speedKmh.toFixed(1)} km/h` : 'N/A'}
                                    </Typography>
                                </Box>

                                <Box>
                                    <Typography variant="caption" color="text.secondary">Rotativo</Typography>
                                    <Chip
                                        label={instant.rotativo}
                                        color={instant.rotativo === 'ON' ? 'error' : 'default'}
                                        sx={{ mt: 0.5 }}
                                    />
                                </Box>

                                <Box>
                                    <Typography variant="caption" color="text.secondary">Geocerca</Typography>
                                    {instant.inGeofence ? (
                                        <Box sx={{ mt: 0.5 }}>
                                            <Chip
                                                label={instant.geofenceName || instant.geofenceId || 'Geocerca'}
                                                color="success"
                                                size="small"
                                            />
                                            {instant.geofenceTag && (
                                                <Typography variant="caption" sx={{ ml: 1 }}>
                                                    ({instant.geofenceTag})
                                                </Typography>
                                            )}
                                        </Box>
                                    ) : (
                                        <Typography variant="body2" sx={{ mt: 0.5 }}>Fuera de geocerca</Typography>
                                    )}
                                </Box>

                                <Divider />

                                <Box>
                                    <Typography variant="caption" color="text.secondary">Coordenadas</Typography>
                                    <Typography variant="body2" sx={{ fontFamily: 'monospace', mt: 0.5 }}>
                                        {instant.lat !== undefined && instant.lon !== undefined
                                            ? `${instant.lat.toFixed(6)}, ${instant.lon.toFixed(6)}`
                                            : 'N/A'}
                                    </Typography>
                                </Box>

                                <Box>
                                    <Typography variant="caption" color="text.secondary">Timestamp</Typography>
                                    <Typography variant="body2" sx={{ fontFamily: 'monospace', mt: 0.5 }}>
                                        {new Date(instant.timestamp).toISOString()}
                                    </Typography>
                                </Box>
                            </Box>
                        </Paper>

                        {/* Información del segmento */}
                        {segmentInfo && (
                            <Paper sx={{ p: 2, mt: 2 }}>
                                <Typography variant="subtitle2" gutterBottom color="text.secondary">
                                    Información del Segmento
                                </Typography>

                                {segmentInfo.activeSegment && (
                                    <Box sx={{ mb: 2 }}>
                                        <Typography variant="body2" fontWeight="bold">
                                            Duración de este segmento: {Math.round(segmentInfo.activeSegment.duration / 1000)}s
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            {new Date(segmentInfo.activeSegment.startTime).toLocaleTimeString('es-ES')} - {new Date(segmentInfo.activeSegment.endTime).toLocaleTimeString('es-ES')}
                                        </Typography>
                                    </Box>
                                )}

                                {segmentInfo.totalTimeInState > 0 && (
                                    <Box sx={{ mb: 2, p: 1.5, bgcolor: 'info.50', borderRadius: 1 }}>
                                        <Typography variant="body2" fontWeight="bold" color="info.main">
                                            ⏱️ Tiempo total en {opKeyInfo.name}
                                        </Typography>
                                        <Typography variant="h6" color="info.main">
                                            {Math.round(segmentInfo.totalTimeInState / 60)} minutos
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            Suma de todos los segmentos con esta clave operativa
                                        </Typography>
                                    </Box>
                                )}

                                {segmentInfo.nextChange && (
                                    <Box sx={{ p: 1.5, bgcolor: 'success.50', borderRadius: 1 }}>
                                        <Typography variant="body2" fontWeight="bold" color="success.main">
                                            ➡️ Siguiente cambio de estado
                                        </Typography>
                                        <Typography variant="body1" color="success.main">
                                            {segmentInfo.nextChange.nombre}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            A las {new Date(segmentInfo.nextChange.hora).toLocaleTimeString('es-ES')}
                                        </Typography>
                                    </Box>
                                )}

                                {!segmentInfo.nextChange && (
                                    <Typography variant="caption" color="text.secondary">
                                        No hay más cambios de estado después de este punto
                                    </Typography>
                                )}
                            </Paper>
                        )}

                        {/* Eventos relacionados */}
                        {relatedEvents.length > 0 && (
                            <Paper sx={{ p: 2, mt: 2 }}>
                                <Typography variant="subtitle2" gutterBottom color="text.secondary">
                                    Eventos Relacionados ({relatedEvents.length})
                                </Typography>
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                    {relatedEvents.map((evt, idx) => (
                                        <Chip
                                            key={idx}
                                            label={`${evt.type}: ${new Date(evt.timestamp).toLocaleTimeString('es-ES')}`}
                                            size="small"
                                            variant="outlined"
                                        />
                                    ))}
                                </Box>
                            </Paper>
                        )}
                    </Grid>

                    {/* Mapa */}
                    <Grid item xs={12} md={8}>
                        <Paper sx={{ p: 1 }}>
                            <Box sx={{ height: 500, borderRadius: 1, overflow: 'hidden' }}>
                                <MapContainer
                                    center={[instant.lat, instant.lon]}
                                    zoom={15}
                                    style={{ height: '100%', width: '100%' }}
                                    key={`map-${instant.idx}`}
                                >
                                    <TileLayer
                                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                        attribution='&copy; OpenStreetMap contributors'
                                    />

                                    {/* Geocercas */}
                                    {geofences.map((gf, idx) => (
                                        gf.polygon && gf.polygon.length > 2 ? (
                                            <Polygon
                                                key={`gf-${gf.id}-${idx}`}
                                                positions={gf.polygon.map(([lat, lon]) => [lat, lon] as [number, number])}
                                                pathOptions={{
                                                    color: instant.geofenceId === gf.id ? '#10b981' : '#0ea5e9',
                                                    weight: instant.geofenceId === gf.id ? 3 : 2,
                                                    fillOpacity: instant.geofenceId === gf.id ? 0.2 : 0.1
                                                }}
                                            >
                                                <Tooltip>
                                                    <strong>{gf.name}</strong>
                                                </Tooltip>
                                            </Polygon>
                                        ) : null
                                    ))}

                                    {/* Segmento activo (ruta) */}
                                    {segmentInfo?.activeSegment && segmentInfo.activeSegment.points.length > 1 && (
                                        <Polyline
                                            positions={segmentInfo.activeSegment.points}
                                            color={opKeyInfo.color}
                                            weight={4}
                                            opacity={0.7}
                                        />
                                    )}

                                    {/* Punto actual */}
                                    <Marker position={[instant.lat, instant.lon]}>
                                        <Popup>
                                            <strong>{opKeyInfo.name}</strong><br />
                                            {instant.speedKmh !== null ? `${instant.speedKmh.toFixed(1)} km/h` : 'N/A'}<br />
                                            Rotativo: {instant.rotativo}<br />
                                            {new Date(instant.timestamp).toLocaleString('es-ES')}
                                        </Popup>
                                    </Marker>

                                    {/* Eventos relacionados */}
                                    {relatedEvents.map((evt, idx) => {
                                        if (!evt.lat || !evt.lon) return null;
                                        return (
                                            <CircleMarker
                                                key={`evt-${idx}`}
                                                center={[evt.lat, evt.lon]}
                                                radius={8}
                                                fillColor={
                                                    evt.type === 'stability' ? '#f59e0b' :
                                                        evt.type === 'speed' ? '#8b5cf6' : '#22c55e'
                                                }
                                                fillOpacity={0.8}
                                                color="#fff"
                                                weight={2}
                                            >
                                                <Tooltip>
                                                    <strong>{evt.type}</strong><br />
                                                    {new Date(evt.timestamp).toLocaleTimeString('es-ES')}
                                                </Tooltip>
                                            </CircleMarker>
                                        );
                                    })}
                                </MapContainer>
                            </Box>
                        </Paper>
                    </Grid>
                </Grid>
            </DialogContent>
        </Dialog>
    );
};

