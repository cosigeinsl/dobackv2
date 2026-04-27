import { EventStatus, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { CreateEventDTO } from '../types/event';
import { logger } from '../utils/logger';

export class EventService {
    async getEventsBySession(sessionId: string) {
        return prisma.stability_events.findMany({
            where: { session_id: sessionId },
            include: {
                Session: {
                    select: {
                        organizationId: true,
                        vehicleId: true,
                        parkId: true
                    }
                }
            }
        });
    }

    async getEvents(filters: {
        organizationId: string;
        vehicleId?: string;
        parkId?: string;
        type?: string;
        dateFrom?: string;
        dateTo?: string;
    }) {
        try {
            logger.info('🔍 Filtros recibidos:', filters);

            // Construir where clause para la consulta SQL
            const where: Prisma.stability_eventsWhereInput = {};

            // Filtrar por tipo si se proporciona
            if (filters.type) where.type = filters.type;

            // Filtrar por fechas si se proporcionan
            if (filters.dateFrom || filters.dateTo) {
                where.timestamp = {};
                if (filters.dateFrom) where.timestamp.gte = new Date(filters.dateFrom);
                if (filters.dateTo) where.timestamp.lte = new Date(filters.dateTo);
            }

            // Filtrar por organización usando la relación con Session
            if (filters.organizationId) {
                where.Session = {
                    organizationId: filters.organizationId
                };
            }

            // Filtrar por vehículo usando la relación con Session
            if (filters.vehicleId) {
                where.Session = {
                    ...where.Session,
                    vehicleId: filters.vehicleId
                } as typeof where.Session;
            }

            // Filtrar por parque usando la relación con Session
            if (filters.parkId) {
                where.Session = {
                    ...where.Session,
                    parkId: filters.parkId
                } as typeof where.Session;
            }

            logger.info('🔍 Where clause:', JSON.stringify(where, null, 2));

            // Consulta directa con filtros en SQL
            const events = await prisma.stability_events.findMany({
                where,
                include: {
                    Session: {
                        select: {
                            organizationId: true,
                            vehicleId: true,
                            parkId: true
                        }
                    }
                }
            });

            logger.info('🔍 Eventos encontrados (con filtros SQL):', events.length);
            if (events.length > 0) {
                logger.info('🔍 Primer evento:', {
                    id: events[0].id,
                    lat: events[0].lat,
                    lon: events[0].lon,
                    type: events[0].type,
                    session_id: events[0].session_id,
                    Session: events[0].Session
                });
            }

            // Mapear a formato para clustering
            const result = events.map((ev) => ({
                lat: ev.lat || 0,
                lon: ev.lon || 0,
                type: ev.type || 'unknown',
                timestamp: ev.timestamp || new Date(),
                severity: (ev.details as Record<string, unknown> | null)?.severity as string || 'unknown',
                vehicleIdentifier: ev.Session?.vehicleId || 'unknown'
            }));

            logger.info('🔍 Resultado final:', result.length, 'eventos');
            if (result.length > 0) {
                logger.info('🔍 Primer resultado:', result[0]);
            }

            return result;
        } catch (error) {
            logger.error('Error en getEvents:', error);
            throw error;
        }
    }

    async createEvent(eventData: CreateEventDTO) {
        // Crear el evento principal
        const event = await prisma.event.create({
            data: {
                type: eventData.type,
                status: eventData.status,
                Organization: { connect: { id: eventData.organizationId } },
                timestamp: new Date(),
                data: {
                    name: eventData.name,
                    description: eventData.description,
                    isPredefined: eventData.isPredefined,
                    conditions: eventData.conditions
                },
                displayData: {
                    name: eventData.name,
                    message: eventData.description
                },
                updatedAt: new Date()
            }
        });

        // Crear las relaciones con vehículos
        if (eventData.vehicles && eventData.vehicles.length > 0) {
            await prisma.eventVehicle.createMany({
                data: eventData.vehicles.map(vehicleId => ({
                    eventId: event.id,
                    vehicleId,
                    updatedAt: new Date()
                }))
            });
        }

        return event;
    }

    async updateEvent(id: string, organizationId: string, updateData: Partial<CreateEventDTO>) {
        // Verify ownership before updating
        const existing = await prisma.event.findFirst({ where: { id, organizationId } });
        if (!existing) {
            throw new Error('Evento no encontrado o no pertenece a la organización');
        }

        const event = await prisma.event.update({
            where: { id },
            data: {
                type: updateData.type,
                status: updateData.status,
                data: {
                    name: updateData.name,
                    description: updateData.description,
                    isPredefined: updateData.isPredefined,
                    conditions: updateData.conditions
                },
                displayData: {
                    name: updateData.name,
                    message: updateData.description
                }
            }
        });

        // Actualizar relaciones con vehículos si se proporcionan
        if (updateData.vehicles) {
            // Eliminar relaciones existentes
            await prisma.eventVehicle.deleteMany({
                where: { eventId: id }
            });

            // Crear nuevas relaciones
            if (updateData.vehicles.length > 0) {
                await prisma.eventVehicle.createMany({
                    data: updateData.vehicles.map(vehicleId => ({
                        eventId: id,
                        vehicleId,
                        updatedAt: new Date()
                    }))
                });
            }
        }

        return event;
    }

    async getEvent(id: string, organizationId: string) {
        return prisma.event.findFirst({
            where: { id, organizationId },
            include: {
                EventVehicle: {
                    include: {
                        Vehicle: true
                    }
                }
            }
        });
    }

    async updateEventStatus(id: string, organizationId: string, status: EventStatus) {
        const existing = await prisma.event.findFirst({ where: { id, organizationId } });
        if (!existing) {
            throw new Error('Evento no encontrado o no pertenece a la organización');
        }

        return prisma.event.update({
            where: { id },
            data: { status }
        });
    }

    async deleteEvent(id: string, organizationId: string) {
        const existing = await prisma.event.findFirst({ where: { id, organizationId } });
        if (!existing) {
            throw new Error('Evento no encontrado o no pertenece a la organización');
        }

        // Eliminar relaciones con vehículos primero
        await prisma.eventVehicle.deleteMany({
            where: { eventId: id }
        });

        // Eliminar el evento
        return prisma.event.delete({
            where: { id }
        });
    }

    async deleteAllEvents(organizationId: string) {
        const orgEvents = await prisma.event.findMany({
            where: { organizationId },
            select: { id: true }
        });
        const eventIds = orgEvents.map(e => e.id);

        // Eliminar relaciones con vehículos de esta org
        await prisma.eventVehicle.deleteMany({
            where: { eventId: { in: eventIds } }
        });

        // Eliminar eventos de esta org
        return prisma.event.deleteMany({
            where: { organizationId }
        });
    }
}
