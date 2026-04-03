/**
 * Unit tests for CommandCenterWebSocket
 *
 * Strategy: all methods are private/static except init, shutdown, getStats.
 * We access private methods via (CommandCenterWebSocket as any).methodName()
 * and reset module-level maps by calling shutdown() in beforeEach.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { IncomingMessage } from 'http';

// ---------------------------------------------------------------------------
// Mocks — must be declared before importing the module under test
// ---------------------------------------------------------------------------

const mockWssOn = jest.fn();
const mockWssClose = jest.fn();

jest.mock('ws', () => {
    const mockWss = { on: mockWssOn, close: mockWssClose };
    return {
        WebSocketServer: jest.fn(() => mockWss),
        WebSocket: { OPEN: 1, CLOSED: 3 }
    };
});

const mockJwtVerify = jest.fn();
jest.mock('jsonwebtoken', () => ({
    verify: mockJwtVerify
}));

const mockFindUnique = jest.fn();
jest.mock('../../lib/prisma', () => ({
    prisma: {
        organization: { findUnique: mockFindUnique }
    }
}));

jest.mock('../../utils/apiKey', () => ({
    hashApiKey: jest.fn((key: string) => `hashed_${key}`)
}));

const mockOnPositionUpdate = jest.fn(() => jest.fn());
const mockOnAlertUpdate = jest.fn(() => jest.fn());
const mockOnStabilityUpdate = jest.fn(() => jest.fn());
const mockOnVehicleStateUpdate = jest.fn(() => jest.fn());
const mockGetOrgPositions = jest.fn().mockReturnValue([]);
const mockGetVehiclePosition = jest.fn();

jest.mock('../../services/CommandCenterService', () => ({
    commandCenterService: {
        onPositionUpdate: mockOnPositionUpdate,
        onAlertUpdate: mockOnAlertUpdate,
        onStabilityUpdate: mockOnStabilityUpdate,
        onVehicleStateUpdate: mockOnVehicleStateUpdate,
        getOrgPositions: mockGetOrgPositions,
        getVehiclePosition: mockGetVehiclePosition
    }
}));

jest.mock('../../config/env', () => ({
    config: {
        jwt: { secret: 'test-secret' },
        commandCenter: { apiRateLimit: 1000 }
    }
}));

jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => ({
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    }))
}));

// ---------------------------------------------------------------------------
// Import after mocks
// ---------------------------------------------------------------------------

import { CommandCenterWebSocket } from '../commandCenterWebSocket';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function createMockWs(overrides: Record<string, any> = {}): any {
    return {
        send: jest.fn(),
        close: jest.fn(),
        ping: jest.fn(),
        terminate: jest.fn(),
        readyState: 1, // WebSocket.OPEN
        on: jest.fn(),
        ...overrides
    };
}

function createMockRequest(overrides: Partial<IncomingMessage> = {}): IncomingMessage {
    return {
        url: '/ws/command-center',
        headers: { host: 'localhost:9998' },
        ...overrides
    } as unknown as IncomingMessage;
}

function createMockClient(overrides: Record<string, any> = {}): any {
    return {
        id: 'client-1',
        ws: createMockWs(),
        organizationId: 'org-1',
        userId: 'user-1',
        authType: 'jwt' as const,
        subscriptions: new Set<string>(),
        isAlive: true,
        connectedAt: new Date(),
        ...overrides
    };
}

function sentMessages(ws: any): any[] {
    return ws.send.mock.calls.map((call: any[]) => JSON.parse(call[0]));
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('CommandCenterWebSocket', () => {
    const CW = CommandCenterWebSocket as any;

    beforeEach(() => {
        jest.clearAllMocks();

        // Reset the unsubscribers array to avoid errors from non-function entries
        // left by prior tests that push mock return values
        (CommandCenterWebSocket as any).unsubscribers = [];

        // Reset module-level state via shutdown (safe even if not init'd)
        try {
            CommandCenterWebSocket.shutdown();
        } catch {
            // ignore — wss may be null
        }

        // Ensure mock service callbacks return proper unsub functions
        mockOnPositionUpdate.mockReturnValue(jest.fn());
        mockOnAlertUpdate.mockReturnValue(jest.fn());
        mockOnStabilityUpdate.mockReturnValue(jest.fn());
        mockOnVehicleStateUpdate.mockReturnValue(jest.fn());
    });

    // ===================================================================
    // authenticate
    // ===================================================================

    describe('authenticate', () => {
        it('returns auth object for valid API key (X-API-Key header)', async () => {
            // First call (hash lookup) returns null, second call (plaintext fallback) returns org
            mockFindUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'org-abc', apiKey: 'key-123' });

            const request = createMockRequest({
                headers: { host: 'localhost', 'x-api-key': 'key-123' }
            });

            const result = await CW.authenticate(request);

            expect(result).toEqual({
                userId: 'apikey:org-abc',
                organizationId: 'org-abc',
                authType: 'apikey'
            });
            expect(mockFindUnique).toHaveBeenCalled();
        });

        it('returns null for invalid API key (not found in DB)', async () => {
            mockFindUnique.mockResolvedValue(null);

            const request = createMockRequest({
                headers: { host: 'localhost', 'x-api-key': 'bad-key' }
            });

            const result = await CW.authenticate(request);
            expect(result).toBeNull();
        });

        it('returns auth object for valid JWT in ?token= query param', async () => {
            mockJwtVerify.mockReturnValueOnce({
                id: 'user-42',
                organizationId: 'org-xyz'
            });

            const request = createMockRequest({
                url: '/ws/command-center?token=valid-jwt-token',
                headers: { host: 'localhost' }
            });

            const result = await CW.authenticate(request);

            expect(result).toEqual({
                userId: 'user-42',
                organizationId: 'org-xyz',
                authType: 'jwt'
            });
            expect(mockJwtVerify).toHaveBeenCalledWith('valid-jwt-token', 'test-secret', { algorithms: ['HS256'] });
        });

        it('returns auth object for valid JWT in Authorization: Bearer header', async () => {
            mockJwtVerify.mockReturnValueOnce({
                userId: 'user-99',
                orgId: 'org-bearer'
            });

            const request = createMockRequest({
                headers: {
                    host: 'localhost',
                    authorization: 'Bearer my-bearer-token'
                }
            });

            const result = await CW.authenticate(request);

            expect(result).toEqual({
                userId: 'user-99',
                organizationId: 'org-bearer',
                authType: 'jwt'
            });
            expect(mockJwtVerify).toHaveBeenCalledWith('my-bearer-token', 'test-secret', { algorithms: ['HS256'] });
        });

        it('returns null when no credentials provided', async () => {
            const request = createMockRequest({
                headers: { host: 'localhost' }
            });

            const result = await CW.authenticate(request);
            expect(result).toBeNull();
        });

        it('returns null for expired/invalid JWT', async () => {
            mockJwtVerify.mockImplementationOnce(() => {
                throw new Error('jwt expired');
            });

            const request = createMockRequest({
                url: '/ws/command-center?token=expired-token',
                headers: { host: 'localhost' }
            });

            const result = await CW.authenticate(request);
            expect(result).toBeNull();
        });

        it('returns null when JWT has no userId or orgId', async () => {
            mockJwtVerify.mockReturnValueOnce({
                // Missing id/userId and organizationId/orgId
                email: 'test@test.com'
            });

            const request = createMockRequest({
                url: '/ws/command-center?token=incomplete-token',
                headers: { host: 'localhost' }
            });

            const result = await CW.authenticate(request);
            expect(result).toBeNull();
        });

        it('handles array X-API-Key header (uses first element)', async () => {
            mockFindUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'org-arr', apiKey: 'key-first' });

            const request = createMockRequest({
                headers: { host: 'localhost', 'x-api-key': ['key-first', 'key-second'] as any }
            });

            const result = await CW.authenticate(request);

            expect(result).toEqual({
                userId: 'apikey:org-arr',
                organizationId: 'org-arr',
                authType: 'apikey'
            });
            expect(mockFindUnique).toHaveBeenCalled();
        });
    });

    // ===================================================================
    // handleConnection
    // ===================================================================

    describe('handleConnection', () => {
        it('rejects unauthenticated connection (sends ERROR, closes 4001)', async () => {
            const ws = createMockWs();
            const request = createMockRequest({ headers: { host: 'localhost' } });

            await CW.handleConnection(ws, request);

            const messages = sentMessages(ws);
            expect(messages).toHaveLength(1);
            expect(messages[0].type).toBe('ERROR');
            expect(messages[0].data.message).toBe('Autenticación requerida');
            expect(ws.close).toHaveBeenCalledWith(4001, 'Unauthorized');
        });

        it('rejects when org has MAX_CLIENTS_PER_ORG connections (closes 4029)', async () => {
            mockJwtVerify.mockReturnValue({ id: 'user-1', organizationId: 'org-full' });

            // Fill up the org to MAX_CLIENTS_PER_ORG by connecting 50 clients
            for (let i = 0; i < 50; i++) {
                const ws = createMockWs();
                const request = createMockRequest({
                    url: '/ws/command-center?token=valid',
                    headers: { host: 'localhost' }
                });
                await CW.handleConnection(ws, request);
            }

            // 51st connection should be rejected
            const ws51 = createMockWs();
            const request51 = createMockRequest({
                url: '/ws/command-center?token=valid',
                headers: { host: 'localhost' }
            });
            await CW.handleConnection(ws51, request51);

            const messages = sentMessages(ws51);
            const errorMsg = messages.find((m: any) => m.data?.message?.includes('mite de conexiones'));
            expect(errorMsg).toBeDefined();
            expect(ws51.close).toHaveBeenCalledWith(4029, 'Too many connections');
        });

        it('sends CONNECTION_ESTABLISHED on success', async () => {
            mockJwtVerify.mockReturnValueOnce({ id: 'user-1', organizationId: 'org-1' });

            const ws = createMockWs();
            const request = createMockRequest({
                url: '/ws/command-center?token=valid',
                headers: { host: 'localhost' }
            });

            await CW.handleConnection(ws, request);

            const messages = sentMessages(ws);
            expect(messages).toHaveLength(1);
            expect(messages[0].type).toBe('CONNECTION_ESTABLISHED');
            expect(messages[0].data.organizationId).toBe('org-1');
            expect(messages[0].data.clientId).toBeDefined();
        });

        it('registers client in stats (getStats reflects new client)', async () => {
            mockJwtVerify.mockReturnValueOnce({ id: 'user-1', organizationId: 'org-stats' });

            const ws = createMockWs();
            const request = createMockRequest({
                url: '/ws/command-center?token=valid',
                headers: { host: 'localhost' }
            });

            await CW.handleConnection(ws, request);

            const stats = CommandCenterWebSocket.getStats();
            expect(stats.totalClients).toBe(1);
            expect(stats.clientsByOrg['org-stats']).toBe(1);
        });

        it('wires message, close, and pong handlers on the WebSocket', async () => {
            mockJwtVerify.mockReturnValueOnce({ id: 'user-1', organizationId: 'org-1' });

            const ws = createMockWs();
            const request = createMockRequest({
                url: '/ws/command-center?token=valid',
                headers: { host: 'localhost' }
            });

            await CW.handleConnection(ws, request);

            const registeredEvents = ws.on.mock.calls.map((c: any[]) => c[0]);
            expect(registeredEvents).toContain('message');
            expect(registeredEvents).toContain('close');
            expect(registeredEvents).toContain('pong');
        });
    });

    // ===================================================================
    // handleMessage
    // ===================================================================

    describe('handleMessage', () => {
        it('responds PONG to PING', () => {
            const client = createMockClient();

            CW.handleMessage(client, Buffer.from(JSON.stringify({ type: 'PING' })));

            const messages = sentMessages(client.ws);
            expect(messages).toHaveLength(1);
            expect(messages[0].type).toBe('PONG');
            expect(messages[0].timestamp).toEqual(expect.any(Number));
        });

        it('sends ERROR for invalid JSON', () => {
            const client = createMockClient();

            CW.handleMessage(client, Buffer.from('not json {{{'));

            const messages = sentMessages(client.ws);
            expect(messages).toHaveLength(1);
            expect(messages[0].type).toBe('ERROR');
            expect(messages[0].data.message).toContain('JSON');
        });

        it('sends ERROR for unknown message type', () => {
            const client = createMockClient();

            CW.handleMessage(client, Buffer.from(JSON.stringify({ type: 'EXPLODE' })));

            const messages = sentMessages(client.ws);
            expect(messages).toHaveLength(1);
            expect(messages[0].type).toBe('ERROR');
            expect(messages[0].data.message).toContain('EXPLODE');
        });

        it('routes SUBSCRIBE to handleSubscribe', () => {
            const client = createMockClient();
            const spy = jest.spyOn(CW, 'handleSubscribe').mockImplementation(() => {});

            CW.handleMessage(client, Buffer.from(JSON.stringify({ type: 'SUBSCRIBE', channel: 'fleet:positions' })));

            expect(spy).toHaveBeenCalledWith(client, 'fleet:positions');
            spy.mockRestore();
        });

        it('routes UNSUBSCRIBE to handleUnsubscribe', () => {
            const client = createMockClient();
            const spy = jest.spyOn(CW, 'handleUnsubscribe').mockImplementation(() => {});

            CW.handleMessage(client, Buffer.from(JSON.stringify({ type: 'UNSUBSCRIBE', channel: 'fleet:alerts' })));

            expect(spy).toHaveBeenCalledWith(client, 'fleet:alerts');
            spy.mockRestore();
        });

        it('ignores SUBSCRIBE when channel is missing', () => {
            const client = createMockClient();
            const spy = jest.spyOn(CW, 'handleSubscribe').mockImplementation(() => {});

            CW.handleMessage(client, Buffer.from(JSON.stringify({ type: 'SUBSCRIBE' })));

            expect(spy).not.toHaveBeenCalled();
            spy.mockRestore();
        });
    });

    // ===================================================================
    // isChannelAllowed
    // ===================================================================

    describe('isChannelAllowed', () => {
        it.each([
            'fleet:positions',
            'fleet:alerts',
            'fleet:stability',
            'anomalies'
        ])('allows %s', (channel) => {
            expect(CW.isChannelAllowed(channel)).toBe(true);
        });

        it('allows vehicle:<uuid>:telemetry', () => {
            expect(CW.isChannelAllowed('vehicle:abc-123:telemetry')).toBe(true);
        });

        it('allows vehicle:<uuid>:events', () => {
            expect(CW.isChannelAllowed('vehicle:abc-123:events')).toBe(true);
        });

        it.each([
            'fleet:other',
            'admin:panel',
            'vehicle:telemetry',          // missing id segment
            'vehicle:abc:telemetry:extra', // too many segments
            '',
            'fleet:positions:extra'
        ])('rejects %s', (channel) => {
            expect(CW.isChannelAllowed(channel)).toBe(false);
        });
    });

    // ===================================================================
    // handleSubscribe
    // ===================================================================

    describe('handleSubscribe', () => {
        it('sends ERROR for disallowed channel', () => {
            const client = createMockClient();

            CW.handleSubscribe(client, 'admin:secret');

            const messages = sentMessages(client.ws);
            expect(messages[0].type).toBe('ERROR');
            expect(messages[0].data.message).toContain('admin:secret');
        });

        it('does not duplicate subscription if already subscribed', () => {
            const client = createMockClient();
            client.subscriptions.add('fleet:positions');

            CW.handleSubscribe(client, 'fleet:positions');

            // onPositionUpdate should NOT be called again
            expect(mockOnPositionUpdate).not.toHaveBeenCalled();
        });

        it('subscribes to fleet:positions and sends initial POSITION_BATCH', () => {
            const positions = [{ vehicleId: 'v1', latitude: 40.0, longitude: -3.0 }];
            mockGetOrgPositions.mockReturnValueOnce(positions);

            const client = createMockClient();

            CW.handleSubscribe(client, 'fleet:positions');

            expect(client.subscriptions.has('fleet:positions')).toBe(true);
            expect(mockOnPositionUpdate).toHaveBeenCalledWith('org-1', expect.any(Function));

            const messages = sentMessages(client.ws);
            const batchMsg = messages.find((m: any) => m.type === 'POSITION_BATCH');
            expect(batchMsg).toBeDefined();
            expect(batchMsg.data).toEqual(positions);
        });

        it('does not send POSITION_BATCH when no positions exist', () => {
            mockGetOrgPositions.mockReturnValueOnce([]);

            const client = createMockClient();
            CW.handleSubscribe(client, 'fleet:positions');

            const messages = sentMessages(client.ws);
            const batchMsg = messages.find((m: any) => m.type === 'POSITION_BATCH');
            expect(batchMsg).toBeUndefined();
        });

        it('subscribes to fleet:alerts and wires onAlertUpdate', () => {
            const client = createMockClient();

            CW.handleSubscribe(client, 'fleet:alerts');

            expect(client.subscriptions.has('fleet:alerts')).toBe(true);
            expect(mockOnAlertUpdate).toHaveBeenCalledWith('org-1', expect.any(Function));
        });

        it('subscribes to fleet:stability and wires both stability and vehicle state updates', () => {
            const client = createMockClient();

            CW.handleSubscribe(client, 'fleet:stability');

            expect(client.subscriptions.has('fleet:stability')).toBe(true);
            expect(mockOnStabilityUpdate).toHaveBeenCalledWith('org-1', expect.any(Function));
            expect(mockOnVehicleStateUpdate).toHaveBeenCalledWith('org-1', expect.any(Function));
        });

        it('subscribes to vehicle:<id>:telemetry and sends current position', () => {
            const position = {
                vehicleId: 'v-42',
                organizationId: 'org-1',
                latitude: 40.4,
                longitude: -3.7
            };
            mockGetVehiclePosition.mockReturnValueOnce(position);

            const client = createMockClient();

            CW.handleSubscribe(client, 'vehicle:v-42:telemetry');

            expect(client.subscriptions.has('vehicle:v-42:telemetry')).toBe(true);
            expect(mockOnPositionUpdate).toHaveBeenCalledWith('org-1', expect.any(Function));

            const messages = sentMessages(client.ws);
            const posMsg = messages.find((m: any) => m.type === 'POSITION_UPDATE');
            expect(posMsg).toBeDefined();
            expect(posMsg.data).toEqual(position);
            expect(posMsg.channel).toBe('vehicle:v-42:telemetry');
        });

        it('rejects vehicle telemetry subscription if vehicle belongs to another org', () => {
            const position = {
                vehicleId: 'v-stolen',
                organizationId: 'org-OTHER',
                latitude: 0,
                longitude: 0
            };
            mockGetVehiclePosition.mockReturnValueOnce(position);

            const client = createMockClient();

            CW.handleSubscribe(client, 'vehicle:v-stolen:telemetry');

            // Should remove from subscriptions
            expect(client.subscriptions.has('vehicle:v-stolen:telemetry')).toBe(false);

            const messages = sentMessages(client.ws);
            expect(messages[0].type).toBe('ERROR');
            expect(messages[0].data.message).toContain('v-stolen');
        });
    });

    // ===================================================================
    // handleUnsubscribe
    // ===================================================================

    describe('handleUnsubscribe', () => {
        it('removes channel from client subscriptions', () => {
            const client = createMockClient();
            client.subscriptions.add('fleet:positions');

            CW.handleUnsubscribe(client, 'fleet:positions');

            expect(client.subscriptions.has('fleet:positions')).toBe(false);
        });

        it('does not throw when unsubscribing from a channel not subscribed to', () => {
            const client = createMockClient();

            expect(() => {
                CW.handleUnsubscribe(client, 'fleet:alerts');
            }).not.toThrow();
        });
    });

    // ===================================================================
    // handleDisconnect
    // ===================================================================

    describe('handleDisconnect', () => {
        it('removes client from stats', async () => {
            mockJwtVerify.mockReturnValueOnce({ id: 'user-1', organizationId: 'org-dc' });

            const ws = createMockWs();
            const request = createMockRequest({
                url: '/ws/command-center?token=valid',
                headers: { host: 'localhost' }
            });
            await CW.handleConnection(ws, request);

            const stats = CommandCenterWebSocket.getStats();
            expect(stats.totalClients).toBe(1);

            // Get the close handler and invoke it
            const closeCall = ws.on.mock.calls.find((c: any[]) => c[0] === 'close');
            closeCall[1]();

            const statsAfter = CommandCenterWebSocket.getStats();
            expect(statsAfter.totalClients).toBe(0);
        });

        it('decrements org client count', async () => {
            mockJwtVerify.mockReturnValue({ id: 'user-1', organizationId: 'org-multi' });

            const ws1 = createMockWs();
            const ws2 = createMockWs();
            await CW.handleConnection(ws1, createMockRequest({
                url: '/ws/command-center?token=valid', headers: { host: 'localhost' }
            }));
            await CW.handleConnection(ws2, createMockRequest({
                url: '/ws/command-center?token=valid', headers: { host: 'localhost' }
            }));

            expect(CommandCenterWebSocket.getStats().clientsByOrg['org-multi']).toBe(2);

            // Disconnect one
            const closeCall = ws1.on.mock.calls.find((c: any[]) => c[0] === 'close');
            closeCall[1]();

            expect(CommandCenterWebSocket.getStats().clientsByOrg['org-multi']).toBe(1);
        });

        it('deletes org entry when last client disconnects', async () => {
            mockJwtVerify.mockReturnValueOnce({ id: 'user-1', organizationId: 'org-solo' });

            const ws = createMockWs();
            await CW.handleConnection(ws, createMockRequest({
                url: '/ws/command-center?token=valid', headers: { host: 'localhost' }
            }));

            expect(CommandCenterWebSocket.getStats().clientsByOrg['org-solo']).toBe(1);

            const closeCall = ws.on.mock.calls.find((c: any[]) => c[0] === 'close');
            closeCall[1]();

            expect(CommandCenterWebSocket.getStats().clientsByOrg['org-solo']).toBeUndefined();
        });
    });

    // ===================================================================
    // getStats
    // ===================================================================

    describe('getStats', () => {
        it('returns correct total and per-org counts', async () => {
            mockJwtVerify
                .mockReturnValueOnce({ id: 'u1', organizationId: 'org-A' })
                .mockReturnValueOnce({ id: 'u2', organizationId: 'org-A' })
                .mockReturnValueOnce({ id: 'u3', organizationId: 'org-B' });

            for (let i = 0; i < 3; i++) {
                const ws = createMockWs();
                await CW.handleConnection(ws, createMockRequest({
                    url: '/ws/command-center?token=valid', headers: { host: 'localhost' }
                }));
            }

            const stats = CommandCenterWebSocket.getStats();
            expect(stats.totalClients).toBe(3);
            expect(stats.clientsByOrg).toEqual({ 'org-A': 2, 'org-B': 1 });
        });

        it('returns empty when no clients connected', () => {
            const stats = CommandCenterWebSocket.getStats();
            expect(stats.totalClients).toBe(0);
            expect(stats.clientsByOrg).toEqual({});
        });
    });

    // ===================================================================
    // sendMessage
    // ===================================================================

    describe('sendMessage', () => {
        it('sends JSON to open WebSocket', () => {
            const ws = createMockWs({ readyState: 1 });
            const message = { type: 'PONG' as const, timestamp: 123 };

            CW.sendMessage(ws, message);

            expect(ws.send).toHaveBeenCalledWith(JSON.stringify(message));
        });

        it('does not send when readyState is not OPEN', () => {
            const ws = createMockWs({ readyState: 3 }); // CLOSED

            CW.sendMessage(ws, { type: 'PONG' as const, timestamp: 123 });

            expect(ws.send).not.toHaveBeenCalled();
        });

        it('does not throw when ws.send throws', () => {
            const ws = createMockWs({
                readyState: 1,
                send: jest.fn(() => { throw new Error('network error'); })
            });

            expect(() => {
                CW.sendMessage(ws, { type: 'PONG' as const, timestamp: 123 });
            }).not.toThrow();
        });
    });

    // ===================================================================
    // shutdown
    // ===================================================================

    describe('shutdown', () => {
        it('clears all clients and org counts', async () => {
            mockJwtVerify.mockReturnValueOnce({ id: 'u1', organizationId: 'org-shut' });

            const ws = createMockWs();
            await CW.handleConnection(ws, createMockRequest({
                url: '/ws/command-center?token=valid', headers: { host: 'localhost' }
            }));

            expect(CommandCenterWebSocket.getStats().totalClients).toBe(1);

            CommandCenterWebSocket.shutdown();

            expect(CommandCenterWebSocket.getStats().totalClients).toBe(0);
            expect(CommandCenterWebSocket.getStats().clientsByOrg).toEqual({});
        });

        it('closes all client WebSockets with 1001', async () => {
            mockJwtVerify.mockReturnValueOnce({ id: 'u1', organizationId: 'org-shut2' });

            const ws = createMockWs();
            await CW.handleConnection(ws, createMockRequest({
                url: '/ws/command-center?token=valid', headers: { host: 'localhost' }
            }));

            CommandCenterWebSocket.shutdown();

            expect(ws.close).toHaveBeenCalledWith(1001, 'Server shutting down');
        });
    });
});
