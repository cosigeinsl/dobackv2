import { EventSeverity, EventType } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { AppError } from './error';

interface SearchConfig {
    query: string;
    type?: 'vehicle' | 'event' | 'session' | 'all';
    organizationId?: string;
    limit?: number;
    offset?: number;
}

interface SearchResult {
    total: number;
    results: any[];
    type: string;
}

// Buscar vehículos (Vehicle: licensePlate; _count Session/EventVehicle)
const searchVehicles = async (config: SearchConfig): Promise<SearchResult> => {
    const vehicles = await prisma.vehicle.findMany({
        where: {
            OR: [
                { name: { contains: config.query } },
                { model: { contains: config.query } },
                { licensePlate: { contains: config.query } }
            ],
            ...(config.organizationId && { organizationId: config.organizationId })
        },
        skip: config.offset || 0,
        take: config.limit || 10,
        include: {
            _count: {
                select: {
                    Session: true,
                    EventVehicle: true
                }
            }
        }
    });

    const total = await prisma.vehicle.count({
        where: {
            OR: [
                { name: { contains: config.query } },
                { model: { contains: config.query } },
                { licensePlate: { contains: config.query } }
            ],
            ...(config.organizationId && { organizationId: config.organizationId })
        }
    });

    return {
        total,
        results: vehicles,
        type: 'vehicle'
    };
};

// Buscar eventos (Event: sin description/severity en schema; filtrar por type y/o displayData)
const searchEvents = async (config: SearchConfig): Promise<SearchResult> => {
    const events = await prisma.event.findMany({
        where: {
            OR: [
                { type: { equals: config.query as EventType } }
            ],
            ...(config.organizationId && { organizationId: config.organizationId })
        },
        skip: config.offset || 0,
        take: config.limit || 10,
        include: {
            EventVehicle: { include: { Vehicle: true } }
        },
        orderBy: {
            createdAt: 'desc'
        }
    });

    const total = await prisma.event.count({
        where: {
            OR: [
                { type: { equals: config.query as EventType } }
            ],
            ...(config.organizationId && { organizationId: config.organizationId })
        }
    });

    return {
        total,
        results: events,
        type: 'event'
    };
};

// Buscar sesiones (Session: Vehicle con V mayúscula; Event no tiene sessionId)
const searchSessions = async (config: SearchConfig): Promise<SearchResult> => {
    const whereSession: { OR: unknown[]; Vehicle?: { organizationId: string } } = {
        OR: [
            { status: { equals: config.query as never } },
            {
                Vehicle: {
                    OR: [
                        { name: { contains: config.query } },
                        { licensePlate: { contains: config.query } }
                    ]
                }
            }
        ]
    };
    if (config.organizationId) {
        whereSession.Vehicle = { organizationId: config.organizationId };
    }
    const sessions = await prisma.session.findMany({
        where: whereSession,
        skip: config.offset || 0,
        take: config.limit || 10,
        include: {
            Vehicle: true
        },
        orderBy: {
            startTime: 'desc'
        }
    });

    const total = await prisma.session.count({
        where: whereSession
    });

    return {
        total,
        results: sessions,
        type: 'session'
    };
};

// Middleware de búsqueda. En rutas autenticadas usar req.orgId/req.user; no confiar en query para organizationId.
export const searchMiddleware = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const organizationId =
            (req as any).orgId ?? (req as any).user?.organizationId ?? (req.query.organizationId != null ? String(req.query.organizationId) : undefined);
        const config: SearchConfig = {
            query: String(req.query.q ?? ''),
            type: req.query.type as 'vehicle' | 'event' | 'session' | 'all',
            organizationId,
            limit: req.query.limit != null ? parseInt(String(req.query.limit), 10) : 10,
            offset: req.query.offset != null ? parseInt(String(req.query.offset), 10) : 0
        };

        if (!config.query) {
            throw new AppError('Término de búsqueda requerido', 400);
        }

        let results: SearchResult[];

        if (!config.type || config.type === 'all') {
            // Buscar en todos los tipos
            results = await Promise.all([
                searchVehicles(config),
                searchEvents(config),
                searchSessions(config)
            ]);
        } else {
            // Buscar en un tipo específico
            switch (config.type) {
                case 'vehicle':
                    results = [await searchVehicles(config)];
                    break;
                case 'event':
                    results = [await searchEvents(config)];
                    break;
                case 'session':
                    results = [await searchSessions(config)];
                    break;
                default:
                    throw new AppError('Tipo de búsqueda inválido', 400);
            }
        }

        // Almacenar resultados en la respuesta
        (req as any).searchResults = results;
        next();
    } catch (error) {
        next(error);
    }
};
