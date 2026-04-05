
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
        tiempo: 5000,
        maxNotificaciones: 10
    };

    async crearNotificacion(data: Prisma.NotificationUncheckedCreateInput) {
        const payload = { ...data, updatedAt: data.updatedAt ?? new Date() };
        return prisma.notification.create({ data: payload });
    }

    async obtenerNotificacion(id: string, userId: string) {
        return prisma.notification.findFirst({
            where: { id, userId }
        });
    }

    async listar(userId: string) {
        return prisma.notification.findMany({
            where: { userId }
        });
    }

    async actualizarNotificacion(id: string, userId: string, data: Record<string, unknown>) {
        const notification = await prisma.notification.findFirst({
            where: { id, userId }
        });
        if (!notification) {
            throw new Error('Notificación no encontrada o no pertenece al usuario');
        }
        return prisma.notification.update({
            where: { id },
            data: { ...data, updatedAt: new Date() }
        });
    }

    async eliminarNotificacion(id: string, userId: string) {
        const notification = await prisma.notification.findFirst({
            where: { id, userId }
        });
        if (!notification) {
            throw new Error('Notificación no encontrada o no pertenece al usuario');
        }
        return prisma.notification.delete({ where: { id } });
    }

    async listarNotificaciones(userId: string, query: Record<string, unknown>) {
        const where: Record<string, unknown> = { userId };
        if (query?.type) where.type = query.type;
        if (query?.status) where.status = query.status;
        return prisma.notification.findMany({ where });
    }

    async marcarComoEnviada(id: string, userId: string) {
        const notification = await prisma.notification.findFirst({
            where: { id, userId }
        });
        if (!notification) {
            throw new Error('Notificación no encontrada o no pertenece al usuario');
        }
        return prisma.notification.update({
            where: { id },
            data: { sentAt: new Date(), updatedAt: new Date() }
        });
    }

    async marcarComoRecibida(id: string, userId: string) {
        const notification = await prisma.notification.findFirst({
            where: { id, userId }
        });
        if (!notification) {
            throw new Error('Notificación no encontrada o no pertenece al usuario');
        }
        return prisma.notification.update({
            where: { id },
            data: { receivedAt: new Date(), updatedAt: new Date() }
        });
    }

    async marcarComoLeida(id: string, userId: string) {
        const notification = await prisma.notification.findFirst({
            where: { id, userId }
        });
        if (!notification) {
            throw new Error('Notificación no encontrada o no pertenece al usuario');
        }
        return prisma.notification.update({
            where: { id },
            data: { status: 'READ', receivedAt: new Date(), updatedAt: new Date() }
        });
    }

    async marcarTodasComoLeidas(userId: string) {
        const now = new Date();
        await prisma.notification.updateMany({
            where: { userId, status: { not: 'READ' } },
            data: { status: 'READ', receivedAt: now, updatedAt: now }
        });
        return { count: true };
    }

    async notifyOrgUsersCriticalEvent(organizationId: string, sessionId: string, message: string): Promise<void> {
        try {
            const users = await prisma.user.findMany({
                where: { organizationId, status: 'ACTIVE' },
                select: { id: true },
                take: 50
            });
            const now = new Date();
            await prisma.notification.createMany({
                data: users.map(u => ({
                    userId: u.id,
                    type: 'ALERT' as const,
                    channel: 'IN_APP' as const,
                    message,
                    status: 'PENDING' as const,
                    updatedAt: now
                }))
            });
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
