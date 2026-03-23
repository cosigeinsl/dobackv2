import { Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const DEFAULT_SPEED_LIMIT_KMH = 50;
const MAX_SPEEDING_ROWS = 500;
const MAX_HEATMAP_ROWS = 2500;

function parseDate(value?: string): Date | undefined {
    if (!value) return undefined;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
}

function parseKpiTimeRange(req: Request): { start: Date; end: Date } {
    const end = parseDate(req.query.end as string) ?? new Date();
    let start = parseDate(req.query.start as string);
    if (!start) {
        const preset = String(req.query.timePreset || req.query.period || 'week').toLowerCase();
        start = new Date(end.getTime());
        if (preset === 'day') {
            start.setDate(start.getDate() - 1);
        } else if (preset === 'month') {
            start.setMonth(start.getMonth() - 1);
        } else {
            start.setDate(start.getDate() - 7);
        }
    }
    return { start, end };
}

function parseVehicleIds(req: Request): string[] | undefined {
    const raw = req.query.vehicleIds ?? req.query.vehicle_id;
    if (!raw || typeof raw !== 'string') return undefined;
    const ids = raw.split(',').map(s => s.trim()).filter(Boolean);
    return ids.length ? ids : undefined;
}

function speedSeverity(speed: number): number {
    const s = Math.min(1, Math.max(0, (speed - 15) / 85));
    return Math.round(s * 1000) / 1000;
}

export async function getKpiDashboardHandler(req: Request, res: Response) {
    logger.info('🎯 Ejecutando getKpiDashboardHandler');

    const mockData = {
        period: req.query.period || 'day',
        lastUpdate: new Date().toISOString(),
        organizationId: 'test-org',
        timeInPark: 156.5,
        timeOutOfPark: 43.2,
        timeInParkWithRotary: 12.8,
        timeInWorkshopWithRotary: 3.2,
        timeInEnclave5: 8.5,
        timeInEnclave2: 15.3,
        timeOutOfParkWithRotary: 28.7,
        vehiclesInPark: 12,
        vehiclesOutOfPark: 8,
        vehiclesWithRotaryOn: 15,
        vehiclesWithRotaryOff: 5,
        vehiclesInWorkshop: 2,
        totalEvents: 47,
        criticalEvents: 3,
        severeEvents: 8,
        lightEvents: 36,
        timeExcesses: 4,
        speedExcesses: 12,
        complianceRate: 94.2,
        ltrScore: 8.7,
        ssfScore: 7.9,
        drsScore: 8.2,
        totalVehicles: 20,
        activeVehicles: 18,
        totalSessions: 25
    };

    res.json({
        success: true,
        data: mockData,
        message: 'Dashboard ejecutivo cargado exitosamente'
    });
}

export async function getHeatmapHandler(req: Request, res: Response) {
    const orgId = req.orgId;
    if (!orgId) {
        res.status(400).json({ success: false, error: 'organizationId requerido' });
        return;
    }

    try {
        const { start, end } = parseKpiTimeRange(req);
        const vehicleIds = parseVehicleIds(req);

        const sessionFilter = {
            organizationId: orgId,
            ...(vehicleIds?.length ? { vehicleId: { in: vehicleIds } } : {})
        };

        const rows = await prisma.gpsMeasurement.findMany({
            where: {
                timestamp: { gte: start, lte: end },
                Session: sessionFilter
            },
            select: {
                latitude: true,
                longitude: true,
                speed: true
            },
            orderBy: { timestamp: 'desc' },
            take: MAX_HEATMAP_ROWS
        });

        const data = rows.map(r => ({
            lat: r.latitude,
            lng: r.longitude,
            speed: r.speed,
            severity: speedSeverity(r.speed),
            count: 1
        }));

        res.json({ success: true, data });
    } catch (error) {
        logger.error('getHeatmapHandler', { error, orgId });
        res.status(500).json({ success: false, error: 'Error obteniendo heatmap' });
    }
}

export async function getSpeedingHandler(req: Request, res: Response) {
    const orgId = req.orgId;
    if (!orgId) {
        res.status(400).json({ success: false, error: 'organizationId requerido' });
        return;
    }

    const limitKmh = Math.min(
        200,
        Math.max(20, Number(req.query.limitKmh) || DEFAULT_SPEED_LIMIT_KMH)
    );

    try {
        const { start, end } = parseKpiTimeRange(req);
        const vehicleIds = parseVehicleIds(req);

        const sessionFilter = {
            organizationId: orgId,
            ...(vehicleIds?.length ? { vehicleId: { in: vehicleIds } } : {})
        };

        const rows = await prisma.gpsMeasurement.findMany({
            where: {
                timestamp: { gte: start, lte: end },
                speed: { gt: limitKmh },
                Session: sessionFilter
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
            take: MAX_SPEEDING_ROWS
        });

        const data = rows.map(row => ({
            id: row.id,
            vehicleId: row.Session.vehicleId,
            vehicle: row.Session.Vehicle?.name,
            sessionId: row.Session.id,
            occurredAt: row.timestamp.toISOString(),
            speed: row.speed,
            limit: limitKmh,
            location: { lat: row.latitude, lng: row.longitude }
        }));

        res.json({ success: true, data });
    } catch (error) {
        logger.error('getSpeedingHandler', { error, orgId });
        res.status(500).json({ success: false, error: 'Error obteniendo excesos de velocidad' });
    }
}
