// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore falta tipos en tiempo de compilación
import fetch from 'node-fetch';

const MAP_BASE = 'https://staticmap.openstreetmap.de/staticmap.php';

export async function fetchStaticMap(
    lat: number,
    lon: number,
    zoom = 14,
    width = 600,
    height = 300
): Promise<Buffer> {
    const url = `${MAP_BASE}?center=${lat},${lon}&zoom=${zoom}&size=${width}x${height}&markers=${lat},${lon},red`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Error obteniendo mapa estático ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
}

/**
 * Genera mapa estático con ruta GPS y marcadores de eventos
 */
export async function generateRouteMap(
    gpsPoints: Array<{ lat: number; lon: number }>,
    events?: Array<{ lat: number; lon: number; type?: string }>,
    width = 800,
    height = 400
): Promise<Buffer | null> {
    try {
        if (gpsPoints.length === 0) {
            return null;
        }

        // Calcular centro y bounds
        const lats = gpsPoints.map(p => p.lat);
        const lons = gpsPoints.map(p => p.lon);
        const centerLat = (Math.max(...lats) + Math.min(...lats)) / 2;
        const centerLon = (Math.max(...lons) + Math.min(...lons)) / 2;

        // Calcular zoom apropiado basado en el área cubierta
        const latDiff = Math.max(...lats) - Math.min(...lats);
        const lonDiff = Math.max(...lons) - Math.min(...lons);
        const maxDiff = Math.max(latDiff, lonDiff);
        
        let zoom = 14;
        if (maxDiff > 0.1) zoom = 10;
        else if (maxDiff > 0.05) zoom = 11;
        else if (maxDiff > 0.02) zoom = 12;
        else if (maxDiff > 0.01) zoom = 13;

        // Construir URL con múltiples marcadores
        // Formato: markers=lat1,lon1,color1|lat2,lon2,color2
        let markers = '';
        
        // Añadir marcadores de eventos críticos (máximo 20 para no exceder límites de URL)
        if (events && events.length > 0) {
            const criticalEvents = events.slice(0, 20);
            const eventMarkers = criticalEvents.map(e => `${e.lat},${e.lon},red`).join('|');
            if (eventMarkers) {
                markers = `&markers=${eventMarkers}`;
            }
        }

        // Si no hay eventos, usar marcador del centro
        if (!markers) {
            markers = `&markers=${centerLat},${centerLon},blue`;
        }

        const url = `${MAP_BASE}?center=${centerLat},${centerLon}&zoom=${zoom}&size=${width}x${height}${markers}`;
        const res = await fetch(url);
        
        if (!res.ok) {
            // Fallback a mapa simple si falla
            return await fetchStaticMap(centerLat, centerLon, zoom, width, height);
        }

        return Buffer.from(await res.arrayBuffer());
    } catch (error) {
        // Fallback a mapa simple en caso de error
        if (gpsPoints.length > 0) {
            const centerLat = gpsPoints[Math.floor(gpsPoints.length / 2)].lat;
            const centerLon = gpsPoints[Math.floor(gpsPoints.length / 2)].lon;
            return await fetchStaticMap(centerLat, centerLon, 14, width, height);
        }
        return null;
    }
}
