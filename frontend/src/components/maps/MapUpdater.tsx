import React, { useEffect } from 'react';
import { useMap } from 'react-leaflet';

interface MapUpdaterProps {
    center: [number, number];
    zoom: number;
}

/**
 * ✅ P0 CRÍTICO: Componente compartido para actualizar el mapa
 * Actualiza la vista del mapa cuando cambian el centro o el zoom
 */
export const MapUpdater: React.FC<MapUpdaterProps> = ({ center, zoom }) => {
    const map = useMap();
    
    useEffect(() => {
        // Verificar que las coordenadas son válidas antes de actualizar
        if (map && center && center[0] !== undefined && center[1] !== undefined && !isNaN(center[0]) && !isNaN(center[1])) {
            map.setView(center, zoom, { animate: false });
        }
    }, [center, zoom, map]);
    
    return null;
};

