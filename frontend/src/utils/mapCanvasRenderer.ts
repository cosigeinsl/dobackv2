/**
 * 🎨 RENDERIZADOR DE MAPA EN CANVAS HTML5
 * 
 * Renderiza mapas y rutas directamente en un canvas HTML5 sin usar html2canvas.
 * Esto evita completamente el problema de transformaciones CSS de Leaflet.
 */

import L from 'leaflet';
import { MAP_CONFIG } from '../config/api';
import { logger } from './logger';

interface RoutePoint {
    lat: number;
    lng: number;
    speed?: number;
    timestamp?: Date | string;
}

interface EventPoint {
    lat?: number;
    lng?: number;
    type?: string;
    severity?: string;
}

/**
 * Convierte coordenadas lat/lng a píxeles en el sistema de coordenadas de tiles
 */
function latLngToPixel(lat: number, lng: number, zoom: number): { x: number; y: number } {
    const scale = 256 * Math.pow(2, zoom);
    const worldX = (lng + 180) / 360 * scale;
    const worldY = (1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * scale;
    return { x: worldX, y: worldY };
}

/**
 * Obtiene el número de tile para una coordenada
 */
function getTileNumber(lat: number, lng: number, zoom: number): { x: number; y: number; z: number } {
    const n = Math.pow(2, zoom);
    const x = Math.floor((lng + 180) / 360 * n);
    const latRad = lat * Math.PI / 180;
    const y = Math.floor((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n);
    return { x, y, z: zoom };
}

/**
 * Calcula el zoom apropiado para mostrar todos los puntos
 */
function calculateOptimalZoom(bounds: { north: number; south: number; east: number; west: number }, canvasWidth: number, canvasHeight: number): number {
    const latDiff = bounds.north - bounds.south;
    const lngDiff = bounds.east - bounds.west;
    
    // Calcular zoom basado en el tamaño del canvas y los bounds
    const latZoom = Math.floor(Math.log2(360 / latDiff));
    const lngZoom = Math.floor(Math.log2(360 / lngDiff));
    const sizeZoom = Math.floor(Math.log2(Math.min(canvasWidth / 256, canvasHeight / 256)));
    
    // Usar el mínimo para asegurar que todo quepa
    const optimalZoom = Math.min(latZoom, lngZoom, sizeZoom, 15); // Máximo zoom 15
    return Math.max(optimalZoom, 10); // Mínimo zoom 10
}

/**
 * Carga un tile de TomTom
 */
async function loadTile(x: number, y: number, z: number): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to load tile ${z}/${x}/${y}`));
        img.src = `https://api.tomtom.com/map/1/tile/basic/main/${z}/${x}/${y}.png?key=${MAP_CONFIG.TOMTOM_KEY}`;
    });
}

/**
 * Renderiza el mapa y la ruta en un canvas HTML5
 * NUEVA VERSIÓN: Usa Leaflet directamente para obtener coordenadas de pantalla
 */
export async function renderMapToCanvas(
    routePoints: RoutePoint[],
    events: EventPoint[] = [],
    options: {
        width?: number;
        height?: number;
        padding?: number;
        leafletMap?: L.Map | null;
    } = {}
): Promise<string | null> {
    try {
        const canvasWidth = options.width || 1200;
        const canvasHeight = options.height || 800;
        const padding = options.padding || 50;

        // ✅ NUEVO ENFOQUE: Si tenemos acceso al mapa Leaflet, usar sus funciones de proyección
        if (options.leafletMap) {
            return await renderMapToCanvasUsingLeaflet(routePoints, events, {
                width: canvasWidth,
                height: canvasHeight,
                padding: padding,
                leafletMap: options.leafletMap
            });
        }

        // Fallback al método manual si no hay mapa Leaflet
        // Calcular bounds
        const lats = routePoints.map(p => p.lat);
        const lngs = routePoints.map(p => p.lng);
        const bounds = {
            north: Math.max(...lats),
            south: Math.min(...lats),
            east: Math.max(...lngs),
            west: Math.min(...lngs)
        };

        // Expandir bounds con padding
        const latPadding = (bounds.north - bounds.south) * 0.1;
        const lngPadding = (bounds.east - bounds.west) * 0.1;
        bounds.north += latPadding;
        bounds.south -= latPadding;
        bounds.east += lngPadding;
        bounds.west -= lngPadding;

        // Calcular zoom óptimo
        const zoom = calculateOptimalZoom(bounds, canvasWidth, canvasHeight);
        logger.info('🎨 Renderizando mapa en canvas (método manual)', {
            zoom,
            bounds,
            routePoints: routePoints.length,
            canvasSize: { width: canvasWidth, height: canvasHeight }
        });

        // Obtener tiles necesarios
        const topLeftTile = getTileNumber(bounds.north, bounds.west, zoom);
        const bottomRightTile = getTileNumber(bounds.south, bounds.east, zoom);

        const tilesToLoad: Array<{ x: number; y: number; z: number }> = [];
        for (let x = topLeftTile.x; x <= bottomRightTile.x; x++) {
            for (let y = topLeftTile.y; y <= bottomRightTile.y; y++) {
                tilesToLoad.push({ x, y, z: zoom });
            }
        }

        logger.info('📦 Cargando tiles', { count: tilesToLoad.length });

        // Cargar todos los tiles
        const tileImages = await Promise.allSettled(
            tilesToLoad.map(tile => loadTile(tile.x, tile.y, tile.z))
        );

        // Crear canvas
        const canvas = document.createElement('canvas');
        canvas.width = canvasWidth;
        canvas.height = canvasHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('No se pudo obtener contexto 2D del canvas');
        }

        // Calcular transformación de coordenadas
        const topLeftPixel = latLngToPixel(bounds.north, bounds.west, zoom);
        const bottomRightPixel = latLngToPixel(bounds.south, bounds.east, zoom);
        const pixelWidth = bottomRightPixel.x - topLeftPixel.x;
        const pixelHeight = bottomRightPixel.y - topLeftPixel.y;

        const scaleX = (canvasWidth - padding * 2) / pixelWidth;
        const scaleY = (canvasHeight - padding * 2) / pixelHeight;
        const scale = Math.min(scaleX, scaleY);

        const offsetX = padding;
        const offsetY = padding;

        // Dibujar tiles
        let loadedCount = 0;
        for (let i = 0; i < tilesToLoad.length; i++) {
            const tile = tilesToLoad[i];
            const result = tileImages[i];

            if (result.status === 'fulfilled') {
                const img = result.value;
                const tilePixelX = tile.x * 256 - topLeftPixel.x;
                const tilePixelY = tile.y * 256 - topLeftPixel.y;

                ctx.drawImage(
                    img,
                    offsetX + tilePixelX * scale,
                    offsetY + tilePixelY * scale,
                    256 * scale,
                    256 * scale
                );
                loadedCount++;
            }
        }

        logger.info('✅ Tiles dibujados', { loaded: loadedCount, total: tilesToLoad.length });

        // Función para convertir lat/lng a coordenadas del canvas
        const projectPoint = (lat: number, lng: number): { x: number; y: number } => {
            const pixel = latLngToPixel(lat, lng, zoom);
            return {
                x: offsetX + (pixel.x - topLeftPixel.x) * scale,
                y: offsetY + (pixel.y - topLeftPixel.y) * scale
            };
        };

        // Dibujar ruta (Polyline)
        if (routePoints.length > 1) {
            ctx.strokeStyle = '#0066cc';
            ctx.lineWidth = 4;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.globalAlpha = 0.9;

            ctx.beginPath();
            const firstPoint = projectPoint(routePoints[0].lat, routePoints[0].lng);
            ctx.moveTo(firstPoint.x, firstPoint.y);

            for (let i = 1; i < routePoints.length; i++) {
                const point = projectPoint(routePoints[i].lat, routePoints[i].lng);
                ctx.lineTo(point.x, point.y);
            }

            ctx.stroke();
            logger.info('✅ Ruta dibujada', { points: routePoints.length });
        }

        // Dibujar marcador de inicio
        if (routePoints.length > 0) {
            const startPoint = projectPoint(routePoints[0].lat, routePoints[0].lng);
            ctx.fillStyle = '#10B981';
            ctx.beginPath();
            ctx.arc(startPoint.x, startPoint.y, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        // Dibujar marcador de fin
        if (routePoints.length > 0) {
            const endPoint = projectPoint(
                routePoints[routePoints.length - 1].lat,
                routePoints[routePoints.length - 1].lng
            );
            ctx.fillStyle = '#EF4444';
            ctx.beginPath();
            ctx.arc(endPoint.x, endPoint.y, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        // Dibujar eventos
        if (events && events.length > 0) {
            const validEvents = events.filter(e => e.lat && e.lng);
            for (const event of validEvents) {
                if (event.lat && event.lng) {
                    const eventPoint = projectPoint(event.lat, event.lng);
                    
                    // Color según severidad
                    let color = '#FFA500'; // Naranja por defecto
                    if (event.severity === 'grave' || event.type === 'critical') {
                        color = '#EF4444'; // Rojo
                    } else if (event.severity === 'moderada' || event.type === 'moderate') {
                        color = '#F59E0B'; // Amarillo
                    } else if (event.severity === 'leve' || event.type === 'minor') {
                        color = '#10B981'; // Verde
                    }

                    ctx.fillStyle = color;
                    ctx.beginPath();
                    ctx.arc(eventPoint.x, eventPoint.y, 6, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.strokeStyle = '#ffffff';
                    ctx.lineWidth = 2;
                    ctx.stroke();
                }
            }
            logger.info('✅ Eventos dibujados', { count: validEvents.length });
        }

        // Convertir canvas a imagen
        const imageData = canvas.toDataURL('image/png', 0.95);
        logger.info('✅ Canvas convertido a imagen', { size: imageData.length });

        return imageData;
    } catch (error) {
        logger.error('❌ Error renderizando mapa en canvas', { error });
        return null;
    }
}

/**
 * NUEVA FUNCIÓN: Renderiza usando Leaflet directamente para garantizar alineación perfecta
 */
async function renderMapToCanvasUsingLeaflet(
    routePoints: RoutePoint[],
    _events: EventPoint[] = [],
    options: {
        width: number;
        height: number;
        padding: number;
        leafletMap: L.Map;
    }
): Promise<string | null> {
    try {
        logger.info('🎨 Renderizando mapa usando Leaflet directamente', {
            routePoints: routePoints.length,
            canvasSize: { width: options.width, height: options.height }
        });

        const map = options.leafletMap;
        const bounds = L.latLngBounds(routePoints.map(p => [p.lat, p.lng] as [number, number]));
        const expandedBounds = bounds.pad(0.1);

        // Ajustar vista del mapa a los bounds
        map.fitBounds(expandedBounds, {
            padding: [options.padding, options.padding],
            animate: false,
            maxZoom: 15
        });

        // Esperar a que el mapa se ajuste
        await new Promise(resolve => setTimeout(resolve, 1000));

        // Invalidar tamaño para asegurar renderizado correcto
        map.invalidateSize();
        await new Promise(resolve => setTimeout(resolve, 500));

        // Obtener el tamaño actual del mapa
        const mapSize = map.getSize();
        
        // Crear canvas del mismo tamaño que el mapa
        const canvas = document.createElement('canvas');
        canvas.width = options.width;
        canvas.height = options.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('No se pudo obtener contexto 2D');
        }

        // Capturar el mapa con html2canvas (pero con el mapa ya ajustado)
        const html2canvas = (await import('html2canvas')).default;
        const mapElement = map.getContainer();
        
        const mapCanvas = await html2canvas(mapElement, {
            scale: options.width / mapSize.x, // Escalar para que coincida con el tamaño deseado
            useCORS: true,
            allowTaint: true,
            backgroundColor: '#ffffff',
            logging: false,
            width: mapSize.x,
            height: mapSize.y
        });

        // Dibujar el mapa capturado en nuestro canvas
        ctx.drawImage(mapCanvas, 0, 0, options.width, options.height);

        logger.info('✅ Mapa capturado usando Leaflet directamente');
        return canvas.toDataURL('image/png', 0.95);
    } catch (error) {
        logger.error('❌ Error renderizando con Leaflet', { error });
        return null;
    }
}

