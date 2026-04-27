import { prisma } from '../lib/prisma';

export class SessionsUploadService {
    async findVehicleByOrg(vehicleId: string, organizationId: string) {
        return prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } });
    }

    async getLastSessionNumber(vehicleId: string) {
        return prisma.session.findFirst({
            where: { vehicleId },
            orderBy: { sessionNumber: 'desc' }
        });
    }

    async createSession(data: {
        vehicleId: string;
        userId: string;
        organizationId: string;
        startTime: Date;
        endTime: Date;
        sessionNumber: number;
    }) {
        return prisma.session.create({
            data: {
                vehicleId: data.vehicleId,
                userId: data.userId,
                organizationId: data.organizationId,
                startTime: data.startTime,
                endTime: data.endTime,
                sessionNumber: data.sessionNumber,
                sequence: 1,
                updatedAt: new Date(),
                source: 'manual'
            }
        });
    }

    async createGpsBatch(data: Array<Record<string, unknown>>) {
        return prisma.gpsMeasurement.createMany({ data: data as never, skipDuplicates: true });
    }

    async createStabilityBatch(data: Array<Record<string, unknown>>) {
        return prisma.stabilityMeasurement.createMany({ data: data as never, skipDuplicates: true });
    }

    async createCanBatch(data: Array<Record<string, unknown>>) {
        return prisma.canMeasurement.createMany({ data: data as never, skipDuplicates: true });
    }

    async createRotativoBatch(data: Array<Record<string, unknown>>) {
        return prisma.rotativoMeasurement.createMany({ data: data as never, skipDuplicates: true });
    }
}

export const sessionsUploadService = new SessionsUploadService();
