import React, { useEffect, useRef } from 'react';
import { logger } from '../../utils/logger';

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

interface PDFMapRendererProps {
    routePoints: RoutePoint[];
    events?: EventPoint[];
    width?: number;
    height?: number;
    onImageReady?: (dataUrl: string) => void;
}

/**
 * Componente que renderiza un mapa directamente en Canvas HTML5 sin usar Leaflet
 * Diseñado específicamente para captura en PDF
 */
export const PDFMapRenderer: React.FC<PDFMapRendererProps> = ({
    routePoints,
    events = [],
    width = 1200,
    height = 800,
    onImageReady
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || routePoints.length < 2) {
            return;
        }

        const ctx = canvas.getContext('2d');
        if (!ctx) {
            logger.error('No se pudo obtener contexto 2D del canvas');
            return;
        }

        // Calcular bounds
        const lats = routePoints.map(p => p.lat);
        const lngs = routePoints.map(p => p.lng);
        const minLat = Math.min(...lats);
        const maxLat = Math.max(...lats);
        const minLng = Math.min(...lngs);
        const maxLng = Math.max(...lngs);

        // Calcular zoom y escala
        const latDiff = maxLat - minLat;
        const lngDiff = maxLng - minLng;
        const maxDiff = Math.max(latDiff, lngDiff);
        
        let zoom = 13;
        if (maxDiff > 0.1) zoom = 11;
        else if (maxDiff > 0.05) zoom = 12;
        else if (maxDiff > 0.02) zoom = 13;
        else if (maxDiff > 0.01) zoom = 14;
        else zoom = 15;

        // Función para convertir lat/lng a píxeles (proyección Web Mercator simplificada)
        const latLngToPixel = (lat: number, lng: number, z: number): { x: number; y: number } => {
            const n = Math.pow(2, z);
            const tileSize = 256;
            
            const x = (lng + 180) / 360 * n * tileSize;
            const latRad = lat * Math.PI / 180;
            const y = (1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n * tileSize;
            
            return { x, y };
        };

        // Calcular bounds en píxeles
        const topLeft = latLngToPixel(maxLat, minLng, zoom);
        const bottomRight = latLngToPixel(minLat, maxLng, zoom);
        const pixelWidth = bottomRight.x - topLeft.x;
        const pixelHeight = bottomRight.y - topLeft.y;

        // Calcular escala para ajustar al canvas
        const scaleX = (width - 100) / pixelWidth;
        const scaleY = (height - 100) / pixelHeight;
        const scale = Math.min(scaleX, scaleY);

        const offsetX = (width - pixelWidth * scale) / 2;
        const offsetY = (height - pixelHeight * scale) / 2;

        // Limpiar canvas
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);

        // Función para proyectar punto al canvas
        const projectPoint = (lat: number, lng: number): { x: number; y: number } => {
            const pixel = latLngToPixel(lat, lng, zoom);
            return {
                x: offsetX + (pixel.x - topLeft.x) * scale,
                y: offsetY + (pixel.y - topLeft.y) * scale
            };
        };

        // Cargar y dibujar tiles
        const loadAndDrawTiles = async () => {
            const tileSize = 256;
            const n = Math.pow(2, zoom);
            
            // Calcular tiles necesarios
            const minTileX = Math.floor((minLng + 180) / 360 * n);
            const maxTileX = Math.ceil((maxLng + 180) / 360 * n);
            const minTileY = Math.floor((1 - Math.log(Math.tan(maxLat * Math.PI / 180) + 1 / Math.cos(maxLat * Math.PI / 180)) / Math.PI) / 2 * n);
            const maxTileY = Math.ceil((1 - Math.log(Math.tan(minLat * Math.PI / 180) + 1 / Math.cos(minLat * Math.PI / 180)) / Math.PI) / 2 * n);

            const tilePromises: Promise<void>[] = [];

            for (let x = minTileX; x <= maxTileX; x++) {
                for (let y = minTileY; y <= maxTileY; y++) {
                    const tileUrl = `https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`;
                    
                    tilePromises.push(
                        new Promise((resolve, reject) => {
                            const img = new Image();
                            img.crossOrigin = 'anonymous';
                            img.onload = () => {
                                const tilePixelX = (x * tileSize - topLeft.x) * scale + offsetX;
                                const tilePixelY = (y * tileSize - topLeft.y) * scale + offsetY;
                                ctx.drawImage(img, tilePixelX, tilePixelY, tileSize * scale, tileSize * scale);
                                resolve();
                            };
                            img.onerror = () => {
                                // Ignorar errores de tiles individuales
                                resolve();
                            };
                            img.src = tileUrl;
                        })
                    );
                }
            }

            await Promise.all(tilePromises);
            logger.info('Tiles cargados y dibujados', { count: tilePromises.length });

            // Dibujar ruta
            if (routePoints.length > 1) {
                ctx.strokeStyle = '#0066cc';
                ctx.lineWidth = 4 * scale;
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
            }

            // Dibujar marcadores de inicio y fin
            if (routePoints.length > 0) {
                const start = projectPoint(routePoints[0].lat, routePoints[0].lng);
                const end = projectPoint(routePoints[routePoints.length - 1].lat, routePoints[routePoints.length - 1].lng);

                // Marcador inicio (verde)
                ctx.fillStyle = '#00ff00';
                ctx.beginPath();
                ctx.arc(start.x, start.y, 8 * scale, 0, 2 * Math.PI);
                ctx.fill();
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 2 * scale;
                ctx.stroke();

                // Marcador fin (rojo)
                ctx.fillStyle = '#ff0000';
                ctx.beginPath();
                ctx.arc(end.x, end.y, 8 * scale, 0, 2 * Math.PI);
                ctx.fill();
                ctx.stroke();
            }

            // Dibujar eventos
            events.forEach(event => {
                if (event.lat && event.lng) {
                    const point = projectPoint(event.lat, event.lng);
                    const color = event.severity === 'grave' ? '#ff0000' :
                                event.severity === 'moderada' ? '#ff8800' : '#ffff00';
                    ctx.fillStyle = color;
                    ctx.beginPath();
                    ctx.arc(point.x, point.y, 6 * scale, 0, 2 * Math.PI);
                    ctx.fill();
                }
            });

            // Notificar que la imagen está lista
            if (onImageReady) {
                const dataUrl = canvas.toDataURL('image/png');
                onImageReady(dataUrl);
            }
        };

        loadAndDrawTiles().catch(error => {
            logger.error('Error renderizando mapa en canvas', { error });
        });
    }, [routePoints, events, width, height, onImageReady]);

    return (
        <canvas
            ref={canvasRef}
            width={width}
            height={height}
            style={{ display: 'none' }}
        />
    );
};






