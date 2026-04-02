/**
 * AuditTrailController — Endpoint para reconstruir la historia completa de una sesión.
 *
 * GET /api/training/instructor/sessions/:id/audit-trail
 *
 * Retorna la cadena completa: raw data → events → evaluations → overrides → audit log
 * Todo en un solo response para que un auditor pueda seguir el flujo E2E.
 */
import { Request, Response } from 'express';
import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';

const logger = createLogger('AuditTrailController');

export async function getSessionAuditTrail(req: Request, res: Response) {
    try {
        const orgId = (req as any).trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });

        const sessionId = req.params.id;
        if (!sessionId) return res.status(400).json({ error: 'sessionId requerido' });

        // 1. Session base info
        const session = await prisma.session.findFirst({
            where: { id: sessionId, organizationId: orgId },
            select: {
                id: true,
                startTime: true,
                endTime: true,
                vehicleId: true,
                type: true,
                trainingRouteId: true,
            },
        });

        if (!session) {
            return res.status(404).json({ error: 'Sesión no encontrada' });
        }

        // 2. Raw data summary (counts, not full data)
        const [gpsCount, stabilityCount, rotativoCount] = await Promise.all([
            prisma.gpsMeasurement.count({ where: { sessionId } }),
            prisma.stabilityMeasurement.count({ where: { sessionId } }),
            prisma.rotativoMeasurement.count({ where: { sessionId } }),
        ]);

        // 3. Current events
        const events = await prisma.stability_events.findMany({
            where: { session_id: sessionId },
            select: { id: true, severity: true, type: true, timestamp: true, lensId: true },
            orderBy: { timestamp: 'asc' },
        });

        const currentLensId = events[0]?.lensId ?? null;
        const currentLens = currentLensId
            ? await prisma.lens.findUnique({
                  where: { id: currentLensId },
                  select: { id: true, version: true, effectiveDate: true, config: true },
              })
            : null;

        // 4. Speed violations
        const violations = await prisma.speedViolation.findMany({
            where: { sessionId },
            select: { id: true, timestamp: true, excess: true, speedLimit: true, actualSpeed: true },
            orderBy: { timestamp: 'asc' },
        });

        // 5. Event snapshots (pre-regeneration archives)
        const eventSnapshots = await prisma.eventSnapshot.findMany({
            where: { sessionId },
            orderBy: { snapshotAt: 'desc' },
        });

        // 6. All evaluations (append-only chain)
        const trainingSession = await prisma.trainingSession.findUnique({
            where: { sessionId },
            select: { id: true, status: true },
        });

        let evaluations: any[] = [];
        if (trainingSession) {
            evaluations = await prisma.sessionEvaluation.findMany({
                where: { trainingSessionId: trainingSession.id },
                orderBy: { createdAt: 'desc' },
                select: {
                    id: true,
                    evaluatedAt: true,
                    evaluatedBy: true,
                    result: true,
                    resultDetail: true,
                    rulesVersion: true,
                    rulesSnapshot: true,
                    inputSnapshot: true,
                    lensSnapshot: true,
                    stabilityEventIds: true,
                    speedViolationIds: true,
                    overriddenBy: true,
                    overrideReason: true,
                    supersededById: true,
                    createdAt: true,
                },
            });
        }

        // 7. Audit log entries for this session
        const auditLog = await prisma.trainingAuditLog.findMany({
            where: { sessionId },
            orderBy: { createdAt: 'asc' },
            select: {
                action: true,
                createdAt: true,
                actorTrainingUserId: true,
                metadata: true,
            },
        });

        // 8. Stale detection — compare latest evaluation eventIds with current events
        const latestEval = evaluations[0];
        let isStale = false;
        let staleReason: string | null = null;
        if (latestEval?.stabilityEventIds?.length > 0) {
            const currentEventIds = new Set(events.map((e) => e.id));
            const evalEventIds = latestEval.stabilityEventIds as string[];
            const missing = evalEventIds.filter((id: string) => !currentEventIds.has(id));
            if (missing.length > 0) {
                isStale = true;
                staleReason = `${missing.length} events from evaluation no longer exist (events were regenerated)`;
            }
        }

        // 9. Event summary by severity
        const eventSummary = {
            grave: events.filter((e) => e.severity?.toUpperCase().includes('GRAVE')).length,
            moderada: events.filter((e) => e.severity?.toUpperCase().includes('MODERAD')).length,
            leve: events.filter(
                (e) =>
                    !e.severity?.toUpperCase().includes('GRAVE') &&
                    !e.severity?.toUpperCase().includes('MODERAD')
            ).length,
            total: events.length,
        };

        res.json({
            session: {
                ...session,
                trainingSessionStatus: trainingSession?.status ?? null,
            },
            rawDataSummary: {
                gpsMeasurements: gpsCount,
                stabilityMeasurements: stabilityCount,
                rotativoMeasurements: rotativoCount,
            },
            currentEvents: {
                ...eventSummary,
                lensUsed: currentLens,
                events: events.map((e) => ({
                    id: e.id,
                    type: e.type,
                    severity: e.severity,
                    timestamp: e.timestamp,
                })),
            },
            speedViolations: {
                total: violations.length,
                violations: violations.map((v) => ({
                    id: v.id,
                    timestamp: v.timestamp,
                    excess: v.excess,
                    speedLimit: v.speedLimit,
                    actualSpeed: v.actualSpeed,
                })),
            },
            eventSnapshots: eventSnapshots.map((s) => ({
                snapshotAt: s.snapshotAt,
                triggerReason: s.triggerReason,
                triggeredBy: s.triggeredBy,
                eventSummary: s.eventSummary,
                lensConfigSnapshot: s.lensConfigSnapshot,
                eventCount: (s.eventIds as string[]).length,
            })),
            evaluations: evaluations.map((ev) => ({
                id: ev.id,
                evaluatedAt: ev.evaluatedAt,
                evaluatedBy: ev.evaluatedBy,
                result: ev.result,
                resultDetail: ev.resultDetail,
                rulesVersion: ev.rulesVersion,
                rulesSnapshot: ev.rulesSnapshot,
                inputSnapshot: ev.inputSnapshot,
                lensSnapshot: ev.lensSnapshot,
                eventIdsCount: (ev.stabilityEventIds as string[])?.length ?? 0,
                violationIdsCount: (ev.speedViolationIds as string[])?.length ?? 0,
                overrideReason: ev.overrideReason,
                supersededById: ev.supersededById,
                createdAt: ev.createdAt,
            })),
            auditLog,
            staleness: {
                isStale,
                staleReason,
                latestEvaluationAt: latestEval?.evaluatedAt ?? null,
            },
        });
    } catch (err: unknown) {
        logger.error('Audit trail error', { error: err instanceof Error ? err.message : String(err) });
        res.status(500).json({ error: 'Error al obtener audit trail' });
    }
}
