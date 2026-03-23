import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import React, { useEffect, useMemo, useState } from 'react';
import { CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet';
import { useEventClusters } from '../hooks/useEventClusters';
import type { ClusterEvent } from '../hooks/useEventClusters';

interface Park {
    id: string;
    name: string;
}

interface Vehicle {
    id: string;
    identifier?: string;
    licensePlate?: string;
}

/** Parque en selectores del mapa de clusters. */
export interface EventClusterMapParkOption {
    id: string;
    name?: string | null;
}

/** Vehículo en selectores del mapa de clusters. */
export interface EventClusterMapVehicleOption {
    id: string;
    identifier?: string | null;
    licensePlate?: string | null;
}

/** Cluster devuelto por `/api/events/cluster` (forma mínima usada en el mapa). */
export interface EventClusterMapCluster {
    id?: string;
    lat: number;
    lon: number;
    count: number;
    type?: string;
    severity?: string;
    vehicleIdentifier?: string;
    date?: string;
}

/** Evento/cluster seleccionado (p. ej. desde lista u otro panel) con coordenadas. */
export type MapSelectableLocation = Pick<EventClusterMapCluster, 'lat' | 'lon' | 'id'> & {
    timestamp?: string;
};

function parseEventCluster(raw: unknown): EventClusterMapCluster | null {
    if (!raw || typeof raw !== 'object') return null;
    const o = raw as Record<string, unknown>;
    const lat = Number(o.lat);
    const lon = Number(o.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const countRaw = o.count;
    const count = typeof countRaw === 'number' && Number.isFinite(countRaw) ? countRaw : 0;
    return {
        id: typeof o.id === 'string' ? o.id : undefined,
        lat,
        lon,
        count,
        type: typeof o.type === 'string' ? o.type : undefined,
        severity: typeof o.severity === 'string' ? o.severity : undefined,
        vehicleIdentifier: typeof o.vehicleIdentifier === 'string' ? o.vehicleIdentifier : undefined,
        date: typeof o.date === 'string' ? o.date : undefined
    };
}

interface EventClusterMapProps {
    token: string;
    parks: EventClusterMapParkOption[];
    vehicles: EventClusterMapVehicleOption[];
    selectedEvent?: MapSelectableLocation | null;
    onSelectEvent?: (event: EventClusterMapCluster) => void;
}

export { ClusterEvent };

const eventTypes = [
    { value: '', label: 'Todos' },
    { value: 'critical', label: 'Crítico' },
    { value: 'moderate', label: 'Moderado' },
    { value: 'danger', label: 'Peligroso' },
];

export const EventClusterMap: React.FC<EventClusterMapProps> = ({ token, parks, vehicles, selectedEvent, onSelectEvent }) => {
    // Filtros persistentes
    const [parkId, setParkId] = useState('');
    const [vehicleId, setVehicleId] = useState('');
    const [eventType, setEventType] = useState('');
    const [severity, setSeverity] = useState('');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    // Solo strings para URLSearchParams
    const filters = useMemo(() => ({
        parkId: parkId || '',
        vehicleId: vehicleId || '',
        eventType: eventType || '',
        severity: severity || '',
        dateFrom: dateFrom || '',
        dateTo: dateTo || ''
    }), [parkId, vehicleId, eventType, severity, dateFrom, dateTo]);

    useEffect(() => {
        // setFilters({ parkId, vehicleId, eventType, severity, dateFrom, dateTo }); // This line is removed as per new_code
    }, [parkId, vehicleId, eventType, severity, dateFrom, dateTo]);

    const { clusters, loading, error, refetch } = useEventClusters(filters, token);

    const safeVehicles = Array.isArray(vehicles) ? vehicles : [];
    const safeParks = Array.isArray(parks) ? parks : [];

    const parsedClusters = useMemo(
        () =>
            (clusters ?? [])
                .map(parseEventCluster)
                .filter((c): c is EventClusterMapCluster => c !== null),
        [clusters]
    );

    // Centrado dinámico si hay evento seleccionado
    const defaultCenter: [number, number] = [40.4168, -3.7038];
    const mapCenter: [number, number] = selectedEvent ? [selectedEvent.lat, selectedEvent.lon] : defaultCenter;

    return (
        <Box sx={{ p: 2, border: '1px solid #ccc', borderRadius: 2, mb: 2 }}>
            <Typography variant="subtitle1" sx={{ mb: 1 }}>Filtros Clustering / Heatmap</Typography>
            <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap' }}>
                <FormControl size="small" sx={{ minWidth: 120 }}>
                    <InputLabel>Parque</InputLabel>
                    <Select
                        value={parkId}
                        label="Parque"
                        onChange={e => setParkId(e.target.value)}
                    >
                        <MenuItem value="">Todos</MenuItem>
                        {safeParks.map((p) => (
                            <MenuItem key={p.id} value={p.id}>{p.name ?? p.id}</MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <FormControl size="small" sx={{ minWidth: 120 }}>
                    <InputLabel>Vehículo</InputLabel>
                    <Select
                        value={vehicleId}
                        label="Vehículo"
                        onChange={e => setVehicleId(e.target.value)}
                    >
                        <MenuItem value="">Todos</MenuItem>
                        {safeVehicles.map((v) => (
                            <MenuItem key={v.id} value={v.id}>
                                {v.identifier || v.licensePlate || v.id}
                            </MenuItem>
                        ))}
                    </Select>
                </FormControl>
                <FormControl size="small" sx={{ minWidth: 120 }}>
                    <InputLabel>Tipo Evento</InputLabel>
                    <Select
                        value={eventType}
                        label="Tipo Evento"
                        onChange={e => setEventType(e.target.value)}
                    >
                        {eventTypes.map(opt => <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>)}
                    </Select>
                </FormControl>
                <TextField
                    label="Severidad"
                    value={severity}
                    onChange={e => setSeverity(e.target.value)}
                    size="small"
                />
                <TextField
                    label="Desde"
                    value={dateFrom}
                    onChange={e => setDateFrom(e.target.value)}
                    size="small"
                    type="date"
                    InputLabelProps={{ shrink: true }}
                />
                <TextField
                    label="Hasta"
                    value={dateTo}
                    onChange={e => setDateTo(e.target.value)}
                    size="small"
                    type="date"
                    InputLabelProps={{ shrink: true }}
                />
                <Button onClick={() => { setParkId(''); setVehicleId(''); setEventType(''); setSeverity(''); setDateFrom(''); setDateTo(''); }} variant="outlined">Limpiar filtros</Button>
                <Button onClick={refetch} variant="contained">Refrescar</Button>
            </Box>
            {loading && <div>Cargando clusters...</div>}
            {error && <div style={{ color: 'red' }}>Error: {error}</div>}
            <Box sx={{ width: '100%', height: 400, mt: 2 }}>
                <MapContainer center={mapCenter} zoom={selectedEvent ? 15 : 11} style={{ height: 400, width: '100%' }} scrollWheelZoom>
                    <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                    {parsedClusters.map((cluster, idx) => (
                        <CircleMarker
                            key={cluster.id ?? `cluster-${idx}-${cluster.lat}-${cluster.lon}`}
                            center={[cluster.lat, cluster.lon] as [number, number]}
                            radius={Math.max(8, Math.min(30, cluster.count))}
                            pathOptions={{
                                color:
                                    selectedEvent &&
                                    cluster.lat === selectedEvent.lat &&
                                    cluster.lon === selectedEvent.lon
                                        ? 'lime'
                                        : cluster.severity === 'critical'
                                          ? 'red'
                                          : cluster.severity === 'moderate'
                                            ? 'orange'
                                            : 'blue',
                                fillOpacity: 0.5
                            }}
                            eventHandlers={onSelectEvent ? { click: () => onSelectEvent(cluster) } : undefined}
                        >
                            <Tooltip>
                                <div>
                                    <strong>Eventos:</strong> {cluster.count}<br />
                                    <strong>Tipo:</strong> {cluster.type}<br />
                                    <strong>Severidad:</strong> {cluster.severity}<br />
                                    <strong>Vehículo:</strong> {cluster.vehicleIdentifier || '-'}<br />
                                    <strong>Fecha:</strong> {cluster.date || '-'}
                                </div>
                            </Tooltip>
                        </CircleMarker>
                    ))}
                </MapContainer>
            </Box>
        </Box>
    );
}; 