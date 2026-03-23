import { useEffect, useState } from 'react';
import { toast } from 'react-hot-toast';
import { CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet';
import { HeatmapPoint, KpiMapQueryParams, getHeatmapData } from '../../api/kpi';

const mapCenter: [number, number] = [40.4168, -3.7038];

export function HeatmapView() {
    const [points, setPoints] = useState<HeatmapPoint[]>([]);
    const [preset, setPreset] = useState<KpiMapQueryParams['timePreset']>('week');

    useEffect(() => {
        getHeatmapData({ timePreset: preset })
            .then(setPoints)
            .catch((error) => toast.error(error instanceof Error ? error.message : 'Error cargando mapa'));
    }, [preset]);

    return (
        <div className="h-[600px] w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <MapContainer center={mapCenter} zoom={11} className="h-full w-full">
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                {points.map((point, index) => (
                    <CircleMarker
                        key={index}
                        center={[point.lat, point.lng]}
                        radius={6 + (point.severity ?? 0) * 14}
                        pathOptions={{ color: severityToColor(point.severity) }}
                    >
                        <Tooltip>
                            <div>
                                <p>Severidad: {point.severity}</p>
                                {point.speed && <p>Velocidad: {point.speed} km/h</p>}
                                {(point.count ?? 0) > 0 ? <p>Eventos: {point.count}</p> : null}
                            </div>
                        </Tooltip>
                    </CircleMarker>
                ))}
            </MapContainer>
        </div>
    );
}

/** Backend envía severity en [0, 1] según velocidad. */
const severityToColor = (severity = 0) => {
    if (severity >= 0.66) return '#ef4444';
    if (severity >= 0.33) return '#f97316';
    return '#22c55e';
};


