/* eslint-disable @typescript-eslint/no-explicit-any */
import EventEmitter from 'events';

// ---------------------------------------------------------------------------
// Stable logger mock — same object returned by every createLogger() call
// ---------------------------------------------------------------------------

const mockLogger = {
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    debug: jest.fn()
};

jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => mockLogger)
}));

// ---------------------------------------------------------------------------
// Redis mock factory
// ---------------------------------------------------------------------------

function createMockRedis() {
    const internalEmitter = new EventEmitter();

    const mock: Record<string, any> = {
        connect: jest.fn().mockResolvedValue(undefined),
        quit: jest.fn().mockResolvedValue(undefined),
        publish: jest.fn().mockResolvedValue(1),
        subscribe: jest.fn().mockResolvedValue(undefined),
        psubscribe: jest.fn().mockResolvedValue(undefined),
        unsubscribe: jest.fn().mockResolvedValue(undefined),
        removeAllListeners: jest.fn().mockReturnThis(),
        on: jest.fn((event: string, cb: (...args: any[]) => void) => {
            internalEmitter.on(event, cb);
            return mock;
        }),
        /** Fire an event from tests — delegates to the internal emitter */
        __emit: (event: string, ...args: any[]) => internalEmitter.emit(event, ...args)
    };

    return mock;
}

// ---------------------------------------------------------------------------
// ioredis mock — wired to per-test instances via closures
// ---------------------------------------------------------------------------

let mockPublisher: ReturnType<typeof createMockRedis>;
let mockSubscriber: ReturnType<typeof createMockRedis>;
let redisCallCount: number;

jest.mock('ioredis', () => ({
    Redis: jest.fn().mockImplementation(() => {
        redisCallCount++;
        return redisCallCount === 1 ? mockPublisher : mockSubscriber;
    })
}));

// ---------------------------------------------------------------------------
// Helper: require a fresh singleton per test
// ---------------------------------------------------------------------------

function loadService(opts: { redisAvailable: boolean }) {
    let redisPubSub: any;

    jest.isolateModules(() => {
        const mod = require('../RedisPubSubService');
        redisPubSub = mod.redisPubSub;
    });

    if (opts.redisAvailable) {
        mockSubscriber.__emit('ready');
    }

    return redisPubSub;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('RedisPubSubService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        redisCallCount = 0;
        mockPublisher = createMockRedis();
        mockSubscriber = createMockRedis();
    });

    // -----------------------------------------------------------------------
    // publish
    // -----------------------------------------------------------------------

    describe('publish', () => {
        it('publishes JSON string to Redis when redisAvailable=true', async () => {
            const svc = loadService({ redisAvailable: true });

            await svc.publish('test-channel', { foo: 'bar' });

            expect(mockPublisher.publish).toHaveBeenCalledWith(
                'test-channel',
                JSON.stringify({ foo: 'bar' })
            );
        });

        it('falls back to EventEmitter emit when redisAvailable=false', async () => {
            const svc = loadService({ redisAvailable: false });

            const handler = jest.fn();
            await svc.subscribe('fallback-ch', handler);
            await svc.publish('fallback-ch', { x: 1 });

            expect(handler).toHaveBeenCalledWith({ x: 1 });
            expect(mockPublisher.publish).not.toHaveBeenCalled();
        });

        it('falls back to EventEmitter when Redis publish throws', async () => {
            const svc = loadService({ redisAvailable: true });

            mockPublisher.publish.mockRejectedValueOnce(new Error('connection lost'));

            await svc.publish('err-ch', 'data');

            expect(mockPublisher.publish).toHaveBeenCalled();
            expect(mockLogger.warn).toHaveBeenCalledWith(
                expect.stringContaining('publish falló'),
                expect.objectContaining({ channel: 'err-ch' })
            );
        });

        it('serializes complex data correctly as JSON', async () => {
            const svc = loadService({ redisAvailable: true });

            const complex = { nested: { arr: [1, 2], flag: true }, str: 'hello' };
            await svc.publish('ch', complex);

            expect(mockPublisher.publish).toHaveBeenCalledWith('ch', JSON.stringify(complex));
        });
    });

    // -----------------------------------------------------------------------
    // subscribe
    // -----------------------------------------------------------------------

    describe('subscribe', () => {
        it('calls Redis subscribe when redisAvailable=true', async () => {
            const svc = loadService({ redisAvailable: true });

            await svc.subscribe('ch1', jest.fn());

            expect(mockSubscriber.subscribe).toHaveBeenCalledWith('ch1');
        });

        it('falls back to EventEmitter when redisAvailable=false', async () => {
            const svc = loadService({ redisAvailable: false });

            const handler = jest.fn();
            await svc.subscribe('ch-fallback', handler);

            expect(mockSubscriber.subscribe).not.toHaveBeenCalled();

            // Verify emitter path works end-to-end
            await svc.publish('ch-fallback', { val: 42 });
            expect(handler).toHaveBeenCalledWith({ val: 42 });
        });

        it('adds handler to handlers map (verified via dispatch)', async () => {
            const svc = loadService({ redisAvailable: true });

            const handler = jest.fn();
            await svc.subscribe('mapped-ch', handler);

            mockSubscriber.__emit('message', 'mapped-ch', '{"a":1}');

            expect(handler).toHaveBeenCalledWith({ a: 1 });
        });

        it('multiple handlers for same channel accumulate in Set', async () => {
            const svc = loadService({ redisAvailable: true });

            const h1 = jest.fn();
            const h2 = jest.fn();
            await svc.subscribe('multi-ch', h1);
            await svc.subscribe('multi-ch', h2);

            mockSubscriber.__emit('message', 'multi-ch', '"hello"');

            expect(h1).toHaveBeenCalledWith('hello');
            expect(h2).toHaveBeenCalledWith('hello');
        });

        it('handler receives deserialized JSON data via dispatch', async () => {
            const svc = loadService({ redisAvailable: true });

            const handler = jest.fn();
            await svc.subscribe('json-ch', handler);

            mockSubscriber.__emit('message', 'json-ch', '{"nested":{"key":"value"}}');

            expect(handler).toHaveBeenCalledWith({ nested: { key: 'value' } });
        });
    });

    // -----------------------------------------------------------------------
    // psubscribe
    // -----------------------------------------------------------------------

    describe('psubscribe', () => {
        it('calls Redis psubscribe when redisAvailable=true', async () => {
            const svc = loadService({ redisAvailable: true });

            await svc.psubscribe('events:*', jest.fn());

            expect(mockSubscriber.psubscribe).toHaveBeenCalledWith('events:*');
        });

        it('logs warning on fallback (no pattern matching in EventEmitter)', async () => {
            const svc = loadService({ redisAvailable: false });

            await svc.psubscribe('alerts:*', jest.fn());

            expect(mockLogger.warn).toHaveBeenCalledWith(
                expect.stringContaining('psubscribe fallback'),
                expect.objectContaining({ pattern: 'alerts:*' })
            );
        });

        it('adds handler to patternHandlers map', async () => {
            const svc = loadService({ redisAvailable: true });

            const handler = jest.fn();
            await svc.psubscribe('live:*', handler);

            mockSubscriber.__emit('pmessage', 'live:*', 'live:gps', '{"lat":40}');

            expect(handler).toHaveBeenCalledWith('live:gps', { lat: 40 });
        });
    });

    // -----------------------------------------------------------------------
    // unsubscribe
    // -----------------------------------------------------------------------

    describe('unsubscribe', () => {
        it('removes handlers from map', async () => {
            const svc = loadService({ redisAvailable: true });

            const handler = jest.fn();
            await svc.subscribe('rm-ch', handler);
            await svc.unsubscribe('rm-ch');

            mockSubscriber.__emit('message', 'rm-ch', '"data"');
            expect(handler).not.toHaveBeenCalled();
        });

        it('calls Redis unsubscribe when available', async () => {
            const svc = loadService({ redisAvailable: true });

            await svc.subscribe('unsub-ch', jest.fn());
            await svc.unsubscribe('unsub-ch');

            expect(mockSubscriber.unsubscribe).toHaveBeenCalledWith('unsub-ch');
        });

        it('does not throw when Redis unsubscribe fails', async () => {
            const svc = loadService({ redisAvailable: true });

            mockSubscriber.unsubscribe.mockRejectedValueOnce(new Error('gone'));

            await expect(svc.unsubscribe('fail-ch')).resolves.toBeUndefined();
        });
    });

    // -----------------------------------------------------------------------
    // dispatch (internal — tested via subscribe + message event)
    // -----------------------------------------------------------------------

    describe('dispatch', () => {
        it('parses JSON and calls all handlers for channel', async () => {
            const svc = loadService({ redisAvailable: true });

            const h1 = jest.fn();
            const h2 = jest.fn();
            await svc.subscribe('d-ch', h1);
            await svc.subscribe('d-ch', h2);

            mockSubscriber.__emit('message', 'd-ch', '{"key":"val"}');

            expect(h1).toHaveBeenCalledWith({ key: 'val' });
            expect(h2).toHaveBeenCalledWith({ key: 'val' });
        });

        it('passes raw string when JSON parse fails', async () => {
            const svc = loadService({ redisAvailable: true });

            const handler = jest.fn();
            await svc.subscribe('raw-ch', handler);

            mockSubscriber.__emit('message', 'raw-ch', 'not-json{{{');

            expect(handler).toHaveBeenCalledWith('not-json{{{');
        });

        it('catches handler errors without crashing', async () => {
            const svc = loadService({ redisAvailable: true });

            const badHandler = jest.fn(() => {
                throw new Error('boom');
            });
            const goodHandler = jest.fn();

            await svc.subscribe('err-ch', badHandler);
            await svc.subscribe('err-ch', goodHandler);

            mockSubscriber.__emit('message', 'err-ch', '"test"');

            expect(badHandler).toHaveBeenCalled();
            expect(goodHandler).toHaveBeenCalled();
        });

        it('does nothing for channels with no handlers', async () => {
            const svc = loadService({ redisAvailable: true });

            expect(() => {
                mockSubscriber.__emit('message', 'ghost-ch', '"data"');
            }).not.toThrow();

            expect(svc).toBeDefined();
        });
    });

    // -----------------------------------------------------------------------
    // dispatchPattern
    // -----------------------------------------------------------------------

    describe('dispatchPattern', () => {
        it('dispatches to all pattern handlers', async () => {
            const svc = loadService({ redisAvailable: true });

            const h1 = jest.fn();
            const h2 = jest.fn();
            await svc.psubscribe('p1:*', h1);
            await svc.psubscribe('p2:*', h2);

            mockSubscriber.__emit('pmessage', 'p1:*', 'p1:foo', '{"x":1}');

            expect(h1).toHaveBeenCalledWith('p1:foo', { x: 1 });
            expect(h2).toHaveBeenCalledWith('p1:foo', { x: 1 });
        });

        it('catches handler errors without crashing', async () => {
            const svc = loadService({ redisAvailable: true });

            const bad = jest.fn(() => {
                throw new Error('pattern boom');
            });
            const good = jest.fn();

            await svc.psubscribe('err:*', bad);
            await svc.psubscribe('ok:*', good);

            expect(() => {
                mockSubscriber.__emit('pmessage', 'err:*', 'err:1', '"msg"');
            }).not.toThrow();

            expect(bad).toHaveBeenCalled();
            expect(good).toHaveBeenCalled();
        });

        it('parses JSON, falls back to raw on failure', async () => {
            const svc = loadService({ redisAvailable: true });

            const handler = jest.fn();
            await svc.psubscribe('raw:*', handler);

            mockSubscriber.__emit('pmessage', 'raw:*', 'raw:ch', 'invalid-json');

            expect(handler).toHaveBeenCalledWith('raw:ch', 'invalid-json');
        });
    });

    // -----------------------------------------------------------------------
    // shutdown
    // -----------------------------------------------------------------------

    describe('shutdown', () => {
        it('quits both publisher and subscriber', async () => {
            const svc = loadService({ redisAvailable: true });

            await svc.shutdown();

            expect(mockPublisher.quit).toHaveBeenCalled();
            expect(mockSubscriber.quit).toHaveBeenCalled();
        });

        it('clears handlers and patternHandlers maps', async () => {
            const svc = loadService({ redisAvailable: true });

            const handler = jest.fn();
            await svc.subscribe('h-ch', handler);
            await svc.psubscribe('p:*', jest.fn());

            await svc.shutdown();

            // After shutdown, dispatch should find no handlers
            mockSubscriber.__emit('message', 'h-ch', '"test"');
            expect(handler).not.toHaveBeenCalled();
        });

        it('does not throw when quit fails', async () => {
            const svc = loadService({ redisAvailable: true });

            mockPublisher.quit.mockRejectedValueOnce(new Error('quit failed'));
            mockSubscriber.quit.mockRejectedValueOnce(new Error('quit failed'));

            // shutdown uses Promise.allSettled, so it absorbs rejections
            await expect(svc.shutdown()).resolves.toBeUndefined();
        });
    });
});
