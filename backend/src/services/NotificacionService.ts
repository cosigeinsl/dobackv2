
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';



interface NotificacionConfig {
    destinatarios?: string[];
    mensaje: string;
    retardo?: number;
}

export class NotificacionService {
    private notificacionesPendientes: Map<
        string,
        {
            timestamp: number;
            mensajes: string[];
            prioridad: number;
        }
    > = new Map();

    private prioridades = {
        CRITICA: 1,
        ALTA: 2,
        MEDIA: 3,
        BAJA: 4
    };

    private agrupacion = {
        tiempo: 5000, // 5 segundos
        maxNotificaciones: 10
    };

    async crearNotificacion(data: Prisma.NotificationUncheckedCreateInput) {
        const payload = { ...data, updatedAt: data.updatedAt ?? new Date() };
        return prisma.notification.create({ data: payload });
    }

    async obtenerNotificacion(id: string) {
        return prisma.notification.findUnique({ where: { id } });
    }

    async listar() {
        return prisma.notification.findMany();
    }

    async actualizarNotificacion(id: string, data: Record<string, unknown>) {
        return prisma.notification.update({
            where: { id },
            data: { ...data, updatedAt: new Date() }
        });
    }

    async eliminarNotificacion(id: string) {
        return prisma.notification.delete({ where: { id } });
    }

    async listarNotificaciones(query: Record<string, unknown>) {
        const where: Record<string, unknown> = {};
        if (query?.userId) where.userId = query.userId;
        if (query?.type) where.type = query.type;
        if (query?.status) where.status = query.status;
        return prisma.notification.findMany({ where });
    }

    async marcarComoEnviada(id: string) {
        return prisma.notification.update({
            where: { id },
            data: { sentAt: new Date(), updatedAt: new Date() }
        });
    }

    async marcarComoRecibida(id: string) {
        return prisma.notification.update({
            where: { id },
            data: { receivedAt: new Date(), updatedAt: new Date() }
        });
    }

    /** M5-1: Marcar notificación como leída (status READ, receivedAt) */
    async marcarComoLeida(id: string) {
        return prisma.notification.update({
            where: { id },
            data: { status: 'READ', receivedAt: new Date(), updatedAt: new Date() }
        });
    }

    /** Marcar todas las notificaciones del usuario como leídas */
    async marcarTodasComoLeidas(userId: string) {
        const now = new Date();
        await prisma.notification.updateMany({
            where: { userId, status: { not: 'READ' } },
            data: { status: 'READ', receivedAt: now, updatedAt: now }
        });
        return { count: true };
    }

    /** M5-1: Crear notificaciones IN_APP para usuarios de la org cuando hay evento crítico */
    async notifyOrgUsersCriticalEvent(organizationId: string, sessionId: string, message: string): Promise<void> {
        try {
            const users = await prisma.user.findMany({
                where: { organizationId, status: 'ACTIVE' },
                select: { id: true },
                take: 50
            });
            const now = new Date();
            for (const u of users) {
                await prisma.notification.create({
                    data: {
                        userId: u.id,
                        type: 'ALERT',
                        channel: 'IN_APP',
                        message,
                        status: 'PENDING',
                        updatedAt: now
                    }
                });
            }
            if (users.length > 0) {
                logger.info('Notificaciones de evento crítico creadas', { organizationId, sessionId, count: users.length });
            }
        } catch (err) {
            logger.error('Error creando notificaciones por evento crítico', { organizationId, sessionId, error: err });
        }
    }

    async listarPorUsuario(usuarioId: string) {
        return prisma.notification.findMany({ where: { userId: usuarioId } });
    }

    async listarPorTipo(tipo: string) {
        return prisma.notification.findMany({ where: { type: tipo as import('@prisma/client').NotificationType } });
    }

    async enviar(config: NotificacionConfig): Promise<void> {
        try {
            const key = this.generarKeyAgrupacion(config);
            if (this.notificacionesPendientes.has(key)) {
                this.agruparNotificacion(key, config);
            } else {
                this.crearNuevaAgrupacion(key, config);
            }
            await this.procesarNotificacionesAgrupadas();
        } catch (error) {
            logger.error('Error enviando notificación', { error, config });
            throw error;
        }
    }

    private generarKeyAgrupacion(config: NotificacionConfig): string {
        return (config.destinatarios || []).join(',');
    }

    private agruparNotificacion(key: string, config: NotificacionConfig) {
        const grupo = this.notificacionesPendientes.get(key);
        if (grupo) {
            grupo.mensajes.push(config.mensaje);
            grupo.timestamp = Date.now();
        }
    }

    private crearNuevaAgrupacion(key: string, config: NotificacionConfig) {
        this.notificacionesPendientes.set(key, {
            timestamp: Date.now(),
            mensajes: [config.mensaje],
            prioridad: this.prioridades.MEDIA
        });
    }

    private async procesarNotificacionesAgrupadas(): Promise<void> {
        const ahora = Date.now();
        for (const [key, grupo] of this.notificacionesPendientes) {
            if (ahora - grupo.timestamp >= this.agrupacion.tiempo) {
                await this.enviarNotificacionAgrupada(key, grupo);
                this.notificacionesPendientes.delete(key);
            }
        }
    }

    private async enviarNotificacionAgrupada(
        key: string,
        grupo: { mensajes: string[]; prioridad: number }
    ): Promise<void> {
        try {
            const destinatarios = key.split(',');
            const mensaje = grupo.mensajes.join('\n');
            logger.info('Enviando notificación agrupada', {
                destinatarios,
                mensaje,
                prioridad: grupo.prioridad
            });
        } catch (error) {
            logger.error('Error enviando notificación agrupada', { error, key });
            throw error;
        }
    }
}
