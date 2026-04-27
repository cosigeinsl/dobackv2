import L from 'leaflet';
import React, { useEffect, useMemo, useRef } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { TRAINING_MAP_CONFIG } from '../../config/api';
import type { VehiclePosition, VehicleStatus } from '../../types/commandCenter';
import { patchLeafletDefaultMarkerIconsCdn } from '../../utils/patchLeafletDefaultIcons';

import 'leaflet/dist/leaflet.css';

// Fix Leaflet default icon paths (bundler issue)
patchLeafletDefaultMarkerIconsCdn();

// Madrid center
const MADRID_CENTER: [number, number] = [40.4168, -3.7038];
const DEFAULT_ZOOM = 11;

/** Color-coded circle icons per vehicle status */
const STATUS_COLORS: Record<VehicleStatus, string> = {
    moving: '#22c55e',   // green-500
    idle: '#eab308',     // yellow-500
    stopped: '#9ca3af',  // gray-400
    alert: '#ef4444',    // red-500
    offline: '#d1d5db',  // gray-300
};

function createCircleIcon(status: VehicleStatus): L.DivIcon {
    const color = STATUS_COLORS[status] ?? STATUS_COLORS.offline;
    return L.divIcon({
        className: '',
        iconSize: [18, 18],
        iconAnchor: [9, 9],
        html: `<div style="
            width:18px;height:18px;border-radius:50%;
            background:${color};border:2px solid #fff;
            box-shadow:0 1px 4px rgba(0,0,0,0.3);
        "></div>`,
    });
}

// Cache icons per status to avoid re-creating on every render
const ICON_CACHE = new Map<VehicleStatus, L.DivIcon>();
function getIcon(status: VehicleStatus): L.DivIcon {
    let icon = ICON_CACHE.get(status);
    if (!icon) {
        icon = createCircleIcon(status);
        ICON_CACHE.set(status, icon);
    }
    return icon;
}

/** Animates the map to the selected vehicle */
const FlyToVehicle: React.FC<{ position: VehiclePosition | undefined }> = ({ position }) => {
    const map = useMap();
    useEffect(() => {
        if (position) {
            map.flyTo([position.latitude, position.longitude], 15, { duration: 0.8 });
        }
    }, [map, position]);
    return null;
};

interface FleetMapProps {
    positions: Map<string, VehiclePosition>;
    selectedVehicleId: string | null;
    onSelectVehicle: (vehicleId: string) => void;
}

export const FleetMap: React.FC<FleetMapProps> = ({
    positions,
    selectedVehicleId,
    onSelectVehicle,
}) => {
    const mapRef = useRef<L.Map | null>(null);
    const vehicleList = useMemo(() => Array.from(positions.values()), [positions]);
    const selectedPosition = selectedVehicleId ? positions.get(selectedVehicleId) : undefined;

    return (
        <MapContainer
            center={MADRID_CENTER}
            zoom={DEFAULT_ZOOM}
            className="h-full w-full"
            ref={mapRef}
            zoomControl
        >
            <TileLayer
                attribution={TRAINING_MAP_CONFIG.TILE_ATTRIBUTION}
                url={TRAINING_MAP_CONFIG.TILE_URL}
            />

            <FlyToVehicle position={selectedPosition} />

            {vehicleList.map((v) => (
                <Marker
                    key={v.vehicleId}
                    position={[v.latitude, v.longitude]}
                    icon={getIcon(v.status)}
                    eventHandlers={{
                        click: () => onSelectVehicle(v.vehicleId),
                    }}
                >
                    <Popup>
                        <div className="text-sm">
                            <p className="font-semibold">{v.vehicleName ?? v.vehicleId}</p>
                            <p>Estado: {v.status}</p>
                            <p>Velocidad: {v.speed.toFixed(0)} km/h</p>
                            <p>Rumbo: {v.heading.toFixed(0)}&deg;</p>
                            <p className="text-xs text-gray-500">
                                {new Date(v.timestamp).toLocaleTimeString('es-ES')}
                            </p>
                        </div>
                    </Popup>
                </Marker>
            ))}
        </MapContainer>
    );
};
