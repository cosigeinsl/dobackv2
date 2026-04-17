import { Worker, Job } from 'bullmq';
import { Redis } from 'ioredis';
import { logger } from '../utils/logger';
import { indexSourceTable, indexSingleRecord } from '../services/fleetmind/IndexingService';
import { enqueueIndexSource } from '../services/fleetmind/FleetMindQueueService';
import type { IndexJobData, SourceTable } from '../types/fleetmind';

const ALL_SOURCE_TABLES: SourceTable[] = [
    'AdvancedVehicleKPI',
    'stability_events',
    'SpeedViolation',
    'SugerenciaIA',
    'MaintenanceRecord',
    'evaluations'
];

// Redis connection — same pattern as reportWorker
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
    retryStrategy: (times) => {
        if (times > 3) {
            logger.debug('[FleetMindWorker] Redis not available, disabling reconnection');
            return null;
        }
        return Math.min(times * 100, 1000);
    },
    connectTimeout: 2000,
    lazyConnect: true
});

connection.on('error', (error) => {
    logger.debug('[FleetMindWorker] Redis error', { error: error.message || String(error) });
});

connection.on('ready', () => {
    logger.info('[FleetMindWorker] Redis connected for FleetMind indexing');
});

connection.connect().catch((error) => {
    logger.debug('[FleetMindWorker] Redis not available (indexing disabled)', {
        error: error.message || String(error)
    });
});

const worker = new Worker(
    'fleetmind-indexing',
    async (job: Job<IndexJobData>) => {
        const data = job.data;

        logger.info('[FleetMindWorker] Processing job', {
            jobType: data.type,
            organizationId: data.organizationId,
            attempt: job.attemptsMade + 1
        });

        try {
            switch (data.type) {
                case 'index-source': {
                    const result = await indexSourceTable(data.organizationId, data.sourceTable);
                    return { success: true, ...result };
                }

                case 'index-record': {
                    await indexSingleRecord(data.organizationId, data.sourceTable, data.sourceId);
                    return { success: true };
                }

                case 'reindex-org': {
                    for (const sourceTable of ALL_SOURCE_TABLES) {
                        await enqueueIndexSource(data.organizationId, sourceTable);
                    }
                    return { success: true, tablesEnqueued: ALL_SOURCE_TABLES.length };
                }
            }
        } catch (error) {
            const unrecoverable = (error as { unrecoverable?: boolean } | null)?.unrecoverable === true;
            logger.error('[FleetMindWorker] Job processing failed', {
                jobId: job.id,
                jobType: data.type,
                organizationId: data.organizationId,
                unrecoverable,
                error: error instanceof Error ? error.message : String(error),
                stack: error instanceof Error ? error.stack : undefined
            });
            // v15 T7-05: errores marcados como unrecoverable (401/403 en OpenAI embeddings)
            // no deben re-intentarse — agotar retries solo genera costos y ruido. Usar la
            // API UnrecoverableError de BullMQ para que el job termine inmediatamente.
            if (unrecoverable) {
                const { UnrecoverableError } = await import('bullmq');
                throw new UnrecoverableError(
                    error instanceof Error ? error.message : String(error)
                );
            }
            throw error;
        }
    },
    {
        connection: connection as unknown as import('bullmq').ConnectionOptions,
        concurrency: 3
    }
);

worker.on('completed', (job: Job) => {
    logger.info('[FleetMindWorker] Job completed', {
        jobId: job.id,
        type: job.data?.type,
        duration: job.finishedOn && job.processedOn ? job.finishedOn - job.processedOn : undefined
    });
});

worker.on('failed', (job: Job | undefined, err: Error) => {
    logger.error('[FleetMindWorker] Job failed', {
        jobId: job?.id,
        type: job?.data?.type,
        error: err.message,
        attemptsMade: job?.attemptsMade
    });
});

let connectionErrorLogged = false;
worker.on('error', (err: Error) => {
    const msg = (err.message || '').toLowerCase();
    const isConnectionErr = !msg || msg.includes('econnrefused') || msg.includes('connection') || msg.includes('epipe');
    if (isConnectionErr) {
        if (!connectionErrorLogged) {
            connectionErrorLogged = true;
            logger.warn('[FleetMindWorker] Redis not available — indexing queue disabled');
        }
        return;
    }
    logger.error('[FleetMindWorker] Worker error', { error: err.message, stack: err.stack });
});

logger.info('[FleetMindWorker] Worker registered (requires Redis)');

export { worker as fleetmindIndexingWorker };
