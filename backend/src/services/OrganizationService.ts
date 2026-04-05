import { Organization } from '@prisma/client';
import { prisma } from '../lib/prisma';

export interface GetOrganizationsParams {
    page?: number;
    limit?: number;
    search?: string;
}

export interface DateRangeParams {
    startDate?: Date;
    endDate?: Date;
}

export interface GetOrganizationEventsParams extends DateRangeParams {
    type?: string;
    severity?: string;
}

export class OrganizationService {
    async createOrganization(data: {
        name: string;
        apiKey: string;
        apiKeyHash?: string;
        apiKeyPrefix?: string;
        description?: string;
        formacionHabilitada?: boolean;
    }): Promise<Organization> {
        return prisma.organization.create({
            data: {
                name: data.name,
                apiKey: data.apiKey,
                apiKeyHash: data.apiKeyHash,
                apiKeyPrefix: data.apiKeyPrefix,
                formacionHabilitada: data.formacionHabilitada ?? false,
                updatedAt: new Date()
            }
        });
    }

    async getOrganizationById(id: string): Promise<Organization | null> {
        return prisma.organization.findUnique({ where: { id } });
    }

    async getOrganizationSelect<T extends { formacionHabilitada?: boolean; name?: boolean }>(
        id: string,
        select: T
    ) {
        return prisma.organization.findUnique({ where: { id }, select: select as Record<string, boolean> });
    }

    async updateOrganizationConfig(
        organizationId: string,
        data: Record<string, unknown>
    ) {
        return prisma.organizationConfig.update({
            where: { organizationId },
            data: { ...data, updatedAt: new Date() }
        });
    }

    async updateOrganization(
        id: string,
        data: Partial<Organization>
    ): Promise<Organization | null> {
        return prisma.organization.update({ where: { id }, data });
    }

    async getAllOrganizations(organizationId?: string): Promise<Organization[]> {
        return prisma.organization.findMany(organizationId ? { where: { id: organizationId } } : {});
    }

    async getOrganizations(params: GetOrganizationsParams): Promise<Organization[]> {
        const { page, limit, search } = params;
        const where = search
            ? { name: { contains: search, mode: 'insensitive' as const } }
            : {};
        const skip = page != null && limit != null ? (page - 1) * limit : undefined;
        return prisma.organization.findMany({ where, skip, take: limit });
    }

    async deleteOrganization(id: string): Promise<void> {
        const [sessionCount, vehicleCount, userCount] = await Promise.all([
            prisma.session.count({ where: { organizationId: id } }),
            prisma.vehicle.count({ where: { organizationId: id } }),
            prisma.user.count({ where: { organizationId: id } })
        ]);
        if (sessionCount > 0 || vehicleCount > 0 || userCount > 0) {
            throw new Error(
                `Root delete blocked: Organization has ${sessionCount} sessions, ${vehicleCount} vehicles, ${userCount} users. Use clean-all-org-data script for controlled removal.`
            );
        }
        await prisma.organization.delete({ where: { id } });
    }

    async getOrganizationConfig(id: string): Promise<unknown> {
        return prisma.organizationConfig.findUnique({
            where: { organizationId: id }
        });
    }

    async updateOrganizationConfig(id: string, config: Record<string, unknown>): Promise<void> {
        await prisma.organizationConfig.upsert({
            where: { organizationId: id },
            create: { organizationId: id, ...config } as never,
            update: config as never
        });
    }

    async getOrganizationUsers(id: string): Promise<unknown[]> {
        return prisma.user.findMany({ where: { organizationId: id } });
    }

    async addOrganizationUser(id: string, userData: Record<string, unknown>): Promise<unknown> {
        return prisma.user.create({
            data: { ...userData, organizationId: id } as never
        });
    }

    async removeOrganizationUser(id: string, userId: string): Promise<void> {
        await prisma.user.updateMany({
            where: { id: userId, organizationId: id },
            data: { organizationId: null }
        });
    }

    async getOrganizationVehicles(id: string): Promise<unknown[]> {
        return prisma.vehicle.findMany({ where: { organizationId: id } });
    }

    async getOrganizationVehicleStats(id: string): Promise<unknown> {
        const count = await prisma.vehicle.count({ where: { organizationId: id } });
        return { total: count };
    }

    async getOrganizationEvents(id: string, params: GetOrganizationEventsParams): Promise<unknown[]> {
        const { startDate, endDate, type } = params;
        const where: { organizationId: string; timestamp?: { gte?: Date; lte?: Date }; type?: import('@prisma/client').EventType } = { organizationId: id };
        if (startDate || endDate) {
            where.timestamp = {};
            if (startDate) where.timestamp.gte = startDate;
            if (endDate) where.timestamp.lte = endDate;
        }
        if (type) where.type = type as import('@prisma/client').EventType;
        return prisma.event.findMany({ where, take: 500 });
    }

    async getOrganizationEventStats(id: string, params: DateRangeParams): Promise<unknown> {
        const where: { organizationId: string; timestamp?: { gte?: Date; lte?: Date } } = { organizationId: id };
        if (params.startDate || params.endDate) {
            where.timestamp = {};
            if (params.startDate) where.timestamp.gte = params.startDate;
            if (params.endDate) where.timestamp.lte = params.endDate;
        }
        const count = await prisma.event.count({ where });
        return { total: count };
    }

    async getOrganizationStabilityReport(id: string, _params: DateRangeParams): Promise<unknown> {
        const sessionCount = await prisma.session.count({ where: { organizationId: id } });
        return { sessions: sessionCount };
    }

    async getOrganizationPerformanceReport(id: string, _params: DateRangeParams): Promise<unknown> {
        return { organizationId: id };
    }

    async getOrganizationMaintenanceReport(id: string, _params: DateRangeParams): Promise<unknown> {
        return { organizationId: id };
    }

    async getOrganizationCustomReport(
        id: string,
        _params: { startDate: Date; endDate: Date; metrics: string[] }
    ): Promise<unknown> {
        return { organizationId: id };
    }

    async getOrganizationBilling(id: string): Promise<unknown> {
        return { organizationId: id, amount: 0 };
    }

    async getOrganizationInvoices(id: string, _params: DateRangeParams): Promise<unknown[]> {
        return [];
    }

    async getOrganizationUsage(id: string, _params: DateRangeParams): Promise<unknown> {
        return { organizationId: id };
    }
}

export const organizationService = new OrganizationService();
