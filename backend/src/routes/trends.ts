/**
 * PR-M4-1: Rutas de tendencias KPIs — series temporales desde daily_kpi.
 * GET /api/trends/kpis?period=30|90|365
 */

import express, { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = express.Router();

router.use(authenticate);
router.use(requireOrg);

const ALLOWED_PERIODS = [30, 90, 365] as const;
const DEFAULT_PERIOD = 30;

/**
 * GET /api/trends/kpis
 * Query: period = 30 | 90 | 365 (días). Default 30.
 * Devuelve series temporales agregadas por día desde daily_kpi (organización del usuario).
 */
router.get('/kpis', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(403).json({ success: false, error: 'Organización no definida', series: [] });
        }

        const rawPeriod = req.query.period;
        const period = ALLOWED_PERIODS.includes(Number(rawPeriod) as 30 | 90 | 365)
            ? (Number(rawPeriod) as 30 | 90 | 365)
            : DEFAULT_PERIOD;

        const dateTo = new Date();
        dateTo.setHours(23, 59, 59, 999);
        const dateFrom = new Date(dateTo);
        dateFrom.setDate(dateFrom.getDate() - period);
        dateFrom.setHours(0, 0, 0, 0);

        const rows = await prisma.daily_kpi.findMany({
            where: {
                organizationId: orgId,
                date: { gte: dateFrom, lte: dateTo },
            },
            orderBy: { date: 'asc' },
            select: {
                date: true,
                totalTimeOperational: true,
                totalTimeInPark: true,
                totalTimeInWorkshop: true,
                totalDistanceKm: true,
                totalEvents: true,
                clave0Minutes: true,
                clave1Minutes: true,
                clave2Minutes: true,
                clave3Minutes: true,
                clave4Minutes: true,
                clave5Minutes: true,
            },
        });

        const byDate = new Map<string, {
            date: string;
            totalTimeOperational: number;
            totalTimeInPark: number;
            totalTimeInWorkshop: number;
            totalDistanceKm: number;
            totalEvents: number;
            clave0Minutes: number;
            clave1Minutes: number;
            clave2Minutes: number;
            clave3Minutes: number;
            clave4Minutes: number;
            clave5Minutes: number;
        }>();

        for (const r of rows) {
            const key = r.date.toISOString().slice(0, 10);
            const existing = byDate.get(key);
            if (existing) {
                existing.totalTimeOperational += r.totalTimeOperational;
                existing.totalTimeInPark += r.totalTimeInPark;
                existing.totalTimeInWorkshop += r.totalTimeInWorkshop;
                existing.totalDistanceKm += r.totalDistanceKm;
                existing.totalEvents += r.totalEvents;
                existing.clave0Minutes += r.clave0Minutes;
                existing.clave1Minutes += r.clave1Minutes;
                existing.clave2Minutes += r.clave2Minutes;
                existing.clave3Minutes += r.clave3Minutes;
                existing.clave4Minutes += r.clave4Minutes;
                existing.clave5Minutes += r.clave5Minutes;
            } else {
                byDate.set(key, {
                    date: key,
                    totalTimeOperational: r.totalTimeOperational,
                    totalTimeInPark: r.totalTimeInPark,
                    totalTimeInWorkshop: r.totalTimeInWorkshop,
                    totalDistanceKm: r.totalDistanceKm,
                    totalEvents: r.totalEvents,
                    clave0Minutes: r.clave0Minutes,
                    clave1Minutes: r.clave1Minutes,
                    clave2Minutes: r.clave2Minutes,
                    clave3Minutes: r.clave3Minutes,
                    clave4Minutes: r.clave4Minutes,
                    clave5Minutes: r.clave5Minutes,
                });
            }
        }

        const series = Array.from(byDate.keys())
            .sort()
            .map(date => byDate.get(date)!);

        return res.json({
            success: true,
            period,
            from: dateFrom.toISOString().slice(0, 10),
            to: dateTo.toISOString().slice(0, 10),
            series,
        });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        logger.error('[Trends] Error en GET /kpis', { error: message });
        return res.status(500).json({
            success: false,
            error: 'Error al obtener tendencias KPIs',
            series: [],
        });
    }
});

export default router;
