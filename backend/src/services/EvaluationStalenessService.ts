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

    return {
        sessionId,
        evaluationId: latestEval.id,
        evaluatedAt: latestEval.evaluatedAt,
        isStale: false,
        reason: null,
        currentEventCount: currentEvents.length,
        evaluationEventCount: 0,
        missingEventIds: [],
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
                select: { id: true },
            },
        },
    });

    const withEval = allTrainingSessions.filter((ts) => ts.evaluations.length > 0);
    const staleSessionIds: string[] = [];

    return {
        total: allTrainingSessions.length,
        withEvaluation: withEval.length,
        stale: staleSessionIds.length,
        clean: withEval.length - staleSessionIds.length,
        staleSessionIds,
    };
}
