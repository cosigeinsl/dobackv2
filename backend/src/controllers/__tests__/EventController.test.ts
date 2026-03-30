import { Request, Response } from 'express';

// Mock EventService - the controller instantiates it at module level.
// We use __mockInstance to access the mock from tests.
jest.mock('../../services/EventService', () => {
    const instance = {
        getEvents: jest.fn(),
        getEvent: jest.fn(),
        createEvent: jest.fn(),
        updateEvent: jest.fn(),
        deleteEvent: jest.fn(),
        updateEventStatus: jest.fn(),
        deleteAllEvents: jest.fn()
    };
    return {
        EventService: jest.fn(() => instance),
        __mockInstance: instance
    };
});

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { __mockInstance: mockEventService } = require('../../services/EventService');

import { EventController } from '../EventController';

// Mock de logger
jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    },
    createLogger: jest.fn(() => ({
        info: jest.fn(),
        error: jest.fn(),
        warn: jest.fn(),
        debug: jest.fn()
    }))
}));

// Mock de lib/prisma
jest.mock('../../lib/prisma', () => ({
    prisma: {
        event: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn(), deleteMany: jest.fn() },
        eventVehicle: { findMany: jest.fn(), create: jest.fn(), deleteMany: jest.fn() },
        $disconnect: jest.fn(), $connect: jest.fn(), $transaction: jest.fn()
    },
    withPrismaReconnect: jest.fn((fn: () => unknown) => fn())
}));

// Mock de ApiError
jest.mock('../../utils/ApiError', () => ({
    ApiError: class ApiError extends Error {
        statusCode: number;
        constructor(statusCode: number, message: string) {
            super(message);
            this.statusCode = statusCode;
            this.name = 'ApiError';
        }
    }
}));

describe('EventController', () => {
    let eventController: EventController;
    let mockRequest: Partial<Request>;
    let mockResponse: Partial<Response>;

    beforeEach(() => {
        jest.clearAllMocks();

        eventController = new EventController();

        mockRequest = {
            body: {},
            params: {},
            query: {},
            user: { id: 'user-1', organizationId: 'org-1', role: 'ADMIN' },
            orgId: 'org-1'
        };

        mockResponse = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn().mockReturnThis()
        };
    });

    describe('getEvents', () => {
        it('debe obtener todos los eventos exitosamente', async () => {
            // Arrange
            const expectedEvents = [
                { id: '1', type: 'GPS', status: 'ACTIVE', organizationId: 'org-1' },
                { id: '2', type: 'CAN', status: 'ACTIVE', organizationId: 'org-1' }
            ];

            mockEventService.getEvents.mockResolvedValue(expectedEvents);

            // Act
            await eventController.getEvents(mockRequest as any, mockResponse as Response);

            // Assert
            expect(mockEventService.getEvents).toHaveBeenCalledWith(
                expect.objectContaining({
                    organizationId: 'org-1'
                })
            );
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                data: expectedEvents
            });
        });

        it('debe manejar error al obtener eventos', async () => {
            // Arrange
            mockEventService.getEvents.mockRejectedValue(new Error('Error de base de datos'));

            // Act
            await eventController.getEvents(mockRequest as any, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(500);
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({ success: false })
            );
        });

        it('debe manejar falta de organizationId', async () => {
            // Arrange
            mockRequest.orgId = undefined;

            // Act
            await eventController.getEvents(mockRequest as any, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(400);
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({ success: false })
            );
        });
    });

    describe('getEvent', () => {
        it('debe obtener evento por ID exitosamente', async () => {
            // Arrange
            const eventId = 'event-1';
            const expectedEvent = {
                id: eventId,
                type: 'GPS',
                status: 'ACTIVE',
                organizationId: 'org-1'
            };

            mockRequest.params = { id: eventId };
            mockEventService.getEvent.mockResolvedValue(expectedEvent);

            // Act
            await eventController.getEvent(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockEventService.getEvent).toHaveBeenCalledWith(eventId, 'org-1');
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                data: expectedEvent
            });
        });

        it('debe manejar evento no encontrado', async () => {
            // Arrange
            mockRequest.params = { id: 'event-999' };
            mockEventService.getEvent.mockResolvedValue(null);

            // Act
            await eventController.getEvent(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(404);
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({ success: false })
            );
        });
    });

    describe('createEvent', () => {
        it('debe crear evento exitosamente', async () => {
            // Arrange
            const eventData = {
                type: 'GPS',
                status: 'ACTIVE',
                data: { name: 'Test Event', isPredefined: false, conditions: [] },
                displayData: { message: 'Test description' },
                vehicleIds: ['vehicle-1']
            };
            const expectedEvent = {
                id: 'event-3',
                ...eventData,
                organizationId: 'org-1'
            };

            mockRequest.body = eventData;
            mockEventService.createEvent.mockResolvedValue(expectedEvent);

            // Act
            await eventController.createEvent(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockEventService.createEvent).toHaveBeenCalled();
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                data: expectedEvent
            });
        });

        it('debe validar que se seleccionen vehiculos', async () => {
            // Arrange
            mockRequest.body = {
                type: 'GPS',
                status: 'ACTIVE',
                data: { name: 'Test', conditions: [] },
                displayData: { message: 'Test' },
                vehicleIds: []
            };

            // Act
            await eventController.createEvent(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(400);
            expect(mockResponse.json).toHaveBeenCalledWith(
                expect.objectContaining({ success: false })
            );
        });
    });

    describe('updateEvent', () => {
        it('debe actualizar evento exitosamente', async () => {
            // Arrange
            const eventId = 'event-1';
            const updateData = {
                type: 'GPS',
                status: 'ACTIVE',
                data: { name: 'Updated Event', description: 'Updated', isPredefined: false, conditions: [] },
                displayData: { message: 'Updated description' },
                vehicleIds: ['vehicle-1']
            };
            const expectedEvent = { id: eventId, ...updateData, organizationId: 'org-1' };

            mockRequest.params = { id: eventId };
            mockRequest.body = updateData;
            mockEventService.updateEvent.mockResolvedValue(expectedEvent);

            // Act
            await eventController.updateEvent(mockRequest as any, mockResponse as Response);

            // Assert
            expect(mockEventService.updateEvent).toHaveBeenCalledWith(
                eventId,
                'org-1',
                expect.any(Object)
            );
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                data: expectedEvent
            });
        });
    });

    describe('deleteEvent', () => {
        it('debe eliminar evento exitosamente', async () => {
            // Arrange
            const eventId = 'event-1';
            mockRequest.params = { id: eventId };
            mockEventService.deleteEvent.mockResolvedValue(undefined);

            // Act
            await eventController.deleteEvent(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockEventService.deleteEvent).toHaveBeenCalledWith(eventId, 'org-1');
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                message: 'Evento eliminado correctamente'
            });
        });

        it('debe manejar falta de organizationId', async () => {
            // Arrange
            mockRequest.params = { id: 'event-1' };
            mockRequest.orgId = undefined;

            // Act
            await eventController.deleteEvent(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockResponse.status).toHaveBeenCalledWith(400);
        });
    });

    describe('updateEventStatus', () => {
        it('debe actualizar estado de evento exitosamente', async () => {
            // Arrange
            const eventId = 'event-1';
            const expectedEvent = {
                id: eventId,
                type: 'GPS',
                status: 'RESOLVED',
                organizationId: 'org-1'
            };

            mockRequest.params = { id: eventId };
            mockRequest.body = { status: 'RESOLVED' };
            mockEventService.updateEventStatus.mockResolvedValue(expectedEvent);

            // Act
            await eventController.updateEventStatus(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockEventService.updateEventStatus).toHaveBeenCalledWith(eventId, 'org-1', 'RESOLVED');
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                data: expectedEvent
            });
        });
    });

    describe('deleteAllEvents', () => {
        it('debe eliminar todos los eventos exitosamente', async () => {
            // Arrange
            mockEventService.deleteAllEvents.mockResolvedValue(undefined);

            // Act
            await eventController.deleteAllEvents(mockRequest as Request, mockResponse as Response);

            // Assert
            expect(mockEventService.deleteAllEvents).toHaveBeenCalledWith('org-1');
            expect(mockResponse.json).toHaveBeenCalledWith({
                success: true,
                message: 'Todos los eventos han sido eliminados'
            });
        });
    });
});
