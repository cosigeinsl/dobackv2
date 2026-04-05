import { prisma } from '../lib/prisma';

export class BulkDataService {
    async getOrganizationName(organizationId: string) {
        const org = await prisma.organization.findUnique({
            where: { id: organizationId },
            select: { name: true }
        });
        return org?.name ?? null;
    }

    async findVehicleByName(name: string, organizationId: string) {
        return prisma.vehicle.findFirst({
            where: { name, organizationId }
        });
    }

    async createVehicle(params: {
        name: string;
        organizationId: string;
        userId: string;
    }) {
        return prisma.vehicle.create({
            data: {
                name: params.name,
                organizationId: params.organizationId,
                userId: params.userId,
                model: 'Desconocido',
                licensePlate: 'Sin matrícula',
                identifier: params.name,
                type: 'TRUCK',
                createdAt: new Date(),
                updatedAt: new Date()
            }
        });
    }

    async findSessionByTimeRange(vehicleId: string, startTime: Date, endTime: Date) {
        return prisma.session.findFirst({
            where: {
                vehicleId,
                startTime: {
                    gte: new Date(startTime.getTime() - 5 * 60 * 1000),
                    lte: new Date(startTime.getTime() + 5 * 60 * 1000)
                },
                endTime: {
                    gte: new Date(endTime.getTime() - 5 * 60 * 1000),
                    lte: new Date(endTime.getTime() + 5 * 60 * 1000)
                }
            }
        });
    }
}

export const bulkDataService = new BulkDataService();
