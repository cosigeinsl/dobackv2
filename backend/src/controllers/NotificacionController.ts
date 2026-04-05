import { Request, Response } from 'express';
import { NotificacionService } from '../services/NotificacionService';
import { logger } from '../utils/logger';

const notificacionService = new NotificacionService();

export class NotificacionController {
    async crearNotificacion(req: Request, res: Response) {
        try {
            const notificacion = await notificacionService.crearNotificacion(req.body);
            res.status(201).json(notificacion);
        } catch (error) {
            logger.error('Error creando notificación', { error });
            res.status(500).json({ error: 'Error creando notificación' });
        }
    }

    async actualizarNotificacion(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const userId = req.user?.id ?? '';
            const notificacion = await notificacionService.actualizarNotificacion(id, userId, req.body);
            res.json(notificacion);
        } catch (error) {
            logger.error('Error actualizando notificación', { error });
            res.status(500).json({ error: 'Error actualizando notificación' });
        }
    }

    async eliminarNotificacion(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const userId = req.user?.id ?? '';
            await notificacionService.eliminarNotificacion(id, userId);
            res.status(204).send();
        } catch (error) {
            logger.error('Error eliminando notificación', { error });
            res.status(500).json({ error: 'Error eliminando notificación' });
        }
    }

    async obtenerNotificacion(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const userId = req.user?.id;
            const notificacion = await notificacionService.obtenerNotificacion(id, userId ?? '');
            if (!notificacion) return res.status(404).json({ error: 'Notificación no encontrada' });
            if (userId && notificacion.userId !== userId) return res.status(403).json({ error: 'No autorizado' });
            res.json(notificacion);
        } catch (error) {
            logger.error('Error obteniendo notificación', { error });
            res.status(500).json({ error: 'Error obteniendo notificación' });
        }
    }

    async listarNotificaciones(req: Request, res: Response) {
        try {
            const userId = req.user?.id ?? '';
            const notificaciones = await notificacionService.listarNotificaciones(userId, req.query);
            res.json(notificaciones);
        } catch (error) {
            logger.error('Error listando notificaciones', { error });
            res.status(500).json({ error: 'Error listando notificaciones' });
        }
    }

    /** M5-1: Marcar como leída (solo propias) */
    async marcarComoLeida(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const userId = req.user?.id ?? '';
            const notif = await notificacionService.obtenerNotificacion(id, userId);
            if (!notif) return res.status(404).json({ error: 'Notificación no encontrada' });
            if (notif.userId !== userId) return res.status(403).json({ error: 'No autorizado' });
            const updated = await notificacionService.marcarComoLeida(id, userId);
            res.json(updated);
        } catch (error) {
            logger.error('Error marcando notificación como leída', { error });
            res.status(500).json({ error: 'Error marcando como leída' });
        }
    }

    /** Marcar todas las notificaciones del usuario como leídas */
    async marcarTodasComoLeidas(req: Request, res: Response) {
        try {
            const userId = req.user?.id;
            if (!userId) return res.status(401).json({ error: 'No autenticado' });
            await notificacionService.marcarTodasComoLeidas(userId);
            res.json({ ok: true });
        } catch (error) {
            logger.error('Error marcando todas las notificaciones como leídas', { error });
            res.status(500).json({ error: 'Error marcando todas como leídas' });
        }
    }

    async marcarComoEnviada(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const userId = req.user?.id ?? '';
            const notificacion = await notificacionService.marcarComoEnviada(id, userId);
            res.json(notificacion);
        } catch (error) {
            logger.error('Error marcando como enviada', { error });
            res.status(500).json({ error: 'Error marcando como enviada' });
        }
    }

    async marcarComoRecibida(req: Request, res: Response) {
        try {
            const { id } = req.params;
            const userId = req.user?.id ?? '';
            const notificacion = await notificacionService.marcarComoRecibida(id, userId);
            res.json(notificacion);
        } catch (error) {
            logger.error('Error marcando como recibida', { error });
            res.status(500).json({ error: 'Error marcando como recibida' });
        }
    }

    async listarPorUsuario(req: Request, res: Response) {
        try {
            const { usuarioId } = req.params;
            const userId = req.user?.id;
            if (userId && usuarioId !== userId) return res.status(403).json({ error: 'Solo puede listar sus propias notificaciones' });
            const notificaciones = await notificacionService.listarPorUsuario(usuarioId);
            res.json(notificaciones);
        } catch (error) {
            logger.error('Error listando notificaciones por usuario', { error });
            res.status(500).json({ error: 'Error listando notificaciones por usuario' });
        }
    }

    async listarPorTipo(req: Request, res: Response) {
        try {
            const { tipo } = req.params;
            const notificaciones = await notificacionService.listarPorTipo(tipo);
            res.json(notificaciones);
        } catch (error) {
            logger.error('Error listando notificaciones por tipo', { error });
            res.status(500).json({ error: 'Error listando notificaciones por tipo' });
        }
    }
}
