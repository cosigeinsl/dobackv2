import { EventService } from '../EventService';

// Mock de prisma
jest.mock('../../lib/prisma', () => ({
    prisma: {
        stability_events: {
            findMany: jest.fn(),
            findUnique: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
            count: jest.fn(),
            groupBy: jest.fn()
        },
        event: {
            findMany: jest.fn(),
            findUnique: jest.fn(),
            findFirst: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
            deleteMany: jest.fn()
        },
        eventVehicle: {
            createMany: jest.fn(),
            deleteMany: jest.fn()
        }
    }
}));

// Mock del logger
jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    }
}));

import { prisma } from '../../lib/prisma';

describe('EventService', () => {
    let eventService: EventService;

    beforeEach(() => {
        eventService = new EventService();
        jest.clearAllMocks();
    });

    describe('getEventsBySession', () => {
        it('debe obtener eventos por sesión', async () => {
            // Arrange
            const sessionId = 'session-1';
            const expectedEvents = [
                {
                    id: '1',
                    type: 'OVERTURN',
                    session_id: sessionId,
                    Session: {
                        organizationId: '1',
                        vehicleId: '1',
                        parkId: null
                    }
                }
            ];

            (prisma.stability_events.findMany as jest.Mock).mockResolvedValue(expectedEvents);

            // Act
            const result = await eventService.getEventsBySession(sessionId);

            // Assert
            expect(prisma.stability_events.findMany).toHaveBeenCalledWith({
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
            expect(result).toEqual(expectedEvents);
        });
    });

    describe('getEvents', () => {
        it('debe obtener eventos de una organización', async () => {
            // Arrange
            const organizationId = '1';
            const expectedEvents = [
                {
                    id: '1',
                    type: 'OVERTURN',
                    lat: 40.4168,
                    lon: -3.7038,
                    session_id: '1',
                    Session: {
                        organizationId: '1',
                        vehicleId: '1',
                        parkId: null
                    }
                }
            ];

            (prisma.stability_events.findMany as jest.Mock).mockResolvedValue(expectedEvents);

            // Act
            const result = await eventService.getEvents({ organizationId });

            // Assert
            expect(prisma.stability_events.findMany).toHaveBeenCalled();
            expect(result).toBeDefined();
            expect(Array.isArray(result)).toBe(true);
        });

        it('debe filtrar eventos por vehículo', async () => {
            // Arrange
            const organizationId = '1';
            const vehicleId = 'vehicle-1';
            const expectedEvents = [
                {
                    id: '1',
                    type: 'OVERTURN',
                    lat: 40.4168,
                    lon: -3.7038,
                    session_id: '1',
                    Session: {
                        organizationId: '1',
                        vehicleId: 'vehicle-1',
                        parkId: null
                    }
                }
            ];

            (prisma.stability_events.findMany as jest.Mock).mockResolvedValue(expectedEvents);

            // Act
            const result = await eventService.getEvents({ organizationId, vehicleId });

            // Assert
            expect(prisma.stability_events.findMany).toHaveBeenCalled();
            expect(result).toBeDefined();
        });

        it('debe manejar error de base de datos', async () => {
            // Arrange
            const organizationId = '1';
            (prisma.stability_events.findMany as jest.Mock).mockRejectedValue(new Error('Error de conexión'));

            // Act & Assert
            await expect(eventService.getEvents({ organizationId })).rejects.toThrow('Error de conexión');
        });
    });

    describe('createEvent', () => {
        it('debe crear evento exitosamente', async () => {
            // Arrange
            const eventData = {
                type: 'OVERTURN',
                status: 'ACTIVE',
                organizationId: '1',
                name: 'Evento de prueba',
                description: 'Descripción del evento',
                isPredefined: false,
                conditions: {},
                vehicles: ['vehicle-1']
            };
            const expectedEvent = {
                id: 'event-1',
                type: 'OVERTURN',
                status: 'ACTIVE',
                organizationId: '1',
                timestamp: new Date(),
                createdAt: new Date(),
                updatedAt: new Date()
            };

            (prisma.event.create as jest.Mock).mockResolvedValue(expectedEvent);
            (prisma.eventVehicle.createMany as jest.Mock).mockResolvedValue({ count: 1 });

            // Act
            const result = await eventService.createEvent(eventData);

            // Assert
            expect(prisma.event.create).toHaveBeenCalled();
            expect(result).toEqual(expectedEvent);
        });

        it('debe manejar error de datos inválidos', async () => {
            // Arrange
            const eventData = {
                type: 'INVALID_TYPE',
                status: 'ACTIVE',
                organizationId: '1',
                name: 'Evento inválido',
                description: 'Descripción',
                isPredefined: false,
                conditions: {}
            };

            (prisma.event.create as jest.Mock).mockRejectedValue(new Error('Invalid input'));

            // Act & Assert
            await expect(eventService.createEvent(eventData)).rejects.toThrow('Invalid input');
        });
    });

    describe('getEvent', () => {
        it('debe obtener evento por ID', async () => {
            // Arrange
            const eventId = 'event-1';
            const expectedEvent = {
                id: eventId,
                type: 'OVERTURN',
                status: 'ACTIVE',
                vehicles: []
            };

            (prisma.event.findFirst as jest.Mock).mockResolvedValue(expectedEvent);

            // Act
            const result = await eventService.getEvent(eventId, 'org-1');

            // Assert
            expect(prisma.event.findFirst).toHaveBeenCalledWith({
                where: { id: eventId, organizationId: 'org-1' },
                include: {
                    EventVehicle: {
                        include: {
                            Vehicle: true
                        }
                    }
                }
            });
            expect(result).toEqual(expectedEvent);
        });

        it('debe retornar null si evento no existe', async () => {
            // Arrange
            const eventId = 'event-999';
            (prisma.event.findFirst as jest.Mock).mockResolvedValue(null);

            // Act
            const result = await eventService.getEvent(eventId, 'org-1');

            // Assert
            expect(result).toBeNull();
        });
    });

    describe('updateEvent', () => {
        it('debe actualizar evento exitosamente', async () => {
            // Arrange
            const eventId = 'event-1';
            const updateData = {
                name: 'Evento actualizado',
                description: 'Nueva descripción'
            };
            const expectedEvent = {
                id: eventId,
                type: 'OVERTURN',
                status: 'ACTIVE',
                ...updateData
            };

            (prisma.event.findFirst as jest.Mock).mockResolvedValue({ id: eventId, organizationId: 'org-1' });
            (prisma.event.update as jest.Mock).mockResolvedValue(expectedEvent);

            // Act
            const result = await eventService.updateEvent(eventId, 'org-1', updateData);

            // Assert
            expect(prisma.event.update).toHaveBeenCalled();
            expect(result).toEqual(expectedEvent);
        });
    });

    describe('updateEventStatus', () => {
        it('debe actualizar estado del evento', async () => {
            // Arrange
            const eventId = 'event-1';
            const status = 'RESOLVED';
            const expectedEvent = {
                id: eventId,
                status: 'RESOLVED'
            };

            (prisma.event.findFirst as jest.Mock).mockResolvedValue({ id: eventId, organizationId: 'org-1' });
            (prisma.event.update as jest.Mock).mockResolvedValue(expectedEvent);

            // Act
            const result = await eventService.updateEventStatus(eventId, 'org-1', status);

            // Assert
            expect(prisma.event.update).toHaveBeenCalledWith({
                where: { id: eventId },
                data: { status }
            });
            expect(result).toEqual(expectedEvent);
        });
    });

    describe('deleteEvent', () => {
        it('debe eliminar evento exitosamente', async () => {
            // Arrange
            const eventId = 'event-1';
            const expectedEvent = {
                id: eventId
            };

            (prisma.event.findFirst as jest.Mock).mockResolvedValue({ id: eventId, organizationId: 'org-1' });
            (prisma.eventVehicle.deleteMany as jest.Mock).mockResolvedValue({ count: 1 });
            (prisma.event.delete as jest.Mock).mockResolvedValue(expectedEvent);

            // Act
            const result = await eventService.deleteEvent(eventId, 'org-1');

            // Assert
            expect(prisma.eventVehicle.deleteMany).toHaveBeenCalledWith({
                where: { eventId }
            });
            expect(prisma.event.delete).toHaveBeenCalledWith({
                where: { id: eventId }
            });
            expect(result).toEqual(expectedEvent);
        });
    });
});
