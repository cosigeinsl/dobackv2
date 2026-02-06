import { EventStatus, EventType } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { AppError } from './error';

interface MaintenanceCheck {
    vehicleId: string;
    checkType: string;
    result: boolean;
    details?: Record<string, unknown>;
}

const since30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

// Verificar necesidad de mantenimiento (Vehicle: EventVehicle+Event, Session; IDs string)
const checkMaintenanceNeeded = async (vehicleId: string, organizationId?: string): Promise<MaintenanceCheck[]> => {
    try {
        const vehicle = await prisma.vehicle.findFirst({
            where: {
                id: vehicleId,
                ...(organizationId != null && { organizationId })
            },
            include: {
                EventVehicle: { include: { Event: true } },
                Session: true
            }
        });

        if (!vehicle) {
            throw new AppError('Vehículo no encontrado', 404);
        }

        const maintenanceEvents = vehicle.EventVehicle.filter(
            (ev) =>
                ev.Event &&
                ev.Event.type === EventType.MAINTENANCE &&
                ev.Event.createdAt >= since30Days
        ).length;
        const sessions = vehicle.Session.filter(
            (s) => s.endTime && s.endTime >= since30Days
        );

        const checks: MaintenanceCheck[] = [
            {
                vehicleId,
                checkType: 'EVENT_FREQUENCY',
                result: maintenanceEvents >= 3,
                details: { eventCount: maintenanceEvents, threshold: 3 }
            }
        ];

        const totalOperationTime = sessions.reduce((total, session) => {
            const endTime = session.endTime || new Date();
            return total + (endTime.getTime() - session.startTime.getTime());
        }, 0);

        checks.push({
            vehicleId,
            checkType: 'OPERATION_TIME',
            result: totalOperationTime > 100 * 60 * 60 * 1000,
            details: {
                operationHours: totalOperationTime / (60 * 60 * 1000),
                threshold: 100
            }
        });

        return checks;
    } catch (error) {
        logger.error('Error verificando mantenimiento', { error, vehicleId });
        throw error;
    }
};

// Middleware para verificación de mantenimiento
export const maintenanceCheckMiddleware = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const vehicleId = req.params.vehicleId as string;
        const organizationId = (req as any).orgId ?? (req as any).user?.organizationId;
        if (!vehicleId) {
            throw new AppError('ID de vehículo inválido', 400);
        }

        const checks = await checkMaintenanceNeeded(vehicleId, organizationId);
        const maintenanceNeeded = checks.some((check) => check.result);

        if (maintenanceNeeded) {
            const vehicle = await prisma.vehicle.findFirst({
                where: {
                    id: vehicleId,
                    ...(organizationId != null && { organizationId })
                },
                select: { organizationId: true }
            });

            if (!vehicle) {
                throw new AppError('Vehículo no encontrado', 404);
            }

            const displayData = { severity: 'HIGH', description: 'Mantenimiento requerido', vehicleId };
            const event = await prisma.event.create({
                data: {
                    type: EventType.MAINTENANCE,
                    status: EventStatus.ACTIVE,
                    organizationId: vehicle.organizationId,
                    timestamp: new Date(),
                    updatedAt: new Date(),
                    data: displayData,
                    displayData
                }
            });
            await prisma.eventVehicle.create({
                data: { eventId: event.id, vehicleId, updatedAt: new Date() }
            });
        }

        (req as any).maintenanceChecks = checks;
        next();
    } catch (error) {
        next(error);
    }
};

// Middleware para actualización de mantenimiento (maintenanceRequest no existe en schema; solo crear Event si se completa)
export const maintenanceUpdateMiddleware = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const maintenanceId = req.params.maintenanceId;
        const { status } = req.body;

        if (!maintenanceId) {
            throw new AppError('ID de mantenimiento inválido', 400);
        }

        if (status === 'COMPLETED') {
            const displayData = {
                severity: 'LEVE',
                description: `Mantenimiento #${maintenanceId} completado`
            };
            await prisma.event.create({
                data: {
                    type: EventType.MAINTENANCE,
                    status: EventStatus.RESOLVED,
                    organizationId: '',
                    timestamp: new Date(),
                    updatedAt: new Date(),
                    data: displayData,
                    displayData
                }
            });
        }

        next();
    } catch (error) {
        next(error);
    }
};
