/**
 * sessionDataController — GPS track y métricas para visor/comparador Training
 * Usa training auth; solo sesiones TRAINING de la organización.
 */
import { Request, Response } from 'express';
import { logger } from '../../utils/logger';
import { prisma } from '../../lib/prisma';
import * as TrainingService from '../../services/TrainingService';

const MAX_GPS_POINTS = 10000;

export async function getGpsTrack(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const { id } = req.params;
        if (!orgId || !id) {
            return res.status(400).json({ error: 'sessionId requerido' });
        }

        const session = await prisma.session.findFirst({
            where: { id, type: 'TRAINING', organizationId: orgId },
            select: { organizationId: true },
        });
        if (!session) return res.status(404).json({ error: 'Sesión no encontrada' });

        const totalGpsCount = await prisma.gpsMeasurement.count({
            where: { sessionId: id, Session: { organizationId: orgId } },
        });

        const shouldSample = totalGpsCount > MAX_GPS_POINTS;
        let gpsPoints;

        if (shouldSample) {
            const sampleRate = Math.ceil(totalGpsCount / MAX_GPS_POINTS);
            const allPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: id },
                orderBy: { timestamp: 'asc' },
                select: { id: true },
            });
            const sampledIds = allPoints.filter((_, index) => index % sampleRate === 0).map((p) => p.id);
            gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: id, id: { in: sampledIds }, Session: { organizationId: orgId } },
                orderBy: { timestamp: 'asc' },
                select: {
                    latitude: true,
                    longitude: true,
                    speed: true,
                    timestamp: true,
                },
            });
        } else {
            gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: id, Session: { organizationId: orgId } },
                orderBy: { timestamp: 'asc' },
                select: {
                    latitude: true,
                    longitude: true,
                    speed: true,
                    timestamp: true,
                },
            });
        }

        res.json({
            sessionId: id,
            points: gpsPoints.map((p) => ({
                lat: p.latitude,
                lng: p.longitude,
                speed: p.speed ?? null,
                timestamp: p.timestamp.toISOString(),
            })),
        });
    } catch (err: unknown) {
        logger.error('Training getGpsTrack error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener track GPS' });
    }
}

export async function getMetrics(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const { id } = req.params;
        if (!orgId || !id) {
            return res.status(400).json({ error: 'sessionId requerido' });
        }

        const session = await prisma.session.findFirst({
            where: { id, type: 'TRAINING', organizationId: orgId },
            select: { organizationId: true },
        });
        if (!session) return res.status(404).json({ error: 'Sesión no encontrada' });

        const summary = await TrainingService.getSessionSummary(orgId, id);
        if (!summary) {
            return res.status(404).json({ error: 'Sesión no encontrada' });
        }

        res.json(summary);
    } catch (err: unknown) {
        logger.error('Training getMetrics error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener métricas' });
    }
}

/** Eventos de estabilidad y velocidad para visor operativo (mapa con marcadores) */
export async function getSessionEvents(req: Request, res: Response) {
    try {
        const orgId = req.trainingOrgId;
        const { id } = req.params;
        if (!orgId || !id) {
            return res.status(400).json({ error: 'sessionId requerido' });
        }

        const session = await prisma.session.findFirst({
            where: { id, type: 'TRAINING', organizationId: orgId },
            select: { organizationId: true },
        });
        if (!session) return res.status(404).json({ error: 'Sesión no encontrada' });

        const [stabilityEvents, speedViolations] = await Promise.all([
            prisma.stability_events.findMany({
                where: { session_id: id, Session: { organizationId: orgId } },
                orderBy: { timestamp: 'asc' },
                select: {
                    id: true,
                    lat: true,
                    lon: true,
                    timestamp: true,
                    severity: true,
                    type: true,
                    details: true,
                    speed: true,
                    lateral_accel: true,
                    longitudinal_accel: true,
                    vertical_accel: true,
                },
            }),
            prisma.speedViolation.findMany({
                where: { sessionId: id, organizationId: orgId },
                orderBy: { timestamp: 'asc' },
                select: { id: true, lat: true, lon: true, timestamp: true, speed: true, speedLimit: true, excess: true },
            }),
        ]);

        res.json({
            sessionId: id,
            stability: stabilityEvents
                .filter((e) => e.lat != null && e.lon != null)
                .map((e) => ({
                    id: e.id,
                    lat: e.lat!,
                    lng: e.lon!,
                    timestamp: e.timestamp.toISOString(),
                    severity: e.severity ?? 'LEVE',
                    type: e.type,
                    details: e.details,
                    speed: e.speed,
                    lateral_accel: e.lateral_accel,
                    longitudinal_accel: e.longitudinal_accel,
                    vertical_accel: e.vertical_accel,
                })),
            speed: speedViolations.map((v) => ({
                id: v.id,
                lat: v.lat,
                lng: v.lon,
                timestamp: v.timestamp.toISOString(),
                speed: v.speed,
                speedLimit: v.speedLimit,
                excess: v.excess,
            })),
        });
    } catch (err: unknown) {
        logger.error('Training getSessionEvents error', { error: (err as Error)?.message });
        res.status(500).json({ error: 'Error al obtener eventos' });
    }
}
