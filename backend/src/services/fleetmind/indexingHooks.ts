import { logger } from '../../utils/logger';
import { enqueueIndexRecord } from './FleetMindQueueService';
import type { SourceTable } from '../../types/fleetmind';

/**
 * Fire-and-forget hook to trigger incremental indexing after a record is created or updated.
 * MUST NOT block the parent write — errors are logged and swallowed.
 *
 * Usage: after prisma.[table].create/update, call:
 *   triggerIncrementalIndex(orgId, 'SpeedViolation', record.id);
 */
export function triggerIncrementalIndex(organizationId: string, sourceTable: SourceTable, sourceId: string): void {
    setImmediate(() => {
        enqueueIndexRecord(organizationId, sourceTable, sourceId).catch(err => {
            logger.debug('[FleetMind] Failed to enqueue incremental index (non-blocking)', {
                organizationId,
                sourceTable,
                sourceId,
                error: err instanceof Error ? err.message : String(err)
            });
        });
    });
}
