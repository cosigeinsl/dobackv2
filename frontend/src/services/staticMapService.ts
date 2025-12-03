import { apiService } from './api';
import { logger } from '../utils/logger';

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
        } catch (error: any) {
            logger.error('Error generando mapa estático desde backend', {
                error: error?.message || error,
                status: error?.response?.status,
                data: error?.response?.data
            });
            return null;
        }
    }
};

