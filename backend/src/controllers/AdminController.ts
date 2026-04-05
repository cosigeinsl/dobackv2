import { Request, Response, NextFunction } from 'express';
import { asyncHandler } from '../middleware/asyncHandler';
import { AuthRequest } from '../types/auth';
import { UserRole } from '@prisma/client';
import bcrypt from 'bcrypt';
import { logger } from '../utils/logger';
import { adminService } from '../services/AdminService';

export class AdminController {
    // Gestión de usuarios
    getUsers = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const { role, status, from, to, search, limit = 20, offset = 0 } = req.query;
        const orgId = req.orgId!;

        const { users, total } = await adminService.listUsers(orgId, {
            role: role as UserRole | undefined,
            status: status as string | undefined,
            search: search as string | undefined,
            from: from as string | undefined,
            to: to as string | undefined,
            limit: Number(limit),
            offset: Number(offset),
        });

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

        const user = await adminService.getUserInOrg(id, orgId);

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

        const existing = await adminService.findUserByEmail(email);
        if (existing) {
            return res.status(409).json({
                success: false,
                error: 'Ya existe un usuario con ese email',
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        const newUser = await adminService.createUser({
            email,
            name,
            role: role as UserRole,
            password: hashedPassword,
            status: status ?? 'ACTIVE',
            organizationId: orgId,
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
        const data: Record<string, unknown> = {};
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

        const result = await adminService.updateUserInOrg(id, orgId, data);

        if (result.count === 0) {
            return res.status(404).json({
                success: false,
                error: 'Usuario no encontrado',
            });
        }

        const updated = await adminService.getUserInOrg(id, orgId);

        res.json({
            success: true,
            data: updated,
        });
    });

    deleteUser = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const { id } = req.params;
        const orgId = req.orgId!;

        const result = await adminService.deleteUserInOrg(id, orgId);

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

        const organization = await adminService.getOrganizationWithConfig(orgId);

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

        const organization = await adminService.getOrganizationWithConfig(orgId);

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
        const data: Record<string, unknown> = {};
        if (name !== undefined) data['name'] = name;
        if (viewMode !== undefined) data['viewMode'] = viewMode;
        if (anonymize !== undefined) data['anonymize'] = anonymize;
        if (formacionHabilitada !== undefined) data['formacionHabilitada'] = formacionHabilitada;

        const updated = await adminService.updateOrganizationFields(orgId, data);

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

    // Configuración de seguridad — lee/escribe OrganizationConfig
    getSecuritySettings = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const orgId = req.orgId!;

        const config = await adminService.getOrgConfig(orgId);

        res.json({
            success: true,
            data: config ?? null,
        });
    });

    updateSecuritySettings = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const orgId = req.orgId!;
        const { notificationSettings, stabilityThresholds, telemetryThresholds } = req.body;

        const data: Record<string, unknown> = {};
        if (notificationSettings !== undefined) data['notificationSettings'] = notificationSettings;
        if (stabilityThresholds !== undefined) data['stabilityThresholds'] = stabilityThresholds;
        if (telemetryThresholds !== undefined) data['telemetryThresholds'] = telemetryThresholds;

        const updated = await adminService.upsertOrgConfig(orgId, data);

        res.json({
            success: true,
            data: updated,
        });
    });

    // Eventos de seguridad — usa AuditLog (no hay modelo SecurityEvent dedicado)
    getSecurityEvents = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        const { from, to, limit = 20, offset = 0 } = req.query;
        const orgId = req.orgId!;

        const { logs: events, total } = await adminService.listAuditLogs(orgId, {
            from: from as string | undefined,
            to: to as string | undefined,
            limit: Number(limit),
            offset: Number(offset),
        });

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

        const existing = await adminService.getAuditLogInOrg(id, orgId);

        if (!existing) {
            return res.status(404).json({
                success: false,
                error: 'Evento no encontrado',
            });
        }

        // AuditLog is immutable by design — we create a resolution entry
        const resolved = await adminService.createAuditLogEntry({
            decision: 'SECURITY_EVENT_RESOLVED',
            who: req.user?.id,
            what: { resolvedEventId: id, resolution },
            why: resolution,
            organizationId: orgId,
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

        const { logs, total } = await adminService.listAuditLogs(orgId, {
            action: action as string | undefined,
            userId: userId as string | undefined,
            from: from as string | undefined,
            to: to as string | undefined,
            limit: Number(limit),
            offset: Number(offset),
        });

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

        const { totalUsers, totalAuditLogs, recentUsers } = await adminService.getAdminStats(orgId);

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

        const { org, config } = await adminService.getOrgAndConfig(orgId);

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
            const data: Record<string, unknown> = {};
            if (name !== undefined) data['name'] = name;
            if (viewMode !== undefined) data['viewMode'] = viewMode;
            if (anonymize !== undefined) data['anonymize'] = anonymize;
            if (formacionHabilitada !== undefined) data['formacionHabilitada'] = formacionHabilitada;
            updates.push(adminService.updateOrganizationFields(orgId, data));
        }

        if (configData) {
            const { notificationSettings, stabilityThresholds, telemetryThresholds } = configData;
            const data: Record<string, unknown> = {};
            if (notificationSettings !== undefined) data['notificationSettings'] = notificationSettings;
            if (stabilityThresholds !== undefined) data['stabilityThresholds'] = stabilityThresholds;
            if (telemetryThresholds !== undefined) data['telemetryThresholds'] = telemetryThresholds;
            updates.push(adminService.upsertOrgConfig(orgId, data));
        }

        await Promise.all(updates);

        res.json({
            success: true,
            data: { updated: true },
        });
    });
}
