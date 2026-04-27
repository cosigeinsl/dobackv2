/**
 * PDF Engine — Tile Composer
 *
 * Genera mapas estáticos componiendo tiles de CARTO (OpenStreetMap) con sharp.
 * A diferencia del tileStaticMap.ts original, este módulo:
 *   1. Dibuja polylines de ruta (SVG path) sobre el mapa
 *   2. Soporta rutas duales con colores diferentes (comparador)
 *   3. Dibuja marcadores diferenciados por tipo (inicio, fin, eventos por severidad)
 *   4. Calcula bounds y zoom automáticamente
 *   5. Devuelve SIEMPRE un Buffer (fallback si fallan tiles)
 *
 * Atribución: © OpenStreetMap, © CARTO.
 */

import sharp from 'sharp';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore falta tipos
import fetch from 'node-fetch';
import { logger } from '../../utils/logger';
import type { GPSPoint, Severity } from '../types';
import { MAP_COLORS } from '../branding';

// ────────────────────────────────────────
// Constants
// ────────────────────────────────────────

const TILE_SIZE = 256;
const CARTO_SUBDOMAINS = ['a', 'b', 'c', 'd'];
const MAX_POLYLINE_POINTS = 500;   // Douglas-Peucker to this max for SVG performance
const DEFAULT_WIDTH = 800;
const DEFAULT_HEIGHT = 400;
const TILE_TIMEOUT_MS = 8000;
const BOUNDS_PADDING = 0.15;       // 15% padding around route bounds

// ────────────────────────────────────────
// Web Mercator projection
// ────────────────────────────────────────

function lonToPixel(lon: number, zoom: number): number {
    const n = Math.pow(2, zoom);
    return ((lon + 180) / 360) * n * TILE_SIZE;
}

function latToPixel(lat: number, zoom: number): number {
    const latRad = (lat * Math.PI) / 180;
    const n = Math.pow(2, zoom);
    return ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n * TILE_SIZE;
}

function lonToTileX(lon: number, zoom: number): number {
    return ((lon + 180) / 360) * Math.pow(2, zoom);
}

function latToTileY(lat: number, zoom: number): number {
    const latRad = (lat * Math.PI) / 180;
    return ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * Math.pow(2, zoom);
}

function getTileUrl(z: number, x: number, y: number): string {
    const sub = CARTO_SUBDOMAINS[(Math.abs(x) + Math.abs(y)) % CARTO_SUBDOMAINS.length];
    return `https://${sub}.basemaps.cartocdn.com/rastertiles/light_all/${z}/${Math.floor(x)}/${Math.floor(y)}.png`;
}

// ────────────────────────────────────────
// Bounds & zoom calculation
// ────────────────────────────────────────

export interface MapBounds {
    minLat: number;
    maxLat: number;
    minLon: number;
    maxLon: number;
    centerLat: number;
    centerLon: number;
}

function calculateBounds(points: GPSPoint[]): MapBounds {
    const lats = points.map(p => p.lat);
    const lons = points.map(p => p.lon);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    return {
        minLat,
        maxLat,
        minLon,
        maxLon,
        centerLat: (minLat + maxLat) / 2,
        centerLon: (minLon + maxLon) / 2,
    };
}

/**
 * Calculate optimal zoom level to fit bounds in the given pixel dimensions.
 */
function calculateZoom(bounds: MapBounds, width: number, height: number): number {
    const latDiff = bounds.maxLat - bounds.minLat;
    const lonDiff = bounds.maxLon - bounds.minLon;

    // Add padding
    const paddedLatDiff = latDiff * (1 + BOUNDS_PADDING * 2);
    const paddedLonDiff = lonDiff * (1 + BOUNDS_PADDING * 2);

    // Find zoom that fits both lat and lon
    for (let z = 18; z >= 1; z--) {
        const latPixels = Math.abs(latToPixel(bounds.centerLat - paddedLatDiff / 2, z) - latToPixel(bounds.centerLat + paddedLatDiff / 2, z));
        const lonPixels = Math.abs(lonToPixel(bounds.centerLon - paddedLonDiff / 2, z) - lonToPixel(bounds.centerLon + paddedLonDiff / 2, z));

        if (latPixels <= height && lonPixels <= width) {
            return z;
        }
    }
    return 1;
}

// ────────────────────────────────────────
// Douglas-Peucker simplification
// ────────────────────────────────────────

function perpendicularDistance(point: GPSPoint, lineStart: GPSPoint, lineEnd: GPSPoint): number {
    const dx = lineEnd.lon - lineStart.lon;
    const dy = lineEnd.lat - lineStart.lat;
    const norm = Math.sqrt(dx * dx + dy * dy);
    if (norm === 0) return Math.sqrt((point.lon - lineStart.lon) ** 2 + (point.lat - lineStart.lat) ** 2);
    return Math.abs(dy * point.lon - dx * point.lat + lineEnd.lon * lineStart.lat - lineEnd.lat * lineStart.lon) / norm;
}

function douglasPeucker(points: GPSPoint[], epsilon: number): GPSPoint[] {
    if (points.length <= 2) return points;

    let maxDist = 0;
    let maxIdx = 0;
    const end = points.length - 1;

    for (let i = 1; i < end; i++) {
        const d = perpendicularDistance(points[i], points[0], points[end]);
        if (d > maxDist) {
            maxDist = d;
            maxIdx = i;
        }
    }

    if (maxDist > epsilon) {
        const left = douglasPeucker(points.slice(0, maxIdx + 1), epsilon);
        const right = douglasPeucker(points.slice(maxIdx), epsilon);
        return [...left.slice(0, -1), ...right];
    }

    return [points[0], points[end]];
}

/**
 * Simplify GPS points to at most `maxPoints` using Douglas-Peucker.
 */
function simplifyRoute(points: GPSPoint[], maxPoints: number): GPSPoint[] {
    if (points.length <= maxPoints) return points;

    // Binary search for the right epsilon
    let lo = 0;
    let hi = 1; // Start with 1 degree
    let result = points;

    for (let iter = 0; iter < 20; iter++) {
        const mid = (lo + hi) / 2;
        const simplified = douglasPeucker(points, mid);
        result = simplified;

        if (simplified.length > maxPoints) {
            lo = mid;
        } else if (simplified.length < maxPoints * 0.7) {
            hi = mid;
        } else {
            break;
        }
    }

    return result;
}

// ────────────────────────────────────────
// SVG generation helpers
// ────────────────────────────────────────

function escapeXml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

interface PixelPoint {
    x: number;
    y: number;
}

function gpsToPixel(point: GPSPoint, zoom: number, offsetX: number, offsetY: number): PixelPoint {
    return {
        x: lonToPixel(point.lon, zoom) - offsetX,
        y: latToPixel(point.lat, zoom) - offsetY,
    };
}

/**
 * Generate SVG polyline path for a route.
 */
function generatePolylineSVG(
    points: GPSPoint[],
    zoom: number,
    offsetX: number,
    offsetY: number,
    color: string,
    strokeWidth: number,
    width: number,
    height: number
): string {
    if (points.length < 2) return '';

    const pixels = points.map(p => gpsToPixel(p, zoom, offsetX, offsetY));

    // Build SVG path
    const pathData = pixels
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
        .join(' ');

    return `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <path d="${pathData}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>
</svg>`;
}

/**
 * Generate SVG for event markers.
 */
function generateMarkersSVG(
    markers: Array<{ lat: number; lon: number; color: string; radius: number; label?: string }>,
    zoom: number,
    offsetX: number,
    offsetY: number,
    width: number,
    height: number
): string {
    if (markers.length === 0) return '';

    const circles = markers.map(m => {
        const px = lonToPixel(m.lon, zoom) - offsetX;
        const py = latToPixel(m.lat, zoom) - offsetY;

        // Skip markers outside viewport
        if (px < -m.radius || py < -m.radius || px > width + m.radius || py > height + m.radius) {
            return '';
        }

        const label = m.label
            ? `<text x="${px.toFixed(1)}" y="${(py + 1).toFixed(1)}" text-anchor="middle" dominant-baseline="central" fill="white" font-size="${m.radius <= 6 ? 6 : 9}" font-weight="bold" font-family="Arial,sans-serif">${escapeXml(m.label)}</text>`
            : '';

        return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${m.radius}" fill="${m.color}" stroke="white" stroke-width="1.5"/>${label}`;
    }).filter(Boolean).join('\n  ');

    return `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  ${circles}
</svg>`;
}

// ────────────────────────────────────────
// Tile fetching
// ────────────────────────────────────────

async function fetchTile(z: number, x: number, y: number): Promise<Buffer | null> {
    try {
        const url = getTileUrl(z, x, y);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), TILE_TIMEOUT_MS);

        const res = await fetch(url, {
            headers: { 'User-Agent': 'DobackSoft-PDFEngine/2.0 (static-map)' },
            signal: controller.signal,
        });
        clearTimeout(timeout);

        if (!res.ok) return null;

        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length === 0) return null;

        // Validate tile dimensions
        try {
            const meta = await sharp(buf).metadata();
            if (meta.width !== TILE_SIZE || meta.height !== TILE_SIZE) return null;
        } catch {
            return null;
        }

        return buf;
    } catch (err) {
        if ((err as Error).name !== 'AbortError') {
            logger.debug('Tile fetch failed', { z, x, y, err: (err as Error).message });
        }
        return null;
    }
}

async function composeTiles(
    centerLat: number,
    centerLon: number,
    zoom: number,
    width: number,
    height: number
): Promise<{ buffer: Buffer; offsetX: number; offsetY: number }> {
    const z = Math.min(19, Math.max(0, Math.floor(zoom)));
    const w = Math.min(1600, Math.max(1, Math.floor(width)));
    const h = Math.min(1200, Math.max(1, Math.floor(height)));

    const centerPxX = lonToPixel(centerLon, z);
    const centerPxY = latToPixel(centerLat, z);
    const left = centerPxX - w / 2;
    const top = centerPxY - h / 2;

    const tileXMin = Math.floor(left / TILE_SIZE);
    const tileXMax = Math.floor((left + w - 1) / TILE_SIZE);
    const tileYMin = Math.floor(top / TILE_SIZE);
    const tileYMax = Math.floor((top + h - 1) / TILE_SIZE);

    // Fetch all tiles in parallel
    const tilePromises: Promise<{ buffer: Buffer; left: number; top: number } | null>[] = [];
    for (let ty = tileYMin; ty <= tileYMax; ty++) {
        for (let tx = tileXMin; tx <= tileXMax; tx++) {
            const tileLeft = (tx - tileXMin) * TILE_SIZE;
            const tileTop = (ty - tileYMin) * TILE_SIZE;
            tilePromises.push(
                fetchTile(z, tx, ty).then(buf =>
                    buf ? { buffer: buf, left: tileLeft, top: tileTop } : null
                )
            );
        }
    }

    const tileResults = (await Promise.all(tilePromises)).filter(Boolean) as Array<{ buffer: Buffer; left: number; top: number }>;

    if (tileResults.length === 0) {
        throw new Error('No se pudieron cargar tiles del mapa');
    }

    const gridWidth = (tileXMax - tileXMin + 1) * TILE_SIZE;
    const gridHeight = (tileYMax - tileYMin + 1) * TILE_SIZE;

    // Compose tiles onto grid
    const composites: sharp.OverlayOptions[] = tileResults.map(t => ({
        input: t.buffer,
        left: t.left,
        top: t.top,
    }));

    const baseWithTiles = await sharp({
        create: {
            width: gridWidth,
            height: gridHeight,
            channels: 4,
            background: { r: 240, g: 238, b: 235, alpha: 1 },
        },
    })
        .composite(composites)
        .png()
        .toBuffer();

    // Extract viewport from grid
    const extractLeft = Math.max(0, Math.floor(left - tileXMin * TILE_SIZE));
    const extractTop = Math.max(0, Math.floor(top - tileYMin * TILE_SIZE));
    const extractWidth = Math.min(w, gridWidth - extractLeft);
    const extractHeight = Math.min(h, gridHeight - extractTop);

    const viewport = await sharp(baseWithTiles)
        .extract({ left: extractLeft, top: extractTop, width: extractWidth, height: extractHeight })
        .png()
        .toBuffer();

    return {
        buffer: viewport,
        offsetX: left,
        offsetY: top,
    };
}

// ────────────────────────────────────────
// Placeholder fallback
// ────────────────────────────────────────

async function generatePlaceholder(width: number, height: number, message: string): Promise<Buffer> {
    const svg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <rect width="${width}" height="${height}" fill="#f1f5f9"/>
  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" fill="none" stroke="#cbd5e1" stroke-width="1" stroke-dasharray="6,3"/>
  <text x="${width / 2}" y="${height / 2 - 10}" text-anchor="middle" fill="#94a3b8" font-size="14" font-family="Arial,sans-serif">${escapeXml(message)}</text>
  <text x="${width / 2}" y="${height / 2 + 10}" text-anchor="middle" fill="#cbd5e1" font-size="10" font-family="Arial,sans-serif">Mapa no disponible</text>
</svg>`;

    return sharp(Buffer.from(svg)).png().toBuffer();
}

// ────────────────────────────────────────
// Public API
// ────────────────────────────────────────

export interface RouteMapOptions {
    gpsPoints: GPSPoint[];
    events?: Array<{ lat: number; lon: number; severity: Severity; type?: string }>;
    width?: number;
    height?: number;
    showStartEndMarkers?: boolean;
    routeColor?: string;
    routeWidth?: number;
}

export interface DualRouteMapOptions {
    routeA: { points: GPSPoint[]; label: string };
    routeB: { points: GPSPoint[]; label: string };
    events?: Array<{ lat: number; lon: number; session: 'A' | 'B'; severity: Severity }>;
    width?: number;
    height?: number;
}

/**
 * Generate a static map with route polyline and event markers.
 * ALWAYS returns a Buffer (fallback placeholder on failure).
 */
export async function generateRouteMapImage(options: RouteMapOptions): Promise<Buffer> {
    const width = options.width ?? DEFAULT_WIDTH;
    const height = options.height ?? DEFAULT_HEIGHT;

    try {
        const points = options.gpsPoints.filter(p =>
            typeof p.lat === 'number' && typeof p.lon === 'number' &&
            !isNaN(p.lat) && !isNaN(p.lon) &&
            p.lat >= -90 && p.lat <= 90 &&
            p.lon >= -180 && p.lon <= 180
        );

        if (points.length === 0) {
            return generatePlaceholder(width, height, 'Sin datos GPS');
        }

        // Calculate bounds and zoom
        const bounds = calculateBounds(points);
        const zoom = points.length === 1
            ? 14
            : calculateZoom(bounds, width, height);

        // Compose tile base
        const { buffer: tileBase, offsetX, offsetY } = await composeTiles(
            bounds.centerLat, bounds.centerLon, zoom, width, height
        );

        // Simplify route for SVG polyline
        const simplified = simplifyRoute(points, MAX_POLYLINE_POINTS);
        const color = options.routeColor ?? MAP_COLORS.routeDefault;
        const strokeWidth = options.routeWidth ?? 3;

        const polylineSvg = generatePolylineSVG(
            simplified, zoom, offsetX, offsetY, color, strokeWidth, width, height
        );

        // Build markers
        const markers: Array<{ lat: number; lon: number; color: string; radius: number; label?: string }> = [];

        // Start/end markers
        if (options.showStartEndMarkers !== false && points.length >= 2) {
            markers.push({
                lat: points[0].lat, lon: points[0].lon,
                color: MAP_COLORS.startMarker, radius: 8, label: 'I',
            });
            markers.push({
                lat: points[points.length - 1].lat, lon: points[points.length - 1].lon,
                color: MAP_COLORS.endMarker, radius: 8, label: 'F',
            });
        }

        // Event markers
        if (options.events) {
            for (const ev of options.events.slice(0, 100)) {
                const sevColor = ev.severity === 'GRAVE'
                    ? MAP_COLORS.eventGrave
                    : ev.severity === 'MODERADA'
                        ? MAP_COLORS.eventModerada
                        : MAP_COLORS.eventLeve;
                markers.push({
                    lat: ev.lat, lon: ev.lon,
                    color: sevColor, radius: 5,
                });
            }
        }

        const markersSvg = generateMarkersSVG(markers, zoom, offsetX, offsetY, width, height);

        // Composite: tiles + polyline + markers
        const overlays: sharp.OverlayOptions[] = [];

        if (polylineSvg) {
            overlays.push({ input: Buffer.from(polylineSvg), left: 0, top: 0 });
        }
        if (markersSvg) {
            overlays.push({ input: Buffer.from(markersSvg), left: 0, top: 0 });
        }

        if (overlays.length > 0) {
            return sharp(tileBase).composite(overlays).png().toBuffer();
        }

        return tileBase;
    } catch (error) {
        logger.warn('generateRouteMapImage failed, returning placeholder', {
            error: error instanceof Error ? error.message : String(error),
            pointCount: options.gpsPoints.length,
        });
        return generatePlaceholder(width, height, 'Error generando mapa');
    }
}

/**
 * Generate a dual-route static map (for comparator).
 * ALWAYS returns a Buffer.
 */
export async function generateDualRouteMapImage(options: DualRouteMapOptions): Promise<Buffer> {
    const width = options.width ?? DEFAULT_WIDTH;
    const height = options.height ?? DEFAULT_HEIGHT;

    try {
        const allPoints = [
            ...options.routeA.points.filter(p => !isNaN(p.lat) && !isNaN(p.lon)),
            ...options.routeB.points.filter(p => !isNaN(p.lat) && !isNaN(p.lon)),
        ];

        if (allPoints.length === 0) {
            return generatePlaceholder(width, height, 'Sin datos GPS');
        }

        const bounds = calculateBounds(allPoints);
        const zoom = allPoints.length === 1 ? 14 : calculateZoom(bounds, width, height);

        const { buffer: tileBase, offsetX, offsetY } = await composeTiles(
            bounds.centerLat, bounds.centerLon, zoom, width, height
        );

        // Route A polyline (blue)
        const simplifiedA = simplifyRoute(
            options.routeA.points.filter(p => !isNaN(p.lat) && !isNaN(p.lon)),
            MAX_POLYLINE_POINTS
        );
        const polylineA = generatePolylineSVG(simplifiedA, zoom, offsetX, offsetY, MAP_COLORS.routeA, 3, width, height);

        // Route B polyline (red)
        const simplifiedB = simplifyRoute(
            options.routeB.points.filter(p => !isNaN(p.lat) && !isNaN(p.lon)),
            MAX_POLYLINE_POINTS
        );
        const polylineB = generatePolylineSVG(simplifiedB, zoom, offsetX, offsetY, MAP_COLORS.routeB, 3, width, height);

        // Event markers
        const markers: Array<{ lat: number; lon: number; color: string; radius: number; label?: string }> = [];
        if (options.events) {
            for (const ev of options.events.slice(0, 100)) {
                const color = ev.session === 'A' ? MAP_COLORS.routeA : MAP_COLORS.routeB;
                markers.push({ lat: ev.lat, lon: ev.lon, color, radius: 4 });
            }
        }
        const markersSvg = generateMarkersSVG(markers, zoom, offsetX, offsetY, width, height);

        // Legend SVG
        const legendSvg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
  <rect x="${width - 160}" y="${height - 50}" width="150" height="40" rx="4" fill="white" stroke="#cbd5e1" stroke-width="0.5" opacity="0.9"/>
  <line x1="${width - 145}" y1="${height - 32}" x2="${width - 125}" y2="${height - 32}" stroke="${MAP_COLORS.routeA}" stroke-width="3"/>
  <text x="${width - 120}" y="${height - 28}" fill="#334155" font-size="10" font-family="Arial,sans-serif">${escapeXml(options.routeA.label)}</text>
  <line x1="${width - 145}" y1="${height - 18}" x2="${width - 125}" y2="${height - 18}" stroke="${MAP_COLORS.routeB}" stroke-width="3"/>
  <text x="${width - 120}" y="${height - 14}" fill="#334155" font-size="10" font-family="Arial,sans-serif">${escapeXml(options.routeB.label)}</text>
</svg>`;

        const overlays: sharp.OverlayOptions[] = [];
        if (polylineA) overlays.push({ input: Buffer.from(polylineA), left: 0, top: 0 });
        if (polylineB) overlays.push({ input: Buffer.from(polylineB), left: 0, top: 0 });
        if (markersSvg) overlays.push({ input: Buffer.from(markersSvg), left: 0, top: 0 });
        overlays.push({ input: Buffer.from(legendSvg), left: 0, top: 0 });

        return sharp(tileBase).composite(overlays).png().toBuffer();
    } catch (error) {
        logger.warn('generateDualRouteMapImage failed, returning placeholder', {
            error: error instanceof Error ? error.message : String(error),
        });
        return generatePlaceholder(width, height, 'Error generando mapa comparativo');
    }
}
