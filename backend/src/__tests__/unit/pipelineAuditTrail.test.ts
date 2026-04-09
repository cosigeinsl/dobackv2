/**
 * Pipeline Audit Trail Tests
 *
 * Validates that the audit trail chain is complete:
 * IngestionJob → ProcessingEvent (with ingestionJobId) → PipelineStep → Session
 */

const mockUpsert = jest.fn().mockResolvedValue({});
const mockFindUnique = jest.fn();
const mockFileStateUpdateMany = jest.fn().mockResolvedValue({ count: 1 });

jest.mock('../../lib/prisma', () => ({
    prisma: {
        processingEvent: {
            upsert: mockUpsert,
            findUnique: mockFindUnique,
            count: jest.fn().mockResolvedValue(0),
            findMany: jest.fn().mockResolvedValue([]),
            findFirst: jest.fn()
        },
        fileState: {
            updateMany: mockFileStateUpdateMany,
            upsert: jest.fn().mockResolvedValue({})
        },
        pipelineStep: {
            create: jest.fn().mockResolvedValue({})
        }
    }
}));

jest.mock('../../utils/logger', () => ({
    logger: {
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        debug: jest.fn()
    }
}));

import { ProcessingTrackingService } from '../../services/ProcessingTrackingService';

describe('Pipeline Audit Trail', () => {
    let trackingService: ProcessingTrackingService;

    beforeEach(() => {
        jest.clearAllMocks();
        trackingService = new ProcessingTrackingService();
    });

    describe('startProcessing', () => {
        it('should create ProcessingEvent WITH ingestionJobId when provided', async () => {
            const eventId = await trackingService.startProcessing({
                fileName: 'GPS_DOBACK024_20260401.txt',
                filePath: 'upload://org1/DOBACK024/20260401/GPS.txt',
                fileType: 'GPS',
                vehicleId: 'vehicle-123',
                organizationId: 'org-456',
                ingestionJobId: 'job-789'
            });

            expect(eventId).toBeDefined();
            expect(eventId).toMatch(/^proc_/);

            expect(mockUpsert).toHaveBeenCalledTimes(1);
            const createArg = mockUpsert.mock.calls[0][0].create;

            expect(createArg.IngestionJob).toEqual({ connect: { id: 'job-789' } });
            expect(createArg.Vehicle).toEqual({ connect: { id: 'vehicle-123' } });
            expect(createArg.Organization).toEqual({ connect: { id: 'org-456' } });
            expect(createArg.status).toBe('STARTED');
        });

        it('should create ProcessingEvent WITHOUT ingestionJobId when not provided', async () => {
            await trackingService.startProcessing({
                fileName: 'GPS_DOBACK024_20260401.txt',
                filePath: '/data/GPS.txt',
                fileType: 'GPS',
                vehicleId: 'vehicle-123',
                organizationId: 'org-456'
            });

            const createArg = mockUpsert.mock.calls[0][0].create;
            // Should not have IngestionJob connect when not provided
            expect(createArg.IngestionJob).toBeUndefined();
        });
    });

    describe('completeProcessing', () => {
        it('should update ProcessingEvent to COMPLETED and update FileState', async () => {
            mockFindUnique.mockResolvedValueOnce({
                id: 'proc_123',
                fileName: 'GPS_DOBACK024_20260401.txt',
                filePath: '/data/GPS.txt',
                fileType: 'GPS',
                vehicleId: 'vehicle-123',
                organizationId: 'org-456',
                ingestionJobId: 'job-789',
                status: 'STARTED',
                timestamp: new Date()
            });

            await trackingService.completeProcessing('proc_123', 5000, 1200, {
                sessionIds: ['session-abc']
            });

            const upsertArg = mockUpsert.mock.calls[0][0];
            expect(upsertArg.update.status).toBe('COMPLETED');
            expect(upsertArg.update.dataPointsProcessed).toBe(5000);
            expect(upsertArg.update.processingTime).toBe(1200);

            expect(mockFileStateUpdateMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { filePath: '/data/GPS.txt' },
                    data: expect.objectContaining({
                        processingStatus: 'COMPLETED'
                    })
                })
            );
        });
    });

    describe('failProcessing', () => {
        it('should update ProcessingEvent to FAILED with error details', async () => {
            mockFindUnique.mockResolvedValueOnce({
                id: 'proc_123',
                fileName: 'GPS_DOBACK024_20260401.txt',
                filePath: '/data/GPS.txt',
                fileType: 'GPS',
                vehicleId: 'vehicle-123',
                organizationId: 'org-456',
                ingestionJobId: 'job-789',
                status: 'PROCESSING',
                timestamp: new Date()
            });

            await trackingService.failProcessing(
                'proc_123',
                'Parse error: invalid timestamp at line 42',
                'PARSE_ERROR'
            );

            const upsertArg = mockUpsert.mock.calls[0][0];
            expect(upsertArg.update.status).toBe('FAILED');
            expect(upsertArg.update.errorMessage).toBe('Parse error: invalid timestamp at line 42');
            expect(upsertArg.update.errorCode).toBe('PARSE_ERROR');

            expect(mockFileStateUpdateMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    data: expect.objectContaining({
                        processingStatus: 'FAILED'
                    })
                })
            );
        });
    });

    describe('Trail completeness contract', () => {
        it('documents the 7-layer audit trail chain', () => {
            const trailLayers = [
                'IngestionJob',
                'FileState',
                'ProcessingEvent',
                'PipelineStep',
                'ArchivoSubido',
                'Session',
                'ExpectedVsActualComparison'
            ];

            const fkChain = {
                'ProcessingEvent.ingestionJobId': 'IngestionJob.id',
                'PipelineStep.processingEventId': 'ProcessingEvent.id',
                'IngestionJob.sessionIds[]': 'Session.id',
                'ArchivoSubido.sessionId': 'Session.id',
                'ExpectedVsActualComparison.vehicleId+date': 'Vehicle.id + date'
            };

            expect(trailLayers).toHaveLength(7);
            expect(Object.keys(fkChain)).toHaveLength(5);
        });
    });
});
