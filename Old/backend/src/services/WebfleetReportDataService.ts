import { prisma } from '../lib/prisma';

export class WebfleetReportDataService {
    async createReport(data: {
        filePath: string;
        sizeBytes: number;
        params: object;
        organizationId: string;
        userId: string;
    }) {
        return prisma.report.create({
            data: {
                filePath: data.filePath,
                sizeBytes: data.sizeBytes,
                params: data.params,
                status: 'READY',
                sha256: '',
                expiresAt: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
                updatedAt: new Date(),
                Organization: { connect: { id: data.organizationId } },
                User: { connect: { id: data.userId } }
            }
        });
    }

    async getReport(id: string, organizationId: string) {
        return prisma.report.findFirst({ where: { id, organizationId } });
    }

    async listReports(params: {
        organizationId: string;
        skip: number;
        limit: number;
    }) {
        return Promise.all([
            prisma.report.findMany({
                where: { organizationId: params.organizationId },
                orderBy: { createdAt: 'desc' },
                skip: params.skip,
                take: params.limit,
                select: {
                    id: true, filePath: true, sizeBytes: true,
                    status: true, createdAt: true, expiresAt: true, params: true
                }
            }),
            prisma.report.count({ where: { organizationId: params.organizationId } })
        ]);
    }

    async deleteReport(id: string) {
        return prisma.report.delete({ where: { id } });
    }

    async countSessions(params: {
        organizationId: string;
        start: Date;
        end: Date;
        vehicleIds?: string[];
    }) {
        return prisma.session.count({
            where: {
                organizationId: params.organizationId,
                type: { not: 'TRAINING' },
                startTime: { gte: params.start, lt: params.end },
                ...(params.vehicleIds ? { vehicleId: { in: params.vehicleIds } } : {})
            }
        });
    }

    async getVehiclesWithSessions(params: {
        organizationId: string;
        start: Date;
        end: Date;
        vehicleFilter: Record<string, unknown>;
    }) {
        return prisma.vehicle.findMany({
            where: {
                organizationId: params.organizationId,
                ...params.vehicleFilter,
                Session: { some: { type: { not: 'TRAINING' }, startTime: { gte: params.start, lt: params.end } } }
            },
            select: {
                id: true, licensePlate: true, model: true,
                _count: { select: { Session: { where: { type: { not: 'TRAINING' } } } } }
            }
        });
    }
}

export const webfleetReportDataService = new WebfleetReportDataService();
