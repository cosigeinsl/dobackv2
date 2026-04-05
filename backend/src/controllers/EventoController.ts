
import {
    EventConditionOperator,
    EventConditionType,
    EventStatus,
    EventType,
    Prisma
} from '@prisma/client';
import { Request, Response } from 'express';
import { AuthRequest } from '../types/auth';
import { logger } from '../utils/logger';
import { eventoService } from '../services/EventoService';

// Helpers
const mapEventType = (tipo: string | undefined): EventType => {
    if (tipo === 'TELEMETRIA') {
        return EventType.GPS;
    }
    return EventType.STABILITY;
};

const mapConditionType = (tipo: string | undefined): EventConditionType => {
    if (tipo === 'TELEMETRIA') {
        return EventConditionType.GPS;
    }
    return EventConditionType.STABILITY;
};

const mapOperator = (operador: string | undefined): EventConditionOperator => {
    switch (operador) {
        case '>':
            return EventConditionOperator.GREATER_THAN;
        case '<':
            return EventConditionOperator.LESS_THAN;
        case '>=':
            return EventConditionOperator.GREATER_EQUALS;
        case '<=':
            return EventConditionOperator.LESS_EQUALS;
        case '!=':
            return EventConditionOperator.NOT_EQUALS;
        case 'between':
            return EventConditionOperator.BETWEEN;
        case 'in':
        case 'in_range':
            return EventConditionOperator.IN_RANGE;
        default:
            return EventConditionOperator.EQUALS;
    }
};



export class EventoController {
    async crearEvento(req: AuthRequest, res: Response): Promise<void> {
        try {
            // Usar solo req.orgId (asignado por requireOrg; ADMIN override en middleware)
            const organizationId = req.orgId;

            if (!organizationId) {
                logger.warn('Intento de crear evento sin organizationId');
                res.status(400).json({
                    success: false,
                    error: 'Se requiere organizationId'
                });
                return;
            }

            // Mapear campos del request al modelo Prisma
            const {
                nombre,
                tipo,
                descripcion,
                severidad = 'WARNING',
                prioridad = 3,
                condiciones = [],
                variablesAMostrar = [],
                vehiculos = [],
                autoEvaluate = false
            } = req.body;

            // Usar el modelo GestorDeEvento en lugar de Evento (mongoose)
            const eventType = mapEventType(tipo);
            const conditionType = mapConditionType(tipo);

            const data: Record<string, unknown> = {
                name: nombre,
                description: descripcion,
                type: eventType,
                status: EventStatus.ACTIVE,
                autoEvaluate,
                organizationId,
                createdById: req.user?.id || 'system',
                updatedAt: new Date()
            };

            if (Array.isArray(condiciones) && condiciones.length > 0) {
                data.EventCondition = {
                    create: condiciones.map((cond: { variable: string; operador?: string; valor?: unknown; valorMax?: unknown; unit?: string }) => ({
                        type: conditionType,
                        variable: cond.variable,
                        operator: mapOperator(cond.operador),
                        value: cond.valor !== undefined ? Number(cond.valor) : 0,
                        value2: cond.valorMax !== undefined ? Number(cond.valorMax) : undefined,
                        unit: cond.unit || null
                    }))
                };
            }

            if (Array.isArray(variablesAMostrar) && variablesAMostrar.length > 0) {
                data.EventoVariableVisible = {
                    create: variablesAMostrar.map((variable: string, index: number) => ({
                        nombre: variable,
                        orden: index + 1
                    }))
                };
            }

            if (Array.isArray(vehiculos) && vehiculos.length > 0) {
                data.GestorDeEventoVehicle = {
                    create: vehiculos.map((vehicleId: string) => ({
                        vehicleId
                    }))
                };
            }

            const evento = await eventoService.createEvento(data as Prisma.GestorDeEventoUncheckedCreateInput);

            logger.info('Evento creado para organización', { organizationId, eventoId: evento.id });

            res.status(201).json({
                success: true,
                data: evento,
                message: 'Evento creado correctamente'
            });
            return;
        } catch (error) {
            logger.error('Error en crearEvento', { error });
            res.status(500).json({
                success: false,
                error: 'Error creando evento'
            });
        }
    }

    async actualizarEvento(req: AuthRequest, res: Response): Promise<void> {
        try {
            const id = req.params.id as string;
            const organizationId = req.orgId;

            if (!organizationId) {
                logger.warn('Intento de actualizar evento sin organizationId');
                res.status(400).json({
                    success: false,
                    error: 'Se requiere organizationId'
                });
                return;
            }

            const { nombre, tipo, descripcion, autoEvaluate, condiciones = [], vehiculos, variablesAMostrar } = req.body;

            // Verificar que el evento pertenece a la organización del usuario
            const existingEvento = await eventoService.findEventoByOrg(id, organizationId!);

            if (!existingEvento) {
                res.status(404).json({
                    success: false,
                    message: 'Evento no encontrado'
                });
                return;
            }

            const updateData: Record<string, unknown> = { updatedAt: new Date() };
            if (nombre !== undefined) updateData.name = nombre;
            if (descripcion !== undefined) updateData.description = descripcion;
            if (autoEvaluate !== undefined) updateData.autoEvaluate = autoEvaluate;
            if (tipo !== undefined) updateData.type = mapEventType(tipo);

            const conditionType = mapConditionType(tipo);
            const enrichedCondiciones = Array.isArray(condiciones)
                ? condiciones.map((cond: { variable: string; operador?: string; valor?: unknown; valorMax?: unknown; unit?: string }) => ({
                    ...cond,
                    operador: mapOperator(cond.operador) as unknown as string,
                    conditionType: conditionType as unknown as string
                }))
                : undefined;

            const evento = await eventoService.updateEventoWithTransaction(id, updateData, {
                condiciones: enrichedCondiciones,
                variablesAMostrar,
                vehiculos
            });

            res.json({
                success: true,
                data: evento,
                message: 'Evento actualizado correctamente'
            });
            return;
        } catch (error) {
            logger.error('Error en actualizarEvento', { error });
            res.status(500).json({
                success: false,
                error: 'Error actualizando evento'
            });
        }
    }

    async eliminarEvento(req: AuthRequest, res: Response): Promise<void> {
        try {
            const id = req.params.id as string;
            const organizationId = req.orgId;

            if (!organizationId) {
                logger.warn('Intento de eliminar evento sin organizationId');
                res.status(400).json({
                    success: false,
                    error: 'Se requiere organizationId'
                });
                return;
            }

            // Verificar que el evento pertenece a la organización del usuario
            const existingEvento = await eventoService.findEventoByOrg(id, organizationId!);

            if (!existingEvento) {
                res.status(404).json({
                    success: false,
                    message: 'Evento no encontrado'
                });
                return;
            }

            await eventoService.deleteEvento(id);

            res.json({
                success: true,
                message: 'Evento eliminado correctamente'
            });
            return;
        } catch (error) {
            logger.error('Error en eliminarEvento', { error });
            res.status(500).json({
                success: false,
                error: 'Error eliminando evento'
            });
        }
    }

    async obtenerEvento(req: AuthRequest, res: Response): Promise<void> {
        try {
            const id = req.params.id as string;
            const organizationId = req.orgId;

            if (!organizationId) {
                logger.warn('Intento de acceso a evento sin organizationId');
                res.status(400).json({
                    success: false,
                    error: 'Se requiere organizationId'
                });
                return;
            }

            const evento = await eventoService.getEvento(id, organizationId!);

            if (!evento) {
                res.status(404).json({
                    success: false,
                    message: 'Evento no encontrado'
                });
                return;
            }

            res.json({
                success: true,
                data: evento
            });
            return;
        } catch (error) {
            logger.error('Error en obtenerEvento', { error });
            res.status(500).json({
                success: false,
                error: 'Error obteniendo evento'
            });
        }
    }

    async listarEventos(req: AuthRequest, res: Response): Promise<void> {
        try {
            const { tipo, activa } = req.query;
            const organizationId = req.orgId;

            if (!organizationId) {
                logger.warn('Intento de acceso a eventos sin organizationId');
                res.status(400).json({
                    success: false,
                    error: 'Se requiere organizationId'
                });
                return;
            }

            const where: Record<string, unknown> = {
                organizationId: organizationId
            };

            if (tipo) {
                where.type = mapEventType(tipo as string);
            }
            if (activa !== undefined) {
                where.status = activa === 'true' ? EventStatus.ACTIVE : EventStatus.ARCHIVED;
            }

            logger.info('Listando eventos para organización', { organizationId, where });

            const eventos = await eventoService.listEventos(where);

            logger.info(
                `Se encontraron ${eventos.length} eventos para la organización ${organizationId}`
            );

            res.json({
                success: true,
                data: eventos
            });
            return;
        } catch (error) {
            logger.error('Error en listarEventos', { error });
            res.status(500).json({
                success: false,
                error: 'Error listando eventos'
            });
        }
    }

    async evaluarEventos(req: Request, res: Response): Promise<void> {
        try {
            const { vehiculoId } = req.params;
            const { datos } = req.body;

            // Implementar evaluación usando GestorDeEventoService
            logger.info('Evaluando eventos para vehículo', { vehiculoId, datos });

            res.status(200).json({
                success: true,
                message: 'Eventos evaluados correctamente'
            });
            return;
        } catch (error) {
            logger.error('Error en evaluarEventos', { error });
            res.status(500).json({
                success: false,
                error: 'Error evaluando eventos'
            });
        }
    }
}
