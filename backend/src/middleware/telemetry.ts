import { EventStatus, EventType } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { AppError } from './error';

interface TelemetryData {
    vehicleId: string;
    timestamp: Date;
    data: {
        ltr: number;
        ssf: number;
        drs: number;
        [key: string]: unknown;
    };
}

// Validar datos de telemetría
const validateTelemetryData = (data: Record<string, unknown>): TelemetryData => {
    if (!data.vehicleId || !data.timestamp || !data.data) {
        throw new AppError('Datos de telemetría inválidos', 400);
    }

    const metrics = data.data as Record<string, unknown>;
    if (
        typeof metrics.ltr !== 'number' ||
        typeof metrics.ssf !== 'number' ||
        typeof metrics.drs !== 'number'
    ) {
        throw new AppError('Métricas de estabilidad inválidas', 400);
    }

    return {
        vehicleId: data.vehicleId as string,
        timestamp: new Date(data.timestamp as string | number),
        data: metrics as TelemetryData['data']
    };
};

// Procesar datos de telemetría (organizationId opcional para restricción multi-tenant)
const processTelemetryData = async (data: TelemetryData, organizationId?: string) => {
    try {
        // Verificar si el vehículo existe
        const vehicle = await prisma.vehicle.findFirst({
            where: {
                id: data.vehicleId,
                ...(organizationId != null && { organizationId })
            }
        });

        if (!vehicle) {
            throw new AppError('Vehículo no encontrado', 404);
        }

        // Verificar si hay una sesión activa
        const activeSession = await prisma.session.findFirst({
            where: {
                vehicleId: data.vehicleId,
                status: 'ACTIVE'
            }
        });

        if (!activeSession) {
            throw new AppError('No hay sesión activa para este vehículo', 400);
        }

        const displayDataLtr = {
            severity: 'MODERADA',
            description: 'LTR excede el límite seguro',
            vehicleId: data.vehicleId
        };
        const displayDataSsf = {
            severity: 'GRAVE',
            description: 'SSF por debajo del límite seguro',
            vehicleId: data.vehicleId
        };
        if (data.data.ltr > 0.8) {
            const event = await prisma.event.create({
                data: {
                    type: EventType.STABILITY,
                    status: EventStatus.ACTIVE,
                    Organization: { connect: { id: vehicle.organizationId } },
                    timestamp: new Date(),
                    updatedAt: new Date(),
                    data: displayDataLtr as object,
                    displayData: displayDataLtr as object
                }
            });
            await prisma.eventVehicle.create({
                data: { eventId: event.id, vehicleId: data.vehicleId, updatedAt: new Date() }
            });
        }

        if (data.data.ssf < 1.2) {
            const eventSsf = await prisma.event.create({
                data: {
                    type: EventType.STABILITY,
                    status: EventStatus.ACTIVE,
                    Organization: { connect: { id: vehicle.organizationId } },
                    timestamp: new Date(),
                    updatedAt: new Date(),
                    data: displayDataSsf as object,
                    displayData: displayDataSsf as object
                }
            });
            await prisma.eventVehicle.create({
                data: { eventId: eventSsf.id, vehicleId: data.vehicleId, updatedAt: new Date() }
            });
        }

        // Guardar datos de telemetría
        await prisma.$queryRaw`
            INSERT INTO telemetry (vehicle_id, session_id, timestamp, data)
            VALUES (${data.vehicleId}, ${activeSession.id}, ${data.timestamp}, ${JSON.stringify(
            data.data
        )})
        `;

        return true;
    } catch (error) {
        logger.error('Error procesando telemetría', { error, data });
        throw error;
    }
};

// Middleware para procesar telemetría
export const telemetryMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const telemetryData = validateTelemetryData(req.body);
        const organizationId = req.orgId ?? req.user?.organizationId;
        await processTelemetryData(telemetryData, organizationId);
        next();
    } catch (error) {
        next(error);
    }
};

// Middleware para verificar límites de telemetría
export const telemetryRateLimiter = (req: Request, res: Response, next: NextFunction) => {
    const vehicleId = req.body.vehicleId;
    const key = `telemetry:${vehicleId}`;
    const limit = 100; // Límite de mensajes por minuto
    const window = 60000; // Ventana de tiempo (1 minuto)

    // Aquí iría la lógica de rate limiting
    // Por ahora, simplemente pasamos al siguiente middleware
    next();
};
