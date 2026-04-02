import { Request, Response } from 'express';
import { ZodError, z } from 'zod';
import bcrypt from 'bcrypt';
import { config } from '../../config/env';
import { auditBusinessEvent, BusinessAction, ResourceType } from '../../harness/audit/AuditBusinessService';
import { logger } from '../../utils/logger';
import { prisma } from '../../lib/prisma';
import { UploadPostProcessor } from '../../services/upload/UploadPostProcessor';
import { parseKmzBase64ToGeometry } from '../../utils/kmzParser';
import { TrainingRole } from '@prisma/client';
import { createRuleFromConfig } from '../../services/TrainingExamService';
import {
    assignSessionSchema,
    createRfidSchema,
    createKioskSchema,
    updateKioskSchema,
    repairKioskSchema,
    createRouteSchema,
    updateRouteSchema,
    updateUserVehicleSchema,
    upsertExamConfigSchema,
    createTrainingUserSchema,
    updateTrainingUserSchema,
} from '../../schemas/training';

/**
 * POST /api/training/admin/sessions/:id/reprocess
 * ADMIN_TRAINING only. Reprocesa sesión en estado ERROR o FINISHED atascada.
 */
export async function reprocessSession(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const actorId = req.trainingUser?.id;
        if (!orgId || !actorId) {
            return res.status(401).json({ error: 'No autenticado' });
        }
        let id: string;
        try {
            const parsed = z.object({ params: z.object({ id: z.string().uuid('sessionId debe ser UUID válido') }) }).parse({ params: req.params });
            id = parsed.params.id;
        } catch (e) {
            if (e instanceof ZodError) return res.status(400).json({ error: 'sessionId requerido (UUID válido)' });
            throw e;
        }

        const session = await prisma.session.findFirst({
            where: {
                id,
                type: 'TRAINING',
                trainingRouteId: { not: null },
                organizationId: orgId,
            },
        });

        if (!session) {
            return res.status(404).json({ error: 'Sesión no encontrada' });
        }

        if (session.trainingStatus === 'INVALIDATED' || session.trainingStatus === 'PROCESSED') {
            return res.status(400).json({ error: 'Sesión no puede reprocesarse (INVALIDATED o PROCESSED)' });
        }

        if (session.trainingStatus !== 'ERROR' && session.trainingStatus !== 'FINISHED') {
            return res.status(400).json({ error: 'Solo se puede reprocesar sesiones en ERROR o FINISHED' });
        }

        try {
            // Registrar la intención PRIMERO, antes del procesamiento.
            await prisma.trainingAuditLog.create({
                data: {
                    action: 'REPROCESS_REQUESTED',
                    actorTrainingUserId: actorId,
                    sessionId: id,
                    metadata: { previousStatus: session.trainingStatus } as object,
                    organizationId: orgId,
                },
            });
            await UploadPostProcessor.process([id]);
            let speedWarning: string | undefined;
            try {
                const { processSessionsWithAdvancedViolations } = await import('../../services/SpeedViolationPostProcessor');
                await processSessionsWithAdvancedViolations([id]);
            } catch (speedErr) {
                logger.warn('SpeedViolationPostProcessor failed during reprocess', { sessionId: id, error: speedErr });
                // Continuar — el reproceso principal fue exitoso
                speedWarning = 'Las violaciones de velocidad no se actualizaron correctamente';
            }
            const updated = await prisma.session.findUnique({
                where: { id },
                select: { trainingStatus: true },
            });
            if (session.trainingStatus === 'FINISHED') {
                const r = await prisma.session.updateMany({
                    where: {
                        id,
                        type: 'TRAINING',
                        trainingRouteId: { not: null },
                        trainingStatus: 'FINISHED',
                    },
                    data: { trainingStatus: 'PROCESSED' },
                });
                if (r.count === 1) {
                    await prisma.trainingAuditLog.create({
                        data: {
                            action: 'SESSION_PROCESSED',
                            actorTrainingUserId: actorId,
                            sessionId: id,
                            metadata: { reason: 'reprocess_ok' } as object,
                            organizationId: orgId,
                        },
                    });

                    auditBusinessEvent({
                        actionType: BusinessAction.SESSION_REPROCESSED,
                        resourceType: ResourceType.SESSION,
                        resourceId: id,
                        summary: `Sesión ${id} reprocesada por admin (FINISHED → PROCESSED)`,
                        metadata: {
                            actorId,
                            previousStatus: 'FINISHED',
                            newStatus: 'PROCESSED',
                        },
                    });
                }
            }
            const responsePayload: Record<string, unknown> = {
                success: true,
                trainingStatus: updated?.trainingStatus ?? session.trainingStatus,
            };
            if (speedWarning) responsePayload.warning = speedWarning;
            res.json(responsePayload);
        } catch (err: unknown) {
            logger.error('Training reprocess error', { sessionId: id, error: (err as Error)?.message });
            await prisma.session.updateMany({
                where: {
                    id,
                    type: 'TRAINING',
                    trainingRouteId: { not: null },
                    trainingStatus: { in: ['RUNNING', 'FINISHED', 'ERROR'] },
                },
                data: { trainingStatus: 'ERROR' },
            });
            await prisma.trainingAuditLog.create({
                data: {

                    action: 'REPROCESS_FAILED',
                    actorTrainingUserId: actorId,
                    sessionId: id,
                    metadata: { error: (err as Error)?.message, failed: true } as object,
                    organizationId: orgId,
                },
            });
            res.status(500).json({ error: (err as Error)?.message || 'Error al reprocesar' });
        }
    } catch (err: unknown) {
        logger.error('Training reprocessSession error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error interno' });
    }
}

/**
 * POST /api/training/admin/sessions/:id/validate
 * ADMIN_TRAINING only. Revierte una sesión invalidada (trainingStatus INVALIDATED → PROCESSED o FINISHED).
 */
export async function validateSession(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const actorId = req.trainingUser?.id;
        if (!orgId || !actorId) {
            return res.status(401).json({ error: 'No autenticado' });
        }
        let id: string;
        try {
            const parsed = z.object({ params: z.object({ id: z.string().uuid('sessionId debe ser UUID válido') }) }).parse({ params: req.params });
            id = parsed.params.id;
        } catch (e) {
            if (e instanceof ZodError) return res.status(400).json({ error: 'sessionId requerido (UUID válido)' });
            throw e;
        }

        const session = await prisma.session.findFirst({
            where: {
                id,
                type: 'TRAINING',
                trainingRouteId: { not: null },
                organizationId: orgId,
            },
            select: { trainingStatus: true },
        });

        if (!session) {
            return res.status(404).json({ error: 'Sesión no encontrada' });
        }

        if (session.trainingStatus !== 'INVALIDATED') {
            return res.status(400).json({ error: 'Solo se puede validar sesiones en estado INVALIDATED' });
        }

        const hasProcessedData = await prisma.stabilityMeasurement.count({
            where: { sessionId: id },
        }).then((c) => c > 0);

        const newStatus = hasProcessedData ? 'PROCESSED' : 'FINISHED';

        await prisma.session.updateMany({
            where: {
                id,
                type: 'TRAINING',
                trainingRouteId: { not: null },
                trainingStatus: 'INVALIDATED',
            },
            data: {
                trainingStatus: newStatus,
                trainingInvalidatedAt: null,
                trainingInvalidatedById: null,
                trainingInvalidationReason: null,
            },
        });

        await prisma.trainingAuditLog.create({
            data: {

                action: 'SESSION_VALIDATED',
                actorTrainingUserId: actorId,
                sessionId: id,
                metadata: { previousStatus: 'INVALIDATED', newStatus } as object,
                organizationId: orgId,
            },
        });

        res.json({ success: true, trainingStatus: newStatus });
    } catch (err: unknown) {
        logger.error('Training validateSession error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error interno' });
    }
}

/**
 * GET /api/training/admin/audit-log
 * ADMIN_TRAINING only. Lista el audit log con paginación.
 */
export async function getAuditLog(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) {
            return res.status(401).json({ error: 'No autenticado' });
        }
        const page = Math.max(1, parseInt(String(req.query.page || '1'), 10));
        const limit = Math.min(100, Math.max(10, parseInt(String(req.query.limit || '50'), 10)));
        const skip = (page - 1) * limit;
        const sessionId = req.query.sessionId as string | undefined;

        const where: Record<string, unknown> = { organizationId: orgId };
        if (sessionId) where.sessionId = sessionId;

        const [items, total] = await Promise.all([
            prisma.trainingAuditLog.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip,
                take: limit,
                include: {
                    Actor: {
                        select: { identifier: true, displayName: true, role: true },
                    },
                },
            }),
            prisma.trainingAuditLog.count({ where }),
        ]);

        res.json({
            items: items.map((a) => ({
                id: a.id,
                action: a.action,
                actorIdentifier: a.Actor?.identifier,
                actorDisplayName: a.Actor?.displayName,
                actorRole: a.Actor?.role,
                sessionId: a.sessionId,
                metadata: a.metadata,
                createdAt: a.createdAt,
            })),
            total,
            page,
            limit,
        });
    } catch (err: unknown) {
        logger.error('Training getAuditLog error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener audit log' });
    }
}

export async function getKiosks(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        const kiosks = await prisma.trainingKiosk.findMany({
            where: { organizationId: orgId },
            orderBy: { kioskCode: 'asc' },
            include: { Vehicle: { select: { id: true, identifier: true, name: true } } },
        });
        res.json({
            kiosks: kiosks.map((k) => ({
                id: k.id,
                kioskCode: k.kioskCode,
                vehicleId: k.vehicleId,
                vehicle: k.Vehicle,
                active: k.active,
                lastSeenAt: k.lastSeenAt,
                createdAt: k.createdAt,
            })),
        });
    } catch (err: unknown) {
        logger.error('Training getKiosks error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener kiosks' });
    }
}

export async function createKiosk(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let kioskCode: string;
        let vehicleId: string;
        try {
            const parsed = createKioskSchema.parse({ body: req.body });
            kioskCode = parsed.body.kioskCode;
            vehicleId = parsed.body.vehicleId;
        } catch (e) {
            if (e instanceof ZodError) return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            throw e;
        }
        const vehicle = await prisma.vehicle.findFirst({
            where: { id: vehicleId, organizationId: orgId, active: true },
        });
        if (!vehicle) return res.status(404).json({ error: 'Vehículo no encontrado o no pertenece a la organización' });
        const kiosk = await prisma.trainingKiosk.create({
            data: {
                kioskCode,
                vehicleId: vehicle.id,
                organizationId: orgId,
                active: true,
            },
            include: { Vehicle: { select: { id: true, identifier: true, name: true } } },
        });
        res.status(201).json({ kiosk });
    } catch (err: unknown) {
        if ((err as { code?: string })?.code === 'P2002') return res.status(400).json({ error: 'Código de kiosk ya existe' });
        logger.error('Training createKiosk error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al crear kiosk' });
    }
}

export async function updateKiosk(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let id: string;
        let active: boolean;
        try {
            const parsed = updateKioskSchema.parse({ params: req.params, body: req.body });
            id = parsed.params.id;
            active = parsed.body.active;
        } catch (e) {
            if (e instanceof ZodError) return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            throw e;
        }
        const r = await prisma.trainingKiosk.updateMany({
            where: { id, organizationId: orgId },
            data: { active },
        });
        if (r.count === 0) return res.status(404).json({ error: 'Kiosk no encontrado' });
        const kiosk = await prisma.trainingKiosk.findFirst({
            where: { id, organizationId: orgId },
            include: { Vehicle: { select: { id: true, identifier: true, name: true } } },
        });
        res.json({ kiosk });
    } catch (err: unknown) {
        logger.error('Training updateKiosk error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al actualizar kiosk' });
    }
}

export async function repairKiosk(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const actorId = req.trainingUser?.id;
        if (!orgId || !actorId) return res.status(400).json({ error: 'No autenticado' });
        let id: string;
        let vehicleId: string;
        let pin: string;
        try {
            const parsed = repairKioskSchema.parse({ params: req.params, body: req.body });
            id = parsed.params.id;
            vehicleId = parsed.body.vehicleId;
            pin = parsed.body.pin;
        } catch (e) {
            if (e instanceof ZodError) return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            throw e;
        }
        const expectedPin = config.training.adminPin;
        if (!expectedPin || expectedPin.trim() === '') {
            return res.status(503).json({ error: 'TRAINING_ADMIN_PIN no configurado' });
        }
        if (!expectedPin.startsWith('$2b$')) {
            logger.error('TRAINING_ADMIN_PIN debe ser un hash bcrypt (ejecutar: node -e "require(\'bcryptjs\').hash(\'tu-pin\',10).then(h => process.stdout.write(h+\'\\n\'))")')
            return res.status(500).json({ error: 'Configuración de PIN inválida' });
        }
        const pinValid = await bcrypt.compare(pin, expectedPin);
        if (!pinValid) {
            logger.warn('Kiosk repair: PIN incorrecto', {
                kioskId: id,
                actorId,
                orgId,
                ip: req.ip,
                endpoint: req.originalUrl,
                timestamp: new Date().toISOString(),
            });
            await prisma.trainingAuditLog.create({
                data: {
                    action: 'KIOSK_REPAIR_FAILED_PIN',
                    actorTrainingUserId: actorId,
                    sessionId: null,
                    metadata: { kioskId: id, ip: req.ip, endpoint: req.originalUrl } as object,
                    organizationId: orgId,
                },
            });
            return res.status(403).json({ error: 'PIN incorrecto' });
        }
        const vehicle = await prisma.vehicle.findFirst({
            where: { id: vehicleId, organizationId: orgId, active: true },
        });
        if (!vehicle) return res.status(404).json({ error: 'Vehículo no encontrado o no pertenece a la organización' });
        const kiosk = await prisma.trainingKiosk.findFirst({
            where: { id, organizationId: orgId },
        });
        if (!kiosk) return res.status(404).json({ error: 'Kiosk no encontrado' });
        const previousVehicleId = kiosk.vehicleId;
        await prisma.trainingKiosk.update({
            where: { id },
            data: { vehicleId: vehicle.id },
        });
        await prisma.trainingAuditLog.create({
            data: {

                action: 'KIOSK_REPAIRED',
                actorTrainingUserId: actorId,
                sessionId: null,
                metadata: { kioskId: id, kioskCode: kiosk.kioskCode, previousVehicleId, newVehicleId: vehicle.id } as object,
                organizationId: orgId,
            },
        });
        res.json({ success: true });
    } catch (err: unknown) {
        logger.error('Training repairKiosk error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al re-pair kiosk' });
    }
}

export async function getVehicles(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        const vehicles = await prisma.vehicle.findMany({
            where: { organizationId: orgId, active: true },
            select: { id: true, identifier: true, name: true },
            orderBy: { identifier: 'asc' },
        });
        res.json({ vehicles });
    } catch (err: unknown) {
        logger.error('Training getVehicles admin error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener vehículos' });
    }
}

export async function getRoutes(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        const page = Math.max(1, parseInt(String(req.query.page || '1'), 10));
        const limit = Math.min(100, Math.max(10, parseInt(String(req.query.limit || '50'), 10)));
        const skip = (page - 1) * limit;
        const where = { organizationId: orgId, active: true };
        const [routes, total] = await Promise.all([
            prisma.trainingRoute.findMany({
                where,
                orderBy: { order: 'asc' },
                include: { vehicle: { select: { id: true, identifier: true, name: true } } },
                skip,
                take: limit,
            }),
            prisma.trainingRoute.count({ where }),
        ]);
        res.json({ routes, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } });
    } catch (err: unknown) {
        logger.error('Training getRoutes admin error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener rutas' });
    }
}

export async function createRoute(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let code: string, name: string, description: string | undefined, order: number,
            kmzBase64: string | undefined, routeUrl: string | null | undefined, vehicleId: string | null | undefined;
        try {
            const parsed = createRouteSchema.parse({ body: req.body });
            ({ code, name, description, order, kmzBase64, routeUrl, vehicleId } = parsed.body);
        } catch (e) {
            if (e instanceof ZodError) return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            throw e;
        }
        let geometry: object | null = null;
        if (kmzBase64 && typeof kmzBase64 === 'string') {
            geometry = await parseKmzBase64ToGeometry(kmzBase64);
        }
        let resolvedVehicleId: string | null = null;
        if (vehicleId && typeof vehicleId === 'string' && vehicleId.trim()) {
            const v = await prisma.vehicle.findFirst({
                where: { id: vehicleId.trim(), organizationId: orgId },
                select: { id: true },
            });
            if (v) resolvedVehicleId = v.id;
        }
        const route = await prisma.trainingRoute.create({
            data: {
                organizationId: orgId,
                code: String(code).trim(),
                name: String(name).trim(),
                description: description ? String(description).trim() : null,
                order: order != null ? Number(order) : 0,
                routeUrl: routeUrl ? String(routeUrl).trim() : null,
                geometry: geometry as object | undefined,
                vehicleId: resolvedVehicleId,
                active: true,
            },
        });
        res.status(201).json({ route });
    } catch (err: unknown) {
        if ((err as { code?: string })?.code === 'P2002') return res.status(400).json({ error: 'Código de ruta ya existe' });
        logger.error('Training createRoute error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al crear ruta' });
    }
}

export async function updateRoute(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let id: string;
        let code: string | undefined, name: string | undefined, description: string | null | undefined,
            order: number | undefined, kmzBase64: string | null | undefined,
            routeUrl: string | null | undefined, vehicleId: string | null | undefined;
        try {
            const parsed = updateRouteSchema.parse({ params: req.params, body: req.body });
            id = parsed.params.id;
            ({ code, name, description, order, kmzBase64, routeUrl, vehicleId } = parsed.body);
        } catch (e) {
            if (e instanceof ZodError) return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            throw e;
        }
        const data: Record<string, unknown> = {};
        if (code !== undefined) data.code = String(code).trim();
        if (name !== undefined) data.name = String(name).trim();
        if (description !== undefined) data.description = description ? String(description).trim() : null;
        if (order !== undefined) data.order = Number(order);
        if (routeUrl !== undefined) data.routeUrl = routeUrl ? String(routeUrl).trim() : null;
        if (vehicleId !== undefined) {
            if (!vehicleId || (typeof vehicleId === 'string' && !vehicleId.trim())) {
                data.vehicleId = null;
            } else {
                const v = await prisma.vehicle.findFirst({
                    where: { id: String(vehicleId).trim(), organizationId: orgId },
                    select: { id: true },
                });
                data.vehicleId = v ? v.id : null;
            }
        }
        if (kmzBase64 !== undefined) {
            if (kmzBase64 === null || kmzBase64 === '') {
                data.geometry = null;
            } else if (typeof kmzBase64 === 'string') {
                const geometry = await parseKmzBase64ToGeometry(kmzBase64);
                data.geometry = geometry ?? undefined;
            }
        }
        const route = await prisma.trainingRoute.updateMany({
            where: { id, organizationId: orgId },
            data,
        });
        if (route.count === 0) return res.status(404).json({ error: 'Ruta no encontrada' });
        const updated = await prisma.trainingRoute.findFirst({
            where: { id, organizationId: orgId },
        });
        res.json({ route: updated });
    } catch (err: unknown) {
        if ((err as { code?: string })?.code === 'P2025') return res.status(404).json({ error: 'Ruta no encontrada' });
        if ((err as { code?: string })?.code === 'P2002') return res.status(400).json({ error: 'Código de ruta ya existe' });
        logger.error('Training updateRoute error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al actualizar ruta' });
    }
}

export async function deleteRoute(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let id: string;
        try {
            const parsed = z.object({ params: z.object({ id: z.string().uuid('id debe ser UUID válido') }) }).parse({ params: req.params });
            id = parsed.params.id;
        } catch (e) {
            if (e instanceof ZodError) return res.status(400).json({ error: 'id requerido (UUID válido)' });
            throw e;
        }
        const result = await prisma.trainingRoute.updateMany({
            where: { id, organizationId: orgId },
            data: { active: false },
        });
        if (result.count === 0) return res.status(404).json({ error: 'Ruta no encontrada' });
        res.json({ success: true });
    } catch (err: unknown) {
        if ((err as { code?: string })?.code === 'P2025') return res.status(404).json({ error: 'Ruta no encontrada' });
        logger.error('Training deleteRoute error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al eliminar ruta' });
    }
}

export async function getUsers(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        const includeInactive = req.query.includeInactive === 'true';
        const page = Math.max(1, parseInt(String(req.query.page || '1'), 10));
        const limit = Math.min(100, Math.max(10, parseInt(String(req.query.limit || '50'), 10)));
        const skip = (page - 1) * limit;
        const where = { organizationId: orgId, ...(includeInactive ? {} : { active: true }) };
        const [users, total] = await Promise.all([
            prisma.trainingUser.findMany({
                where,
                orderBy: { identifier: 'asc' },
                select: {
                    id: true,
                    identifier: true,
                    displayName: true,
                    role: true,
                    active: true,
                    defaultVehicleId: true,
                    defaultVehicle: { select: { id: true, identifier: true, name: true } },
                    createdAt: true,
                },
                skip,
                take: limit,
            }),
            prisma.trainingUser.count({ where }),
        ]);
        res.json({ users, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } });
    } catch (err: unknown) {
        logger.error('Training getUsers admin error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener usuarios' });
    }
}

export async function updateUserVehicle(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let id: string;
        let vehicleId: string | null | undefined;
        try {
            const parsed = updateUserVehicleSchema.parse({ params: req.params, body: req.body });
            id = parsed.params.id;
            vehicleId = parsed.body.vehicleId;
        } catch (e) {
            if (e instanceof ZodError) return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            throw e;
        }
        const r = await prisma.trainingUser.updateMany({
            where: { id, organizationId: orgId },
            data: { defaultVehicleId: vehicleId || null },
        });
        if (r.count === 0) return res.status(404).json({ error: 'Usuario no encontrado' });
        res.json({ success: true });
    } catch (err: unknown) {
        logger.error('Training updateUserVehicle error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al actualizar vehículo' });
    }
}

export async function createUser(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let identifier: string, displayName: string, role: string, defaultVehicleId: string | null | undefined;
        try {
            const parsed = createTrainingUserSchema.parse({ body: req.body });
            ({ identifier, displayName, role, defaultVehicleId } = parsed.body);
        } catch (e) {
            if (e instanceof ZodError) return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            throw e;
        }
        const user = await prisma.trainingUser.create({
            data: {
                organizationId: orgId,
                identifier,
                displayName,
                role: role as TrainingRole,
                defaultVehicleId: defaultVehicleId || null,
                active: true,
            },
        });
        res.status(201).json({ user });
    } catch (err: unknown) {
        if ((err as { code?: string })?.code === 'P2002') return res.status(400).json({ error: 'Ya existe un usuario con ese identificador en esta organización' });
        logger.error('Training createUser error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al crear usuario' });
    }
}

export async function updateUser(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let id: string;
        let body: { displayName?: string; role?: string; active?: boolean; defaultVehicleId?: string | null };
        try {
            const parsed = updateTrainingUserSchema.parse({ params: req.params, body: req.body });
            id = parsed.params.id;
            body = parsed.body;
        } catch (e) {
            if (e instanceof ZodError) return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            throw e;
        }
        const data: Record<string, unknown> = {};
        if (body.displayName !== undefined) data.displayName = body.displayName;
        if (body.role !== undefined) data.role = body.role;
        if (body.active !== undefined) data.active = body.active;
        if (body.defaultVehicleId !== undefined) data.defaultVehicleId = body.defaultVehicleId || null;

        if (Object.keys(data).length === 0) return res.status(400).json({ error: 'Nada que actualizar' });

        const r = await prisma.trainingUser.updateMany({
            where: { id, organizationId: orgId },
            data,
        });
        if (r.count === 0) return res.status(404).json({ error: 'Usuario no encontrado' });
        res.json({ success: true });
    } catch (err: unknown) {
        logger.error('Training updateUser error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al actualizar usuario' });
    }
}

export async function getRfid(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        const page = Math.max(1, parseInt(String(req.query.page || '1'), 10));
        const limit = Math.min(100, Math.max(10, parseInt(String(req.query.limit || '50'), 10)));
        const skip = (page - 1) * limit;
        const where = { active: true, TrainingUser: { organizationId: orgId } };
        const [cards, total] = await Promise.all([
            prisma.trainingRfidCard.findMany({
                where,
                select: {
                    id: true,
                    uid: true,
                    trainingUserId: true,
                    active: true,
                    assignedAt: true,
                    TrainingUser: {
                        select: { id: true, identifier: true, displayName: true, organizationId: true },
                    },
                },
                orderBy: { uid: 'asc' },
                skip,
                take: limit,
            }),
            prisma.trainingRfidCard.count({ where }),
        ]);
        const masked = cards.map(({ uid, ...rest }) => ({
            ...rest,
            maskedUid: uid.length > 4 ? `****${uid.slice(-4)}` : '****',
        }));
        res.json({ cards: masked, pagination: { total, page, limit, totalPages: Math.ceil(total / limit) } });
    } catch (err: unknown) {
        logger.error('Training getRfid error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener RFID' });
    }
}

export async function createRfid(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let uid: string;
        let trainingUserId: string;
        try {
            const parsed = createRfidSchema.parse({ body: req.body });
            uid = parsed.body.uid;
            trainingUserId = parsed.body.trainingUserId;
        } catch (e) {
            if (e instanceof ZodError) {
                const msg = e.errors.map((err) => err.message).join('; ');
                return res.status(400).json({ error: msg || 'uid y trainingUserId requeridos' });
            }
            throw e;
        }
        const user = await prisma.trainingUser.findFirst({
            where: { id: trainingUserId, organizationId: orgId },
        });
        if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
        const card = await prisma.trainingRfidCard.create({
            data: {

                uid,
                trainingUserId: user.id,
                active: true,
            },
        });
        res.status(201).json({ card });
    } catch (err: unknown) {
        if ((err as { code?: string })?.code === 'P2002') return res.status(400).json({ error: 'UID ya existe' });
        logger.error('Training createRfid error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al crear RFID' });
    }
}

export async function deleteRfid(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let id: string;
        try {
            const parsed = z.object({ params: z.object({ id: z.string().uuid('id debe ser UUID válido') }) }).parse({ params: req.params });
            id = parsed.params.id;
        } catch (e) {
            if (e instanceof ZodError) return res.status(400).json({ error: 'id requerido (UUID válido)' });
            throw e;
        }
        const r = await prisma.trainingRfidCard.updateMany({
            where: { id, TrainingUser: { organizationId: orgId } },
            data: { active: false },
        });
        if (r.count === 0) return res.status(404).json({ error: 'Tarjeta no encontrada' });
        res.json({ success: true });
    } catch (err: unknown) {
        logger.error('Training deleteRfid error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al revocar RFID' });
    }
}

export async function getUnassignedSessions(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        const page = Math.max(1, parseInt(String(req.query.page || '1'), 10));
        const limit = Math.min(100, Math.max(10, parseInt(String(req.query.limit || '50'), 10)));
        const skip = (page - 1) * limit;
        const [items, total] = await Promise.all([
            prisma.session.findMany({
                where: {
                    type: 'TRAINING',
                    trainingStatus: 'UNASSIGNED',
                    organizationId: orgId,
                },
                orderBy: { startTime: 'desc' },
                skip,
                take: limit,
                select: {
                    id: true,
                    sessionNumber: true,
                    startTime: true,
                    endTime: true,
                    matcheddistance: true,
                    Vehicle: { select: { id: true, identifier: true, name: true } },
                },
            }),
            prisma.session.count({
                where: {
                    type: 'TRAINING',
                    trainingStatus: 'UNASSIGNED',
                    organizationId: orgId,
                },
            }),
        ]);
        res.json({ items, total, page, limit });
    } catch (err: unknown) {
        logger.error('Training getUnassignedSessions error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener sesiones sin asignar' });
    }
}

export async function assignSession(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const actorId = req.trainingUser?.id;
        if (!orgId || !actorId) return res.status(400).json({ error: 'No autenticado' });
        let id: string;
        let routeId: string;
        let studentId: string;
        try {
            const parsed = assignSessionSchema.parse({ params: req.params, body: req.body });
            id = parsed.params.id;
            routeId = parsed.body.routeId;
            studentId = parsed.body.studentId;
        } catch (e) {
            if (e instanceof ZodError) {
                const msg = e.errors.map((err) => err.message).join('; ');
                return res.status(400).json({ error: msg || 'routeId y studentId requeridos (UUID válidos)' });
            }
            throw e;
        }
        // Validaciones previas fuera de la transacción (lectura barata)
        const route = await prisma.trainingRoute.findFirst({
            where: { id: routeId, organizationId: orgId, active: true },
        });
        if (!route) return res.status(404).json({ error: 'Ruta no encontrada' });
        const student = await prisma.trainingUser.findFirst({
            where: { id: studentId, organizationId: orgId, role: 'ALUMNO' },
        });
        if (!student) return res.status(404).json({ error: 'Alumno no encontrado' });

        // hasMetrics es read-only — ejecutar ANTES de la tx para no mezclar prisma global con tx Serializable
        const { hasMetrics } = await import('../../services/TrainingService');
        const metricsExist = await hasMetrics(id);

        await prisma.$transaction(async (tx) => {
            const session = await tx.session.findFirst({
                where: {
                    id,
                    organizationId: orgId,
                    OR: [
                        { type: 'TRAINING', trainingStatus: 'UNASSIGNED' },
                        { type: 'ROUTINE' }, // duplicado de subida previa: convertir a TRAINING y asignar
                    ],
                },
                include: { Vehicle: { select: { organizationId: true } } },
            });
            if (!session) {
                throw Object.assign(new Error('Sesión no encontrada o ya asignada'), { statusCode: 404 });
            }
            if (session.Vehicle?.organizationId !== orgId) {
                throw Object.assign(new Error('El vehículo de la sesión no pertenece a la organización'), { statusCode: 403 });
            }
            if (session.trainingStudentId) {
                throw Object.assign(new Error('Sesión ya asignada'), { statusCode: 409 });
            }

            const newStatus = metricsExist ? 'FINISHED' : 'UNASSIGNED';

            await tx.session.update({
                where: { id },
                data: {
                    type: 'TRAINING',
                    trainingRouteId: routeId,
                    trainingStudentId: studentId,
                    trainingStatus: newStatus,
                },
            });
            await tx.trainingAuditLog.create({
                data: {
                    action: 'SESSION_ASSIGNED',
                    actorTrainingUserId: actorId,
                    sessionId: id,
                    metadata: { routeId, studentId } as object,
                    organizationId: orgId,
                },
            });
        }, { isolationLevel: 'Serializable' });

        res.json({ success: true });
    } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404) return res.status(404).json({ error: (err as Error).message });
        if (statusCode === 403) return res.status(403).json({ error: (err as Error).message });
        if (statusCode === 409) return res.status(409).json({ error: (err as Error).message });
        logger.error('Training assignSession error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al asignar sesión' });
    }
}

export async function getExamConfig(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        const routeId = req.query.routeId ? String(req.query.routeId) : undefined;
        const config = await import('../../services/TrainingExamService').then((m) =>
            m.getExamConfig(orgId, routeId || null)
        );
        const existing = await prisma.trainingExamConfig.findFirst({
            where: { organizationId: orgId, trainingRouteId: routeId || null },
            orderBy: { updatedAt: 'desc' },
        });
        res.json({
            ...config,
            id: existing?.id,
            trainingRouteId: existing?.trainingRouteId ?? routeId ?? null,
        });
    } catch (err: unknown) {
        logger.error('Training getExamConfig error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener config de examen' });
    }
}

export async function upsertExamConfig(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        if (!orgId) return res.status(401).json({ error: 'No autenticado' });
        let body: z.infer<typeof upsertExamConfigSchema>['body'];
        try {
            const parsed = upsertExamConfigSchema.parse({ body: req.body });
            body = parsed.body;
        } catch (e) {
            if (e instanceof ZodError) return res.status(400).json({ error: e.errors.map((err) => err.message).join('; ') });
            throw e;
        }
        const routeId = body.trainingRouteId || null;
        if (routeId) {
            const route = await prisma.trainingRoute.findFirst({
                where: { id: routeId, organizationId: orgId, active: true },
            });
            if (!route) {
                return res.status(400).json({ error: 'Ruta no encontrada o no pertenece a la organización' });
            }
        }
        const data = {
            maxStabilityLeve: Math.max(0, Number(body.maxStabilityLeve ?? 10) || 0),
            maxStabilityModerada: Math.max(0, Number(body.maxStabilityModerada ?? 3) || 0),
            maxStabilityGrave: Math.max(0, Number(body.maxStabilityGrave ?? 1) || 0),
            maxSpeedLeveSeconds: Math.max(0, Number(body.maxSpeedLeveSeconds ?? 60) || 0),
            maxSpeedModeradaSeconds: Math.max(0, Number(body.maxSpeedModeradaSeconds ?? 30) || 0),
            maxSpeedGraveSeconds: Math.max(0, Number(body.maxSpeedGraveSeconds ?? 10) || 0),
        };
        const existing = await prisma.trainingExamConfig.findFirst({
            where: { organizationId: orgId, trainingRouteId: routeId },
            orderBy: { updatedAt: 'desc' },
        });
        const now = new Date();
        let savedConfig;
        if (existing) {
            savedConfig = await prisma.trainingExamConfig.update({
                where: { id: existing.id },
                data: { ...data, updatedAt: now },
            });
        } else {
            savedConfig = await prisma.trainingExamConfig.create({
                data: {
                    organizationId: orgId,
                    trainingRouteId: routeId,
                    ...data,
                    updatedAt: now,
                },
            });
        }

        // Hook defensivo: persiste nueva versión de reglas de evaluación.
        // Si falla, se loggea pero NO rompe la respuesta al cliente.
        const actorId = req.trainingUser?.id;
        if (actorId) {
            try {
                await createRuleFromConfig(orgId, routeId, savedConfig, actorId);
            } catch (ruleErr) {
                logger.warn('TrainingEvaluationRule: no se pudo crear versión tras upsertExamConfig', {
                    organizationId: orgId,
                    routeId,
                    error: (ruleErr as Error)?.message,
                });
            }
        } else {
            logger.warn('TrainingEvaluationRule: actorId no disponible, versión de reglas no creada', { organizationId: orgId, routeId });
        }

        res.json({ success: true });
    } catch (err: unknown) {
        logger.error('Training upsertExamConfig error', { error: (err as Error)?.message, code: (err as { code?: string })?.code });
        const msg = (err as Error)?.message || 'Error al guardar config de examen';
        res.status(500).json({ error: msg });
    }
}
