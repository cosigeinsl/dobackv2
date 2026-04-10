/**
 * Pipeline Report Routes
 *
 * Reportes de estado del pipeline de ingesta: rechazos, salud GPS,
 * sesiones fantasma, y estadísticas de procesamiento.
 */
import { Router, Request, Response } from 'express';
import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';

const router = Router();
const logger = createLogger('PipelineReport');

/**
 * GET /api/pipeline/report/rejections
 * Resumen de sesiones rechazadas agrupado por categoría
 */
router.get('/rejections', async (req: Request, res: Response) => {
    try {
        const orgId = (req as any).orgId;

        const events = await prisma.processingEvent.findMany({
            where: {
                organizationId: orgId,
                metadata: { not: undefined }
            },
            select: {
                metadata: true,
                timestamp: true,
                fileName: true,
                vehicleId: true
            },
            orderBy: { timestamp: 'desc' },
            take: 5000
        });

        const rejectionsByCategory: Record<string, { count: number; examples: string[] }> = {};
        let totalRejected = 0;
        let totalProcessed = 0;

        for (const event of events) {
            const meta = event.metadata as any;
            if (!meta) continue;
            totalProcessed++;

            const problemas = meta.problemas;
            if (!Array.isArray(problemas) || problemas.length === 0) continue;

            for (const p of problemas) {
                totalRejected++;
                const error = String(p.error || 'Sin detalle');

                let category: string;
                if (error.includes('Sin archivo GPS')) category = 'GPS no disponible';
                else if (error.includes('Sin GPS y sin posición')) category = 'GPS sin posición previa';
                else if (error.includes('Distancia recorrida')) category = 'Distancia insuficiente (<500m)';
                else if (error.includes('Velocidad máxima')) category = 'Velocidad insuficiente (<8km/h)';
                else if (error.includes('duplicada')) category = 'Sesión duplicada';
                else if (error.includes('Duración')) category = 'Duración inválida';
                else if (error.includes('Falta ESTABILIDAD')) category = 'Faltan archivos requeridos';
                else if (error.includes('Menos de 2 puntos GPS')) category = 'GPS insuficiente (<2 puntos)';
                else if (error.includes('Sin detalle')) category = 'Sin detalle de validación';
                else category = error.substring(0, 60);

                if (!rejectionsByCategory[category]) {
                    rejectionsByCategory[category] = { count: 0, examples: [] };
                }
                rejectionsByCategory[category].count++;
                if (rejectionsByCategory[category].examples.length < 3) {
                    rejectionsByCategory[category].examples.push(
                        `${meta.groupKey || event.fileName} — ${error}`
                    );
                }
            }
        }

        const sorted = Object.entries(rejectionsByCategory)
            .sort((a, b) => b[1].count - a[1].count)
            .map(([category, data]) => ({ category, ...data }));

        res.json({
            success: true,
            data: {
                totalProcessed,
                totalRejected,
                rejectionRate: totalProcessed > 0
                    ? `${((totalRejected / totalProcessed) * 100).toFixed(1)}%`
                    : '0%',
                categories: sorted
            }
        });
    } catch (error) {
        logger.error('Error generando reporte de rechazos:', error);
        res.status(500).json({ success: false, error: 'Error generando reporte' });
    }
});

/**
 * GET /api/pipeline/report/gps-health
 * Salud GPS por vehículo — detecta hardware defectuoso
 */
router.get('/gps-health', async (req: Request, res: Response) => {
    try {
        const orgId = (req as any).orgId;

        const events = await prisma.processingEvent.findMany({
            where: { organizationId: orgId, metadata: { not: undefined } },
            select: {
                metadata: true,
                vehicleId: true
            },
            take: 10000
        });

        const vehicleStats: Record<string, { total: number; withGps: number; withoutGps: number }> = {};

        for (const event of events) {
            const meta = event.metadata as any;
            if (!meta?.groupKey || !event.vehicleId) continue;

            if (!vehicleStats[event.vehicleId]) {
                vehicleStats[event.vehicleId] = { total: 0, withGps: 0, withoutGps: 0 };
            }
            vehicleStats[event.vehicleId].total++;
            if ((meta.gpsSessionsCount || 0) > 0) {
                vehicleStats[event.vehicleId].withGps++;
            } else {
                vehicleStats[event.vehicleId].withoutGps++;
            }
        }

        // Get vehicle names
        const vehicleIds = Object.keys(vehicleStats);
        const vehicles = await prisma.vehicle.findMany({
            where: { id: { in: vehicleIds } },
            select: { id: true, identifier: true, name: true }
        });
        const vehicleMap = new Map(vehicles.map(v => [v.id, v]));

        const report = Object.entries(vehicleStats)
            .map(([vehicleId, stats]) => {
                const vehicle = vehicleMap.get(vehicleId);
                const pctOk = stats.total > 0
                    ? Math.round((stats.withGps / stats.total) * 100)
                    : 0;
                return {
                    vehicleId,
                    identifier: vehicle?.identifier || 'unknown',
                    name: vehicle?.name || 'unknown',
                    totalProcessed: stats.total,
                    withGps: stats.withGps,
                    withoutGps: stats.withoutGps,
                    gpsHealthPct: pctOk,
                    status: pctOk >= 95 ? 'HEALTHY' : pctOk >= 80 ? 'DEGRADED' : 'FAULTY'
                };
            })
            .sort((a, b) => a.gpsHealthPct - b.gpsHealthPct);

        res.json({ success: true, data: report });
    } catch (error) {
        logger.error('Error generando reporte GPS health:', error);
        res.status(500).json({ success: false, error: 'Error generando reporte' });
    }
});

/**
 * GET /api/pipeline/report/ghost-sessions
 * Sesiones fantasma — creadas pero sin mediciones
 */
router.get('/ghost-sessions', async (req: Request, res: Response) => {
    try {
        const orgId = (req as any).orgId;

        const ghosts = await prisma.$queryRaw<any[]>`
            SELECT s.id, s."startTime", s."endTime",
                EXTRACT(EPOCH FROM (s."endTime" - s."startTime"))::int as duration_seconds,
                v.identifier as vehicle,
                s.status,
                s.source,
                (SELECT count(*) FROM "StabilityMeasurement" sm WHERE sm."sessionId" = s.id)::int as stability_count,
                (SELECT count(*) FROM "GpsMeasurement" gm WHERE gm."sessionId" = s.id)::int as gps_count,
                (SELECT count(*) FROM "RotativoMeasurement" rm WHERE rm."sessionId" = s.id)::int as rotativo_count
            FROM "Session" s
            JOIN "Vehicle" v ON s."vehicleId" = v.id
            WHERE s."organizationId" = ${orgId}
            AND NOT EXISTS (SELECT 1 FROM "StabilityMeasurement" sm WHERE sm."sessionId" = s.id)
            AND NOT EXISTS (SELECT 1 FROM "GpsMeasurement" gm WHERE gm."sessionId" = s.id)
            AND NOT EXISTS (SELECT 1 FROM "RotativoMeasurement" rm WHERE rm."sessionId" = s.id)
            ORDER BY s."startTime" DESC
        `;

        res.json({
            success: true,
            data: {
                count: ghosts.length,
                sessions: ghosts
            }
        });
    } catch (error) {
        logger.error('Error generando reporte ghost sessions:', error);
        res.status(500).json({ success: false, error: 'Error generando reporte' });
    }
});

/**
 * GET /api/pipeline/report/summary
 * Resumen completo del estado del pipeline
 */
router.get('/summary', async (req: Request, res: Response) => {
    try {
        const orgId = (req as any).orgId;

        const [totalSessions, totalEvents, ghostCount] = await Promise.all([
            prisma.session.count({ where: { organizationId: orgId } }),
            prisma.processingEvent.count({ where: { organizationId: orgId } }),
            prisma.$queryRaw<[{ count: bigint }]>`
                SELECT count(*)::bigint as count FROM "Session" s
                WHERE s."organizationId" = ${orgId}
                AND NOT EXISTS (SELECT 1 FROM "StabilityMeasurement" sm WHERE sm."sessionId" = s.id)
                AND NOT EXISTS (SELECT 1 FROM "GpsMeasurement" gm WHERE gm."sessionId" = s.id)
            `
        ]);

        const healthySessions = totalSessions - Number(ghostCount[0].count);

        res.json({
            success: true,
            data: {
                totalSessions,
                healthySessions,
                ghostSessions: Number(ghostCount[0].count),
                totalProcessingEvents: totalEvents,
                dataIntegrityPct: totalSessions > 0
                    ? `${((healthySessions / totalSessions) * 100).toFixed(1)}%`
                    : '100%'
            }
        });
    } catch (error) {
        logger.error('Error generando pipeline summary:', error);
        res.status(500).json({ success: false, error: 'Error generando reporte' });
    }
});

/**
 * GET /api/pipeline/report/ecosystem
 * Reporte completo del ecosistema: flota, sensores, calidad, pipeline
 */
router.get('/ecosystem', async (req: Request, res: Response) => {
    try {
        const orgId = (req as any).orgId;

        // Fleet overview
        const fleet = await prisma.$queryRaw<any[]>`
            SELECT v.identifier,
                count(s.id)::int as sessions,
                min(s."startTime")::date as first_session,
                max(s."startTime")::date as last_session,
                ROUND(COALESCE(SUM(EXTRACT(EPOCH FROM (s."endTime" - s."startTime")))/3600.0, 0)::numeric, 1) as total_hours
            FROM "Vehicle" v
            LEFT JOIN "Session" s ON s."vehicleId" = v.id
            WHERE v."organizationId" = ${orgId}
            GROUP BY v.identifier ORDER BY v.identifier
        `;

        // Sensor health per vehicle
        const sensorHealth = await prisma.$queryRaw<any[]>`
            SELECT v.identifier,
                count(s.id)::int as sessions,
                count(*) FILTER (WHERE (SELECT count(*) FROM "GpsMeasurement" gm WHERE gm."sessionId"=s.id) >= 12)::int as gps_ok,
                count(*) FILTER (WHERE (SELECT count(*) FROM "GpsMeasurement" gm WHERE gm."sessionId"=s.id) = 0)::int as no_gps,
                count(*) FILTER (WHERE (SELECT count(*) FROM "RotativoMeasurement" rm WHERE rm."sessionId"=s.id) > 0)::int as has_rotativo,
                ROUND(AVG((SELECT count(*) FROM "StabilityMeasurement" sm WHERE sm."sessionId"=s.id)))::int as avg_stability
            FROM "Session" s
            JOIN "Vehicle" v ON s."vehicleId" = v.id
            WHERE s."organizationId" = ${orgId}
            GROUP BY v.identifier ORDER BY v.identifier
        `;

        // Data quality
        const quality = await prisma.$queryRaw<any[]>`
            SELECT
                count(*)::int as total,
                count(*) FILTER (WHERE estab > 0 AND gps >= 12 AND rot > 0)::int as complete,
                count(*) FILTER (WHERE estab > 0 AND gps >= 12 AND rot = 0)::int as no_rotativo,
                count(*) FILTER (WHERE estab > 0 AND gps > 0 AND gps < 12)::int as gps_partial,
                count(*) FILTER (WHERE estab > 0 AND gps = 0)::int as no_gps
            FROM (
                SELECT
                    (SELECT count(*) FROM "StabilityMeasurement" sm WHERE sm."sessionId"=s.id) as estab,
                    (SELECT count(*) FROM "GpsMeasurement" gm WHERE gm."sessionId"=s.id) as gps,
                    (SELECT count(*) FROM "RotativoMeasurement" rm WHERE rm."sessionId"=s.id) as rot
                FROM "Session" s WHERE s."organizationId" = ${orgId}
            ) sub
        `;

        // Measurement totals
        const measurements = await prisma.$queryRaw<any[]>`
            SELECT
                (SELECT count(*) FROM "StabilityMeasurement" sm
                    JOIN "Session" s ON sm."sessionId"=s.id WHERE s."organizationId" = ${orgId})::bigint as stability,
                (SELECT count(*) FROM "GpsMeasurement" gm
                    JOIN "Session" s ON gm."sessionId"=s.id WHERE s."organizationId" = ${orgId})::bigint as gps,
                (SELECT count(*) FROM "RotativoMeasurement" rm
                    JOIN "Session" s ON rm."sessionId"=s.id WHERE s."organizationId" = ${orgId})::bigint as rotativo
        `;

        // Duration distribution
        const duration = await prisma.$queryRaw<any[]>`
            SELECT
                CASE
                    WHEN dur < 120 THEN '< 2 min'
                    WHEN dur < 300 THEN '2-5 min'
                    WHEN dur < 900 THEN '5-15 min'
                    WHEN dur < 3600 THEN '15-60 min'
                    WHEN dur < 14400 THEN '1-4 hours'
                    ELSE '> 4 hours'
                END as range,
                count(*)::int as sessions
            FROM (
                SELECT EXTRACT(EPOCH FROM (s."endTime" - s."startTime"))::int as dur
                FROM "Session" s WHERE s."organizationId" = ${orgId}
            ) sub
            GROUP BY 1 ORDER BY min(dur)
        `;

        // Speed limits
        const speedLimits = await prisma.$queryRaw<any[]>`
            SELECT road_type, speed_limit::int, emergency_bonus::int,
                (speed_limit + emergency_bonus)::int as with_rotativo
            FROM speed_limits_config ORDER BY road_type
        `;

        const q = quality[0] || {};
        const m = measurements[0] || {};

        res.json({
            success: true,
            data: {
                generatedAt: new Date().toISOString(),
                fleet: fleet.map(v => ({
                    ...v,
                    status: v.sessions === 0 ? 'NO_DATA'
                        : (new Date().getTime() - new Date(v.last_session).getTime()) > 30 * 24 * 3600000 ? 'INACTIVE'
                        : 'ACTIVE',
                    total_hours: Number(v.total_hours)
                })),
                sensorHealth: sensorHealth.map(v => ({
                    ...v,
                    gps_ok_pct: v.sessions > 0 ? Math.round(100 * v.gps_ok / v.sessions) : 0,
                    no_gps_pct: v.sessions > 0 ? Math.round(100 * v.no_gps / v.sessions) : 0,
                    rotativo_pct: v.sessions > 0 ? Math.round(100 * v.has_rotativo / v.sessions) : 0,
                    gps_status: v.sessions === 0 ? 'NO_DATA'
                        : (v.gps_ok / v.sessions) >= 0.8 ? 'HEALTHY'
                        : (v.gps_ok / v.sessions) >= 0.6 ? 'DEGRADED'
                        : 'FAULTY'
                })),
                dataQuality: {
                    total: q.total || 0,
                    complete: q.complete || 0,
                    noRotativo: q.no_rotativo || 0,
                    gpsPartial: q.gps_partial || 0,
                    noGps: q.no_gps || 0,
                    completePct: q.total > 0 ? Math.round(100 * q.complete / q.total) : 0
                },
                measurements: {
                    stability: Number(m.stability || 0),
                    gps: Number(m.gps || 0),
                    rotativo: Number(m.rotativo || 0)
                },
                durationDistribution: duration,
                speedLimits
            }
        });
    } catch (error) {
        logger.error('Error generando ecosystem report:', error);
        res.status(500).json({ success: false, error: 'Error generando reporte' });
    }
});

export default router;
