/**
 * EvaluationStalenessService — Detecta evaluaciones potencialmente obsoletas.
 *
 * Una evaluación es "stale" si los stabilityEventIds que usó ya no coinciden
 * con los events actuales de la sesión (porque se regeneraron).
 */
import { prisma } from '../lib/prisma';

export interface StalenessResult {
    sessionId: string;
    evaluationId: string;
    evaluatedAt: Date;
    isStale: boolean;
    reason: string | null;
    currentEventCount: number;
    evaluationEventCount: number;
    missingEventIds: string[];
}

/**
 * Verifica si la evaluación más reciente de una sesión está stale.
 */
export async function checkSessionStaleness(sessionId: string): Promise<StalenessResult | null> {
    const trainingSession = await prisma.trainingSession.findUnique({
        where: { sessionId },
        select: {
            id: true,
            evaluations: {
                orderBy: { createdAt: 'desc' },
                take: 1,
                select: {
                    id: true,
                    evaluatedAt: true,
                    stabilityEventIds: true,
                },
            },
        },
    });

    const latestEval = trainingSession?.evaluations[0];
    if (!latestEval) return null;

    const currentEvents = await prisma.stability_events.findMany({
        where: { session_id: sessionId },
        select: { id: true },
    });

    const currentIds = new Set(currentEvents.map((e) => e.id));
    const evalIds = (latestEval.stabilityEventIds ?? []) as string[];
    const missing = evalIds.filter((id) => !currentIds.has(id));

    return {
        sessionId,
        evaluationId: latestEval.id,
        evaluatedAt: latestEval.evaluatedAt,
        isStale: missing.length > 0,
        reason: missing.length > 0
            ? `${missing.length} events from evaluation no longer exist`
            : null,
        currentEventCount: currentEvents.length,
        evaluationEventCount: evalIds.length,
        missingEventIds: missing,
    };
}

/**
 * Verifica staleness de TODAS las sesiones con evaluación.
 * Para el health dashboard.
 */
export async function checkAllStaleness(): Promise<{
    total: number;
    withEvaluation: number;
    stale: number;
    clean: number;
    staleSessionIds: string[];
}> {
    const allTrainingSessions = await prisma.trainingSession.findMany({
        select: {
            sessionId: true,
            evaluations: {
                orderBy: { createdAt: 'desc' },
                take: 1,
                select: { id: true, stabilityEventIds: true },
            },
        },
    });

    const withEval = allTrainingSessions.filter((ts) => ts.evaluations.length > 0);
    const staleSessionIds: string[] = [];

    for (const ts of withEval) {
        const evalIds = (ts.evaluations[0].stabilityEventIds ?? []) as string[];
        if (evalIds.length === 0) continue;

        const currentCount = await prisma.stability_events.count({
            where: { session_id: ts.sessionId },
        });

        // Si el conteo cambió, puede estar stale (check rápido sin comparar IDs)
        if (currentCount !== evalIds.length) {
            staleSessionIds.push(ts.sessionId);
        }
    }

    return {
        total: allTrainingSessions.length,
        withEvaluation: withEval.length,
        stale: staleSessionIds.length,
        clean: withEval.length - staleSessionIds.length,
        staleSessionIds,
    };
}
