/**
 * CommandCenterWebSocket — WebSocket gateway for the Live Command Center
 *
 * Path: /ws/command-center
 *
 * Protocol:
 *   Client → Server:
 *     { type: "SUBSCRIBE",   channel: "fleet:positions" }
 *     { type: "UNSUBSCRIBE", channel: "fleet:positions" }
 *     { type: "PING" }
 *
 *   Server → Client:
 *     { type: "CONNECTION_ESTABLISHED", data: { clientId }, timestamp }
 *     { type: "POSITION_UPDATE",  data: VehiclePosition, channel, timestamp }
 *     { type: "POSITION_BATCH",   data: VehiclePosition[], channel, timestamp }
 *     { type: "PONG", timestamp }
 *     { type: "ERROR", data: { message }, timestamp }
 *
 * Auth: JWT token in `?token=` query param, or `Authorization: Bearer` header.
 *       API Key via `X-API-Key` header.
 */

import { IncomingMessage } from 'http';
import { Duplex } from 'stream';
import { WebSocket, WebSocketServer } from 'ws';
import { URL } from 'url';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';
import { hashApiKey } from '../utils/apiKey';
import { commandCenterService } from '../services/CommandCenterService';
import {
    CCWebSocketMessage,
    CommandCenterClient,
    VehiclePosition
} from '../types/commandCenter';

const logger = createLogger('CommandCenterWS');

const HEARTBEAT_INTERVAL_MS = 30_000;
const MAX_CLIENTS_PER_ORG = 50;
const WS_TICKET_TTL_MS = 10_000; // 10 seconds

// ---------------------------------------------------------------------------
// Short-lived WS ticket store (T3-03)
// ---------------------------------------------------------------------------

interface WsTicket {
    userId: string;
    organizationId: string;
    expiresAt: number;
}

const wsTickets = new Map<string, WsTicket>();

/**
 * Issue a single-use, 10-second ticket for WebSocket authentication.
 * Call from the REST layer after the user is authenticated via JWT/cookie.
 */
export function issueWsTicket(userId: string, organizationId: string): string {
    const ticket = crypto.randomUUID();
    wsTickets.set(ticket, {
        userId,
        organizationId,
        expiresAt: Date.now() + WS_TICKET_TTL_MS
    });
    return ticket;
}

// ---------------------------------------------------------------------------
// Client registry
// ---------------------------------------------------------------------------

const clients = new Map<string, CommandCenterClient>();
const orgClientCount = new Map<string, number>();

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export class CommandCenterWebSocket {
    private static wss: WebSocketServer | null = null;
    private static heartbeatTimer: NodeJS.Timeout | null = null;

    /**
     * Initialize the WebSocket server.
     * Call once from index.ts after the HTTP server is created.
     */
    static init(): void {
        if (this.wss) {
            logger.warn('CommandCenter WebSocket ya inicializado');
            return;
        }

        this.wss = new WebSocketServer({
            noServer: true,
            perMessageDeflate: false,
            maxPayload: 64 * 1024 // 64 KB max message
        });

        this.wss.on('connection', (ws: WebSocket, request: IncomingMessage) => {
            this.handleConnection(ws, request);
        });

        this.startHeartbeat();

        logger.info('CommandCenter WebSocket iniciado en /ws/command-center');
    }

    static handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
        if (!this.wss) return;
        this.wss.handleUpgrade(request, socket, head, (ws) => {
            this.wss!.emit('connection', ws, request);
        });
    }

    /**
     * Graceful shutdown — close all connections and clear timers.
     */
    static shutdown(): void {
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }

        // T5-04: liberar listeners por cliente (ya no hay array estático)
        for (const c of clients.values()) {
            for (const unsub of c.unsubscribers ?? []) {
                try { unsub(); } catch { /* ignore */ }
            }
            c.unsubscribers = [];
        }

        for (const client of clients.values()) {
            const ws = client.ws as WebSocket;
            ws.close(1001, 'Server shutting down');
        }
        clients.clear();
        orgClientCount.clear();

        if (this.wss) {
            this.wss.close();
            this.wss = null;
        }

        logger.info('CommandCenter WebSocket cerrado');
    }

    static getStats(): { totalClients: number; clientsByOrg: Record<string, number> } {
        return {
            totalClients: clients.size,
            clientsByOrg: Object.fromEntries(orgClientCount)
        };
    }

    // -----------------------------------------------------------------------
    // Connection lifecycle
    // -----------------------------------------------------------------------

    private static async handleConnection(ws: WebSocket, request: IncomingMessage): Promise<void> {
        const auth = await this.authenticate(request);

        if (!auth) {
            this.sendMessage(ws, {
                type: 'ERROR',
                data: { message: 'Autenticación requerida' },
                timestamp: Date.now()
            });
            ws.close(4001, 'Unauthorized');
            return;
        }

        // Enforce per-org connection limit
        const currentCount = orgClientCount.get(auth.organizationId) ?? 0;
        if (currentCount >= MAX_CLIENTS_PER_ORG) {
            this.sendMessage(ws, {
                type: 'ERROR',
                data: { message: 'Límite de conexiones por organización alcanzado' },
                timestamp: Date.now()
            });
            ws.close(4029, 'Too many connections');
            return;
        }

        const clientId = crypto.randomUUID();
        const client: CommandCenterClient = {
            id: clientId,
            ws,
            unsubscribers: [],
            organizationId: auth.organizationId,
            userId: auth.userId,
            authType: auth.authType,
            subscriptions: new Set(),
            isAlive: true,
            connectedAt: new Date()
        };

        clients.set(clientId, client);
        orgClientCount.set(auth.organizationId, currentCount + 1);

        logger.info('Cliente conectado al Command Center', {
            clientId,
            orgId: auth.organizationId,
            authType: auth.authType
        });

        // Send welcome
        this.sendMessage(ws, {
            type: 'CONNECTION_ESTABLISHED',
            data: { clientId, organizationId: auth.organizationId },
            timestamp: Date.now()
        });

        // Wire message handler
        ws.on('message', (raw: Buffer) => {
            this.handleMessage(client, raw);
        });

        ws.on('close', () => {
            this.handleDisconnect(client);
        });

        ws.on('pong', () => {
            client.isAlive = true;
        });
    }

    // -----------------------------------------------------------------------
    // Authentication
    // -----------------------------------------------------------------------

    private static async authenticate(
        request: IncomingMessage
    ): Promise<{ userId: string; organizationId: string; authType: 'jwt' | 'apikey' } | null> {
        // 1. Try API Key
        const apiKey = request.headers['x-api-key'];
        if (apiKey) {
            const key = Array.isArray(apiKey) ? apiKey[0] : apiKey;
            try {
                const keyHash = hashApiKey(key);
                let org = await prisma.organization.findUnique({ where: { apiKeyHash: keyHash } });

                if (!org) {
                    org = await prisma.organization.findUnique({ where: { apiKey: key } });
                }

                if (org) {
                    return {
                        userId: `apikey:${org.id}`,
                        organizationId: org.id,
                        authType: 'apikey'
                    };
                }
            } catch (err) {
                logger.error('Error validando API Key en WS', {
                    error: err instanceof Error ? err.message : String(err)
                });
            }
            return null;
        }

        // 2. Try short-lived ticket (T3-03 — preferred, avoids JWT in URL)
        try {
            const url = new URL(request.url ?? '', `http://${request.headers.host ?? 'localhost'}`);
            const ticket = url.searchParams.get('ticket');
            if (ticket) {
                const stored = wsTickets.get(ticket);
                if (stored && Date.now() <= stored.expiresAt) {
                    wsTickets.delete(ticket); // single-use
                    return { userId: stored.userId, organizationId: stored.organizationId, authType: 'jwt' };
                }
                // Expired or unknown ticket — reject immediately (don't fall through to token)
                return null;
            }
        } catch {
            // Malformed URL — ignore
        }

        // 3. Try JWT from query param or Authorization header
        let token: string | null = null;

        // Query param: ?token=xxx (legacy — still supported for backward compatibility)
        try {
            const url = new URL(request.url ?? '', `http://${request.headers.host ?? 'localhost'}`);
            token = url.searchParams.get('token');
        } catch {
            // Malformed URL — ignore
        }

        // Authorization header fallback
        if (!token) {
            const authHeader = request.headers.authorization;
            if (authHeader?.startsWith('Bearer ')) {
                token = authHeader.slice(7);
            }
        }

        if (!token) return null;

        try {
            const decoded = jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] }) as {
                id?: string;
                userId?: string;
                organizationId?: string;
                orgId?: string;
            };
            const userId = decoded.id ?? decoded.userId;
            const orgId = decoded.organizationId ?? decoded.orgId;

            if (!userId || !orgId) return null;

            return { userId, organizationId: orgId, authType: 'jwt' };
        } catch {
            return null;
        }
    }

    // -----------------------------------------------------------------------
    // Message handling
    // -----------------------------------------------------------------------

    private static handleMessage(client: CommandCenterClient, raw: Buffer): void {
        let msg: { type?: string; channel?: string };
        try {
            msg = JSON.parse(raw.toString());
        } catch {
            this.sendMessage(client.ws as WebSocket, {
                type: 'ERROR',
                data: { message: 'JSON inválido' },
                timestamp: Date.now()
            });
            return;
        }

        switch (msg.type) {
            case 'PING':
                this.sendMessage(client.ws as WebSocket, {
                    type: 'PONG',
                    timestamp: Date.now()
                });
                break;

            case 'SUBSCRIBE':
                if (msg.channel) {
                    this.handleSubscribe(client, msg.channel);
                }
                break;

            case 'UNSUBSCRIBE':
                if (msg.channel) {
                    this.handleUnsubscribe(client, msg.channel);
                }
                break;

            default:
                this.sendMessage(client.ws as WebSocket, {
                    type: 'ERROR',
                    data: { message: `Tipo de mensaje no soportado: ${msg.type}` },
                    timestamp: Date.now()
                });
        }
    }

    private static async handleSubscribe(client: CommandCenterClient, channel: string): Promise<void> {
        const allowed = this.isChannelAllowed(channel);
        if (!allowed) {
            this.sendMessage(client.ws as WebSocket, {
                type: 'ERROR',
                data: { message: `Canal no permitido: ${channel}` },
                timestamp: Date.now()
            });
            return;
        }

        if (client.subscriptions.has(channel)) return;
        client.subscriptions.add(channel);

        // Wire up position forwarding for fleet:positions
        if (channel === 'fleet:positions') {
            const unsub = commandCenterService.onPositionUpdate(
                client.organizationId,
                (_orgId: string, position: VehiclePosition) => {
                    this.sendMessage(client.ws as WebSocket, {
                        type: 'POSITION_UPDATE',
                        data: position,
                        channel: 'fleet:positions',
                        timestamp: Date.now()
                    });
                }
            );
            client.unsubscribers!.push(unsub);

            // Send initial state snapshot so the client doesn't wait for the next poll
            const positions = commandCenterService.getOrgPositions(client.organizationId);
            if (positions.length > 0) {
                this.sendMessage(client.ws as WebSocket, {
                    type: 'POSITION_BATCH',
                    data: positions,
                    channel: 'fleet:positions',
                    timestamp: Date.now()
                });
            }
        }

        // Wire up alert forwarding for fleet:alerts
        if (channel === 'fleet:alerts') {
            const unsub = commandCenterService.onAlertUpdate(
                client.organizationId,
                (_orgId: string, alert: unknown) => {
                    this.sendMessage(client.ws as WebSocket, {
                        type: 'ALERT',
                        data: alert,
                        channel: 'fleet:alerts',
                        timestamp: Date.now()
                    });
                }
            );
            client.unsubscribers!.push(unsub);
        }

        // Wire up stability + vehicle state forwarding for fleet:stability
        if (channel === 'fleet:stability') {
            const unsubStability = commandCenterService.onStabilityUpdate(
                client.organizationId,
                (_orgId: string, data: unknown) => {
                    this.sendMessage(client.ws as WebSocket, {
                        type: 'STABILITY_UPDATE',
                        data,
                        channel: 'fleet:stability',
                        timestamp: Date.now()
                    });
                }
            );
            client.unsubscribers!.push(unsubStability);

            const unsubVehicleState = commandCenterService.onVehicleStateUpdate(
                client.organizationId,
                (_orgId: string, data: unknown) => {
                    this.sendMessage(client.ws as WebSocket, {
                        type: 'VEHICLE_STATE_CHANGE',
                        data,
                        channel: 'fleet:stability',
                        timestamp: Date.now()
                    });
                }
            );
            client.unsubscribers!.push(unsubVehicleState);
        }

        // Wire up vehicle-specific telemetry channel: vehicle:<id>:telemetry
        const vehicleMatch = channel.match(/^vehicle:([^:]+):telemetry$/);
        if (vehicleMatch) {
            const vehicleId = vehicleMatch[1];

            // Validate vehicle belongs to this client's organization
            const position = commandCenterService.getVehiclePosition(vehicleId);
            if (position && position.organizationId !== client.organizationId) {
                client.subscriptions.delete(channel);
                this.sendMessage(client.ws as WebSocket, {
                    type: 'ERROR',
                    data: { message: `Vehículo no pertenece a tu organización: ${vehicleId}` },
                    timestamp: Date.now()
                });
                return;
            }

            // Send current position immediately if available
            if (position) {
                this.sendMessage(client.ws as WebSocket, {
                    type: 'POSITION_UPDATE',
                    data: position,
                    channel,
                    timestamp: Date.now()
                });
            }

            // Forward only this vehicle's updates
            const unsub = commandCenterService.onPositionUpdate(
                client.organizationId,
                (_orgId: string, pos: VehiclePosition) => {
                    if (pos.vehicleId === vehicleId) {
                        this.sendMessage(client.ws as WebSocket, {
                            type: 'POSITION_UPDATE',
                            data: pos,
                            channel,
                            timestamp: Date.now()
                        });
                    }
                }
            );
            client.unsubscribers!.push(unsub);
        }

        // Wire up training live channel: training:<sessionId>:live
        const trainingMatch = channel.match(/^training:([^:]+):live$/);
        if (trainingMatch) {
            const sessionId = trainingMatch[1];

            // Import TrainingLiveService
            const { trainingLiveService } = await import('../services/realtime/TrainingLiveService');
            const session = trainingLiveService.getSession(sessionId);

            // Send current state if exists
            if (session) {
                this.sendMessage(client.ws as WebSocket, {
                    type: 'TRAINING_SESSION_STATE',
                    data: session,
                    channel,
                    timestamp: Date.now()
                });
            }

            // Subscribe to Redis pattern for training live updates
            const unsub = await import('../services/RedisPubSubService').then(m => 
                m.redisPubSub.psubscribe(`cc:org:${client.organizationId}:training:${sessionId}:*`, (_ch: string, data: unknown) => {
                    this.sendMessage(client.ws as WebSocket, {
                        type: 'TRAINING_UPDATE',
                        data,
                        channel,
                        timestamp: Date.now()
                    });
                })
            );
            client.unsubscribers!.push(() => {
                import('../services/RedisPubSubService').then(m =>
                    m.redisPubSub.unsubscribe(`cc:org:${client.organizationId}:training:${sessionId}:live`).catch(() => {})
                );
            });
        }

        logger.debug('Cliente suscrito a canal', {
            clientId: client.id,
            channel
        });
    }

    private static handleUnsubscribe(client: CommandCenterClient, channel: string): void {
        client.subscriptions.delete(channel);
        logger.debug('Cliente desuscrito de canal', {
            clientId: client.id,
            channel
        });
    }

    private static isChannelAllowed(channel: string): boolean {
        const allowed = [
            'fleet:positions',
            'fleet:alerts',
            'fleet:stability',
            'anomalies'
        ];
        if (allowed.includes(channel)) return true;

        // vehicle:<id>:telemetry or vehicle:<id>:events
        if (/^vehicle:[^:]+:(telemetry|events)$/.test(channel)) return true;

        // training:<sessionId>:live
        if (/^training:[^:]+:live$/.test(channel)) return true;

        return false;
    }

    // -----------------------------------------------------------------------
    // Disconnect
    // -----------------------------------------------------------------------

    private static handleDisconnect(client: CommandCenterClient): void {
        // T5-04 FIX: liberar todos los listeners del cliente para evitar memory leak
        for (const unsub of client.unsubscribers ?? []) {
            try { unsub(); } catch (err) {
                logger.warn('Error en unsubscribe al desconectar cliente', {
                    clientId: client.id,
                    error: err instanceof Error ? err.message : String(err)
                });
            }
        }
        client.unsubscribers = [];

        clients.delete(client.id);
        const count = orgClientCount.get(client.organizationId) ?? 1;
        if (count <= 1) {
            orgClientCount.delete(client.organizationId);
        } else {
            orgClientCount.set(client.organizationId, count - 1);
        }

        logger.info('Cliente desconectado del Command Center', {
            clientId: client.id,
            orgId: client.organizationId,
            subscriptions: Array.from(client.subscriptions)
        });
    }

    // -----------------------------------------------------------------------
    // Heartbeat
    // -----------------------------------------------------------------------

    private static startHeartbeat(): void {
        this.heartbeatTimer = setInterval(() => {
            for (const client of clients.values()) {
                const ws = client.ws as WebSocket;
                if (!client.isAlive) {
                    ws.terminate();
                    this.handleDisconnect(client);
                    continue;
                }
                client.isAlive = false;
                ws.ping();
            }
        }, HEARTBEAT_INTERVAL_MS);
    }

    // -----------------------------------------------------------------------
    // Send helper
    // -----------------------------------------------------------------------

    private static sendMessage(ws: WebSocket, message: CCWebSocketMessage): void {
        if (ws.readyState !== WebSocket.OPEN) return;
        try {
            ws.send(JSON.stringify(message));
        } catch (err) {
            logger.error('Error enviando mensaje WS', {
                error: err instanceof Error ? err.message : String(err)
            });
        }
    }
}
