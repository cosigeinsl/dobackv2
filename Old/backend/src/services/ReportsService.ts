import { Prisma, ReportStatus } from '@prisma/client';
import { prisma } from '../utils/db';

export class ReportsService {
    async createReport(data: {
        id: string;
        organizationId: string;
        userId: string;
        params: object;
        expiresAt: Date;
    }) {
        return prisma.report.create({
            data: {
                id: data.id,
                Organization: { connect: { id: data.organizationId } },
                User: { connect: { id: data.userId } },
                status: 'PENDING',
                params: data.params,
                expiresAt: data.expiresAt,
                updatedAt: new Date()
            }
        });
    }

    async createReportReady(data: {
        id: string;
        organizationId: string;
        userId: string;
        filePath: string;
        sizeBytes: number;
        params: object;
        expiresAt: Date;
    }) {
        return prisma.report.create({
            data: {
                id: data.id,
                Organization: { connect: { id: data.organizationId } },
                User: { connect: { id: data.userId } },
                status: 'READY',
                filePath: data.filePath,
                sizeBytes: data.sizeBytes,
                params: data.params,
                expiresAt: data.expiresAt,
                updatedAt: new Date()
            }
        });
    }

    async getReportHistory(params: {
        where: Prisma.ReportWhereInput;
        limit: number;
        offset: number;
    }) {
        const [reports, total] = await Promise.all([
            prisma.report.findMany({
                where: params.where,
                orderBy: { createdAt: 'desc' },
                take: params.limit,
                skip: params.offset
            }),
            prisma.report.count({ where: params.where })
        ]);
        return { reports, total };
    }

    async getReport(id: string, organizationId: string) {
        return prisma.report.findFirst({ where: { id, organizationId } });
    }

    async getReportReady(id: string, organizationId: string) {
        return prisma.report.findFirst({
            where: { id, organizationId, status: 'READY' }
        });
    }

    async getReportCancellable(id: string, organizationId: string) {
        return prisma.report.findFirst({
            where: { id, organizationId, status: { in: ['PENDING'] } }
        });
    }

    async cancelReport(id: string) {
        return prisma.report.update({ where: { id }, data: { status: 'FAILED' } });
    }

    async markReportReady(id: string, filePath: string, sizeKB: number) {
        return prisma.report.update({
            where: { id },
            data: { status: 'READY', filePath, sizeBytes: sizeKB * 1024 }
        });
    }

    async markReportFailed(id: string) {
        return prisma.report.update({ where: { id }, data: { status: 'FAILED' } });
    }

    async getReportStats(where: Prisma.ReportWhereInput) {
        const [total, byStatus, byModule, recent] = await Promise.all([
            prisma.report.count({ where }),
            prisma.report.groupBy({ by: ['status'], where, _count: { status: true } }),
            prisma.report.groupBy({ by: ['params'], where, _count: { params: true } }),
            prisma.report.findMany({ where, orderBy: { createdAt: 'desc' }, take: 5 })
        ]);
        return { total, byStatus, byModule, recent };
    }

    async getSessionsForReport(where: Prisma.SessionWhereInput, options: { includeVehicle?: boolean; includeStability?: boolean; take?: number }) {
        return prisma.session.findMany({
            where,
            include: {
                ...(options.includeVehicle ? { Vehicle: true } : {}),
                ...(options.includeStability ? { StabilityMeasurement: true } : {})
            },
            orderBy: { startTime: 'desc' },
            take: options.take ?? 100
        });
    }

    async getPanelStats(where: Prisma.SessionWhereInput, organizationId: string) {
        const [sessions, vehicles, totalSessions, totalKm] = await Promise.all([
            prisma.session.findMany({
                where,
                include: { Vehicle: true },
                orderBy: { startTime: 'desc' },
                take: 50
            }),
            prisma.vehicle.findMany({ where: { organizationId }, take: 100 }),
            prisma.session.count({ where }),
            prisma.session.aggregate({ where, _sum: { matcheddistance: true } })
        ]);
        return { sessions, vehicles, totalSessions, totalKm };
    }

    async getComparativeOrgData(orgIds: string[], dateFilter: Prisma.SessionWhereInput) {
        const orgData = await Promise.all(
            orgIds.map(async (orgId) => {
                const [sessions, vehicles] = await Promise.all([
                    prisma.session.findMany({
                        where: { ...dateFilter, organizationId: orgId },
                        include: { Vehicle: true }
                    }),
                    prisma.vehicle.findMany({ where: { organizationId: orgId } })
                ]);
                return { orgId, sessions, vehicles };
            })
        );
        const organizations = await prisma.organization.findMany({
            where: { id: { in: orgIds } },
            select: { id: true, name: true }
        });
        return { orgData, organizations };
    }

    async getOrganization(organizationId: string) {
        return prisma.organization.findUnique({
            where: { id: organizationId },
            select: { name: true }
        });
    }

    async getVehiclesForReport(organizationId: string, vehicleIds?: string[]) {
        return prisma.vehicle.findMany({
            where: {
                organizationId,
                ...(vehicleIds?.length ? { id: { in: vehicleIds } } : {})
            },
            select: { id: true, name: true, licensePlate: true },
            take: 50
        });
    }

    async getSessionsMetrics(sessionIds: string[]) {
        return prisma.session.findMany({
            where: { id: { in: sessionIds } },
            select: { id: true, vehicleId: true, matcheddistance: true, matchedduration: true }
        });
    }

    async getStabilityEventGroups(sessionIds: string[]) {
        return prisma.stability_events.groupBy({
            by: ['session_id'],
            where: { session_id: { in: sessionIds } },
            _count: { id: true }
        });
    }

    async getSessionsForWebfleet(where: Prisma.SessionWhereInput) {
        return prisma.session.findMany({
            where,
            include: { Vehicle: true },
            orderBy: { startTime: 'desc' }
        });
    }

    async findReadyReport(id: string, organizationId: string) {
        return prisma.report.findFirst({
            where: { id, organizationId, status: 'READY' }
        });
    }
}

export const reportsService = new ReportsService();
