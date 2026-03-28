// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore Puppeteer puede no estar instalado
import puppeteer from 'puppeteer';
import { logger } from '../utils/logger';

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

/**
 * Servicio para generar mapas usando Puppeteer (navegador headless)
 * Renderiza un mapa Leaflet en un navegador real y captura la imagen
 */
export class PuppeteerMapService {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- puppeteer may not be installed; typed via @ts-ignore import above
    private static browser: any = null;
    private static isAvailable: boolean | null = null;

    /**
     * Verifica si Puppeteer está disponible
     */
    static async checkAvailability(): Promise<boolean> {
        if (this.isAvailable !== null) {
            return this.isAvailable;
        }

        try {
            // Intentar importar puppeteer
            const puppeteerModule = await import('puppeteer');
            this.isAvailable = !!puppeteerModule.default;
            return this.isAvailable;
        } catch (error) {
            logger.warn('Puppeteer no está disponible', { error });
            this.isAvailable = false;
            return false;
        }
    }

    /**
     * Obtiene o crea una instancia del navegador
     */
    private static async getBrowser() {
        if (!this.browser) {
            const puppeteerModule = await import('puppeteer');
            this.browser = await puppeteerModule.default.launch({
                headless: true,
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-dev-shm-usage',
                    '--disable-accelerated-2d-canvas',
                    '--no-first-run',
                    '--no-zygote',
                    '--disable-gpu'
                ]
            });
        }
        return this.browser;
    }

    /**
     * Cierra el navegador
     */
    static async closeBrowser() {
        if (this.browser) {
            await this.browser.close();
            this.browser = null;
        }
    }

    /**
     * Genera una imagen de mapa con ruta usando Puppeteer
     */
    static async generateMapImage(
        routePoints: RoutePoint[],
        events: EventPoint[] = [],
        width: number = 1200,
        height: number = 800
    ): Promise<Buffer | null> {
        try {
            const isAvailable = await this.checkAvailability();
            if (!isAvailable) {
                logger.warn('Puppeteer no está disponible, saltando método');
                return null;
            }

            logger.info('🖥️ Generando mapa con Puppeteer', {
                routePoints: routePoints.length,
                events: events.length,
                width,
                height
            });

            const browser = await this.getBrowser();
            const page = await browser.newPage();
            
            await page.setViewport({ width, height });

            // Calcular bounds
            const lats = routePoints.map(p => p.lat);
            const lngs = routePoints.map(p => p.lng);
            const minLat = Math.min(...lats);
            const maxLat = Math.max(...lats);
            const minLng = Math.min(...lngs);
            const maxLng = Math.max(...lngs);
            const centerLat = (minLat + maxLat) / 2;
            const centerLng = (minLng + maxLng) / 2;

            // Calcular zoom
            const latDiff = maxLat - minLat;
            const lngDiff = maxLng - minLng;
            const maxDiff = Math.max(latDiff, lngDiff);
            let zoom = 13;
            if (maxDiff > 0.1) zoom = 11;
            else if (maxDiff > 0.05) zoom = 12;
            else if (maxDiff > 0.02) zoom = 13;
            else if (maxDiff > 0.01) zoom = 14;
            else zoom = 15;

            // Crear HTML con Leaflet
            const htmlContent = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Map Capture</title>
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    <style>
        body { margin: 0; padding: 0; }
        #map { width: ${width}px; height: ${height}px; }
    </style>
</head>
<body>
    <div id="map"></div>
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    <script>
        const map = L.map('map').setView([${centerLat}, ${centerLng}], ${zoom});
        
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap contributors'
        }).addTo(map);

        // Esperar a que los tiles se carguen
        map.whenReady(() => {
            // Dibujar ruta
            const routeCoordinates = ${JSON.stringify(routePoints.map(p => [p.lat, p.lng]))};
            const polyline = L.polyline(routeCoordinates, {
                color: '#0066cc',
                weight: 4,
                opacity: 0.9
            }).addTo(map);

            // Ajustar bounds
            map.fitBounds(polyline.getBounds().pad(0.1), {
                padding: [50, 50],
                animate: false,
                maxZoom: 15
            });

            // Añadir marcadores de inicio y fin
            if (routeCoordinates.length > 0) {
                L.marker([${routePoints[0].lat}, ${routePoints[0].lng}], {
                    icon: L.divIcon({
                        className: 'start-marker',
                        html: '<div style="background: #00ff00; width: 16px; height: 16px; border-radius: 50%; border: 2px solid white;"></div>',
                        iconSize: [16, 16]
                    })
                }).addTo(map);

                const lastPoint = routeCoordinates[routeCoordinates.length - 1];
                L.marker([lastPoint[0], lastPoint[1]], {
                    icon: L.divIcon({
                        className: 'end-marker',
                        html: '<div style="background: #ff0000; width: 16px; height: 16px; border-radius: 50%; border: 2px solid white;"></div>',
                        iconSize: [16, 16]
                    })
                }).addTo(map);
            }

            // Añadir eventos
            const events = ${JSON.stringify(events.filter(e => e.lat && e.lng))};
            events.forEach(event => {
                const color = event.severity === 'grave' ? '#ff0000' :
                            event.severity === 'moderada' ? '#ff8800' : '#ffff00';
                L.circleMarker([event.lat, event.lng], {
                    radius: 6,
                    fillColor: color,
                    color: '#ffffff',
                    weight: 2,
                    opacity: 1,
                    fillOpacity: 0.8
                }).addTo(map);
            });

            // Esperar a que todo se renderice
            setTimeout(() => {
                window.mapReady = true;
            }, 2000);
        });
    </script>
</body>
</html>
            `;

            await page.setContent(htmlContent, { waitUntil: 'networkidle0' });

            // Esperar a que el mapa esté listo
            await page.waitForFunction('return typeof window !== "undefined" && window.mapReady === true', { timeout: 10000 });

            // Esperar un poco más para que todo se estabilice
            await new Promise((r) => setTimeout(r, 1000));

            // Capturar screenshot
            const screenshot = await page.screenshot({
                type: 'png',
                clip: {
                    x: 0,
                    y: 0,
                    width,
                    height
                }
            });

            await page.close();

            logger.info('✅ Mapa generado exitosamente con Puppeteer');
            return screenshot as Buffer;
        } catch (error: unknown) {
            logger.error('Error generando mapa con Puppeteer', {
                error: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? error.stack : undefined
            });
            return null;
        }
    }
}
