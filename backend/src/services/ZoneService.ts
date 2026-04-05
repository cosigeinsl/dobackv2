import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';

export class ZoneService {
    async getZones(organizationId: string, includeCount: boolean) {
        return prisma.zone.findMany({
            where: { organizationId },
            ...(includeCount ? {
                include: {
                    Park: { select: { id: true, name: true } },
                    _count: { select: { Event: true, Session: true } }
                }
            } : {})
        });
    }

    async getZone(id: string, organizationId: string) {
        return prisma.zone.findFirst({ where: { id, organizationId } });
    }

    async createZone(data: {
        name: string;
        type: string;
        geometry: Prisma.InputJsonValue;
        parkId?: string;
        organizationId: string;
    }) {
        return prisma.zone.create({
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            data: data as any
        });
    }

    async updateZone(id: string, data: { name?: string; type?: string; geometry?: unknown; parkId?: string }) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        return prisma.zone.update({ where: { id }, data: data as any });
    }

    async deleteZone(id: string) {
        return prisma.zone.delete({ where: { id } });
    }
}

export const zoneService = new ZoneService();
