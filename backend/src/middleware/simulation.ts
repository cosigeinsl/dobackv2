import { EventStatus, EventType } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { AppError } from './error';

interface SimulationConfig {
    duration: number; // Duración en segundos
    interval: number; // Intervalo en milisegundos
    vehicleId: string;
    sessionId: string;
    patterns: {
        ltr: {
            base: number;
            variation: number;
            trend?: number;
        };
        ssf: {
            base: number;
            variation: number;
            trend?: number;
        };
        drs: {
            base: number;
            variation: number;
            trend?: number;
        };
    };
}

// Middleware para iniciar simulación
export const simulationStartMiddleware = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const config: SimulationConfig = req.body;

        // Verificar vehículo
        const vehicle = await prisma.vehicle.findUnique({
            where: { id: config.vehicleId },
            select: { organizationId: true }
        });

        if (!vehicle) {
            throw new AppError('Vehículo no encontrado', 404);
        }

        const userId = (req as any).user?.id ?? '';
        const session = await prisma.session.create({
            data: {
                vehicleId: config.vehicleId,
                userId,
                organizationId: vehicle.organizationId,
                startTime: new Date(),
                status: 'ACTIVE',
                updatedAt: new Date(),
                sequence: 0,
                sessionNumber: 0,
                type: 'ROUTINE',
                source: 'simulation',
                trainingMetadata: { isSimulation: true } as object
            }
        });

        const simulationInterval = setInterval(async () => {
            try {
                const time = (Date.now() - session.startTime.getTime()) / 1000;
                if (time >= config.duration) {
                    clearInterval(simulationInterval);
                    await prisma.session.update({
                        where: { id: session.id },
                        data: {
                            status: 'COMPLETED',
                            endTime: new Date(),
                            updatedAt: new Date()
                        }
                    });
                    return;
                }

                const simData = config.patterns;
                const displayData = {
                    severity: 'MODERADA',
                    description: `Simulación - LTR: ${(simData.ltr.base ?? 0).toFixed(2)}, SSF: ${(simData.ssf.base ?? 0).toFixed(2)}, DRS: ${(simData.drs.base ?? 0).toFixed(2)}`,
                    vehicleId: config.vehicleId
                };
                const event = await prisma.event.create({
                    data: {
                        type: EventType.STABILITY,
                        status: EventStatus.ACTIVE,
                        Organization: { connect: { id: vehicle.organizationId } },
                        timestamp: new Date(),
                        updatedAt: new Date(),
                        data: displayData as object,
                        displayData: displayData as object
                    }
                });
                await prisma.eventVehicle.create({
                    data: { eventId: event.id, vehicleId: config.vehicleId, updatedAt: new Date() }
                });
            } catch (error) {
                logger.error('Error en simulación', { error });
            }
        }, config.interval);

        // Almacenar referencia a la simulación
        (req as any).simulation = {
            sessionId: session.id,
            interval: simulationInterval
        };

        next();
    } catch (error) {
        next(error);
    }
};

// Middleware para detener simulación
export const simulationStopMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const sessionId = req.params.sessionId as string;

        if (!sessionId) {
            throw new AppError('ID de sesión inválido', 400);
        }

        const session = await prisma.session.findFirst({
            where: {
                id: sessionId,
                source: 'simulation'
            }
        });

        if (!session) {
            throw new AppError('Sesión de simulación no encontrada', 404);
        }

        await prisma.session.update({
            where: { id: sessionId },
            data: {
                status: 'COMPLETED',
                endTime: new Date(),
                updatedAt: new Date()
            }
        });

        next();
    } catch (error) {
        next(error);
    }
};

// Middleware para pausar simulación
export const simulationPauseMiddleware = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const sessionId = req.params.sessionId as string;

        if (!sessionId) {
            throw new AppError('ID de sesión inválido', 400);
        }

        const session = await prisma.session.findFirst({
            where: {
                id: sessionId,
                source: 'simulation'
            }
        });

        if (!session) {
            throw new AppError('Sesión de simulación no encontrada', 404);
        }

        await prisma.session.update({
            where: { id: sessionId },
            data: {
                status: 'PAUSED',
                updatedAt: new Date()
            }
        });

        next();
    } catch (error) {
        next(error);
    }
};
