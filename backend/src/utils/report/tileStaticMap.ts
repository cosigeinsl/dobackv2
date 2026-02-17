/**
 * Mapa estático gratuito componiendo tiles de Carto (OpenStreetMap).
 * Sin API key. Atribución: © OpenStreetMap, © CARTO.
 */
import fs from 'fs';
import path from 'path';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore falta tipos en tiempo de compilación
import fetch from 'node-fetch';
import sharp from 'sharp';
import { logger } from '../logger';

const DEBUG_LOG_PATH = path.join(process.cwd().endsWith('backend') ? path.dirname(process.cwd()) : process.cwd(), '.cursor', 'debug.log');
function debugLog(payload: Record<string, unknown>) {
    try { fs.appendFileSync(DEBUG_LOG_PATH, JSON.stringify({ ...payload, timestamp: Date.now() }) + '\n'); } catch (_) {}
}

const TILE_SIZE = 256;
const CARTO_SUBDOMAINS = ['a', 'b', 'c', 'd'];

function lonToTileX(lon: number, zoom: number): number {
    const n = Math.pow(2, zoom);
    return ((lon + 180) / 360) * n;
}

function latToTileY(lat: number, zoom: number): number {
    const latRad = (lat * Math.PI) / 180;
    const n = Math.pow(2, zoom);
    return ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
}

function getTileUrl(z: number, x: number, y: number): string {
    const sub = CARTO_SUBDOMAINS[(Math.abs(x) + Math.abs(y)) % CARTO_SUBDOMAINS.length];
    return `https://${sub}.basemaps.cartocdn.com/rastertiles/light_all/${z}/${Math.floor(x)}/${Math.floor(y)}.png`;
}

function escapeXml(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

/**
 * Genera imagen estática componiendo tiles Carto (gratis, sin API key).
 * Opcionalmente dibuja círculos rojos como marcadores y/o una polyline de ruta.
 */
export async function fetchStaticMapFromTiles(
    lat: number,
    lon: number,
    zoom: number,
    width: number,
    height: number,
    markers: Array<{ lat: number; lng?: number; lon?: number; label?: number | string }> = [],
    polyline?: Array<{ lat: number; lng?: number; lon?: number }>
): Promise<Buffer> {
    // #region agent log
    debugLog({ location: 'tileStaticMap.ts:fetchStaticMapFromTiles:entry', message: 'fetchStaticMapFromTiles', data: { lat, lon, zoom, width, height, markersLen: markers.length }, sessionId: 'debug-session', runId: 'map-debug', hypothesisId: 'C,D' });
    // #endregion
    const z = Math.min(19, Math.max(0, Math.floor(zoom)));
    const w = Math.min(1280, Math.max(1, Math.floor(width)));
    const h = Math.min(1280, Math.max(1, Math.floor(height)));

    const cx = lonToTileX(lon, z);
    const cy = latToTileY(lat, z);
    const centerPxX = cx * TILE_SIZE;
    const centerPxY = cy * TILE_SIZE;
    const left = centerPxX - w / 2;
    const top = centerPxY - h / 2;

    const tileXMin = Math.floor(left / TILE_SIZE);
    const tileXMax = Math.floor((left + w - 1) / TILE_SIZE);
    const tileYMin = Math.floor(top / TILE_SIZE);
    const tileYMax = Math.floor((top + h - 1) / TILE_SIZE);

    const tileInputs: { buffer: Buffer; left: number; top: number }[] = [];

    for (let ty = tileYMin; ty <= tileYMax; ty++) {
        for (let tx = tileXMin; tx <= tileXMax; tx++) {
            try {
                const url = getTileUrl(z, tx, ty);
                const res = await fetch(url, {
                    headers: { 'User-Agent': 'DobackSoft-StaticMap/1.0 (PDF export)' }
                });
                if (!res.ok) continue;
                const buf = Buffer.from(await res.arrayBuffer());
                if (buf.length === 0) continue;
                // Validar que sea imagen 256x256 (evitar HTML/error de Carto)
                let valid = true;
                try {
                    const meta = await sharp(buf).metadata();
                    if (meta.width !== TILE_SIZE || meta.height !== TILE_SIZE) {
                        valid = false;
                        logger.debug('Tile skip: dimensiones incorrectas', { tx, ty, w: meta.width, h: meta.height });
                    }
                } catch {
                    valid = false;
                    logger.debug('Tile skip: buffer no es imagen válida', { tx, ty });
                }
                if (!valid) continue;
                tileInputs.push({
                    buffer: buf,
                    left: (tx - tileXMin) * TILE_SIZE,
                    top: (ty - tileYMin) * TILE_SIZE
                });
            } catch (err) {
                logger.debug('Tile fetch skip', { tx, ty, err: err instanceof Error ? err.message : err });
            }
        }
    }

    // #region agent log
    debugLog({ location: 'tileStaticMap.ts:afterTileLoop', message: 'after tile loop', data: { tileInputsLen: tileInputs.length, tileXMin, tileXMax, tileYMin, tileYMax }, sessionId: 'debug-session', runId: 'map-debug', hypothesisId: 'C' });
    // #endregion
    if (tileInputs.length === 0) {
        // #region agent log
        debugLog({ location: 'tileStaticMap.ts:noTiles', message: 'tileInputs.length===0', data: { z, tileXMin, tileXMax, tileYMin, tileYMax }, sessionId: 'debug-session', runId: 'map-debug', hypothesisId: 'C' });
        // #endregion
        throw new Error('No se pudieron cargar tiles del mapa');
    }

    const gridWidth = (tileXMax - tileXMin + 1) * TILE_SIZE;
    const gridHeight = (tileYMax - tileYMin + 1) * TILE_SIZE;
    const offsetX = left - tileXMin * TILE_SIZE;
    const offsetY = top - tileYMin * TILE_SIZE;

    const composites: sharp.OverlayOptions[] = tileInputs.map((t) => ({
        input: t.buffer,
        left: t.left,
        top: t.top
    }));

    // Materializar base + tiles antes de extract (evita pipeline lazy sin aplicar composite)
    const baseWithTiles = await sharp({
        create: {
            width: gridWidth,
            height: gridHeight,
            channels: 4,
            background: { r: 240, g: 238, b: 235, alpha: 1 }
        }
    })
        .composite(composites)
        .png()
        .toBuffer();

    const extractLeft = Math.max(0, Math.floor(offsetX));
    const extractTop = Math.max(0, Math.floor(offsetY));
    const extractWidth = Math.min(w, gridWidth - extractLeft);
    const extractHeight = Math.min(h, gridHeight - extractTop);

    let image = sharp(baseWithTiles).extract({
        left: extractLeft,
        top: extractTop,
        width: extractWidth,
        height: extractHeight
    });

    // ✅ CORRECCIÓN: Dibujar polyline de ruta ANTES de los marcadores
    // Usa la misma proyección (lonToTileX/latToTileY) que los marcadores
    if (polyline && polyline.length >= 2) {
        const polyPoints = polyline.map((p) => {
            const lngVal = p.lng ?? p.lon ?? lon;
            const px = lonToTileX(lngVal, z) * TILE_SIZE - left;
            const py = latToTileY(p.lat, z) * TILE_SIZE - top;
            return { x: Math.round(px), y: Math.round(py) };
        });

        // Construir SVG con la polyline
        const pointsStr = polyPoints.map((p) => `${p.x},${p.y}`).join(' ');
        const polySvg = `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">` +
            `<polyline points="${pointsStr}" fill="none" stroke="#0066cc" stroke-width="4" stroke-opacity="0.85" stroke-linecap="round" stroke-linejoin="round"/>` +
            `</svg>`;

        // Materializar la imagen actual antes de componer la polyline
        const currentBuffer = await image.png().toBuffer();
        image = sharp(currentBuffer).composite([{
            input: Buffer.from(polySvg),
            left: 0,
            top: 0
        }]);

        // Añadir marcadores de inicio (verde) y fin (rojo)
        if (polyPoints.length > 0) {
            const startP = polyPoints[0];
            const endP = polyPoints[polyPoints.length - 1];
            const r = 10;
            const startSvg = `<svg width="${r * 2}" height="${r * 2}" xmlns="http://www.w3.org/2000/svg"><circle cx="${r}" cy="${r}" r="${r - 1}" fill="#00cc44" stroke="white" stroke-width="2"/></svg>`;
            const endSvg = `<svg width="${r * 2}" height="${r * 2}" xmlns="http://www.w3.org/2000/svg"><circle cx="${r}" cy="${r}" r="${r - 1}" fill="#cc0000" stroke="white" stroke-width="2"/></svg>`;
            const routeOverlays: sharp.OverlayOptions[] = [];
            const sx = Math.round(startP.x - r);
            const sy = Math.round(startP.y - r);
            if (sx >= 0 && sy >= 0 && sx + r * 2 <= w && sy + r * 2 <= h) {
                routeOverlays.push({ input: Buffer.from(startSvg), left: sx, top: sy });
            }
            const ex = Math.round(endP.x - r);
            const ey = Math.round(endP.y - r);
            if (ex >= 0 && ey >= 0 && ex + r * 2 <= w && ey + r * 2 <= h) {
                routeOverlays.push({ input: Buffer.from(endSvg), left: ex, top: ey });
            }
            if (routeOverlays.length > 0) {
                const polyBuffer = await image.png().toBuffer();
                image = sharp(polyBuffer).composite(routeOverlays);
            }
        }
    }

    if (markers.length > 0) {
        const maxMarkers = 150;
        const hasLabels = markers.some((m) => m.label != null && m.label !== '');
        const markerRadius = hasLabels ? (markers.length > 50 ? 10 : 12) : (markers.length > 50 ? 5 : 8);
        const overlays: sharp.OverlayOptions[] = [];
        for (const p of markers.slice(0, maxMarkers)) {
            const lngVal = p.lng ?? p.lon ?? lon;
            const mx = lonToTileX(lngVal, z) * TILE_SIZE - left;
            const my = latToTileY(p.lat, z) * TILE_SIZE - top;
            const px = Math.round(mx - markerRadius);
            const py = Math.round(my - markerRadius);
            if (px < -markerRadius * 2 || py < -markerRadius * 2 || px >= w + markerRadius * 2 || py >= h + markerRadius * 2) continue;
            const radius = markerRadius;
            const label = p.label != null && p.label !== '' ? String(p.label) : '';
            const fontSize = radius <= 6 ? 6 : (Number(p.label) > 99 ? 8 : 10);
            const svg = label
                ? `<svg width="${radius * 2}" height="${radius * 2}"><circle cx="${radius}" cy="${radius}" r="${radius - 1}" fill="red" stroke="white" stroke-width="2"/><text x="${radius}" y="${radius}" text-anchor="middle" dominant-baseline="central" fill="white" font-size="${fontSize}" font-weight="bold" font-family="Arial,sans-serif">${escapeXml(label)}</text></svg>`
                : `<svg width="${radius * 2}" height="${radius * 2}"><circle cx="${radius}" cy="${radius}" r="${radius - 1}" fill="red" stroke="white" stroke-width="2"/></svg>`;
            overlays.push({
                input: Buffer.from(svg),
                left: Math.max(0, px),
                top: Math.max(0, py)
            });
        }
        if (overlays.length > 0) {
            image = image.composite(overlays);
        }
    }

    return image.png().toBuffer();
}
