/**
 * KPICacheService — Cache optimizado para KPIs
 * 
 * @module services/kpi/KPICacheService
 */

import { createLogger } from '../../utils/logger';

const logger = createLogger('KPICacheService');

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

export class KPICacheService {
  private cache: Map<string, CacheEntry<any>> = new Map();
  private defaultTTL: number = 3600; // 1 hour in seconds

  /**
   * Get value from cache
   */
  async get<T>(key: string): Promise<T | null> {
    const entry = this.cache.get(key);
    
    if (!entry) {
      return null;
    }

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }

    return entry.data as T;
  }

  /**
   * Set value in cache with TTL
   */
  async set<T>(key: string, data: T, ttl?: number): Promise<void> {
    const expiresAt = Date.now() + (ttl || this.defaultTTL) * 1000;
    
    this.cache.set(key, {
      data,
      expiresAt,
    });

    logger.debug('Cache set', { key, ttl: ttl || this.defaultTTL });
  }

  /**
   * Delete value from cache
   */
  async delete(key: string): Promise<void> {
    this.cache.delete(key);
  }

  /**
   * Clear all cache
   */
  async clear(): Promise<void> {
    this.cache.clear();
    logger.info('Cache cleared');
  }

  /**
   * Get cache stats
   */
  getStats(): { size: number; keys: string[] } {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys()),
    };
  }
}

export const kpiCacheService = new KPICacheService();
