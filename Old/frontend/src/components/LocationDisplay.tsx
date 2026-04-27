import React from 'react';
import { useGeocoding } from '../hooks/useGeocoding';

interface LocationDisplayProps {
    lat: number | null | undefined;
    lng: number | null | undefined;
    fallbackText?: string;
    showCoords?: boolean;
}

const LocationDisplay: React.FC<LocationDisplayProps> = ({
    lat,
    lng,
    fallbackText,
    showCoords = true
}) => {
    const { address, loading } = useGeocoding(lat ?? null, lng ?? null, {
        fallbackToCoords: showCoords
    });

    // ✅ CORRECCIÓN: Validar coordenadas antes de usar toFixed
    const formatCoordinate = (coord: number | null | undefined): string => {
        if (coord == null || isNaN(coord)) return 'N/A';
        return Number(coord).toFixed(4);
    };

    const formatCoordinatePrecise = (coord: number | null | undefined): string => {
        if (coord == null || isNaN(coord)) return 'N/A';
        return Number(coord).toFixed(6);
    };

    if (loading) {
        return (
            <span className="text-slate-500 italic">
                {fallbackText || 'Cargando dirección...'}
            </span>
        );
    }

    const displayText = address || fallbackText || `${formatCoordinate(lat)}, ${formatCoordinate(lng)}`;

    return (
        <span title={`Coordenadas: ${formatCoordinatePrecise(lat)}, ${formatCoordinatePrecise(lng)}`}>
            {displayText}
        </span>
    );
};

export default LocationDisplay;
