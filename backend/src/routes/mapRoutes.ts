import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { logger } from '../utils/logger';
import { buildStaticMapUrl, fetchMapboxStatic } from '../utils/report/mapbox';
import { PuppeteerMapService } from '../services/puppeteerMapService';
import fetch from 'node-fetch';

const router = Router();

interface RoutePoint {
    lat: number;
    lng: number;
}

interface EventPoint {
    lat: number;
    lng: number;
    type?: string;
    severity?: string;
}

interface StaticRouteRequest {
    routePoints: RoutePoint[];
    events?: EventPoint[];
    width?: number;
    height?: number;
    zoom?: number;
    startPoint?: RoutePoint;
    endPoint?: RoutePoint;
}

/**
 * Genera una imagen estática de mapa con ruta usando OpenStreetMap Static API
 * Soporta dibujar polilíneas y marcadores
 */
async function generateOSMStaticMap(
    routePoints: RoutePoint[],
    events: EventPoint[] = [],
    width: number = 1200,
    height: number = 800,
    startPoint?: RoutePoint,
    endPoint?: RoutePoint
): Promise<Buffer> {
    try {
        // Calcular bounds
        const lats = routePoints.map(p => p.lat);
        const lngs = routePoints.map(p => p.lng);
        const minLat = Math.min(...lats);
        const maxLat = Math.max(...lats);
        const minLng = Math.min(...lngs);
        const maxLng = Math.max(...lngs);

        // Calcular centro y zoom aproximado
        const centerLat = (minLat + maxLat) / 2;
        const centerLng = (minLng + maxLng) / 2;
        
        // Calcular zoom basado en el área
        const latDiff = maxLat - minLat;
        const lngDiff = maxLng - minLng;
        const maxDiff = Math.max(latDiff, lngDiff);
        let zoom = 13;
        if (maxDiff > 0.1) zoom = 11;
        else if (maxDiff > 0.05) zoom = 12;
        else if (maxDiff > 0.02) zoom = 13;
        else if (maxDiff > 0.01) zoom = 14;
        else zoom = 15;

        // Construir URL de OpenStreetMap Static API
        // Formato: polyline(color,weight,points) + markers
        const points = routePoints.map(p => `${p.lat},${p.lng}`).join(',');
        const polyline = `color:0x0066cc|weight:4|${points}`;
        
        let markers = '';
        if (startPoint) {
            markers += `${startPoint.lat},${startPoint.lng},green|`;
        }
        if (endPoint) {
            markers += `${endPoint.lat},${endPoint.lng},red|`;
        }
        
        // Añadir marcadores de eventos
        events.forEach(event => {
            if (event.lat && event.lng) {
                const color = event.severity === 'grave' ? 'red' : 
                            event.severity === 'moderada' ? 'orange' : 'yellow';
                markers += `${event.lat},${event.lng},${color}|`;
            }
        });

        // OpenStreetMap Static Map API
        const baseUrl = 'https://staticmap.openstreetmap.de/staticmap.php';
        const params = new URLSearchParams({
            center: `${centerLat},${centerLng}`,
            zoom: zoom.toString(),
            size: `${width}x${height}`,
            polyline: polyline
        });

        if (markers) {
            params.append('markers', markers.slice(0, -1)); // Remover último |
        }

        const url = `${baseUrl}?${params.toString()}`;
        logger.info('Generando mapa estático OSM', { url: url.substring(0, 200) });

        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`OpenStreetMap Static API error: ${response.status}`);
        }

        return Buffer.from(await response.arrayBuffer());
    } catch (error: any) {
        logger.error('Error generando mapa estático OSM', { error: error?.message || error });
        throw error;
    }
}

/**
 * Genera una imagen estática de mapa con ruta usando Mapbox Static API
 */
async function generateMapboxStaticMap(
    routePoints: RoutePoint[],
    events: EventPoint[] = [],
    width: number = 1200,
    height: number = 800,
    startPoint?: RoutePoint,
    endPoint?: RoutePoint
): Promise<Buffer> {
    try {
        // Calcular bounds
        const lats = routePoints.map(p => p.lat);
        const lngs = routePoints.map(p => p.lng);
        const minLat = Math.min(...lats);
        const maxLat = Math.max(...lats);
        const minLng = Math.min(...lngs);
        const maxLng = Math.max(...lngs);

        // Calcular centro y zoom
        const centerLat = (minLat + maxLat) / 2;
        const centerLng = (minLng + maxLng) / 2;
        
        const latDiff = maxLat - minLat;
        const lngDiff = maxLng - minLng;
        const maxDiff = Math.max(latDiff, lngDiff);
        let zoom = 13;
        if (maxDiff > 0.1) zoom = 11;
        else if (maxDiff > 0.05) zoom = 12;
        else if (maxDiff > 0.02) zoom = 13;
        else if (maxDiff > 0.01) zoom = 14;
        else zoom = 15;

        // Construir polyline para Mapbox (formato: [lng,lat])
        const polylinePoints = routePoints.map(p => `${p.lng},${p.lat}`).join(';');
        const polyline = `path-4+0066cc-0.8(${polylinePoints})`;

        // Construir marcadores
        const markers: string[] = [];
        if (startPoint) {
            markers.push(`pin-l-start+00ff00(${startPoint.lng},${startPoint.lat})`);
        }
        if (endPoint) {
            markers.push(`pin-l-end+ff0000(${endPoint.lng},${endPoint.lat})`);
        }
        events.forEach(event => {
            if (event.lat && event.lng) {
                const color = event.severity === 'grave' ? 'ff0000' : 
                            event.severity === 'moderada' ? 'ff8800' : 'ffff00';
                markers.push(`pin-s+${color}(${event.lng},${event.lat})`);
            }
        });

        // Construir URL de Mapbox Static API
        const overlays = [polyline, ...markers].join(',');
        const url = `https://api.mapbox.com/styles/v1/mapbox/streets-v12/static/${overlays}/${centerLng},${centerLat},${zoom},0/${width}x${height}?access_token=${process.env.MAPBOX_TOKEN}`;

        logger.info('Generando mapa estático Mapbox', { hasToken: !!process.env.MAPBOX_TOKEN });

        const response = await fetch(url);
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Mapbox Static API error: ${response.status} - ${errorText}`);
        }

        return Buffer.from(await response.arrayBuffer());
    } catch (error: any) {
        logger.error('Error generando mapa estático Mapbox', { error: error?.message || error });
        throw error;
    }
}

/**
 * POST /api/map/static-route
 * Genera una imagen estática de mapa con ruta
 */
router.post('/static-route', authenticate, async (req, res) => {
    try {
        const {
            routePoints,
            events = [],
            width = 1200,
            height = 800,
            zoom,
            startPoint,
            endPoint
        }: StaticRouteRequest = req.body;

        // Validar datos
        if (!routePoints || !Array.isArray(routePoints) || routePoints.length < 2) {
            return res.status(400).json({
                error: 'routePoints debe ser un array con al menos 2 puntos'
            });
        }

        // Validar coordenadas
        for (const point of routePoints) {
            if (typeof point.lat !== 'number' || typeof point.lng !== 'number' ||
                point.lat < -90 || point.lat > 90 ||
                point.lng < -180 || point.lng > 180) {
                return res.status(400).json({
                    error: 'Coordenadas inválidas en routePoints'
                });
            }
        }

        logger.info('Generando mapa estático con ruta', {
            routePoints: routePoints.length,
            events: events.length,
            width,
            height
        });

        let imageBuffer: Buffer;

        // Intentar Mapbox primero si hay token
        if (process.env.MAPBOX_TOKEN) {
            try {
                imageBuffer = await generateMapboxStaticMap(
                    routePoints,
                    events,
                    width,
                    height,
                    startPoint,
                    endPoint
                );
                logger.info('✅ Mapa generado con Mapbox');
            } catch (error: any) {
                logger.warn('Mapbox falló, usando OpenStreetMap', { error: error?.message });
                // Fallback a OpenStreetMap
                imageBuffer = await generateOSMStaticMap(
                    routePoints,
                    events,
                    width,
                    height,
                    startPoint,
                    endPoint
                );
                logger.info('✅ Mapa generado con OpenStreetMap');
            }
        } else {
            // Usar OpenStreetMap directamente
            imageBuffer = await generateOSMStaticMap(
                routePoints,
                events,
                width,
                height,
                startPoint,
                endPoint
            );
            logger.info('✅ Mapa generado con OpenStreetMap');
        }

        // Enviar imagen
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Content-Length', imageBuffer.length.toString());
        res.send(imageBuffer);
    } catch (error: any) {
        logger.error('Error generando mapa estático', {
            error: error?.message || error,
            stack: error?.stack
        });
        res.status(500).json({
            error: 'Error generando mapa estático',
            message: error?.message || String(error)
        });
    }
});

/**
 * POST /api/map/render-route
 * Genera una imagen de mapa con ruta usando Puppeteer (navegador headless)
 */
router.post('/render-route', authenticate, async (req, res) => {
    try {
        const {
            routePoints,
            events = [],
            width = 1200,
            height = 800
        }: StaticRouteRequest = req.body;

        // Validar datos
        if (!routePoints || !Array.isArray(routePoints) || routePoints.length < 2) {
            return res.status(400).json({
                error: 'routePoints debe ser un array con al menos 2 puntos'
            });
        }

        logger.info('Generando mapa con Puppeteer', {
            routePoints: routePoints.length,
            events: events.length,
            width,
            height
        });

        const imageBuffer = await PuppeteerMapService.generateMapImage(
            routePoints,
            events,
            width,
            height
        );

        if (!imageBuffer) {
            return res.status(500).json({
                error: 'No se pudo generar la imagen del mapa con Puppeteer'
            });
        }

        // Enviar imagen
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Content-Length', imageBuffer.length.toString());
        res.send(imageBuffer);
    } catch (error: any) {
        logger.error('Error generando mapa con Puppeteer', {
            error: error?.message || error,
            stack: error?.stack
        });
        res.status(500).json({
            error: 'Error generando mapa con Puppeteer',
            message: error?.message || String(error)
        });
    }
});

export default router;

