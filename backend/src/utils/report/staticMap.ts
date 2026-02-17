// backend/src/utils/report/staticMap.ts
// Mapas estáticos gratuitos: composición de tiles Carto (OpenStreetMap). Sin API key.
import { logger } from '../logger';
import { fetchStaticMapFromTiles } from './tileStaticMap';

export async function fetchStaticMap(
    lat: number,
    lon: number,
    zoom = 14,
    width = 600,
    height = 300,
    resolution: 'high' | 'medium' | 'low' = 'high'
): Promise<Buffer> {
    const adjustedWidth = resolution === 'low' ? Math.floor(width * 0.6) : resolution === 'medium' ? Math.floor(width * 0.8) : width;
    const adjustedHeight = resolution === 'low' ? Math.floor(height * 0.6) : resolution === 'medium' ? Math.floor(height * 0.8) : height;
    return fetchStaticMapFromTiles(lat, lon, zoom, adjustedWidth, adjustedHeight, []);
}

/**
 * Genera mapa estático con ruta GPS (polyline) y marcadores de eventos.
 */
export async function generateRouteMap(
    gpsPoints: Array<{ lat: number; lon: number }>,
    events?: Array<{ lat: number; lon: number; type?: string }>,
    width = 800,
    height = 400
): Promise<Buffer | null> {
    try {
        if (gpsPoints.length === 0) return null;

        const lats = gpsPoints.map((p) => p.lat);
        const lons = gpsPoints.map((p) => p.lon);
        const centerLat = (Math.max(...lats) + Math.min(...lats)) / 2;
        const centerLon = (Math.max(...lons) + Math.min(...lons)) / 2;

        const latDiff = Math.max(...lats) - Math.min(...lats);
        const lonDiff = Math.max(...lons) - Math.min(...lons);
        const maxDiff = Math.max(latDiff, lonDiff);

        let zoom = 14;
        if (maxDiff > 0.1) zoom = 10;
        else if (maxDiff > 0.05) zoom = 11;
        else if (maxDiff > 0.02) zoom = 12;
        else if (maxDiff > 0.01) zoom = 13;

        const markers = (events || []).slice(0, 20).map((e) => ({ lat: e.lat, lon: e.lon }));

        // ✅ CORRECCIÓN: Pasar gpsPoints como polyline para dibujar la línea de ruta
        // Samplear puntos si hay demasiados (SVG polyline con >2000 puntos puede ser lento)
        const maxPolylinePoints = 500;
        let polylinePoints: Array<{ lat: number; lon: number }>;
        if (gpsPoints.length > maxPolylinePoints) {
            const step = Math.ceil(gpsPoints.length / maxPolylinePoints);
            polylinePoints = gpsPoints.filter((_, i) => i % step === 0);
            // Asegurar que el último punto está incluido
            if (polylinePoints[polylinePoints.length - 1] !== gpsPoints[gpsPoints.length - 1]) {
                polylinePoints.push(gpsPoints[gpsPoints.length - 1]);
            }
        } else {
            polylinePoints = gpsPoints;
        }

        return await fetchStaticMapFromTiles(centerLat, centerLon, zoom, width, height, markers, polylinePoints);
    } catch (error: unknown) {
        logger.warn('generateRouteMap falló', { error: error instanceof Error ? error.message : error });
        return null;
    }
}

/** Puntos con lat y lng (o lon) para mapa estático; label opcional (ej. número de eventos) */
export interface StaticMapPoint {
    lat: number;
    lng?: number;
    lon?: number;
    label?: number | string;
}

/**
 * Genera mapa estático con centro, zoom y marcadores (PDF: Velocidad, Puntos Críticos).
 */
export async function fetchStaticMapWithMarkers(
    centerLat: number,
    centerLon: number,
    zoom: number,
    width: number,
    height: number,
    points: StaticMapPoint[] = []
): Promise<Buffer> {
    return fetchStaticMapFromTiles(centerLat, centerLon, zoom, width, height, points);
}
