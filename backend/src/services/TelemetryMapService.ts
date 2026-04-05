import { prisma } from '../lib/prisma';

export class TelemetryMapService {
    async getActiveVehicles(organizationId: string) {
        return prisma.vehicle.findMany({
            where: { organizationId, active: true },
            select: { id: true, name: true, licensePlate: true, status: true, parkId: true },
            orderBy: { name: 'asc' }
        });
    }

    async getParks(organizationId: string) {
        return prisma.park.findMany({
            where: { organizationId },
            select: { id: true, name: true, geometry: true },
            orderBy: { name: 'asc' }
        });
    }

    async getZones(organizationId: string) {
        return prisma.zone.findMany({
            where: { organizationId },
            select: { id: true, name: true, type: true, geometry: true, parkId: true },
            orderBy: { name: 'asc' }
        });
    }

    async getRecentSessions(params: {
        organizationId: string;
        vehicleId?: string;
        limit: number;
    }) {
        return prisma.session.findMany({
            where: {
                organizationId: params.organizationId,
                ...(params.vehicleId ? { vehicleId: params.vehicleId } : {})
            },
            include: {
                Vehicle: { select: { name: true, licensePlate: true } },
                _count: { select: { GpsMeasurement: true } }
            },
            orderBy: { startTime: 'desc' },
            take: params.limit
        });
    }

    async getSessionWithVehicle(sessionId: string, organizationId: string) {
        return prisma.session.findFirst({
            where: { id: sessionId, organizationId },
            include: { Vehicle: { select: { name: true, licensePlate: true } } }
        });
    }

    async getGpsMeasurements(sessionId: string) {
        return prisma.gpsMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' }
        });
    }
}

export const telemetryMapService = new TelemetryMapService();
