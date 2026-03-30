import { SessionService } from '../SessionService';
import { SessionStatus, SessionType } from '@prisma/client';

// Mock de prisma
jest.mock('../../lib/prisma', () => ({
    prisma: {
        session: {
            create: jest.fn(),
            findMany: jest.fn(),
            findUnique: jest.fn(),
            update: jest.fn(),
            delete: jest.fn()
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

describe('SessionService', () => {
    let sessionService: SessionService;

    beforeEach(() => {
        sessionService = new SessionService();
        jest.clearAllMocks();
    });

    describe('createSession', () => {
        it('debe crear sesión exitosamente', async () => {
            // Arrange
            const sessionData = {
                vehicleId: 'vehicle-1',
                userId: 'user-1',
                startTime: new Date('2024-01-15T10:00:00Z'),
                endTime: new Date('2024-01-15T12:00:00Z'),
                sequence: 1,
                sessionNumber: 1,
                organizationId: 'org-1'
            };
            const expectedSession = {
                id: 'session-1',
                ...sessionData,
                status: SessionStatus.ACTIVE,
                type: SessionType.ROUTINE,
                createdAt: new Date(),
                updatedAt: new Date()
            };

            (prisma.session.create as jest.Mock).mockResolvedValue(expectedSession);

            // Act
            const result = await sessionService.createSession(sessionData);

            // Assert
            expect(prisma.session.create).toHaveBeenCalledWith({
                data: {
                    Vehicle: { connect: { id: sessionData.vehicleId } },
                    User: { connect: { id: sessionData.userId } },
                    Organization: { connect: { id: sessionData.organizationId } },
                    startTime: sessionData.startTime,
                    endTime: sessionData.endTime,
                    sequence: sessionData.sequence,
                    sessionNumber: sessionData.sessionNumber,
                    status: SessionStatus.ACTIVE,
                    type: SessionType.ROUTINE,
                    source: 'API',
                    updatedAt: expect.any(Date)
                }
            });
            expect(result).toEqual(expectedSession);
        });

        it('debe crear sesión con estado y tipo personalizados', async () => {
            // Arrange
            const sessionData = {
                vehicleId: 'vehicle-1',
                userId: 'user-1',
                startTime: new Date('2024-01-15T10:00:00Z'),
                endTime: null,
                sequence: 1,
                sessionNumber: 1,
                status: SessionStatus.COMPLETED,
                type: SessionType.EMERGENCY,
                organizationId: 'org-1'
            };
            const expectedSession = {
                id: 'session-1',
                ...sessionData,
                createdAt: new Date(),
                updatedAt: new Date()
            };

            (prisma.session.create as jest.Mock).mockResolvedValue(expectedSession);

            // Act
            const result = await sessionService.createSession(sessionData);

            // Assert
            expect(prisma.session.create).toHaveBeenCalledWith({
                data: {
                    Vehicle: { connect: { id: sessionData.vehicleId } },
                    User: { connect: { id: sessionData.userId } },
                    Organization: { connect: { id: sessionData.organizationId } },
                    startTime: sessionData.startTime,
                    endTime: sessionData.endTime,
                    sequence: sessionData.sequence,
                    sessionNumber: sessionData.sessionNumber,
                    status: SessionStatus.COMPLETED,
                    type: SessionType.EMERGENCY,
                    source: 'API',
                    updatedAt: expect.any(Date)
                }
            });
            expect(result).toEqual(expectedSession);
        });

        it('debe manejar error de base de datos', async () => {
            // Arrange
            const sessionData = {
                vehicleId: 'vehicle-1',
                userId: 'user-1',
                startTime: new Date('2024-01-15T10:00:00Z'),
                endTime: null,
                sequence: 1,
                sessionNumber: 1,
                organizationId: 'org-1'
            };

            (prisma.session.create as jest.Mock).mockRejectedValue(new Error('Error de conexión'));

            // Act & Assert
            await expect(sessionService.createSession(sessionData)).rejects.toThrow('Error de conexión');
        });
    });
});
