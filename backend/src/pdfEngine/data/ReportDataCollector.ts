/**
 * PDF Engine — Report Data Collector
 *
 * Recopila todos los datos necesarios para un informe desde la base de datos.
 * Fuente única de verdad: los mismos GPS points se usan para métricas Y mapa.
 *
 * Responsabilidades:
 *   - Obtener datos de sesión (GPS, estabilidad, velocidad, geocercas, rotativo, operativas)
 *   - Clasificar eventos por categoría (NO mezclar geocercas con estabilidad)
 *   - Calcular métricas usando MetricsCalculator
 *   - Geocodificar ubicaciones de eventos
 *   - Devolver datos limpios y tipados para los renderers
 */

import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import type {
    GPSPoint, SessionMetrics, UnifiedEvent, Severity,
    StabilityEventDetails, SpeedViolationDetails, GeofenceEventDetails,
    DashboardData, VehicleSummary, BlackSpot,
} from '../types';

/** Shape of the JSON stored in stability_events.details */
interface StabilityEventJson {
    si?: number;
    turnDirection?: 'LEFT' | 'RIGHT' | 'UNDEFINED';
    speed?: number;
}
import { MetricsCalculator } from './MetricsCalculator';
import { GeocodingService } from './GeocodingService';
import { PDF_EVENT_LIMITS, PDF_SESSION_LIMITS } from '../../utils/pdfLimits';

// ────────────────────────────────────────
// Types
// ────────────────────────────────────────

export interface SessionReportData {
    metrics: SessionMetrics;
    gpsPoints: GPSPoint[];
    stabilityEvents: UnifiedEvent[];
    speedViolations: UnifiedEvent[];
    geofenceEvents: UnifiedEvent[];
    stabilityMeasurements: Array<{ timestamp: string; si: number; roll: number; pitch: number }>;
}

export interface ComparatorReportData {
    sessionA: SessionReportData;
    sessionB: SessionReportData;
}

// ────────────────────────────────────────
// Severity normalization
// ────────────────────────────────────────

function normalizeSeverity(raw: string | null | undefined): Severity {
    if (!raw) return 'LEVE';
    const s = raw.toUpperCase().normalize('NFD').replace(/\p{Diacritic}/gu, '');
    if (s.startsWith('GRAV') || s.startsWith('CRIT') || s === 'G') return 'GRAVE';
    if (s.startsWith('MOD') || s === 'M') return 'MODERADA';
    return 'LEVE';
}

// ────────────────────────────────────────
// ReportDataCollector
// ────────────────────────────────────────

export class ReportDataCollector {
    /**
     * Collect all data for a single session report.
     */
    static async collectSessionData(
        sessionId: string,
        organizationId: string
    ): Promise<SessionReportData> {
        logger.info('ReportDataCollector: collecting session data', { sessionId });

        // 1. Fetch session
        const session = await prisma.session.findFirst({
            where: { id: sessionId, organizationId },
            include: { Vehicle: { select: { id: true, name: true } } },
        });

        if (!session) {
            throw new Error(`Sesión ${sessionId} no encontrada`);
        }

        // 2. Fetch GPS points (THESE are the single source of truth)
        const rawGps = await prisma.gpsMeasurement.findMany({
            where: { sessionId },
            select: { latitude: true, longitude: true, speed: true, timestamp: true },
            orderBy: { timestamp: 'asc' },
            take: PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB,
        });

        const gpsPoints: GPSPoint[] = rawGps
            .filter(p => p.latitude && p.longitude)
            .map(p => ({
                lat: p.latitude!,
                lon: p.longitude!,
                speedKmh: p.speed ?? undefined,
                timestamp: p.timestamp,
            }));

        // 3. Fetch stability events
        const rawStabilityEvents = await prisma.stability_events.findMany({
            where: { session_id: sessionId },
            orderBy: { timestamp: 'asc' },
            take: PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB,
        });

        // 4. Fetch speed violations
        const rawSpeedViolations = await prisma.speedViolation.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' },
            take: PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB,
        });

        // 5. Fetch geofence events (by vehicleId + time range)
        const rawGeofenceEvents = await prisma.geofenceEvent.findMany({
            where: {
                vehicleId: session.vehicleId,
                organizationId,
                timestamp: {
                    gte: session.startTime,
                    lte: session.endTime || new Date(),
                },
            },
            include: { Geofence: { select: { name: true } } },
            orderBy: { timestamp: 'asc' },
        });

        // 6. Fetch rotativo measurements
        const rotativoMeasurements = await prisma.rotativoMeasurement.findMany({
            where: { sessionId },
            orderBy: { timestamp: 'asc' },
        });

        // 7. Fetch operational keys
        const operationalKeys = await prisma.operationalStateSegment.findMany({
            where: { sessionId },
            orderBy: { startTime: 'asc' },
        });

        // 8. Fetch stability measurements for charts (with downsampling)
        const totalMeasurements = await prisma.stabilityMeasurement.count({ where: { sessionId } });
        const MAX_CHART_POINTS = 2000;
        const step = totalMeasurements > MAX_CHART_POINTS
            ? Math.ceil(totalMeasurements / MAX_CHART_POINTS) : 1;

        const rawStabilityMeasurements = await prisma.stabilityMeasurement.findMany({
            where: { sessionId },
            select: { timestamp: true, si: true, roll: true, pitch: true },
            orderBy: { timestamp: 'asc' },
        });

        const stabilityMeasurements = (step > 1
            ? rawStabilityMeasurements.filter((_, i) => i % step === 0)
            : rawStabilityMeasurements
        ).map(m => ({
            timestamp: m.timestamp.toISOString(),
            si: m.si,
            roll: m.roll || 0,
            pitch: m.pitch || 0,
        }));

        // ── Calculate metrics ──

        const sessionEnd = session.endTime || new Date();
        const distanceKm = MetricsCalculator.calculateDistanceKm(gpsPoints);
        const durationSeconds = MetricsCalculator.calculateDurationSeconds(session.startTime, sessionEnd);
        const avgSpeed = MetricsCalculator.calculateAvgSpeedKmh(distanceKm, durationSeconds);
        const maxSpeed = MetricsCalculator.calculateMaxSpeedKmh(gpsPoints);

        const rotativoTimeSeconds = MetricsCalculator.calculateRotativoTime(
            rotativoMeasurements.map(r => ({ timestamp: r.timestamp, state: r.state })),
            operationalKeys.map(k => ({
                clave: k.clave,
                durationSeconds: k.durationSeconds,
                startTime: k.startTime,
                endTime: k.endTime,
            })),
            session.startTime,
            sessionEnd
        );

        const rotativoPercentage = durationSeconds > 0
            ? (rotativoTimeSeconds / durationSeconds) * 100 : 0;

        const segments = MetricsCalculator.calculateSegments(
            operationalKeys.map(k => ({
                clave: k.clave,
                durationSeconds: k.durationSeconds,
                startTime: k.startTime,
                endTime: k.endTime,
            })),
            durationSeconds
        );

        const severities = rawStabilityEvents.map(e => e.severity).filter((s): s is string => s != null);
        const eventsBySeverity = MetricsCalculator.countBySeverity(severities);

        const metrics: SessionMetrics = {
            sessionId: session.id,
            vehicleId: session.vehicleId,
            vehicleName: session.Vehicle.name,
            startTime: session.startTime,
            endTime: session.endTime,
            totalDistanceKm: distanceKm,
            totalDurationSeconds: durationSeconds,
            avgSpeedKmh: avgSpeed,
            maxSpeedKmh: maxSpeed,
            rotativoTimeSeconds,
            rotativoPercentage,
            operationalSegments: segments,
            stabilityEventCount: rawStabilityEvents.length,
            speedViolationCount: rawSpeedViolations.length,
            geofenceEventCount: rawGeofenceEvents.length,
            totalEventCount: rawStabilityEvents.length + rawSpeedViolations.length + rawGeofenceEvents.length,
            eventsBySeverity,
        };

        // ── Build unified events (SEPARATED by category) ──

        const stabilityEvents: UnifiedEvent[] = rawStabilityEvents.map(e => ({
            timestamp: e.timestamp,
            category: 'stability' as const,
            type: e.type,
            severity: normalizeSeverity(e.severity),
            si: (e.details as StabilityEventJson)?.si ?? undefined,
            lat: e.lat ?? 0,
            lon: e.lon ?? 0,
            location: '', // Will be geocoded below
            details: {
                kind: 'stability' as const,
                turnDirection: (e.details as StabilityEventJson)?.turnDirection,
                speed: (e.details as StabilityEventJson)?.speed,
            },
        }));

        const speedViolations: UnifiedEvent[] = rawSpeedViolations.map(v => ({
            timestamp: v.timestamp,
            category: 'speed' as const,
            type: 'EXCESO_VELOCIDAD',
            severity: normalizeSeverity(v.violationType),
            lat: v.lat ?? 0,
            lon: v.lon ?? 0,
            location: '',
            details: {
                kind: 'speed' as const,
                actualSpeed: v.speed ?? 0,
                speedLimit: v.speedLimit ?? 0,
                excess: (v.speed ?? 0) - (v.speedLimit ?? 0),
                roadType: v.roadType ?? undefined,
                rotativoOn: v.rotativoOn ?? undefined,
            },
        }));

        const geofenceEvents: UnifiedEvent[] = rawGeofenceEvents.map(e => ({
            timestamp: e.timestamp,
            category: 'geofence' as const,
            type: 'GEOCERCA',
            severity: 'LEVE' as const,
            lat: e.latitude ?? 0,
            lon: e.longitude ?? 0,
            location: '',
            details: {
                kind: 'geofence' as const,
                action: e.type as 'ENTER' | 'EXIT',
                geofenceName: e.Geofence?.name ?? 'Geocerca',
            },
        }));

        // ── Geocode event locations ──

        const allEvents = [...stabilityEvents, ...speedViolations, ...geofenceEvents];
        if (allEvents.length > 0) {
            try {
                const geocoded = await GeocodingService.batchGeocode(
                    allEvents.map(e => ({ lat: e.lat, lon: e.lon }))
                );
                for (let i = 0; i < allEvents.length; i++) {
                    allEvents[i].location = geocoded[i]?.address ?? 'Ubicación no disponible';
                }
            } catch (error) {
                logger.warn('ReportDataCollector: geocoding failed', {
                    error: error instanceof Error ? error.message : String(error),
                });
                // Leave as empty string → renderers will show "—"
            }
        }

        logger.info('ReportDataCollector: session data collected', {
            sessionId,
            gpsPoints: gpsPoints.length,
            stabilityEvents: stabilityEvents.length,
            speedViolations: speedViolations.length,
            geofenceEvents: geofenceEvents.length,
            distanceKm: distanceKm.toFixed(2),
            durationSeconds,
        });

        return {
            metrics,
            gpsPoints,
            stabilityEvents,
            speedViolations,
            geofenceEvents,
            stabilityMeasurements,
        };
    }

    /**
     * Collect data for a dual session comparator report.
     */
    static async collectComparatorData(
        sessionIdA: string,
        sessionIdB: string,
        organizationId: string
    ): Promise<ComparatorReportData> {
        logger.info('ReportDataCollector: collecting comparator data', { sessionIdA, sessionIdB });

        const [sessionA, sessionB] = await Promise.all([
            this.collectSessionData(sessionIdA, organizationId),
            this.collectSessionData(sessionIdB, organizationId),
        ]);

        return { sessionA, sessionB };
    }

    /**
     * Collect aggregated dashboard data across multiple sessions in a date range.
     */
    static async collectDashboardData(
        organizationId: string,
        dateRange: { start: Date; end: Date },
        vehicleIds?: string[]
    ): Promise<DashboardData> {
        logger.info('ReportDataCollector: collecting dashboard data', {
            organizationId, start: dateRange.start, end: dateRange.end,
        });

        const vehicleFilter = vehicleIds && vehicleIds.length > 0
            ? { vehicleId: { in: vehicleIds } } : {};

        // 1. Fetch sessions in range
        const sessions = await prisma.session.findMany({
            where: {
                organizationId,
                startTime: { gte: dateRange.start, lte: dateRange.end },
                ...vehicleFilter,
            },
            include: { Vehicle: { select: { id: true, name: true } } },
            orderBy: { startTime: 'desc' },
            take: PDF_SESSION_LIMITS.MAX_SESSIONS_FROM_DB ?? 500,
        });

        if (sessions.length === 0) {
            return this.emptyDashboardData();
        }

        const sessionIds = sessions.map(s => s.id);

        // 2. Fetch aggregated events
        const [rawStabEvents, rawSpeedViolations, rawGeofenceEvents] = await Promise.all([
            prisma.stability_events.findMany({
                where: { session_id: { in: sessionIds } },
                orderBy: { timestamp: 'desc' },
                take: PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB,
            }),
            prisma.speedViolation.findMany({
                where: { sessionId: { in: sessionIds } },
                orderBy: { timestamp: 'desc' },
                take: PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB,
            }),
            prisma.geofenceEvent.findMany({
                where: {
                    organizationId,
                    timestamp: { gte: dateRange.start, lte: dateRange.end },
                    ...(vehicleIds?.length ? { vehicleId: { in: vehicleIds } } : {}),
                },
                include: { Geofence: { select: { name: true } } },
                orderBy: { timestamp: 'desc' },
                take: 200,
            }),
        ]);

        // 3. Fetch GPS for distance + map (downsampled)
        const rawGps = await prisma.gpsMeasurement.findMany({
            where: { sessionId: { in: sessionIds } },
            select: { latitude: true, longitude: true, speed: true, timestamp: true, sessionId: true },
            orderBy: { timestamp: 'asc' },
            take: 10000,
        });

        // 4. Calculate totals
        const gpsPointsBySession = new Map<string, GPSPoint[]>();
        for (const p of rawGps) {
            if (!p.latitude || !p.longitude) continue;
            const arr = gpsPointsBySession.get(p.sessionId) ?? [];
            arr.push({ lat: p.latitude, lon: p.longitude, speedKmh: p.speed ?? undefined, timestamp: p.timestamp });
            gpsPointsBySession.set(p.sessionId, arr);
        }

        let totalDistanceKm = 0;
        let totalDurationSeconds = 0;
        let maxSpeedKmh = 0;
        const allGpsPoints: GPSPoint[] = [];

        const vehicleMap = new Map<string, VehicleSummary>();

        for (const session of sessions) {
            const points = gpsPointsBySession.get(session.id) ?? [];
            const dist = MetricsCalculator.calculateDistanceKm(points);
            const dur = MetricsCalculator.calculateDurationSeconds(session.startTime, session.endTime ?? new Date());
            const maxSpd = MetricsCalculator.calculateMaxSpeedKmh(points);

            totalDistanceKm += dist;
            totalDurationSeconds += dur;
            if (maxSpd > maxSpeedKmh) maxSpeedKmh = maxSpd;

            // Downsample GPS for map (every 10th point)
            for (let i = 0; i < points.length; i += 10) {
                allGpsPoints.push(points[i]);
            }

            // Vehicle summary
            const vid = session.vehicleId;
            const existing = vehicleMap.get(vid) ?? {
                vehicleId: vid,
                vehicleName: session.Vehicle.name,
                sessionCount: 0,
                totalDistanceKm: 0,
                totalDurationSeconds: 0,
                avgSpeedKmh: 0,
                maxSpeedKmh: 0,
                stabilityEventCount: 0,
                speedViolationCount: 0,
                geofenceEventCount: 0,
                graveEventCount: 0,
                rotativoPercentage: 0,
            };
            existing.sessionCount++;
            existing.totalDistanceKm += dist;
            existing.totalDurationSeconds += dur;
            if (maxSpd > existing.maxSpeedKmh) existing.maxSpeedKmh = maxSpd;
            vehicleMap.set(vid, existing);
        }

        // Assign event counts to vehicles
        for (const e of rawStabEvents) {
            const sess = sessions.find(s => s.id === e.session_id);
            if (sess) {
                const vs = vehicleMap.get(sess.vehicleId);
                if (vs) {
                    vs.stabilityEventCount++;
                    if (normalizeSeverity(e.severity) === 'GRAVE') vs.graveEventCount++;
                }
            }
        }
        for (const v of rawSpeedViolations) {
            const vs = vehicleMap.get(v.vehicleId);
            if (vs) vs.speedViolationCount++;
        }

        // Finalize vehicle averages
        for (const vs of vehicleMap.values()) {
            vs.avgSpeedKmh = MetricsCalculator.calculateAvgSpeedKmh(vs.totalDistanceKm, vs.totalDurationSeconds);
        }

        const vehicleSummaries = Array.from(vehicleMap.values())
            .sort((a, b) => b.sessionCount - a.sessionCount);

        // 5. Severity breakdown
        const severities = rawStabEvents.map(e => e.severity ?? 'LEVE');
        const eventsBySeverity = MetricsCalculator.countBySeverity(severities);

        // 6. Events by type
        const typeMap = new Map<string, number>();
        for (const e of rawStabEvents) {
            typeMap.set(e.type, (typeMap.get(e.type) ?? 0) + 1);
        }
        const eventsByType = Array.from(typeMap.entries())
            .map(([type, count]) => ({ type, count }))
            .sort((a, b) => b.count - a.count);

        // 7. Events by day
        const dayMap = new Map<string, number>();
        for (const e of rawStabEvents) {
            const day = e.timestamp.toISOString().substring(0, 10);
            dayMap.set(day, (dayMap.get(day) ?? 0) + 1);
        }
        const eventsByDay = Array.from(dayMap.entries())
            .map(([date, count]) => ({ date, count }))
            .sort((a, b) => a.date.localeCompare(b.date));

        // 8. Build recent unified events
        const recentEvents: UnifiedEvent[] = rawStabEvents.slice(0, 50).map(e => ({
            timestamp: e.timestamp,
            category: 'stability' as const,
            type: e.type,
            severity: normalizeSeverity(e.severity),
            si: (e.details as StabilityEventJson)?.si ?? undefined,
            lat: e.lat ?? 0,
            lon: e.lon ?? 0,
            location: '',
            details: { kind: 'stability' as const },
        }));

        const recentSpeedViolations: UnifiedEvent[] = rawSpeedViolations.slice(0, 50).map(v => ({
            timestamp: v.timestamp,
            category: 'speed' as const,
            type: 'EXCESO_VELOCIDAD',
            severity: normalizeSeverity(v.violationType),
            lat: v.lat ?? 0,
            lon: v.lon ?? 0,
            location: '',
            details: {
                kind: 'speed' as const,
                actualSpeed: v.speed ?? 0,
                speedLimit: v.speedLimit ?? 0,
                excess: (v.speed ?? 0) - (v.speedLimit ?? 0),
                roadType: v.roadType ?? undefined,
            },
        }));

        // Geocode recent events
        const allRecent = [...recentEvents, ...recentSpeedViolations];
        if (allRecent.length > 0) {
            try {
                const geocoded = await GeocodingService.batchGeocode(
                    allRecent.map(e => ({ lat: e.lat, lon: e.lon }))
                );
                for (let i = 0; i < allRecent.length; i++) {
                    allRecent[i].location = geocoded[i]?.address ?? 'Ubicación no disponible';
                }
            } catch {
                // Leave empty
            }
        }

        const avgSpeed = MetricsCalculator.calculateAvgSpeedKmh(totalDistanceKm, totalDurationSeconds);

        return {
            totalSessions: sessions.length,
            totalDistanceKm,
            totalDurationSeconds,
            avgSpeedKmh: avgSpeed,
            maxSpeedKmh,
            totalStabilityEvents: rawStabEvents.length,
            totalSpeedViolations: rawSpeedViolations.length,
            totalGeofenceEvents: rawGeofenceEvents.length,
            eventsBySeverity,
            eventsByType,
            eventsByDay,
            vehicleSummaries,
            recentEvents,
            recentSpeedViolations,
            allGpsPoints,
            rotativoPercentage: 0, // Aggregated at vehicle level
            parkTimePercentage: 0,
        };
    }

    /**
     * Collect data for speed analysis report.
     */
    static async collectSpeedData(
        organizationId: string,
        dateRange: { start: Date; end: Date },
        vehicleIds?: string[]
    ): Promise<{
        violations: UnifiedEvent[];
        byRoadType: Array<{ roadType: string; count: number; avgExcess: number }>;
        bySeverity: { grave: number; moderada: number; leve: number };
        byDay: Array<{ date: string; count: number }>;
        gpsPoints: GPSPoint[];
    }> {
        const vehicleFilter = vehicleIds?.length ? { vehicleId: { in: vehicleIds } } : {};

        const rawViolations = await prisma.speedViolation.findMany({
            where: {
                organizationId,
                timestamp: { gte: dateRange.start, lte: dateRange.end },
                ...vehicleFilter,
            },
            include: { Vehicle: { select: { name: true } } },
            orderBy: { timestamp: 'desc' },
            take: PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB,
        });

        const violations: UnifiedEvent[] = rawViolations.map(v => ({
            timestamp: v.timestamp,
            category: 'speed' as const,
            type: 'EXCESO_VELOCIDAD',
            severity: normalizeSeverity(v.violationType),
            lat: v.lat ?? 0,
            lon: v.lon ?? 0,
            location: '',
            details: {
                kind: 'speed' as const,
                actualSpeed: v.speed ?? 0,
                speedLimit: v.speedLimit ?? 0,
                excess: (v.speed ?? 0) - (v.speedLimit ?? 0),
                roadType: v.roadType ?? undefined,
                rotativoOn: v.rotativoOn ?? undefined,
            },
        }));

        // Geocode
        if (violations.length > 0) {
            try {
                const geocoded = await GeocodingService.batchGeocode(
                    violations.slice(0, 100).map(e => ({ lat: e.lat, lon: e.lon }))
                );
                for (let i = 0; i < Math.min(violations.length, 100); i++) {
                    violations[i].location = geocoded[i]?.address ?? 'Ubicación no disponible';
                }
            } catch { /* Leave empty */ }
        }

        // By road type
        const roadTypeMap = new Map<string, { count: number; totalExcess: number }>();
        for (const v of rawViolations) {
            const rt = v.roadType || 'Desconocido';
            const existing = roadTypeMap.get(rt) ?? { count: 0, totalExcess: 0 };
            existing.count++;
            existing.totalExcess += ((v.speed ?? 0) - (v.speedLimit ?? 0));
            roadTypeMap.set(rt, existing);
        }
        const byRoadType = Array.from(roadTypeMap.entries())
            .map(([roadType, data]) => ({ roadType, count: data.count, avgExcess: data.count > 0 ? data.totalExcess / data.count : 0 }))
            .sort((a, b) => b.count - a.count);

        // By severity
        const bySeverity = MetricsCalculator.countBySeverity(rawViolations.map(v => v.violationType));

        // By day
        const dayMap = new Map<string, number>();
        for (const v of rawViolations) {
            const day = v.timestamp.toISOString().substring(0, 10);
            dayMap.set(day, (dayMap.get(day) ?? 0) + 1);
        }
        const byDay = Array.from(dayMap.entries())
            .map(([date, count]) => ({ date, count }))
            .sort((a, b) => a.date.localeCompare(b.date));

        // GPS points for map
        const gpsPoints: GPSPoint[] = rawViolations
            .filter(v => v.lat && v.lon)
            .map(v => ({ lat: v.lat, lon: v.lon }));

        return { violations, byRoadType, bySeverity, byDay, gpsPoints };
    }

    /**
     * Collect data for blackspots report.
     * Groups events by location (rounded to ~100m grid).
     */
    static async collectBlackSpotsData(
        organizationId: string,
        dateRange: { start: Date; end: Date },
        vehicleIds?: string[],
        minEventCount: number = 3
    ): Promise<{
        blackSpots: BlackSpot[];
        totalEvents: number;
        gpsPoints: GPSPoint[];
    }> {
        const vehicleFilter = vehicleIds?.length ? { vehicleId: { in: vehicleIds } } : {};

        const sessions = await prisma.session.findMany({
            where: {
                organizationId,
                startTime: { gte: dateRange.start, lte: dateRange.end },
                ...vehicleFilter,
            },
            select: { id: true, vehicleId: true, Vehicle: { select: { name: true } } },
        });

        const sessionIds = sessions.map(s => s.id);
        const vehicleNameMap = new Map<string, string>(sessions.map(s => [s.vehicleId, s.Vehicle.name]));

        const rawEvents = await prisma.stability_events.findMany({
            where: { session_id: { in: sessionIds } },
            select: { lat: true, lon: true, type: true, severity: true, session_id: true },
            take: PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB,
        });

        // Group by ~100m grid (3 decimal places ≈ 111m)
        const gridMap = new Map<string, {
            lat: number; lon: number; events: Array<{ type: string; severity: string; vehicleId: string }>;
        }>();

        for (const e of rawEvents) {
            if (!e.lat || !e.lon) continue;
            const gridKey = `${e.lat.toFixed(3)},${e.lon.toFixed(3)}`;
            const existing = gridMap.get(gridKey) ?? { lat: e.lat, lon: e.lon, events: [] };
            const sess = sessions.find(s => s.id === e.session_id);
            existing.events.push({
                type: e.type,
                severity: e.severity ?? 'LEVE',
                vehicleId: sess?.vehicleId ?? '',
            });
            gridMap.set(gridKey, existing);
        }

        // Filter by min count and sort
        const rawSpots = Array.from(gridMap.values())
            .filter(spot => spot.events.length >= minEventCount)
            .sort((a, b) => b.events.length - a.events.length)
            .slice(0, 50);

        // Geocode blackspots
        let geocodedAddresses: string[] = rawSpots.map(() => 'Ubicación no disponible');
        if (rawSpots.length > 0) {
            try {
                const geocoded = await GeocodingService.batchGeocode(
                    rawSpots.map(s => ({ lat: s.lat, lon: s.lon }))
                );
                geocodedAddresses = geocoded.map(g => g?.address ?? 'Ubicación no disponible');
            } catch { /* Leave defaults */ }
        }

        const blackSpots: BlackSpot[] = rawSpots.map((spot, idx) => {
            const sevCounts = MetricsCalculator.countBySeverity(spot.events.map(e => e.severity));
            const typeSet = new Set(spot.events.map(e => e.type));
            const vehSet = new Set<string>(spot.events.map(e => vehicleNameMap.get(e.vehicleId) ?? ''));
            return {
                lat: spot.lat,
                lon: spot.lon,
                location: geocodedAddresses[idx],
                eventCount: spot.events.length,
                graveCount: sevCounts.grave,
                moderadaCount: sevCounts.moderada,
                leveCount: sevCounts.leve,
                eventTypes: Array.from(typeSet),
                vehicleNames: Array.from(vehSet).filter(Boolean),
            };
        });

        const gpsPoints: GPSPoint[] = rawSpots.map(s => ({ lat: s.lat, lon: s.lon }));

        return { blackSpots, totalEvents: rawEvents.length, gpsPoints };
    }

    /**
     * Collect data for KPIs report using AdvancedVehicleKPI.
     */
    static async collectKPIsData(
        organizationId: string,
        dateRange: { start: Date; end: Date },
        vehicleIds?: string[]
    ): Promise<{
        vehicleSummaries: VehicleSummary[];
        totals: {
            totalDistanceKm: number;
            totalDurationSeconds: number;
            totalStabilityEvents: number;
            totalSpeedViolations: number;
            avgRotativoPercentage: number;
            avgSpeedKmh: number;
        };
        kpisByDay: Array<{ date: string; distance: number; events: number }>;
    }> {
        const vehicleFilter = vehicleIds?.length ? { vehicleId: { in: vehicleIds } } : {};

        const kpis = await prisma.advancedVehicleKPI.findMany({
            where: {
                organizationId,
                date: { gte: dateRange.start, lte: dateRange.end },
                isValid: true,
                ...vehicleFilter,
            },
            include: { Vehicle: { select: { id: true, name: true } } },
            orderBy: { date: 'asc' },
        });

        // Aggregate by vehicle
        const vehicleMap = new Map<string, VehicleSummary>();
        for (const kpi of kpis) {
            const vid = kpi.vehicleId;
            const existing = vehicleMap.get(vid) ?? {
                vehicleId: vid,
                vehicleName: kpi.Vehicle.name,
                sessionCount: 0,
                totalDistanceKm: 0,
                totalDurationSeconds: 0,
                avgSpeedKmh: 0,
                maxSpeedKmh: 0,
                stabilityEventCount: 0,
                speedViolationCount: 0,
                geofenceEventCount: 0,
                graveEventCount: 0,
                rotativoPercentage: 0,
            };
            existing.sessionCount++;
            existing.totalDistanceKm += Number(kpi.distanciaRecorrida);
            existing.totalDurationSeconds += kpi.totalTiempo;
            existing.stabilityEventCount += kpi.eventosCriticos + kpi.eventosPeligrosos + kpi.eventosModerados + kpi.eventosLeves;
            existing.speedViolationCount += kpi.excesosVelocidadLeves + kpi.excesosVelocidadModerados + kpi.excesosVelocidadGraves + kpi.excesosVelocidadMuyGraves;
            existing.graveEventCount += kpi.eventosCriticos;
            const maxSpd = Number(kpi.maxVelocidadAlcanzada);
            if (maxSpd > existing.maxSpeedKmh) existing.maxSpeedKmh = maxSpd;

            // Rotativo: clave2 + clave3 time vs total
            const rotativoTime = (kpi.clave2Minutes ?? 0) * 60;
            const totalTime = kpi.totalTiempo || 1;
            existing.rotativoPercentage = totalTime > 0 ? (rotativoTime / totalTime) * 100 : 0;

            vehicleMap.set(vid, existing);
        }

        // Finalize averages
        for (const vs of vehicleMap.values()) {
            vs.avgSpeedKmh = MetricsCalculator.calculateAvgSpeedKmh(vs.totalDistanceKm, vs.totalDurationSeconds);
        }

        const vehicleSummaries = Array.from(vehicleMap.values())
            .sort((a, b) => b.totalDistanceKm - a.totalDistanceKm);

        // Totals
        let totalDistanceKm = 0;
        let totalDurationSeconds = 0;
        let totalStabilityEvents = 0;
        let totalSpeedViolations = 0;
        let totalRotativoTime = 0;
        let totalTime = 0;

        for (const vs of vehicleSummaries) {
            totalDistanceKm += vs.totalDistanceKm;
            totalDurationSeconds += vs.totalDurationSeconds;
            totalStabilityEvents += vs.stabilityEventCount;
            totalSpeedViolations += vs.speedViolationCount;
        }

        for (const kpi of kpis) {
            totalRotativoTime += (kpi.clave2Minutes ?? 0) * 60;
            totalTime += kpi.totalTiempo;
        }

        // KPIs by day
        const dayMap = new Map<string, { distance: number; events: number }>();
        for (const kpi of kpis) {
            const day = kpi.date.toISOString().substring(0, 10);
            const existing = dayMap.get(day) ?? { distance: 0, events: 0 };
            existing.distance += Number(kpi.distanciaRecorrida);
            existing.events += kpi.eventosCriticos + kpi.eventosPeligrosos + kpi.eventosModerados + kpi.eventosLeves;
            dayMap.set(day, existing);
        }
        const kpisByDay = Array.from(dayMap.entries())
            .map(([date, data]) => ({ date, ...data }))
            .sort((a, b) => a.date.localeCompare(b.date));

        return {
            vehicleSummaries,
            totals: {
                totalDistanceKm,
                totalDurationSeconds,
                totalStabilityEvents,
                totalSpeedViolations,
                avgRotativoPercentage: totalTime > 0 ? (totalRotativoTime / totalTime) * 100 : 0,
                avgSpeedKmh: MetricsCalculator.calculateAvgSpeedKmh(totalDistanceKm, totalDurationSeconds),
            },
            kpisByDay,
        };
    }

    /**
     * Collect data for events report.
     */
    static async collectEventsData(
        organizationId: string,
        dateRange: { start: Date; end: Date },
        vehicleIds?: string[],
        category?: 'stability' | 'speed' | 'geofence',
        severity?: 'GRAVE' | 'MODERADA' | 'LEVE'
    ): Promise<{
        events: UnifiedEvent[];
        eventsBySeverity: { grave: number; moderada: number; leve: number };
        eventsByType: Array<{ type: string; count: number }>;
        eventsByDay: Array<{ date: string; count: number }>;
        gpsPoints: GPSPoint[];
    }> {
        const vehicleFilter = vehicleIds?.length ? { vehicleId: { in: vehicleIds } } : {};

        const sessions = await prisma.session.findMany({
            where: {
                organizationId,
                startTime: { gte: dateRange.start, lte: dateRange.end },
                ...vehicleFilter,
            },
            select: { id: true },
        });
        const sessionIds = sessions.map(s => s.id);

        let events: UnifiedEvent[] = [];

        // Stability events
        if (!category || category === 'stability') {
            const severityFilter = severity ? { severity: { contains: severity, mode: 'insensitive' as const } } : {};
            const rawEvents = await prisma.stability_events.findMany({
                where: { session_id: { in: sessionIds }, ...severityFilter },
                orderBy: { timestamp: 'desc' },
                take: PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB,
            });

            events.push(...rawEvents.map(e => ({
                timestamp: e.timestamp,
                category: 'stability' as const,
                type: e.type,
                severity: normalizeSeverity(e.severity),
                si: (e.details as StabilityEventJson)?.si ?? undefined,
                lat: e.lat ?? 0,
                lon: e.lon ?? 0,
                location: '',
                details: { kind: 'stability' as const } as StabilityEventDetails,
            })));
        }

        // Speed violations
        if (!category || category === 'speed') {
            const rawViolations = await prisma.speedViolation.findMany({
                where: {
                    sessionId: { in: sessionIds },
                    ...(severity ? { violationType: { contains: severity, mode: 'insensitive' as const } } : {}),
                },
                orderBy: { timestamp: 'desc' },
                take: PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB,
            });

            events.push(...rawViolations.map(v => ({
                timestamp: v.timestamp,
                category: 'speed' as const,
                type: 'EXCESO_VELOCIDAD',
                severity: normalizeSeverity(v.violationType),
                lat: v.lat ?? 0,
                lon: v.lon ?? 0,
                location: '',
                details: {
                    kind: 'speed' as const,
                    actualSpeed: v.speed ?? 0,
                    speedLimit: v.speedLimit ?? 0,
                    excess: (v.speed ?? 0) - (v.speedLimit ?? 0),
                    roadType: v.roadType ?? undefined,
                } as SpeedViolationDetails,
            })));
        }

        // Sort all events by timestamp desc
        events.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

        // Geocode (first 100)
        if (events.length > 0) {
            try {
                const toGeocode = events.slice(0, 100);
                const geocoded = await GeocodingService.batchGeocode(
                    toGeocode.map(e => ({ lat: e.lat, lon: e.lon }))
                );
                for (let i = 0; i < toGeocode.length; i++) {
                    toGeocode[i].location = geocoded[i]?.address ?? 'Ubicación no disponible';
                }
            } catch { /* Leave empty */ }
        }

        // Aggregations
        const eventsBySeverity = MetricsCalculator.countBySeverity(events.map(e => e.severity));

        const typeMap = new Map<string, number>();
        for (const e of events) {
            typeMap.set(e.type, (typeMap.get(e.type) ?? 0) + 1);
        }
        const eventsByType = Array.from(typeMap.entries())
            .map(([type, count]) => ({ type, count }))
            .sort((a, b) => b.count - a.count);

        const dayMap = new Map<string, number>();
        for (const e of events) {
            const day = e.timestamp.toISOString().substring(0, 10);
            dayMap.set(day, (dayMap.get(day) ?? 0) + 1);
        }
        const eventsByDay = Array.from(dayMap.entries())
            .map(([date, count]) => ({ date, count }))
            .sort((a, b) => a.date.localeCompare(b.date));

        const gpsPoints: GPSPoint[] = events
            .filter(e => e.lat && e.lon)
            .map(e => ({ lat: e.lat, lon: e.lon }));

        return { events, eventsBySeverity, eventsByType, eventsByDay, gpsPoints };
    }

    // ── Private helpers ──

    private static emptyDashboardData(): DashboardData {
        return {
            totalSessions: 0,
            totalDistanceKm: 0,
            totalDurationSeconds: 0,
            avgSpeedKmh: 0,
            maxSpeedKmh: 0,
            totalStabilityEvents: 0,
            totalSpeedViolations: 0,
            totalGeofenceEvents: 0,
            eventsBySeverity: { grave: 0, moderada: 0, leve: 0 },
            eventsByType: [],
            eventsByDay: [],
            vehicleSummaries: [],
            recentEvents: [],
            recentSpeedViolations: [],
            allGpsPoints: [],
            rotativoPercentage: 0,
            parkTimePercentage: 0,
        };
    }
}
