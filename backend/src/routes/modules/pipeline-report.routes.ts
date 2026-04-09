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

export default router;
