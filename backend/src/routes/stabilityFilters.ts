import { PrismaClient, Prisma } from '@prisma/client';
import { Router } from 'express';
import { requireOrg } from '../middleware/requireOrg';
import { authenticate } from '../middleware/auth';
import { logger } from '../utils/logger';
import { normalizeSeverityLower } from '../utils/severity';

const router = Router();
const prisma = new PrismaClient();

// ✅ SEGURIDAD: Middleware de autenticación para todas las rutas
router.use(authenticate);
router.use(requireOrg);

// Interface para punto crítico
interface CriticalPoint {
    id: string;
    lat: number;
    lng: number;
    location: string;
    severity: 'grave' | 'moderada' | 'leve';
    frequency: number;
    lastOccurrence: string;
    vehicleIds: string[];
}

// Interface para filtros de estabilidad
interface StabilityFilters {
    severity?: 'all' | 'grave' | 'moderada' | 'leve';
    minFrequency?: number;
    vehicleIds?: string[];
    startDate?: string;
    endDate?: string;
    parkId?: string;
}

/**
 * GET /api/stability/critical-points
 * Obtiene puntos críticos con filtros de gravedad y frecuencia
 */
router.get('/critical-points', async (req, res) => {
    try {
        // ✅ SEGURIDAD: Validación estricta de organizationId (sin fallback)
        const organizationId = req.user?.organizationId || req.orgId;
        if (!organizationId) {
            logger.error('Organization ID no encontrado en /critical-points');
            return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        }
        const filters: StabilityFilters = {
            severity: (req.query.severity as StabilityFilters['severity']) || 'all',
            minFrequency: parseInt(req.query.minFrequency as string) || 1,
            vehicleIds: req.query.vehicleIds ? (req.query.vehicleIds as string).split(',') : undefined,
            startDate: req.query.startDate as string,
            endDate: req.query.endDate as string,
            parkId: req.query.parkId as string
        };

        logger.info('Obteniendo puntos críticos', { organizationId, filters });

        // Construir condiciones de filtro (stability_events se filtra por Session)
        const whereConditions: Prisma.stability_eventsWhereInput = {
            Session: { organizationId }
        };

        if (filters.startDate && filters.endDate) {
            whereConditions.timestamp = {
                gte: new Date(filters.startDate),
                lte: new Date(filters.endDate)
            };
        }

        if (filters.vehicleIds && filters.vehicleIds.length > 0) {
            whereConditions.Session = { ...whereConditions.Session, vehicleId: { in: filters.vehicleIds } };
        }

        if (filters.parkId) {
            whereConditions.Session = { ...whereConditions.Session, parkId: filters.parkId };
        }

        const events = await prisma.stability_events.findMany({
            where: whereConditions,
            select: {
                id: true,
                session_id: true,
                Session: {
                    select: {
                        vehicleId: true,
                        Vehicle: { select: { name: true } }
                    }
                },
                timestamp: true,
                lat: true,
                lon: true,
                severity: true,
                speed: true,
                rotativoState: true
            },
            orderBy: { timestamp: 'desc' }
        });

        logger.info(`Encontrados ${events.length} eventos de estabilidad`);

        // Procesar eventos para obtener puntos críticos
        const pointsMap = new Map<string, CriticalPoint>();

        events.forEach((event) => {
            const lat = event.lat ?? 0;
            const lon = event.lon ?? 0;
            const key = `${lat.toFixed(4)},${lon.toFixed(4)}`;
            const vehicleId = event.Session?.vehicleId ?? 'unknown';
            const location = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;

            if (pointsMap.has(key)) {
                const point = pointsMap.get(key)!;
                point.frequency++;
                point.vehicleIds = [...new Set([...point.vehicleIds, vehicleId])];

                if (new Date(event.timestamp) > new Date(point.lastOccurrence)) {
                    point.lastOccurrence = event.timestamp.toISOString();
                }

                const severityOrder = { grave: 3, moderada: 2, leve: 1 };
                const currentSeverityOrder = severityOrder[point.severity];
                const eventSeverityOrder = severityOrder[normalizeSeverityLower(event.severity ?? '') as keyof typeof severityOrder] || 0;

                if (eventSeverityOrder > currentSeverityOrder) {
                    point.severity = (normalizeSeverityLower(event.severity ?? '') || 'leve') as 'grave' | 'moderada' | 'leve';
                }
            } else {
                const normalizedSeverity = normalizeSeverityLower(event.severity ?? '') || 'leve';

                pointsMap.set(key, {
                    id: key,
                    lat,
                    lng: lon,
                    location,
                    severity: normalizedSeverity,
                    frequency: 1,
                    lastOccurrence: event.timestamp.toISOString(),
                    vehicleIds: [vehicleId]
                });
            }
        });

        // Convertir a array y aplicar filtros
        let criticalPoints = Array.from(pointsMap.values());

        // Filtro de severidad
        if (filters.severity !== 'all') {
            const severityFilter = normalizeSeverityLower(filters.severity) || 'leve';
            criticalPoints = criticalPoints.filter(point => point.severity === severityFilter);
        }

        // Filtro de frecuencia mínima
        criticalPoints = criticalPoints.filter(point => point.frequency >= filters.minFrequency!);

        // Ordenar por frecuencia y severidad
        criticalPoints.sort((a, b) => {
            // Primero por frecuencia
            if (b.frequency !== a.frequency) {
                return b.frequency - a.frequency;
            }
            // Luego por severidad
            const severityOrder = { grave: 3, moderada: 2, leve: 1 };
            return severityOrder[b.severity] - severityOrder[a.severity];
        });

        logger.info(`Procesados ${criticalPoints.length} puntos críticos`);

        res.json({
            success: true,
            data: {
                criticalPoints,
                totalEvents: events.length,
                totalPoints: pointsMap.size,
                filteredPoints: criticalPoints.length,
                filters
            }
        });

    } catch (error) {
        logger.error('Error obteniendo puntos críticos:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor',
            details: (error as Error).message
        });
    }
});

/**
 * GET /api/stability/events
 * Obtiene eventos de estabilidad con filtros
 */
router.get('/events', async (req, res) => {
    try {
        // ✅ SEGURIDAD: Validación estricta de organizationId (sin fallback)
        const organizationId = req.user?.organizationId || req.orgId;
        if (!organizationId) {
            logger.error('Organization ID no encontrado en /events');
            return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        }
        const filters: StabilityFilters = {
            severity: (req.query.severity as StabilityFilters['severity']) || 'all',
            vehicleIds: req.query.vehicleIds ? (req.query.vehicleIds as string).split(',') : undefined,
            startDate: req.query.startDate as string,
            endDate: req.query.endDate as string,
            parkId: req.query.parkId as string
        };

        logger.info('Obteniendo eventos de estabilidad', { organizationId, filters });

        const whereConditions: Prisma.stability_eventsWhereInput = {
            Session: { organizationId }
        };

        // Filtro por fechas
        if (filters.startDate && filters.endDate) {
            whereConditions.timestamp = {
                gte: new Date(filters.startDate),
                lte: new Date(filters.endDate)
            };
        }

        if (filters.vehicleIds && filters.vehicleIds.length > 0) {
            whereConditions.Session = { ...whereConditions.Session, vehicleId: { in: filters.vehicleIds } };
        }

        if (filters.parkId) {
            whereConditions.Session = { ...whereConditions.Session, parkId: filters.parkId };
        }

        if (filters.severity && filters.severity !== 'all') {
            const normalizedSeverity = normalizeSeverityLower(filters.severity);
            if (normalizedSeverity) {
                whereConditions.severity = normalizedSeverity;
            }
        }

        const events = await prisma.stability_events.findMany({
            where: whereConditions,
            select: {
                id: true,
                session_id: true,
                Session: {
                    select: {
                        vehicleId: true,
                        Vehicle: { select: { name: true } }
                    }
                },
                timestamp: true,
                lat: true,
                lon: true,
                severity: true,
                speed: true,
                rotativoState: true,
                details: true
            },
            orderBy: { timestamp: 'desc' },
            take: 1000
        });

        logger.info(`Encontrados ${events.length} eventos de estabilidad`);

        const formatLoc = (lat: number | null | undefined, lon: number | null | undefined) =>
            lat != null && lon != null ? `${lat.toFixed(4)}, ${lon.toFixed(4)}` : '0.0000, 0.0000';
        const detailsDesc = (d: unknown) => (d && typeof d === 'object' && 'description' in d ? (d as { description?: string }).description : null);

        res.json({
            success: true,
            data: {
                events: events.map(event => ({
                    id: event.id,
                    vehicleId: event.Session?.vehicleId ?? '',
                    vehicleName: event.Session?.Vehicle?.name ?? '',
                    timestamp: event.timestamp.toISOString(),
                    lat: event.lat,
                    lng: event.lon,
                    location: formatLoc(event.lat, event.lon),
                    severity: event.severity,
                    stability: null,
                    speed: event.speed,
                    rotativo: event.rotativoState === 1,
                    acceleration: null,
                    heading: null,
                    description: detailsDesc(event.details),
                    sessionId: event.session_id
                })),
                total: events.length,
                filters
            }
        });

    } catch (error) {
        logger.error('Error obteniendo eventos de estabilidad:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor',
            details: (error as Error).message
        });
    }
});

export default router;
