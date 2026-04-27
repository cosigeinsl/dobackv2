/**
 * Process ALL pending ingestion jobs without limit.
 * For golden baseline re-ingestion after a database reset.
 *
 * Usage: cd backend && npx ts-node --transpile-only src/scripts/ingestion/processAll.ts
 */

import { ingestionService } from '../../services/IngestionService';
import { createLogger } from '../../utils/logger';
import { PrismaClient } from '@prisma/client';

const logger = createLogger('ProcessAll');
const prisma = new PrismaClient();

async function processAll() {
    const start = Date.now();

    // Check pending count
    const pending = await prisma.ingestionJob.count({ where: { status: 'PENDING' } });
    logger.info(`🚀 Starting full ingestion: ${pending} PENDING jobs`);

    if (pending === 0) {
        logger.info('No pending jobs. Run scan first.');
        return;
    }

    // Process without limit — processPendingJobs groups by vehicle+date
    const result = await ingestionService.processPendingJobs();

    const elapsed = ((Date.now() - start) / 1000).toFixed(1);

    logger.info('✅ Processing complete', {
        elapsed: `${elapsed}s`,
        jobsProcessed: result.jobsProcessed,
        jobsCompleted: result.jobsCompleted,
        jobsFailed: result.jobsFailed,
        sessionsCreated: result.sessionIds.length,
        errors: result.errors.length,
        rejectedSessions: result.errors.filter(e => e.includes('rechazada')).length,
    });

    if (result.errors.length > 0) {
        logger.warn(`⚠️ ${result.errors.length} errors:`, result.errors.slice(0, 20));
    }

    // Final counts
    const counts = await prisma.$queryRawUnsafe<{ status: string; count: bigint }[]>(
        `SELECT status, COUNT(*) as count FROM "IngestionJob" GROUP BY status ORDER BY status`
    );
    logger.info('📊 Final job status:', counts.map(c => `${c.status}: ${c.count}`).join(', '));

    const sessionCount = await prisma.session.count();
    logger.info(`📊 Total sessions in DB: ${sessionCount}`);

    await prisma.$disconnect();
}

processAll()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error('Fatal:', err);
        process.exit(1);
    });
