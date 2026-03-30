/**
 * TrainingSessionViewer - Visor de sesión dentro del módulo Training.
 * Usa solo endpoints /api/training/* (sin TrainingAuthBridge ni VisorFormacionPage).
 * Muestra mapa, eventos (estabilidad + velocidad) y modal de detalle al hacer clic.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import Accordion from '@mui/material/Accordion';
import AccordionDetails from '@mui/material/AccordionDetails';
import AccordionSummary from '@mui/material/AccordionSummary';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CircularProgress from '@mui/material/CircularProgress';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Typography from '@mui/material/Typography';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import PictureAsPdfIcon from '@mui/icons-material/PictureAsPdf';
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import StabilityEventDetailModal, { type StabilityEventDetail } from '../../components/StabilityEventDetailModal';
import { useTrainingAuth } from '../../contexts/TrainingAuthContext';
import { TRAINING_ENDPOINTS, createTrainingAuthHeaders, trainingFetch, API_CONFIG, TRAINING_MAP_CONFIG } from '../../config/api';
import { patchLeafletDefaultMarkerIconsCdn } from '../../utils/patchLeafletDefaultIcons';
import { designTokens } from './designTokens';

patchLeafletDefaultMarkerIconsCdn();

interface GpsPoint {
    lat: number;
    lng: number;
    speed: number | null;
    timestamp: string;
}

interface Metrics {
    sessionId: string;
    trainingRouteCode?: string;
    trainingRouteName?: string;
    trainingStatus?: string;
    studentIdentifier?: string;
    studentDisplayName?: string;
    startTime?: string;
    endTime?: string | null;
    durationSeconds?: number | null;
    stabilityBySeverity?: Record<string, number>;
    speedViolationCount?: number;
    speedOverLimitSecondsApprox?: number;
    hasMetrics?: boolean;
}

interface StabilityEvent {
    id: string;
    lat: number;
    lng: number;
    timestamp: string;
    severity: string;
    type: string;
    details?: unknown;
    speed?: number;
    lateral_accel?: number;
    longitudinal_accel?: number;
    vertical_accel?: number;
}
interface SpeedEvent { id: string; lat: number; lng: number; timestamp: string; speed: number; speedLimit: number; excess: number }

function toModalEvent(
    e: StabilityEvent | SpeedEvent,
    type: 'stability' | 'speed',
    vehicleName?: string
): StabilityEventDetail {
    if (type === 'speed') {
        const se = e as SpeedEvent;
        return {
            id: se.id,
            type: 'exceso_velocidad',
            severity: 'velocidad',
            timestamp: se.timestamp,
            lat: se.lat,
            lng: se.lng,
            vehicleName,
            speed: se.speed,
            speedLimit: se.speedLimit,
            speedExcess: se.excess,
            hasSpeedViolation: true,
        };
    }
    const st = e as StabilityEvent;
    const rawDetails = st.details;
    const details =
        rawDetails !== null && typeof rawDetails === 'object' && !Array.isArray(rawDetails)
            ? (rawDetails as Record<string, unknown>)
            : undefined;
    const valores = details?.valores as Record<string, unknown> | undefined;
    return {
        id: st.id,
        type: st.type || 'evento_estabilidad',
        severity: st.severity,
        timestamp: st.timestamp,
        lat: st.lat,
        lng: st.lng,
        vehicleName,
        details,
        speed: st.speed,
        si: (details?.si ?? valores?.si ?? undefined) as number | undefined,
        roll: (details?.roll ?? valores?.roll ?? undefined) as number | undefined,
        ay: st.lateral_accel ?? (details?.ay ?? valores?.ay ?? undefined) as number | undefined,
        ax: st.longitudinal_accel ?? (details?.ax ?? valores?.ax ?? undefined) as number | undefined,
        az: st.vertical_accel ?? (details?.az ?? valores?.az ?? undefined) as number | undefined,
    };
}

const createEventIcon = (color: string) =>
    L.divIcon({
        className: 'event-marker',
        html: `<div style="width:12px;height:12px;border-radius:50%;background:${color};border:2px solid white;box-shadow:0 1px 3px rgba(0,0,0,0.3)"></div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
    });

const FitBounds: React.FC<{ positions: [number, number][] }> = ({ positions }) => {
    const map = useMap();
    useEffect(() => {
        if (positions.length > 0) {
            const bounds = L.latLngBounds(positions);
            map.fitBounds(bounds, { padding: [20, 20], maxZoom: 16 });
        }
    }, [map, positions]);
    return null;
};

export const TrainingSessionViewer: React.FC = () => {
    const { sessionId } = useParams<{ sessionId: string }>();
    const { token } = useTrainingAuth();
    const navigate = useNavigate();
    const [gpsPoints, setGpsPoints] = useState<GpsPoint[]>([]);
    const [metrics, setMetrics] = useState<Metrics | null>(null);
    const [stabilityEvents, setStabilityEvents] = useState<StabilityEvent[]>([]);
    const [speedEvents, setSpeedEvents] = useState<SpeedEvent[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedEvent, setSelectedEvent] = useState<{ e: StabilityEvent | SpeedEvent; type: 'stability' | 'speed' } | null>(null);
    const [exportLoading, setExportLoading] = useState(false);
    const [incidentFilter, setIncidentFilter] = useState<'stability' | 'speed' | 'both'>('both');

    const handleExportPDF = useCallback(async () => {
        if (!token || !sessionId) return;
        setExportLoading(true);
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.INSTRUCTOR_SESSION_PDF(sessionId), {
                method: 'POST',
                headers: { ...createTrainingAuthHeaders(token), 'Content-Type': 'application/json' },
                body: JSON.stringify({ format: 'pdf' }),
                timeout: API_CONFIG.TIMEOUTS.UPLOAD,
            });
            const data = await res.json();
            if (res.ok && data.fileName) {
                const downloadUrl = TRAINING_ENDPOINTS.INSTRUCTOR_SESSION_PDF_DOWNLOAD(sessionId, data.fileName);
                const dlRes = await trainingFetch(downloadUrl, { headers: createTrainingAuthHeaders(token), timeout: API_CONFIG.TIMEOUTS.UPLOAD });
                if (dlRes.ok) {
                    const blob = await dlRes.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = data.fileName || 'informe.pdf';
                    a.click();
                    URL.revokeObjectURL(url);
                } else {
                    toast.error('Error al descargar el PDF');
                }
            } else if (!res.ok) {
                toast.error(data?.error || 'Error al generar el PDF');
            } else {
                toast.error('El servidor no devolvió un archivo válido');
            }
        } catch {
            toast.error('Error al exportar PDF');
        } finally {
            setExportLoading(false);
        }
    }, [token, sessionId]);

    const fetchData = useCallback(async () => {
        if (!token || !sessionId) return;
        setLoading(true);
        setError(null);
        try {
            const [trackRes, metricsRes, eventsRes] = await Promise.all([
                trainingFetch(TRAINING_ENDPOINTS.SESSION_GPS_TRACK(sessionId), {
                    headers: createTrainingAuthHeaders(token),
                }),
                trainingFetch(TRAINING_ENDPOINTS.SESSION_METRICS(sessionId), {
                    headers: createTrainingAuthHeaders(token),
                }),
                trainingFetch(TRAINING_ENDPOINTS.SESSION_EVENTS(sessionId), {
                    headers: createTrainingAuthHeaders(token),
                }),
            ]);
            if (!trackRes.ok || !metricsRes.ok) {
                const errData = await metricsRes.json().catch(() => ({}));
                setError(errData.error || 'Error al cargar datos');
                return;
            }
            const trackData = await trackRes.json();
            const metricsData = await metricsRes.json();
            setGpsPoints(trackData.points || []);
            setMetrics(metricsData);
            if (eventsRes.ok) {
                const eventsData = await eventsRes.json();
                setStabilityEvents(eventsData.stability || []);
                setSpeedEvents(eventsData.speed || []);
            }
        } catch {
            setError('Error de conexión');
        } finally {
            setLoading(false);
        }
    }, [token, sessionId]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const polylinePositions = useMemo((): [number, number][] => {
        return gpsPoints
            .filter((p) => p.lat !== 0 && p.lng !== 0 && !Number.isNaN(p.lat) && !Number.isNaN(p.lng))
            .map((p) => [p.lat, p.lng] as [number, number]);
    }, [gpsPoints]);

    const filteredStabilityEvents = useMemo(() => {
        return incidentFilter === 'stability' || incidentFilter === 'both' ? stabilityEvents : [];
    }, [stabilityEvents, incidentFilter]);
    const filteredSpeedEvents = useMemo(() => {
        return incidentFilter === 'speed' || incidentFilter === 'both' ? speedEvents : [];
    }, [speedEvents, incidentFilter]);

    const allPositions = useMemo((): [number, number][] => {
        const pts = [...polylinePositions];
        filteredStabilityEvents.forEach((e) => pts.push([e.lat, e.lng]));
        filteredSpeedEvents.filter((e) => e.lat != null && e.lng != null).forEach((e) => pts.push([e.lat, e.lng]));
        return pts;
    }, [polylinePositions, filteredStabilityEvents, filteredSpeedEvents]);

    const center: [number, number] = useMemo(() => {
        if (allPositions.length === 0) return [40.4168, -3.7038];
        const avgLat = allPositions.reduce((s, p) => s + p[0], 0) / allPositions.length;
        const avgLon = allPositions.reduce((s, p) => s + p[1], 0) / allPositions.length;
        return [avgLat, avgLon];
    }, [allPositions]);

    const stabilityIcon = useMemo(() => createEventIcon('#dc2626'), []);
    const speedIcon = useMemo(() => createEventIcon('#ea580c'), []);

    if (loading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 300 }}>
                <CircularProgress sx={{ color: '#0d47a1' }} />
            </Box>
        );
    }

    if (error) {
        return (
            <Box sx={{ p: 2 }}>
                <Typography color="error">{error}</Typography>
                <Button onClick={() => navigate('/training/instructor/students')} sx={{ mt: 1 }}>
                    Volver
                </Button>
            </Box>
        );
    }

    return (
        <Box sx={{ px: 0, py: 2, width: '100%', maxWidth: 'none', display: 'flex', flexDirection: 'column', bgcolor: '#faf9f8', boxSizing: 'border-box', borderRadius: 0 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2, flexShrink: 0 }}>
                <Button
                    size="small"
                    variant="outlined"
                    startIcon={<ArrowBackIcon />}
                    onClick={() => navigate('/training/instructor/students')}
                    sx={{ minHeight: 44, borderRadius: 0, textTransform: 'none' }}
                >
                    Volver
                </Button>
                <Typography variant="h6" fontWeight={600}>
                    Visor — {metrics?.trainingRouteCode || metrics?.trainingRouteName || sessionId}
                </Typography>
                {metrics?.studentDisplayName && (
                    <Typography variant="body2" color="text.secondary">
                        {metrics.studentDisplayName}
                    </Typography>
                )}
                <Button
                    variant="contained"
                    size="small"
                    startIcon={<PictureAsPdfIcon />}
                    onClick={handleExportPDF}
                    disabled={exportLoading || metrics?.trainingStatus === 'INVALIDATED'}
                    sx={{ ml: 'auto', minHeight: 44, ...designTokens.btnPrimary, fontWeight: 600 }}
                >
                    {exportLoading ? '...' : 'Exportar PDF'}
                </Button>
            </Box>

            {metrics && (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, mb: 2, flexShrink: 0 }}>
                    <Card variant="outlined" sx={{ minWidth: 120, ...designTokens.contentCard }}>
                        <CardContent sx={{ py: 1, '&:last-child': { pb: 1 } }}>
                            <Typography variant="caption" color="text.secondary" fontWeight={500}>
                                Estado
                            </Typography>
                            <Typography variant="body2">{metrics.trainingStatus || '-'}</Typography>
                        </CardContent>
                    </Card>
                    <Card variant="outlined" sx={{ minWidth: 120, ...designTokens.contentCard }}>
                        <CardContent sx={{ py: 1, '&:last-child': { pb: 1 } }}>
                            <Typography variant="caption" color="text.secondary" fontWeight={500}>
                                Incidencias estabilidad
                            </Typography>
                            <Typography variant="body2">
                                {metrics.stabilityBySeverity && Object.keys(metrics.stabilityBySeverity).length > 0
                                    ? Object.entries(metrics.stabilityBySeverity)
                                        .map(([k, v]) => `${k}: ${v}`)
                                        .join(', ')
                                    : 'Sin incidencias'}
                            </Typography>
                        </CardContent>
                    </Card>
                    <Card variant="outlined" sx={{ minWidth: 120, ...designTokens.contentCard }}>
                        <CardContent sx={{ py: 1, '&:last-child': { pb: 1 } }}>
                            <Typography variant="caption" color="text.secondary" fontWeight={500}>
                                Excesos velocidad
                            </Typography>
                            <Typography variant="body2">
                                {metrics.speedViolationCount != null ? metrics.speedViolationCount : '-'}
                            </Typography>
                        </CardContent>
                    </Card>
                    {metrics.startTime && (
                        <Card variant="outlined" sx={{ minWidth: 140, ...designTokens.contentCard }}>
                            <CardContent sx={{ py: 1, '&:last-child': { pb: 1 } }}>
                                <Typography variant="caption" color="text.secondary">
                                    Inicio
                                </Typography>
                                <Typography variant="body2">
                                    {new Date(metrics.startTime).toLocaleString('es-ES')}
                                </Typography>
                            </CardContent>
                        </Card>
                    )}
                    {(metrics.durationSeconds != null && metrics.durationSeconds > 0) && (
                        <Card variant="outlined" sx={{ minWidth: 100, ...designTokens.contentCard }}>
                            <CardContent sx={{ py: 1, '&:last-child': { pb: 1 } }}>
                                <Typography variant="caption" color="text.secondary">
                                    Duración
                                </Typography>
                                <Typography variant="body2">
                                    {Math.floor((metrics.durationSeconds ?? 0) / 60)} min {(metrics.durationSeconds ?? 0) % 60} s
                                </Typography>
                            </CardContent>
                        </Card>
                    )}
                </Box>
            )}

            <FormControl component="fieldset" sx={{ mb: 2, flexShrink: 0 }}>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                    Mostrar incidencias
                </Typography>
                <RadioGroup
                    row
                    value={incidentFilter}
                    onChange={(_, v) => setIncidentFilter(v as 'stability' | 'speed' | 'both')}
                >
                    <FormControlLabel value="both" control={<Radio size="small" />} label="Estabilidad y velocidad" />
                    <FormControlLabel value="stability" control={<Radio size="small" />} label="Solo estabilidad" />
                    <FormControlLabel value="speed" control={<Radio size="small" />} label="Solo velocidad" />
                </RadioGroup>
            </FormControl>

            {(filteredStabilityEvents.length > 0 || filteredSpeedEvents.length > 0) ? (
                <Accordion sx={{ mb: 2, flexShrink: 0, borderRadius: 0, border: designTokens.paper.border, '&:before': { display: 'none' } }}>
                    <AccordionSummary expandIcon={<ExpandMoreIcon />}>
                        <Typography variant="subtitle2">Timeline de eventos ({filteredStabilityEvents.length + filteredSpeedEvents.length})</Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                        <Box component="ol" sx={{ m: 0, pl: 2.5, maxHeight: 200, overflow: 'auto' }}>
                            {[...filteredStabilityEvents.map((e) => ({ ...e, type: 'stability' as const })), ...filteredSpeedEvents.map((e) => ({ ...e, type: 'speed' as const }))]
                                .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
                                .map((e) => (
                                    <Box component="li" key={e.type === 'stability' ? `st-${e.id}` : `sp-${e.id}`} sx={{ py: 0.5 }}>
                                        <Typography variant="body2">
                                            {new Date(e.timestamp).toLocaleTimeString('es-ES')} —{' '}
                                            {e.type === 'stability'
                                                ? `Estabilidad ${(e as StabilityEvent).severity}`
                                                : `Exceso ${(e as SpeedEvent).excess.toFixed(0)} km/h`}
                                        </Typography>
                                    </Box>
                                ))}
                        </Box>
                    </AccordionDetails>
                </Accordion>
            ) : null}

            <Box
                sx={{
                    height: { xs: 260, sm: 320, md: 400 },
                    minHeight: { xs: 220, sm: 280, md: 300 },
                    borderRadius: 0,
                    overflow: 'hidden',
                    border: designTokens.paper.border,
                    boxShadow: designTokens.shadows.sm,
                    position: 'relative',
                }}
            >
                {polylinePositions.length === 0 && (
                    <Box
                        sx={{
                            position: 'absolute',
                            inset: 0,
                            zIndex: 1000,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            bgcolor: 'rgba(250,249,248,0.92)',
                            pointerEvents: 'none',
                        }}
                    >
                        <Typography variant="body2" color="text.secondary">
                            Sin datos GPS para esta sesión
                        </Typography>
                    </Box>
                )}
                <MapContainer
                    center={center}
                    zoom={13}
                    style={{ height: '100%', width: '100%' }}
                    scrollWheelZoom
                >
                    <TileLayer
                        attribution={TRAINING_MAP_CONFIG.TILE_ATTRIBUTION}
                        url={TRAINING_MAP_CONFIG.TILE_URL}
                    />
                    {polylinePositions.length > 0 && (
                        <>
                            <Polyline positions={polylinePositions} color="#2563eb" weight={4} opacity={0.8} />
                            <FitBounds positions={allPositions.length > 0 ? allPositions : polylinePositions} />
                        </>
                    )}
                    {filteredStabilityEvents.map((e) => (
                        <Marker
                            key={`st-${e.id}`}
                            position={[e.lat, e.lng]}
                            icon={stabilityIcon}
                            eventHandlers={{ click: () => setSelectedEvent({ e, type: 'stability' }) }}
                        >
                            <Tooltip permanent={false} direction="top" offset={[0, -10]}>
                                <div style={{ minWidth: 160, fontSize: 12, lineHeight: 1.4 }}>
                                    <div style={{ fontWeight: 600 }}>Estabilidad · {e.severity}</div>
                                    <div>{new Date(e.timestamp).toLocaleTimeString('es-ES')}</div>
                                    {e.speed != null && <div style={{ color: '#666' }}>Velocidad: {e.speed.toFixed(0)} km/h</div>}
                                    {(e.lateral_accel != null || e.longitudinal_accel != null) && (
                                        <div style={{ color: '#666' }}>ay: {e.lateral_accel?.toFixed(1) ?? '-'} · ax: {e.longitudinal_accel?.toFixed(1) ?? '-'}</div>
                                    )}
                                    <div style={{ fontSize: 10, color: '#999', marginTop: 4 }}>Clic para más detalles</div>
                                </div>
                            </Tooltip>
                        </Marker>
                    ))}
                    {filteredSpeedEvents.filter((e) => e.lat != null && e.lng != null && !Number.isNaN(e.lat) && !Number.isNaN(e.lng)).map((e) => (
                        <Marker
                            key={`sp-${e.id}`}
                            position={[e.lat, e.lng]}
                            icon={speedIcon}
                            eventHandlers={{ click: () => setSelectedEvent({ e, type: 'speed' }) }}
                        >
                            <Tooltip permanent={false} direction="top" offset={[0, -10]}>
                                <div style={{ minWidth: 160, fontSize: 12, lineHeight: 1.4 }}>
                                    <div style={{ fontWeight: 600 }}>Exceso de velocidad</div>
                                    <div>{e.speed.toFixed(0)} km/h (límite {e.speedLimit} km/h)</div>
                                    <div style={{ color: '#d32f2f', fontWeight: 500 }}>+{e.excess.toFixed(0)} km/h</div>
                                    <div style={{ color: '#666' }}>{new Date(e.timestamp).toLocaleTimeString('es-ES')}</div>
                                    <div style={{ fontSize: 10, color: '#999', marginTop: 4 }}>Clic para más detalles</div>
                                </div>
                            </Tooltip>
                        </Marker>
                    ))}
                </MapContainer>
            </Box>
            <StabilityEventDetailModal
                open={!!selectedEvent}
                onClose={() => setSelectedEvent(null)}
                event={selectedEvent ? toModalEvent(selectedEvent.e, selectedEvent.type, metrics?.studentDisplayName) : null}
            />
        </Box>
    );
};
