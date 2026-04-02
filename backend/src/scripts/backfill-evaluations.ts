/**
 * backfill-evaluations.ts — Población retroactiva de evaluaciones para sesiones legacy.
 *
 * Recorre todas las TrainingSession sin SessionEvaluation y ejecuta
 * evaluateAndPersistSession() con evaluatedBy: BACKFILL.
 *
 * Uso: cd backend && npx ts-node --transpile-only src/scripts/backfill-evaluations.ts
 */
import { prisma } from '../lib/prisma';
import { evaluateAndPersistSession } from '../services/TrainingExamService';
import { createLogger } from '../utils/logger';

const logger = createLogger('BackfillEvaluations');

async function main() {
    logger.info('Starting evaluation backfill...');

    // Encontrar training sessions SIN evaluación persistida
    const sessionsWithoutEval = await prisma.trainingSession.findMany({
        where: {
            evaluations: { none: {} },
        },
        select: {
            id: true,
            sessionId: true,
            organizationId: true,
            status: true,
        },
    });

    logger.info(`Found ${sessionsWithoutEval.length} sessions without evaluation`);

    let success = 0;
    let failed = 0;
    let skipped = 0;

    for (const ts of sessionsWithoutEval) {
        // Solo backfill sesiones que tienen datos (CLOSED o posterior)
        if (ts.status === 'OPEN' || ts.status === 'RUNNING') {
            skipped++;
            continue;
        }

        try {
            const result = await evaluateAndPersistSession(
                ts.organizationId,
                ts.sessionId,
                'BACKFILL'
            );

            if (result) {
                success++;
                logger.info(`Backfilled session ${ts.sessionId}: ${result.examResult.result}`, {
                    evaluationId: result.evaluationId,
                });
            } else {
                skipped++;
                logger.info(`Skipped session ${ts.sessionId}: no Session found or no data`);
            }
        } catch (err: unknown) {
            failed++;
            logger.error(`Failed to backfill session ${ts.sessionId}`, {
                error: err instanceof Error ? err.message : String(err),
            });
        }
    }

    logger.info('Backfill complete', { success, failed, skipped, total: sessionsWithoutEval.length });

    await prisma.$disconnect();
    process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
    logger.error('Backfill fatal error', { error: err instanceof Error ? err.message : String(err) });
    process.exit(1);
});
