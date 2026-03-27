/**
 * Cache para gráficas y mapas generados para PDFs
 * 
 * Evita regenerar gráficas y mapas idénticos múltiples veces
 */

import { createLogger } from '../logger';
import { createHash } from 'crypto';

const logger = createLogger('ChartMapCache');

interface CacheEntry {
    buffer: Buffer;
    timestamp: number;
    hits: number;
}

class ChartMapCache {
    private cache: Map<string, CacheEntry> = new Map();
    private readonly MAX_SIZE = 100; // Máximo 100 entradas
    private readonly TTL = 60 * 60 * 1000; // 1 hora

    /**
     * Genera clave de cache para gráfica
     */
    private generateChartKey(config: unknown): string {
        const hash = createHash('md5');
        hash.update(JSON.stringify(config));
        return `chart:${hash.digest('hex')}`;
    }

    /**
     * Genera clave de cache para mapa
     */
    private generateMapKey(lat: number, lon: number, zoom: number, width: number, height: number, markers?: string): string {
        const hash = createHash('md5');
        hash.update(`${lat},${lon},${zoom},${width},${height},${markers || ''}`);
        return `map:${hash.digest('hex')}`;
    }

    /**
     * Limpia entradas expiradas
     */
    private cleanExpired(): void {
        const now = Date.now();
        for (const [key, entry] of this.cache.entries()) {
            if (now - entry.timestamp > this.TTL) {
                this.cache.delete(key);
            }
        }
    }

    /**
     * Limpia entradas menos usadas si el cache está lleno
     */
    private evictIfNeeded(): void {
        if (this.cache.size < this.MAX_SIZE) {
            return;
        }

        // Ordenar por hits (menos usado primero)
        const entries = Array.from(this.cache.entries())
            .sort((a, b) => a[1].hits - b[1].hits);

        // Eliminar el 20% menos usado
        const toRemove = Math.floor(this.cache.size * 0.2);
        for (let i = 0; i < toRemove; i++) {
            this.cache.delete(entries[i][0]);
        }
    }

    /**
     * Obtiene gráfica del cache o null si no existe
     */
    getChart(config: unknown): Buffer | null {
        this.cleanExpired();
        const key = this.generateChartKey(config);
        const entry = this.cache.get(key);

        if (entry) {
            entry.hits++;
            logger.debug('Chart cache hit', { key, hits: entry.hits });
            return entry.buffer;
        }

        logger.debug('Chart cache miss', { key });
        return null;
    }

    /**
     * Guarda gráfica en cache
     */
    setChart(config: unknown, buffer: Buffer): void {
        this.cleanExpired();
        this.evictIfNeeded();

        const key = this.generateChartKey(config);
        this.cache.set(key, {
            buffer,
            timestamp: Date.now(),
            hits: 1
        });

        logger.debug('Chart cached', { key, size: buffer.length });
    }

    /**
     * Obtiene mapa del cache o null si no existe
     */
    getMap(lat: number, lon: number, zoom: number, width: number, height: number, markers?: string): Buffer | null {
        this.cleanExpired();
        const key = this.generateMapKey(lat, lon, zoom, width, height, markers);
        const entry = this.cache.get(key);

        if (entry) {
            entry.hits++;
            logger.debug('Map cache hit', { key, hits: entry.hits });
            return entry.buffer;
        }

        logger.debug('Map cache miss', { key });
        return null;
    }

    /**
     * Guarda mapa en cache
     */
    setMap(lat: number, lon: number, zoom: number, width: number, height: number, buffer: Buffer, markers?: string): void {
        this.cleanExpired();
        this.evictIfNeeded();

        const key = this.generateMapKey(lat, lon, zoom, width, height, markers);
        this.cache.set(key, {
            buffer,
            timestamp: Date.now(),
            hits: 1
        });

        logger.debug('Map cached', { key, size: buffer.length });
    }

    /**
     * Limpia todo el cache
     */
    clear(): void {
        this.cache.clear();
        logger.info('Chart/Map cache cleared');
    }

    /**
     * Obtiene estadísticas del cache
     */
    getStats(): { size: number; maxSize: number; ttl: number } {
        return {
            size: this.cache.size,
            maxSize: this.MAX_SIZE,
            ttl: this.TTL
        };
    }
}

// Singleton
export const chartMapCache = new ChartMapCache();
