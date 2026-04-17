/**
 * 📊 MÓDULO DE SESIONES Y TELEMETRÍA V2
 * 
 * Extrae todos los handlers inline de index.ts:
 * - /sessions (GET)
 * - /sessions/ranking (GET)
 * - /sessions/summary-by-session (GET)
 * - /sessions/timeline (GET)
 * - /sessions/timeline/narratives (GET)
 * - /sessions/daily-report (GET)
 * - /sessions/events-summary (GET)
 * - /sessions/:id (GET)
 * - /sessions/:id/points (GET)
 * - /sessions/:id/conductor (PATCH)
 * - /session-route/:id (GET)
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';
import { haversineDistance as geoHaversineDistance } from '../../utils/geo';
import { requireFormacionCompleta } from '../../middleware/requireFormacionCompleta';
import { unifiedCacheMiddleware } from '../../middleware/optimization';
import { TelemetryV2Controller } from '../../controllers/TelemetryV2Controller';
import { CacheService } from '../../services/CacheService';
import { auditBusinessEvent, BusinessAction, ResourceType } from '../../harness/audit/AuditBusinessService';
import { logger } from '../../utils/logger';
import { prisma } from '../../lib/prisma';
import { parseDateRangeForFilter } from '../../utils/dateFormatters';
import { isValidCoordinate } from '../../config/geoBounds';

const router = Router();
const telemetryV2Controller = new TelemetryV2Controller();
const cacheService = new CacheService({ ttl: 30 * 60 * 1000 });

function formatDuration(totalSeconds: number): string {
    if (totalSeconds <= 0) return '0m';
    const totalMinutes = Math.floor(totalSeconds / 60);
    const days = Math.floor(totalMinutes / (24 * 60));
    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
    const minutes = totalMinutes % 60;
    const parts: string[] = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0 || parts.length === 0) parts.push(`${minutes}m`);
    return parts.join(' ');
}

/**
 * @deprecated Usar haversineDistance de src/utils/geo.ts
 */
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    return geoHaversineDistance(lat1, lon1, lat2, lon2);
}

interface ClusterEvent {
    id: string;
    lat: number;
    lng: number;
    timestamp: Date;
    severity: string;
    [key: string]: unknown;
}

interface SpatialCluster {
    id: string;
    events: ClusterEvent[];
    lat: number;
    lng: number;
    severity_counts: { grave: number; moderada: number; leve: number };
    timeSpan: { start: number | null; end: number | null };
    frequency?: number;
    dominantSeverity?: string;
    location?: string;
    durationSeconds?: number;
}

function clusterEventsSpatialTemporal(events: ClusterEvent[], radiusMeters: number, timeWindowSeconds: number): SpatialCluster[] {
    if (events.length === 0) return [];
    const clusters: SpatialCluster[] = [];
    const visited = new Set<string>();

    for (let i = 0; i < events.length; i++) {
        if (visited.has(events[i].id)) continue;
        const cluster: SpatialCluster = { id: `cluster_${clusters.length + 1}`, events: [], lat: 0, lng: 0, severity_counts: { grave: 0, moderada: 0, leve: 0 }, timeSpan: { start: null, end: null } };
        const stack = [i];
        visited.add(events[i].id);

        while (stack.length > 0) {
            const currentIdx = stack.pop()!;
            const current = events[currentIdx];
            cluster.events.push(current);
            cluster.lat += current.lat;
            cluster.lng += current.lng;
            if (current.severity === 'grave') cluster.severity_counts.grave++;
            else if (current.severity === 'moderada') cluster.severity_counts.moderada++;
            else cluster.severity_counts.leve++;
            const currentTime = new Date(current.timestamp).getTime();
            if (!cluster.timeSpan.start || currentTime < cluster.timeSpan.start) cluster.timeSpan.start = currentTime;
            if (!cluster.timeSpan.end || currentTime > cluster.timeSpan.end) cluster.timeSpan.end = currentTime;

            for (let j = 0; j < events.length; j++) {
                if (visited.has(events[j].id)) continue;
                const distance = haversineDistance(current.lat, current.lng, events[j].lat, events[j].lng);
                const timeDiff = Math.abs(new Date(current.timestamp).getTime() - new Date(events[j].timestamp).getTime()) / 1000;
                if (distance <= radiusMeters && timeDiff <= timeWindowSeconds) {
                    visited.add(events[j].id);
                    stack.push(j);
                }
            }
        }

        if (cluster.events.length > 0) {
            const sumLat = cluster.events.reduce((sum: number, e: Record<string, unknown>) => sum + Number(e.lat), 0);
            const sumLng = cluster.events.reduce((sum: number, e: Record<string, unknown>) => sum + Number(e.lng), 0);
            cluster.lat = sumLat / cluster.events.length;
            cluster.lng = sumLng / cluster.events.length;
            cluster.frequency = cluster.events.length;
            cluster.dominantSeverity = cluster.severity_counts.grave > 0 ? 'grave' : cluster.severity_counts.moderada > 0 ? 'moderada' : 'leve';
            cluster.location = `${cluster.lat.toFixed(4)}, ${cluster.lng.toFixed(4)}`;
            cluster.durationSeconds = cluster.timeSpan.end && cluster.timeSpan.start ? (cluster.timeSpan.end - cluster.timeSpan.start) / 1000 : 0;
            clusters.push(cluster);
        }
    }
    return clusters.sort((a, b) => (b.frequency ?? 0) - (a.frequency ?? 0));
}

// ============================================================================
// RUTAS DE SESIONES
// ============================================================================

router.get('/', authenticate, requireOrg, unifiedCacheMiddleware, telemetryV2Controller.getSessions);

router.get('/ranking', authenticate, requireOrg, async (req, res) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            logger.error('orgId requerido en /sessions/ranking');
            return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        }

        const limit = parseInt(req.query.limit as string) || 10;
        const metric = (req.query.metric as string) || 'events';
        const vehicleIds = req.query.vehicleIds ? (req.query.vehicleIds as string).split(',') : undefined;
        const startDate = req.query.startDate as string;
        const endDate = req.query.endDate as string;
        const sessionIdsParam = req.query.sessionIds as string | undefined;
        const requestedSessionIds = sessionIdsParam ? sessionIdsParam.split(',').filter(Boolean) : undefined;

        const whereClause: Record<string, unknown> = { organizationId: orgId };
        if (requestedSessionIds?.length) whereClause.id = { in: requestedSessionIds };
        if (vehicleIds?.length) whereClause.vehicleId = { in: vehicleIds };

        const { dateFrom, dateToExclusive } = parseDateRangeForFilter(startDate, endDate);
        if (dateFrom) { whereClause.startTime = (whereClause.startTime as Record<string, unknown>) || {}; (whereClause.startTime as Record<string, unknown>).gte = dateFrom; }
        if (dateToExclusive) { whereClause.startTime = (whereClause.startTime as Record<string, unknown>) || {}; (whereClause.startTime as Record<string, unknown>).lt = dateToExclusive; }

        const takeSessions = requestedSessionIds?.length ? undefined : Math.min(parseInt(req.query.limit as string) || 10000, 10000);

        const sessions = await prisma.session.findMany({
            where: whereClause,
            include: { Vehicle: { select: { name: true } } },
            orderBy: { startTime: 'desc' },
            ...(takeSessions !== undefined ? { take: takeSessions } : {})
        });

        if (sessions.length === 0) {
            return res.json({ success: true, ranking: [], total: 0 });
        }

        const sessionIds = sessions.map(s => s.id);
        const allGpsPoints = await prisma.gpsMeasurement.findMany({
            where: { sessionId: { in: sessionIds } },
            select: { sessionId: true, latitude: true, longitude: true, speed: true, timestamp: true },
            orderBy: { timestamp: 'asc' }
        });

        const eventsWhere: Record<string, unknown> = { session_id: { in: sessionIds } };
        if (!requestedSessionIds?.length && dateFrom && dateToExclusive) eventsWhere.timestamp = { gte: dateFrom, lt: dateToExclusive };
        const allEvents = await prisma.stability_events.findMany({
            where: eventsWhere,
            select: { session_id: true, type: true }
        });

        const gpsPointsBySession = new Map<string, typeof allGpsPoints>();
        for (const point of allGpsPoints) {
            if (!gpsPointsBySession.has(point.sessionId)) gpsPointsBySession.set(point.sessionId, []);
            gpsPointsBySession.get(point.sessionId)!.push(point);
        }

        const eventCountsBySession = new Map<string, number>();
        for (const event of allEvents) {
            eventCountsBySession.set(event.session_id, (eventCountsBySession.get(event.session_id) || 0) + 1);
        }

        const sessionsWithMetrics = sessions.map((session) => {
            const duration = session.endTime && session.startTime ? Math.round((session.endTime.getTime() - session.startTime.getTime()) / 1000) : 0;
            const durationHours = duration / 3600;
            const durationFormatted = formatDuration(duration);
            const gpsPoints = gpsPointsBySession.get(session.id) || [];

            let distanceMeters = 0;
            for (let i = 1; i < gpsPoints.length; i++) {
                const prev = gpsPoints[i - 1];
                const curr = gpsPoints[i];
                if (prev.latitude && prev.longitude && curr.latitude && curr.longitude) {
                    const segmentMeters = haversineDistance(prev.latitude, prev.longitude, curr.latitude, curr.longitude);
                    if (Number.isFinite(segmentMeters) && segmentMeters <= 10000) distanceMeters += segmentMeters;
                }
            }

            const distance = Math.round((distanceMeters / 1000) * 100) / 100;
            const speedSamples = gpsPoints.map(p => p.speed).filter((s): s is number => s !== null && s !== undefined && Number.isFinite(s) && s >= 0);
            const maxSpeed = speedSamples.length > 0 ? Math.max(...speedSamples) : 0;
            const avgSpeed = durationHours > 0 && distance > 0 ? distance / durationHours : (speedSamples.length > 0 ? speedSamples.reduce((a, b) => a + b, 0) / speedSamples.length : 0);
            const eventCount = eventCountsBySession.get(session.id) || 0;

            return { id: session.id, vehicleId: session.vehicleId, vehicleName: session.Vehicle?.name || session.vehicleId, startTime: session.startTime, endTime: session.endTime, duration, durationFormatted, distance, avgSpeed, maxSpeed, totalEvents: eventCount, status: session.status };
        });

        let sortedSessions = [...sessionsWithMetrics];
        switch (metric) {
            case 'events': sortedSessions.sort((a, b) => b.totalEvents - a.totalEvents); break;
            case 'distance': sortedSessions.sort((a, b) => b.distance - a.distance); break;
            case 'duration': sortedSessions.sort((a, b) => b.duration - a.duration); break;
            case 'speed': sortedSessions.sort((a, b) => b.avgSpeed - a.avgSpeed); break;
            default: sortedSessions.sort((a, b) => b.totalEvents - a.totalEvents);
        }

        const topSessions = requestedSessionIds?.length ? sortedSessions : sortedSessions.slice(0, limit);

        const ranking = topSessions.map((session, index) => ({
            rank: index + 1, sessionId: session.id, vehicleName: session.vehicleName, vehicleId: session.vehicleId,
            startTime: session.startTime, duration: session.durationFormatted,
            distance: Math.round(session.distance * 10) / 10,
            avgSpeed: Math.round(session.avgSpeed * 10) / 10,
            maxSpeed: Math.round(session.maxSpeed * 10) / 10,
            totalEvents: session.totalEvents, status: session.status
        }));

        res.json({ success: true, data: { ranking, total: sortedSessions.length, metric, filters: { metric, limit, vehicleIds: vehicleIds || [], startDate: startDate || null, endDate: endDate || null } } });
    } catch (error: unknown) {
        logger.error('Error obteniendo ranking de sesiones:', error);
        res.status(500).json({ success: false, error: 'Error interno del servidor', details: error instanceof Error ? error.message : String(error) });
    }
});

router.get('/summary-by-session', authenticate, requireOrg, unifiedCacheMiddleware, async (req, res) => {
    try {
        const orgId = req.orgId;
        if (!orgId) return res.status(400).json({ success: false, error: 'Organization ID requerido' });

        const vehicleIds = req.query.vehicleIds ? (req.query.vehicleIds as string).split(',').filter(Boolean) : undefined;
        const startDate = req.query.startDate as string | undefined;
        const endDate = req.query.endDate as string | undefined;
        const sessionIdsParam = req.query.sessionIds as string | undefined;
        const requestedSessionIds = sessionIdsParam ? sessionIdsParam.split(',').filter(Boolean) : undefined;
        const { dateFrom, dateToExclusive } = parseDateRangeForFilter(startDate, endDate);

        const whereClause: Record<string, unknown> = { organizationId: orgId };
        if (requestedSessionIds?.length) whereClause.id = { in: requestedSessionIds };
        if (vehicleIds?.length) whereClause.vehicleId = { in: vehicleIds };
        if (dateFrom) { whereClause.startTime = (whereClause.startTime as Record<string, unknown>) || {}; (whereClause.startTime as Record<string, unknown>).gte = dateFrom; }
        if (dateToExclusive) { whereClause.startTime = (whereClause.startTime as Record<string, unknown>) || {}; (whereClause.startTime as Record<string, unknown>).lt = dateToExclusive; }

        const sessions = await prisma.session.findMany({
            where: whereClause,
            select: { id: true, vehicleId: true },
            orderBy: { startTime: 'desc' },
            take: requestedSessionIds?.length ? undefined : Math.min(parseInt(req.query.limit as string) || 500, 1000)
        });

        if (sessions.length === 0) return res.json({ success: true, data: { bySession: [] } });

        const sessionIds = sessions.map(s => s.id);
        const eventsWhere: Record<string, unknown> = { session_id: { in: sessionIds } };
        if (!requestedSessionIds?.length && dateFrom && dateToExclusive) eventsWhere.timestamp = { gte: dateFrom, lt: dateToExclusive };
        const speedViolationWhere: Record<string, unknown> = { organizationId: orgId };
        if (vehicleIds?.length) speedViolationWhere.vehicleId = { in: vehicleIds };
        if (dateFrom) { speedViolationWhere.timestamp = (speedViolationWhere.timestamp as Record<string, unknown>) || {}; (speedViolationWhere.timestamp as Record<string, unknown>).gte = dateFrom; }
        if (dateToExclusive) { speedViolationWhere.timestamp = (speedViolationWhere.timestamp as Record<string, unknown>) || {}; (speedViolationWhere.timestamp as Record<string, unknown>).lt = dateToExclusive; }

        const [allEvents, speedViolations] = await Promise.all([
            prisma.stability_events.findMany({ where: eventsWhere, select: { session_id: true, type: true, details: true, severity: true } }),
            prisma.speedViolation.findMany({ where: speedViolationWhere, select: { sessionId: true, violationType: true } })
        ]);

        const stabilityBySession = new Map<string, { totalEvents: number; grave: number; moderada: number; leve: number }>();
        for (const sessionId of sessionIds) stabilityBySession.set(sessionId, { totalEvents: 0, grave: 0, moderada: 0, leve: 0 });
        for (const event of allEvents) {
            const entry = stabilityBySession.get(event.session_id);
            if (!entry) continue;
            entry.totalEvents += 1;
            const sev = event.severity?.toLowerCase();
            if (sev === 'grave') entry.grave += 1;
            else if (sev === 'moderada') entry.moderada += 1;
            else entry.leve += 1;
        }

        const speedBySession = new Map<string, { total: number; grave: number; moderada: number; leve: number }>();
        for (const sessionId of sessionIds) speedBySession.set(sessionId, { total: 0, grave: 0, moderada: 0, leve: 0 });
        for (const v of speedViolations) {
            if (!v.sessionId) continue;
            const entry = speedBySession.get(v.sessionId);
            if (!entry) continue;
            const t = (v.violationType || '').toLowerCase();
            if (t !== 'grave' && t !== 'moderada' && t !== 'leve') continue;
            entry.total += 1;
            if (t === 'grave') entry.grave += 1;
            else if (t === 'moderada') entry.moderada += 1;
            else entry.leve += 1;
        }

        const bySession = sessions.map(s => {
            const stability = stabilityBySession.get(s.id) || { totalEvents: 0, grave: 0, moderada: 0, leve: 0 };
            const speed = speedBySession.get(s.id) || { total: 0, grave: 0, moderada: 0, leve: 0 };
            return { sessionId: s.id, vehicleId: s.vehicleId, stability: { totalEvents: stability.totalEvents, grave: stability.grave, moderada: stability.moderada, leve: stability.leve }, speed: { total: speed.total, grave: speed.grave, moderada: speed.moderada, leve: speed.leve } };
        });

        res.json({ success: true, data: { bySession } });
    } catch (error: unknown) {
        logger.error('Error en /sessions/summary-by-session:', error);
        res.status(500).json({ success: false, error: 'Error interno del servidor', details: error instanceof Error ? error.message : String(error) });
    }
});

router.get('/timeline', authenticate, requireOrg, async (req, res) => {
    try {
        const { sessionIds, minSeverity = 'all' } = req.query;
        const orgId = req.orgId;
        if (!orgId) return res.status(401).json({ success: false, error: 'Organization context required' });

        if (!sessionIds || typeof sessionIds !== 'string') {
            return res.status(400).json({ success: false, error: 'sessionIds es requerido (separados por comas)' });
        }

        const sessionIdArray = sessionIds.split(',').map(id => id.trim()).filter(id => id.length > 0);
        if (sessionIdArray.length === 0) {
            return res.status(400).json({ success: false, error: 'Al menos un sessionId es requerido' });
        }

        const minSev = String(minSeverity || 'all').toLowerCase();
        const cacheKey = `timeline:${sessionIdArray.sort().join(',')}:${minSev}`;
        const cached = cacheService.get<unknown>(cacheKey);

        if (cached) {
            logger.info(`Timeline servido desde cache`, { sessionCount: sessionIdArray.length, cacheKey });
            return res.json({ success: true, ...(cached as Record<string, unknown>), cached: true });
        }

        logger.info(`Generando timeline para ${sessionIdArray.length} sesiones`, { sessionIds: sessionIdArray });

        const sessions = await prisma.session.findMany({
            where: { id: { in: sessionIdArray }, organizationId: orgId },
            select: { id: true, vehicleId: true, startTime: true, endTime: true, organizationId: true }
        });

        if (sessions.length === 0) {
            return res.status(404).json({ success: false, error: 'No se encontraron sesiones válidas' });
        }

        const validSessionIds = sessions.map(s => s.id);
        const { generateTimelineFromSessions } = await import('../../services/TimelineGeneratorService');
        const timelineData = await generateTimelineFromSessions(validSessionIds, orgId, { minSeverity: minSev as 'grave' | 'moderada' | 'leve' | 'all' });

        logger.info(`Timeline generado exitosamente`, { timelinePoints: timelineData.timeline.length });
        cacheService.set(cacheKey, timelineData, 30 * 60 * 1000);
        res.json({ success: true, ...timelineData, cached: false });
    } catch (error: unknown) {
        logger.error('Error generando timeline de sesiones:', { error, message: error instanceof Error ? error.message : undefined });
        res.status(500).json({ success: false, error: 'Error interno del servidor', details: error instanceof Error ? error.message : String(error) });
    }
});

router.get('/timeline/narratives', authenticate, requireOrg, async (req, res) => {
    try {
        const { sessionIds } = req.query;
        const orgId = req.orgId;
        let sessionIdArray: string[] = [];

        if (!sessionIds || typeof sessionIds !== 'string') {
            return res.status(400).json({ success: false, error: 'sessionIds es requerido' });
        }

        sessionIdArray = sessionIds.split(',').map(id => id.trim()).filter(id => id.length > 0);
        if (sessionIdArray.length === 0) {
            return res.status(400).json({ success: false, error: 'Al menos un sessionId es requerido' });
        }

        const narrativesCacheKey = `narratives:${sessionIdArray.sort().join(',')}`;
        const cachedNarratives = cacheService.get<unknown>(narrativesCacheKey);

        if (cachedNarratives) {
            return res.json({ success: true, narrativas: cachedNarratives, cached: true });
        }

        const sessions = await prisma.session.findMany({
            where: { id: { in: sessionIdArray }, organizationId: orgId },
            select: { id: true }
        });

        if (sessions.length === 0) {
            return res.status(404).json({ success: false, error: 'No se encontraron sesiones válidas' });
        }

        const validSessionIds = sessions.map(s => s.id);
        const { NarrativeGenerator } = await import('../../services/debug/NarrativeGenerator');
        const { geocodeCacheService } = await import('../../services/GeocodeCacheService');

        const sessionsData = await prisma.session.findMany({
            where: { id: { in: validSessionIds }, organizationId: orgId },
            select: { id: true, startTime: true, endTime: true }
        });

        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: { sessionId: { in: validSessionIds } },
            select: { timestamp: true, latitude: true, longitude: true, speed: true },
            orderBy: { timestamp: 'asc' }
        });

        const rotativoPoints = await prisma.rotativoMeasurement.findMany({
            where: { sessionId: { in: validSessionIds } },
            select: { timestamp: true, state: true },
            orderBy: { timestamp: 'asc' }
        });

        const geocodeFn = async (lat: number, lon: number): Promise<string> => {
            try {
                const promise = geocodeCacheService.getAddress(lat, lon);
                const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 2000));
                const result = await Promise.race([promise, timeout]);
                return result?.address || `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`;
            } catch {
                return `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`;
            }
        };

        const narrativas = await NarrativeGenerator.generar(
            sessionsData.map(s => ({
                startTime: s.startTime.toISOString(),
                endTime: (s.endTime || s.startTime).toISOString(),
                durationSeconds: s.endTime ? Math.round((s.endTime.getTime() - s.startTime.getTime()) / 1000) : 0
            })),
            gpsPoints.map(gps => ({ timestamp: gps.timestamp, latitude: gps.latitude, longitude: gps.longitude, speed: gps.speed || 0 })),
            rotativoPoints.map(rot => ({ timestamp: rot.timestamp, state: rot.state })),
            true, geocodeFn
        );

        cacheService.set(narrativesCacheKey, narrativas, 60 * 60 * 1000);
        res.json({ success: true, narrativas, cached: false });
    } catch (error: unknown) {
        logger.error('Error generando narrativas', { error: error instanceof Error ? error.message : String(error), stack: error instanceof Error ? error.stack : undefined });
        res.status(500).json({ success: false, error: 'Error generando narrativas', details: error instanceof Error ? error.message : String(error) });
    }
});

router.get('/daily-report', authenticate, requireOrg, async (req, res) => {
    try {
        const { vehicleId, date } = req.query;
        const orgId = req.orgId;

        if (!vehicleId || typeof vehicleId !== 'string') return res.status(400).json({ success: false, error: 'vehicleId requerido' });
        if (!date || typeof date !== 'string') return res.status(400).json({ success: false, error: 'date requerido (ISO)' });

        let parsedDate: Date;
        if (date.match(/^\d{4}-\d{2}-\d{2}$/)) {
            parsedDate = new Date(date + 'T00:00:00Z');
        } else {
            parsedDate = new Date(date);
        }

        if (isNaN(parsedDate.getTime())) {
            return res.status(400).json({ success: false, error: 'date inválido' });
        }

        const { DailyMissionAnalyzer } = await import('../../services/DailyMissionAnalyzer');
        const analyzer = new DailyMissionAnalyzer({ skipGeocoding: false, geocodeTimeoutMs: 8000, geocodePauseMs: 1200 });
        const missions = await analyzer.analyzeDay(vehicleId as string, parsedDate, orgId);

        res.json({ success: true, data: { missions } });
    } catch (error: unknown) {
        logger.error('Error generando reporte diario', { error: error instanceof Error ? error.message : String(error) });
        res.status(500).json({ success: false, error: 'Error generando reporte diario', details: process.env.NODE_ENV === 'development' && error instanceof Error ? error.message : undefined });
    }
});

router.get('/events-summary', authenticate, requireOrg, async (req, res) => {
    try {
        const orgId = req.orgId;
        const { sessionId, clusterRadius = '30', timeWindow = '60' } = req.query;

        if (!sessionId) return res.status(400).json({ success: false, error: 'sessionId es requerido' });

        let sessionIds: string[] = [];
        const sessionIdStr = sessionId as string;

        if (sessionIdStr.startsWith('day-')) {
            const datePattern = /-(\d{4}-\d{2}-\d{2})$/;
            const dateMatch = sessionIdStr.match(datePattern);
            if (dateMatch) {
                const date = dateMatch[1];
                const vehicleId = sessionIdStr.substring(4, dateMatch.index);
                const startOfDay = new Date(date + 'T00:00:00Z');
                const endOfDay = new Date(startOfDay);
                endOfDay.setUTCDate(endOfDay.getUTCDate() + 1);

                const sessions = await prisma.session.findMany({
                    where: { vehicleId, organizationId: orgId, startTime: { gte: startOfDay, lte: endOfDay } },
                    select: { id: true }
                });
                sessionIds = sessions.map(s => s.id);
            }
        } else {
            const sessionCheck = await prisma.session.findFirst({
                where: { id: sessionIdStr, organizationId: orgId },
                select: { id: true }
            });
            if (!sessionCheck) {
                return res.json({ success: true, data: { clusters: [], totalEvents: 0, stats: { grave: 0, moderada: 0, leve: 0 } } });
            }
            sessionIds = [sessionIdStr];
        }

        if (sessionIds.length === 0) {
            return res.json({ success: true, data: { clusters: [], totalEvents: 0, stats: { grave: 0, moderada: 0, leve: 0 } } });
        }

        const stabilityEvents = await prisma.stability_events.findMany({
            where: { session_id: { in: sessionIds }, session: { organizationId: orgId } },
            select: { id: true, session_id: true, timestamp: true, lat: true, lon: true, type: true, severity: true, speed: true, rotativoState: true, details: true },
            orderBy: { timestamp: 'asc' }
        }).catch((): never[] => []);

        if (stabilityEvents.length === 0) {
            return res.json({ success: true, data: { clusters: [], totalEvents: 0, stats: { grave: 0, moderada: 0, leve: 0 } } });
        }

        const normalizedEvents = stabilityEvents.map((e: Record<string, unknown>) => {
            const lat = e.lat;
            const lon = e.lon;
            const hasValidCoordinates = lat !== null && lat !== undefined && lon !== null && lon !== undefined && lat !== 0 && lon !== 0 && !isNaN(Number(lat)) && !isNaN(Number(lon));

            let severity = 'leve';
            const si = 0;
            if (si <= 0.20) severity = 'grave';
            else if (si <= 0.35) severity = 'moderada';

            return { id: String(e.id), lat: hasValidCoordinates ? Number(lat) : null, lng: hasValidCoordinates ? Number(lon) : null, timestamp: e.timestamp as Date, type: e.type || 'unknown', severity, speed: e.speed || 0, rotativoState: e.rotativoState, session_id: e.session_id, hasValidCoordinates };
        }).filter((e: Record<string, unknown>) => e.hasValidCoordinates).map(({ hasValidCoordinates, ...event }) => event);

        const radiusMeters = parseInt(clusterRadius as string) || 30;
        const timeWindowSeconds = parseInt(timeWindow as string) || 60;
        // Filter guarantees lat/lng are non-null numbers — cast is safe
        const clusters = clusterEventsSpatialTemporal(normalizedEvents as unknown as ClusterEvent[], radiusMeters, timeWindowSeconds);

        const stats = {
            grave: normalizedEvents.filter(e => e.severity === 'grave').length,
            moderada: normalizedEvents.filter(e => e.severity === 'moderada').length,
            leve: normalizedEvents.filter(e => e.severity === 'leve').length
        };

        res.json({ success: true, data: { clusters, totalEvents: normalizedEvents.length, stats } });
    } catch (error: unknown) {
        logger.error('Error en /sessions/events-summary:', { error: error instanceof Error ? error.message : String(error) });
        res.status(500).json({ success: false, error: 'Error generando resumen de eventos' });
    }
});

router.patch('/:id/conductor', authenticate, requireOrg, requireFormacionCompleta, async (req, res) => {
    try {
        const { id } = req.params;
        const { conductorId } = req.body;
        const orgId = req.orgId;

        if (!orgId) return res.status(401).json({ success: false, message: 'Organization ID requerido' });

        const session = await prisma.session.findFirst({ where: { id, organizationId: orgId } });
        if (!session) return res.status(404).json({ success: false, message: 'Sesión no encontrada' });

        if (conductorId) {
            const conductor = await prisma.conductores.findFirst({ where: { id: conductorId, organization_id: orgId } });
            if (!conductor) return res.status(404).json({ success: false, message: 'Conductor no encontrado' });
        }

        const previousConductorId = session.conductorId;
        const newConductorId = conductorId || null;
        const updated = await prisma.session.update({ where: { id }, data: { conductorId: newConductorId } });

        // Determinar acción semántica exacta
        const actionType = !newConductorId
            ? BusinessAction.SESSION_DRIVER_UNASSIGNED
            : previousConductorId
                ? BusinessAction.SESSION_DRIVER_REASSIGNED
                : BusinessAction.SESSION_DRIVER_ASSIGNED;

        auditBusinessEvent({
            actionType,
            resourceType: ResourceType.SESSION,
            resourceId: id,
            summary: !newConductorId
                ? `Conductor desasignado de sesión ${id} (era ${previousConductorId})`
                : previousConductorId
                    ? `Conductor reasignado en sesión ${id}: ${previousConductorId} → ${newConductorId}`
                    : `Conductor ${newConductorId} asignado a sesión ${id}`,
            metadata: {
                previousConductorId: previousConductorId ?? null,
                newConductorId,
                vehicleId: session.vehicleId,
            },
        });

        logger.info('Conductor asignado a sesión', { sessionId: id, conductorId: conductorId || 'null' });
        res.json({ success: true, data: updated });
    } catch (error: unknown) {
        logger.error('Error asignando conductor:', error);
        res.status(500).json({ success: false, message: error instanceof Error ? error.message : String(error) });
    }
});

router.get('/:id', authenticate, requireOrg, telemetryV2Controller.getSession);
router.get('/:id/points', authenticate, requireOrg, telemetryV2Controller.getSessionPoints);

// ============================================================================
// RUTA DE SESIÓN COMPLETA (CON RUTA, EVENTOS Y ESTADÍSTICAS)
// ============================================================================

router.get('/route/:id', authenticate, requireOrg, async (req, res) => {
    type SessionGpsPoint = { latitude: number; longitude: number; timestamp: Date; speed?: number | null; sessionId?: string };

    try {
        const { id } = req.params;
        const orgId = req.orgId;

        const session = await prisma.session.findFirst({
            where: { id, organizationId: orgId },
            include: { Vehicle: true }
        });

        if (!session) return res.status(404).json({ success: false, error: 'Sesión no encontrada' });

        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: { sessionId: id },
            orderBy: { timestamp: 'asc' },
            select: { id: true, sessionId: true, latitude: true, longitude: true, speed: true, timestamp: true }
        });

        let stabilityEventsRaw = await prisma.stability_events.findMany({
            where: { session_id: id },
            orderBy: { timestamp: 'asc' },
            select: { id: true, session_id: true, timestamp: true, lat: true, lon: true, type: true, severity: true, speed: true, rotativoState: true, details: true, keyType: true }
        });

        const cleanedGpsPoints = cleanGpsTrack(gpsPoints);
        const filteredRoutePoints = filterRoutePoints(cleanedGpsPoints);

        const mappedEvents = stabilityEventsRaw
            .filter((e: Record<string, unknown>) => e.lat && e.lon && e.lat !== 0 && e.lon !== 0)
            .map((e: Record<string, unknown>) => ({
                id: e.id, lat: Number(e.lat), lng: Number(e.lon), timestamp: e.timestamp,
                type: e.type || 'unknown', severity: e.severity || 'leve', speed: e.speed || 0
            }));

        const routeData = {
            route: filteredRoutePoints.map((p: Record<string, unknown>) => ({ lat: p.latitude, lng: p.longitude, speed: p.speed || 0, timestamp: p.timestamp })),
            events: mappedEvents,
            session: { vehicleName: session.Vehicle?.name || 'Vehículo', startTime: session.startTime, endTime: session.endTime },
            stats: { validRoutePoints: filteredRoutePoints.length, validEvents: mappedEvents.length, totalGpsPoints: gpsPoints.length }
        };

        res.json({ success: true, data: routeData });
    } catch (error: unknown) {
        logger.error('Error en /session-route/:id:', error);
        res.status(500).json({ success: false, error: 'Error cargando ruta de sesión' });
    }

    function cleanGpsTrack(points: SessionGpsPoint[]): SessionGpsPoint[] {
        if (!points || points.length === 0) return [];
        const cleaned: SessionGpsPoint[] = [];

        for (const point of points) {
            const latitude = Number(point.latitude);
            const longitude = Number(point.longitude);
            if (!isValidCoordinate(latitude, longitude)) continue;

            if (cleaned.length > 0) {
                const prev = cleaned[cleaned.length - 1];
                const distance = haversineDistance(prev.latitude, prev.longitude, latitude, longitude);
                const timeDiff = Math.abs((point.timestamp.getTime() - prev.timestamp.getTime()) / 1000);

                if (distance < 50 || timeDiff > 600) {
                    cleaned.push(point);
                    continue;
                }

                const timeForSpeed = timeDiff < 0.1 ? 0.1 : timeDiff;
                const instantSpeed = timeForSpeed > 0 ? (distance / timeForSpeed) * 3.6 : 0;
                if (instantSpeed > 150 || distance > 5000) continue;
            }
            cleaned.push(point);
        }
        return cleaned;
    }

    function filterRoutePoints(points: SessionGpsPoint[]): SessionGpsPoint[] {
        if (points.length === 0) return [];
        const filtered: SessionGpsPoint[] = [points[0]];

        for (let i = 1; i < points.length; i++) {
            const prev = filtered[filtered.length - 1];
            const current = points[i];
            const distance = haversineDistance(prev.latitude, prev.longitude, current.latitude, current.longitude);
            const timeDiff = Math.abs((current.timestamp.getTime() - prev.timestamp.getTime()) / 1000);

            if (distance < 50 || timeDiff > 600) {
                filtered.push(current);
            }
        }
        return filtered;
    }

});

export default router;

// Alias route for /session-route (used by frontend)
export { router as sessionRouteRouter };
