import { Organization, Prisma, User, UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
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
} as const;

export interface UserFilters {
    role?: UserRole;
    status?: string;
    search?: string;
    from?: string;
    to?: string;
    limit?: number;
    offset?: number;
}

export interface PaginatedUsers {
    users: unknown[];
    total: number;
}

export class AdminService {
    // ─── User CRUD ───────────────────────────────────────────────────────────

    async listUsers(organizationId: string, filters: UserFilters): Promise<PaginatedUsers> {
        const { role, status, search, from, to, limit = 20, offset = 0 } = filters;

        const where: Record<string, unknown> = { organizationId };

        if (role) where['role'] = role;
        if (status) where['status'] = status;
        if (search) {
            where['OR'] = [
                { name: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
            ];
        }
        if (from || to) {
            const createdAt: Record<string, Date> = {};
            if (from) createdAt['gte'] = new Date(from);
            if (to) createdAt['lte'] = new Date(to);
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

        return { users, total };
    }

    async getUserInOrg(id: string, organizationId: string): Promise<unknown | null> {
        return prisma.user.findFirst({
            where: { id, organizationId },
            select: USER_SELECT,
        });
    }

    async findUserByEmail(email: string): Promise<Pick<User, 'id'> | null> {
        return prisma.user.findUnique({ where: { email }, select: { id: true } });
    }

    async createUser(data: {
        email: string;
        name: string;
        role: UserRole;
        organizationId: string;
        password: string;
        status?: string;
    }): Promise<unknown> {
        try {
            const user = await prisma.user.create({
                data: {
                    email: data.email,
                    name: data.name,
                    role: data.role,
                    password: data.password,
                    status: data.status ?? 'ACTIVE',
                    organizationId: data.organizationId,
                    updatedAt: new Date(),
                },
                select: USER_SELECT,
            });
            return user;
        } catch (error) {
            logger.error('Error creating user', { error });
            throw error;
        }
    }

    async updateUserInOrg(
        id: string,
        organizationId: string,
        data: Record<string, unknown>,
    ): Promise<{ count: number }> {
        return prisma.user.updateMany({
            where: { id, organizationId },
            data: { ...data, updatedAt: new Date() },
        });
    }

    async deleteUserInOrg(id: string, organizationId: string): Promise<{ count: number }> {
        return prisma.user.deleteMany({ where: { id, organizationId } });
    }

    // ─── Organization ────────────────────────────────────────────────────────

    async getOrganizationWithConfig(id: string): Promise<unknown | null> {
        return prisma.organization.findUnique({
            where: { id },
            include: { OrganizationConfig: true },
        });
    }

    async updateOrganizationFields(
        id: string,
        data: Record<string, unknown>,
    ): Promise<unknown> {
        return prisma.organization.update({
            where: { id },
            data: { ...data, updatedAt: new Date() },
            include: { OrganizationConfig: true },
        });
    }

    // ─── Organization Config (security/settings) ─────────────────────────────

    async getOrgConfig(organizationId: string): Promise<unknown | null> {
        return prisma.organizationConfig.findUnique({ where: { organizationId } });
    }

    async upsertOrgConfig(
        organizationId: string,
        data: Record<string, unknown>,
    ): Promise<unknown> {
        return prisma.organizationConfig.upsert({
            where: { organizationId },
            update: { ...data, updatedAt: new Date() },
            create: {
                organizationId,
                notificationSettings: data['notificationSettings'] ?? {},
                stabilityThresholds: data['stabilityThresholds'] ?? {},
                telemetryThresholds: data['telemetryThresholds'] ?? {},
                updatedAt: new Date(),
            },
        });
    }

    async getOrgAndConfig(organizationId: string): Promise<{ org: unknown; config: unknown | null }> {
        const [org, config] = await Promise.all([
            prisma.organization.findUnique({
                where: { id: organizationId },
                select: { id: true, name: true, viewMode: true, anonymize: true, formacionHabilitada: true },
            }),
            prisma.organizationConfig.findUnique({ where: { organizationId } }),
        ]);
        return { org, config };
    }

    // ─── Audit Logs / Security Events ─────────────────────────────────────────

    async listAuditLogs(
        organizationId: string,
        filters: { action?: string; userId?: string; from?: string; to?: string; limit?: number; offset?: number },
    ): Promise<{ logs: unknown[]; total: number }> {
        const { action, userId, from, to, limit = 20, offset = 0 } = filters;
        const where: Record<string, unknown> = { organizationId };

        if (action) where['decision'] = { contains: action, mode: 'insensitive' };
        if (userId) where['who'] = userId;
        if (from || to) {
            const when: Record<string, Date> = {};
            if (from) when['gte'] = new Date(from);
            if (to) when['lte'] = new Date(to);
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

        return { logs, total };
    }

    async getAuditLogInOrg(id: string, organizationId: string): Promise<unknown | null> {
        return prisma.auditLog.findFirst({ where: { id, organizationId } });
    }

    async createAuditLogEntry(data: {
        decision: string;
        who?: string;
        what: Record<string, unknown>;
        why?: string;
        organizationId: string;
    }): Promise<unknown> {
        return prisma.auditLog.create({
            data: { ...data, what: data.what as Prisma.InputJsonValue }
        });
    }

    // ─── Stats ────────────────────────────────────────────────────────────────

    async getAdminStats(organizationId: string): Promise<{
        totalUsers: number;
        totalAuditLogs: number;
        recentUsers: number;
    }> {
        const [totalUsers, totalAuditLogs, recentUsers] = await Promise.all([
            prisma.user.count({ where: { organizationId } }),
            prisma.auditLog.count({ where: { organizationId } }),
            prisma.user.count({
                where: {
                    organizationId,
                    createdAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
                },
            }),
        ]);
        return { totalUsers, totalAuditLogs, recentUsers };
    }

    // ─── Legacy methods kept for backward compatibility ───────────────────────

    async getUsersByOrganization(organizationId: string): Promise<User[]> {
        return prisma.user.findMany({ where: { organizationId } });
    }

    async createOrganization(data: {
        name: string;
        description?: string;
        apiKey: string;
    }): Promise<Organization> {
        return prisma.organization.create({
            data: { name: data.name, apiKey: data.apiKey, updatedAt: new Date() }
        });
    }

    async getOrganizationById(id: string): Promise<Organization | null> {
        return prisma.organization.findUnique({ where: { id } });
    }

    async updateOrganization(
        id: string,
        data: Partial<Organization>
    ): Promise<Organization | null> {
        return prisma.organization.update({ where: { id }, data });
    }

    async countUsersByOrganization(id: string): Promise<number> {
        return prisma.user.count({ where: { organizationId: id } });
    }

    async countVehiclesByOrganization(id: string): Promise<number> {
        return prisma.vehicle.count({ where: { organizationId: id } });
    }

    async countEventsByOrganization(id: string): Promise<number> {
        return prisma.event.count({ where: { organizationId: id } });
    }
}

export const adminService = new AdminService();
