/**
 * Servicio de Caché para Reportes
 * 
 * Cachea datos de sesiones y métricas para optimizar generación de reportes
 * TTL configurable por tipo de dato
 * 
 * ✅ MIGRADO A REDIS - Persistente y compartido entre instancias
 */

import { logger } from '../logger';
import { redisService } from '../../services/redisService';

export class ReportCache {
    private static readonly DEFAULT_TTL = 5 * 60; // 5 minutos por defecto (en segundos para Redis)
    private static readonly SESSION_DATA_TTL = 10 * 60; // 10 minutos para datos de sesión
    private static readonly METRICS_TTL = 15 * 60; // 15 minutos para métricas
    private static readonly CHART_TTL = 30 * 60; // 30 minutos para gráficas

    /**
     * Obtiene un valor del caché (desde Redis)
     */
    static async get<T>(key: string): Promise<T | null> {
        try {
            const data = await redisService.get<T>(key);
            if (data) {
                logger.debug('ReportCache hit', { key });
            }
            return data;
        } catch (error: unknown) {
            logger.error('Error obteniendo de ReportCache', { key, error: (error as Error).message });
            return null;
        }
    }

    /**
     * Guarda un valor en el caché (en Redis)
     */
    static async set<T>(key: string, data: T, ttl?: number): Promise<void> {
        try {
            // Convertir TTL de milisegundos a segundos si se proporciona
            const ttlSeconds = ttl ? Math.floor(ttl / 1000) : this.DEFAULT_TTL;
            await redisService.set(key, data, { ttl: ttlSeconds });
            logger.debug('ReportCache set', { key, ttl: ttlSeconds });
        } catch (error: unknown) {
            logger.error('Error guardando en ReportCache', { key, error: (error as Error).message });
        }
    }

    /**
     * Cachea datos de sesión
     */
    static async cacheSessionData(sessionId: string, data: unknown): Promise<void> {
        const key = `session:${sessionId}`;
        await this.set(key, data, this.SESSION_DATA_TTL * 1000); // Convertir a ms
        logger.debug('Datos de sesión cacheados', { sessionId, key });
    }

    /**
     * Obtiene datos de sesión del caché
     */
    static async getSessionData(sessionId: string): Promise<unknown | null> {
        const key = `session:${sessionId}`;
        return await this.get(key);
    }

    /**
     * Cachea métricas de sesión
     */
    static async cacheSessionMetrics(sessionId: string, metrics: unknown): Promise<void> {
        const key = `metrics:${sessionId}`;
        await this.set(key, metrics, this.METRICS_TTL * 1000); // Convertir a ms
        logger.debug('Métricas de sesión cacheadas', { sessionId, key });
    }

    /**
     * Obtiene métricas de sesión del caché
     */
    static async getSessionMetrics(sessionId: string): Promise<unknown | null> {
        const key = `metrics:${sessionId}`;
        return await this.get(key);
    }

    /**
     * Cachea gráfica generada
     * ✅ MEJORA: Convierte Buffer a base64 para serialización correcta en Redis
     */
    static async cacheChart(chartKey: string, chartBuffer: Buffer): Promise<void> {
        const key = `chart:${chartKey}`;
        // ✅ Convertir Buffer a base64 para serialización correcta
        const base64Data = chartBuffer.toString('base64');
        await this.set(key, { type: 'buffer', data: base64Data }, this.CHART_TTL * 1000); // Convertir a ms
        logger.debug('Gráfica cacheada', { chartKey, size: chartBuffer.length });
    }

    /**
     * Obtiene gráfica del caché
     * ✅ MEJORA: Convierte base64 de vuelta a Buffer
     */
    static async getChart(chartKey: string): Promise<Buffer | null> {
        const key = `chart:${chartKey}`;
        const cached = await this.get<{ type: string; data: string }>(key);
        
        if (!cached) {
            return null;
        }

        // ✅ Si es un Buffer serializado, convertir de base64
        if (cached.type === 'buffer' && cached.data) {
            try {
                return Buffer.from(cached.data, 'base64');
            } catch (error: unknown) {
                logger.error('Error convirtiendo base64 a Buffer', { chartKey, error: (error as Error).message });
                return null;
            }
        }

        // ✅ Fallback: intentar como Buffer directo (compatibilidad)
        if (Buffer.isBuffer(cached)) {
            return cached as unknown as Buffer;
        }

        return null;
    }

    /**
     * Genera clave para gráfica basada en datos
     */
    static generateChartKey(
        type: 'si' | 'roll-pitch' | 'angular-velocity',
        sessionId: string,
        dataHash: string
    ): string {
        return `${type}:${sessionId}:${dataHash}`;
    }

    /**
     * Genera hash simple de datos para usar como clave
     */
    static hashData(data: unknown): string {
        const str = JSON.stringify(data);
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32bit integer
        }
        return Math.abs(hash).toString(36);
    }

    /**
     * Limpia entradas expiradas del caché (Redis maneja expiración automáticamente)
     */
    static async cleanExpired(): Promise<void> {
        // Redis maneja la expiración automáticamente, no es necesario limpiar manualmente
        logger.debug('Redis maneja expiración automáticamente');
    }

    /**
     * Limpia todo el caché de reportes
     */
    static async clear(): Promise<void> {
        try {
            const keys = await redisService.keys('session:*');
            const metricsKeys = await redisService.keys('metrics:*');
            const chartKeys = await redisService.keys('chart:*');
            const allKeys = [...keys, ...metricsKeys, ...chartKeys];
            
            for (const key of allKeys) {
                await redisService.del(key);
            }
            
            logger.info('Caché de reportes limpiado completamente', { count: allKeys.length });
        } catch (error: unknown) {
            logger.error('Error limpiando caché de reportes', { error: (error as Error).message });
        }
    }

    /**
     * Obtiene estadísticas del caché
     */
    static async getStats(): Promise<{
        size: number;
        entries: Array<{ key: string; age: number; ttl: number }>;
    }> {
        try {
            const keys = await redisService.keys('session:*');
            const metricsKeys = await redisService.keys('metrics:*');
            const chartKeys = await redisService.keys('chart:*');
            const allKeys = [...keys, ...metricsKeys, ...chartKeys];
            
            const entries = allKeys.map((key) => {
                // Redis maneja TTL automáticamente, no necesitamos obtenerlo aquí
                return {
                    key,
                    age: 0, // Redis no almacena timestamp de creación
                    ttl: 0 // TTL se maneja automáticamente por Redis
                };
            });

            return {
                size: allKeys.length,
                entries
            };
        } catch (error: unknown) {
            logger.error('Error obteniendo estadísticas de caché', { error: (error as Error).message });
            return { size: 0, entries: [] };
        }
    }
}
