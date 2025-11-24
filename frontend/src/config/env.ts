import { logger } from '@/utils/logger';
export const getApiBaseUrl = (): string => {
    // Si hay una variable de entorno explícita, usarla
    if (import.meta.env.VITE_API_URL) {
        return import.meta.env.VITE_API_URL;
    }
    
    // En producción (cuando se accede desde el servidor), usar rutas relativas
    if (import.meta.env.PROD || (typeof window !== 'undefined' && window.location.hostname !== 'localhost')) {
        return '/api'; // Rutas relativas - el proxy de Apache2 manejará /api
    }
    
    // En desarrollo local, usar localhost
    const url = 'http://localhost:9998/api';
    logger.warn('VITE_API_URL no está definido, usando http://localhost:9998/api');
    return url;
};
