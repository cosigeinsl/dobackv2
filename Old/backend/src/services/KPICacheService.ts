/**
 * 📦 SERVICIO DE CACHÉ PARA KPIs
 * 
 * Optimiza performance de cálculos KPI evitando recalcular datos que no cambian frecuentemente.
 * 
 * Estrategia:
 * - Cache en Redis con TTL de 5 minutos (persistente y compartido)
 * - Key basada en filtros (organizationId, vehicleIds, from, to)
 * - Invalidación automática en uploads
 * 
 * ✅ MIGRADO A REDIS - Persistente y compartido entre instancias
 */

import { createLogger } from '../utils/logger';
import { redisService } from './redisService';

const logger = createLogger('KPICache');

export class KPICacheService {
    private readonly TTL = 5 * 60; // 5 minutos (en segundos para Redis)

    /**
     * Genera key de cache basada en filtros
     */
    private generateCacheKey(filters: {
        organizationId: string;
        from?: Date;
        to?: Date;
        vehicleIds?: string[];
    }): string {
        const parts = [
            filters.organizationId,
            filters.from?.toISOString() || 'no-from',
            filters.to?.toISOString() || 'no-to',
            filters.vehicleIds?.sort().join(',') || 'all-vehicles'
        ];

        return parts.join('|');
    }

    /**
     * Obtener del caché si existe y es válido (desde Redis)
     */
    async get(filters: {
        organizationId: string;
        from?: Date;
        to?: Date;
        vehicleIds?: string[];
    }): Promise<unknown | null> {
        const key = `kpi:${this.generateCacheKey(filters)}`;
        
        try {
            const data = await redisService.get(key);
            if (data) {
                logger.info('Cache hit', { key });
                return data;
            }
            logger.debug('Cache miss', { key });
            return null;
        } catch (error: unknown) {
            logger.error('Error obteniendo de KPICache', { key, error: error instanceof Error ? error.message : String(error) });
            return null;
        }
    }

    /**
     * Guardar en caché (en Redis)
     */
    async set(
        filters: {
            organizationId: string;
            from?: Date;
            to?: Date;
            vehicleIds?: string[];
        },
        data: unknown
    ): Promise<void> {
        const key = `kpi:${this.generateCacheKey(filters)}`;
        
        try {
            await redisService.set(key, data, { ttl: this.TTL });
            logger.info('Datos guardados en cache', { key });
        } catch (error: unknown) {
            logger.error('Error guardando en KPICache', { key, error: error instanceof Error ? error.message : String(error) });
        }
    }

    /**
     * Invalidar cache de una organización
     */
    async invalidate(organizationId: string): Promise<void> {
        try {
            const pattern = `kpi:${organizationId}*`;
            const keys = await redisService.keys(pattern);
            
            for (const key of keys) {
                await redisService.del(key);
            }
            
            logger.info('Cache invalidado', { organizationId, deleted: keys.length });
        } catch (error: unknown) {
            logger.error('Error invalidando cache', { organizationId, error: error instanceof Error ? error.message : String(error) });
        }
    }

    async invalidateAllByOrg(organizationId: string): Promise<void> {
        await this.invalidate(organizationId);
    }

    /**
     * Limpiar entradas expiradas (Redis maneja expiración automáticamente)
     */
    private async cleanup(): Promise<void> {
        // Redis maneja la expiración automáticamente, no es necesario limpiar manualmente
        logger.debug('Redis maneja expiración automáticamente');
    }

    /**
     * Limpiar todo el cache
     */
    async clear(): Promise<void> {
        try {
            const keys = await redisService.keys('kpi:*');
            for (const key of keys) {
                await redisService.del(key);
            }
            logger.info('Cache limpiado completamente', { entriesDeleted: keys.length });
        } catch (error: unknown) {
            logger.error('Error limpiando cache', { error: error instanceof Error ? error.message : String(error) });
        }
    }

    /**
     * Estadísticas del cache
     */
    async getStats(): Promise<{
        entries: number;
        oldestEntry: number | null;
        newestEntry: number | null;
        totalSize: number;
    }> {
        try {
            const keys = await redisService.keys('kpi:*');
            const stats = await redisService.getStats();
            
            return {
                entries: keys.length,
                oldestEntry: null, // Redis no almacena timestamp de creación
                newestEntry: null,
                totalSize: stats.dbSize || keys.length
            };
        } catch (error: unknown) {
            logger.error('Error obteniendo estadísticas de cache', { error: error instanceof Error ? error.message : String(error) });
            return {
                entries: 0,
                oldestEntry: null,
                newestEntry: null,
                totalSize: 0
            };
        }
    }
}

export const kpiCacheService = new KPICacheService();

