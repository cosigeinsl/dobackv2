import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import { RadarAdapter } from '../adapters/radar.adapter';
import {
    EventDTO,
    GeofenceDTO,
    SpeedViolationDTO,
    TelemetryPointDTO,
    TelemetrySessionDTO
} from '../types/telemetry';
import { prisma } from '../utils/db';
import { logger } from '../utils/logger';

const DEBUG_LOG_PATH = path.join(process.cwd().endsWith('backend') ? path.dirname(process.cwd()) : process.cwd(), '.cursor', 'debug.log');
function appendDebugLog(payload: Record<string, unknown>): void {
    try { fs.appendFileSync(DEBUG_LOG_PATH, JSON.stringify({ ...payload, timestamp: Date.now() }) + '\n'); } catch (_) {}
}

/** Para fechas solo-día (YYYY-MM-DD), devuelve [inicio, fin] del día en Europe/Madrid como Date UTC (alineado con getLocalDateKey) */
function getMadridDayBounds(dateStr: string): { start: Date; end: Date } {
    if (dateStr.includes('T')) {
        const d = new Date(dateStr);
        return { start: d, end: new Date(d.getTime() + 86400000 - 1) };
    }
    const [y, m, d] = dateStr.split('-').map(Number);
    const noonUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0, 0));
    const madridHour = parseInt(
        new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false }).format(noonUtc),
        10
    );
    const madridMinute = parseInt(
        new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', minute: '2-digit' }).format(noonUtc),
        10
    );
    const startMs = noonUtc.getTime() - (madridHour * 3600 + madridMinute * 60) * 1000;
    const start = new Date(startMs);
    const end = new Date(startMs + 86400000 - 1);
    return { start, end };
}

export class TelemetryV2Controller {
    /**
     * Payload de sesiones para reutilizar en getSessions y getVisorBootstrap
     */
    private async getSessionsPayload(params: {
        orgId: string;
        from?: string;
        to?: string;
        vehicleId?: string;
        vehicleIds?: string[];
        page?: number;
        limit?: number;
    }): Promise<{
        sessionsDTO: TelemetrySessionDTO[];
        pagination: { page: number; limit: number; total: number; totalPages: number; hasMore: boolean };
    }> {
        const from = params.from;
        const to = params.to;
        const vehicleId = params.vehicleId;
        const vehicleIds = params.vehicleIds ?? [];
        const page = params.page ?? 1;
        const limit = params.limit ?? 20;

        const skip = (Number(page) - 1) * Number(limit);
        const take = Number(limit);

        type SessionRow = {
            id: string;
            vehicleId: string;
            organizationId: string;
            startTime: Date;
            endTime: Date | null;
        };

        const conditions: string[] = ['"organizationId" = $1'];
        const queryParams: (string | number | Date)[] = [params.orgId];
        let paramIdx = 2;
        if (vehicleIds.length > 0) {
            conditions.push(`"vehicleId" IN (${vehicleIds.map((_, i) => `$${paramIdx + i}`).join(', ')})`);
            queryParams.push(...vehicleIds);
            paramIdx += vehicleIds.length;
        } else if (vehicleId) {
            conditions.push(`"vehicleId" = $${paramIdx}`);
            queryParams.push(vehicleId);
            paramIdx++;
        }
        if (from) {
            conditions.push(`"startTime" >= $${paramIdx}`);
            const fromBounds = from.includes('T') ? new Date(from) : getMadridDayBounds(from).start;
            queryParams.push(fromBounds);
            paramIdx++;
        }
        if (to) {
            conditions.push(`"startTime" <= $${paramIdx}`);
            const toBounds = to.includes('T')
                ? (() => {
                    const d = new Date(to);
                    d.setHours(23, 59, 59, 999);
                    return d;
                })()
                : getMadridDayBounds(to).end;
            queryParams.push(toBounds);
            paramIdx++;
        }
        const whereClause = conditions.join(' AND ');

        const [sessionRows, totalResult] = await Promise.all([
            prisma.$queryRawUnsafe<SessionRow[]>(
                `SELECT id, "vehicleId", "organizationId", "startTime", "endTime" FROM "Session" WHERE ${whereClause} ORDER BY "startTime" DESC LIMIT $${paramIdx} OFFSET $${paramIdx + 1}`,
                ...queryParams,
                take,
                skip
            ),
            prisma.$queryRawUnsafe<[{ count: bigint }]>(
                `SELECT COUNT(*)::bigint as count FROM "Session" WHERE ${whereClause}`,
                ...queryParams
            )
        ]);

        const total = Number(totalResult[0]?.count ?? 0);
        // #region agent log
        appendDebugLog({ location: 'TelemetryV2Controller.getSessionsPayload', message: 'query result', data: { from, to, vehicleId, totalInDb: total, returnedCount: sessionRows.length, take, skip, page }, timestamp: Date.now(), sessionId: 'debug-session', runId: 'run1', hypothesisId: 'sessions-30' });
        // #endregion
        const sessionIds = sessionRows.map(s => s.id);
        const uniqueVehicleIds = [...new Set(sessionRows.map(s => s.vehicleId))];

        const [vehicles, gpsBySession, gpsCounts, violationCounts] = sessionIds.length === 0
            ? [[], [], [], []] as const
            : await Promise.all([
                prisma.vehicle.findMany({
                    where: { id: { in: uniqueVehicleIds } },
                    select: { id: true, name: true, licensePlate: true }
                }),
                prisma.gpsMeasurement.findMany({
                    where: { sessionId: { in: sessionIds } },
                    select: { sessionId: true, latitude: true, longitude: true, speed: true, timestamp: true },
                    orderBy: [{ sessionId: 'asc' }, { timestamp: 'asc' }],
                    take: 100000
                }),
                prisma.gpsMeasurement.groupBy({
                    by: ['sessionId'],
                    _count: { id: true },
                    where: { sessionId: { in: sessionIds } }
                }),
                prisma.speedViolation.groupBy({
                    by: ['sessionId'],
                    _count: { id: true },
                    where: { sessionId: { in: sessionIds } }
                })
            ]);

        const vehicleMap = new Map(vehicles.map((v): [string, typeof v] => [v.id, v]));
        const gpsCountMap = new Map(gpsCounts.map((g): [string, number] => [g.sessionId, g._count.id]));
        const violationCountMap = new Map(violationCounts.map((v): [string, number] => [v.sessionId, v._count.id]));

        const sessions = sessionRows.map(row => {
            const gpsList = (gpsBySession as { sessionId: string; latitude: number | null; longitude: number | null; speed: number | null; timestamp: Date }[]).filter(g => g.sessionId === row.id);
            return {
                id: row.id,
                vehicleId: row.vehicleId,
                organizationId: row.organizationId,
                startTime: row.startTime,
                endTime: row.endTime,
                Vehicle: vehicleMap.get(row.vehicleId) ?? { id: row.vehicleId, name: null, licensePlate: null },
                GpsMeasurement: gpsList,
                _count: {
                    GpsMeasurement: gpsCountMap.get(row.id) ?? 0,
                    speed_violations: violationCountMap.get(row.id) ?? 0
                }
            };
        }) as any[];

        const totalPages = Math.ceil(total / Number(limit));
        const getLocalDateKey = (date: Date): string => {
            const formatter = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Europe/Madrid',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            });
            return formatter.format(date);
        };
        const sessionsDTO: TelemetrySessionDTO[] = sessions.map(session => {
            const bbox = this.calculateBbox(session.GpsMeasurement || []);
            const sessionCounts = (session as any)._count || {};
            const persistedViolations = sessionCounts.speedViolations ?? sessionCounts.SpeedViolation ?? sessionCounts.speed_violations ?? 0;
            const route = this.buildRouteSummary(session, persistedViolations);
            const summary = this.calculateSessionSummary(session, route, persistedViolations);
            return {
                id: session.id,
                orgId: session.organizationId,
                vehicleId: session.vehicleId,
                dateKey: getLocalDateKey(session.startTime),
                startedAt: session.startTime.toISOString(),
                endedAt: session.endTime?.toISOString(),
                pointsCount: sessionCounts.GpsMeasurement ?? sessionCounts.gpsMeasurements ?? 0,
                bbox,
                route,
                summary
            };
        });

        return {
            sessionsDTO,
            pagination: {
                page: Number(page),
                limit: Number(limit),
                total,
                totalPages,
                hasMore: Number(page) < totalPages
            }
        };
    }

    /**
     * GET /api/telemetry/sessions
     * Obtiene sesiones de telemetría con filtros
     */
    getSessions = async (req: Request, res: Response) => {
        const from = (req.query.from as string) || (req.query.startDate as string);
        const to = (req.query.to as string) || (req.query.endDate as string);
        const { vehicleId, page = 1, limit = 20 } = req.query;
        const vehicleIdsParam = req.query.vehicleIds;
        const vehicleIds: string[] = vehicleIdsParam
            ? (Array.isArray(vehicleIdsParam)
                ? vehicleIdsParam.flatMap((s: string) => String(s).split(',').map((x: string) => x.trim()).filter(Boolean))
                : String(vehicleIdsParam).split(',').map((s: string) => s.trim()).filter(Boolean))
            : [];
        const orgId = req.orgId || (req as any).user?.organizationId;

        appendDebugLog({ location: 'TelemetryV2Controller.getSessions', message: 'entry', data: { from, to, vehicleId, vehicleIds, page: Number(page), limit: Number(limit), hasOrgId: !!orgId } });

        if (!orgId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        try {
            const result = await this.getSessionsPayload({
                orgId,
                from,
                to,
                vehicleId: vehicleId as string,
                vehicleIds: vehicleIds.length > 0 ? vehicleIds : undefined,
                page: Number(page),
                limit: Number(limit)
            });
            appendDebugLog({ location: 'TelemetryV2Controller.getSessions', message: 'result', data: { sessionsCount: result.sessionsDTO?.length ?? 0 } });
            // #region agent log
            fetch('http://127.0.0.1:7242/ingest/e7169320-2f0f-4413-89c6-b60dbd32ca52', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    location: 'TelemetryV2Controller.getSessions',
                    message: 'sessions result',
                    data: { from, to, vehicleId, sessionsCount: result.sessionsDTO?.length ?? 0 },
                    timestamp: Date.now(),
                    sessionId: 'debug-session',
                    runId: 'run1',
                    hypothesisId: 'F'
                })
            }).catch(() => {});
            // #endregion
            return res.json({
                success: true,
                data: result.sessionsDTO,
                pagination: result.pagination
            });
        } catch (error: any) {
            appendDebugLog({ location: 'TelemetryV2Controller.getSessions', message: 'error', data: { error: error?.message } });
            logger.error('Error en TelemetryV2Controller.getSessions', {
                error: error.message,
                stack: error.stack,
                query: req.query,
                orgId: req.orgId
            });
            return res.status(500).json({
                success: false,
                error: 'Error interno del servidor',
                message: error.message
            });
        }
    };

    /**
     * GET /api/telemetry-v2/sessions/all
     * Obtiene TODAS las sesiones sin filtros (para auditoría y transparencia total)
     */
    getAllSessions = async (req: Request, res: Response) => {
        try {
            const { from, to, vehicleId } = req.query;

            // ✅ FALLBACK completo para orgId
            const orgId = req.orgId || (req as any).user?.organizationId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID requerido'
                });
            }

            // Buscar vehículo por identifier si se proporciona
            let vehicleUuid: string | null = null;
            if (vehicleId && typeof vehicleId === 'string') {
                const vehicle = await prisma.vehicle.findFirst({
                    where: {
                        identifier: {
                            equals: vehicleId,
                            mode: 'insensitive'
                        },
                        organizationId: orgId
                    },
                    select: {
                        id: true
                    }
                });
                if (vehicle) {
                    vehicleUuid = vehicle.id;
                }
            }

            const where: any = {
                organizationId: orgId
            };

            if (vehicleUuid) {
                where.vehicleId = vehicleUuid;
            }

            if (from || to) {
                where.startTime = {};
                if (from) where.startTime.gte = new Date(from as string);
                if (to) {
                    const toDate = new Date(to as string);
                    toDate.setHours(23, 59, 59, 999);
                    where.startTime.lte = toDate;
                }
            }

            logger.info('Consultando TODAS las sesiones sin filtros', { where });

            // Obtener TODAS las sesiones sin paginación
            const sessionsRaw = await prisma.session.findMany({
                where,
                include: {
                    Vehicle: {
                        select: {
                            name: true,
                            licensePlate: true,
                            identifier: true
                        }
                    },
                    GpsMeasurement: {
                        select: {
                            latitude: true,
                            longitude: true,
                            speed: true,
                            timestamp: true
                        },
                        orderBy: {
                            timestamp: 'asc'
                        },
                        take: 10000 // Limitar puntos GPS para rendimiento
                    },
                    _count: {
                        select: {
                            GpsMeasurement: true,
                            RotativoMeasurement: true,
                            StabilityMeasurement: true
                        }
                    }
                },
                orderBy: {
                    startTime: 'desc'
                }
            });

            const sessions = sessionsRaw as any[];

            logger.info('Sesiones encontradas (sin filtros)', {
                count: sessions.length
            });

            // Transformar sesiones con flags para identificar sesiones raras
            const sessionsDTO: (TelemetrySessionDTO & {
                flags?: {
                    shortDuration: boolean;
                    lowDistance: boolean;
                    noMovement: boolean;
                    gpsPoor: boolean;
                    noEndTime: boolean;
                };
            })[] = sessions.map(session => {
                // Calcular bbox de los puntos GPS
                const bbox = this.calculateBbox(session.GpsMeasurement || []);

                const sessionCounts = (session as any)._count || {};
                const persistedViolations = sessionCounts.speedViolations ?? sessionCounts.SpeedViolation ?? 0;
                const route = this.buildRouteSummary(session, persistedViolations);
                const summary = this.calculateSessionSummary(session, route, persistedViolations);

                // Calcular duración
                const durationSeconds = session.endTime
                    ? Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000)
                    : 0;

                // Calcular velocidad máxima
                const speeds = (session.GpsMeasurement || [])
                    .map((m: any) => m.speed)
                    .filter((s: any): s is number => s !== null && s !== undefined);
                const maxSpeed = speeds.length > 0 ? Math.max(...speeds) * 3.6 : 0; // m/s a km/h

                // Flags para identificar sesiones raras
                const flags = {
                    shortDuration: durationSeconds < 60, // Menos de 1 minuto
                    lowDistance: (summary.km || 0) < 0.5, // Menos de 500m
                    noMovement: maxSpeed <= 1, // Velocidad máxima <= 1 km/h
                    gpsPoor: (sessionCounts.GpsMeasurement || 0) < 20, // Menos de 20 puntos GPS
                    noEndTime: !session.endTime
                };

                return {
                    id: session.id,
                    orgId: session.organizationId,
                    vehicleId: session.vehicleId,
                    startedAt: session.startTime.toISOString(),
                    endedAt: session.endTime?.toISOString() || null,
                    pointsCount: sessionCounts.GpsMeasurement ?? sessionCounts.gpsMeasurements ?? 0,
                    bbox,
                    route,
                    summary,
                    flags
                };
            });

            return res.json({
                success: true,
                data: sessionsDTO,
                total: sessionsDTO.length
            });
        } catch (error: any) {
            logger.error('Error en TelemetryV2Controller.getAllSessions', {
                error: error.message,
                stack: error.stack,
                query: req.query,
                orgId: req.orgId
            });
            return res.status(500).json({
                success: false,
                error: 'Error interno del servidor',
                message: error.message
            });
        }
    };

    /**
     * GET /api/telemetry/sessions/:id
     * Obtiene una sesión específica
     */
    getSession = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            // ✅ FALLBACK para orgId
            const orgId = req.orgId || (req as any).user?.organizationId;

            if (!orgId) {
                logger.error('Organization ID no encontrado en getSession');
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID requerido'
                });
            }

            const session = await prisma.session.findFirst({
                where: {
                    id,
                    organizationId: orgId
                },
                include: {
                    Vehicle: {
                        select: {
                            name: true,
                            licensePlate: true
                        }
                    },
                    GpsMeasurement: true,
                    _count: true
                }
            });

            if (!session) {
                return res.status(404).json({
                    success: false,
                    error: 'Sesión no encontrada'
                });
            }

            const bbox = this.calculateBbox((session as any).GpsMeasurement || []);
            const sessionCounts = (session as any)._count || {};
            const persistedViolations = sessionCounts.speedViolations ?? sessionCounts.SpeedViolation ?? 0;
            const route = this.buildRouteSummary(session, persistedViolations);
            const summary = this.calculateSessionSummary(session, route, persistedViolations);

            const sessionDTO: TelemetrySessionDTO = {
                id: session.id,
                orgId: session.organizationId,
                vehicleId: session.vehicleId,
                startedAt: session.startTime.toISOString(),
                endedAt: session.endTime?.toISOString(),
                pointsCount: sessionCounts.GpsMeasurement ?? sessionCounts.gpsMeasurements ?? 0,
                bbox,
                route,
                summary
            };

            return res.json({
                success: true,
                data: sessionDTO
            });
        } catch (error: any) {
            logger.error('Error en TelemetryV2Controller.getSession', {
                error: error.message,
                stack: error.stack,
                sessionId: req.params.id
            });
            return res.status(500).json({
                success: false,
                error: 'Error interno del servidor',
                message: error.message
            });
        }
    };

    /**
     * GET /api/telemetry/sessions/:id/points
     * Obtiene puntos de una sesión con opción de downsample
     */
    getSessionPoints = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const { downsample = '10s' } = req.query;
            // ✅ FALLBACK para orgId
            const orgId = req.orgId || (req as any).user?.organizationId;

            if (!orgId) {
                logger.error('Organization ID no encontrado en getSessionPoints');
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID requerido'
                });
            }

            const session = await prisma.session.findFirst({
                where: {
                    id,
                    organizationId: orgId
                }
            });

            if (!session) {
                return res.status(404).json({
                    success: false,
                    error: 'Sesión no encontrada'
                });
            }

            let points = await prisma.gpsMeasurement.findMany({
                where: {
                    sessionId: id
                },
                orderBy: {
                    timestamp: 'asc'
                }
            });

            // Aplicar downsample si es necesario
            if (downsample !== 'none') {
                points = this.applyDownsample(points, downsample as string);
            }

            const pointsDTO: TelemetryPointDTO[] = points.map(point => ({
                ts: point.timestamp.toISOString(),
                lat: point.latitude,
                lng: point.longitude,
                speed: point.speed,
                heading: point.heading ?? undefined,
                can: undefined // Los datos CAN se obtienen por separado si es necesario
            }));

            return res.json({
                success: true,
                data: pointsDTO
            });
        } catch (error: any) {
            logger.error('Error en TelemetryV2Controller.getSessionPoints', {
                error: error.message,
                stack: error.stack,
                sessionId: req.params.id
            });
            return res.status(500).json({
                success: false,
                error: 'Error interno del servidor',
                message: error.message
            });
        }
    };

    /**
     * GET /api/telemetry-v2/sessions/:id/route/overview
     * Obtiene ruta simplificada para visualización rápida (500-2000 puntos)
     * Útil para cargar el mapa instantáneamente sin bloquear UI
     */
    getRouteOverview = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const orgId = req.orgId || (req as any).user?.organizationId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID requerido'
                });
            }

            const session = await prisma.session.findFirst({
                where: {
                    id,
                    organizationId: orgId
                },
                select: {
                    id: true,
                    startTime: true,
                    endTime: true
                }
            });

            if (!session) {
                return res.status(404).json({
                    success: false,
                    error: 'Sesión no encontrada'
                });
            }

            // Obtener todos los puntos
            const allPoints = await prisma.gpsMeasurement.findMany({
                where: {
                    sessionId: id
                },
                orderBy: {
                    timestamp: 'asc'
                },
                select: {
                    timestamp: true,
                    latitude: true,
                    longitude: true,
                    speed: true,
                    heading: true
                }
            });

            if (allPoints.length === 0) {
                return res.json({
                    success: true,
                    data: [],
                    mode: 'overview',
                    totalPoints: 0
                });
            }

            // Simplificar ruta: mantener ~1000-2000 puntos máximo
            const targetPoints = Math.min(2000, Math.max(500, Math.floor(allPoints.length / 10)));
            const step = Math.max(1, Math.floor(allPoints.length / targetPoints));
            
            const simplifiedPoints = [];
            for (let i = 0; i < allPoints.length; i += step) {
                simplifiedPoints.push(allPoints[i]);
            }
            // Siempre incluir el último punto
            if (simplifiedPoints[simplifiedPoints.length - 1] !== allPoints[allPoints.length - 1]) {
                simplifiedPoints.push(allPoints[allPoints.length - 1]);
            }

            const pointsDTO: TelemetryPointDTO[] = simplifiedPoints.map(point => ({
                ts: point.timestamp.toISOString(),
                lat: point.latitude,
                lng: point.longitude,
                speed: point.speed ?? undefined,
                heading: point.heading ?? undefined,
                can: undefined
            }));

            return res.json({
                success: true,
                data: pointsDTO,
                mode: 'overview',
                totalPoints: allPoints.length,
                simplifiedPoints: simplifiedPoints.length,
                compressionRatio: (allPoints.length / simplifiedPoints.length).toFixed(2)
            });
        } catch (error: any) {
            logger.error('Error en TelemetryV2Controller.getRouteOverview', {
                error: error.message,
                stack: error.stack,
                sessionId: req.params.id
            });
            return res.status(500).json({
                success: false,
                error: 'Error interno del servidor',
                message: error.message
            });
        }
    };

    /**
     * GET /api/telemetry-v2/sessions/:id/route/range?from=timestamp1&to=timestamp2
     * Obtiene ruta detallada para una ventana temporal específica
     * Útil para reproducir timeline con detalle completo
     */
    getRouteRange = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const { from, to } = req.query;
            const orgId = req.orgId || (req as any).user?.organizationId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID requerido'
                });
            }

            if (!from || !to) {
                return res.status(400).json({
                    success: false,
                    error: 'Parámetros from y to requeridos (ISO timestamps)'
                });
            }

            const session = await prisma.session.findFirst({
                where: {
                    id,
                    organizationId: orgId
                }
            });

            if (!session) {
                return res.status(404).json({
                    success: false,
                    error: 'Sesión no encontrada'
                });
            }

            const fromDate = new Date(from as string);
            const toDate = new Date(to as string);

            // Obtener puntos en el rango temporal
            const points = await prisma.gpsMeasurement.findMany({
                where: {
                    sessionId: id,
                    timestamp: {
                        gte: fromDate,
                        lte: toDate
                    }
                },
                orderBy: {
                    timestamp: 'asc'
                },
                select: {
                    timestamp: true,
                    latitude: true,
                    longitude: true,
                    speed: true,
                    heading: true
                }
            });

            const pointsDTO: TelemetryPointDTO[] = points.map(point => ({
                ts: point.timestamp.toISOString(),
                lat: point.latitude,
                lng: point.longitude,
                speed: point.speed ?? undefined,
                heading: point.heading ?? undefined,
                can: undefined
            }));

            return res.json({
                success: true,
                data: pointsDTO,
                mode: 'range',
                from: fromDate.toISOString(),
                to: toDate.toISOString(),
                count: points.length
            });
        } catch (error: any) {
            logger.error('Error en TelemetryV2Controller.getRouteRange', {
                error: error.message,
                stack: error.stack,
                sessionId: req.params.id,
                from: req.query.from,
                to: req.query.to
            });
            return res.status(500).json({
                success: false,
                error: 'Error interno del servidor',
                message: error.message
            });
        }
    };

    /**
     * GET /api/telemetry/sessions/:id/speed-violations
     * Lista las violaciones de velocidad detectadas para una sesión
     */
    getSessionSpeedViolations = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const { from, to, severity, source } = req.query;
            const orgId = req.orgId || (req as any).user?.organizationId;

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID requerido'
                });
            }

            const where: any = {
                sessionId: id,
                organizationId: orgId
            };

            if (severity) {
                where.violationType = severity as string;
            }

            if (source) {
                where.source = source as string;
            }

            if (from || to) {
                where.timestamp = {} as any;
                if (from) where.timestamp.gte = new Date(from as string);
                if (to) where.timestamp.lte = new Date(to as string);
            }

            const violations = await (prisma as any).speedViolation.findMany({
                where,
                orderBy: { timestamp: 'asc' }
            });

            const dto: SpeedViolationDTO[] = violations.map((violation) => ({
                id: violation.id,
                orgId: violation.organizationId,
                sessionId: violation.sessionId,
                vehicleId: violation.vehicleId,
                timestamp: violation.timestamp.toISOString(),
                lat: violation.lat,
                lon: violation.lon,
                snappedLat: violation.snappedLat ?? undefined,
                snappedLon: violation.snappedLon ?? undefined,
                speed: violation.speed,
                speedLimit: violation.speedLimit,
                excess: violation.excess,
                violationType: violation.violationType,
                roadType: violation.roadType,
                source: violation.source,
                confidence: violation.confidence,
                placeId: violation.placeId ?? undefined,
                metadata: violation.metadata ?? undefined
            }));

            return res.json({
                success: true,
                count: dto.length,
                data: dto
            });
        } catch (error: any) {
            logger.error('Error obteniendo violaciones de velocidad', {
                error: error.message,
                sessionId: req.params.id
            });
            return res.status(500).json({
                success: false,
                error: 'Error al obtener las violaciones de velocidad'
            });
        }
    };

    /**
     * GET /api/telemetry/events/list
     * Obtiene eventos con filtros
     */
    getEvents = async (req: Request, res: Response) => {
        try {
            const { sessionId, type, severity, geofenceId, from, to, vehicleId } = req.query;
            const orgId = req.orgId;

            const where: any = {
                organizationId: orgId
            };

            if (sessionId) where.sessionId = sessionId;
            if (type) where.type = type;
            if (severity) where.severity = severity;
            if (vehicleId) {
                where.EventVehicle = {
                    some: {
                        vehicleId: vehicleId as string
                    }
                };
            }

            if (from || to) {
                where.timestamp = {};
                if (from) where.timestamp.gte = new Date(from as string);
                if (to) where.timestamp.lte = new Date(to as string);
            }

            const events = await prisma.event.findMany({
                where,
                include: {
                    EventVehicle: {
                        select: {
                            vehicleId: true
                        }
                    }
                },
                orderBy: {
                    timestamp: 'desc'
                }
            });

            const eventsDTO: EventDTO[] = events.map(event => {
                // Extraer datos del JSON si existen
                const eventData: any = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;

                return {
                    id: event.id,
                    orgId: event.organizationId,
                    ts: event.timestamp.toISOString(),
                    type: event.type as string,
                    severity: (eventData?.severity || 'MEDIUM') as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
                    sessionId: eventData?.sessionId || event.id,
                    vehicleId: eventData?.vehicleId || event.EventVehicle?.[0]?.vehicleId || '',
                    lat: eventData?.latitude || eventData?.lat || 0,
                    lng: eventData?.longitude || eventData?.lon || 0,
                    meta: eventData
                };
            });

            return res.json({
                success: true,
                data: eventsDTO
            });
        } catch (error) {
            logger.error('Error obteniendo eventos', { error });
            return res.status(500).json({
                success: false,
                error: 'Error al obtener los eventos'
            });
        }
    };

    /**
     * GET /api/telemetry/radar/geofences
     * Obtiene geocercas de Radar
     */
    getGeofences = async (req: Request, res: Response) => {
        try {
            const orgId = req.orgId;

            // Aquí se haría la llamada a Radar API
            // Por ahora devolvemos datos mock
            const mockGeofences = [
                {
                    id: 'geofence-1',
                    name: 'Almacén Principal',
                    provider: 'RADAR' as const,
                    type: 'POLYGON' as const,
                    geometry: {
                        type: 'Polygon' as const,
                        coordinates: [[
                            [-3.7038, 40.4168],
                            [-3.7038, 40.4178],
                            [-3.7028, 40.4178],
                            [-3.7028, 40.4168],
                            [-3.7038, 40.4168]
                        ]] as [number, number][][]
                    },
                    tags: ['almacén', 'principal'],
                    version: 1
                }
            ];

            if (!orgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID requerido'
                });
            }

            const geofencesDTO: GeofenceDTO[] = mockGeofences.map(geofence => ({
                ...geofence,
                orgId: orgId
            }));

            return res.json({
                success: true,
                data: geofencesDTO
            });
        } catch (error) {
            logger.error('Error obteniendo geocercas', { error });
            return res.status(500).json({
                success: false,
                error: 'Error al obtener las geocercas'
            });
        }
    };

    /**
     * POST /api/telemetry/radar/geofences
     * Crea una nueva geocerca
     */
    createGeofence = async (req: Request, res: Response) => {
        try {
            const geofenceData = req.body;
            const orgId = req.orgId;

            // Aquí se haría la llamada a Radar API para crear la geocerca
            // Por ahora simulamos la creación
            const newGeofence: GeofenceDTO = {
                id: `geofence-${Date.now()}`,
                orgId,
                ...geofenceData,
                version: 1
            };

            return res.json({
                success: true,
                data: newGeofence
            });
        } catch (error) {
            logger.error('Error creando geocerca', { error });
            return res.status(500).json({
                success: false,
                error: 'Error al crear la geocerca'
            });
        }
    };

    /**
     * PUT /api/telemetry/radar/geofences/:id
     * Actualiza una geocerca existente
     */
    updateGeofence = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const updateData = req.body;
            const orgId = req.orgId;

            // Aquí se haría la llamada a Radar API para actualizar la geocerca
            // Por ahora simulamos la actualización
            const updatedGeofence: GeofenceDTO = {
                id,
                orgId,
                ...updateData,
                version: (updateData.version || 1) + 1
            };

            return res.json({
                success: true,
                data: updatedGeofence
            });
        } catch (error) {
            logger.error('Error actualizando geocerca', { error });
            return res.status(500).json({
                success: false,
                error: 'Error al actualizar la geocerca'
            });
        }
    };

    /**
     * DELETE /api/telemetry/radar/geofences/:id
     * Elimina una geocerca
     */
    deleteGeofence = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const orgId = req.orgId;

            // Aquí se haría la llamada a Radar API para eliminar la geocerca
            // Por ahora simulamos la eliminación
            logger.info('Geocerca eliminada', { id, orgId });

            return res.json({
                success: true
            });
        } catch (error) {
            logger.error('Error eliminando geocerca', { error });
            return res.status(500).json({
                success: false,
                error: 'Error al eliminar la geocerca'
            });
        }
    };

    /**
     * POST /api/telemetry/radar/webhook
     * Procesa webhook de Radar
     */
    processRadarWebhook = async (req: Request, res: Response) => {
        try {
            const payload = req.body;

            if (!RadarAdapter.isValidWebhookPayload(payload)) {
                return res.status(400).json({
                    success: false,
                    error: 'Payload de webhook inválido'
                });
            }

            const eventDTO = RadarAdapter.webhookToEventDTO(payload);

            // Guardar evento en la base de datos (simplificado)
            // TODO: Mapear correctamente a EventType de Prisma
            logger.info('Evento de Radar recibido', { eventDTO });

            return res.json({
                success: true,
                data: eventDTO
            });
        } catch (error) {
            logger.error('Error procesando webhook de Radar', { error });
            return res.status(500).json({
                success: false,
                error: 'Error al procesar el webhook de Radar'
            });
        }
    };

    /**
     * POST /api/telemetry/sessions/:id/export/csv
     * Exporta datos a CSV
     */
    exportToCSV = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const { includePoints = true, includeEvents = true } = req.body;
            const orgId = req.orgId;

            // Verificar que la sesión existe y pertenece a la organización
            const session = await prisma.session.findFirst({
                where: {
                    id,
                    organizationId: orgId
                }
            });

            if (!session) {
                return res.status(404).json({
                    success: false,
                    error: 'Sesión no encontrada'
                });
            }

            // Generar CSV (implementación simplificada)
            let csvContent = 'timestamp,lat,lng,speed,heading\n';

            if (includePoints) {
                const points = await prisma.gpsMeasurement.findMany({
                    where: { sessionId: id },
                    orderBy: { timestamp: 'asc' }
                });

                points.forEach(point => {
                    csvContent += `${point.timestamp.toISOString()},${point.latitude},${point.longitude},${point.speed || ''},${point.heading || ''}\n`;
                });
            }

            res.setHeader('Content-Type', 'text/csv');
            res.setHeader('Content-Disposition', `attachment; filename="session-${id}.csv"`);
            res.send(csvContent);
        } catch (error) {
            logger.error('Error exportando a CSV', { error });
            return res.status(500).json({
                success: false,
                error: 'Error al exportar a CSV'
            });
        }
    };

    /**
     * POST /api/telemetry/sessions/:id/export/pdf
     * Exporta datos a PDF
     */
    exportToPDF = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const { includeHeatmap = true, includeEvents = true, includeKPIs = true } = req.body;
            const orgId = req.orgId;

            // Verificar que la sesión existe y pertenece a la organización
            const session = await prisma.session.findFirst({
                where: {
                    id,
                    organizationId: orgId
                }
            });

            if (!session) {
                return res.status(404).json({
                    success: false,
                    error: 'Sesión no encontrada'
                });
            }

            // Generar PDF (implementación simplificada)
            const pdfContent = `PDF Report for Session ${id}\nGenerated at ${new Date().toISOString()}`;

            res.setHeader('Content-Type', 'application/pdf');
            res.setHeader('Content-Disposition', `attachment; filename="session-${id}.pdf"`);
            res.send(pdfContent);
        } catch (error) {
            logger.error('Error exportando a PDF', { error });
            return res.status(500).json({
                success: false,
                error: 'Error al exportar a PDF'
            });
        }
    };

    /**
     * GET /api/telemetry/tomtom/tiles/:style/:z/:x/:y
     * Proxy para tiles de TomTom
     */
    getTomTomTiles = async (req: Request, res: Response) => {
        try {
            const { style, z, x, y } = req.params;
            const apiKey = process.env.TOMTOM_API_KEY;

            if (!apiKey) {
                return res.status(500).json({
                    success: false,
                    error: 'TomTom API key no configurada'
                });
            }

            const tileUrl = `https://api.tomtom.com/map/1/tile/${style}/${z}/${x}/${y}.png?key=${apiKey}`;

            const response = await fetch(tileUrl);
            if (!response.ok) {
                throw new Error(`Error obteniendo tile: ${response.status}`);
            }

            const tileData = await response.arrayBuffer();

            res.setHeader('Content-Type', 'image/png');
            res.setHeader('Cache-Control', 'public, max-age=3600');
            res.send(Buffer.from(tileData));
        } catch (error) {
            logger.error('Error obteniendo tiles de TomTom', { error });
            return res.status(500).json({
                success: false,
                error: 'Error al obtener tiles de TomTom'
            });
        }
    };

    // Métodos auxiliares
    private calculateBbox(points: any[]): { minLat: number; maxLat: number; minLng: number; maxLng: number } {
        if (points.length === 0) {
            return { minLat: 0, maxLat: 0, minLng: 0, maxLng: 0 };
        }

        let minLat = points[0].latitude;
        let maxLat = points[0].latitude;
        let minLng = points[0].longitude;
        let maxLng = points[0].longitude;

        points.forEach(point => {
            minLat = Math.min(minLat, point.latitude);
            maxLat = Math.max(maxLat, point.latitude);
            minLng = Math.min(minLng, point.longitude);
            maxLng = Math.max(maxLng, point.longitude);
        });

        return { minLat, maxLat, minLng, maxLng };
    }

    private buildRouteSummary(session: any, persistedViolations: number) {
        try {
            const geometryRaw = session.matchedgeometry || session.matchedGeometry;
            const parsedGeometry = geometryRaw
                ? typeof geometryRaw === 'string'
                    ? JSON.parse(geometryRaw)
                    : geometryRaw
                : null;

            const osrmGeometry = parsedGeometry?.osrmGeometry
                || parsedGeometry?.geometry
                || null;

            return {
                distanceMeters: session.matcheddistance ?? null,
                durationSeconds: session.matchedduration ?? null,
                confidence: session.matchedconfidence ?? null,
                source: parsedGeometry?.source || (session.matcheddistance ? 'google' : 'osrm'),
                persistedViolations,
                google: parsedGeometry?.googlePolyline
                    ? {
                        polyline: parsedGeometry.googlePolyline,
                        travelAdvisories: parsedGeometry.travelAdvisories,
                        routeLabels: parsedGeometry.routeLabels,
                        warnings: parsedGeometry.warnings
                    }
                    : null,
                osrm: osrmGeometry
                    ? {
                        geometry: osrmGeometry
                    }
                    : null
            };
        } catch (error: any) {
            logger.warn('⚠️ Error parseando geometry de la sesión', {
                sessionId: session.id,
                error: error.message
            });
            return {
                distanceMeters: session.matcheddistance ?? null,
                durationSeconds: session.matchedduration ?? null,
                confidence: session.matchedconfidence ?? null,
                source: session.matcheddistance ? 'google' : 'osrm',
                persistedViolations,
                google: null,
                osrm: null
            };
        }
    }

    private calculateSessionSummary(session: any, route?: any, persistedViolations: number = 0): any {
        const points = (session as any).GpsMeasurement || [];

        if (points.length === 0) {
            return {
                km: 0,
                avgSpeed: 0,
                maxSpeed: 0,
                durationMinutes: 0,
                source: route?.source || 'raw',
                violationsCount: persistedViolations,
                eventsBySeverity: { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 }
            };
        }

        // Calcular distancia total usando fórmula de Haversine
        let totalDistance = 0;
        let totalSpeed = 0;
        let maxSpeed = 0;
        let validSpeedCount = 0;

        for (let i = 1; i < points.length; i++) {
            const prev = points[i - 1];
            const curr = points[i];

            // Filtrar puntos GPS inválidos (coordenadas 0,0 o fuera de España)
            if (prev.latitude === 0 && prev.longitude === 0) continue;
            if (curr.latitude === 0 && curr.longitude === 0) continue;
            if (prev.latitude < 35 || prev.latitude > 45) continue;
            if (curr.latitude < 35 || curr.latitude > 45) continue;
            if (prev.longitude < -10 || prev.longitude > 5) continue;
            if (curr.longitude < -10 || curr.longitude > 5) continue;

            // Calcular distancia usando fórmula de Haversine
            const distance = this.calculateHaversineDistance(
                prev.latitude, prev.longitude,
                curr.latitude, curr.longitude
            );

            // Filtrar distancias irreales (>10km entre puntos consecutivos)
            if (distance <= 10) {
                totalDistance += distance;
            }

            if (curr.speed && curr.speed > 0 && curr.speed < 200) {
                totalSpeed += curr.speed;
                maxSpeed = Math.max(maxSpeed, curr.speed);
                validSpeedCount++;
            }
        }

        const distanceFromRoute = route?.distanceMeters ?? null;
        const durationFromRoute = route?.durationSeconds ?? null;

        const finalDistanceKm = distanceFromRoute !== null
            ? Math.round((distanceFromRoute / 1000) * 100) / 100
            : Math.round(totalDistance * 100) / 100;

        const finalDurationMinutes = durationFromRoute !== null
            ? Math.round((durationFromRoute / 60) * 100) / 100
            : this.estimateDurationFromPoints(points);

        const avgSpeedFromRoute = (distanceFromRoute !== null && durationFromRoute !== null && durationFromRoute > 0)
            ? Math.round(((distanceFromRoute / 1000) / (durationFromRoute / 3600)) * 100) / 100
            : validSpeedCount > 0
                ? Math.round(totalSpeed / validSpeedCount * 100) / 100
                : 0;

        return {
            km: finalDistanceKm,
            avgSpeed: avgSpeedFromRoute,
            maxSpeed: Math.round(maxSpeed * 100) / 100,
            durationMinutes: finalDurationMinutes,
            source: route?.source || 'raw',
            violationsCount: persistedViolations,
            eventsBySeverity: { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 }
        };
    }

    private estimateDurationFromPoints(points: any[]): number {
        if (points.length < 2) {
            return 0;
        }

        const start = points[0]?.timestamp ? new Date(points[0].timestamp).getTime() : null;
        const end = points[points.length - 1]?.timestamp ? new Date(points[points.length - 1].timestamp).getTime() : null;

        if (!start || !end || end <= start) {
            return 0;
        }

        return Math.round(((end - start) / 1000 / 60) * 100) / 100;
    }

    /**
     * Calcula la distancia entre dos puntos GPS usando la fórmula de Haversine
     */
    private calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
        const R = 6371; // Radio de la Tierra en kilómetros
        const dLat = this.toRadians(lat2 - lat1);
        const dLon = this.toRadians(lon2 - lon1);
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(this.toRadians(lat1)) * Math.cos(this.toRadians(lat2)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }

    /**
     * Bootstrap del visor: sesiones + resúmenes diarios en una sola respuesta
     * GET /api/telemetry-v2/visor/bootstrap?from=&to=&vehicleId=&page=&limit=
     */
    getVisorBootstrap = async (req: Request, res: Response) => {
        const from = (req.query.from as string) || (req.query.startDate as string);
        const to = (req.query.to as string) || (req.query.endDate as string);
        const vehicleId = req.query.vehicleId as string | undefined;
        const page = Number(req.query.page) || 1;
        const limit = Number(req.query.limit) || 50;
        const orgId = req.orgId || (req as any).user?.organizationId;

        appendDebugLog({ location: 'TelemetryV2Controller.getVisorBootstrap', message: 'entry', data: { from, to, vehicleId, page, limit, hasOrgId: !!orgId } });

        if (!orgId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        try {
            const t0 = Date.now();
            const [sessionsWrapped, dailyWrapped] = await Promise.all([
                (async () => {
                    const start = Date.now();
                    const r = await this.getSessionsPayload({ orgId, from, to, vehicleId, page, limit });
                    return { result: r, ms: Date.now() - start };
                })(),
                (async () => {
                    const start = Date.now();
                    const r = await this.getDailySummaryPayload({ orgId, from, to, vehicleId });
                    return { result: r, ms: Date.now() - start };
                })()
            ]);
            const sessionsResult = sessionsWrapped.result;
            const dailySummary = dailyWrapped.result;
            const totalMs = Date.now() - t0;
            const sessionsMs = sessionsWrapped.ms;
            const dailySummaryMs = dailyWrapped.ms;

            logger.info('getVisorBootstrap timing', {
                totalMs,
                sessionsMs,
                dailySummaryMs,
                sessionsCount: sessionsResult.sessionsDTO?.length ?? 0,
                dailySummaryCount: dailySummary?.length ?? 0
            });
            // #region agent log
            fetch('http://127.0.0.1:7242/ingest/e7169320-2f0f-4413-89c6-b60dbd32ca52', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    location: 'TelemetryV2Controller.getVisorBootstrap',
                    message: 'bootstrap result',
                    data: { from, to, vehicleId, sessionsCount: sessionsResult.sessionsDTO?.length ?? 0, dailySummaryCount: dailySummary?.length ?? 0, totalMs, sessionsMs, dailySummaryMs },
                    timestamp: Date.now(),
                    sessionId: 'debug-session',
                    runId: 'run1',
                    hypothesisId: 'A'
                })
            }).catch(() => {});
            // #endregion
            appendDebugLog({ location: 'TelemetryV2Controller.getVisorBootstrap', message: 'result', data: { sessionsCount: sessionsResult.sessionsDTO?.length ?? 0, dailySummaryCount: dailySummary?.length ?? 0, totalMs } });

            return res.json({
                success: true,
                data: {
                    sessions: sessionsResult.sessionsDTO,
                    pagination: sessionsResult.pagination,
                    dailySummary
                }
            });
        } catch (error: any) {
            appendDebugLog({ location: 'TelemetryV2Controller.getVisorBootstrap', message: 'error', data: { error: error?.message } });
            logger.error('Error en TelemetryV2Controller.getVisorBootstrap', {
                error: error.message,
                stack: error.stack,
                query: req.query,
                orgId: req.orgId
            });
            return res.status(500).json({
                success: false,
                error: 'Error interno del servidor',
                message: error.message
            });
        }
    };

    /**
     * Payload de resúmenes diarios para reutilizar en getDailySummary y getVisorBootstrap
     */
    private async getDailySummaryPayload(params: {
        orgId: string;
        from?: string;
        to?: string;
        vehicleId?: string;
    }): Promise<Array<{
        vehicleId: string;
        vehicleName: string;
        vehicleIdentifier: string;
        date: string;
        sessionIds: string[];
        totalDistanceKm: number;
        totalDurationSeconds: number;
        avgSpeed: number;
        maxSpeed: number;
        totalEvents: number;
        severity: { grave: number; moderada: number; leve: number };
    }>> {
        const { orgId, from, to, vehicleId } = params;
        const where: any = {
            organizationId: orgId
        };

        if (vehicleId) {
            where.vehicleId = vehicleId;
        }

        if (from || to) {
            where.startTime = {};
            if (from) {
                where.startTime.gte = from.includes('T') ? new Date(from) : getMadridDayBounds(from).start;
            }
            if (to) {
                where.startTime.lte = to.includes('T') ? new Date(to) : getMadridDayBounds(to).end;
            }
        }

        const tSessions0 = Date.now();
        const sessions = await prisma.session.findMany({
                where,
                include: {
                    Vehicle: {
                        select: {
                            id: true,
                            name: true,
                            identifier: true
                        }
                    },
                    _count: {
                        select: {
                            stability_events: true
                        }
                    }
                },
                orderBy: {
                    startTime: 'asc'
                }
            });
        const msSessions = Date.now() - tSessions0;

            // Agrupar por vehículo y día
            const summaryMap = new Map<string, {
                vehicleId: string;
                vehicleName: string;
                vehicleIdentifier: string;
                date: string;
                sessionIds: string[];
                totalDistanceKm: number;
                totalDurationSeconds: number;
                totalEvents: number;
                severity: {
                    grave: number;
                    moderada: number;
                    leve: number;
                };
                maxSpeed: number;
            }>();

            // ✅ CORRECCIÓN: Usar zona horaria local (Europe/Madrid) para dateKey
            // Esto evita problemas cuando una sesión empieza cerca de medianoche UTC
            const getLocalDateKey = (date: Date): string => {
                // Convertir a zona horaria Europe/Madrid usando Intl.DateTimeFormat
                const formatter = new Intl.DateTimeFormat('en-CA', {
                    timeZone: 'Europe/Madrid',
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit'
                });
                // Formato 'en-CA' devuelve YYYY-MM-DD directamente
                return formatter.format(date);
            };

            // Inicializar mapas de resumen
            for (const session of sessions) {
                const dateKey = getLocalDateKey(session.startTime);
                const summaryKey = `${session.vehicleId}_${dateKey}`;

                if (!summaryMap.has(summaryKey)) {
                    summaryMap.set(summaryKey, {
                        vehicleId: session.vehicleId,
                        vehicleName: session.Vehicle?.name || 'Desconocido',
                        vehicleIdentifier: session.Vehicle?.identifier || '',
                        date: dateKey,
                        sessionIds: [],
                        totalDistanceKm: 0,
                        totalDurationSeconds: 0,
                        totalEvents: 0,
                        severity: {
                            grave: 0,
                            moderada: 0,
                            leve: 0
                        },
                        maxSpeed: 0
                    });
                }

                const summary = summaryMap.get(summaryKey)!;
                summary.sessionIds.push(session.id);
            }

            // Obtener todas las métricas en batch (1 query en lugar de 2*N)
            const sessionIds = sessions.map(s => s.id);

            const { calculateDistanceFromGPS } = await import('../utils/distanceCalculator');

            // Una sola query GPS para todas las sesiones (evita 2*N queries que podían tardar 2 min)
            const tGps0 = Date.now();
            type GpsRow = { sessionId: string; latitude: number | null; longitude: number | null; timestamp: Date; speed: number | null };
            const allGpsPoints = sessionIds.length > 0
                ? await prisma.gpsMeasurement.findMany({
                    where: { sessionId: { in: sessionIds } },
                    orderBy: [{ sessionId: 'asc' }, { timestamp: 'asc' }],
                    select: { sessionId: true, latitude: true, longitude: true, timestamp: true, speed: true },
                    take: 150000
                }) as GpsRow[]
                : [];
            const msGps = Date.now() - tGps0;

            const gpsBySession = new Map<string, GpsRow[]>();
            for (const p of allGpsPoints) {
                const list = gpsBySession.get(p.sessionId) || [];
                list.push(p);
                gpsBySession.set(p.sessionId, list);
            }

            const sessionsWithDistance = sessions.map((session) => {
                let sessionDistanceKm = 0;
                const points = gpsBySession.get(session.id) || [];
                if (points.length > 1) {
                    const distanceResult = calculateDistanceFromGPS(points, {
                        enableSmoothing: true,
                        smoothingAlpha: 0.6,
                        maxJumpKm: 10,
                        minLat: 35,
                        maxLat: 45,
                        minLon: -10,
                        maxLon: 5
                    });
                    sessionDistanceKm = distanceResult.totalDistanceKm;
                }
                const validSpeeds = points.map(m => m.speed).filter((s): s is number => s !== null && s !== undefined);
                const maxSpeedMs = validSpeeds.length > 0 ? Math.max(...validSpeeds) : null;
                const maxSpeedKmh = maxSpeedMs !== null ? Math.round((maxSpeedMs * 3.6) * 100) / 100 : 0;

                return {
                    sessionId: session.id,
                    vehicleId: session.vehicleId,
                    dateKey: getLocalDateKey(session.startTime),
                    distanceKm: Math.round(sessionDistanceKm * 100) / 100,
                    durationSeconds: session.endTime
                        ? Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000)
                        : 0,
                    maxSpeed: maxSpeedKmh
                };
            });
            const msCompute = Date.now() - tGps0 - msGps; // tiempo agrupación + calculateDistance (síncrono)

            const tEvents0 = Date.now();
            const allEvents = await prisma.stability_events.findMany({
                where: { session_id: { in: sessionIds } },
                select: {
                    session_id: true,
                    severity: true,
                    details: true
                }
            });
            const msEvents = Date.now() - tEvents0;

            logger.info('getDailySummaryPayload phases', {
                msSessions,
                msGps,
                msCompute,
                msEvents,
                sessionsCount: sessions.length,
                gpsPointsCount: allGpsPoints.length
            });
            fetch('http://127.0.0.1:7242/ingest/e7169320-2f0f-4413-89c6-b60dbd32ca52', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    location: 'TelemetryV2Controller.getDailySummaryPayload',
                    message: 'dailySummary phases',
                    data: { msSessions, msGps, msCompute, msEvents, sessionsCount: sessions.length, gpsPointsCount: allGpsPoints.length },
                    timestamp: Date.now(),
                    sessionId: 'debug-session',
                    runId: 'run1'
                })
            }).catch(() => {});

            // Agregar métricas a resúmenes
            for (const sessionData of sessionsWithDistance) {
                const summaryKey = `${sessionData.vehicleId}_${sessionData.dateKey}`;
                const summary = summaryMap.get(summaryKey);
                const row = sessionData as { maxSpeed?: number };
                if (summary) {
                    summary.totalDistanceKm += sessionData.distanceKm;
                    summary.totalDurationSeconds += sessionData.durationSeconds;
                    if (row.maxSpeed != null) {
                        summary.maxSpeed = Math.max(summary.maxSpeed, row.maxSpeed);
                    }
                }
            }

            // Clasificar eventos por severidad
            for (const event of allEvents) {
                const session = sessions.find(s => s.id === event.session_id);
                if (!session) continue;

                const dateKey = getLocalDateKey(session.startTime);
                const summaryKey = `${session.vehicleId}_${dateKey}`;
                const summary = summaryMap.get(summaryKey);
                
                if (!summary) continue;

                summary.totalEvents++;

                const severity = event.severity?.toUpperCase() || '';
                const si = (event.details as any)?.si;
                
                // Si no hay severity, calcular desde SI
                if (!severity || severity === 'NULL') {
                    if (si !== null && si !== undefined) {
                        if (si < 0.20) {
                            summary.severity.grave++;
                        } else if (si < 0.35) {
                            summary.severity.moderada++;
                        } else {
                            summary.severity.leve++;
                        }
                    } else {
                        summary.severity.leve++; // Default
                    }
                } else {
                    if (severity === 'GRAVE' || severity === 'CRITICAL' || severity === 'HIGH') {
                        summary.severity.grave++;
                    } else if (severity === 'MODERADA' || severity === 'MODERATE' || severity === 'MEDIUM') {
                        summary.severity.moderada++;
                    } else {
                        summary.severity.leve++;
                    }
                }
            }

        const summaries = Array.from(summaryMap.values()).map(summary => {
            const avgSpeed = summary.totalDurationSeconds > 0
                ? Math.round((summary.totalDistanceKm / (summary.totalDurationSeconds / 3600)) * 100) / 100
                : 0;
            return {
                vehicleId: summary.vehicleId,
                vehicleName: summary.vehicleName,
                vehicleIdentifier: summary.vehicleIdentifier,
                date: summary.date,
                sessionIds: summary.sessionIds,
                totalDistanceKm: summary.totalDistanceKm,
                totalDurationSeconds: summary.totalDurationSeconds,
                avgSpeed,
                maxSpeed: summary.maxSpeed,
                totalEvents: summary.totalEvents,
                severity: summary.severity
            };
        });

        return summaries;
    }

    /**
     * GET /api/telemetry-v2/sessions/daily-summary
     * Obtiene resúmenes diarios agregados por vehículo
     * ✅ FASE 10: Endpoint para eliminar cálculos del frontend
     */
    getDailySummary = async (req: Request, res: Response) => {
        const { from, to, vehicleId } = req.query;
        const orgId = req.orgId || (req as any).user?.organizationId;

        if (!orgId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        try {
            const summaries = await this.getDailySummaryPayload({
                orgId,
                from: from as string,
                to: to as string,
                vehicleId: vehicleId as string
            });
            return res.json({
                success: true,
                data: {
                    summaries
                }
            });
        } catch (error: any) {
            logger.error('Error en TelemetryV2Controller.getDailySummary', {
                error: error.message,
                stack: error.stack,
                query: req.query,
                orgId: req.orgId
            });
            return res.status(500).json({
                success: false,
                error: 'Error interno del servidor',
                message: error.message
            });
        }
    };

    /**
     * GET /api/telemetry-v2/sessions/available-dates
     * Devuelve las fechas (YYYY-MM-DD) que tienen sesiones, agrupadas por fecha local (Europe/Madrid).
     * Endpoint ligero: solo consulta startTime de Session, sin cargar GPS ni eventos.
     * Parámetros: from, to (obligatorios), vehicleId (opcional)
     */
    getAvailableDates = async (req: Request, res: Response) => {
        const from = (req.query.from as string) || (req.query.startDate as string);
        const to = (req.query.to as string) || (req.query.endDate as string);
        const vehicleId = req.query.vehicleId as string | undefined;
        const orgId = req.orgId || (req as any).user?.organizationId;

        if (!orgId) {
            return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        }
        if (!from || !to) {
            return res.status(400).json({ success: false, error: 'Parámetros from y to son obligatorios' });
        }

        try {
            const conditions: string[] = ['"organizationId" = $1'];
            const queryParams: (string | number | Date)[] = [orgId];
            let paramIdx = 2;

            if (vehicleId) {
                conditions.push(`"vehicleId" = $${paramIdx}`);
                queryParams.push(vehicleId);
                paramIdx++;
            }

            conditions.push(`"startTime" >= $${paramIdx}`);
            const fromBounds = from.includes('T') ? new Date(from) : getMadridDayBounds(from).start;
            queryParams.push(fromBounds);
            paramIdx++;

            conditions.push(`"startTime" <= $${paramIdx}`);
            const toBounds = to.includes('T')
                ? (() => { const d = new Date(to); d.setHours(23, 59, 59, 999); return d; })()
                : getMadridDayBounds(to).end;
            queryParams.push(toBounds);
            paramIdx++;

            const whereClause = conditions.join(' AND ');

            // Consulta ligera: solo startTime de sesiones, sin GPS ni eventos
            const rows = await prisma.$queryRawUnsafe<{ startTime: Date }[]>(
                `SELECT "startTime" FROM "Session" WHERE ${whereClause} ORDER BY "startTime" ASC`,
                ...queryParams
            );

            // Agrupar por fecha local (Europe/Madrid) para obtener fechas únicas
            const getLocalDateKey = (date: Date): string => {
                const formatter = new Intl.DateTimeFormat('en-CA', {
                    timeZone: 'Europe/Madrid',
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit'
                });
                return formatter.format(date);
            };

            const dateSet = new Set<string>();
            for (const row of rows) {
                dateSet.add(getLocalDateKey(row.startTime));
            }

            return res.json({
                success: true,
                dates: Array.from(dateSet).sort()
            });
        } catch (error: any) {
            logger.error('Error en TelemetryV2Controller.getAvailableDates', {
                error: error.message,
                stack: error.stack,
                query: req.query,
                orgId
            });
            return res.status(500).json({
                success: false,
                error: 'Error interno del servidor',
                message: error.message
            });
        }
    };

    /**
     * Convierte grados a radianes
     */
    private toRadians(degrees: number): number {
        return degrees * (Math.PI / 180);
    }

    private applyDownsample(points: any[], downsample: string): any[] {
        if (downsample === 'none' || points.length === 0) {
            return points;
        }

        const result = [points[0]]; // Siempre incluir el primer punto
        let lastIncludedTime = new Date(points[0].timestamp).getTime();

        for (let i = 1; i < points.length; i++) {
            const currentTime = new Date(points[i].timestamp).getTime();
            const timeDiff = currentTime - lastIncludedTime;

            let shouldInclude = false;

            switch (downsample) {
                case '5s':
                    shouldInclude = timeDiff >= 5000;
                    break;
                case '10s':
                    shouldInclude = timeDiff >= 10000;
                    break;
                case '100m':
                    // Calcular distancia desde el último punto incluido
                    const lastPoint = result[result.length - 1];
                    const latDiff = points[i].latitude - lastPoint.latitude;
                    const lngDiff = points[i].longitude - lastPoint.longitude;
                    const distance = Math.sqrt(latDiff * latDiff + lngDiff * lngDiff) * 111000; // En metros
                    shouldInclude = distance >= 100;
                    break;
            }

            if (shouldInclude) {
                result.push(points[i]);
                lastIncludedTime = currentTime;
            }
        }

        return result;
    }
}
