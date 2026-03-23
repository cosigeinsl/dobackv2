/**
 * Utilidades para mapas - Centrado según parque del vehículo
 */

/** Límites WGS84 de la Comunidad de Madrid (no mostrar puntos fuera) */
export const MADRID_BOUNDS = {
    minLat: 39.85,
    maxLat: 41.15,
    minLon: -4.49,
    maxLon: -3.11
} as const;

/**
 * Indica si un punto (lat, lon/lng) está dentro de la Comunidad de Madrid.
 * Usar en mapas y comparador para no mostrar puntos fuera de Madrid.
 */
export const isPointInMadrid = (lat: number, lonOrLng: number): boolean => {
    if (lat == null || lonOrLng == null || isNaN(lat) || isNaN(lonOrLng)) return false;
    return (
        lat >= MADRID_BOUNDS.minLat &&
        lat <= MADRID_BOUNDS.maxLat &&
        lonOrLng >= MADRID_BOUNDS.minLon &&
        lonOrLng <= MADRID_BOUNDS.maxLon
    );
};

/**
 * Filtra un array de puntos con lat/lng para quedarse solo con los que están en Madrid.
 */
export const filterPointsInMadridLatLng = <T extends { lat: number; lng: number }>(points: T[]): T[] => {
    if (!Array.isArray(points)) return [];
    return points.filter((p) => isPointInMadrid(p.lat, p.lng));
};

/**
 * Filtra un array de puntos con lat/lon para quedarse solo con los que están en Madrid.
 */
export const filterPointsInMadridLatLon = <T extends { lat: number; lon: number }>(points: T[]): T[] => {
    if (!Array.isArray(points)) return [];
    return points.filter((p) => isPointInMadrid(p.lat, p.lon));
};

// Coordenadas de los parques de bomberos
export const PARK_COORDINATES = {
    // Alcobendas - Coordenadas desde import-real-geofences-radar.ts
    ALCOBENDAS: [40.53553949812811, -3.618328905581324] as [number, number],
    // Las Rozas - Coordenadas desde crear-geocercas-parques.ts
    LAS_ROZAS: [40.4919, -3.8738] as [number, number]
} as const;

/**
 * Obtiene las coordenadas del centro del mapa según el parkId del vehículo
 * @param parkId - ID del parque (p001, p002, ALCOBENDAS, LAS_ROZAS, etc.)
 * @returns Coordenadas [lat, lng] del parque o null si no se reconoce
 */
export const getParkCenter = (parkId: string | null | undefined): [number, number] | null => {
    if (!parkId) return null;
    
    const parkIdUpper = parkId.toUpperCase();
    
    // Alcobendas
    if (
        parkIdUpper === 'P002' ||
        parkIdUpper === 'ALCOBENDAS' ||
        parkIdUpper.includes('ALCOBENDAS')
    ) {
        return PARK_COORDINATES.ALCOBENDAS;
    }
    
    // Las Rozas
    if (
        parkIdUpper === 'P001' ||
        parkIdUpper === 'LAS_ROZAS' ||
        parkIdUpper === 'ROZAS' ||
        parkIdUpper.includes('ROZAS')
    ) {
        return PARK_COORDINATES.LAS_ROZAS;
    }
    
    return null;
};

/** Mínimo necesario para resolver parque desde la lista de vehículos */
export interface VehicleParkLookup {
    id?: string;
    identifier?: string;
    dobackId?: string;
    parkId?: string;
    park?: { id?: string; identifier?: string };
}

/**
 * Obtiene el centro del mapa según el vehículo seleccionado
 * @param vehicles - Lista de vehículos
 * @param selectedVehicleId - ID del vehículo seleccionado (puede ser array)
 * @returns Coordenadas [lat, lng] del parque del vehículo o null
 */
export const getVehicleParkCenter = (
    vehicles: VehicleParkLookup[],
    selectedVehicleId: string | string[] | undefined
): [number, number] | null => {
    if (!selectedVehicleId || !vehicles || vehicles.length === 0) {
        return null;
    }
    
    // Si es array, tomar el primero
    const vehicleId = Array.isArray(selectedVehicleId) ? selectedVehicleId[0] : selectedVehicleId;
    
    // Buscar el vehículo
    const vehicle = vehicles.find(v => 
        v.id === vehicleId || 
        v.identifier === vehicleId ||
        v.dobackId === vehicleId
    );
    
    if (!vehicle) {
        return null;
    }
    
    // Obtener parkId del vehículo
    const parkId = vehicle.parkId || vehicle.park?.id || vehicle.park?.identifier;
    
    return getParkCenter(parkId);
};

