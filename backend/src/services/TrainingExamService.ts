/**
 * TrainingExamService — Evaluación de sesiones estilo autoescuela.
 * Umbrales configurables por org (default) y por ruta (override).
 */
import { EvaluationResult, EvaluationSource, TrainingExamConfig } from '@prisma/client';
import { auditBusinessEvent, BusinessAction, ResourceType } from '../harness/audit/AuditBusinessService';
import { prisma } from '../lib/prisma';

const SPEED_VIOLATION_GROUP_WINDOW_MS = 30 * 1000;

function severityFromExcess(excess: number): 'LEVE' | 'MODERADA' | 'GRAVE' {
    if (excess > 20) return 'GRAVE';
    if (excess > 10) return 'MODERADA';
    return 'LEVE';
}

function normalizeStabilitySeverity(s: string | null): 'LEVE' | 'MODERADA' | 'GRAVE' {
    const u = (s ?? '').toUpperCase();
    if (u.includes('GRAVE') || u.includes('CRITIC')) return 'GRAVE';
    if (u.includes('MODERAD')) return 'MODERADA';
    return 'LEVE';
}

export interface ExamConfig {
    maxStabilityLeve: number;
    maxStabilityModerada: number;
    maxStabilityGrave: number;
    maxSpeedLeveSeconds: number;
    maxSpeedModeradaSeconds: number;
    maxSpeedGraveSeconds: number;
}

export interface ExamResult {
    result: 'APTO' | 'SUSPENSO';
    stabilityFaltas: { leve: number; moderada: number; grave: number };
    speedFaltas: { leveSeconds: number; moderadaSeconds: number; graveSeconds: number };
    thresholds: ExamConfig;
}

export async function getExamConfig(
    organizationId: string,
    trainingRouteId?: string | null
): Promise<ExamConfig> {
    const defaults: ExamConfig = {
        maxStabilityLeve: 10,
        maxStabilityModerada: 3,
        maxStabilityGrave: 1,
        maxSpeedLeveSeconds: 60,
        maxSpeedModeradaSeconds: 30,
        maxSpeedGraveSeconds: 10,
    };

    if (trainingRouteId) {
        const routeConfig = await prisma.trainingExamConfig.findFirst({
            where: { organizationId, trainingRouteId },
            orderBy: { updatedAt: 'desc' },
        });
        if (routeConfig) {
            return {
                maxStabilityLeve: routeConfig.maxStabilityLeve,
                maxStabilityModerada: routeConfig.maxStabilityModerada,
                maxStabilityGrave: routeConfig.maxStabilityGrave,
                maxSpeedLeveSeconds: routeConfig.maxSpeedLeveSeconds,
                maxSpeedModeradaSeconds: routeConfig.maxSpeedModeradaSeconds,
                maxSpeedGraveSeconds: routeConfig.maxSpeedGraveSeconds,
            };
        }
    }

    const orgConfig = await prisma.trainingExamConfig.findFirst({
        where: { organizationId, trainingRouteId: null },
        orderBy: { updatedAt: 'desc' },
    });

    if (orgConfig) {
        return {
            maxStabilityLeve: orgConfig.maxStabilityLeve,
            maxStabilityModerada: orgConfig.maxStabilityModerada,
            maxStabilityGrave: orgConfig.maxStabilityGrave,
            maxSpeedLeveSeconds: orgConfig.maxSpeedLeveSeconds,
            maxSpeedModeradaSeconds: orgConfig.maxSpeedModeradaSeconds,
            maxSpeedGraveSeconds: orgConfig.maxSpeedGraveSeconds,
        };
    }

    return defaults;
}

export async function evaluateSession(
    organizationId: string,
    sessionId: string
): Promise<ExamResult | null> {
    const session = await prisma.session.findFirst({
        where: { id: sessionId, type: 'TRAINING', organizationId },
        select: { trainingRouteId: true },
    });
    if (!session) return null;

    const config = await getExamConfig(organizationId, session.trainingRouteId);

    const [stabilityEvents, speedViolations] = await Promise.all([
        prisma.stability_events.findMany({
            where: { session_id: sessionId },
            select: { severity: true },
        }),
        prisma.speedViolation.findMany({
            where: { sessionId },
            select: { timestamp: true, excess: true },
            orderBy: { timestamp: 'asc' },
        }),
    ]);

    const stabilityFaltas = { leve: 0, moderada: 0, grave: 0 };
    for (const e of stabilityEvents) {
        const s = normalizeStabilitySeverity(e.severity);
        if (s === 'LEVE') stabilityFaltas.leve++;
        else if (s === 'MODERADA') stabilityFaltas.moderada++;
        else stabilityFaltas.grave++;
    }

    const speedFaltas = { leveSeconds: 0, moderadaSeconds: 0, graveSeconds: 0 };
    const bySeverity: Record<string, Array<{ timestamp: Date; excess: number }>> = {
        LEVE: [],
        MODERADA: [],
        GRAVE: [],
    };
    for (const v of speedViolations) {
        const s = severityFromExcess(v.excess);
        bySeverity[s].push({ timestamp: v.timestamp, excess: v.excess });
    }

    for (const sev of ['LEVE', 'MODERADA', 'GRAVE'] as const) {
        const arr = bySeverity[sev];
        if (arr.length === 0) continue;
        let totalSeconds = 0;
        let groupStart: Date | null = null;
        let groupEnd: Date | null = null;
        for (const item of arr) {
            const ts = item.timestamp;
            if (!groupStart) {
                groupStart = ts;
                groupEnd = ts;
                continue;
            }
            const gapMs = ts.getTime() - groupEnd!.getTime();
            if (gapMs <= SPEED_VIOLATION_GROUP_WINDOW_MS) {
                groupEnd = ts;
            } else {
                if (groupStart && groupEnd) {
                    totalSeconds += Math.round((groupEnd.getTime() - groupStart.getTime()) / 1000);
                }
                groupStart = ts;
                groupEnd = ts;
            }
        }
        if (groupStart && groupEnd) {
            totalSeconds += Math.round((groupEnd.getTime() - groupStart.getTime()) / 1000);
        }
        speedFaltas[sev === 'LEVE' ? 'leveSeconds' : sev === 'MODERADA' ? 'moderadaSeconds' : 'graveSeconds'] = totalSeconds;
    }

    const suspenso =
        stabilityFaltas.leve > config.maxStabilityLeve ||
        stabilityFaltas.moderada > config.maxStabilityModerada ||
        stabilityFaltas.grave > config.maxStabilityGrave ||
        speedFaltas.leveSeconds > config.maxSpeedLeveSeconds ||
        speedFaltas.moderadaSeconds > config.maxSpeedModeradaSeconds ||
        speedFaltas.graveSeconds > config.maxSpeedGraveSeconds;

    return {
        result: suspenso ? 'SUSPENSO' : 'APTO',
        stabilityFaltas,
        speedFaltas,
        thresholds: config,
    };
}

/**
 * Persiste una nueva versión versionada de las reglas de evaluación
 * a partir de una TrainingExamConfig guardada.
 * Depreca la versión anterior activa para el mismo (org, ruta).
 */
export async function createRuleFromConfig(
    organizationId: string,
    routeId: string | null | undefined,
    config: TrainingExamConfig,
    createdBy: string
): Promise<void> {
    const lastRule = await prisma.trainingEvaluationRule.findFirst({
        where: { organizationId, routeId: routeId ?? null },
        orderBy: { version: 'desc' },
        select: { id: true, version: true },
    });

    const nextVersion = lastRule ? lastRule.version + 1 : 1;
    const now = new Date();

    await prisma.$transaction(async (tx) => {
        if (lastRule) {
            await tx.trainingEvaluationRule.update({
                where: { id: lastRule.id },
                data: { deprecated: true, expiryDate: now },
            });
        }

        await tx.trainingEvaluationRule.create({
            data: {
                organizationId,
                routeId: routeId ?? null,
                version: nextVersion,
                effectiveDate: now,
                maxStabilityLeve: config.maxStabilityLeve,
                maxStabilityModerada: config.maxStabilityModerada,
                maxStabilityGrave: config.maxStabilityGrave,
                maxSpeedLeveSeconds: config.maxSpeedLeveSeconds,
                maxSpeedModeradaSeconds: config.maxSpeedModeradaSeconds,
                maxSpeedGraveSeconds: config.maxSpeedGraveSeconds,
                createdBy,
            },
        });
    });
}

export async function createManualOverride(
    _organizationId: string,
    _sessionId: string,
    trainingSessionId: string,
    actorId: string,
    result: EvaluationResult,
    overrideReason: string
): Promise<{ id: string; result: EvaluationResult; evaluatedAt: Date; overrideReason: string | null }> {
    const now = new Date();
    const evaluation = await prisma.sessionEvaluation.create({
        data: {
            trainingSessionId,
            evaluatedAt: now,
            rulesVersion: 0,
            rulesSnapshot: {},
            inputSnapshot: {},
            result,
            resultDetail: { manual: true, reason: overrideReason },
            evaluatedBy: 'MANUAL_OVERRIDE',
            overriddenBy: actorId,
            overrideReason,
        },
        select: { id: true, result: true, evaluatedAt: true, overrideReason: true },
    });

    auditBusinessEvent({
        actionType: BusinessAction.SESSION_MANUAL_OVERRIDE,
        resourceType: ResourceType.SESSION_EVALUATION,
        resourceId: evaluation.id,
        summary: `Override manual: sesión ${trainingSessionId} marcada como ${result} por ${actorId}`,
        metadata: {
            trainingSessionId,
            result,
            overrideReason,
            actorId,
        },
    });

    return evaluation;
}

/**
 * Evalúa una sesión de training y persiste el resultado en SessionEvaluation.
 * Usado por backfill-evaluations.ts para sesiones legacy sin evaluación.
 */
export async function evaluateAndPersistSession(
    organizationId: string,
    sessionId: string,
    evaluatedBy: EvaluationSource = EvaluationSource.AUTOMATIC
): Promise<{ evaluationId: string; examResult: ExamResult } | null> {
    const examResult = await evaluateSession(organizationId, sessionId);
    if (!examResult) return null;

    const trainingSession = await prisma.trainingSession.findUnique({
        where: { sessionId },
        select: { id: true },
    });
    if (!trainingSession) return null;

    const evaluation = await prisma.sessionEvaluation.create({
        data: {
            trainingSessionId: trainingSession.id,
            evaluatedAt: new Date(),
            rulesVersion: 1,
            rulesSnapshot: examResult.thresholds as object,
            inputSnapshot: {
                stabilityFaltas: examResult.stabilityFaltas,
                speedFaltas: examResult.speedFaltas,
            } as object,
            result: examResult.result as EvaluationResult,
            resultDetail: {
                stabilityFaltas: examResult.stabilityFaltas,
                speedFaltas: examResult.speedFaltas,
                thresholds: examResult.thresholds,
            } as object,
            evaluatedBy,
        },
        select: { id: true },
    });

    return { evaluationId: evaluation.id, examResult };
}
