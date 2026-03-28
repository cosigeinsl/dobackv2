import { UploadPostProcessor } from '../UploadPostProcessor';
import { EventDetectorWithGPS } from '../../EventDetectorWithGPS';
import { prisma } from '../../../lib/prisma';

// Mock dependencies
jest.mock('../../EventDetectorWithGPS');
jest.mock('../../../lib/prisma', () => ({
    prisma: {
        session: {
            findUnique: jest.fn(),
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
        $queryRaw: jest.fn(),
    },
}));

describe('UploadPostProcessor', () => {
    beforeEach(() => {
        jest.clearAllMocks();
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
            });
            
            (prisma.gpsMeasurement.count as jest.Mock).mockResolvedValue(100);
            (prisma.stabilityMeasurement.count as jest.Mock).mockResolvedValue(200);
            
            const mockDetector = {
                detectarYGuardarEventos: jest.fn().mockResolvedValue({
                    total: 5,
                    guardados: 5,
                }),
            };
            
            (EventDetectorWithGPS as jest.Mock).mockImplementation(() => mockDetector);
            
            // Mock generateOperationalSegments
            jest.mock('../../OperationalKeyCalculator', () => ({
                generateOperationalSegments: jest.fn().mockResolvedValue([
                    { id: 'seg1', clave: 2 },
                    { id: 'seg2', clave: 5 },
                ]),
            }));
            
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
