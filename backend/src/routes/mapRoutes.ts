import { Router } from 'express';
import fs from 'fs';
import path from 'path';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore node-fetch types
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { PuppeteerMapService } from '../services/puppeteerMapService';
import { logger } from '../utils/logger';
import { fetchStaticMap, fetchStaticMapWithMarkers, generateRouteMap } from '../utils/report/staticMap';

const DEBUG_LOG_PATH = path.join(process.cwd().endsWith('backend') ? path.dirname(process.cwd()) : process.cwd(), '.cursor', 'debug.log');
function debugLog(payload: Record<string, unknown>) {
    try {
        fs.appendFileSync(DEBUG_LOG_PATH, JSON.stringify({ ...payload, timestamp: Date.now() }) + '\n');
    } catch (e) {
        logger.debug('Debug log no escrito (no crítico)', { path: DEBUG_LOG_PATH, error: (e as Error).message });
    }
}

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
router.get('/static-image', authenticate, requireOrg, async (req, res) => {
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
        if (isNaN(lat) || isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
            return res.status(400).json({ error: 'Parámetros lat y lon requeridos y válidos' });
        }
        const imageBuffer = markers.length > 0
            ? await fetchStaticMapWithMarkers(lat, lon, zoom, width, height, markers)
            : await fetchStaticMap(lat, lon, zoom, width, height);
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
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        // #region agent log
        debugLog({ location: 'mapRoutes.ts:static-image:catch', message: 'static-image catch', data: { error: message }, sessionId: 'debug-session', runId: 'map-debug', hypothesisId: 'C' });
        // #endregion
        logger.error('Error generando mapa estático (static-image)', { error: message });
        res.status(500).json({ error: 'Error generando mapa estático', message: 'Error interno del servidor' });
    }
});

/**
 * POST /api/map/static-route
 * Genera una imagen estática de mapa con ruta
 */
router.post('/static-route', authenticate, requireOrg, async (req, res) => {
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
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        const stack = error instanceof Error ? error.stack : undefined;
        logger.error('Error generando mapa estático', { error: message, stack });
        res.status(500).json({
            error: 'Error generando mapa estático',
            message: 'Error interno del servidor'
        });
    }
});

/**
 * POST /api/map/render-route
 * Genera una imagen de mapa con ruta usando Puppeteer (navegador headless)
 */
router.post('/render-route', authenticate, requireOrg, async (req, res) => {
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
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        const stack = error instanceof Error ? error.stack : undefined;
        logger.error('Error generando mapa con Puppeteer', { error: message, stack });
        res.status(500).json({
            error: 'Error generando mapa con Puppeteer',
            message: 'Error interno del servidor'
        });
    }
});

export default router;

