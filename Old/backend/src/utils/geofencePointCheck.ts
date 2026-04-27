/**
 * Utilidad para verificar si un punto está dentro de una geocerca.
 * Usada por regenerar-violaciones y UnifiedFileProcessorV2 (evita N consultas SQL).
 */

import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { point } from '@turf/helpers';
import distance from '@turf/distance';

export interface GeofenceCheck {
    type: 'CIRCLE' | 'POLYGON';
    center?: { lat: number; lng: number };
    radius?: number;
    polygon?: { type: string; coordinates: number[][][] };
}

export function puntoDentroGeocerca(lat: number, lon: number, g: GeofenceCheck): boolean {
    if (g.type === 'CIRCLE' && g.center && g.radius != null) {
        const d = distance(point([lon, lat]), point([g.center.lng, g.center.lat]), { units: 'meters' });
        return d <= g.radius;
    }
    if (g.type === 'POLYGON' && g.polygon?.coordinates?.[0]) {
        const pt = point([lon, lat]);
        const poly = { type: 'Polygon' as const, coordinates: g.polygon.coordinates };
        return booleanPointInPolygon(pt, poly);
    }
    return false;
}

export function puntoDentroAlgunaGeocerca(
    lat: number,
    lon: number,
    geocercas: GeofenceCheck[]
): boolean {
    return geocercas.some((g) => puntoDentroGeocerca(lat, lon, g));
}

/** Extrae lat/lng de geometryCenter (soporta {lat,lng} o {type,coordinates}) */
function extraerCentro(gc: unknown): { lat: number; lng: number } | undefined {
    if (!gc || typeof gc !== 'object') return undefined;
    const g = gc as Record<string, unknown>;
    if (typeof g.lat === 'number' && typeof g.lng === 'number') {
        return { lat: g.lat, lng: g.lng };
    }
    const coords = g.coordinates as number[] | undefined;
    if (Array.isArray(coords) && coords.length >= 2) {
        const [lng, lat] = coords;
        if (typeof lng === 'number' && typeof lat === 'number') return { lat, lng };
    }
    return undefined;
}

/** Transforma geocercas de Prisma a formato GeofenceCheck para verificación en memoria */
export function mapGeofencesToCheck(
    geofences: Array<{
        type: string;
        geometryCenter: unknown;
        geometryRadius: number | null;
        geometry: unknown;
    }>
): GeofenceCheck[] {
    return geofences
        .filter((g) => g.type === 'CIRCLE' || g.type === 'POLYGON')
        .map((g) => {
            const center = extraerCentro(g.geometryCenter);
            const geom = g.geometry as { type?: string; coordinates?: number[][][] } | null;
            return {
                type: g.type as 'CIRCLE' | 'POLYGON',
                center: center ?? undefined,
                radius: g.geometryRadius ?? undefined,
                polygon: geom?.coordinates
                    ? { type: geom.type || 'Polygon', coordinates: geom.coordinates }
                    : undefined
            };
        });
}
