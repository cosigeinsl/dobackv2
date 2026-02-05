import { EventSeverity, EventType } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { AppError } from './error';

interface ReportConfig {
    startDate: Date;
    endDate: Date;
    vehicleId?: string;
    organizationId?: string;
    type: 'stability' | 'maintenance' | 'activity';
}

interface VehicleInfo {
    id: string;
    name: string;
}

type EventWithVehicle = Awaited<ReturnType<typeof prisma.event.findMany>>[number] & {
    EventVehicle: { vehicleId: string; Vehicle: VehicleInfo }[];
};

// Generar reporte de estabilidad (Event: type STABILITY; vehículo/descripción vía EventVehicle y displayData)
const generateStabilityReport = async (config: ReportConfig) => {
    const events = await prisma.event.findMany({
        where: {
            type: EventType.STABILITY,
            createdAt: {
                gte: config.startDate,
                lte: config.endDate
            },
            ...(config.vehicleId && { EventVehicle: { some: { vehicleId: config.vehicleId } } }),
            ...(config.organizationId && { organizationId: config.organizationId })
        },
        include: {
            EventVehicle: { include: { Vehicle: { select: { id: true, name: true } } } }
        },
        orderBy: { createdAt: 'asc' }
    });

    const stabilityData = (events as EventWithVehicle[])
        .map((event) => {
            const description =
                (event.displayData as Record<string, unknown>)?.description as string | undefined;
            if (!description) return null;
            const matches = description.match(/LTR: ([\d.]+), SSF: ([\d.]+), DRS: ([\d.]+)/);
            const vehicleId = event.EventVehicle[0]?.vehicleId ?? '';
            const vehicleName = event.EventVehicle[0]?.Vehicle?.name ?? '';
            return matches
                ? {
                    timestamp: event.createdAt,
                    vehicleId,
                    vehicleName,
                    metrics: {
                        ltr: parseFloat(matches[1]),
                        ssf: parseFloat(matches[2]),
                        drs: parseFloat(matches[3])
                    }
                }
                : null;
        })
        .filter((data): data is NonNullable<typeof data> => data !== null);

    // Calcular estadísticas
    const stats = stabilityData.reduce(
        (acc, data) => {
            acc.ltr.values.push(data.metrics.ltr);
            acc.ssf.values.push(data.metrics.ssf);
            acc.drs.values.push(data.metrics.drs);
            return acc;
        },
        {
            ltr: { values: [] as number[] },
            ssf: { values: [] as number[] },
            drs: { values: [] as number[] }
        }
    );

    const calculateStats = (values: number[]) => ({
        min: Math.min(...values),
        max: Math.max(...values),
        avg: values.reduce((a, b) => a + b, 0) / values.length
    });

    return {
        period: {
            start: config.startDate,
            end: config.endDate
        },
        data: stabilityData,
        statistics: {
            ltr: calculateStats(stats.ltr.values),
            ssf: calculateStats(stats.ssf.values),
            drs: calculateStats(stats.drs.values),
            totalEvents: events.length
        }
    };
};

// Generar reporte de mantenimiento (Event: EventVehicle + displayData)
const generateMaintenanceReport = async (config: ReportConfig) => {
    const events = await prisma.event.findMany({
        where: {
            type: EventType.MAINTENANCE,
            createdAt: {
                gte: config.startDate,
                lte: config.endDate
            },
            ...(config.vehicleId && { EventVehicle: { some: { vehicleId: config.vehicleId } } }),
            ...(config.organizationId && { organizationId: config.organizationId })
        },
        include: {
            EventVehicle: { include: { Vehicle: { select: { id: true, name: true } } } }
        },
        orderBy: { createdAt: 'asc' }
    });

    const eventsWithV = events as (typeof events[number] & { EventVehicle: { vehicleId: string; Vehicle: VehicleInfo }[] })[];
    const maintenanceByVehicle = eventsWithV.reduce((acc, event) => {
        const vehicleId = event.EventVehicle[0]?.vehicleId ?? '';
        if (!vehicleId) return acc;
        if (!acc[vehicleId]) {
            acc[vehicleId] = {
                vehicleName: event.EventVehicle[0]?.Vehicle?.name ?? '',
                events: [] as { timestamp: Date; description: string | null; severity: string | null }[]
            };
        }
        const display = event.displayData as Record<string, unknown> | null;
        acc[vehicleId].events.push({
            timestamp: event.createdAt,
            description: (display?.description as string) ?? null,
            severity: (display?.severity as string) ?? null
        });
        return acc;
    }, {} as Record<string, { vehicleName: string; events: { timestamp: Date; description: string | null; severity: string | null }[] }>);

    return {
        period: {
            start: config.startDate,
            end: config.endDate
        },
        data: Object.entries(maintenanceByVehicle).map(([vehicleId, data]) => ({
            vehicleId,
            ...data
        })),
        statistics: {
            totalEvents: events.length,
            byVehicle: Object.entries(maintenanceByVehicle).map(([vehicleId, data]) => ({
                vehicleId,
                vehicleName: data.vehicleName,
                eventCount: data.events.length
            }))
        }
    };
};

// Generar reporte de actividad (Session tiene Vehicle; Event no tiene sessionId, se agrupa por timestamp/EventVehicle)
const generateActivityReport = async (config: ReportConfig) => {
    const sessions = await prisma.session.findMany({
        where: {
            startTime: {
                gte: config.startDate,
                lte: config.endDate
            },
            ...(config.vehicleId && { vehicleId: config.vehicleId })
        },
        include: {
            Vehicle: { select: { id: true, name: true } }
        },
        orderBy: {
            startTime: 'asc'
        }
    });

    const sessionIds = sessions.map((s) => s.id);
    const eventsInRange = await prisma.event.findMany({
        where: {
            timestamp: {
                gte: config.startDate,
                lte: config.endDate
            },
            ...(config.organizationId && { organizationId: config.organizationId }),
            EventVehicle: config.vehicleId ? { some: { vehicleId: config.vehicleId } } : undefined
        },
        include: { EventVehicle: { select: { vehicleId: true } } }
    });

    const eventsByVehicleSession = new Map<string, typeof eventsInRange>();
    for (const event of eventsInRange) {
        const vid = event.EventVehicle[0]?.vehicleId ?? '';
        if (!eventsByVehicleSession.has(vid)) eventsByVehicleSession.set(vid, []);
        eventsByVehicleSession.get(vid)!.push(event);
    }

    const activityData = sessions.map((session) => {
        const vehicleId = session.vehicleId;
        const vehicleEvents = eventsByVehicleSession.get(vehicleId) ?? [];
        const byType = vehicleEvents.reduce((acc: Record<string, number>, e) => {
            acc[e.type] = (acc[e.type] || 0) + 1;
            return acc;
        }, {});
        return {
            sessionId: session.id,
            vehicleId,
            vehicleName: session.Vehicle?.name ?? '',
            startTime: session.startTime,
            endTime: session.endTime,
            duration: session.endTime
                ? (session.endTime.getTime() - session.startTime.getTime()) / (1000 * 60 * 60)
                : null,
            events: {
                total: vehicleEvents.length,
                byType
            }
        };
    });

    const totalDuration = activityData.reduce((acc, session) => acc + (session.duration || 0), 0);

    return {
        period: {
            start: config.startDate,
            end: config.endDate
        },
        data: activityData,
        statistics: {
            totalSessions: sessions.length,
            totalDuration,
            averageDuration: sessions.length ? totalDuration / sessions.length : 0,
            byVehicle: activityData.reduce(
                (acc, session) => {
                    const vehicleId = session.vehicleId;
                    if (!acc[vehicleId]) {
                        acc[vehicleId] = {
                            vehicleName: session.vehicleName,
                            sessions: 0,
                            totalDuration: 0
                        };
                    }
                    acc[vehicleId].sessions++;
                    acc[vehicleId].totalDuration += session.duration || 0;
                    return acc;
                },
                {} as Record<string, { vehicleName: string; sessions: number; totalDuration: number }>
            )
        }
    };
};

// Middleware para generar reportes
export const reportGeneratorMiddleware = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    try {
        const config: ReportConfig = {
            startDate: new Date(req.query.startDate as string),
            endDate: new Date(req.query.endDate as string),
            vehicleId: req.query.vehicleId != null ? String(req.query.vehicleId) : undefined,
            organizationId:
                req.query.organizationId != null ? String(req.query.organizationId) : undefined,
            type: req.query.type as 'stability' | 'maintenance' | 'activity'
        };

        // Validar fechas
        if (isNaN(config.startDate.getTime()) || isNaN(config.endDate.getTime())) {
            throw new AppError('Fechas inválidas', 400);
        }

        // Generar reporte según el tipo
        let report;
        switch (config.type) {
            case 'stability':
                report = await generateStabilityReport(config);
                break;
            case 'maintenance':
                report = await generateMaintenanceReport(config);
                break;
            case 'activity':
                report = await generateActivityReport(config);
                break;
            default:
                throw new AppError('Tipo de reporte inválido', 400);
        }

        // Almacenar reporte en la respuesta
        (req as any).report = report;
        next();
    } catch (error) {
        next(error);
    }
};
