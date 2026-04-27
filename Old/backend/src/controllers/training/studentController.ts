import { Request, Response } from 'express';
import { ZodError } from 'zod';
import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import * as TrainingService from '../../services/TrainingService';
import { startSessionSchema, finishSessionSchema } from '../../schemas/training';

export async function getRoutes(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const studentId = req.trainingUser?.id;
        if (!orgId || !studentId) {
            return res.status(401).json({ error: 'No autenticado' });
        }
        const routes = await TrainingService.getRoutesForStudent(orgId, studentId);
        if (routes.length === 0) {
            logger.info('Training getRoutes: sin rutas para org', { organizationId: orgId, studentId });
        }
        res.json({ routes });
    } catch (err: unknown) {
        logger.error('Training getRoutes error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener rutas' });
    }
}

export async function startSession(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const studentId = req.trainingUser?.id;
        if (!orgId || !studentId) {
            return res.status(401).json({ error: 'No autenticado' });
        }
        let routeId: string;
        let kioskVehicleId: string | undefined;
        let kioskCode: string | undefined;
        try {
            const parsed = startSessionSchema.parse({ body: req.body });
            routeId = parsed.body.routeId;
            kioskVehicleId = parsed.body.kioskVehicleId;
            kioskCode = parsed.body.kioskCode;
        } catch (e) {
            if (e instanceof ZodError) {
                const msg = e.errors.map((err) => err.message).join('; ');
                return res.status(400).json({ error: msg || 'routeId requerido (UUID válido)' });
            }
            throw e;
        }
        const result = await TrainingService.startSession(orgId, studentId, routeId, {
            kioskVehicleId,
            kioskCode,
        });
        res.status(result.reused ? 200 : 201).json(result);
    } catch (err: unknown) {
        const msg = (err as Error)?.message;
        if (
            msg === 'Ruta no válida' ||
            msg === 'Vehículo no válido' ||
            (msg && (String(msg).includes('vehículo') || String(msg).includes('kiosk'))) ||
            msg === 'Alumno no válido'
        ) {
            return res.status(400).json({ error: msg ?? 'Error' });
        }
        if (msg === 'Ya hay una sesión en curso para este vehículo') {
            return res.status(409).json({ error: msg });
        }
        logger.error('Training startSession error', { error: msg });
        res.status(500).json({ error: 'Error al iniciar sesión' });
    }
}

export async function finishSession(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const studentId = req.trainingUser?.id;
        if (!orgId || !studentId) {
            return res.status(401).json({ error: 'No autenticado' });
        }
        let id: string;
        let forceFinish = false;
        try {
            const parsed = finishSessionSchema.parse({ params: req.params, body: req.body ?? {} });
            id = parsed.params.id;
            forceFinish = parsed.body?.forceFinish ?? false;
        } catch (e) {
            if (e instanceof ZodError) {
                return res.status(400).json({ error: 'sessionId requerido (UUID válido)' });
            }
            throw e;
        }
        const result = await TrainingService.finishSession(orgId, studentId, id, { forceFinish });
        res.json(result);
    } catch (err: unknown) {
        const msg = (err as Error)?.message;
        if (msg === 'Sesión no encontrada') {
            return res.status(404).json({ error: msg });
        }
        if (msg === 'Sesión ya finalizada o invalidada') {
            return res.status(400).json({ error: msg });
        }
        if (msg === 'Apague el vehículo para cerrar sesión') {
            return res.status(409).json({ error: msg });
        }
        logger.error('Training finishSession error', { error: msg });
        res.status(500).json({ error: 'Error al finalizar sesión' });
    }
}

/**
 * GET /student/sessions
 * Historial de sesiones del alumno autenticado, ordenadas por fecha desc.
 * Incluye resultado de evaluación persistida si existe.
 */
export async function getSessionHistory(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const studentId = req.trainingUser?.id;
        if (!orgId || !studentId) {
            return res.status(401).json({ error: 'No autenticado' });
        }
        const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20));
        const offset = Math.max(0, parseInt(String(req.query.offset || '0'), 10) || 0);

        const [sessions, total] = await Promise.all([
            prisma.session.findMany({
                where: {
                    type: 'TRAINING',
                    trainingStudentId: studentId,
                    trainingRouteId: { not: null },
                    organizationId: orgId,
                },
                orderBy: { startTime: 'desc' },
                skip: offset,
                take: limit,
                select: {
                    id: true,
                    trainingRouteId: true,
                    trainingStatus: true,
                    startTime: true,
                    endTime: true,
                    trainingRoute: { select: { code: true, name: true } },
                    trainingSession: {
                        select: {
                            evaluations: {
                                orderBy: { createdAt: 'desc' },
                                take: 1,
                                select: { result: true, evaluatedAt: true },
                            },
                        },
                    },
                },
            }),
            prisma.session.count({
                where: {
                    type: 'TRAINING',
                    trainingStudentId: studentId,
                    trainingRouteId: { not: null },
                    organizationId: orgId,
                },
            }),
        ]);

        res.json({
            sessions: sessions.map((s) => ({
                id: s.id,
                routeCode: s.trainingRoute?.code,
                routeName: s.trainingRoute?.name,
                trainingStatus: s.trainingStatus,
                startTime: s.startTime,
                endTime: s.endTime,
                evaluationResult: s.trainingSession?.evaluations?.[0]?.result ?? null,
                evaluatedAt: s.trainingSession?.evaluations?.[0]?.evaluatedAt ?? null,
            })),
            total,
            limit,
            offset,
        });
    } catch (err: unknown) {
        logger.error('Training getSessionHistory error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener historial de sesiones' });
    }
}
