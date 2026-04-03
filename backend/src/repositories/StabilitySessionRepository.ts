import { SessionStatus, SessionType } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { StabilitySession } from '../types/stability';
import { logger } from '../utils/logger';



export class StabilitySessionRepository {
    async createSession(data: {
        id: string;
        vehicleId: string;
        organizationId: string;
        type: string;
        status: string;
        startTime: Date;
        endTime: Date;
        userId: string;
        sessionNumber: number;
        sequence: number;
    }): Promise<void> {
        await prisma.session.create({
            data: {
                id: data.id,
                vehicleId: data.vehicleId,
                organizationId: data.organizationId,
                type: data.type as SessionType,
                status: data.status as SessionStatus,
                startTime: data.startTime,
                endTime: data.endTime,
                userId: data.userId,
                updatedAt: new Date(),
                sessionNumber: data.sessionNumber,
                sequence: data.sequence,
                source: 'stability',
                trainingMetadata: {}
            }
        });
    }

    async findByVehicleId(vehicleId: string): Promise<StabilitySession[]> {
        // Prisma Session type differs from domain StabilitySession (has nested metrics/events)
        return prisma.session.findMany({
            where: { vehicleId },
            orderBy: { startTime: 'desc' }
        }) as unknown as Promise<StabilitySession[]>;
    }

    async findById(id: string): Promise<StabilitySession | null> {
        // Prisma Session type differs from domain StabilitySession (has nested metrics/events)
        return prisma.session.findUnique({
            where: { id }
        }) as unknown as Promise<StabilitySession | null>;
    }

    async getSessionsByVehicle(vehicleId: string) {
        try {
            const sessions = await prisma.session.findMany({
                where: {
                    vehicleId,
                    type: SessionType.ROUTINE
                },
                include: {
                    StabilityMeasurement: true
                },
                orderBy: {
                    startTime: 'desc'
                }
            });

            return sessions;
        } catch (error) {
            logger.error('Error al obtener sesiones de estabilidad', { error, vehicleId });
            throw error;
        }
    }

    async getSessionById(sessionId: string) {
        try {
            const session = await prisma.session.findUnique({
                where: { id: sessionId },
                include: {
                    StabilityMeasurement: true
                }
            });

            return session;
        } catch (error) {
            logger.error('Error al obtener sesión de estabilidad', { error, sessionId });
            throw error;
        }
    }

    async updateSession(
        sessionId: string,
        data: {
            status?: SessionStatus;
            endTime?: Date;
        }
    ) {
        try {
            const result = await prisma.session.update({
                where: { id: sessionId },
                data
            });

            logger.info('Sesión de estabilidad actualizada', { sessionId: result.id });
            return result;
        } catch (error) {
            logger.error('Error al actualizar sesión de estabilidad', { error, sessionId });
            throw error;
        }
    }

    async deleteSession(sessionId: string) {
        try {
            const result = await prisma.session.delete({
                where: { id: sessionId }
            });

            logger.info('Sesión de estabilidad eliminada', { sessionId: result.id });
            return result;
        } catch (error) {
            logger.error('Error al eliminar sesión de estabilidad', { error, sessionId });
            throw error;
        }
    }
}
