/**
 * Rutas de Analytics: tendencias de estabilidad (series temporales) para la página Analytics.
 * Usa datos reales de sesiones y eventos de estabilidad.
 */

import express, { Request, Response } from 'express';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const router = express.Router();

router.use(authenticate);
router.use(requireOrg);

function resolveSeverity(event: { severity: string | null; details: unknown; type?: string }): 'grave' | 'moderada' | 'leve' {
    const raw = (event.severity || '').trim().toUpperCase();
    if (raw === 'GRAVE' || raw === 'CRITICAL' || raw === 'HIGH' || raw === 'CRITICA' || /^CRITIC/.test(raw)) return 'grave';
    if (raw === 'MODERADA' || raw === 'MODERATE' || raw === 'MEDIUM') return 'moderada';
    const details = event.details as Record<string, unknown> | null;
    const valores = details?.valores as Record<string, unknown> | undefined;
    const si = valores?.si ?? details?.si;
    if (si != null && typeof si === 'number') {
        if (si < 0.2) return 'grave';
        if (si < 0.35) return 'moderada';
    }
    return 'leve';
}

/**
 * GET /api/analytics/trends
 * Query: from (YYYY-MM-DD), to (YYYY-MM-DD). Default last 30 days.
 * Returns: timeSeries (date, LTR, SSF, DRS), summary (ltr, ssf, drs averages last 7 days).
 */
router.get('/trends', async (req: Request, res: Response) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(400).json({ success: false, error: 'Organización no definida', data: { timeSeries: [], summary: { ltr: 0, ssf: 0, drs: 0 } } });
        }

        const toDate = new Date();
        const fromDate = new Date(toDate);
        fromDate.setDate(fromDate.getDate() - 30);
        let from = (req.query.from as string) || fromDate.toISOString().slice(0, 10);
        let to = (req.query.to as string) || toDate.toISOString().slice(0, 10);

        const dateFrom = new Date(from.includes('T') ? from : from + 'T00:00:00');
        const dateTo = new Date(to.includes('T') ? to : to + 'T23:59:59');

        const sessions = await prisma.session.findMany({
            where: {
                organizationId: orgId,
                startTime: { gte: dateFrom, lte: dateTo },
            },
            select: { id: true, startTime: true },
        });

        const sessionIds = sessions.map((s) => s.id);
        if (sessionIds.length === 0) {
            const timeSeries: Array<{ date: string; value: number; type: string }> = [];
            const summary = { ltr: 0.5, ssf: 0.5, drs: 0.5 };
            return res.json({ success: true, data: { timeSeries: [], seriesByType: { LTR: [], SSF: [], DRS: [] }, summary } });
        }

        const events = await prisma.stability_events.findMany({
            where: { session_id: { in: sessionIds } },
            select: { session_id: true, severity: true, details: true, type: true },
        });

        const sessionByDate = new Map<string, { sessionIds: string[] }>();
        for (const s of sessions) {
            const key = s.startTime.toISOString().slice(0, 10);
            if (!sessionByDate.has(key)) sessionByDate.set(key, { sessionIds: [] });
            sessionByDate.get(key)!.sessionIds.push(s.id);
        }

        const sessionIdSet = new Set(sessionIds);
        const eventsByDate = new Map<string, { critical: number; moderate: number; light: number }>();
        for (const e of events) {
            if (!sessionIdSet.has(e.session_id)) continue;
            const session = sessions.find((s) => s.id === e.session_id);
            if (!session) continue;
            const key = session.startTime.toISOString().slice(0, 10);
            if (!eventsByDate.has(key)) eventsByDate.set(key, { critical: 0, moderate: 0, light: 0 });
            const sev = resolveSeverity(e);
            const row = eventsByDate.get(key)!;
            if (sev === 'grave') row.critical += 1;
            else if (sev === 'moderada') row.moderate += 1;
            else row.light += 1;
        }

        const sortedDates = Array.from(sessionByDate.keys()).sort();
        const ltrSeries: Array<{ date: string; value: number; type: string }> = [];
        const ssfSeries: Array<{ date: string; value: number; type: string }> = [];
        const drsSeries: Array<{ date: string; value: number; type: string }> = [];

        for (const date of sortedDates) {
            const ev = eventsByDate.get(date) || { critical: 0, moderate: 0, light: 0 };
            const total = ev.critical + ev.moderate + ev.light;
            const ltr = total === 0 ? 0.5 : Math.max(0, Math.min(1, 1 - ev.critical / Math.max(1, total)));
            const ssf = total === 0 ? 0.5 : Math.max(0, Math.min(1, 1 - ev.moderate / Math.max(1, total)));
            const drs = total === 0 ? 0.5 : Math.max(0, Math.min(1, 1 - ev.light / Math.max(1, total)));
            ltrSeries.push({ date, value: Math.round(ltr * 100) / 100, type: 'LTR' });
            ssfSeries.push({ date, value: Math.round(ssf * 100) / 100, type: 'SSF' });
            drsSeries.push({ date, value: Math.round(drs * 100) / 100, type: 'DRS' });
        }

        const last7 = [...ltrSeries].slice(-7);
        const summary = {
            ltr: last7.length ? last7.reduce((a, b) => a + b.value, 0) / last7.length : 0.5,
            ssf: last7.length ? ssfSeries.slice(-7).reduce((a, b) => a + b.value, 0) / 7 : 0.5,
            drs: last7.length ? drsSeries.slice(-7).reduce((a, b) => a + b.value, 0) / 7 : 0.5,
        };
        summary.ltr = Math.round(summary.ltr * 100) / 100;
        summary.ssf = Math.round(summary.ssf * 100) / 100;
        summary.drs = Math.round(summary.drs * 100) / 100;

        const timeSeries = [...ltrSeries, ...ssfSeries, ...drsSeries];
        res.json({
            success: true,
            data: {
                timeSeries,
                seriesByType: { LTR: ltrSeries, SSF: ssfSeries, DRS: drsSeries },
                summary,
            },
        });
    } catch (error: unknown) {
        logger.error('[Analytics] Error en /trends', { error: error instanceof Error ? error.message : error });
        res.status(500).json({
            success: false,
            error: 'Error al obtener tendencias',
            data: { timeSeries: [], seriesByType: { LTR: [], SSF: [], DRS: [] }, summary: { ltr: 0.5, ssf: 0.5, drs: 0.5 } },
        });
    }
});

export default router;
