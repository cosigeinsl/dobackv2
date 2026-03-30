import { score } from '../../services/fleetmind/AlertScoringService';

// Mock Prisma
jest.mock('../../lib/prisma', () => ({
    prisma: {
        alert: {
            count: jest.fn()
        },
        vehicle: {
            findFirst: jest.fn()
        },
        organizationConfig: {
            findUnique: jest.fn()
        }
    }
}));

import { prisma } from '../../lib/prisma';

describe('AlertScoringService', () => {
    const orgId = 'org-test-1';

    beforeEach(() => {
        // Re-apply mock implementations cleared by resetMocks in jest config
        (prisma.alert.count as jest.Mock).mockResolvedValue(0);
        (prisma.vehicle.findFirst as jest.Mock).mockResolvedValue(null);
        (prisma.organizationConfig.findUnique as jest.Mock).mockResolvedValue(null);
    });

    describe('score()', () => {
        it('should score a CRITICAL alert higher than LOW', async () => {
            const critical = await score(
                { type: 'GPS_QUALITY', severity: 'CRITICAL', vehicleId: null, organizationId: orgId },
                orgId
            );
            const low = await score(
                { type: 'GPS_QUALITY', severity: 'LOW', vehicleId: null, organizationId: orgId },
                orgId
            );

            expect(critical.score).toBeGreaterThan(low.score);
            expect(critical.score).toBeGreaterThan(0);
            expect(critical.score).toBeLessThanOrEqual(1);
        });

        it('should return 5 dimensions', async () => {
            const result = await score(
                { type: 'VEHICLE_OFFLINE', severity: 'HIGH', vehicleId: null, organizationId: orgId },
                orgId
            );

            expect(result.dimensions).toHaveLength(5);
            const names = result.dimensions.map(d => d.name);
            expect(names).toContain('severity');
            expect(names).toContain('recency');
            expect(names).toContain('frequency');
            expect(names).toContain('vehicleCriticality');
            expect(names).toContain('operationalContext');
        });

        it('should return score between 0 and 1', async () => {
            const result = await score(
                { type: 'EMERGENCY_RESPONSE', severity: 'CRITICAL', vehicleId: null, organizationId: orgId, metadata: { rotativoOn: true } },
                orgId
            );

            expect(result.score).toBeGreaterThanOrEqual(0);
            expect(result.score).toBeLessThanOrEqual(1);
        });

        it('should include scoredAt timestamp', async () => {
            const result = await score(
                { type: 'GPS_QUALITY', severity: 'MEDIUM', vehicleId: null, organizationId: orgId },
                orgId
            );

            expect(result.scoredAt).toBeDefined();
            expect(new Date(result.scoredAt).getTime()).not.toBeNaN();
        });

        it('should NEVER throw — returns score=0 on error', async () => {
            // Force Prisma to throw
            const { prisma } = require('../../lib/prisma');
            prisma.alert.count.mockRejectedValueOnce(new Error('DB down'));

            const result = await score(
                { type: 'GPS_QUALITY', severity: 'CRITICAL', vehicleId: null, organizationId: orgId },
                orgId
            );

            expect(result.score).toBe(0);
            expect(result.dimensions).toEqual([]);
        });

        it('should handle missing severity gracefully', async () => {
            const result = await score(
                { type: 'UNKNOWN', organizationId: orgId },
                orgId
            );

            expect(result.score).toBeGreaterThanOrEqual(0);
        });

        it('should boost score for rotativoOn in metadata', async () => {
            const withoutRotativo = await score(
                { type: 'GPS_QUALITY', severity: 'HIGH', vehicleId: null, organizationId: orgId, metadata: {} },
                orgId
            );
            const withRotativo = await score(
                { type: 'GPS_QUALITY', severity: 'HIGH', vehicleId: null, organizationId: orgId, metadata: { rotativoOn: true } },
                orgId
            );

            expect(withRotativo.score).toBeGreaterThan(withoutRotativo.score);
        });
    });
});
