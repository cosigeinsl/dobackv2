import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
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

    async createEvento(data: Prisma.GestorDeEventoUncheckedCreateInput) {
        return prisma.gestorDeEvento.create({
            data,
            include: {
                EventCondition: true,
                EventoVariableVisible: true,
                GestorDeEventoVehicle: {
                    include: { Vehicle: { select: { id: true, name: true, licensePlate: true } } }
                }
            }
        });
    }

    async getEvento(id: string, organizationId: string) {
        return prisma.gestorDeEvento.findFirst({
            where: { id, organizationId },
            include: {
                EventCondition: true,
                EventoVariableVisible: true,
                GestorDeEventoVehicle: {
                    include: { Vehicle: { select: { id: true, name: true, licensePlate: true } } }
                },
                EjecucionEvento: {
                    orderBy: { triggeredAt: 'desc' },
                    take: 10,
                    include: {
                        Vehicle: { select: { id: true, name: true, licensePlate: true } },
                        Session: { select: { id: true, startTime: true, endTime: true } }
                    }
                }
            }
        });
    }

    async findEventoByOrg(id: string, organizationId: string) {
        return prisma.gestorDeEvento.findFirst({ where: { id, organizationId } });
    }

    async updateEventoWithTransaction(id: string, updateData: Record<string, unknown>, params: {
        condiciones?: Array<{ variable: string; operador?: string; valor?: unknown; valorMax?: unknown; unit?: string; conditionType?: string }>;
        variablesAMostrar?: string[];
        vehiculos?: string[];
    }) {
        await prisma.gestorDeEvento.update({ where: { id }, data: updateData });

        await prisma.$transaction(async (tx) => {
            if (Array.isArray(params.condiciones)) {
                await tx.eventCondition.deleteMany({ where: { eventId: id } });
                if (params.condiciones.length > 0) {
                    await tx.eventCondition.createMany({
                        data: params.condiciones.map((cond) => ({
                            eventId: id,
                            type: cond.conditionType as never,
                            variable: cond.variable,
                            operator: cond.operador as never,
                            value: cond.valor !== undefined ? Number(cond.valor) : 0,
                            value2: cond.valorMax !== undefined ? Number(cond.valorMax) : undefined,
                            unit: cond.unit || null,
                            updatedAt: new Date()
                        }))
                    });
                }
            }

            if (Array.isArray(params.variablesAMostrar)) {
                await tx.eventoVariableVisible.deleteMany({ where: { eventoId: id } });
                if (params.variablesAMostrar.length > 0) {
                    await tx.eventoVariableVisible.createMany({
                        data: params.variablesAMostrar.map((variable, index) => ({
                            eventoId: id,
                            nombre: variable,
                            orden: index + 1,
                            updatedAt: new Date()
                        }))
                    });
                }
            }

            if (Array.isArray(params.vehiculos)) {
                await tx.gestorDeEventoVehicle.deleteMany({ where: { gestorDeEventoId: id } });
                if (params.vehiculos.length > 0) {
                    await tx.gestorDeEventoVehicle.createMany({
                        data: params.vehiculos.map((vehicleId) => ({
                            gestorDeEventoId: id,
                            vehicleId,
                            updatedAt: new Date()
                        }))
                    });
                }
            }
        });

        return prisma.gestorDeEvento.findFirst({
            where: { id },
            include: {
                EventCondition: true,
                EventoVariableVisible: true,
                GestorDeEventoVehicle: {
                    include: { Vehicle: { select: { id: true, name: true, licensePlate: true } } }
                }
            }
        });
    }

    async deleteEvento(id: string) {
        return prisma.gestorDeEvento.delete({ where: { id } });
    }

    async listEventos(where: Record<string, unknown>) {
        return prisma.gestorDeEvento.findMany({
            where,
            include: {
                EventCondition: true,
                EventoVariableVisible: true,
                GestorDeEventoVehicle: {
                    include: { Vehicle: { select: { id: true, name: true, licensePlate: true } } }
                },
                _count: { select: { EjecucionEvento: true } }
            },
            orderBy: { createdAt: 'desc' }
        });
    }
}

export const eventoService = new EventoService();
