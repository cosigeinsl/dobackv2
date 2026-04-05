import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';

export class ParkService {
    async getParks(organizationId: string) {
        return prisma.park.findMany({ where: { organizationId } });
    }

    async getPark(id: string, organizationId: string) {
        return prisma.park.findFirst({ where: { id, organizationId } });
    }

    async createPark(data: {
        name: string;
        identifier: string;
        geometry: Prisma.InputJsonValue;
        organizationId: string;
    }) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return prisma.park.create({ data: data as any });
    }

    async updatePark(id: string, data: { name?: string; identifier?: string; geometry?: unknown }) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return prisma.park.update({ where: { id }, data: data as any });
    }

    async deletePark(id: string) {
        return prisma.park.delete({ where: { id } });
    }
}

export const parkService = new ParkService();
