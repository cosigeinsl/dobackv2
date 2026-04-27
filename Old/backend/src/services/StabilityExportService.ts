import { prisma } from '../lib/prisma';

export class StabilityExportService {
    async getSessionWithVehicle(sessionId: string) {
        return prisma.session.findUnique({
            where: { id: sessionId },
            include: { Vehicle: true }
        });
    }

    async getStabilityEvents(sessionId: string, eventType?: string) {
        return prisma.stability_events.findMany({
            where: { session_id: sessionId, ...(eventType ? { type: eventType } : {}) },
            orderBy: { timestamp: 'asc' }
        });
    }

    async getGpsSpeedSeries(sessionId: string) {
        return prisma.gpsMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' },
            select: { timestamp: true, speed: true }
        });
    }

    async getSiSeries(sessionId: string) {
        return prisma.stabilityMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' },
            select: { timestamp: true, si: true }
        });
    }

    async getCanSeries(sessionId: string) {
        return prisma.canMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' },
            select: { timestamp: true, engineRpm: true }
        });
    }

    async getMaxSpeed(sessionId: string) {
        return prisma.gpsMeasurement.aggregate({
            where: { sessionId },
            _max: { speed: true }
        });
    }

    async getAvgSI(sessionId: string) {
        return prisma.stabilityMeasurement.aggregate({
            where: { sessionId },
            _avg: { si: true }
        });
    }
}

export const stabilityExportService = new StabilityExportService();
