import { Request, Response } from 'express';
import { ZodError } from 'zod';
import { logger } from '../../utils/logger';
import * as TrainingService from '../../services/TrainingService';
import { startSessionSchema, sessionIdParamSchema, finishSessionSchema } from '../../schemas/training';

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
    } catch (err: any) {
        logger.error('Training getRoutes error', { error: err?.message });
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
    } catch (err: any) {
        if (
            err?.message === 'Ruta no válida' ||
            err?.message === 'Vehículo no válido' ||
            (err?.message && (err.message.includes('vehículo') || err.message.includes('kiosk'))) ||
            err?.message === 'Alumno no válido'
        ) {
            return res.status(400).json({ error: err.message });
        }
        if (err?.message === 'Ya hay una sesión en curso para este vehículo') {
            return res.status(409).json({ error: err.message });
        }
        logger.error('Training startSession error', { error: err?.message });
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
    } catch (err: any) {
        if (err?.message === 'Sesión no encontrada' || err?.message === 'Sesión ya finalizada o invalidada') {
            return res.status(400).json({ error: err.message });
        }
        if (err?.message === 'Apague el vehículo para cerrar sesión') {
            return res.status(409).json({ error: err.message });
        }
        logger.error('Training finishSession error', { error: err?.message });
        res.status(500).json({ error: 'Error al finalizar sesión' });
    }
}
