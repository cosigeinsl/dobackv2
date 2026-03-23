import * as fs from 'fs/promises';
import * as path from 'path';
import { Request, Response } from 'express';
import { config } from '../../config/env';
import { ZodError } from 'zod';
import { logger } from '../../utils/logger';
import { prisma } from '../../lib/prisma';
import * as TrainingService from '../../services/TrainingService';
import * as TrainingPDFService from '../../services/TrainingPDFService';
import * as TrainingExamService from '../../services/TrainingExamService';
import { studentIdParamSchema, sessionIdParamSchema, invalidateSessionSchema, generateSessionPDFSchema } from '../../schemas/training';

export async function getStudents(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) {
            return res.status(401).json({ error: 'No autenticado' });
        }
        const students = await TrainingService.getStudentsList(orgId);
        res.json({ students });
    } catch (err: unknown) {
        logger.error('Training getStudents error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener alumnos' });
    }
}

export async function getStudentDetail(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let id: string;
        try {
            const parsed = studentIdParamSchema.parse({ params: req.params });
            id = parsed.params.id;
        } catch (e) {
            if (e instanceof ZodError) {
                return res.status(400).json({ error: 'id requerido (UUID válido)' });
            }
            throw e;
        }
        const student = await TrainingService.getStudentDetail(orgId, id);
        if (!student) {
            return res.status(404).json({ error: 'Alumno no encontrado' });
        }
        res.json(student);
    } catch (err: unknown) {
        logger.error('Training getStudentDetail error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener detalle del alumno' });
    }
}

export async function getSessionsList(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        const limit = Math.min(parseInt(String(req.query.limit || 50), 10) || 50, 100);
        const excludeSessionId = req.query.excludeSessionId ? String(req.query.excludeSessionId) : undefined;
        const items = await TrainingService.getSessionsForComparator(orgId, limit, excludeSessionId);
        res.json({ items });
    } catch (err: unknown) {
        logger.error('Training getSessionsList error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al listar sesiones' });
    }
}

export async function getSessionSummary(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let id: string;
        try {
            const parsed = sessionIdParamSchema.parse({ params: req.params });
            id = parsed.params.id;
        } catch (e) {
            if (e instanceof ZodError) {
                return res.status(400).json({ error: 'sessionId requerido (UUID válido)' });
            }
            throw e;
        }
        const summary = await TrainingService.getSessionSummary(orgId, id);
        if (!summary) {
            return res.status(404).json({ error: 'Sesión no encontrada' });
        }
        res.json(summary);
    } catch (err: unknown) {
        logger.error('Training getSessionSummary error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener resumen de sesión' });
    }
}

export async function getExamResult(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let id: string;
        try {
            const parsed = sessionIdParamSchema.parse({ params: req.params });
            id = parsed.params.id;
        } catch (e) {
            if (e instanceof ZodError) {
                return res.status(400).json({ error: 'sessionId requerido (UUID válido)' });
            }
            throw e;
        }
        const result = await TrainingExamService.evaluateSession(orgId, id);
        if (!result) {
            return res.status(404).json({ error: 'Sesión no encontrada' });
        }
        res.json(result);
    } catch (err: unknown) {
        logger.error('Training getExamResult error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener resultado de examen' });
    }
}

export async function generateSessionPDF(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const actorId = req.trainingUser?.id;
        if (!orgId || !actorId) return res.status(401).json({ error: 'No autenticado' });
        let id: string;
        let format: 'pdf' | 'word' = 'pdf';
        try {
            const parsed = generateSessionPDFSchema.parse({ params: req.params, body: req.body ?? {} });
            id = parsed.params.id;
            format = parsed.body?.format ?? 'pdf';
        } catch (e) {
            if (e instanceof ZodError) {
                return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            }
            throw e;
        }
        const result = await TrainingPDFService.generateSessionReport(id, orgId, format);
        const downloadUrl = `/api/training/instructor/sessions/${id}/pdf/download?fileName=${encodeURIComponent(result.fileName)}`;
        await prisma.trainingAuditLog.create({
            data: {

                action: 'PDF_GENERATED',
                actorTrainingUserId: actorId,
                sessionId: id,
                metadata: { fileName: result.fileName, size: result.size } as object,
                organizationId: orgId,
            },
        });
        res.json({ success: true, downloadUrl, fileName: result.fileName, size: result.size });
    } catch (err: unknown) {
        if ((err as Error)?.message?.includes('no encontrada') || (err as Error)?.message?.includes('no válida')) {
            return res.status(404).json({ error: (err as Error)?.message ?? 'No encontrada' });
        }
        logger.error('Training generateSessionPDF error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al generar PDF' });
    }
}

export async function downloadSessionPDF(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const { id } = req.params;
        const fileName = req.query.fileName as string;
        if (!orgId || !id || !fileName || fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) {
            return res.status(400).json({ error: 'Parámetros inválidos' });
        }
        const session = await prisma.session.findFirst({
            where: { id, type: 'TRAINING', organizationId: orgId },
        });
        if (!session) {
            return res.status(404).json({ error: 'Sesión no encontrada' });
        }
        const reportsDir = config.reports.dir;
        const filePath = path.join(reportsDir, fileName);
        const resolvedPath = path.resolve(filePath);
        const resolvedDir = path.resolve(reportsDir);
        if (!resolvedPath.startsWith(resolvedDir)) {
            return res.status(403).json({ error: 'Acceso denegado' });
        }
        await fs.access(resolvedPath);
        res.download(resolvedPath, fileName, (err) => {
            if (err) {
                logger.error('Training PDF download error', { error: err, fileName });
                if (!res.headersSent) res.status(500).json({ error: 'Error descargando archivo' });
            }
        });
    } catch (err: unknown) {
        const errWithCode = err as { code?: string };
        if (errWithCode?.code === 'ENOENT') {
            return res.status(404).json({ error: 'Archivo no encontrado' });
        }
        logger.error('Training downloadSessionPDF error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al descargar PDF' });
    }
}

export async function invalidateSession(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const actorId = req.trainingUser?.id;
        const actorRole = req.trainingUser?.role;
        if (!orgId || !actorId) return res.status(401).json({ error: 'No autenticado' });
        let id: string;
        let reason: string;
        try {
            const parsed = invalidateSessionSchema.parse({ params: req.params, body: req.body });
            id = parsed.params.id;
            reason = parsed.body.reason;
        } catch (e) {
            if (e instanceof ZodError) {
                return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            }
            throw e;
        }
        const session = await prisma.session.findFirst({
            where: { id, type: 'TRAINING', organizationId: orgId },
            select: { trainingStatus: true },
        });
        if (!session) return res.status(404).json({ error: 'Sesión no encontrada' });
        if (session.trainingStatus === 'INVALIDATED') {
            return res.status(400).json({ error: 'Sesión ya invalidada' });
        }
        if (session.trainingStatus === 'PROCESSED' && actorRole !== 'ADMIN_TRAINING') {
            return res.status(403).json({ error: 'Solo ADMIN_TRAINING puede invalidar sesiones procesadas' });
        }
        const r = await prisma.session.updateMany({
            where: {
                id,
                type: 'TRAINING',
                organizationId: orgId,
                trainingStatus: { not: 'INVALIDATED' },
            },
            data: {
                trainingStatus: 'INVALIDATED',
                trainingInvalidatedAt: new Date(),
                trainingInvalidatedById: actorId,
                trainingInvalidationReason: reason,
                updatedAt: new Date(),
            },
        });
        if (r.count === 0) {
            return res.status(404).json({ error: 'Sesión no encontrada o ya invalidada' });
        }
        await prisma.trainingAuditLog.create({
            data: {

                action: 'SESSION_INVALIDATED',
                actorTrainingUserId: actorId,
                sessionId: id,
                metadata: { reason: reason.trim() } as object,
                organizationId: orgId,
            },
        });
        res.json({ success: true });
    } catch (err: unknown) {
        logger.error('Training invalidateSession error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al invalidar sesión' });
    }
}
