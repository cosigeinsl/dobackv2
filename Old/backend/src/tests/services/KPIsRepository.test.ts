/**
 * Tests unitarios para KPIsRepository
 *
 * @version 1.1 - Fixed mock hoisting for Prisma
 */

// Logger mock must come before any import that uses createLogger
jest.mock('../../utils/logger', () => ({
    createLogger: jest.fn(() => ({
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
    })),
    logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

// Build mock inside factory to avoid TDZ (jest.mock is hoisted above const declarations)
jest.mock('../../lib/prisma', () => {
    const mock = {
        session: { findMany: jest.fn() },
        operationalStateSegment: { findMany: jest.fn(), groupBy: jest.fn() },
        rotativoMeasurement: { findMany: jest.fn(), groupBy: jest.fn() },
        gpsMeasurement: { findMany: jest.fn(), groupBy: jest.fn() },
        stabilityMeasurement: { findMany: jest.fn(), aggregate: jest.fn(), groupBy: jest.fn() },
        stability_events: { count: jest.fn() },
        advancedVehicleKPI: { findMany: jest.fn() },
        $queryRaw: jest.fn(),
        $executeRaw: jest.fn(),
    };
    return {
        __mockPrisma: mock,
        prisma: mock,
        withPrismaReconnect: jest.fn((fn: () => unknown) => fn()),
    };
});

import { KPIsRepository } from '../../repositories/KPIsRepository';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const prismaMod = require('../../lib/prisma');
const mockPrisma = prismaMod.__mockPrisma;

describe('KPIsRepository', () => {
    let repository: KPIsRepository;

    beforeEach(() => {
        repository = new KPIsRepository();
        // Clear call history but preserve mock implementations
        jest.clearAllMocks();
        // Restore withPrismaReconnect after clearAllMocks wipes its implementation
        prismaMod.withPrismaReconnect.mockImplementation((fn: () => unknown) => fn());
    });

    describe('fetchSessions', () => {
        it('debe obtener sesiones con filtros correctos', async () => {
            const mockSessions = [
                { id: 'session-1', startTime: new Date(), endTime: new Date(), vehicleId: 'vehicle-1' },
                { id: 'session-2', startTime: new Date(), endTime: new Date(), vehicleId: 'vehicle-2' },
            ];

            mockPrisma.session.findMany.mockResolvedValue(mockSessions);

            const result = await repository.fetchSessions({
                organizationId: 'org-1',
                vehicleIds: ['vehicle-1'],
                dateFrom: new Date('2026-01-01'),
                dateToExclusive: new Date('2026-01-02'),
            });

            expect(mockPrisma.session.findMany).toHaveBeenCalledWith({
                where: {
                    organizationId: 'org-1',
                    vehicleId: { in: ['vehicle-1'] },
                    startTime: {
                        gte: new Date('2026-01-01'),
                        lt: new Date('2026-01-02'),
                    },
                },
                select: { id: true, startTime: true, endTime: true, vehicleId: true },
            });

            expect(result).toEqual(mockSessions);
        });

        it('debe manejar sesiones sin filtros de fecha', async () => {
            mockPrisma.session.findMany.mockResolvedValue([]);

            await repository.fetchSessions({
                organizationId: 'org-1',
            });

            expect(mockPrisma.session.findMany).toHaveBeenCalledWith({
                where: { organizationId: 'org-1' },
                select: { id: true, startTime: true, endTime: true, vehicleId: true },
            });
        });
    });

    describe('fetchMeasurementCountsBySession', () => {
        it('debe usar groupBy para evitar N+1 queries', async () => {
            const sessionIds = ['session-1', 'session-2'];

            mockPrisma.gpsMeasurement.groupBy.mockResolvedValue([
                { sessionId: 'session-1', _count: { _all: 100 } },
                { sessionId: 'session-2', _count: { _all: 200 } },
            ]);

            mockPrisma.stabilityMeasurement.groupBy.mockResolvedValue([
                { sessionId: 'session-1', _count: { _all: 50 } },
            ]);

            mockPrisma.rotativoMeasurement.groupBy.mockResolvedValue([
                { sessionId: 'session-2', _count: { _all: 75 } },
            ]);

            const result = await repository.fetchMeasurementCountsBySession(sessionIds);

            expect(mockPrisma.gpsMeasurement.groupBy).toHaveBeenCalled();
            expect(mockPrisma.stabilityMeasurement.groupBy).toHaveBeenCalled();
            expect(mockPrisma.rotativoMeasurement.groupBy).toHaveBeenCalled();

            expect(result.get('session-1')).toEqual({
                gpsCount: 100,
                stabilityCount: 50,
                rotativoCount: 0,
            });

            expect(result.get('session-2')).toEqual({
                gpsCount: 200,
                stabilityCount: 0,
                rotativoCount: 75,
            });
        });
    });
});
