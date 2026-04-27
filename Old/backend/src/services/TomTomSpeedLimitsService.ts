import { createLogger } from '../utils/logger';

const logger = createLogger('TomTomSpeedLimits');

export interface SpeedLimitResult {
    lat: number;
    lon: number;
    speedLimit: number; // km/h
    roadType: string;
    source: string; // 'tomtom' | 'cache' | 'static'
    timestamp: Date;
}

export interface SpeedExcess {
    timestamp: Date;
    lat: number;
    lon: number;
    velocidad: number;
    limite: number;
    exceso: number;
    rotativoOn: boolean;
    clave?: number;
    severidad: string; // Basada en % de exceso
}

/**
 * Servicio de Límites de Velocidad usando límites estáticos
 * 
 * ✅ CAMBIO: TomTom deshabilitado permanentemente (según solicitud del usuario)
 * - Siempre usa límite estático (80 km/h por defecto para camiones en España)
 * - Implementa caché para mejorar performance
 */
export class TomTomSpeedLimitsService {
    private cache: Map<string, SpeedLimitResult> = new Map();
    private readonly CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 días para límites estáticos
    // ✅ CAMBIO: TomTom deshabilitado permanentemente - no se necesita circuit breaker

    /**
     * Obtiene el límite de velocidad para un punto usando límite estático
     * 
     * ✅ CAMBIO: TomTom deshabilitado permanentemente - siempre usar límite estático
     * (según solicitud del usuario)
     */
    async obtenerLimiteVelocidad(lat: number, lon: number): Promise<SpeedLimitResult> {
        const cacheKey = `${lat.toFixed(4)}_${lon.toFixed(4)}`;

        // 1. Verificar caché
        const cached = this.cache.get(cacheKey);
        if (cached && (Date.now() - cached.timestamp.getTime()) < this.CACHE_TTL) {
            return { ...cached, source: 'cache' };
        }

        // ✅ CAMBIO: Siempre usar límite estático (TomTom deshabilitado permanentemente)
            const fallback = this.obtenerLimiteEstatico(lat, lon);
            this.cache.set(cacheKey, fallback);
            return { ...fallback, source: 'static' };
    }

    /**
     * Límites estáticos de fallback (España - Camiones)
     */
    private obtenerLimiteEstatico(lat: number, lon: number): SpeedLimitResult {
        // Límites genéricos para camiones en España
        // TODO: Mejorar con base de datos de vías clasificadas

        return {
            lat,
            lon,
            speedLimit: 80, // Convencional por defecto
            roadType: 'convencional',
            source: 'static',
            timestamp: new Date()
        };
    }

    // Nota: funciones avanzadas de detección por sesión usando TomTom se implementan
    // en servicios especializados y no se exponen aquí para evitar dependencias cíclicas.

    /**
     * Limpia la caché de límites de velocidad
     */
    limpiarCache(): void {
        this.cache.clear();
        logger.info('Caché de límites de velocidad limpiada');
    }
}

export const tomtomSpeedLimitsService = new TomTomSpeedLimitsService();

