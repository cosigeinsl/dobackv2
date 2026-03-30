import { logger } from '../utils/logger';

interface NotificacionService {
    enviar: (params: { destinatarios: string[]; mensaje: string; retardo?: number }) => Promise<void>;
}

interface EventoConAcciones {
    id: string;
    acciones: Array<{
        tipo: 'NOTIFICACION' | 'REGISTRO' | 'COMANDO';
        configuracion: { destinatarios?: string[]; mensaje?: string; retardo?: number; comando?: string };
    }>;
}

export class EventoService {
    private notificaciones: NotificacionService;
    constructor() {
        this.notificaciones = { enviar: async () => {} };
    }

    private async ejecutarAcciones(evento: EventoConAcciones, datos: Record<string, unknown>): Promise<void> {
        try {
            for (const accion of evento.acciones) {
                switch (accion.tipo) {
                    case 'NOTIFICACION':
                        await this.notificaciones.enviar({
                            destinatarios: accion.configuracion.destinatarios || [],
                            mensaje: accion.configuracion.mensaje || '',
                            retardo: accion.configuracion.retardo
                        });
                        break;
                    case 'REGISTRO':
                        logger.info('Evento registrado', { evento, datos });
                        break;
                    case 'COMANDO':
                        if (accion.configuracion.comando) {
                            logger.info('Comando ejecutado', {
                                comando: accion.configuracion.comando,
                                datos
                            });
                        }
                        break;
                }
            }
        } catch (error) {
            logger.error('Error ejecutando acciones', { error, eventoId: evento.id });
            throw error;
        }
    }
}
