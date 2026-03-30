/**
 * RedisPubSubService — Singleton Pub/Sub broker for the Live Command Center
 *
 * Uses dedicated subscriber and publisher ioredis connections (required by Redis
 * protocol: a connection in subscriber mode cannot issue commands).
 * Falls back to a Node EventEmitter when Redis is unavailable so the rest of
 * the application keeps working in degraded-mode.
 *
 * @version 1.0.0
 */

import EventEmitter from 'events';
import { Redis } from 'ioredis';
import { createLogger } from '../utils/logger';

const logger = createLogger('RedisPubSubService');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createRedisClient(name: string): Redis {
    const client = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
        maxRetriesPerRequest: null,
        retryStrategy: (times: number) => {
            if (times > 3) {
                logger.debug(`[${name}] Redis no disponible, deshabilitando reconexión automática`);
                return null; // stop reconnecting
            }
            return Math.min(times * 100, 1000); // exponential backoff
        },
        connectTimeout: 2000,
        lazyConnect: true
    });

    client.on('error', (err: Error) => {
        logger.debug(`[${name}] Redis error (sistema funcionando sin pub/sub)`, {
            error: err.message || String(err)
        });
    });

    client.on('connect', () => logger.debug(`[${name}] Conectando a Redis…`));
    client.on('ready', () => logger.info(`[${name}] Redis conectado y listo`));
    client.on('close', () => logger.debug(`[${name}] Conexión Redis cerrada`));

    return client;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

export class RedisPubSubService {
    private static instance: RedisPubSubService;

    private publisher: Redis;
    private subscriber: Redis;

    /** In-process fallback bus — used when Redis is not reachable */
    private emitter: EventEmitter = new EventEmitter();

    /** Whether both Redis connections are healthy */
    private redisAvailable = false;

    /** Map from channel → set of handlers (for clean unsubscribe) */
    private handlers: Map<string, Set<(data: unknown) => void>> = new Map();

    /** Map from pattern → set of handlers (for psubscribe) */
    private patternHandlers: Map<string, Set<(channel: string, data: unknown) => void>> = new Map();

    private constructor() {
        this.publisher = createRedisClient('RedisPubSub:pub');
        this.subscriber = createRedisClient('RedisPubSub:sub');

        this.subscriber.on('ready', () => {
            this.redisAvailable = true;
        });

        this.subscriber.on('error', () => {
            this.redisAvailable = false;
        });

        this.subscriber.on('message', (channel: string, rawMessage: string) => {
            this.dispatch(channel, rawMessage);
        });

        this.subscriber.on('pmessage', (_pattern: string, channel: string, rawMessage: string) => {
            this.dispatchPattern(channel, rawMessage);
        });

        // Attempt connection — failures are non-fatal
        this.publisher.connect().catch((err: Error) => {
            logger.debug('[RedisPubSub:pub] Redis no disponible (fallback a EventEmitter)', {
                error: err.message || String(err)
            });
        });

        this.subscriber.connect().catch((err: Error) => {
            logger.debug('[RedisPubSub:sub] Redis no disponible (fallback a EventEmitter)', {
                error: err.message || String(err)
            });
        });
    }

    // -----------------------------------------------------------------------
    // Singleton
    // -----------------------------------------------------------------------

    public static getInstance(): RedisPubSubService {
        if (!RedisPubSubService.instance) {
            RedisPubSubService.instance = new RedisPubSubService();
        }
        return RedisPubSubService.instance;
    }

    // -----------------------------------------------------------------------
    // Publish
    // -----------------------------------------------------------------------

    /**
     * Serialize `data` as JSON and publish it to `channel`.
     * Falls back to the internal EventEmitter when Redis is not available.
     */
    public async publish(channel: string, data: unknown): Promise<void> {
        const payload = JSON.stringify(data);

        if (this.redisAvailable) {
            try {
                await this.publisher.publish(channel, payload);
                return;
            } catch (err: unknown) {
                logger.warn('[RedisPubSub] publish falló, usando fallback EventEmitter', {
                    channel,
                    error: err instanceof Error ? err.message : String(err)
                });
            }
        }

        // Fallback: dispatch in-process
        this.emitter.emit(channel, payload);
    }

    // -----------------------------------------------------------------------
    // Subscribe
    // -----------------------------------------------------------------------

    /**
     * Subscribe to `channel`.  Handler receives the deserialized value.
     * Idempotent — calling subscribe twice with the same handler is safe.
     *
     * Dispatch strategy: Redis `message` events go through `dispatch()` which
     * calls handlers from the map. The EventEmitter fallback is only used when
     * Redis is unavailable — publish() emits there, and we listen here.
     */
    public async subscribe(channel: string, handler: (data: unknown) => void): Promise<void> {
        if (!this.handlers.has(channel)) {
            this.handlers.set(channel, new Set());
        }
        this.handlers.get(channel)!.add(handler);

        if (this.redisAvailable) {
            try {
                await this.subscriber.subscribe(channel);
                logger.debug('[RedisPubSub] Subscrito a canal', { channel });
                return;
            } catch (err: unknown) {
                logger.warn('[RedisPubSub] subscribe falló, usando fallback EventEmitter', {
                    channel,
                    error: err instanceof Error ? err.message : String(err)
                });
            }
        }

        // Fallback: wire handler to in-process emitter (only when Redis is down)
        this.addEmitterListener(channel, handler);
    }

    // -----------------------------------------------------------------------
    // Pattern subscribe
    // -----------------------------------------------------------------------

    /**
     * Subscribe to all channels matching `pattern` (Redis PSUBSCRIBE syntax).
     * Handler receives the matched channel name and deserialized data.
     */
    public async psubscribe(
        pattern: string,
        handler: (channel: string, data: unknown) => void
    ): Promise<void> {
        if (!this.patternHandlers.has(pattern)) {
            this.patternHandlers.set(pattern, new Set());
        }
        this.patternHandlers.get(pattern)!.add(handler);

        if (this.redisAvailable) {
            try {
                await this.subscriber.psubscribe(pattern);
                logger.debug('[RedisPubSub] Subscrito a patrón', { pattern });
                return;
            } catch (err: unknown) {
                logger.warn('[RedisPubSub] psubscribe falló, usando fallback EventEmitter', {
                    pattern,
                    error: err instanceof Error ? err.message : String(err)
                });
            }
        }

        // Fallback: pattern subscriptions degrade to exact-channel matching.
        // The emitter can't glob, so we log a warning about reduced fidelity.
        logger.warn('[RedisPubSub] psubscribe fallback: pattern matching no disponible sin Redis', { pattern });
    }

    // -----------------------------------------------------------------------
    // Unsubscribe
    // -----------------------------------------------------------------------

    public async unsubscribe(channel: string): Promise<void> {
        this.handlers.delete(channel);
        this.emitter.removeAllListeners(channel);

        if (this.redisAvailable) {
            try {
                await this.subscriber.unsubscribe(channel);
                logger.debug('[RedisPubSub] Desuscrito de canal', { channel });
            } catch (err: unknown) {
                logger.warn('[RedisPubSub] unsubscribe falló', {
                    channel,
                    error: err instanceof Error ? err.message : String(err)
                });
            }
        }
    }

    // -----------------------------------------------------------------------
    // Shutdown
    // -----------------------------------------------------------------------

    public async shutdown(): Promise<void> {
        logger.info('[RedisPubSub] Apagando conexiones Redis…');
        try {
            this.emitter.removeAllListeners();
            this.handlers.clear();
            this.patternHandlers.clear();
            await Promise.allSettled([this.publisher.quit(), this.subscriber.quit()]);
            logger.info('[RedisPubSub] Conexiones Redis cerradas correctamente');
        } catch (err: unknown) {
            logger.error('[RedisPubSub] Error durante shutdown', {
                error: err instanceof Error ? err.message : String(err)
            });
        }
    }

    // -----------------------------------------------------------------------
    // Internal helpers
    // -----------------------------------------------------------------------

    /**
     * Add a handler to the in-process EventEmitter for fallback mode.
     * Wraps the raw string → JSON parse so callers get deserialized data.
     */
    private addEmitterListener(channel: string, handler: (data: unknown) => void): void {
        const wrapper = (raw: string) => {
            try {
                handler(JSON.parse(raw));
            } catch {
                handler(raw);
            }
        };
        this.emitter.on(channel, wrapper);
    }

    // -----------------------------------------------------------------------
    // Dispatch (Redis message events)
    // -----------------------------------------------------------------------

    private dispatch(channel: string, raw: string): void {
        const handlers = this.handlers.get(channel);
        if (!handlers || handlers.size === 0) return;

        let data: unknown;
        try {
            data = JSON.parse(raw);
        } catch {
            data = raw;
        }

        for (const handler of handlers) {
            try {
                handler(data);
            } catch (err: unknown) {
                logger.error('[RedisPubSub] Error en handler de mensaje', {
                    channel,
                    error: err instanceof Error ? err.message : String(err)
                });
            }
        }
    }

    private dispatchPattern(channel: string, raw: string): void {
        let data: unknown;
        try {
            data = JSON.parse(raw);
        } catch {
            data = raw;
        }

        for (const [, handlers] of this.patternHandlers) {
            for (const handler of handlers) {
                try {
                    handler(channel, data);
                } catch (err: unknown) {
                    logger.error('[RedisPubSub] Error en handler de patrón', {
                        channel,
                        error: err instanceof Error ? err.message : String(err)
                    });
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Singleton export
// ---------------------------------------------------------------------------

export const redisPubSub = RedisPubSubService.getInstance();
