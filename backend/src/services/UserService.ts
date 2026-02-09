import { PrismaClient, User } from '@prisma/client';
import { prisma } from '../lib/prisma';
import bcrypt from 'bcrypt';
import { ApiError } from '../utils/ApiError';



interface GetUsersOptions {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    status?: string;
    organizationId?: string;
}

export class UserService {
    async getUsers(options: GetUsersOptions = {}): Promise<{ users: User[]; total: number }> {
        const { page = 1, limit = 10, search, role, status, organizationId } = options;
        const skip = (page - 1) * limit;
        const where: Record<string, unknown> = {};
        if (search) {
            (where as any).OR = [
                { email: { contains: search, mode: 'insensitive' } },
                { name: { contains: search, mode: 'insensitive' } }
            ];
        }
        if (role) (where as any).role = role;
        if (status) (where as any).status = status;
        if (organizationId) (where as any).organizationId = organizationId;

        const [users, total] = await Promise.all([
            prisma.user.findMany({
                where,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' }
            }),
            prisma.user.count({ where })
        ]);
        return { users, total };
    }

    async getUserById(id: string): Promise<User> {
        const user = await prisma.user.findUnique({ where: { id } });
        if (!user) throw ApiError.notFound('User not found');
        return user;
    }

    async createUser(userData: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): Promise<User> {
        const existing = await prisma.user.findUnique({ where: { email: userData.email } });
        if (existing) throw ApiError.badRequest('Email already exists');
        const hashedPassword = await bcrypt.hash(userData.password, 10);
        const { organizationId, ...rest } = userData;
        const user = await prisma.user.create({
            data: {
                ...rest,
                password: hashedPassword,
                status: 'ACTIVE',
                ...(organizationId != null && organizationId !== undefined && { Organization: { connect: { id: organizationId } } }),
                updatedAt: new Date()
            }
        });
        return user;
    }

    async updateUser(id: string, userData: Partial<User>): Promise<User> {
        const user = await prisma.user.update({
            where: { id },
            data: userData
        });
        return user;
    }

    async deleteUser(id: string): Promise<void> {
        await prisma.user.delete({ where: { id } });
    }

    async resetUserPassword(id: string, newPassword: string): Promise<User> {
        const hashedPassword = await bcrypt.hash(newPassword, 10);
        return prisma.user.update({ where: { id }, data: { password: hashedPassword } });
    }

    async activateUser(id: string): Promise<User> {
        return prisma.user.update({ where: { id }, data: { status: 'ACTIVE' } });
    }

    async deactivateUser(id: string): Promise<User> {
        return prisma.user.update({ where: { id }, data: { status: 'INACTIVE' } });
    }

    async getRoles(): Promise<unknown[]> {
        return [];
    }

    async createRole(_data: unknown): Promise<unknown> {
        return {};
    }

    async updateRole(_id: string, _data: unknown): Promise<unknown> {
        return {};
    }

    async deleteRole(_id: string): Promise<void> {}

    async getRolePermissions(_id: string): Promise<unknown> {
        return {};
    }

    async updateRolePermissions(_id: string, _permissions: unknown): Promise<unknown> {
        return {};
    }

    async getPermissions(): Promise<unknown[]> {
        return [];
    }

    async createPermission(_data: unknown): Promise<unknown> {
        return {};
    }

    async updatePermission(_id: string, _data: unknown): Promise<unknown> {
        return {};
    }

    async deletePermission(_id: string): Promise<void> {}

    async getUserActivity(_id: string, _options?: { startDate?: Date; endDate?: Date }): Promise<unknown[]> {
        return [];
    }

    async getUserSessions(_id: string): Promise<unknown[]> {
        return [];
    }

    async getUserPermissions(_id: string): Promise<unknown[]> {
        return [];
    }

    async getMyConfig(userId: string): Promise<{ notificationPreferences: unknown; reportPreferences: unknown; language: string; timezone: string }> {
        const config = await prisma.userConfig.findUnique({
            where: { userId }
        });
        if (!config) {
            return {
                notificationPreferences: { emailAlerts: true, emailReports: true, emailDailySummary: false },
                reportPreferences: {},
                language: 'es',
                timezone: 'UTC'
            };
        }
        const prefs = config.notificationPreferences as Record<string, unknown>;
        const reportPrefs = config.reportPreferences as Record<string, unknown>;
        return {
            notificationPreferences: prefs ?? {},
            reportPreferences: reportPrefs ?? {},
            language: config.language,
            timezone: config.timezone
        };
    }

    async updateMyProfile(
        userId: string,
        data: { name?: string; currentPassword?: string; newPassword?: string }
    ): Promise<User> {
        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) throw ApiError.notFound('User not found');
        const updates: { name?: string; password?: string; updatedAt: Date } = { updatedAt: new Date() };
        if (data.name != null) updates.name = data.name;
        if (data.newPassword != null && data.newPassword.trim() !== '') {
            if (!data.currentPassword) throw ApiError.badRequest('Contraseña actual requerida para cambiar contraseña');
            const match = await bcrypt.compare(data.currentPassword, user.password);
            if (!match) throw ApiError.badRequest('Contraseña actual incorrecta');
            updates.password = await bcrypt.hash(data.newPassword, 10);
        }
        return prisma.user.update({
            where: { id: userId },
            data: updates
        });
    }

    async updateMyConfig(
        userId: string,
        data: { notificationPreferences?: Record<string, unknown>; reportPreferences?: Record<string, unknown>; language?: string; timezone?: string }
    ): Promise<{ notificationPreferences: unknown; reportPreferences: unknown }> {
        const existing = await prisma.userConfig.findUnique({
            where: { userId }
        });
        const now = new Date();
        if (!existing) {
            const created = await prisma.userConfig.create({
                data: {
                    userId,
                    notificationPreferences: (data.notificationPreferences ?? {}) as object,
                    reportPreferences: (data.reportPreferences ?? {}) as object,
                    language: data.language ?? 'es',
                    timezone: data.timezone ?? 'UTC',
                    updatedAt: now
                }
            });
            return {
                notificationPreferences: created.notificationPreferences,
                reportPreferences: created.reportPreferences
            };
        }
        const updated = await prisma.userConfig.update({
            where: { userId },
            data: {
                ...(data.notificationPreferences !== undefined && { notificationPreferences: data.notificationPreferences as object }),
                ...(data.reportPreferences !== undefined && { reportPreferences: data.reportPreferences as object }),
                ...(data.language !== undefined && { language: data.language }),
                ...(data.timezone !== undefined && { timezone: data.timezone }),
                updatedAt: now
            }
        });
        return {
            notificationPreferences: updated.notificationPreferences,
            reportPreferences: updated.reportPreferences
        };
    }
}
