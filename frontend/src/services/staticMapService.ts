import { isAxiosError } from 'axios';
import { apiService as _apiService } from './api';
import { logger } from '../utils/logger';
import { API_CONFIG } from '../config/api';
import { authService } from './auth';

export interface RoutePoint {
    lat: number;
    lng: number;
}

export interface EventPoint {
    lat: number;
    lng: number;
    type?: string;
    severity?: string;
}

export interface StaticMapRequest {
    routePoints: RoutePoint[];
    events?: EventPoint[];
    width?: number;
    height?: number;
    zoom?: number;
    startPoint?: RoutePoint;
    endPoint?: RoutePoint;
}

/**
 * Servicio para generar mapas estáticos con rutas desde el backend
 */
export const staticMapService = {
    /**
     * Genera una imagen estática de mapa con ruta
     * @param request Datos de la ruta y eventos
     * @returns Data URL de la imagen PNG
     */
    async generateStaticRouteMap(request: StaticMapRequest): Promise<string | null> {
        try {
            logger.info('📸 Generando mapa estático desde backend', {
                routePoints: request.routePoints.length,
                events: request.events?.length || 0,
                width: request.width || 1200,
                height: request.height || 800
            });

            // Usar axios directamente para recibir blob
            const axios = (await import('axios')).default;
            const { API_CONFIG } = await import('../config/api');
            const { authService } = await import('./auth');
            
            const token = authService.getToken();
            const response = await axios.post(
                `${API_CONFIG.BASE_URL}/map/static-route`,
                {
                    routePoints: request.routePoints,
                    events: request.events || [],
                    width: request.width || 1200,
                    height: request.height || 800,
                    zoom: request.zoom,
                    startPoint: request.startPoint,
                    endPoint: request.endPoint
                },
                {
                    responseType: 'blob', // Importante: recibir como blob para imagen
                    headers: {
                        'Authorization': token ? `Bearer ${token}` : '',
                        'Content-Type': 'application/json'
                    },
                    withCredentials: true
                }
            );

            if (!response.data) {
                logger.warn('Backend no retornó imagen');
                return null;
            }

            // Convertir blob a data URL
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                    const dataUrl = reader.result as string;
                    logger.info('✅ Mapa estático generado exitosamente', {
                        dataUrlLength: dataUrl.length
                    });
                    resolve(dataUrl);
                };
                reader.onerror = () => {
                    logger.error('Error leyendo blob de imagen');
                    reject(new Error('Error convirtiendo imagen a data URL'));
                };
                reader.readAsDataURL(response.data);
            });
        } catch (error: unknown) {
            const err = error as Error & { response?: { status?: number; data?: unknown } };
            logger.error('Error generando mapa estático desde backend', {
                error: err?.message || String(error),
                status: err?.response?.status,
                data: err?.response?.data
            });
            return null;
        }
    },

    /**
     * Obtiene imagen estática de mapa desde el backend (tiles gratuitos Carto/OSM).
     * Usado por PDF de Velocidad y Puntos Críticos cuando html2canvas falla por CORS.
     */
    async getStaticImage(params: {
        center: [number, number];
        zoom?: number;
        width?: number;
        height?: number;
        markers?: Array<{ lat: number; lng: number; label?: number | string }>;
    }): Promise<string | null> {
        // #region agent log
        // #endregion
        const [lat, lng] = params.center;
        const zoom = params.zoom ?? 13;
        const width = params.width ?? 800;
        const height = params.height ?? 500;
        const markers = params.markers ?? [];
        const search = new URLSearchParams({
            lat: String(lat),
            lon: String(lng),
            zoom: String(zoom),
            width: String(width),
            height: String(height)
        });
        if (markers.length > 0) {
            search.set('markers', JSON.stringify(markers.slice(0, 150)));
        }
        const base = API_CONFIG.BASE_URL || '';
        const fullUrl = base ? `${base}/api/map/static-image?${search.toString()}` : `/api/map/static-image?${search.toString()}`;
        const token = authService.getToken();
        // #region agent log
        // #endregion
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 60000);
            const response = await fetch(fullUrl, {
                method: 'GET',
                credentials: 'include',
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                signal: controller.signal
            });
            clearTimeout(timeoutId);
            logger.info('Mapa estatico: respuesta backend', {
                status: response.status,
                ok: response.ok,
                contentType: response.headers.get('content-type'),
                url: fullUrl.substring(0, 80)
            });
            // #region agent log
            // #endregion
            if (!response.ok) {
                const text = await response.text();
                logger.warn('Mapa estatico: backend no OK', {
                    status: response.status,
                    bodyPreview: text.substring(0, 200)
                });
                return null;
            }
            const blob = await response.blob();
            // #region agent log
            // #endregion
            if (!blob || blob.size === 0) {
                logger.warn('Mapa estatico: blob vacio');
                return null;
            }
            if (blob.type && !blob.type.startsWith('image/')) {
                logger.warn('Mapa estatico: cuerpo no es imagen', { blobType: blob.type });
                return null;
            }
            const blobToUse = blob.type && blob.type.startsWith('image/')
                ? blob
                : new Blob([blob], { type: 'image/png' });
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onloadend = () => {
                    const dataUrl = reader.result as string;
                    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
                        logger.warn('Mapa estatico: data URL no valida', {
                            prefix: dataUrl ? dataUrl.substring(0, 50) : '(null)'
                        });
                        resolve(null);
                        return;
                    }
                    resolve(dataUrl);
                };
                reader.onerror = () => reject(new Error('Error leyendo imagen'));
                reader.readAsDataURL(blobToUse);
            });
        } catch (error: unknown) {
            // #region agent log
            // #endregion
            logger.warn('Error obteniendo mapa estatico desde backend', {
                error: error instanceof Error ? error.message : String(error),
                url: fullUrl.substring(0, 80)
            });
            return null;
        }
    }
};

