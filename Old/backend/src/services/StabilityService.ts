import { prisma } from '../lib/prisma';

export class StabilityService {
    async findVehicleByOrg(vehicleId: string, organizationId: string) {
        return prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } });
    }

    async getSessionsWithStabilityByVehicle(params: {
        vehicleId: string;
        organizationId: string;
        limit: number;
        offset: number;
    }) {
        return prisma.session.findMany({
            where: {
                vehicleId: params.vehicleId,
                organizationId: params.organizationId,
                StabilityMeasurement: { some: {} }
            },
            include: {
                Vehicle: { select: { id: true, name: true, licensePlate: true, type: true } },
                _count: { select: { StabilityMeasurement: true, GpsMeasurement: true, stability_events: true } }
            },
            orderBy: { startTime: 'desc' },
            take: params.limit,
            skip: params.offset
        });
    }

    async countSessionsWithStability(vehicleId: string, organizationId: string) {
        return prisma.session.count({
            where: { vehicleId, organizationId, StabilityMeasurement: { some: {} } }
        });
    }

    async getSessionsFiltered(where: Record<string, unknown>, limit: number, offset: number) {
        return prisma.session.findMany({
            where,
            include: {
                Vehicle: { select: { id: true, name: true, licensePlate: true } },
                _count: { select: { StabilityMeasurement: true, GpsMeasurement: true, stability_events: true } }
            },
            orderBy: { startTime: 'desc' },
            take: limit,
            skip: offset
        });
    }

    async countSessionsFiltered(where: Record<string, unknown>) {
        return prisma.session.count({ where });
    }

    async getSessionWithVehicleAndCount(id: string, organizationId: string) {
        return prisma.session.findFirst({
            where: { id, organizationId },
            include: {
                Vehicle: { select: { id: true, name: true, licensePlate: true, type: true } },
                _count: { select: { StabilityMeasurement: true, GpsMeasurement: true, stability_events: true } }
            }
        });
    }

    async getSessionWithVehicle(id: string, organizationId: string) {
        return prisma.session.findFirst({
            where: { id, organizationId },
            include: { Vehicle: { select: { id: true, name: true } } }
        });
    }

    async getSessionBasic(id: string, organizationId: string) {
        return prisma.session.findFirst({ where: { id, organizationId } });
    }

    async getSessionIdOnly(id: string, organizationId: string) {
        return prisma.session.findFirst({ where: { id, organizationId }, select: { id: true } });
    }

    async countStabilityMeasurements(sessionId: string) {
        return prisma.stabilityMeasurement.count({ where: { sessionId } });
    }

    async getAllStabilityMeasurements(sessionId: string) {
        return prisma.stabilityMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' }
        });
    }

    async getStabilityMeasurementsSampled(sessionId: string, limit: number) {
        return prisma.stabilityMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' },
            take: limit
        });
    }

    async getGpsMeasurements(sessionId: string) {
        return prisma.gpsMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' }
        });
    }

    async getStabilityEventsBySession(sessionId: string, organizationId: string) {
        return prisma.stability_events.findMany({
            where: { session_id: sessionId, Session: { organizationId } },
            orderBy: { timestamp: 'asc' }
        });
    }

    async getStabilityEventsSimple(sessionId: string) {
        return prisma.stability_events.findMany({
            where: { session_id: sessionId },
            orderBy: { timestamp: 'asc' }
        });
    }

    async countSessionsByOrg(organizationId: string) {
        return prisma.session.count({ where: { organizationId } });
    }

    async groupStabilityEventsBySeverity(organizationId: string) {
        return prisma.stability_events.groupBy({
            by: ['severity'],
            where: { Session: { organizationId } },
            _count: { id: true }
        });
    }

    async countStabilityEvents(organizationId: string) {
        return prisma.stability_events.count({ where: { Session: { organizationId } } });
    }

    async countCriticalStabilityEvents(organizationId: string) {
        return prisma.stability_events.count({
            where: { Session: { organizationId }, severity: { in: ['critical', 'high'] } }
        });
    }

    async getSessionsForComparison(sessionIds: string[], organizationId: string) {
        return prisma.session.findMany({
            where: { id: { in: sessionIds }, organizationId },
            include: {
                Vehicle: { select: { id: true, name: true } },
                _count: { select: { StabilityMeasurement: true, stability_events: true } }
            }
        });
    }

    async getVehiclesWithSessionCount(organizationId: string) {
        return prisma.vehicle.findMany({
            where: { organizationId },
            select: { id: true, name: true, _count: { select: { Session: true } } }
        });
    }

    async getRecentStabilityEvents(sessionId: string) {
        return prisma.stability_events.findMany({
            where: { session_id: sessionId },
            orderBy: { timestamp: 'desc' },
            take: 10,
            select: { id: true, type: true, severity: true, timestamp: true, lat: true, lon: true }
        });
    }

    async getHeatmapEvents(where: Record<string, unknown>) {
        return prisma.stability_events.findMany({
            where,
            include: { Session: { include: { Vehicle: true } } },
            orderBy: { timestamp: 'desc' },
            take: 1000
        });
    }

    async deleteStabilityEvents(sessionId: string) {
        return prisma.stability_events.deleteMany({ where: { session_id: sessionId } });
    }
}

export const stabilityService = new StabilityService();
