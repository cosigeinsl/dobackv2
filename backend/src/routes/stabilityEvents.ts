import { PrismaClient, Prisma } from '@prisma/client';
import { Router } from 'express';
import { requireOrg } from '../middleware/requireOrg';
import { authenticate } from '../middleware/auth';
import { logger } from '../utils/logger';
import { normalizeSeverityUpper } from '../utils/severity';

const router = Router();
const prisma = new PrismaClient();

// ✅ SEGURIDAD: Middleware de autenticación para todas las rutas
router.use(authenticate);
router.use(requireOrg);

type RawSi = number | string | null | undefined;

function normalizeSiValue(raw: RawSi): number {
    if (raw === null || raw === undefined) {
        return 0;
    }
    const value = Number(raw);
    if (!Number.isFinite(value)) {
        return 0;
    }

    if (value > 1 && value <= 120) {
        return Math.min(Math.max(value / 100, 0), 1);
    }

    if (value > 0 && value < 0.2) {
        const scaled = value * 100;
        if (scaled <= 1.2) {
            return Math.min(Math.max(scaled, 0), 1);
        }
    }

    if (value < 0) {
        return 0;
    }

    return Math.min(Math.max(value, 0), 1);
}

function formatSiDisplay(si: number): string {
    return si <= 0 ? '0.00' : si.toFixed(2);
}

function classifySeverityBySi(si: number): 'G' | 'M' | 'L' {
    // ✅ CORRECCIÓN: Clasificación según umbrales oficiales
    // SI <= 0.20 → grave (G)
    // 0.20 < SI <= 0.35 → moderada (M)
    // 0.35 < SI <= 0.50 → leve (L)
    // SI > 0.50 → leve (L)
    if (si <= 0.20) return 'G';
    if (si <= 0.35) return 'M';
    if (si <= 0.50) return 'L';
    return 'L'; // SI > 0.50 también es leve
}

async function resolveFallbackSi(
    sessionId: string,
    timestamp: Date
): Promise<number> {
    const windowStart = new Date(timestamp.getTime() - 30_000);
    const windowEnd = new Date(timestamp.getTime() + 30_000);

    const measurement = await prisma.stabilityMeasurement.findFirst({
        where: {
            sessionId,
            timestamp: {
                gte: windowStart,
                lte: windowEnd
            }
        },
        orderBy: {
            timestamp: 'asc'
        }
    });

    if (!measurement) {
        return 0;
    }

    return normalizeSiValue(measurement.si);
}

type StabilityEventWithSession = Awaited<ReturnType<typeof prisma.stability_events.findMany>>[number] & {
    Session?: { vehicleId: string; Vehicle?: { name: string; identifier: string } | null } | null;
};

async function transformEvents(
    events: StabilityEventWithSession[],
    includeGps: boolean
) {
    const processed: Array<Record<string, unknown>> = [];

    for (const event of events) {
        if (!event) continue;
        const details = (event.details as Record<string, unknown>) || {};
        interface StabilityValores { si?: number; SI?: number; ax?: number; ay?: number; az?: number; ltr?: number; ssf?: number; drs?: number; [k: string]: unknown }
        const valores = (details.valores as StabilityValores) || {} as StabilityValores;

        const rawSi: RawSi =
            valores.si ??
            (details.si as RawSi) ??
            (details.SI as RawSi) ??
            null;

        let si = normalizeSiValue(rawSi);

        if (si === 0 && event.session_id) {
            si = await resolveFallbackSi(event.session_id, event.timestamp);
        }

        if (si === 0) {
            logger.warn('Evento descartado por SI inválido', {
                eventId: event.id,
                sessionId: event.session_id,
                rawSi
            });
            continue;
        }

        const severity = normalizeSeverityUpper(classifySeverityBySi(si));

        processed.push({
            id: event.id,
            vehicle_id: event.Session?.vehicleId || 'unknown',
            vehicle_name:
                event.Session?.Vehicle?.name ||
                event.Session?.Vehicle?.identifier ||
                'Vehículo desconocido',
            timestamp: event.timestamp.toISOString(),
            event_type: event.type || 'EVENTO_ESTABILIDAD',
            severity,
            // ✅ FASE 1: Añadir turnDirection
            turn_direction: event.turn_direction || 'recto',
            lateral_accel: event.lateral_accel ?? valores.ax ?? 0,
            longitudinal_accel: event.longitudinal_accel ?? valores.ay ?? 0,
            vertical_accel: event.vertical_accel ?? valores.az ?? 0,
            angular_velocity: event.angular_velocity ?? 0,
            speed: detallesCan(details)?.vehicleSpeed ?? 0,
            speed_limit: detallesCan(details)?.speedLimit ?? 50,
            rotativo: !!detallesCan(details)?.rotativo,
            road_type: (detallesCan(details)?.roadType as string) ?? 'urban',
            location: formatLocation(event.lat, event.lon),
            gps_lat: includeGps ? event.lat : null,
            gps_lng: includeGps ? event.lon : null,
            ltr: valores.ltr ?? 0,
            ssf: valores.ssf ?? 0,
            drs: valores.drs ?? 0,
            lateral_acceleration: event.lateral_accel ?? valores.ay ?? 0,
            longitudinal_acceleration: event.longitudinal_accel ?? valores.ax ?? 0,
            vertical_acceleration: event.vertical_accel ?? valores.az ?? 0,
            si: Number(si.toFixed(3)),
            si_display: formatSiDisplay(si),
            session_id: event.session_id
        });
    }

    return processed;
}

interface CanDetails {
    vehicleSpeed?: number;
    speedLimit?: number;
    rotativo?: boolean;
    roadType?: string;
    [key: string]: unknown;
}

function detallesCan(details: Record<string, unknown>): CanDetails | null {
    if (!details || typeof details !== 'object' || Array.isArray(details)) return null;
    const canData = details['can'] ?? details['telemetria'];
    if (!canData || typeof canData !== 'object' || Array.isArray(canData)) return null;
    return canData as CanDetails;
}

function formatLocation(lat?: number | null, lon?: number | null): string {
    if (!Number.isFinite(lat as number) || !Number.isFinite(lon as number)) {
        return '0.0000, 0.0000';
    }
    return `${(lat as number).toFixed(4)}, ${(lon as number).toFixed(4)}`;
}

/**
 * GET /api/stability-events (endpoint raíz)
 * Obtiene eventos de estabilidad con datos GPS
 */
router.get('/', async (req, res) => {
    try {
        const organizationId = req.orgId || req.user?.organizationId;
        const {
            limit = 'all', // ✅ CORRECCIÓN: Cambiado de '100' a 'all' por defecto
            includeGPS = 'false',
            vehicleIds,
            startDate,
            endDate,
            minSeverity = 'all' // grave | moderada | leve | all. moderada = solo GRAVE+MODERADA
        } = req.query;

        logger.info('Eventos de estabilidad solicitados (raíz)', {
            organizationId,
            limit,
            includeGPS,
            vehicleIds,
            startDate,
            endDate,
            minSeverity
        });

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID is required'
            });
        }

        // Construir filtros para la consulta
        const sessionFilter: Prisma.SessionWhereInput = { organizationId };

        // Filtro por vehículos
        if (vehicleIds) {
            const vehicleIdsArray = (Array.isArray(vehicleIds)
                ? vehicleIds
                : (vehicleIds as string).split(',')) as string[];
            sessionFilter.vehicleId = { in: vehicleIdsArray };
        }

        const whereConditions: Prisma.stability_eventsWhereInput = {
            Session: sessionFilter
        };

        // Filtro por fechas
        if (startDate && endDate) {
            whereConditions.timestamp = {
                gte: new Date(startDate as string),
                lte: new Date(endDate as string)
            };
        }

        // Obtener eventos reales de la base de datos
        const takeValue = Array.isArray(limit) ? limit[0] : limit;
        const normalizedLimit = typeof takeValue === 'string' ? takeValue.toLowerCase() : `${takeValue}`;
        const shouldLimit = normalizedLimit !== 'all';
        const numericLimit = shouldLimit ? Number.parseInt(normalizedLimit, 10) : undefined;

        const queryOptions: Parameters<typeof prisma.stability_events.findMany>[0] = {
            where: whereConditions,
            include: {
                Session: {
                    include: {
                        Vehicle: {
                            select: {
                                name: true,
                                identifier: true
                            }
                        }
                    }
                }
            },
            orderBy: {
                timestamp: 'desc'
            }
        };

        if (
            shouldLimit &&
            Number.isFinite(numericLimit) &&
            (numericLimit as unknown as number) > 0
        ) {
            queryOptions.take = numericLimit as unknown as number;
        }

        const events = await prisma.stability_events.findMany(queryOptions);

        let processedEvents = await transformEvents(events, includeGPS === 'true');

        // ✅ Filtro por severidad mínima (solo importantes por defecto si se solicita)
        const minSev = String(minSeverity || 'all').toLowerCase();
        if (minSev === 'grave') {
            processedEvents = processedEvents.filter((e) => String(e.severity || '').toUpperCase() === 'GRAVE');
        } else if (minSev === 'moderada') {
            processedEvents = processedEvents.filter((e) => {
                const s = String(e.severity || '').toUpperCase();
                return s === 'GRAVE' || s === 'MODERADA';
            });
        }
        // leve y all: no filtrar (mostrar todos)

        logger.info('Eventos de estabilidad obtenidos de BD', {
            organizationId,
            count: processedEvents.length,
            includeGPS: includeGPS === 'true',
            requestedLimit: limit
        });

        return res.json({
            success: true,
            data: processedEvents,
            total: processedEvents.length,
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        logger.error('Error obteniendo eventos de estabilidad', { error });
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor'
        });
    }
});

/**
 * GET /api/stability-events/events (legacy endpoint)
 * Obtiene eventos de estabilidad con datos GPS
 */
router.get('/events', async (req, res) => {
    try {
        const organizationId = req.orgId;
        const { limit = '100', includeGPS = 'false', minSeverity = 'all' } = req.query;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID is required'
            });
        }

        // Obtener datos reales de la base de datos
        try {
            const takeValue = Array.isArray(limit) ? limit[0] : limit;
            const normalizedLimit = typeof takeValue === 'string' ? takeValue.toLowerCase() : `${takeValue}`;
            const shouldLimit = normalizedLimit !== 'all';
            const numericLimit = shouldLimit ? Number.parseInt(normalizedLimit, 10) : undefined;

            const queryOptions: Parameters<typeof prisma.stability_events.findMany>[0] = {
                where: {
                    Session: {
                        organizationId
                    }
                },
                include: {
                    Session: {
                        include: {
                            Vehicle: {
                                select: {
                                    name: true,
                                    identifier: true
                                }
                            }
                        }
                    }
                },
                orderBy: {
                    timestamp: 'desc'
                }
            };

            if (
                shouldLimit &&
                Number.isFinite(numericLimit) &&
                (numericLimit as unknown as number) > 0
            ) {
                queryOptions.take = numericLimit as unknown as number;
            }

            const events = await prisma.stability_events.findMany(queryOptions);

            let processedEvents = await transformEvents(events, includeGPS === 'true');

            const minSev = String(minSeverity || 'all').toLowerCase();
            if (minSev === 'grave') {
                processedEvents = processedEvents.filter((e) => String(e.severity || '').toUpperCase() === 'GRAVE');
            } else if (minSev === 'moderada') {
                processedEvents = processedEvents.filter((e) => {
                    const s = String(e.severity || '').toUpperCase();
                    return s === 'GRAVE' || s === 'MODERADA';
                });
            }

            logger.info('Eventos de estabilidad obtenidos', {
                organizationId,
                count: processedEvents.length,
                includeGPS: includeGPS === 'true',
                requestedLimit: limit
            });

            return res.json({
                success: true,
                data: processedEvents,
                total: processedEvents.length,
                timestamp: new Date().toISOString()
            });

        } catch (dbError) {
            logger.warn('Error obteniendo datos de BD, usando datos mock', { error: dbError });

            // Fallback a datos mock
            const mockEvents = [
                {
                    id: '1',
                    vehicle_id: 'DOBACK023',
                    vehicle_name: 'Bomba Escalera 1',
                    timestamp: new Date().toISOString(),
                    event_type: 'CURVA_PELIGROSA',
                    severity: 'G',
                    speed: 65,
                    speed_limit: 50,
                    rotativo: true,
                    road_type: 'urban',
                    location: 'Madrid Centro',
                    gps_lat: includeGPS === 'true' ? 40.4168 : null,
                    gps_lng: includeGPS === 'true' ? -3.7038 : null,
                    ltr: 0.8,
                    ssf: 0.7,
                    drs: 0.6,
                    lateral_acceleration: 2.5,
                    longitudinal_acceleration: 1.2,
                    vertical_acceleration: 0.8
                },
                {
                    id: '2',
                    vehicle_id: 'DOBACK024',
                    vehicle_name: 'Bomba Escalera 2',
                    timestamp: new Date(Date.now() - 30 * 60 * 1000).toISOString(),
                    event_type: 'FRENADA_BRUSCA',
                    severity: 'M',
                    speed: 45,
                    speed_limit: 50,
                    rotativo: false,
                    road_type: 'urban',
                    location: 'Madrid Centro',
                    gps_lat: includeGPS === 'true' ? 40.4178 : null,
                    gps_lng: includeGPS === 'true' ? -3.7048 : null,
                    ltr: 0.6,
                    ssf: 0.5,
                    drs: 0.4,
                    lateral_acceleration: 1.8,
                    longitudinal_acceleration: 2.1,
                    vertical_acceleration: 0.6
                },
                {
                    id: '3',
                    vehicle_id: 'DOBACK025',
                    vehicle_name: 'Ambulancia 1',
                    timestamp: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
                    event_type: 'ACELERACION_BRUSCA',
                    severity: 'L',
                    speed: 55,
                    speed_limit: 50,
                    rotativo: true,
                    road_type: 'urban',
                    location: 'Madrid Centro',
                    gps_lat: includeGPS === 'true' ? 40.4158 : null,
                    gps_lng: includeGPS === 'true' ? -3.7028 : null,
                    ltr: 0.4,
                    ssf: 0.3,
                    drs: 0.2,
                    lateral_acceleration: 1.2,
                    longitudinal_acceleration: 2.8,
                    vertical_acceleration: 0.4
                }
            ];

            return res.json({
                success: true,
                data: mockEvents,
                total: mockEvents.length,
                timestamp: new Date().toISOString(),
                note: 'Datos mock utilizados'
            });
        }

    } catch (error) {
        logger.error('Error obteniendo eventos de estabilidad', { error });
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor'
        });
    }
});

/**
 * GET /api/stability/events/:id
 * Obtiene detalles de un evento específico
 */
router.get('/events/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const organizationId = req.orgId;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID is required'
            });
        }

        try {
            const event = await prisma.stability_events.findFirst({
                where: {
                    id: id,
                    Session: { organizationId }
                },
                include: {
                    Session: {
                        include: {
                            Vehicle: {
                                select: { name: true, licensePlate: true }
                            }
                        }
                    }
                }
            });

            if (!event) {
                return res.status(404).json({
                    success: false,
                    error: 'Evento no encontrado'
                });
            }

            const details = (event.details as Record<string, unknown>) || {};
            const can = (details.can as Record<string, unknown>) || {};
            res.json({
                success: true,
                data: {
                    id: event.id,
                    vehicle_id: event.Session?.vehicleId ?? 'unknown',
                    vehicle_name: event.Session?.Vehicle?.name ?? `Vehículo ${event.Session?.vehicleId ?? ''}`,
                    timestamp: event.timestamp,
                    event_type: event.type,
                    severity: event.severity,
                    speed: event.speed ?? 0,
                    speed_limit: (can.speedLimit as number) ?? 50,
                    rotativo: event.rotativoState === 1,
                    road_type: (can.roadType as string) ?? 'urban',
                    location: formatLocation(event.lat, event.lon) || 'Madrid',
                    gps_lat: event.lat,
                    gps_lng: event.lon,
                    ltr: (can.ltr as number) ?? 0,
                    ssf: (can.ssf as number) ?? 0,
                    drs: (can.drs as number) ?? 0,
                    lateral_acceleration: event.lateral_accel ?? 0,
                    longitudinal_acceleration: event.longitudinal_accel ?? 0,
                    vertical_acceleration: event.vertical_accel ?? 0
                },
                timestamp: new Date().toISOString()
            });

        } catch (dbError) {
            logger.warn('Error obteniendo evento de BD', { error: dbError });
            res.status(404).json({
                success: false,
                error: 'Evento no encontrado'
            });
        }

    } catch (error) {
        logger.error('Error obteniendo evento de estabilidad', { error });
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor'
        });
    }
});

/**
 * GET /api/stability/statistics
 * Obtiene estadísticas de eventos de estabilidad
 */
router.get('/statistics', async (req, res) => {
    try {
        const organizationId = req.orgId;
        const { period = '7d' } = req.query;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID is required'
            });
        }

        // Calcular fecha de inicio según el período
        const now = new Date();
        let startDate = new Date();

        switch (period) {
            case '1d':
                startDate.setDate(now.getDate() - 1);
                break;
            case '7d':
                startDate.setDate(now.getDate() - 7);
                break;
            case '30d':
                startDate.setDate(now.getDate() - 30);
                break;
            default:
                startDate.setDate(now.getDate() - 7);
        }

        try {
            const stats = await prisma.stability_events.aggregate({
                where: {
                    Session: { organizationId },
                    timestamp: { gte: startDate }
                },
                _count: { id: true },
                _avg: { speed: true }
            });

            const severityStats = await prisma.stability_events.groupBy({
                by: ['severity'],
                where: {
                    Session: { organizationId },
                    timestamp: { gte: startDate }
                },
                _count: { id: true }
            });

            const countId = typeof stats._count === 'object' && stats._count && 'id' in stats._count ? stats._count.id : 0;
            const statistics = {
                totalEvents: countId,
                averageSpeed: stats._avg?.speed ?? 0,
                averageLTR: 0,
                averageSSF: 0,
                averageDRS: 0,
                severityBreakdown: severityStats.reduce((acc, item) => {
                    const n = typeof item._count === 'object' && item._count && 'id' in item._count ? item._count.id : 0;
                    acc[item.severity ?? 'LEVE'] = n;
                    return acc;
                }, {} as Record<string, number>),
                period: period,
                startDate: startDate.toISOString(),
                endDate: now.toISOString()
            };

            res.json({
                success: true,
                data: statistics,
                timestamp: new Date().toISOString()
            });

        } catch (dbError) {
            logger.warn('Error obteniendo estadísticas de BD, usando datos mock', { error: dbError });

            // Fallback a datos mock
            const mockStats = {
                totalEvents: 47,
                averageSpeed: 52.3,
                averageLTR: 0.65,
                averageSSF: 0.58,
                averageDRS: 0.42,
                severityBreakdown: {
                    'G': 3,
                    'M': 8,
                    'L': 36
                },
                period: period,
                startDate: startDate.toISOString(),
                endDate: now.toISOString()
            };

            res.json({
                success: true,
                data: mockStats,
                timestamp: new Date().toISOString(),
                note: 'Estadísticas mock utilizadas'
            });
        }

    } catch (error) {
        logger.error('Error obteniendo estadísticas de estabilidad', { error });
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor'
        });
    }
});

export default router;
