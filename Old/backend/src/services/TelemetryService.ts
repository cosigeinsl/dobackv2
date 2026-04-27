import { EventType, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';

export class TelemetryService {
    async getSessionTelemetry(sessionId: string) {
        const can = await prisma.canMeasurement.findMany({ where: { sessionId } });
        const gps = await prisma.gpsMeasurement.findMany({ where: { sessionId } });
        return { can, gps };
    }

    async getSessionsRaw(params: {
        orgId: string;
        take: number;
        skip: number;
        whereClause: string;
        queryParams: (string | number | Date)[];
        paramIdx: number;
    }) {
        // Defense-in-depth: whereClause must only contain safe SQL patterns
        // (column names in quotes, $N params, AND/OR/IN, comparisons)
        if (!/^["a-zA-Z0-9_$,\s()>=<.]+$/.test(params.whereClause)) {
            throw new Error('Invalid whereClause: unsafe characters detected');
        }

        type SessionRow = { id: string; vehicleId: string; organizationId: string; startTime: Date; endTime: Date | null };
        const [sessionRows, totalResult] = await Promise.all([
            prisma.$queryRawUnsafe<SessionRow[]>(
                `SELECT id, "vehicleId", "organizationId", "startTime", "endTime" FROM "Session" WHERE ${params.whereClause} ORDER BY "startTime" DESC LIMIT $${params.paramIdx} OFFSET $${params.paramIdx + 1}`,
                ...params.queryParams,
                params.take,
                params.skip
            ),
            prisma.$queryRawUnsafe<[{ count: bigint }]>(
                `SELECT COUNT(*)::bigint as count FROM "Session" WHERE ${params.whereClause}`,
                ...params.queryParams
            )
        ]);
        return { sessionRows, total: Number(totalResult[0]?.count ?? 0) };
    }

    async getVehiclesByIds(ids: string[]) {
        return prisma.vehicle.findMany({
            where: { id: { in: ids } },
            select: { id: true, name: true, licensePlate: true }
        });
    }

    async getGpsBySessionIds(sessionIds: string[]) {
        return prisma.gpsMeasurement.findMany({
            where: { sessionId: { in: sessionIds } },
            select: { sessionId: true, latitude: true, longitude: true, speed: true, timestamp: true },
            orderBy: [{ sessionId: 'asc' }, { timestamp: 'asc' }],
            take: 100000
        });
    }

    async getGpsCountsBySessionIds(sessionIds: string[]) {
        return prisma.gpsMeasurement.groupBy({
            by: ['sessionId'],
            _count: { id: true },
            where: { sessionId: { in: sessionIds } }
        });
    }

    async getViolationCountsBySessionIds(sessionIds: string[]) {
        return prisma.speedViolation.groupBy({
            by: ['sessionId'],
            _count: { id: true },
            where: { sessionId: { in: sessionIds } }
        });
    }

    async findVehicleByIdentifier(identifier: string, organizationId: string) {
        return prisma.vehicle.findFirst({
            where: { identifier: { equals: identifier, mode: 'insensitive' }, organizationId },
            select: { id: true }
        });
    }

    async getAllSessions(where: Prisma.SessionWhereInput) {
        return prisma.session.findMany({
            where,
            include: {
                Vehicle: { select: { name: true, licensePlate: true, identifier: true } },
                GpsMeasurement: {
                    select: { latitude: true, longitude: true, speed: true, timestamp: true },
                    orderBy: { timestamp: 'asc' },
                    take: 10000
                },
                _count: { select: { GpsMeasurement: true, RotativoMeasurement: true, StabilityMeasurement: true } }
            },
            orderBy: { startTime: 'desc' }
        });
    }

    async getSession(id: string, organizationId: string) {
        return prisma.session.findFirst({
            where: { id, organizationId },
            include: {
                Vehicle: { select: { name: true, licensePlate: true } },
                GpsMeasurement: true,
                _count: true
            }
        });
    }

    async getSessionBasic(id: string, organizationId: string) {
        return prisma.session.findFirst({
            where: { id, organizationId }
        });
    }

    async getSessionSelect(id: string, organizationId: string) {
        return prisma.session.findFirst({
            where: { id, organizationId },
            select: { id: true, startTime: true, endTime: true }
        });
    }

    async getGpsMeasurements(sessionId: string) {
        return prisma.gpsMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' }
        });
    }

    async getGpsOverview(sessionId: string) {
        return prisma.gpsMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' },
            select: { timestamp: true, latitude: true, longitude: true, speed: true, heading: true }
        });
    }

    async getGpsRange(sessionId: string, fromDate: Date, toDate: Date) {
        return prisma.gpsMeasurement.findMany({
            where: { sessionId, timestamp: { gte: fromDate, lte: toDate } },
            orderBy: { timestamp: 'asc' },
            select: { timestamp: true, latitude: true, longitude: true, speed: true, heading: true }
        });
    }

    async getSpeedViolations(where: Prisma.SpeedViolationWhereInput) {
        return prisma.speedViolation.findMany({ where, orderBy: { timestamp: 'asc' } });
    }

    async getEvents(where: Prisma.EventWhereInput) {
        return prisma.event.findMany({
            where,
            include: { EventVehicle: { select: { vehicleId: true } } },
            orderBy: { timestamp: 'desc' }
        });
    }

    async exportSessionToCSV(sessionId: string) {
        return prisma.gpsMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' }
        });
    }

    async getGpsHeatmap(params: {
        start: Date;
        end: Date;
        sessionFilter: { organizationId: string; vehicleId?: { in: string[] } };
        limit: number;
    }) {
        return prisma.gpsMeasurement.findMany({
            where: {
                timestamp: { gte: params.start, lte: params.end },
                Session: params.sessionFilter
            },
            select: { latitude: true, longitude: true, speed: true },
            orderBy: { timestamp: 'desc' },
            take: params.limit
        });
    }

    async getGpsSpeeding(params: {
        start: Date;
        end: Date;
        limitKmh: number;
        sessionFilter: { organizationId: string; vehicleId?: { in: string[] } };
        limit: number;
    }) {
        return prisma.gpsMeasurement.findMany({
            where: {
                timestamp: { gte: params.start, lte: params.end },
                speed: { gt: params.limitKmh },
                Session: params.sessionFilter
            },
            select: {
                id: true,
                latitude: true,
                longitude: true,
                speed: true,
                timestamp: true,
                Session: {
                    select: {
                        id: true,
                        vehicleId: true,
                        Vehicle: { select: { name: true } }
                    }
                }
            },
            orderBy: { timestamp: 'desc' },
            take: params.limit
        });
    }

    async getAvailableDateRows(params: {
        whereClause: string;
        queryParams: (string | number | Date)[];
    }) {
        return prisma.$queryRawUnsafe<{ startTime: Date }[]>(
            `SELECT "startTime" FROM "Session" WHERE ${params.whereClause} ORDER BY "startTime" ASC`,
            ...params.queryParams
        );
    }

    async findVehicleByOrg(vehicleId: string, organizationId: string) {
        return prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } });
    }

    async findVehicleSelectOrg(vehicleId: string) {
        return prisma.vehicle.findUnique({
            where: { id: vehicleId },
            select: { organizationId: true }
        });
    }

    async getLastSessionNumber(vehicleId: string) {
        return prisma.session.findFirst({
            where: { vehicleId: String(vehicleId) },
            orderBy: { sessionNumber: 'desc' }
        });
    }

    async createSessionFull(data: {
        vehicleId: string;
        userId: string;
        organizationId: string;
        startTime: Date;
        endTime: Date;
        sessionNumber: number;
        type?: string;
        status?: string;
        source?: string;
    }) {
        return prisma.session.create({
            data: {
                Vehicle: { connect: { id: data.vehicleId } },
                User: { connect: { id: data.userId } },
                Organization: { connect: { id: data.organizationId } },
                startTime: data.startTime,
                endTime: data.endTime,
                sessionNumber: data.sessionNumber,
                sequence: 1,
                type: (data.type || 'ROUTINE') as never,
                status: (data.status || 'COMPLETED') as never,
                source: data.source || 'API',
                updatedAt: new Date()
            }
        });
    }

    async createGpsManyRaw(data: Array<Record<string, unknown>>) {
        return prisma.gpsMeasurement.createMany({ data: data as never });
    }

    async createCanManyRaw(data: Array<Record<string, unknown>>) {
        return prisma.canMeasurement.createMany({ data: data as never });
    }

    async createStabilityManyRaw(data: Array<Record<string, unknown>>) {
        return prisma.stabilityMeasurement.createMany({ data: data as never });
    }

    async getVehicleSessionsWithData(vehicleId: string, timeFilters: Record<string, Date>) {
        return prisma.session.findMany({
            where: {
                vehicleId,
                ...(Object.keys(timeFilters).length > 0 ? { startTime: timeFilters } : {})
            },
            orderBy: { startTime: 'desc' },
            include: { GpsMeasurement: true, CanMeasurement: true }
        });
    }

    async getAllVehicleSessions(vehicleId: string) {
        return prisma.session.findMany({ where: { vehicleId } });
    }

    async getGestorDeEventosForVehicle(vehicleId: string) {
        return prisma.gestorDeEvento.findMany({
            where: { GestorDeEventoVehicle: { some: { vehicleId } } },
            include: {
                EjecucionEvento: {
                    where: { vehicleId }
                }
            }
        });
    }
}

export const telemetryService = new TelemetryService();
