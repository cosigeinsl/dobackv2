// Mock OpenAI before importing — extracted refs survive resetMocks
const mockCreate = jest.fn();
const mockOpenAIInstance = { embeddings: { create: mockCreate } };

jest.mock('openai', () => ({
    __esModule: true,
    default: jest.fn().mockImplementation(() => mockOpenAIInstance)
}));

jest.mock('../../config/env', () => ({
    config: {
        fleetMind: {
            openaiApiKey: 'test-key',
            enabled: true
        }
    },
    isFleetMindEnabled: () => true
}));

import { embedQuery, embedBatch, EMBEDDING_DIMENSIONS } from '../../services/fleetmind/EmbeddingService';

describe('EmbeddingService', () => {
    beforeEach(() => {
        // Re-apply mock implementations cleared by resetMocks in jest config
        mockCreate.mockResolvedValue({
            data: [{ embedding: new Array(1536).fill(0.1) }]
        });
        // Re-apply OpenAI constructor mock in case it was reset
        const OpenAI = require('openai').default;
        OpenAI.mockImplementation(() => mockOpenAIInstance);
    });

    it('should return a vector of correct dimensions', async () => {
        const result = await embedQuery('test query');

        expect(result).toHaveLength(EMBEDDING_DIMENSIONS);
        expect(result[0]).toBe(0.1);
    });

    it('should handle empty batch', async () => {
        const result = await embedBatch([]);

        expect(result).toEqual([]);
    });

    it('should embed multiple texts', async () => {
        mockCreate.mockResolvedValueOnce({
            data: [
                { embedding: new Array(1536).fill(0.1) },
                { embedding: new Array(1536).fill(0.2) }
            ]
        });

        const result = await embedBatch(['text 1', 'text 2']);

        expect(result).toHaveLength(2);
    });

    it('should export EMBEDDING_DIMENSIONS as 1536', () => {
        expect(EMBEDDING_DIMENSIONS).toBe(1536);
    });
});
