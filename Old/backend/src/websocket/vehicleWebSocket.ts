/**
 * VehicleWebSocket — WebSocket gateway para vehículos (RPi)
 *
 * Path: /ws/vehicle
 *
 * Protocol:
 *   Vehicle → Server:
 *     { type: "GPS",     timestamp: "2026-01-01T12:00:00Z", data: { lat, lon, ... } }
 *     { type: "STABILITY", timestamp: "2026-01-01T12:00:00Z", data: { ax, ay, az, ... } }
 *     { type: "ROTATIVO", timestamp: "2026-01-01T12:00:00Z", data: { status: 0|1 } }
 *     { type: "HEARTBEAT", timestamp: "2026-01-01T12:00:00Z", data: {} }
 *
 *   Server → Vehicle:
 *     { type: "ACK",     timestamp, data: { receivedAt } }
 *     { type: "PING" }
 *     { type: "PONG" }
 *     { type: "DIAGNOSTIC", data: { ... } }
 *     { type: "CONFIG_UPDATE", data: { ... } }
 *     { type: "REBOOT" }
 *
 * Auth: Device token (dbt_...) via ?token= query param
 */

import { IncomingMessage } from 'http';
import { Duplex } from 'stream';
import { WebSocket, WebSocketServer } from 'ws';
import { URL } from 'url';
import { createLogger } from '../utils/logger';
import { validateToken, type DeviceAuthResult } from '../services/realtime/DeviceTokenService';
import { sessionBufferService } from '../services/realtime/SessionBufferService';
import { commandCenterService } from '../services/CommandCenterService';
import { redisPubSub } from '../services/RedisPubSubService';
import {
    VehicleTelemetryMessage,
    VehicleCommandMessage,
    VehiclePosition,
    VehicleStatus,
    CC_REDIS_CHANNELS,
    VehicleWSClient
} from '../types/commandCenter';

const logger = createLogger('VehicleWS');

const HEARTBEAT_INTERVAL_MS = 30_000;
const MAX_PAYLOAD_SIZE = 4 * 1024; // 4KB max per message
const RATE_LIMIT_PER_SEC = 20; // max 20 msgs/sec per vehicle

// ---------------------------------------------------------------------------
// Client registry
// ---------------------------------------------------------------------------

const clients = new Map<string, VehicleWSClient>();
const vehicleClients = new Map<string, string>(); // vehicleId → clientId

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export class VehicleWebSocket {
    private static wss: WebSocketServer | null = null;
    private static heartbeatTimer: NodeJS.Timeout | null = null;
    private static rateLimitMap = new Map<string, { count: number; resetAt: number }>();

    /**
     * Initialize the WebSocket server.
     * Call once from index.ts after the HTTP server is created.
     */
    static init(): void {
        if (this.wss) {
            logger.warn('Vehicle WebSocket ya inicializado');
            return;
        }

        this.wss = new WebSocketServer({
            noServer: true,
            perMessageDeflate: false,
            maxPayload: MAX_PAYLOAD_SIZE
        });

        this.wss.on('connection', (ws: WebSocket, request: IncomingMessage) => {
            this.handleConnection(ws, request);
        });

        this.startHeartbeat();

        logger.info('Vehicle WebSocket iniciado en /ws/vehicle');
    }

    static handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
        if (!this.wss) return;
        this.wss.handleUpgrade(request, socket, head, (ws) => {
            this.wss!.emit('connection', ws, request);
        });
    }

    /**
     * Graceful shutdown
     */
    static shutdown(): void {
        if (this.heartbeatTimer) {
            clearInterval(this.heartbeatTimer);
            this.heartbeatTimer = null;
        }

        for (const client of clients.values()) {
            const ws = client.ws as WebSocket;
            ws.close(1001, 'Server shutting down');
        }
        clients.clear();
        vehicleClients.clear();
        this.rateLimitMap.clear();

        if (this.wss) {
            this.wss.close();
            this.wss = null;
        }

        logger.info('Vehicle WebSocket cerrado');
    }

    static getStats(): { totalClients: number; vehiclesConnected: string[] } {
        return {
            totalClients: clients.size,
            vehiclesConnected: Array.from(vehicleClients.keys())
        };
    }

    // -----------------------------------------------------------------------
    // Connection lifecycle
    // -----------------------------------------------------------------------

    private static async handleConnection(ws: WebSocket, request: IncomingMessage): Promise<void> {
        // Buffer messages received during async auth to avoid race condition
        const pendingMessages: Buffer[] = [];
        let authenticated = false;

        ws.on('message', (raw: Buffer) => {
            if (authenticated) {
                this.handleMessage(client!, raw);
            } else {
                pendingMessages.push(raw);
            }
        });

        const auth = await this.authenticate(request);

        if (!auth) {
            this.sendToClient(ws, {
                type: 'ACK',
                timestamp: Date.now(),
                data: { error: 'Autenticación inválida' }
            });
            ws.close(4001, 'Unauthorized');
            return;
        }

        const clientId = crypto.randomUUID();
        const client: VehicleWSClient = {
            id: clientId,
            ws,
            vehicleId: auth.vehicleId,
            organizationId: auth.organizationId,
            deviceIdentifier: auth.deviceIdentifier,
            isAlive: true,
            connectedAt: new Date()
        };

        clients.set(clientId, client);
        vehicleClients.set(auth.vehicleId, clientId);
        authenticated = true;

        logger.info('Vehículo conectado al WebSocket', {
            clientId,
            vehicleId: auth.vehicleId,
            identifier: auth.deviceIdentifier,
            orgId: auth.organizationId
        });

        // Send welcome
        this.sendToClient(ws, {
            type: 'ACK',
            timestamp: Date.now(),
            data: {
                message: 'Conexión establecida',
                vehicleId: auth.vehicleId,
                serverTime: new Date().toISOString()
            }
        });

        // Drain buffered messages received during auth
        for (const raw of pendingMessages) {
            this.handleMessage(client, raw);
        }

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
    ): Promise<DeviceAuthResult | null> {
        let token: string | null = null;

        try {
            const url = new URL(request.url ?? '', `http://${request.headers.host ?? 'localhost'}`);
            token = url.searchParams.get('token');
        } catch {
            return null;
        }

        if (!token) return null;

        return await validateToken(token);
    }

    // -----------------------------------------------------------------------
    // Message handling
    // -----------------------------------------------------------------------

    private static handleMessage(client: VehicleWSClient, raw: Buffer): void {
        // Rate limiting
        if (!this.checkRateLimit(client.vehicleId)) {
            logger.warn('Rate limit excedido', { vehicleId: client.vehicleId });
            return;
        }

        // Size check
        if (raw.length > MAX_PAYLOAD_SIZE) {
            logger.warn('Payload demasiado grande', {
                vehicleId: client.vehicleId,
                size: raw.length
            });
            return;
        }

        let msg: VehicleTelemetryMessage;
        try {
            msg = JSON.parse(raw.toString());
        } catch {
            this.sendToClient(client.ws as WebSocket, {
                type: 'ACK',
                timestamp: Date.now(),
                data: { error: 'JSON inválido' }
            });
            return;
        }

        // Process based on type
        switch (msg.type) {
            case 'GPS':
                this.handleGPS(client, msg);
                break;
            case 'STABILITY':
                this.handleStability(client, msg);
                break;
            case 'ROTATIVO':
                this.handleRotativo(client, msg);
                break;
            case 'HEARTBEAT':
                this.handleHeartbeat(client, msg);
                break;
            case 'CAN':
                this.handleCAN(client, msg);
                break;
            default:
                logger.warn('Tipo de mensaje desconocido', {
                    vehicleId: client.vehicleId,
                    type: msg.type
                });
        }
    }

    private static handleGPS(client: VehicleWSClient, msg: VehicleTelemetryMessage): void {
        const data = msg.data as { lat: number; lon: number; alt: number; speed: number; heading: number; hdop: number; satellites: number; fix: number };
        const now = new Date();

        // Derive status
        let status: VehicleStatus = 'stopped';
        if (data.speed > 3) status = 'moving';
        else if (data.speed > 0.5) status = 'idle';

        const position: VehiclePosition = {
            vehicleId: client.vehicleId,
            vehicleName: client.deviceIdentifier,
            organizationId: client.organizationId,
            latitude: data.lat,
            longitude: data.lon,
            altitude: data.alt,
            heading: data.heading,
            speed: data.speed,
            satellites: data.satellites,
            accuracy: data.hdop,
            timestamp: msg.timestamp,
            receivedAt: now.toISOString(),
            status
        };

        // 1. Publish to Redis PubSub for the Command Center
        redisPubSub.publish(CC_REDIS_CHANNELS.positions(client.organizationId), position)
            .catch((err) => logger.error('Error publicando posición', { err }));

        // 2. Add to SessionBuffer for persistence
        sessionBufferService.addPacket(
            client.vehicleId,
            client.organizationId,
            'GPS',
            msg.timestamp,
            data as unknown as Record<string, unknown>
        ).catch((err) => logger.error('Error adding to SessionBuffer', { err }));

        // ACK to vehicle
        this.sendToClient(client.ws as WebSocket, {
            type: 'ACK',
            timestamp: Date.now(),
            data: { receivedAt: now.toISOString(), type: 'GPS' }
        });

        logger.debug('GPS recibido', {
            vehicleId: client.vehicleId,
            lat: data.lat.toFixed(5),
            lon: data.lon.toFixed(5),
            speed: data.speed
        });
    }

    private static handleStability(client: VehicleWSClient, msg: VehicleTelemetryMessage): void {
        const data = msg.data as Record<string, unknown>;

        // 1. Publish stability data
        redisPubSub.publish(CC_REDIS_CHANNELS.stability(client.organizationId), {
            vehicleId: client.vehicleId,
            timestamp: msg.timestamp,
            data
        }).catch((err) => logger.error('Error publicando estabilidad', { err }));

        // 2. Add to SessionBuffer
        sessionBufferService.addPacket(
            client.vehicleId,
            client.organizationId,
            'STABILITY',
            msg.timestamp,
            data
        ).catch((err) => logger.error('Error adding stability to SessionBuffer', { err }));

        // ACK
        this.sendToClient(client.ws as WebSocket, {
            type: 'ACK',
            timestamp: Date.now(),
            data: { receivedAt: new Date().toISOString(), type: 'STABILITY' }
        });
    }

    private static handleRotativo(client: VehicleWSClient, msg: VehicleTelemetryMessage): void {
        const data = msg.data as { status: 0 | 1 };

        // 1. Publish vehicle state change
        redisPubSub.publish(CC_REDIS_CHANNELS.vehicleState(client.organizationId), {
            vehicleId: client.vehicleId,
            timestamp: msg.timestamp,
            type: 'ROTATIVO',
            status: data.status
        }).catch((err) => logger.error('Error publicando rotativo', { err }));

        // 2. Add to SessionBuffer
        sessionBufferService.addPacket(
            client.vehicleId,
            client.organizationId,
            'ROTATIVO',
            msg.timestamp,
            data as unknown as Record<string, unknown>
        ).catch((err) => logger.error('Error adding rotativo to SessionBuffer', { err }));

        this.sendToClient(client.ws as WebSocket, {
            type: 'ACK',
            timestamp: Date.now(),
            data: { receivedAt: new Date().toISOString(), type: 'ROTATIVO' }
        });
    }

    private static handleHeartbeat(client: VehicleWSClient, msg: VehicleTelemetryMessage): void {
        client.isAlive = true;

        this.sendToClient(client.ws as WebSocket, {
            type: 'PONG',
            timestamp: Date.now()
        });
    }

    private static handleCAN(client: VehicleWSClient, msg: VehicleTelemetryMessage): void {
        // TODO: Process CAN data
        this.sendToClient(client.ws as WebSocket, {
            type: 'ACK',
            timestamp: Date.now(),
            data: { receivedAt: new Date().toISOString(), type: 'CAN' }
        });
    }

    // -----------------------------------------------------------------------
    // Rate limiting
    // -----------------------------------------------------------------------

    private static checkRateLimit(vehicleId: string): boolean {
        const now = Date.now();
        const windowStart = Math.floor(now / 1000) * 1000;

        const current = this.rateLimitMap.get(vehicleId);
        if (!current || current.resetAt !== windowStart) {
            this.rateLimitMap.set(vehicleId, { count: 1, resetAt: windowStart });
            return true;
        }

        if (current.count >= RATE_LIMIT_PER_SEC) {
            return false;
        }

        current.count++;
        return true;
    }

    // -----------------------------------------------------------------------
    // Disconnect
    // -----------------------------------------------------------------------

    private static handleDisconnect(client: VehicleWSClient): void {
        clients.delete(client.id);
        vehicleClients.delete(client.vehicleId);

        logger.info('Vehículo desconectado del WebSocket', {
            clientId: client.id,
            vehicleId: client.vehicleId,
            identifier: client.deviceIdentifier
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

            // Clean old rate limit entries
            const now = Date.now();
            for (const [vehicleId, data] of this.rateLimitMap.entries()) {
                if (data.resetAt < now - 5000) {
                    this.rateLimitMap.delete(vehicleId);
                }
            }
        }, HEARTBEAT_INTERVAL_MS);
    }

    // -----------------------------------------------------------------------
    // Send helper
    // -----------------------------------------------------------------------

    private static sendToClient(ws: WebSocket, message: VehicleCommandMessage): void {
        if (ws.readyState !== WebSocket.OPEN) return;
        try {
            ws.send(JSON.stringify(message));
        } catch (err) {
            logger.error('Error enviando mensaje al vehículo', {
                error: err instanceof Error ? err.message : String(err)
            });
        }
    }

    // -----------------------------------------------------------------------
    // Public: Send command to vehicle (called from REST/other services)
    // -----------------------------------------------------------------------

    static async sendCommand(vehicleId: string, command: VehicleCommandMessage): Promise<boolean> {
        const clientId = vehicleClients.get(vehicleId);
        if (!clientId) {
            logger.warn('Vehículo no conectado', { vehicleId });
            return false;
        }

        const client = clients.get(clientId);
        if (!client) return false;

        this.sendToClient(client.ws as WebSocket, command);
        return true;
    }
}