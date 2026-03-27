/**
 * TrainingService — Lógica de negocio del módulo Training
 * Rutas, sesiones, métricas (stability + speed)
 */
import { config } from '../config/env';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { VehicleStateTracker } from './VehicleStateTracker';
// evaluateSession removed — getStudentsList now reads SessionEvaluation directly (no N+1)

/** Check if vehicle is considered active (engine ON) based on lastSeenAt */
export async function checkVehicleActive(vehicleId: string): Promise<{ isActive: boolean; lastSeenAt: Date | null }> {
    if (!vehicleId) return { isActive: false, lastSeenAt: null };
    const state = await VehicleStateTracker.getState(vehicleId, { forceReload: true });
    const lastSeenAt = state.lastSeenAt;
    if (!lastSeenAt) return { isActive: false, lastSeenAt: null };
    const thresholdMs = config.training.engineActiveMinutes * 60 * 1000;
    const isActive = Date.now() - lastSeenAt.getTime() <= thresholdMs;
    return { isActive, lastSeenAt };
}

/** Canary check: sesión ya tiene datos del dispositivo */
export async function hasMetrics(sessionId: string): Promise<boolean> {
    const [stability, speed, gps] = await Promise.all([
        prisma.stability_events.count({ where: { session_id: sessionId } }),
        prisma.speedViolation.count({ where: { sessionId } }),
        prisma.gpsMeasurement.count({ where: { sessionId } }),
    ]);
    return stability > 0 || speed > 0 || gps > 0;
}

/** Batch canary: Map<sessionId, hasMetrics> para evitar N+1 */
export async function hasMetricsBatch(sessionIds: string[]): Promise<Map<string, boolean>> {
    if (sessionIds.length === 0) return new Map();
    const [stabilityRows, speedRows, gpsRows] = await Promise.all([
        prisma.stability_events.groupBy({
            by: ['session_id'],
            where: { session_id: { in: sessionIds } },
            _count: { id: true },
        }),
        prisma.speedViolation.groupBy({
            by: ['sessionId'],
            where: { sessionId: { in: sessionIds } },
            _count: { id: true },
        }),
        prisma.gpsMeasurement.groupBy({
            by: ['sessionId'],
            where: { sessionId: { in: sessionIds } },
            _count: { id: true },
        }),
    ]);
    const stabilitySet = new Set(stabilityRows.filter((r) => r._count.id > 0).map((r) => r.session_id));
    const speedSet = new Set(speedRows.filter((r) => r._count.id > 0).map((r) => r.sessionId));
    const gpsSet = new Set(gpsRows.filter((r) => r._count.id > 0).map((r) => r.sessionId));
    const result = new Map<string, boolean>();
    for (const id of sessionIds) {
        result.set(id, stabilitySet.has(id) || speedSet.has(id) || gpsSet.has(id));
    }
    return result;
}

/** Estabilidad por severidad para una sesión */
export async function getStabilityBySeverity(sessionId: string) {
    const rows = await prisma.stability_events.groupBy({
        by: ['severity'],
        where: { session_id: sessionId },
        _count: { id: true },
    });
    return rows.reduce(
        (acc, r) => {
            acc[r.severity ?? 'LEVE'] = r._count.id;
            return acc;
        },
        {} as Record<string, number>
    );
}

/** Ventana temporal (segundos) para agrupar violaciones consecutivas en un mismo episodio */
const SPEED_VIOLATION_GROUP_WINDOW_S = 30;

/** Speed: count + duración real (agrupa violaciones consecutivas en ventana ~30s) */
export async function getSpeedSummary(sessionId: string) {
    const violations = await prisma.speedViolation.findMany({
        where: { sessionId },
        select: { timestamp: true, excess: true },
        orderBy: { timestamp: 'asc' },
    });
    const count = violations.length;
    if (count === 0) {
        return { speedViolationCount: 0, speedOverLimitSecondsApprox: 0, speedIsApprox: false };
    }

    // Agrupar violaciones consecutivas (gap <= SPEED_VIOLATION_GROUP_WINDOW_S)
    let totalSeconds = 0;
    let groupStart: Date | null = null;
    let groupEnd: Date | null = null;

    for (const v of violations) {
        const ts = v.timestamp;
        if (!groupStart) {
            groupStart = ts;
            groupEnd = ts;
            continue;
        }
        const gapMs = ts.getTime() - groupEnd!.getTime();
        if (gapMs <= SPEED_VIOLATION_GROUP_WINDOW_S * 1000) {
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

    return {
        speedViolationCount: count,
        speedOverLimitSecondsApprox: totalSeconds,
        speedIsApprox: false,
    };
}

export async function getRoutesForStudent(organizationId: string, studentId: string) {
    const routes = await prisma.trainingRoute.findMany({
        where: { organizationId, active: true },
        orderBy: { order: 'asc' },
        select: { id: true, code: true, name: true, order: true, routeUrl: true },
    });

    const sessions = await prisma.session.findMany({
        where: {
            type: 'TRAINING',
            trainingStudentId: studentId,
            trainingRouteId: { not: null },
            organizationId,
        },
        select: {
            id: true,
            trainingRouteId: true,
            trainingStatus: true,
            trainingSession: {
                select: {
                    evaluations: {
                        orderBy: { createdAt: 'desc' },
                        take: 1,
                        select: { result: true },
                    },
                },
            },
        },
        orderBy: { startTime: 'desc' },
    });

    // Prioridad de estado por ruta (sesiones vienen ordenadas por startTime DESC — la más reciente primero):
    // RUNNING > FINISHED > ERROR > PROCESSED > INVALIDATED > PENDING
    // Una sesión activa (RUNNING) siempre tiene prioridad visual sobre una PROCESSED más antigua.
    const STATUS_PRIORITY: Record<string, number> = {
        RUNNING: 6,
        FINISHED: 5,
        ERROR: 4,
        PROCESSED: 3,
        INVALIDATED: 2,
        UNASSIGNED: 1,
    };
    const byRoute = new Map<string, { status: string | null; sessionId: string; evaluationResult: string | null }>();
    for (const s of sessions) {
        if (s.trainingRouteId) {
            const current = byRoute.get(s.trainingRouteId);
            const evaluationResult = s.trainingSession?.evaluations?.[0]?.result ?? null;
            const incomingPriority = STATUS_PRIORITY[s.trainingStatus ?? ''] ?? 0;
            const currentPriority = current ? (STATUS_PRIORITY[current.status ?? ''] ?? 0) : -1;
            if (!current || incomingPriority > currentPriority) {
                byRoute.set(s.trainingRouteId, { status: s.trainingStatus, sessionId: s.id, evaluationResult });
            }
        }
    }

    return routes.map((r) => {
        const info = byRoute.get(r.id);
        return {
            id: r.id,
            code: r.code,
            name: r.name,
            order: r.order,
            routeUrl: r.routeUrl,
            trainingStatus: info?.status ?? null,
            sessionId: info?.sessionId,
            evaluationResult: info?.evaluationResult ?? null,
        };
    });
}

export async function startSession(
    organizationId: string,
    studentId: string,
    routeId: string,
    options?: { kioskVehicleId?: string; kioskCode?: string }
): Promise<{ session: object; reused: boolean }> {
    return prisma.$transaction(
        async (tx) => {
            const existingRunning = await tx.session.findFirst({
                where: {
                    trainingStudentId: studentId,
                    trainingStatus: 'RUNNING',
                    organizationId,
                },
            });

            if (existingRunning) {
                return {
                    session: {
                        id: existingRunning.id,
                        trainingRouteId: existingRunning.trainingRouteId,
                        trainingStatus: existingRunning.trainingStatus,
                        startTime: existingRunning.startTime,
                    },
                    reused: true,
                };
            }

            const route = await tx.trainingRoute.findFirst({
                where: { id: routeId, organizationId, active: true },
                select: { id: true, code: true, vehicleId: true },
            });
            if (!route) {
                throw new Error('Ruta no válida');
            }

            const student = await tx.trainingUser.findFirst({
                where: { id: studentId, organizationId, role: 'ALUMNO' },
                select: { defaultVehicleId: true },
            });

            let resolvedVehicleId: string | null = null;
            if (options?.kioskCode?.trim()) {
                const kiosk = await tx.trainingKiosk.findFirst({
                    where: { kioskCode: options.kioskCode.trim(), organizationId, active: true },
                    select: { vehicleId: true },
                });
                if (kiosk) resolvedVehicleId = kiosk.vehicleId;
            }
            if (!resolvedVehicleId) {
                resolvedVehicleId = options?.kioskVehicleId ?? student?.defaultVehicleId ?? route.vehicleId ?? null;
            }
            if (!resolvedVehicleId) {
                throw new Error(
                    'No hay vehículo. El alumno debe iniciar sesión desde el kiosk (tablet) del vehículo para que se asocie automáticamente. O asigne vehículo por defecto al alumno.'
                );
            }

            const vehicle = await tx.vehicle.findFirst({
                where: { id: resolvedVehicleId, organizationId },
            });
            if (!vehicle) {
                throw new Error('Vehículo no válido');
            }

            const vehicleRunning = await tx.session.findFirst({
                where: {
                    vehicleId: vehicle.id,
                    type: 'TRAINING',
                    trainingStatus: 'RUNNING',
                    organizationId,
                },
            });
            if (vehicleRunning) {
                throw new Error('Ya hay una sesión en curso para este vehículo');
            }

            const adminUser = await tx.user.findFirst({
                where: { organizationId, role: 'ADMIN' },
                select: { id: true },
            });
            if (!adminUser) {
                throw new Error('No hay usuario ADMIN en la organización');
            }

            const now = new Date();
            const session = await tx.session.create({
                data: {
                    vehicleId: vehicle.id,
                    userId: adminUser.id,
                    organizationId,
                    startTime: now,
                    endTime: null,
                    sessionNumber: 1,
                    sequence: 1,
                    source: 'TRAINING_START',
                    status: 'ACTIVE',
                    type: 'TRAINING',
                    trainingRouteId: route.id,
                    trainingStudentId: studentId,
                    trainingStatus: 'RUNNING',
                    trainingKioskCode: options?.kioskCode ?? null,
                    updatedAt: now,
                },
            });

            await tx.trainingAuditLog.create({
                data: {

                    action: 'SESSION_START',
                    actorTrainingUserId: studentId,
                    sessionId: session.id,
                    metadata: { routeId, routeCode: route.code, vehicleId: vehicle.id } as object,
                    organizationId,
                },
            });

            return {
                session: {
                    id: session.id,
                    trainingRouteId: session.trainingRouteId,
                    trainingStatus: session.trainingStatus,
                    startTime: session.startTime,
                },
                reused: false,
            };
        },
        { isolationLevel: 'Serializable' }
    );
}

export async function finishSession(
    organizationId: string,
    studentId: string,
    sessionId: string,
    options?: { forceFinish?: boolean }
): Promise<{ session: object }> {
    const session = await prisma.session.findFirst({
        where: {
            id: sessionId,
            type: 'TRAINING',
            trainingStudentId: studentId,
            trainingRouteId: { not: null },
            organizationId,
        },
        select: { id: true, vehicleId: true, trainingStatus: true },
    });

    if (!session) {
        throw new Error('Sesión no encontrada');
    }

    if (session.trainingStatus === 'INVALIDATED' || session.trainingStatus === 'PROCESSED') {
        throw new Error('Sesión ya finalizada o invalidada');
    }

    const skipVehicleCheck = !!options?.forceFinish;
    if (!skipVehicleCheck && session.vehicleId) {
        const { isActive } = await checkVehicleActive(session.vehicleId);
        if (isActive) {
            throw new Error('Apague el vehículo para cerrar sesión');
        }
    }

    if (session.trainingStatus === 'RUNNING') {
        await prisma.session.updateMany({
            where: {
                id: sessionId,
                type: 'TRAINING',
                trainingRouteId: { not: null },
                trainingStatus: 'RUNNING',
            },
            data: { trainingStatus: 'FINISHED', endTime: new Date(), updatedAt: new Date() },
        });
    }

    await prisma.trainingAuditLog.create({
        data: {
            action: 'SESSION_FINISH',
            actorTrainingUserId: studentId,
            sessionId,
            metadata: {} as object,
            organizationId,
        },
    });

    const updated = await prisma.session.findUnique({
        where: { id: sessionId },
        select: {
            id: true,
            trainingRouteId: true,
            trainingStatus: true,
            startTime: true,
            endTime: true,
        },
    });

    return { session: updated ?? session };
}

export async function getStudentsList(organizationId: string) {
    const users = await prisma.trainingUser.findMany({
        where: { organizationId, role: 'ALUMNO', active: true },
        select: {
            id: true,
            identifier: true,
            displayName: true,
        },
        orderBy: { identifier: 'asc' },
    });

    const sessionCounts = await prisma.session.groupBy({
        by: ['trainingStudentId'],
        where: {
            type: 'TRAINING',
            trainingStudentId: { not: null },
            organizationId,
        },
        _count: { id: true },
    });

    const [runningSessions, completedSessions, errorSessions, lastActivityRows] = await Promise.all([
        prisma.session.findMany({
            where: {
                type: 'TRAINING',
                trainingStudentId: { not: null },
                trainingStatus: 'RUNNING',
                organizationId,
            },
            select: { trainingStudentId: true },
        }),
        prisma.session.groupBy({
            by: ['trainingStudentId'],
            where: {
                type: 'TRAINING',
                trainingStudentId: { not: null },
                trainingStatus: 'PROCESSED',
                organizationId,
            },
            _count: { id: true },
        }),
        prisma.session.groupBy({
            by: ['trainingStudentId'],
            where: {
                type: 'TRAINING',
                trainingStudentId: { not: null },
                trainingStatus: { in: ['ERROR', 'INVALIDATED'] },
                organizationId,
            },
            _count: { id: true },
        }),
        prisma.session.groupBy({
            by: ['trainingStudentId'],
            where: {
                type: 'TRAINING',
                trainingStudentId: { not: null },
                organizationId,
            },
            _max: { startTime: true },
        }),
    ]);

    const lastActivityByStudent = new Map(
        lastActivityRows
            .filter((r) => r.trainingStudentId && r._max.startTime)
            .map((r) => [r.trainingStudentId!, r._max.startTime!])
    );

    const runningByStudent = new Map<string, number>();
    for (const s of runningSessions) {
        if (s.trainingStudentId) {
            runningByStudent.set(s.trainingStudentId, (runningByStudent.get(s.trainingStudentId) ?? 0) + 1);
        }
    }
    const completedByStudent = new Map(completedSessions.map((s) => [s.trainingStudentId!, s._count.id]));
    const errorByStudent = new Map(errorSessions.map((s) => [s.trainingStudentId!, s._count.id]));

    const countMap = new Map(sessionCounts.map((s) => [s.trainingStudentId!, s._count.id]));

    // Contar APTO/SUSPENSO usando SessionEvaluation persistidas (1 query, evita N+1).
    // Para sesiones PROCESSED que no tienen evaluación persistida (legado), se ignoran en el conteo
    // ya que el instructor puede ver el detalle en la vista de alumno.
    const aptoByStudent = new Map<string, number>();
    const suspensoByStudent = new Map<string, number>();
    const processedSessions = await prisma.session.findMany({
        where: {
            type: 'TRAINING',
            trainingStudentId: { not: null },
            trainingStatus: 'PROCESSED',
            organizationId,
        },
        select: {
            trainingStudentId: true,
            trainingSession: {
                select: {
                    evaluations: {
                        orderBy: { createdAt: 'desc' },
                        take: 1,
                        select: { result: true },
                    },
                },
            },
        },
    });
    for (const s of processedSessions) {
        const sid = s.trainingStudentId!;
        const result = s.trainingSession?.evaluations?.[0]?.result ?? null;
        if (result === 'APTO') {
            aptoByStudent.set(sid, (aptoByStudent.get(sid) ?? 0) + 1);
        } else if (result === 'SUSPENSO') {
            suspensoByStudent.set(sid, (suspensoByStudent.get(sid) ?? 0) + 1);
        }
    }

    if (users.length === 0) {
        logger.info('Training getStudentsList: sin alumnos para org', { organizationId });
    }

    return users.map((u) => ({
        id: u.id,
        identifier: u.identifier,
        displayName: u.displayName,
        sessionCount: countMap.get(u.id) ?? 0,
        runningCount: runningByStudent.get(u.id) ?? 0,
        completedCount: completedByStudent.get(u.id) ?? 0,
        errorCount: errorByStudent.get(u.id) ?? 0,
        aptoCount: aptoByStudent.get(u.id) ?? 0,
        suspensoCount: suspensoByStudent.get(u.id) ?? 0,
        lastActivityAt: lastActivityByStudent.get(u.id)?.toISOString() ?? null,
    }));
}

export async function getStudentDetail(organizationId: string, studentId: string) {
    const user = await prisma.trainingUser.findFirst({
        where: { id: studentId, organizationId, role: 'ALUMNO' },
        select: { id: true, identifier: true, displayName: true },
    });
    if (!user) return null;

    const sessions = await prisma.session.findMany({
        where: {
            type: 'TRAINING',
            trainingStudentId: studentId,
            trainingRouteId: { not: null },
            organizationId,
        },
        include: {
            trainingRoute: { select: { code: true, name: true } },
        },
        orderBy: { startTime: 'desc' },
    });

    const sessionIds = sessions.map((s) => s.id);
    const hasMetricsMap = await hasMetricsBatch(sessionIds);

    return {
        ...user,
        sessions: sessions.map((s) => ({
            id: s.id,
            trainingRouteId: s.trainingRouteId,
            trainingRouteCode: s.trainingRoute?.code,
            trainingRouteName: s.trainingRoute?.name,
            trainingStatus: s.trainingStatus,
            startTime: s.startTime,
            endTime: s.endTime,
            hasMetrics: hasMetricsMap.get(s.id) ?? false,
            matcheddistance: s.matcheddistance ?? undefined,
        })),
    };
}

export async function getSessionSummary(organizationId: string, sessionId: string) {
    const session = await prisma.session.findFirst({
        where: {
            id: sessionId,
            type: 'TRAINING',
            organizationId,
        },
        include: {
            trainingRoute: { select: { code: true, name: true } },
            trainingStudent: { select: { identifier: true, displayName: true } },
        },
    });

    if (!session) return null;

    const [stabilityBySeverity, speedSummary, metricsExist] = await Promise.all([
        getStabilityBySeverity(sessionId),
        getSpeedSummary(sessionId),
        hasMetrics(sessionId),
    ]);

    const stabilityEventsCount = stabilityBySeverity
        ? Object.values(stabilityBySeverity).reduce((a, b) => a + b, 0)
        : 0;
    const durationSeconds =
        session.startTime && session.endTime
            ? Math.round((session.endTime.getTime() - session.startTime.getTime()) / 1000)
            : null;

    return {
        sessionId: session.id,
        trainingRouteCode: session.trainingRoute?.code,
        trainingRouteName: session.trainingRoute?.name,
        trainingStatus: session.trainingStatus,
        studentIdentifier: session.trainingStudent?.identifier,
        studentDisplayName: session.trainingStudent?.displayName,
        startTime: session.startTime,
        endTime: session.endTime,
        durationSeconds,
        stabilityBySeverity,
        stabilityEventsCount,
        ...speedSummary,
        matcheddistance: session.matcheddistance ?? undefined,
        hasMetrics: metricsExist,
    };
}

export async function getSessionsForComparator(organizationId: string, limit = 50, excludeSessionId?: string) {
    const where: object = {
        type: 'TRAINING',
        organizationId,
        trainingRouteId: { not: null },
    };
    if (excludeSessionId) {
        (where as { id?: object }).id = { not: excludeSessionId };
    }
    const sessions = await prisma.session.findMany({
        where,
        orderBy: { startTime: 'desc' },
        take: limit,
        include: {
            trainingRoute: { select: { code: true, name: true } },
            trainingStudent: { select: { identifier: true, displayName: true } },
        },
    });
    return sessions.map((s) => ({
        id: s.id,
        trainingRouteCode: s.trainingRoute?.code,
        trainingRouteName: s.trainingRoute?.name,
        trainingStatus: s.trainingStatus,
        studentIdentifier: s.trainingStudent?.identifier,
        studentDisplayName: s.trainingStudent?.displayName,
        startTime: s.startTime,
        endTime: s.endTime,
    }));
}

export async function getVehiclesForOrg(organizationId: string) {
    return prisma.vehicle.findMany({
        where: { organizationId, status: 'ACTIVE' },
        select: { id: true, identifier: true, name: true },
        orderBy: { identifier: 'asc' },
    });
}
