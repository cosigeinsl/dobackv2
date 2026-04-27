import { PrismaClient, SessionStatus, SessionType } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';



export class SessionService {
    async createSession(sessionData: {
        vehicleId: string;
        userId: string;
        startTime: Date;
        endTime?: Date | null;
        sequence: number;
        sessionNumber: number;
        status?: SessionStatus;
        type?: SessionType;
        organizationId: string;
    }) {
        try {
            const session = await prisma.session.create({
                data: {
                    Vehicle: { connect: { id: sessionData.vehicleId } },
                    User: { connect: { id: sessionData.userId } },
                    Organization: { connect: { id: sessionData.organizationId } },
                    startTime: sessionData.startTime,
                    endTime: sessionData.endTime,
                    sequence: sessionData.sequence,
                    sessionNumber: sessionData.sessionNumber,
                    status: sessionData.status || SessionStatus.ACTIVE,
                    type: sessionData.type || SessionType.ROUTINE,
                    source: 'API',
                    updatedAt: new Date()
                }
            });
            return session;
        } catch (error) {
            logger.error('Error creating session', { sessionData, error });
            throw error;
        }
    }

    async getSessionOrgMap(sessionIds: string[]) {
        return prisma.session.findMany({
            where: { id: { in: sessionIds } },
            select: { id: true, organizationId: true }
        });
    }

    async getLatestSessionByVehicle(vehicleId: string) {
        return prisma.session.findFirst({
            where: { vehicleId },
            orderBy: { sessionNumber: 'desc' }
        });
    }

    async getSessionsByOrg(params: {
        organizationId: string;
        vehicleId?: string;
        startDate?: Date;
        endDate?: Date;
    }) {
        return prisma.session.findMany({
            where: {
                organizationId: params.organizationId,
                ...(params.vehicleId ? { vehicle: { licensePlate: params.vehicleId } } : {}),
                startTime: {
                    gte: params.startDate,
                    lte: params.endDate
                }
            },
            include: {
                StabilityMeasurement: true,
                GpsMeasurement: true,
                CanMeasurement: true,
                Vehicle: true
            },
            orderBy: { startTime: 'desc' }
        });
    }

    async getSessionWithDetails(id: string, organizationId: string) {
        return prisma.session.findFirst({
            where: { id, organizationId },
            include: {
                StabilityMeasurement: {
                    select: {
                        timestamp: true,
                        roll: true,
                        pitch: true,
                        yaw: true,
                        ax: true,
                        ay: true,
                        az: true,
                        gx: true,
                        gy: true,
                        gz: true,
                        accmag: true,
                        si: true
                    }
                },
                GpsMeasurement: true,
                CanMeasurement: true,
                Vehicle: true
            }
        });
    }
}

export const sessionService = new SessionService();
