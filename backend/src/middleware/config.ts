import { EventStatus, EventType } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { AppError } from './error';

interface ConfigItem {
    key: string;
    value: string;
    description?: string;
    organizationId?: string;
    vehicleId?: string;
}

// Obtener configuración (Event usa data/displayData; no description/vehicleId)
const getConfig = async (key: string, organizationId?: string, vehicleId?: string) => {
    const events = await prisma.event.findMany({
        where: {
            type: EventType.CUSTOM,
            ...(organizationId && { organizationId })
        },
        orderBy: { createdAt: 'desc' }
    });
    const config = events.find((e) => (e.data as Record<string, unknown>)?.configKey === key);
    if (!config) return null;
    const data = config.data as Record<string, unknown>;
    const vehicleIdFromData = config.displayData && typeof (config.displayData as Record<string, unknown>).vehicleId === 'string'
        ? (config.displayData as Record<string, unknown>).vehicleId as string
        : undefined;
    if (vehicleId && vehicleIdFromData !== vehicleId) return null;
    return {
        key: String(data?.configKey ?? ''),
        value: String(data?.configValue ?? ''),
        description: data?.configDescription != null ? String(data.configDescription) : undefined,
        organizationId: config.organizationId,
        vehicleId: vehicleIdFromData
    };
};

// Middleware para obtener configuración
export const configGetMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const key = req.params.key as string;
        const organizationId =
            req.query.organizationId != null ? String(req.query.organizationId) : undefined;
        const vehicleId = req.query.vehicleId != null ? String(req.query.vehicleId) : undefined;

        const config = await getConfig(key, organizationId, vehicleId);
        if (!config) {
            throw new AppError('Configuración no encontrada', 404);
        }

        // Almacenar configuración en la respuesta
        (req as any).config = config;
        next();
    } catch (error) {
        next(error);
    }
};

// Middleware para establecer configuración
export const configSetMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const config: ConfigItem = req.body;

        // Validar configuración
        if (!config.key || !config.value) {
            throw new AppError('Configuración inválida', 400);
        }

        const payload = {
            configKey: config.key,
            configValue: config.value,
            configDescription: config.description,
            vehicleId: config.vehicleId
        };
        const orgId = config.organizationId != null ? String(config.organizationId) : '';
        const configEvent = await prisma.event.create({
            data: {
                type: EventType.CUSTOM,
                status: EventStatus.ACTIVE,
                organizationId: orgId,
                timestamp: new Date(),
                updatedAt: new Date(),
                data: payload,
                displayData: payload
            }
        });

        (req as any).config = {
            key: config.key,
            value: config.value,
            description: config.description,
            organizationId: configEvent.organizationId,
            vehicleId: (configEvent.displayData as Record<string, unknown>)?.vehicleId
        };

        next();
    } catch (error) {
        next(error);
    }
};

// Middleware para listar configuración
export const configListMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const organizationId =
            req.query.organizationId != null ? String(req.query.organizationId) : undefined;
        const vehicleId = req.query.vehicleId != null ? String(req.query.vehicleId) : undefined;

        const configEvents = await prisma.event.findMany({
            where: {
                type: EventType.CUSTOM,
                ...(organizationId && { organizationId })
            },
            orderBy: { createdAt: 'desc' }
        });

        const configs = configEvents
            .map((event) => {
                const data = event.data as Record<string, unknown> | null;
                if (!data || data.configKey == null) return null;
                const vId = (event.displayData as Record<string, unknown>)?.vehicleId as string | undefined;
                if (vehicleId && vId !== vehicleId) return null;
                return {
                    key: String(data.configKey),
                    value: String(data.configValue ?? ''),
                    description: data.configDescription != null ? String(data.configDescription) : undefined,
                    organizationId: event.organizationId,
                    vehicleId: vId
                };
            })
            .filter((c): c is NonNullable<typeof c> => c !== null);

        // Almacenar configuraciones en la respuesta
        (req as any).configs = configs;
        next();
    } catch (error) {
        next(error);
    }
};

// Middleware para eliminar configuración
export const configDeleteMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const key = req.params.key as string;
        const organizationId =
            req.query.organizationId != null ? String(req.query.organizationId) : undefined;
        const vehicleId = req.query.vehicleId != null ? String(req.query.vehicleId) : undefined;

        const config = await getConfig(key, organizationId, vehicleId);
        if (!config) {
            throw new AppError('Configuración no encontrada', 404);
        }

        const toDelete = await prisma.event.findMany({
            where: {
                type: EventType.CUSTOM,
                ...(organizationId && { organizationId })
            }
        });
        const ids = toDelete
            .filter((e) => (e.data as Record<string, unknown>)?.configKey === key)
            .map((e) => e.id);
        if (ids.length > 0) {
            await prisma.event.deleteMany({ where: { id: { in: ids } } });
        }

        next();
    } catch (error) {
        next(error);
    }
};
