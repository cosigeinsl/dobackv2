import { IncomingMessage } from 'http';
import { Duplex } from 'stream';
import { URL } from 'url';
import WebSocket from 'ws';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { logger } from '../utils/logger';

interface AuthenticatedWebSocket extends WebSocket {
    organizationId?: string;
    userId?: string;
}

export class WebSocketService {
    private wss: WebSocket.Server;
    private clients: Set<AuthenticatedWebSocket> = new Set();
    private pingInterval: NodeJS.Timeout | null = null;
    private readonly PING_INTERVAL = 30000; // 30 segundos

    constructor() {
        this.wss = new WebSocket.Server({
            noServer: true,
            perMessageDeflate: {
                zlibDeflateOptions: {
                    chunkSize: 1024,
                    memLevel: 7,
                    level: 3
                },
                zlibInflateOptions: {
                    chunkSize: 10 * 1024
                },
                clientNoContextTakeover: true,
                serverNoContextTakeover: true,
                serverMaxWindowBits: 10,
                concurrencyLimit: 10,
                threshold: 1024
            }
        });
        this.setupWebSocket();
        if (process.env.NODE_ENV !== 'test') {
            this.startPingInterval();
        }
    }

    handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
        this.wss.handleUpgrade(request, socket, head, (ws) => {
            this.wss.emit('connection', ws, request);
        });
    }

    private authenticateRequest(req: IncomingMessage): { userId: string; organizationId: string } | null {
        let token: string | null = null;

        // 1. Try query param: ?token=xxx
        try {
            const url = new URL(req.url ?? '', `http://${req.headers.host ?? 'localhost'}`);
            token = url.searchParams.get('token');
        } catch {
            // Malformed URL — ignore
        }

        // 2. Fallback to Authorization header
        if (!token) {
            const authHeader = req.headers.authorization;
            if (authHeader?.startsWith('Bearer ')) {
                token = authHeader.slice(7);
            }
        }

        if (!token) return null;

        try {
            const decoded = jwt.verify(token, config.jwt.secret) as {
                id?: string;
                userId?: string;
                organizationId?: string;
                orgId?: string;
            };
            const userId = decoded.id ?? decoded.userId;
            const orgId = decoded.organizationId ?? decoded.orgId;

            if (!userId || !orgId) return null;

            return { userId, organizationId: orgId };
        } catch {
            return null;
        }
    }

    private setupWebSocket() {
        this.wss.on('connection', (ws: AuthenticatedWebSocket, req: IncomingMessage) => {
            const clientIp = req.socket.remoteAddress;

            // Authenticate the connection
            const auth = this.authenticateRequest(req);
            if (!auth) {
                this.sendToClient(ws, { type: 'error', message: 'Autenticación requerida' });
                ws.close(4001, 'Unauthorized');
                return;
            }

            // Store tenant info on the socket
            ws.organizationId = auth.organizationId;
            ws.userId = auth.userId;

            logger.info('Nueva conexión WebSocket establecida', {
                clientIp,
                userId: auth.userId,
                orgId: auth.organizationId,
            });
            this.clients.add(ws);

            // Enviar mensaje de bienvenida
            this.sendToClient(ws, { type: 'welcome', message: 'Conexión establecida' });

            ws.on('message', (message) => this.handleMessage(ws, message));

            ws.on('close', () => {
                logger.info('Conexión WebSocket cerrada', { clientIp });
                this.clients.delete(ws);
            });

            ws.on('error', (error) => {
                logger.error('Error en WebSocket:', { error, clientIp });
                this.clients.delete(ws);
            });

            ws.on('pong', () => {
                logger.debug('Pong recibido', { clientIp });
            });
        });

        this.wss.on('error', (error) => {
            logger.error('Error en el servidor WebSocket:', error);
        });
    }

    private startPingInterval() {
        this.pingInterval = setInterval(() => {
            this.clients.forEach((client) => {
                if (client.readyState === WebSocket.OPEN) {
                    try {
                        client.ping();
                    } catch (error) {
                        logger.error('Error enviando ping:', error);
                        this.clients.delete(client);
                    }
                }
            });
        }, this.PING_INTERVAL);
    }

    private handleMessage(ws: AuthenticatedWebSocket, message: WebSocket.Data) {
        try {
            const data = JSON.parse(message.toString());
            logger.debug('Mensaje WebSocket recibido:', data);

            // Procesar el mensaje según su tipo
            switch (data.type) {
                case 'ping':
                    this.sendToClient(ws, { type: 'pong', timestamp: Date.now() });
                    break;
                default:
                    // Broadcast scoped to the sender's organization
                    if (ws.organizationId) {
                        this.broadcastToOrganization(ws.organizationId, data);
                    }
            }
        } catch (error: unknown) {
            logger.error('Error procesando mensaje WebSocket:', error);
            this.sendToClient(ws, {
                type: 'error',
                message: 'Error procesando mensaje',
                error: error instanceof Error ? error.message : String(error)
            });
        }
    }

    public broadcast(data: unknown) {
        const message = JSON.stringify(data);
        this.clients.forEach((client) => {
            if (client.readyState === WebSocket.OPEN) {
                try {
                    client.send(message);
                } catch (error) {
                    logger.error('Error enviando mensaje broadcast:', error);
                    this.clients.delete(client);
                }
            }
        });
    }

    public broadcastToOrganization(organizationId: string, data: unknown) {
        const message = JSON.stringify(data);
        this.clients.forEach((client) => {
            if (client.organizationId === organizationId && client.readyState === WebSocket.OPEN) {
                try {
                    client.send(message);
                } catch (error) {
                    logger.error('Error enviando mensaje broadcast a org:', error);
                    this.clients.delete(client);
                }
            }
        });
    }

    public sendToClient(client: WebSocket, data: unknown) {
        if (client.readyState === WebSocket.OPEN) {
            try {
                client.send(JSON.stringify(data));
            } catch (error) {
                logger.error('Error enviando mensaje a cliente:', error);
                this.clients.delete(client);
            }
        }
    }

    public close() {
        if (this.pingInterval) {
            clearInterval(this.pingInterval);
        }
        this.wss.close(() => {
            logger.info('Servidor WebSocket cerrado');
        });
    }
}
