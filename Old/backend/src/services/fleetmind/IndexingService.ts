import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { chunkRecord } from './ChunkingService';
import { embedBatch } from './EmbeddingService';
import type { SourceTable } from '../../types/fleetmind';

const PAGE_SIZE = 500;

// Prisma model name → actual table for raw queries
const TABLE_MAP: Record<SourceTable, string> = {
    AdvancedVehicleKPI: 'AdvancedVehicleKPI',
    stability_events: 'stability_events',
    SpeedViolation: 'SpeedViolation',
    SugerenciaIA: 'SugerenciaIA',
    MaintenanceRecord: 'MaintenanceRecord',
    evaluations: 'evaluations'
};

/**
 * Index all records for a source table within an organization.
 * Paginates in batches, skips unchanged records, embeds and upserts chunks.
 */
export async function indexSourceTable(organizationId: string, sourceTable: SourceTable): Promise<{ indexed: number; skipped: number }> {
    let indexed = 0;
    let skipped = 0;
    let cursor: string | undefined;

    logger.info('[IndexingService] Starting index', { organizationId, sourceTable });

    while (true) {
        const records = await fetchPage(sourceTable, organizationId, cursor);
        if (records.length === 0) break;

        const { toIndex, toSkip } = await filterUnchanged(records, organizationId, sourceTable);
        skipped += toSkip.length;

        if (toIndex.length > 0) {
            const chunks = toIndex.map(r => chunkRecord(sourceTable, r as Record<string, unknown>, organizationId));
            const embeddings = await embedBatch(chunks.map(c => c.content));

            if (embeddings === null) {
                logger.warn('[IndexingService] Embedding unavailable — skipping batch', { organizationId, sourceTable, count: chunks.length });
            } else {
                for (let i = 0; i < chunks.length; i++) {
                    await upsertChunk(chunks[i], embeddings[i]);
                }
                indexed += toIndex.length;
            }
        }

        if (records.length < PAGE_SIZE) break;
        cursor = String(records[records.length - 1].id);
    }

    // Clean up orphaned chunks
    await deleteOrphanedChunks(organizationId, sourceTable);

    logger.info('[IndexingService] Index complete', { organizationId, sourceTable, indexed, skipped });
    return { indexed, skipped };
}

/**
 * Index a single record (for incremental updates).
 */
export async function indexSingleRecord(organizationId: string, sourceTable: SourceTable, sourceId: string): Promise<void> {
    const record = await fetchById(sourceTable, organizationId, sourceId);

    if (!record) {
        // Record was deleted — remove chunk
        await prisma.$executeRawUnsafe(
            `DELETE FROM "document_chunks" WHERE "organizationId" = $1 AND "sourceTable" = $2 AND "sourceId" = $3`,
            organizationId, sourceTable, sourceId
        );
        logger.debug('[IndexingService] Deleted chunk for removed record', { organizationId, sourceTable, sourceId });
        return;
    }

    const chunk = chunkRecord(sourceTable, record as Record<string, unknown>, organizationId);
    const embeddings = await embedBatch([chunk.content]);

    if (embeddings === null) {
        logger.warn('[IndexingService] Embedding unavailable — skipping single record', { organizationId, sourceTable, sourceId });
        return;
    }
    await upsertChunk(chunk, embeddings[0]);

    logger.debug('[IndexingService] Indexed single record', { organizationId, sourceTable, sourceId });
}

// ── Internals ─────────────────────────────────────────────────

async function fetchPage(sourceTable: SourceTable, organizationId: string, cursor?: string): Promise<Record<string, unknown>[]> {
    const table = TABLE_MAP[sourceTable];

    if (cursor) {
        return prisma.$queryRawUnsafe<Record<string, unknown>[]>(
            `SELECT * FROM "${table}" WHERE "organizationId" = $1 AND "id" > $2 ORDER BY "id" ASC LIMIT $3`,
            organizationId, cursor, PAGE_SIZE
        );
    }
    return prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT * FROM "${table}" WHERE "organizationId" = $1 ORDER BY "id" ASC LIMIT $2`,
        organizationId, PAGE_SIZE
    );
}

async function fetchById(sourceTable: SourceTable, organizationId: string, sourceId: string): Promise<Record<string, unknown> | null> {
    const table = TABLE_MAP[sourceTable];
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(
        `SELECT * FROM "${table}" WHERE "id" = $1 AND "organizationId" = $2 LIMIT 1`,
        sourceId, organizationId
    );
    return rows[0] ?? null;
}

async function filterUnchanged(
    records: Record<string, unknown>[],
    organizationId: string,
    sourceTable: SourceTable
): Promise<{ toIndex: Record<string, unknown>[]; toSkip: Record<string, unknown>[] }> {
    const ids = records.map(r => String(r.id));

    const existingChunks = await prisma.$queryRawUnsafe<{ sourceId: string; indexedAt: Date }[]>(
        `SELECT "sourceId", "indexedAt" FROM "document_chunks"
         WHERE "organizationId" = $1 AND "sourceTable" = $2 AND "sourceId" = ANY($3::text[])`,
        organizationId, sourceTable, ids
    );

    const indexedMap = new Map(existingChunks.map(c => [c.sourceId, c.indexedAt]));

    const toIndex: Record<string, unknown>[] = [];
    const toSkip: Record<string, unknown>[] = [];

    for (const record of records) {
        const id = String(record.id);
        const existingIndexedAt = indexedMap.get(id);
        const recordUpdatedAt = record.updatedAt as Date | undefined;

        if (existingIndexedAt && recordUpdatedAt && existingIndexedAt >= recordUpdatedAt) {
            toSkip.push(record);
        } else {
            toIndex.push(record);
        }
    }

    return { toIndex, toSkip };
}

async function upsertChunk(chunk: { sourceTable: string; sourceId: string; organizationId: string; content: string; metadata: Record<string, unknown>; chunkIndex: number }, embedding: number[]): Promise<void> {
    const vectorLiteral = `[${embedding.join(',')}]`;
    const metadataJson = JSON.stringify(chunk.metadata);

    await prisma.$executeRawUnsafe(
        `INSERT INTO "document_chunks" ("id", "organizationId", "sourceTable", "sourceId", "chunkIndex", "content", "metadata", "embedding", "indexedAt", "createdAt", "updatedAt")
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6::jsonb, $7::vector, NOW(), NOW(), NOW())
         ON CONFLICT ("organizationId", "sourceTable", "sourceId", "chunkIndex")
         DO UPDATE SET "content" = $5, "metadata" = $6::jsonb, "embedding" = $7::vector, "indexedAt" = NOW(), "updatedAt" = NOW()`,
        chunk.organizationId, chunk.sourceTable, chunk.sourceId, chunk.chunkIndex, chunk.content, metadataJson, vectorLiteral
    );
}

async function deleteOrphanedChunks(organizationId: string, sourceTable: SourceTable): Promise<void> {
    const table = TABLE_MAP[sourceTable];

    const result = await prisma.$executeRawUnsafe(
        `DELETE FROM "document_chunks" dc
         WHERE dc."organizationId" = $1
           AND dc."sourceTable" = $2
           AND NOT EXISTS (
               SELECT 1 FROM "${table}" src
               WHERE src."id" = dc."sourceId" AND src."organizationId" = $1
           )`,
        organizationId, sourceTable
    );

    if (result > 0) {
        logger.info('[IndexingService] Cleaned orphaned chunks', { organizationId, sourceTable, deleted: result });
    }
}
