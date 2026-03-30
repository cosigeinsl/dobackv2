import { UploadPostProcessor } from '../UploadPostProcessor';
import { EventDetectorWithGPS } from '../../EventDetectorWithGPS';
import { prisma } from '../../../lib/prisma';

// Mock dependencies
jest.mock('../../EventDetectorWithGPS');
jest.mock('../../OperationalKeyCalculator', () => ({
    generateOperationalSegments: jest.fn().mockResolvedValue([
        { id: 'seg1', clave: 2 },
        { id: 'seg2', clave: 5 },
    ]),
}));
jest.mock('../../geoprocessing/GeofenceDetectorService', () => ({
    geofenceDetectorService: {
        detectGeofenceEvents: jest.fn().mockResolvedValue([]),
    },
}));
jest.mock('../../KPICacheService', () => ({
    kpiCacheService: {
        invalidate: jest.fn(),
    },
}));
jest.mock('../../CacheService', () => ({
    invalidateCachesByOrganization: jest.fn().mockReturnValue(0),
}));
jest.mock('../../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn(),
    },
    createLogger: () => ({
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn(),
    }),
}));
jest.mock('../../../lib/prisma', () => ({
    prisma: {
        session: {
            findUnique: jest.fn(),
            update: jest.fn(),
        },
        stabilityMeasurement: {
            count: jest.fn(),
        },
        gpsMeasurement: {
            count: jest.fn(),
            findMany: jest.fn(),
        },
        stability_events: {
            count: jest.fn(),
        },
        $queryRaw: jest.fn().mockResolvedValue([]),
        $executeRaw: jest.fn(),
    },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { generateOperationalSegments } = require('../../OperationalKeyCalculator');

describe('UploadPostProcessor', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        // Re-apply mocks after clearAllMocks
        (generateOperationalSegments as jest.Mock).mockResolvedValue([
            { id: 'seg1', clave: 2 },
            { id: 'seg2', clave: 5 },
        ]);
        (prisma.$queryRaw as jest.Mock).mockResolvedValue([]);
    });

    describe('process', () => {
        it('should process empty session list without errors', async () => {
            const result = await UploadPostProcessor.process([]);

            expect(result.sessionIds).toEqual([]);
            expect(result.eventsGenerated).toBe(0);
            expect(result.segmentsGenerated).toBe(0);
            expect(result.errors).toEqual([]);
        });

        it('should process single session successfully', async () => {
            const mockSessionId = 'test-session-id';
            const mockOrganizationId = 'test-org-id';

            (prisma.session.findUnique as jest.Mock).mockResolvedValue({
                id: mockSessionId,
                organizationId: mockOrganizationId,
                vehicleId: 'test-vehicle-id',
            });

            (prisma.gpsMeasurement.count as jest.Mock).mockResolvedValue(100);
            (prisma.stabilityMeasurement.count as jest.Mock).mockResolvedValue(200);
            (prisma.gpsMeasurement.findMany as jest.Mock).mockResolvedValue([]);
            (prisma.$queryRaw as jest.Mock).mockResolvedValue([]);

            const mockDetector = {
                detectarYGuardarEventos: jest.fn().mockResolvedValue({
                    total: 5,
                    guardados: 5,
                }),
            };

            (EventDetectorWithGPS as jest.Mock).mockImplementation(() => mockDetector);

            const result = await UploadPostProcessor.process([mockSessionId]);

            expect(result.sessionIds).toContain(mockSessionId);
            expect(result.eventsGenerated).toBeGreaterThanOrEqual(0);
            expect(result.errors).toEqual([]);
        });

        it('should handle errors gracefully', async () => {
            const mockSessionId = 'error-session-id';

            (prisma.session.findUnique as jest.Mock).mockRejectedValue(
                new Error('Database error')
            );

            const result = await UploadPostProcessor.process([mockSessionId]);

            expect(result.errors.length).toBeGreaterThan(0);
            expect(result.errors[0]).toContain('error-session-id');
        });
    });
});
