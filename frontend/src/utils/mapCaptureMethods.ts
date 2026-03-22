import L from 'leaflet';
import { logger } from './logger';
import { staticMapService, RoutePoint, EventPoint } from '../services/staticMapService';

export interface CaptureOptions {
    width?: number;
    height?: number;
    padding?: number;
    mapElement?: HTMLElement | null;
    leafletMap?: L.Map | null;
}

/**
 * MÉTODO 1: Backend Static API (Más confiable)
 * Envía coordenadas al backend, backend genera imagen estática
 */
export async function captureMethod1_BackendStaticAPI(
    routePoints: RoutePoint[],
    events: EventPoint[] = [],
    options: CaptureOptions = {}
): Promise<string | null> {
    try {
        logger.info('🌐 Método 1: Backend Static API');

        if (routePoints.length < 2) {
            throw new Error('Se necesitan al menos 2 puntos para la ruta');
        }

        const startPoint = routePoints[0];
        const endPoint = routePoints[routePoints.length - 1];

        const imageDataUrl = await staticMapService.generateStaticRouteMap({
            routePoints,
            events,
            width: options.width || 1200,
            height: options.height || 800,
            startPoint,
            endPoint
        });

        if (imageDataUrl) {
            logger.info('✅✅✅ MÉTODO EXITOSO: Backend Static API ✅✅✅', {
                imageSize: imageDataUrl.length
            });
            return imageDataUrl;
        }

        throw new Error('Backend no retornó imagen');
    } catch (error: unknown) {
        const err = error as Error;
        logger.warn('❌ Método 1 falló: Backend Static API', { error: err?.message || String(error) });
        return null;
    }
}

/**
 * MÉTODO 2: dom-to-image (Alternativa a html2canvas)
 * Usa dom-to-image que puede manejar mejor las transformaciones SVG
 * Ajustado para eliminar la franja gris capturando solo el área del mapa
 */
export async function captureMethod2_DomToImage(
    routePoints: RoutePoint[],
    _events: EventPoint[] = [],
    options: CaptureOptions = {}
): Promise<string | null> {
    try {
        logger.info('🖼️ Capturando con dom-to-image (sin franja gris)');

        if (!options.mapElement) {
            throw new Error('Elemento de mapa no disponible');
        }

        const domtoimage = await import('dom-to-image');
        
        // Esperar a que el mapa se estabilice
        await new Promise(resolve => setTimeout(resolve, 1500));

        // Encontrar el elemento correcto del mapa con dimensiones válidas
        // Usar el contenedor Leaflet completo que siempre tiene dimensiones
        const mapContainer = options.mapElement.querySelector('.leaflet-container') as HTMLElement;
        const targetElement = mapContainer || options.mapElement;
        
        if (!targetElement) {
            throw new Error('No se encontró elemento del mapa para capturar');
        }

        // Obtener dimensiones del contenedor
        const rect = targetElement.getBoundingClientRect();
        let mapWidth = rect.width;
        let mapHeight = rect.height;

        // Si las dimensiones son 0, usar las dimensiones por defecto
        if (mapWidth === 0 || mapHeight === 0) {
            mapWidth = options.width || 1200;
            mapHeight = options.height || 800;
            logger.warn('Dimensiones del contenedor son 0, usando valores por defecto', {
                width: mapWidth,
                height: mapHeight
            });
        }

        logger.info('Dimensiones del mapa', {
            width: mapWidth,
            height: mapHeight,
            element: targetElement.className || targetElement.tagName,
            rectWidth: rect.width,
            rectHeight: rect.height
        });

        // Intentar diferentes métodos de dom-to-image
        let dataUrl: string | null = null;

        // Método 1: toPng con dimensiones específicas
        try {
            dataUrl = await domtoimage.toPng(targetElement, {
                quality: 1.0,
                width: mapWidth,
                height: mapHeight,
                style: {
                    transform: 'scale(1)',
                    transformOrigin: 'top left',
                    overflow: 'hidden'
                },
                filter: (node: Node) => {
                    if (node instanceof HTMLElement) {
                        if (node.tagName === 'IFRAME') return false;
                        if (node.classList.contains('leaflet-control')) return false;
                        if (node.classList.contains('leaflet-popup')) return false;
                        if (node.classList.contains('leaflet-tooltip')) return false;
                    }
                    return true;
                },
                bgcolor: '#ffffff'
            });
        } catch (e) {
            const err = e as Error;
            logger.warn('dom-to-image toPng falló, intentando toSvg', { e: err.message });
            try {
                const svgDataUrl = await domtoimage.toSvg(targetElement, {
                    quality: 1.0,
                    width: mapWidth,
                    height: mapHeight,
                    bgcolor: '#ffffff',
                    filter: (node: Node) => {
                        if (node instanceof HTMLElement) {
                            if (node.tagName === 'IFRAME') return false;
                            if (node.classList.contains('leaflet-control')) return false;
                            if (node.classList.contains('leaflet-popup')) return false;
                            if (node.classList.contains('leaflet-tooltip')) return false;
                        }
                        return true;
                    }
                });
                // Convertir SVG a PNG usando canvas
                const img = new Image();
                img.src = svgDataUrl;
                await new Promise((resolve, reject) => {
                    img.onload = () => {
                        const canvas = document.createElement('canvas');
                        canvas.width = mapWidth;
                        canvas.height = mapHeight;
                        const ctx = canvas.getContext('2d');
                        if (ctx) {
                            // Fondo blanco
                            ctx.fillStyle = '#ffffff';
                            ctx.fillRect(0, 0, canvas.width, canvas.height);
                            // Dibujar imagen
                            ctx.drawImage(img, 0, 0);
                            dataUrl = canvas.toDataURL('image/png');
                            resolve(dataUrl);
                        } else {
                            reject(new Error('No se pudo obtener contexto 2D'));
                        }
                    };
                    img.onerror = reject;
                });
            } catch (e2: unknown) {
                const err2 = e2 as Error;
                throw new Error(`dom-to-image falló: ${err2.message}`);
            }
        }

        if (dataUrl && dataUrl.length > 100) {
            // Verificar que la imagen tenga dimensiones válidas
            const img = new Image();
            img.src = dataUrl;
            await new Promise((resolve, reject) => {
                img.onload = () => {
                    // Si la imagen tiene dimensiones válidas, usarla directamente
                    if (img.width > 0 && img.height > 0) {
                        // Si las dimensiones son muy diferentes, recortar/ajustar
                        if (Math.abs(img.width - mapWidth) > 50 || Math.abs(img.height - mapHeight) > 50) {
                            const canvas = document.createElement('canvas');
                            const ctx = canvas.getContext('2d');
                            if (!ctx) {
                                reject(new Error('No se pudo obtener contexto 2D'));
                                return;
                            }

                            // Usar las dimensiones del mapa real
                            canvas.width = mapWidth;
                            canvas.height = mapHeight;
                            
                            // Fondo blanco
                            ctx.fillStyle = '#ffffff';
                            ctx.fillRect(0, 0, canvas.width, canvas.height);
                            
                            // Dibujar la imagen escalada
                            ctx.drawImage(img, 0, 0, mapWidth, mapHeight);
                            
                            dataUrl = canvas.toDataURL('image/png');
                        }
                        resolve(dataUrl);
                    } else {
                        reject(new Error('Imagen sin dimensiones válidas'));
                    }
                };
                img.onerror = reject;
            });

            logger.info('✅✅✅ MÉTODO EXITOSO: dom-to-image ✅✅✅', {
                imageSize: dataUrl.length,
                width: mapWidth,
                height: mapHeight
            });
            return dataUrl;
        }

        throw new Error('dom-to-image no generó imagen válida');
    } catch (error: unknown) {
        const err = error as Error;
        logger.warn('❌ Método 2 falló: dom-to-image', { error: err?.message || String(error) });
        return null;
    }
}

/**
 * MÉTODO 3: Captura basada en Tiles + Dibujo Manual
 * Captura tiles del DOM de Leaflet y dibuja ruta manualmente
 */
export async function captureMethod3_TileBased(
    routePoints: RoutePoint[],
    events: EventPoint[] = [],
    options: CaptureOptions = {}
): Promise<string | null> {
    try {
        logger.info('🧩 Método 3: Tile-Based Capture');

        if (!options.leafletMap || !options.mapElement) {
            throw new Error('Mapa Leaflet no disponible');
        }

        const map = options.leafletMap;
        const canvasWidth = options.width || 1200;
        const canvasHeight = options.height || 800;
        const _padding = options.padding || 50;

        // Asegurar que el mapa esté ajustado
        const bounds = L.latLngBounds(
            routePoints.map(p => [p.lat, p.lng] as [number, number])
        );
        if (bounds.isValid()) {
            map.fitBounds(bounds.pad(0.1), {
                padding: [50, 50],
                animate: false,
                maxZoom: 15
            });
            map.invalidateSize();
            await new Promise(resolve => setTimeout(resolve, 1500));
        }

        // Obtener tiles del DOM
        const tileLayer = map.getPane('tilePane')?.querySelector('.leaflet-layer');
        if (!tileLayer) {
            throw new Error('No se encontró la capa de tiles');
        }

        const tileImages = Array.from(tileLayer.querySelectorAll('img.leaflet-tile-loaded')) as HTMLImageElement[];
        if (tileImages.length === 0) {
            throw new Error('No se encontraron tiles cargados');
        }

        // Crear canvas
        const canvas = document.createElement('canvas');
        canvas.width = canvasWidth;
        canvas.height = canvasHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('No se pudo obtener contexto 2D');
        }

        // Dibujar tiles
        const mapContainerRect = map.getContainer().getBoundingClientRect();
        tileImages.forEach(img => {
            const imgRect = img.getBoundingClientRect();
            ctx.drawImage(
                img,
                imgRect.left - mapContainerRect.left,
                imgRect.top - mapContainerRect.top,
                imgRect.width,
                imgRect.height
            );
        });

        // Función para proyectar coordenadas usando Leaflet
        const projectPoint = (lat: number, lng: number): { x: number; y: number } => {
            const point = map.latLngToContainerPoint([lat, lng]);
            return { x: point.x, y: point.y };
        };

        // Dibujar ruta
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
        }

        // Dibujar marcadores de inicio y fin
        if (routePoints.length > 0) {
            const start = projectPoint(routePoints[0].lat, routePoints[0].lng);
            const end = projectPoint(routePoints[routePoints.length - 1].lat, routePoints[routePoints.length - 1].lng);

            // Marcador inicio (verde)
            ctx.fillStyle = '#00ff00';
            ctx.beginPath();
            ctx.arc(start.x, start.y, 8, 0, 2 * Math.PI);
            ctx.fill();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.stroke();

            // Marcador fin (rojo)
            ctx.fillStyle = '#ff0000';
            ctx.beginPath();
            ctx.arc(end.x, end.y, 8, 0, 2 * Math.PI);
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
                ctx.arc(point.x, point.y, 6, 0, 2 * Math.PI);
                ctx.fill();
            }
        });

        logger.info('✅✅✅ MÉTODO EXITOSO: Tile-Based Capture ✅✅✅', {
            imageSize: canvas.toDataURL('image/png').length
        });
        return canvas.toDataURL('image/png');
    } catch (error: unknown) {
        const err = error as Error;
        logger.warn('❌ Método 3 falló: Tile-Based Capture', { error: err?.message || String(error) });
        return null;
    }
}

/**
 * MÉTODO 4: Simplificar Polyline a CircleMarkers (como BlackSpotsTab)
 * Renderiza la ruta como puntos en lugar de línea, solo para captura
 */
export async function captureMethod4_SimplifiedPoints(
    routePoints: RoutePoint[],
    _events: EventPoint[] = [],
    options: CaptureOptions = {}
): Promise<string | null> {
    try {
        logger.info('🔵 Método 4: Simplified Points (CircleMarkers)');

        if (!options.mapElement) {
            throw new Error('Elemento de mapa no disponible');
        }

        // Este método requiere crear un mapa temporal con CircleMarkers
        // Por ahora, usamos html2canvas pero con un enfoque diferente
        // En lugar de capturar el Polyline, capturamos después de convertir a puntos

        // Nota: Este método requiere modificar temporalmente el componente del mapa
        // Por simplicidad, usamos html2canvas normal pero con mejor configuración
        const html2canvas = (await import('html2canvas')).default;
        
        await new Promise(resolve => setTimeout(resolve, 1500));

        const canvas = await html2canvas(options.mapElement, {
            scale: 2,
            useCORS: true,
            allowTaint: true,
            backgroundColor: '#ffffff',
            logging: false,
            onclone: (clonedDoc) => {
                const svgPaths = clonedDoc.querySelectorAll('svg.leaflet-zoom-animated path');
                svgPaths.forEach((path) => {
                    path.style.display = 'none';
                });
            }
        });

        const dataUrl = canvas.toDataURL('image/png');
        if (dataUrl && dataUrl.length > 100) {
            logger.info('✅✅✅ MÉTODO EXITOSO: Simplified Points ✅✅✅', {
                imageSize: dataUrl.length
            });
            return dataUrl;
        }

        throw new Error('No se generó imagen válida');
    } catch (error: unknown) {
        const err = error as Error;
        logger.warn('❌ Método 4 falló: Simplified Points', { error: err?.message || String(error) });
        return null;
    }
}

/**
 * MÉTODO 5: Backend Puppeteer (Navegador headless)
 * Envía coordenadas al backend, backend renderiza en navegador real y captura
 */
export async function captureMethod5_BackendPuppeteer(
    routePoints: RoutePoint[],
    events: EventPoint[] = [],
    options: CaptureOptions = {}
): Promise<string | null> {
    try {
        logger.info('🖥️ Método 5: Backend Puppeteer');

        if (routePoints.length < 2) {
            throw new Error('Se necesitan al menos 2 puntos para la ruta');
        }

        // Usar axios directamente para recibir blob
        const axios = (await import('axios')).default;
        const { API_CONFIG } = await import('../config/api');
        const { authService } = await import('../services/auth');
        
        const token = authService.getToken();
        const response = await axios.post(
            `${API_CONFIG.BASE_URL}/map/render-route`,
            {
                routePoints,
                events,
                width: options.width || 1200,
                height: options.height || 800
            },
            {
                responseType: 'blob',
                headers: {
                    'Authorization': token ? `Bearer ${token}` : '',
                    'Content-Type': 'application/json'
                },
                withCredentials: true
            }
        );

        if (!response.data) {
            throw new Error('Backend no retornó imagen');
        }

        // Convertir blob a data URL
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
                const dataUrl = reader.result as string;
                logger.info('✅✅✅ MÉTODO EXITOSO: Backend Puppeteer ✅✅✅', {
                    imageSize: dataUrl.length
                });
                resolve(dataUrl);
            };
            reader.onerror = () => {
                reject(new Error('Error convirtiendo imagen a data URL'));
            };
            reader.readAsDataURL(response.data);
        });
    } catch (error: unknown) {
        const err = error as Error;
        logger.warn('❌ Método 5 falló: Backend Puppeteer', { error: err?.message || String(error) });
        return null;
    }
}

/**
 * MÉTODO 6: html2canvas con configuración optimizada
 * Versión mejorada del método actual
 */
export async function captureMethod6_Html2CanvasOptimized(
    routePoints: RoutePoint[],
    _events: EventPoint[] = [],
    options: CaptureOptions = {}
): Promise<string | null> {
    try {
        logger.info('📷 Método 5: html2canvas Optimized');

        if (!options.mapElement) {
            throw new Error('Elemento de mapa no disponible');
        }

        const html2canvas = (await import('html2canvas')).default;
        
        // Esperar más tiempo para que todo se estabilice
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Capturar el pane específico
        const mapPane = options.mapElement.querySelector('.leaflet-pane') as HTMLElement;
        const targetElement = mapPane || options.mapElement;

        const canvas = await html2canvas(targetElement, {
            scale: 2,
            useCORS: true,
            allowTaint: true,
            backgroundColor: '#ffffff',
            logging: false,
            foreignObjectRendering: false,
            removeContainer: true,
            windowWidth: options.width || 1200,
            windowHeight: options.height || 800,
            ignoreElements: (element) => {
                return element.tagName === 'IFRAME' ||
                    element.classList?.contains('leaflet-control') ||
                    element.classList?.contains('leaflet-popup') ||
                    element.classList?.contains('leaflet-tooltip');
            }
        });

        const dataUrl = canvas.toDataURL('image/png');
        if (dataUrl && dataUrl.length > 100) {
            logger.info('✅✅✅ MÉTODO EXITOSO: html2canvas Optimized ✅✅✅', {
                imageSize: dataUrl.length
            });
            return dataUrl;
        }

        throw new Error('No se generó imagen válida');
    } catch (error: unknown) {
        const err = error as Error;
        logger.warn('❌ Método 5 falló: html2canvas Optimized', { error: err?.message || String(error) });
        return null;
    }
}

/**
 * Función principal: intenta Backend Static API primero (con polyline de ruta),
 * luego dom-to-image como fallback.
 */
export async function captureWithAllMethods(
    routePoints: RoutePoint[],
    events: EventPoint[] = [],
    options: CaptureOptions = {}
): Promise<string | null> {
    logger.info('📸 Capturando mapa (Backend Static API primero, luego fallbacks)', {
        routePoints: routePoints.length,
        events: events.length
    });

    // 1) Backend genera mapa con polyline de ruta + marcadores (recomendado)
    try {
        const backendResult = await captureMethod1_BackendStaticAPI(routePoints, events, options);
        if (backendResult && backendResult.length > 100) {
            logger.info('✅ Mapa capturado con Backend Static API (incluye línea de recorrido)');
            return backendResult;
        }
    } catch (e) {
        logger.warn('Backend Static API falló, probando dom-to-image', { error: (e as Error)?.message });
    }

    try {
        const result = await captureMethod2_DomToImage(routePoints, events, options);
        
        if (result && result.length > 100) {
            // Verificar que no sea solo un color sólido
            const img = new Image();
            img.src = result;
            await new Promise((resolve, reject) => {
                img.onload = () => {
                    const tempCanvas = document.createElement('canvas');
                    tempCanvas.width = img.width;
                    tempCanvas.height = img.height;
                    const ctx = tempCanvas.getContext('2d');
                    if (ctx) {
                        ctx.drawImage(img, 0, 0);
                        const imageData = ctx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
                        const pixels = imageData.data;
                        
                        // Verificar variación de colores
                        let hasVariation = false;
                        const sampleSize = Math.min(100, pixels.length / 4);
                        const firstPixel = { r: pixels[0], g: pixels[1], b: pixels[2] };
                        
                        for (let i = 4; i < sampleSize * 4; i += 4) {
                            const r = pixels[i];
                            const g = pixels[i + 1];
                            const b = pixels[i + 2];
                            
                            if (Math.abs(r - firstPixel.r) > 10 ||
                                Math.abs(g - firstPixel.g) > 10 ||
                                Math.abs(b - firstPixel.b) > 10) {
                                hasVariation = true;
                                break;
                            }
                        }
                        
                        if (hasVariation) {
                            logger.info('✅✅✅ MÉTODO EXITOSO: dom-to-image ✅✅✅', {
                                method: 'dom-to-image',
                                imageSize: result.length,
                                canvasWidth: img.width,
                                canvasHeight: img.height
                            });
                            resolve(result);
                        } else {
                            logger.warn('⚠️ dom-to-image generó imagen sin variación (posiblemente vacía)');
                            reject(new Error('Imagen sin variación'));
                        }
                    } else {
                        reject(new Error('No se pudo obtener contexto 2D'));
                    }
                };
                img.onerror = () => reject(new Error('Error cargando imagen'));
            });
            
            return result;
        }
        
        throw new Error('dom-to-image no generó imagen válida');
    } catch (error: unknown) {
        const err = error as Error;
        logger.error('❌ Error capturando con dom-to-image', { error: err?.message || String(error) });
        return null;
    }
}
