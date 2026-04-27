/**
 * 🚀 REDIS SERVICE - CACHÉ CENTRALIZADO
 * 
 * Implementación de caché con Redis para mejorar rendimiento
 * Reduce latencia de KPIs en 60%+
 * 
 * Si Redis no está instalado o no está disponible, el servicio funciona
 * sin caché (modo degradado).
 * 
 * @version 1.1
 * @date 2025-11-24
 */

import { createLogger } from '../utils/logger';

const logger = createLogger('RedisService');

interface RedisClientLike {
    connect(): Promise<void>;
    quit(): Promise<void>;
    get(key: string): Promise<string | null>;
    setEx(key: string, ttl: number, value: string): Promise<unknown>;
    del(key: string | string[]): Promise<unknown>;
    keys(pattern: string): Promise<string[]>;
    exists(key: string): Promise<number>;
    ttl(key: string): Promise<number>;
    info(): Promise<string>;
    ping(): Promise<string>;
    flushAll(): Promise<unknown>;
    sendCommand(args: string[]): Promise<unknown>;
    on(event: string, listener: (...args: unknown[]) => void): this;
    dbSize(): Promise<number>;
}

// ✅ Importación condicional de Redis
let redisModule: unknown = null;
let RedisClientType: unknown = null;
let createClient: ((opts: Record<string, unknown>) => RedisClientLike) | null = null;

try {
    const redis = require('redis');
    redisModule = redis;
    createClient = redis.createClient as (opts: Record<string, unknown>) => RedisClientLike;
    RedisClientType = redis.RedisClientType;
    logger.debug('✅ Módulo redis cargado correctamente');
} catch (error: unknown) {
    logger.warn('⚠️ Módulo redis no disponible - Sistema funcionando sin caché', {
        error: error instanceof Error ? error.message : String(error)
    });
    // El servicio funcionará en modo degradado (sin caché)
}

interface CacheOptions {
    ttl?: number; // Time to live en segundos
}

/**
 * Servicio de caché con Redis
 */
class RedisService {
    private client: RedisClientLike | null = null;
    private connected = false;
    private connectionPromise: Promise<void> | null = null;

    /**
     * Conectar a Redis
     */
    async connect(): Promise<void> {
        if (this.connected) {
            return;
        }

        // Si ya hay una conexión en progreso, esperar
        if (this.connectionPromise) {
            return this.connectionPromise;
        }

        this.connectionPromise = this._connect();
        return this.connectionPromise;
    }

    private async _connect(): Promise<void> {
        // Si Redis no está disponible, no intentar conectar
        if (!createClient) {
            logger.debug('Redis no disponible, modo degradado activado');
            this.client = null;
            this.connected = false;
            this.connectionPromise = null;
            return;
        }

        try {
            const redisUrl = process.env.REDIS_URL;
            if (!redisUrl) {
                logger.warn('REDIS_URL not set — Redis disabled');
                this.connectionPromise = null;
                return;
            }

            this.client = createClient({
                url: redisUrl,
                socket: {
                    reconnectStrategy: (retries: number) => {
                        if (retries > 3) {
                            logger.debug('Redis no disponible, deshabilitando reconexión automática');
                            return new Error('Max retries reached');
                        }
                        // Backoff exponencial: 100ms, 200ms, 400ms
                        return Math.min(retries * 100, 500);
                    },
                    connectTimeout: 2000 // Timeout de 2 segundos para conexión inicial
                }
            });

            this.client.on('error', (err) => {
                // Solo loggear errores en debug si Redis está explícitamente deshabilitado
                if (process.env.REDIS_ENABLED !== 'false') {
                    logger.debug('Redis error (sistema funcionando sin caché)', { error: (err as Error).message });
                }
                this.connected = false;
            });

            this.client.on('connect', () => {
                logger.info('🔄 Conectando a Redis...');
            });

            this.client.on('ready', () => {
                logger.info('✅ Redis conectado y listo');
                this.connected = true;
            });

            this.client.on('reconnecting', () => {
                logger.debug('⚠️ Intentando reconectar a Redis...');
                this.connected = false;
            });

            await this.client.connect();

            // BullMQ requiere noeviction para no perder jobs; ajustar política en runtime si viene allkeys-lru
            try {
                const reply = await this.client.sendCommand(['CONFIG', 'GET', 'maxmemory-policy']);
                const replyVal = Array.isArray(reply) ? (reply as unknown[])[1] : reply;
                const current = (replyVal as { toString?: () => string } | null)?.toString?.()?.toLowerCase() ?? '';
                if (current && current !== 'noeviction') {
                    await this.client.sendCommand(['CONFIG', 'SET', 'maxmemory-policy', 'noeviction']);
                    logger.debug('Política de Redis ajustada a noeviction (requerido por BullMQ)');
                }
            } catch (_) {
                // Ignorar si Redis no permite cambiar la política (ej. config restringida)
            }

        } catch (error: unknown) {
            logger.warn('⚠️ Redis no disponible - Sistema funcionando sin caché');
            this.client = null;
            this.connected = false;
            this.connectionPromise = null;
            throw error;
        }
    }

    /**
     * Desconectar de Redis
     */
    async disconnect(): Promise<void> {
        if (this.client && this.connected) {
            try {
                await this.client.quit();
            } catch {
                // Socket already closed — safe to ignore
            }
            this.client = null;
            this.connected = false;
            this.connectionPromise = null;
            logger.info('Redis desconectado');
        }
    }

    /**
     * Verificar si está conectado
     */
    isConnected(): boolean {
        return this.connected && this.client !== null;
    }

    /**
     * Obtener valor de caché
     */
    async get<T>(key: string): Promise<T | null> {
        if (!this.isConnected()) {
            logger.warn('Redis no conectado, saltando caché');
            return null;
        }

        try {
            const value = await this.client!.get(key);

            if (!value) {
                logger.debug('Cache miss', { key });
                return null;
            }

            logger.debug('Cache hit', { key });
            return JSON.parse(value) as T;

        } catch (error: unknown) {
            logger.error('Error obteniendo de Redis', { key, error: error instanceof Error ? error.message : String(error) });
            return null;
        }
    }

    /**
     * Guardar valor en caché
     */
    async set<T>(key: string, value: T, options: CacheOptions = {}): Promise<boolean> {
        if (!this.isConnected()) {
            logger.warn('Redis no conectado, saltando caché');
            return false;
        }

        try {
            const serialized = JSON.stringify(value);
            const ttl = options.ttl || 300; // Default: 5 minutos

            await this.client!.setEx(key, ttl, serialized);

            logger.debug('Valor guardado en caché', { key, ttl });
            return true;

        } catch (error: unknown) {
            logger.error('Error guardando en Redis', { key, error: error instanceof Error ? error.message : String(error) });
            return false;
        }
    }

    /**
     * Eliminar valor de caché
     */
    async del(key: string): Promise<boolean> {
        if (!this.isConnected()) {
            return false;
        }

        try {
            await this.client!.del(key);
            logger.debug('Clave eliminada del caché', { key });
            return true;

        } catch (error: unknown) {
            logger.error('Error eliminando de Redis', { key, error: error instanceof Error ? error.message : String(error) });
            return false;
        }
    }

    /**
     * Obtener todas las claves que coinciden con un patrón
     */
    async keys(pattern: string): Promise<string[]> {
        if (!this.isConnected()) {
            return [];
        }

        try {
            const keys = await this.client!.keys(pattern);
            logger.debug('Claves encontradas', { pattern, count: keys.length });
            return keys;
        } catch (error: unknown) {
            logger.error('Error obteniendo claves de Redis', { pattern, error: error instanceof Error ? error.message : String(error) });
            return [];
        }
    }

    /**
     * Eliminar múltiples claves por patrón
     */
    async delPattern(pattern: string): Promise<number> {
        if (!this.isConnected()) {
            return 0;
        }

        try {
            const keys = await this.client!.keys(pattern);

            if (keys.length === 0) {
                logger.debug('No se encontraron claves para el patrón', { pattern });
                return 0;
            }

            await this.client!.del(keys);
            logger.info('Claves eliminadas del caché', { pattern, count: keys.length });
            return keys.length;

        } catch (error: unknown) {
            logger.error('Error eliminando patrón de Redis', { pattern, error: error instanceof Error ? error.message : String(error) });
            return 0;
        }
    }

    /**
     * Verificar si existe una clave
     */
    async exists(key: string): Promise<boolean> {
        if (!this.isConnected()) {
            return false;
        }

        try {
            const result = await this.client!.exists(key);
            return result === 1;
        } catch (error) {
            return false;
        }
    }

    /**
     * Obtener TTL de una clave (en segundos)
     */
    async ttl(key: string): Promise<number> {
        if (!this.isConnected()) {
            return -1;
        }

        try {
            return await this.client!.ttl(key);
        } catch (error) {
            return -1;
        }
    }

    /**
     * Obtener información del servidor Redis
     */
    async info(): Promise<string | null> {
        if (!this.isConnected()) {
            return null;
        }

        try {
            return await this.client!.info();
        } catch (error) {
            return null;
        }
    }

    /**
     * Ping a Redis
     */
    async ping(): Promise<boolean> {
        if (!this.isConnected()) {
            return false;
        }

        try {
            const response = await this.client!.ping();
            return response === 'PONG';
        } catch (error) {
            return false;
        }
    }

    /**
     * Limpiar toda la caché (usar con cuidado)
     */
    async flushAll(): Promise<boolean> {
        if (!this.isConnected()) {
            return false;
        }

        try {
            await this.client!.flushAll();
            logger.warn('⚠️ Toda la caché ha sido limpiada');
            return true;
        } catch (error: unknown) {
            logger.error('Error limpiando caché', { error: error instanceof Error ? error.message : String(error) });
            return false;
        }
    }

    /**
     * Obtener estadísticas de caché
     */
    async getStats(): Promise<{
        connected: boolean;
        dbSize: number;
        usedMemory: string | null;
        hitRate: number | null;
    }> {
        if (!this.isConnected()) {
            return {
                connected: false,
                dbSize: 0,
                usedMemory: null,
                hitRate: null
            };
        }

        try {
            const [dbSize, info] = await Promise.all([
                this.client!.dbSize(),
                this.client!.info()
            ]);

            // Extraer métricas del info
            let hitRate: number | null = null;

            if (info) {
                const hitsMatch = info.match(/keyspace_hits:(\d+)/);
                const missesMatch = info.match(/keyspace_misses:(\d+)/);

                if (hitsMatch && missesMatch) {
                    const hits = parseInt(hitsMatch[1]);
                    const misses = parseInt(missesMatch[1]);
                    const total = hits + misses;
                    hitRate = total > 0 ? (hits / total) * 100 : 0;
                }
            }

            return {
                connected: true,
                dbSize,
                usedMemory: this.extractUsedMemory(info),
                hitRate
            };

        } catch (error) {
            return {
                connected: false,
                dbSize: 0,
                usedMemory: null,
                hitRate: null
            };
        }
    }

    /**
     * Try to acquire a distributed lock (SET key value EX ttl NX).
     * Returns true if the lock was acquired, false if already held.
     */
    async acquireLock(key: string, ttlSeconds: number): Promise<boolean> {
        if (!this.isConnected()) {
            return false;
        }

        try {
            const result = await this.client!.sendCommand([
                'SET', key, Date.now().toString(), 'EX', String(ttlSeconds), 'NX'
            ]);
            return result === 'OK';
        } catch (error: unknown) {
            logger.error('Error acquiring Redis lock', { key, error: error instanceof Error ? error.message : String(error) });
            return false;
        }
    }

    /**
     * Release a distributed lock acquired with acquireLock.
     */
    async releaseLock(key: string): Promise<void> {
        if (!this.isConnected()) {
            return;
        }

        try {
            await this.client!.del(key);
        } catch (error: unknown) {
            logger.error('Error releasing Redis lock', { key, error: error instanceof Error ? error.message : String(error) });
        }
    }

    private extractUsedMemory(info: string | null): string | null {
        const match = info?.match(/used_memory_human:(.+)/);
        return match ? match[1].trim() : null;
    }

    /**
     * ✅ HIGH-07 FIX: Health check para Redis
     * Devuelve el estado de salud de Redis para MonitoringService
     */
    async getHealthStatus(): Promise<{ status: 'HEALTHY' | 'DEGRADED' | 'UNHEALTHY'; message?: string }> {
        if (!this.isConnected()) {
            return { status: 'UNHEALTHY', message: 'Redis no conectado' };
        }
        try {
            await this.client!.ping();
            return { status: 'HEALTHY' };
        } catch {
            return { status: 'UNHEALTHY', message: 'Redis ping falló' };
        }
    }
}

// Exportar instancia única (singleton)
export const redisService = new RedisService();

// Conectar automáticamente al importar
if (process.env.REDIS_ENABLED !== 'false') {
    redisService.connect().catch((error) => {
        logger.warn('No se pudo conectar a Redis al inicio', { error: error.message });
    });
}

// ✅ HIGH-07 FIX: Registrar health check con MonitoringService
if (process.env.NODE_ENV === 'development' || process.env.MONITORING_ENABLED === 'true') {
    import('./MonitoringService').then(({ monitoringService }) => {
        monitoringService.registerHealthCheck('redis', async () => {
            return redisService.getHealthStatus();
        });
    }).catch(() => {
        // MonitoringService no disponible, ignorar
    });
}

// Cerrar conexión al terminar el proceso
process.on('SIGTERM', async () => {
    await redisService.disconnect();
});

process.on('SIGINT', async () => {
    await redisService.disconnect();
});
