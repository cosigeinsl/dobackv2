import fs from 'fs';
import path from 'path';
import { Router } from 'express';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore node-fetch types
import fetch from 'node-fetch';
import { authenticate } from '../middleware/auth';

const DEBUG_LOG_PATH = path.join(process.cwd().endsWith('backend') ? path.dirname(process.cwd()) : process.cwd(), '.cursor', 'debug.log');
function debugLog(payload: Record<string, unknown>) {
    try { fs.appendFileSync(DEBUG_LOG_PATH, JSON.stringify({ ...payload, timestamp: Date.now() }) + '\n'); } catch (_) {}
}
import { logger } from '../utils/logger';
import { PuppeteerMapService } from '../services/puppeteerMapService';
import { fetchStaticMap, fetchStaticMapWithMarkers, generateRouteMap } from '../utils/report/staticMap';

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
 * GET /api/map/static-image
 * Genera imagen estática de mapa (centro + zoom + opcionalmente marcadores).
 * Usado por PDF de Velocidad y Puntos Críticos cuando html2canvas falla.
 */
router.get('/static-image', authenticate, async (req, res) => {
    try {
        const lat = parseFloat(req.query.lat as string);
        const lon = parseFloat(req.query.lon as string);
        const zoom = parseInt(req.query.zoom as string, 10) || 13;
        const width = parseInt(req.query.width as string, 10) || 800;
        const height = parseInt(req.query.height as string, 10) || 500;
        let markers: Array<{ lat: number; lng: number; label?: number | string }> = [];
        if (typeof req.query.markers === 'string' && req.query.markers) {
            try {
                markers = JSON.parse(req.query.markers) as Array<{ lat: number; lng: number; label?: number | string }>;
            } catch {
                // ignorar JSON inválido
            }
        }
        // #region agent log
        fetch('http://127.0.0.1:7242/ingest/e7169320-2f0f-4413-89c6-b60dbd32ca52',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'mapRoutes.ts:static-image:entry',message:'GET static-image',data:{lat,lon,zoom,width,height,markersLen:markers.length,isNaNLat:isNaN(lat),isNaNLon:isNaN(lon)},timestamp:Date.now(),sessionId:'debug-session',runId:'map-debug',hypothesisId:'C,D'})}).catch(()=>{});
        // #endregion
        if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
            return res.status(400).json({ error: 'Parámetros lat y lon requeridos y válidos' });
        }
        const imageBuffer = markers.length > 0
            ? await fetchStaticMapWithMarkers(lat, lon, zoom, width, height, markers)
            : await fetchStaticMap(lat, lon, zoom, width, height);
        // #region agent log
        fetch('http://127.0.0.1:7242/ingest/e7169320-2f0f-4413-89c6-b60dbd32ca52',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({location:'mapRoutes.ts:static-image:afterFetch',message:'after fetchStaticMap',data:{bufferLen:Buffer.isBuffer(imageBuffer)?imageBuffer.length:0,isBuffer:Buffer.isBuffer(imageBuffer)},timestamp:Date.now(),sessionId:'debug-session',runId:'map-debug',hypothesisId:'C'})}).catch(()=>{});
        // #endregion
        if (!Buffer.isBuffer(imageBuffer) || imageBuffer.length === 0) {
            logger.error('Mapa estatico: buffer invalido o vacio', {
                isBuffer: Buffer.isBuffer(imageBuffer),
                length: imageBuffer?.length
            });
            return res.status(500).json({
                error: 'Error generando mapa estático',
                message: 'El servidor no pudo generar una imagen válida'
            });
        }
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Content-Length', imageBuffer.length.toString());
        res.send(imageBuffer);
    } catch (error: any) {
        // #region agent log
        debugLog({ location: 'mapRoutes.ts:static-image:catch', message: 'static-image catch', data: { error: error?.message || String(error) }, sessionId: 'debug-session', runId: 'map-debug', hypothesisId: 'C' });
        // #endregion
        logger.error('Error generando mapa estático (static-image)', { error: error?.message || error });
        res.status(500).json({ error: 'Error generando mapa estático', message: error?.message || String(error) });
    }
});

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

        logger.info('Generando mapa estático con ruta (tiles gratuitos)', {
            routePoints: routePoints.length,
            events: events.length,
            width,
            height
        });

        const gpsPoints = routePoints.map((p) => ({ lat: p.lat, lon: p.lng }));
        const eventPoints = events.map((e) => ({ lat: e.lat, lon: e.lng, type: e.type }));
        const imageBuffer = await generateRouteMap(gpsPoints, eventPoints, width, height);

        if (!imageBuffer) {
            return res.status(500).json({
                error: 'Error generando mapa estático',
                message: 'No se pudo generar la imagen'
            });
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

