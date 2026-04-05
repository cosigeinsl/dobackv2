/**
 * ⚠️ DEPRECATED - Usar UnifiedCacheService
 * 
 * Este servicio ahora redirige a UnifiedCacheService
 * Manteniéndose solo para retrocompatibilidad
 * 
 * @deprecated Usar unifiedCache.get('ai', key) desde v1.0.0 (2026-01-11)
 */

import { unifiedCache } from './UnifiedCacheService';
import { logger } from '../utils/logger';
import { prisma } from '../lib/prisma';

interface CacheEntry {
    id: string;
    key: string;
    data: unknown;
    expiresAt: Date;
    createdAt: Date;
}

/**
 * @deprecated Usar UnifiedCacheService directamente
 */
export class AICacheService {
    private static readonly CACHE_TTL_HOURS = 24; // Cache válido por 24 horas
    private static readonly CACHE_TTL_MS = AICacheService.CACHE_TTL_HOURS * 60 * 60 * 1000;

    /**
     * Genera una clave de caché basada en los parámetros del análisis
     */
    private static generateCacheKey(organizationId: string, analysisType: string, params: Record<string, unknown>): string {
        const sortedParams = JSON.stringify(params, Object.keys(params).sort());
        return `${organizationId}:${analysisType}:${Buffer.from(sortedParams).toString('base64')}`;
    }

    /**
     * Obtiene datos del caché si están disponibles y no han expirado
     * @deprecated Ahora redirige a UnifiedCacheService
     */
    static async getFromCache(organizationId: string, analysisType: string, params: Record<string, unknown>): Promise<unknown | null> {
        try {
            const cacheKey = this.generateCacheKey(organizationId, analysisType, params);
            
            // Usar caché unificado
            const cached = await unifiedCache.get<any>('ai', cacheKey);
            
            if (cached) {
                logger.info('Datos obtenidos del caché unificado', { organizationId, analysisType, cacheKey });
            }
            
            return cached;

        } catch (error) {
            logger.error('Error obteniendo del caché', { error, organizationId, analysisType });
            return null;
        }
    }

    /**
     * Guarda datos en el caché
     * @deprecated Ahora redirige a UnifiedCacheService
     */
    static async saveToCache(organizationId: string, analysisType: string, params: Record<string, unknown>, data: unknown): Promise<void> {
        try {
            const cacheKey = this.generateCacheKey(organizationId, analysisType, params);

            // Guardar en caché unificado
            await unifiedCache.set('ai', cacheKey, data);

            logger.info('Datos guardados en caché unificado', { organizationId, analysisType, cacheKey });
        } catch (error) {
            logger.error('Error guardando en caché', { error, organizationId, analysisType });
        }
    }

    /**
     * Limpia el caché expirado
     */
    static async clearExpiredCache(): Promise<void> {
        try {
            const expiredDate = new Date(Date.now() - this.CACHE_TTL_MS);

            const deleted = await prisma.sugerenciaIA.deleteMany({
                where: {
                    tipo: {
                        startsWith: 'cache_'
                    },
                    generadoEn: {
                        lt: expiredDate
                    }
                }
            });

            if (deleted.count > 0) {
                logger.info('Caché expirado limpiado', { deletedCount: deleted.count });
            }
        } catch (error) {
            logger.error('Error limpiando caché expirado', { error });
        }
    }

    /**
     * Invalida caché específico para una organización
     */
    static async invalidateCache(organizationId: string, analysisType?: string): Promise<void> {
        try {
            const whereClause: Record<string, unknown> = {
                tipo: {
                    startsWith: 'cache_'
                }
            };

            if (analysisType) {
                whereClause.tipo = `cache_${analysisType}`;
            }

            const deleted = await prisma.sugerenciaIA.deleteMany({
                where: whereClause
            });

            logger.info('Caché invalidado', { organizationId, analysisType, deletedCount: deleted.count });
        } catch (error) {
            logger.error('Error invalidando caché', { error, organizationId, analysisType });
        }
    }

    /**
     * Obtiene estadísticas del caché
     */
    static async getCacheStats(): Promise<any> {
        try {
            const totalCacheEntries = await prisma.sugerenciaIA.count({
                where: {
                    tipo: {
                        startsWith: 'cache_'
                    }
                }
            });

            const expiredCacheEntries = await prisma.sugerenciaIA.count({
                where: {
                    tipo: {
                        startsWith: 'cache_'
                    },
                    generadoEn: {
                        lt: new Date(Date.now() - this.CACHE_TTL_MS)
                    }
                }
            });

            const cacheByType = await prisma.sugerenciaIA.groupBy({
                by: ['tipo'],
                where: {
                    tipo: {
                        startsWith: 'cache_'
                    }
                },
                _count: {
                    id: true
                }
            });

            return {
                totalEntries: totalCacheEntries,
                expiredEntries: expiredCacheEntries,
                validEntries: totalCacheEntries - expiredCacheEntries,
                entriesByType: cacheByType.reduce((acc, group) => {
                    acc[group.tipo] = group._count.id;
                    return acc;
                }, {} as Record<string, number>),
                ttlHours: this.CACHE_TTL_HOURS
            };
        } catch (error) {
            logger.error('Error obteniendo estadísticas del caché', { error });
            return null;
        }
    }
}
