import { Request, Response, NextFunction } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { AuthRequest } from '../types/auth';
import { prisma } from '../lib/prisma';
import { UserRole } from '@prisma/client';
import bcrypt from 'bcrypt';
import { logger } from '../utils/logger';

const USER_SELECT = {
    id: true,
    email: true,
    name: true,
    role: true,
    status: true,
    organizationId: true,
    permissions: true,
    managedParks: true,
    lastLoginAt: true,
    failedLoginAttempts: true,
    lockedUntil: true,
    viewModeOverride: true,
    createdAt: true,
    updatedAt: true,
    // password intentionally excluded
} as const;

export class AdminController {
    // Gestión de usuarios
    getUsers = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const { role, status, from, to, search, limit = 20, offset = 0 } = req.query;
        const orgId = req.orgId!;

        const where: Record<string, unknown> = { organizationId: orgId };

        if (role) {
            where['role'] = role as UserRole;
        }

        if (status) {
            where['status'] = status as string;
        }

        if (search) {
            const searchTerm = search as string;
            where['OR'] = [
                { name: { contains: searchTerm, mode: 'insensitive' } },
                { email: { contains: searchTerm, mode: 'insensitive' } },
            ];
        }

        if (from || to) {
            const createdAt: Record<string, Date> = {};
            if (from) createdAt['gte'] = new Date(from as string);
            if (to) createdAt['lte'] = new Date(to as string);
            where['createdAt'] = createdAt;
        }

        const [users, total] = await Promise.all([
            prisma.user.findMany({
                where,
                select: USER_SELECT,
                skip: Number(offset),
                take: Number(limit),
                orderBy: { createdAt: 'desc' },
            }),
            prisma.user.count({ where }),
        ]);

        res.json({
            success: true,
            data: users,
            meta: {
                total,
                limit: Number(limit),
                offset: Number(offset),
            },
        });

    });

    getUser = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const { id } = req.params;
        const orgId = req.orgId!;

        const user = await prisma.user.findFirst({
            where: { id, organizationId: orgId },
            select: USER_SELECT,
        });

        if (!user) {
            return res.status(404).json({
                success: false,
                error: 'Usuario no encontrado',
            });
        }

        res.json({
            success: true,
            data: user,
        });

    });

    createUser = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
        const { email, name, role, password, status } = req.body;
        const orgId = req.orgId!;
        const requestingRole = req.user?.role;

        if (!email || !name || !role || !password) {
            return res.status(400).json({
                success: false,
                error: 'Datos requeridos: email, name, role, password',
            });
        }

        // Role escalation guard: MANAGER cannot create ADMIN users
        if (requestingRole === UserRole.MANAGER && role === UserRole.ADMIN) {
            return res.status(403).json({
                success: false,
                error: 'No tenés permiso para crear usuarios con rol ADMIN',
            });
        }

        if (!Object.values(UserRole).includes(role as UserRole)) {
            return res.status(400).json({
                success: false,
                error: `Rol inválido. Valores aceptados: ${Object.values(UserRole).join(', ')}`,
            });
        }

        const existing = await prisma.user.findUnique({ where: { email } });
        if (existing) {
            return res.status(409).json({
                success: false,
                error: 'Ya existe un usuario con ese email',
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const newUser = await prisma.user.create({
            data: {
                email,
                name,
                role: role as UserRole,
                password: hashedPassword,
                status: status ?? 'ACTIVE',
                organizationId: orgId,
                updatedAt: new Date(),
            },
            select: USER_SELECT,
        });

        res.status(201).json({
            success: true,
            data: newUser,
        });

    });

    updateUser = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const { id } = req.params;
        const { name, email, role, status } = req.body;
        const orgId = req.orgId!;

        // Allowlisted fields only — organizationId and password are never touched here
        const data: Record<string, unknown> = { updatedAt: new Date() };
        if (name !== undefined) data['name'] = name;
        if (email !== undefined) data['email'] = email;
        if (role !== undefined) {
            if (!Object.values(UserRole).includes(role as UserRole)) {
                return res.status(400).json({
                    success: false,
                    error: `Rol inválido. Valores aceptados: ${Object.values(UserRole).join(', ')}`,
                });
            }
            data['role'] = role as UserRole;
        }
        if (status !== undefined) data['status'] = status;

        const result = await prisma.user.updateMany({
            where: { id, organizationId: orgId },
            data,
        });

        if (result.count === 0) {
            return res.status(404).json({
                success: false,
                error: 'Usuario no encontrado',
            });
        }

        const updated = await prisma.user.findFirst({
            where: { id, organizationId: orgId },
            select: USER_SELECT,
        });

        res.json({
            success: true,
            data: updated,
        });

    });

    deleteUser = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const { id } = req.params;
        const orgId = req.orgId!;

        const result = await prisma.user.deleteMany({
            where: { id, organizationId: orgId },
        });

        if (result.count === 0) {
            return res.status(404).json({
                success: false,
                error: 'Usuario no encontrado',
            });
        }

        res.json({
            success: true,
            data: { id, deleted: true },
        });

    });

    // Gestión de organizaciones
    getOrganizations = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const orgId = req.orgId!;

        const organization = await prisma.organization.findUnique({
            where: { id: orgId },
            include: { OrganizationConfig: true },
        });

        if (!organization) {
            return res.status(404).json({
                success: false,
                error: 'Organización no encontrada',
            });
        }

        res.json({
            success: true,
            data: [organization],
        });

    });

    getOrganization = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const { id } = req.params;
        const orgId = req.orgId!;

        // Tenants can only read their own organization
        if (id !== orgId) {
            return res.status(403).json({
                success: false,
                error: 'Acceso denegado',
            });
        }

        const organization = await prisma.organization.findUnique({
            where: { id: orgId },
            include: { OrganizationConfig: true },
        });

        if (!organization) {
            return res.status(404).json({
                success: false,
                error: 'Organización no encontrada',
            });
        }

        res.json({
            success: true,
            data: organization,
        });

    });

    updateOrganization = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const { id } = req.params;
        const orgId = req.orgId!;

        if (id !== orgId) {
            return res.status(403).json({
                success: false,
                error: 'Acceso denegado',
            });
        }

        // Allowlisted fields for organization update
        const { name, viewMode, anonymize, formacionHabilitada } = req.body;
        const data: Record<string, unknown> = { updatedAt: new Date() };
        if (name !== undefined) data['name'] = name;
        if (viewMode !== undefined) data['viewMode'] = viewMode;
        if (anonymize !== undefined) data['anonymize'] = anonymize;
        if (formacionHabilitada !== undefined) data['formacionHabilitada'] = formacionHabilitada;

        const updated = await prisma.organization.update({
            where: { id: orgId },
            data,
            include: { OrganizationConfig: true },
        });

        res.json({
            success: true,
            data: updated,
        });

    });

    // Gestión de API Keys — no existe modelo ApiKey en el schema; pendiente de implementar
    getApiKeys = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        res.status(501).json({
            success: false,
            error: 'Gestión de API Keys no implementada — modelo ApiKey pendiente en schema.prisma',
        });
    });

    createApiKey = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        res.status(501).json({
            success: false,
            error: 'Gestión de API Keys no implementada — modelo ApiKey pendiente en schema.prisma',
        });
    });

    updateApiKey = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        res.status(501).json({
            success: false,
            error: 'Gestión de API Keys no implementada — modelo ApiKey pendiente en schema.prisma',
        });
    });

    revokeApiKey = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        res.status(501).json({
            success: false,
            error: 'Gestión de API Keys no implementada — modelo ApiKey pendiente en schema.prisma',
        });
    });

    // Gestión de Feature Flags — no existe modelo en schema; pendiente de implementar
    getFeatureFlags = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        res.status(501).json({
            success: false,
            error: 'Feature Flags no implementados — modelo pendiente en schema.prisma',
        });
    });

    updateFeatureFlag = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        res.status(501).json({
            success: false,
            error: 'Feature Flags no implementados — modelo pendiente en schema.prisma',
        });
    });

    // Configuración de seguridad — sin modelo dedicado; lee/escribe OrganizationConfig
    getSecuritySettings = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const orgId = req.orgId!;

        const config = await prisma.organizationConfig.findUnique({
            where: { organizationId: orgId },
        });

        res.json({
            success: true,
            data: config ?? null,
        });

    });

    updateSecuritySettings = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const orgId = req.orgId!;
        const { notificationSettings, stabilityThresholds, telemetryThresholds } = req.body;

        const data: Record<string, unknown> = { updatedAt: new Date() };
        if (notificationSettings !== undefined) data['notificationSettings'] = notificationSettings;
        if (stabilityThresholds !== undefined) data['stabilityThresholds'] = stabilityThresholds;
        if (telemetryThresholds !== undefined) data['telemetryThresholds'] = telemetryThresholds;

        const updated = await prisma.organizationConfig.upsert({
            where: { organizationId: orgId },
            update: data,
            create: {
                organizationId: orgId,
                notificationSettings: notificationSettings ?? {},
                stabilityThresholds: stabilityThresholds ?? {},
                telemetryThresholds: telemetryThresholds ?? {},
                updatedAt: new Date(),
            },
        });

        res.json({
            success: true,
            data: updated,
        });

    });

    // Eventos de seguridad — usa AuditLog (no hay modelo SecurityEvent dedicado)
    getSecurityEvents = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const { from, to, limit = 20, offset = 0 } = req.query;
        const orgId = req.orgId!;

        const where: Record<string, unknown> = { organizationId: orgId };

        if (from || to) {
            const when: Record<string, Date> = {};
            if (from) when['gte'] = new Date(from as string);
            if (to) when['lte'] = new Date(to as string);
            where['when'] = when;
        }

        const [events, total] = await Promise.all([
            prisma.auditLog.findMany({
                where,
                skip: Number(offset),
                take: Number(limit),
                orderBy: { when: 'desc' },
            }),
            prisma.auditLog.count({ where }),
        ]);

        res.json({
            success: true,
            data: events,
            meta: {
                total,
                limit: Number(limit),
                offset: Number(offset),
            },
        });

    });

    resolveSecurityEvent = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
        const { id } = req.params;
        const { resolution } = req.body;
        const orgId = req.orgId!;

        const existing = await prisma.auditLog.findFirst({
            where: { id, organizationId: orgId },
        });

        if (!existing) {
            return res.status(404).json({
                success: false,
                error: 'Evento no encontrado',
            });
        }

        // AuditLog is immutable by design — we create a resolution entry
        const resolved = await prisma.auditLog.create({
            data: {
                decision: 'SECURITY_EVENT_RESOLVED',
                who: req.user?.id,
                what: { resolvedEventId: id, resolution },
                why: resolution,
                organizationId: orgId,
            },
        });

        res.json({
            success: true,
            data: resolved,
        });

    });

    // Logs de auditoría
    getAuditLogs = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const { action, userId, from, to, limit = 20, offset = 0 } = req.query;
        const orgId = req.orgId!;

        const where: Record<string, unknown> = { organizationId: orgId };

        if (action) {
            where['decision'] = { contains: action as string, mode: 'insensitive' };
        }

        if (userId) {
            where['who'] = userId as string;
        }

        if (from || to) {
            const when: Record<string, Date> = {};
            if (from) when['gte'] = new Date(from as string);
            if (to) when['lte'] = new Date(to as string);
            where['when'] = when;
        }

        const [logs, total] = await Promise.all([
            prisma.auditLog.findMany({
                where,
                skip: Number(offset),
                take: Number(limit),
                orderBy: { when: 'desc' },
            }),
            prisma.auditLog.count({ where }),
        ]);

        res.json({
            success: true,
            data: logs,
            meta: {
                total,
                limit: Number(limit),
                offset: Number(offset),
            },
        });

    });

    // Estadísticas de administración
    getAdminStats = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const orgId = req.orgId!;

        const [totalUsers, totalAuditLogs, recentUsers] = await Promise.all([
            prisma.user.count({ where: { organizationId: orgId } }),
            prisma.auditLog.count({ where: { organizationId: orgId } }),
            prisma.user.count({
                where: {
                    organizationId: orgId,
                    createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
                },
            }),
        ]);

        res.json({
            success: true,
            data: {
                totalUsers,
                totalOrganizations: 1,
                totalAuditLogs,
                recentActivity: {
                    newUsers: recentUsers,
                },
            },
        });

    });

    // Configuración general — lee/escribe OrganizationConfig
    getAdminSettings = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const orgId = req.orgId!;

        const [org, config] = await Promise.all([
            prisma.organization.findUnique({
                where: { id: orgId },
                select: { id: true, name: true, viewMode: true, anonymize: true, formacionHabilitada: true },
            }),
            prisma.organizationConfig.findUnique({
                where: { organizationId: orgId },
            }),
        ]);

        res.json({
            success: true,
            data: { organization: org, config: config ?? null },
        });

    });

    updateAdminSettings = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const orgId = req.orgId!;
        const { organization: orgData, config: configData } = req.body;

        const updates: Promise<unknown>[] = [];

        if (orgData) {
            const { name, viewMode, anonymize, formacionHabilitada } = orgData;
            const data: Record<string, unknown> = { updatedAt: new Date() };
            if (name !== undefined) data['name'] = name;
            if (viewMode !== undefined) data['viewMode'] = viewMode;
            if (anonymize !== undefined) data['anonymize'] = anonymize;
            if (formacionHabilitada !== undefined) data['formacionHabilitada'] = formacionHabilitada;
            updates.push(prisma.organization.update({ where: { id: orgId }, data }));
        }

        if (configData) {
            const { notificationSettings, stabilityThresholds, telemetryThresholds } = configData;
            const data: Record<string, unknown> = { updatedAt: new Date() };
            if (notificationSettings !== undefined) data['notificationSettings'] = notificationSettings;
            if (stabilityThresholds !== undefined) data['stabilityThresholds'] = stabilityThresholds;
            if (telemetryThresholds !== undefined) data['telemetryThresholds'] = telemetryThresholds;
            updates.push(
                prisma.organizationConfig.upsert({
                    where: { organizationId: orgId },
                    update: data,
                    create: {
                        organizationId: orgId,
                        notificationSettings: notificationSettings ?? {},
                        stabilityThresholds: stabilityThresholds ?? {},
                        telemetryThresholds: telemetryThresholds ?? {},
                        updatedAt: new Date(),
                    },
                })
            );
        }

        await Promise.all(updates);

        res.json({
            success: true,
            data: { updated: true },
        });

    });
}
