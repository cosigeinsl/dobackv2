// Mock dependencies
jest.mock('../../services/fleetmind/EmbeddingService', () => ({
    embedQuery: jest.fn()
}));

jest.mock('../../lib/prisma', () => ({
    prisma: {
        $queryRawUnsafe: jest.fn()
    }
}));

import { search } from '../../services/fleetmind/RetrievalService';
import { embedQuery } from '../../services/fleetmind/EmbeddingService';
import { prisma } from '../../lib/prisma';

const mockQuery = prisma.$queryRawUnsafe as jest.Mock;
const mockEmbedQuery = embedQuery as jest.Mock;

describe('RetrievalService', () => {
    beforeEach(() => {
        // Re-apply mock implementations cleared by resetMocks in jest config
        mockEmbedQuery.mockResolvedValue(new Array(1536).fill(0.1));
    });

    it('should return empty array when no matches', async () => {
        mockQuery.mockResolvedValueOnce([]);

        const results = await search('test query', 'org-1');

        expect(results).toEqual([]);
    });

    it('should filter by organizationId', async () => {
        mockQuery.mockResolvedValueOnce([
            {
                id: 'chunk-1',
                sourceTable: 'AdvancedVehicleKPI',
                sourceId: 'kpi-1',
                content: 'test content',
                metadata: {},
                createdAt: new Date(),
                similarity: 0.85
            }
        ]);

        const results = await search('test query', 'org-A');

        // Verify the SQL query includes orgId parameter
        const sqlCall = mockQuery.mock.calls[0];
        expect(sqlCall[0]).toContain('"organizationId"');
        expect(sqlCall[2]).toBe('org-A');
        expect(results).toHaveLength(1);
        expect(results[0].sourceTable).toBe('AdvancedVehicleKPI');
    });

    it('should respect topK option', async () => {
        const manyChunks = Array.from({ length: 20 }, (_, i) => ({
            id: `chunk-${i}`,
            sourceTable: 'stability_events',
            sourceId: `evt-${i}`,
            content: `content ${i}`,
            metadata: {},
            createdAt: new Date(),
            similarity: 0.9 - i * 0.02
        }));
        mockQuery.mockResolvedValueOnce(manyChunks);

        const results = await search('test', 'org-1', { topK: 5 });

        expect(results.length).toBeLessThanOrEqual(5);
    });

    it('should apply source diversity cap', async () => {
        const sameSourceChunks = Array.from({ length: 10 }, (_, i) => ({
            id: `chunk-${i}`,
            sourceTable: 'SpeedViolation',
            sourceId: `sv-${i}`,
            content: `violation ${i}`,
            metadata: {},
            createdAt: new Date(),
            similarity: 0.9 - i * 0.01
        }));
        mockQuery.mockResolvedValueOnce(sameSourceChunks);

        const results = await search('speed violations', 'org-1', { topK: 10, maxPerSource: 3 });

        const speedViolationCount = results.filter(r => r.sourceTable === 'SpeedViolation').length;
        expect(speedViolationCount).toBeLessThanOrEqual(3);
    });

    it('should boost recent chunks', async () => {
        const now = new Date();
        const oldDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000); // 30 days ago

        mockQuery.mockResolvedValueOnce([
            {
                id: 'old-chunk',
                sourceTable: 'AdvancedVehicleKPI',
                sourceId: 'kpi-old',
                content: 'old data',
                metadata: {},
                createdAt: oldDate,
                similarity: 0.80
            },
            {
                id: 'new-chunk',
                sourceTable: 'stability_events',
                sourceId: 'evt-new',
                content: 'new data',
                metadata: {},
                createdAt: now,
                similarity: 0.79 // slightly lower base similarity
            }
        ]);

        const results = await search('query', 'org-1');

        // The new chunk should be ranked higher due to recency boost
        expect(results[0].id).toBe('new-chunk');
    });
});
