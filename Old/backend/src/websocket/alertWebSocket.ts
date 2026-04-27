import { WebSocket, WebSocketServer } from 'ws';
import { IncomingMessage } from 'http';
import { Duplex } from 'stream';
import { URL } from 'url';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { AlertService } from '../services/AlertService';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { generateSecureId } from '../utils/secureId';

interface AuthenticatedAlertClient extends WebSocket {
    organizationId?: string;
    userId?: string;
}

export class AlertWebSocket {
    private static wss: WebSocketServer | null = null;
    private static clients: Set<AuthenticatedAlertClient> = new Set();

    // Inicializar servidor WebSocket de alertas
    static init(): void {
        if (this.wss) {
            logger.warn('WebSocket de alertas ya inicializado');
            return;
        }

        this.wss = new WebSocketServer({
            noServer: true,
            perMessageDeflate: false,
        });

        logger.info('Servidor WebSocket de alertas iniciado en /ws/alerts');

        this.wss.on('connection', (ws: AuthenticatedAlertClient, request: IncomingMessage) => {
            // Authenticate the connection
            const auth = this.authenticateRequest(request);
            if (!auth) {
                this.sendToClient(ws, {
                    type: 'ERROR',
                    data: { message: 'Autenticación requerida' },
                });
                ws.close(4001, 'Unauthorized');
                return;
            }

            // Store tenant info on the socket
            ws.organizationId = auth.organizationId;
            ws.userId = auth.userId;

            const clientId = this.generateClientId();
            logger.info('Cliente conectado a alertas WebSocket', {
                clientId,
                ip: request.socket.remoteAddress,
                userAgent: request.headers['user-agent'],
                orgId: auth.organizationId,
            });

            // Registrar cliente
            this.clients.add(ws);
            AlertService.registerWebSocketClient(ws);

            // Enviar mensaje de bienvenida
            this.sendToClient(ws, {
                type: 'CONNECTION_ESTABLISHED',
                data: {
                    clientId,
                    timestamp: new Date().toISOString(),
                    message: 'Conexión establecida con el servidor de alertas',
                },
            });

            // Manejar mensajes del cliente
            ws.on('message', (data: Buffer) => {
                try {
                    const message = JSON.parse(data.toString());
                    this.handleClientMessage(ws, message, clientId);
                } catch (error) {
                    logger.error('Error procesando mensaje del cliente', {
                        error,
                        clientId,
                        data: data.toString(),
                    });
                }
            });

            // Manejar cierre de conexión
            ws.on('close', (code: number, reason: Buffer) => {
                this.clients.delete(ws);
                logger.info('Cliente desconectado de alertas WebSocket', {
                    clientId,
                    code,
                    reason: reason.toString(),
                    totalClients: this.clients.size,
                });
            });

            // Manejar errores
            ws.on('error', (error: Error) => {
                logger.error('Error en WebSocket de alertas', {
                    error,
                    clientId,
                });
                this.clients.delete(ws);
            });

            // Enviar ping periódico para mantener la conexión
            const pingInterval = setInterval(() => {
                if (ws.readyState === WebSocket.OPEN) {
                    ws.ping();
                } else {
                    clearInterval(pingInterval);
                }
            }, 30000); // 30 segundos

            ws.on('pong', () => {
                logger.debug('Pong recibido del cliente', { clientId });
            });
        });

        this.wss.on('error', (error: Error) => {
            logger.error('Error en servidor WebSocket de alertas', { error });
        });

        logger.info('Servidor WebSocket de alertas iniciado', {
            path: '/ws/alerts',
        });
    }

    static handleUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
        if (!this.wss) return;
        this.wss.handleUpgrade(request, socket, head, (ws) => {
            this.wss!.emit('connection', ws, request);
        });
    }

    // Cerrar servidor WebSocket
    static close(): void {
        if (this.wss) {
            this.wss.close();
            this.wss = null;
            this.clients.clear();
            logger.info('Servidor WebSocket de alertas cerrado');
        }
    }

    // Enviar mensaje a un cliente específico
    private static sendToClient(ws: WebSocket, message: Record<string, unknown>): void {
        if (ws.readyState === WebSocket.OPEN) {
            try {
                ws.send(JSON.stringify(message));
            } catch (error) {
                logger.error('Error enviando mensaje a cliente', { error });
            }
        }
    }

    /**
     * @deprecated Use broadcastToOrganization() instead — unscoped broadcast
     * is a multi-tenant isolation risk. This method now logs a warning and
     * is restricted to non-production environments.
     */
    static broadcast(message: Record<string, unknown>): void {
        logger.warn('AlertWebSocket.broadcast() called without org scope — use broadcastToOrganization()', {
            messageType: message.type,
        });

        if (process.env.NODE_ENV === 'production') {
            logger.error('BLOCKED: unscoped broadcast in production — refusing to send');
            return;
        }

        let sentCount = 0;
        const messageStr = JSON.stringify(message);

        this.clients.forEach((client) => {
            if (client.readyState === WebSocket.OPEN) {
                try {
                    client.send(messageStr);
                    sentCount++;
                } catch (error) {
                    logger.error('Error enviando mensaje broadcast', { error });
                    this.clients.delete(client);
                }
            } else {
                this.clients.delete(client);
            }
        });

        logger.info('Mensaje broadcast enviado (dev only)', {
            sentCount,
            totalClients: this.clients.size,
            messageType: message.type,
        });
    }

    // Enviar mensaje a clientes de una organización específica
    static broadcastToOrganization(organizationId: string, message: Record<string, unknown>): void {
        let sentCount = 0;
        const messageStr = JSON.stringify({ ...message, organizationId });

        this.clients.forEach((client) => {
            if (client.organizationId === organizationId && client.readyState === WebSocket.OPEN) {
                try {
                    client.send(messageStr);
                    sentCount++;
                } catch (error) {
                    logger.error('Error enviando mensaje a org', { error, organizationId });
                    this.clients.delete(client);
                }
            }
        });

        logger.info('Mensaje broadcast a organización enviado', {
            organizationId,
            sentCount,
            messageType: message.type,
        });
    }

    // Autenticar la conexión WebSocket via JWT
    private static authenticateRequest(req: IncomingMessage): { userId: string; organizationId: string } | null {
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
            const decoded = jwt.verify(token, config.jwt.secret, { algorithms: ['HS256'] }) as {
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

    // Manejar mensajes del cliente
    private static handleClientMessage(ws: WebSocket, message: Record<string, unknown>, clientId: string): void {
        logger.debug('Mensaje recibido del cliente', {
            clientId,
            messageType: message.type,
        });

        switch (message.type) {
            case 'PING':
                this.sendToClient(ws, {
                    type: 'PONG',
                    data: {
                        timestamp: new Date().toISOString(),
                    },
                });
                break;

            case 'SUBSCRIBE_ALERTS':
                this.sendToClient(ws, {
                    type: 'SUBSCRIPTION_CONFIRMED',
                    data: {
                        message: 'Suscripción a alertas confirmada',
                        timestamp: new Date().toISOString(),
                    },
                });
                break;

            case 'UNSUBSCRIBE_ALERTS':
                this.sendToClient(ws, {
                    type: 'UNSUBSCRIPTION_CONFIRMED',
                    data: {
                        message: 'Suscripción a alertas cancelada',
                        timestamp: new Date().toISOString(),
                    },
                });
                break;

            case 'GET_ALERT_HISTORY':
                this.handleGetAlertHistory(ws as AuthenticatedAlertClient);
                break;

            default:
                logger.warn('Tipo de mensaje no reconocido', {
                    clientId,
                    messageType: message.type,
                });
                this.sendToClient(ws, {
                    type: 'ERROR',
                    data: {
                        message: 'Tipo de mensaje no reconocido',
                        timestamp: new Date().toISOString(),
                    },
                });
        }
    }

    // Obtener historial real de alertas desde la base de datos
    private static async handleGetAlertHistory(ws: AuthenticatedAlertClient): Promise<void> {
        const orgId = ws.organizationId;
        if (!orgId) {
            this.sendToClient(ws, {
                type: 'ALERT_HISTORY',
                data: { alerts: [], timestamp: new Date().toISOString() },
            });
            return;
        }

        try {
            const alerts = await prisma.alert.findMany({
                where: { organizationId: orgId },
                orderBy: { createdAt: 'desc' },
                take: 50,
                select: {
                    id: true,
                    type: true,
                    severity: true,
                    title: true,
                    description: true,
                    vehicleId: true,
                    vehicleName: true,
                    acknowledged: true,
                    createdAt: true,
                    resolvedAt: true,
                },
            });

            this.sendToClient(ws, {
                type: 'ALERT_HISTORY',
                data: {
                    alerts,
                    total: alerts.length,
                    timestamp: new Date().toISOString(),
                },
            });
        } catch (error) {
            logger.error('Error obteniendo historial de alertas', { error, orgId });
            this.sendToClient(ws, {
                type: 'ALERT_HISTORY',
                data: { alerts: [], timestamp: new Date().toISOString() },
            });
        }
    }

    // Generar ID único para el cliente
    private static generateClientId(): string {
        return generateSecureId('client');
    }

    // Obtener estadísticas del WebSocket
    static getStats(): { totalClients: number; serverStatus: string; uptime: number } {
        return {
            totalClients: this.clients.size,
            serverStatus: this.wss ? 'running' : 'stopped',
            uptime: this.wss ? Date.now() - ((this.wss as unknown as { startTime?: number }).startTime ?? 0) : 0,
        };
    }

    // Enviar alerta de emergencia (scoped por organización)
    static sendEmergencyAlert(organizationId: string, alert: Record<string, unknown>): void {
        this.broadcastToOrganization(organizationId, {
            type: 'EMERGENCY_ALERT',
            data: alert,
            timestamp: new Date().toISOString(),
            priority: 'HIGH',
        });
    }

    // Enviar alerta de vehículo (scoped por organización)
    static sendVehicleAlert(organizationId: string, alert: Record<string, unknown>): void {
        this.broadcastToOrganization(organizationId, {
            type: 'VEHICLE_ALERT',
            data: alert,
            timestamp: new Date().toISOString(),
            priority: 'MEDIUM',
        });
    }

    // Enviar alerta de geocerca (scoped por organización)
    static sendGeofenceAlert(organizationId: string, alert: Record<string, unknown>): void {
        this.broadcastToOrganization(organizationId, {
            type: 'GEOFENCE_ALERT',
            data: alert,
            timestamp: new Date().toISOString(),
            priority: 'MEDIUM',
        });
    }

    // Enviar notificación del sistema (scoped por organización)
    static sendSystemNotification(organizationId: string, notification: Record<string, unknown>): void {
        this.broadcastToOrganization(organizationId, {
            type: 'SYSTEM_NOTIFICATION',
            data: notification,
            timestamp: new Date().toISOString(),
            priority: 'LOW',
        });
    }
}
