import { Queue } from 'bullmq';
import { Redis } from 'ioredis';
import { logger } from '../../utils/logger';
import { isFleetMindEnabled } from '../../config/env';
import type { IndexJobData, SourceTable } from '../../types/fleetmind';

const ALL_SOURCE_TABLES: SourceTable[] = [
    'AdvancedVehicleKPI',
    'stability_events',
    'SpeedViolation',
    'SugerenciaIA',
    'MaintenanceRecord',
    'evaluations'
];

// Redis connection — same pattern as ReportQueueService
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
    retryStrategy: (times) => {
        if (times > 3) {
            logger.debug('[FleetMindQueue] Redis not available, disabling reconnection');
            return null;
        }
        return Math.min(times * 100, 1000);
    },
    connectTimeout: 2000,
    lazyConnect: true
});

connection.on('error', (error) => {
    logger.debug('[FleetMindQueue] Redis error', { error: error.message || String(error) });
});

connection.on('ready', () => {
    logger.info('[FleetMindQueue] Redis connected for FleetMind indexing');
});

connection.connect().catch((error) => {
    logger.debug('[FleetMindQueue] Redis not available (FleetMind indexing disabled)', {
        error: error.message || String(error)
    });
});

export const fleetmindQueue = new Queue('fleetmind-indexing', {
    connection: connection as unknown as import('bullmq').ConnectionOptions,
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 2000
        },
        removeOnComplete: {
            age: 24 * 3600,
            count: 500
        },
        removeOnFail: {
            age: 7 * 24 * 3600
        }
    }
});

/** T5-02 — close coordinated por queue + connection (tests / shutdown). */
export async function closeFleetMindQueue(): Promise<void> {
    try { await fleetmindQueue.close(); } catch { /* idempotent */ }
    try { await connection.quit(); } catch { /* idempotent */ }
}

/**
 * Enqueue indexing for an entire source table (all records for an org).
 * No-op if FleetMind is disabled.
 */
export async function enqueueIndexSource(organizationId: string, sourceTable: SourceTable): Promise<void> {
    if (!isFleetMindEnabled()) return;

    const data: IndexJobData = { type: 'index-source', organizationId, sourceTable };
    await fleetmindQueue.add('index-source', data, {
        jobId: `fm-src-${organizationId}-${sourceTable}-${Date.now()}`
    });

    logger.debug('[FleetMindQueue] Enqueued index-source', { organizationId, sourceTable });
}

/**
 * Enqueue indexing for a single record (incremental).
 * No-op if FleetMind is disabled.
 */
export async function enqueueIndexRecord(organizationId: string, sourceTable: SourceTable, sourceId: string): Promise<void> {
    if (!isFleetMindEnabled()) return;

    const data: IndexJobData = { type: 'index-record', organizationId, sourceTable, sourceId };
    await fleetmindQueue.add('index-record', data, {
        jobId: `fm-rec-${organizationId}-${sourceTable}-${sourceId}-${Date.now()}`
    });

    logger.debug('[FleetMindQueue] Enqueued index-record', { organizationId, sourceTable, sourceId });
}

/**
 * Enqueue full re-index for an org (fans out to 6 index-source jobs).
 * No-op if FleetMind is disabled.
 */
export async function enqueueReindexOrg(organizationId: string): Promise<void> {
    if (!isFleetMindEnabled()) return;

    for (const sourceTable of ALL_SOURCE_TABLES) {
        await enqueueIndexSource(organizationId, sourceTable);
    }

    logger.info('[FleetMindQueue] Enqueued full reindex', { organizationId, tables: ALL_SOURCE_TABLES.length });
}
