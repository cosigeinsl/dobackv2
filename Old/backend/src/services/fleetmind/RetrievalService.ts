import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { embedQuery } from './EmbeddingService';
import type { RetrievedChunk, RetrievalOptions } from '../../types/fleetmind';

const DEFAULT_TOP_K = 10;
const DEFAULT_THRESHOLD = 0.5;
const DEFAULT_MAX_PER_SOURCE = 5;
const RECENCY_BOOST_DAYS = 7;
const RECENCY_BOOST_FACTOR = 1.1;

/**
 * Search for relevant document chunks using vector similarity.
 * Always filters by organizationId for multi-tenant isolation.
 */
export async function search(
    query: string,
    organizationId: string,
    options: RetrievalOptions = {}
): Promise<RetrievedChunk[]> {
    const topK = options.topK ?? DEFAULT_TOP_K;
    const threshold = options.threshold ?? DEFAULT_THRESHOLD;
    const maxPerSource = options.maxPerSource ?? DEFAULT_MAX_PER_SOURCE;

    const queryEmbedding = await embedQuery(query);
    if (queryEmbedding === null) {
        logger.warn('[RetrievalService] Embedding unavailable — returning empty results', { organizationId });
        return [];
    }
    const vectorLiteral = `[${queryEmbedding.join(',')}]`;

    // Fetch more than topK to allow for diversity filtering
    const fetchLimit = topK * 3;

    const rows = await prisma.$queryRawUnsafe<{
        id: string;
        sourceTable: string;
        sourceId: string;
        content: string;
        metadata: Record<string, unknown>;
        createdAt: Date;
        similarity: number;
    }[]>(
        `SELECT
            "id",
            "sourceTable",
            "sourceId",
            "content",
            "metadata",
            "createdAt",
            1 - ("embedding" <=> $1::vector) AS similarity
         FROM "document_chunks"
         WHERE "organizationId" = $2
           AND "embedding" IS NOT NULL
           AND 1 - ("embedding" <=> $1::vector) >= $3
         ORDER BY "embedding" <=> $1::vector ASC
         LIMIT $4`,
        vectorLiteral, organizationId, threshold, fetchLimit
    );

    // Apply recency boost
    const boosted = rows.map(row => {
        const ageMs = Date.now() - new Date(row.createdAt).getTime();
        const ageDays = ageMs / (1000 * 60 * 60 * 24);
        const boost = ageDays <= RECENCY_BOOST_DAYS ? RECENCY_BOOST_FACTOR : 1.0;
        return { ...row, similarity: row.similarity * boost };
    });

    // Sort by boosted similarity
    boosted.sort((a, b) => b.similarity - a.similarity);

    // Apply source diversity cap
    const sourceCounts = new Map<string, number>();
    const diversified: typeof boosted = [];

    for (const row of boosted) {
        const count = sourceCounts.get(row.sourceTable) ?? 0;
        if (count >= maxPerSource) continue;
        sourceCounts.set(row.sourceTable, count + 1);
        diversified.push(row);
        if (diversified.length >= topK) break;
    }

    logger.debug('[RetrievalService] Search complete', {
        organizationId,
        queryLength: query.length,
        rawResults: rows.length,
        returned: diversified.length
    });

    return diversified.map(row => ({
        id: row.id,
        sourceTable: row.sourceTable as RetrievedChunk['sourceTable'],
        sourceId: row.sourceId,
        content: row.content,
        similarity: row.similarity,
        metadata: row.metadata,
        createdAt: row.createdAt
    }));
}
