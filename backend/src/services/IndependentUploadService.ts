import { prisma } from '../lib/prisma';

export class IndependentUploadService {
    async findVehicleByOrg(vehicleId: string, organizationId: string) {
        return prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } });
    }

    async getActiveVehicles(organizationId: string) {
        return prisma.vehicle.findMany({ where: { organizationId, active: true } });
    }

    async getRecentSessions(vehicleId: string, organizationId: string) {
        return prisma.session.findMany({
            where: { vehicleId, organizationId },
            orderBy: { createdAt: 'desc' },
            take: 10,
            include: {
                _count: {
                    select: {
                        GpsMeasurement: true,
                        StabilityMeasurement: true,
                        CanMeasurement: true,
                        RotativoMeasurement: true
                    }
                }
            }
        });
    }

    async getDataStats(vehicleId: string, organizationId: string) {
        return prisma.$transaction([
            prisma.gpsMeasurement.count({
                where: { Session: { vehicleId, organizationId } }
            }),
            prisma.stabilityMeasurement.count({
                where: { Session: { vehicleId, organizationId } }
            }),
            prisma.canMeasurement.count({
                where: { Session: { vehicleId, organizationId } }
            }),
            prisma.rotativoMeasurement.count({
                where: { Session: { vehicleId, organizationId } }
            })
        ]);
    }

    async getGlobalStats(organizationId: string) {
        return prisma.$transaction([
            prisma.vehicle.count({ where: { organizationId, active: true } }),
            prisma.session.count({ where: { organizationId } }),
            prisma.gpsMeasurement.count({ where: { Session: { organizationId } } }),
            prisma.stabilityMeasurement.count({ where: { Session: { organizationId } } }),
            prisma.canMeasurement.count({ where: { Session: { organizationId } } }),
            prisma.rotativoMeasurement.count({ where: { Session: { organizationId } } })
        ]);
    }

    async getTopVehiclesBySession(organizationId: string, take: number) {
        return prisma.session.groupBy({
            by: ['vehicleId'],
            where: { organizationId },
            _count: { id: true },
            orderBy: { _count: { id: 'desc' } },
            take
        });
    }

    async getVehicleNames(vehicleIds: string[], organizationId: string) {
        return prisma.vehicle.findMany({
            where: { id: { in: vehicleIds }, organizationId },
            select: { id: true, name: true }
        });
    }
}

export const independentUploadService = new IndependentUploadService();
