import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const DEFAULT_SPEED_DELTA_KMH = 5;
const DEFAULT_HEADING_DELTA_DEG = 15;
const DEFAULT_WINDOW_MS = 2000;
const DEFAULT_METHOD = 'gps_speed_heading_window_2s';

export interface CorroborationOptions {
    organizationId?: string;
    from?: Date;
    to?: Date;
    incrementalOnly?: boolean;
    speedDeltaKmh?: number;
    headingDeltaDeg?: number;
    windowMs?: number;
    method?: string;
}

export interface CorroborationResult {
    eventsScanned: number;
    eventsCorroborated: number;
    eventsSkippedNoGps: number;
    upsertedRows: number;
    durationMs: number;
}

interface StabilityEventRow {
    id: string;
    timestamp: Date;
    session_id: string;
}

interface GpsPoint {
    latitude: number | null;
    longitude: number | null;
    speed: number | null;
}

function bearing(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
    const toRad = (x: number) => (x * Math.PI) / 180;
    const lat1 = toRad(a.latitude);
    const lat2 = toRad(b.latitude);
    const dLon = toRad(b.longitude - a.longitude);
    const y = Math.sin(dLon) * Math.cos(lat2);
    const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
    return (Math.atan2(y, x) * 180) / Math.PI;
}

function normalizeAngle(a: number): number {
    while (a > 180) a -= 360;
    while (a < -180) a += 360;
    return a;
}

function evaluateCorroboration(points: GpsPoint[], speedDelta: number, headingDelta: number): { ok: boolean; dSpeed: number; maxHeading: number } {
    const speeds = points.map((p) => p.speed).filter((s): s is number => s !== null);
    const dSpeed = speeds.length >= 2 ? Math.max(...speeds) - Math.min(...speeds) : 0;

    let maxHeading = 0;
    for (let i = 1; i < points.length - 1; i++) {
        const p0 = points[i - 1];
        const p1 = points[i];
        const p2 = points[i + 1];
        if (p0.latitude == null || p1.latitude == null || p2.latitude == null) continue;
        const h1 = bearing(p0 as { latitude: number; longitude: number }, p1 as { latitude: number; longitude: number });
        const h2 = bearing(p1 as { latitude: number; longitude: number }, p2 as { latitude: number; longitude: number });
        const d = Math.abs(normalizeAngle(h2 - h1));
        if (d > maxHeading) maxHeading = d;
    }

    return { ok: dSpeed > speedDelta || maxHeading > headingDelta, dSpeed, maxHeading };
}

export async function corroborateStabilityEvents(options: CorroborationOptions = {}): Promise<CorroborationResult> {
    const started = Date.now();
    const method = options.method ?? DEFAULT_METHOD;
    const speedDelta = options.speedDeltaKmh ?? DEFAULT_SPEED_DELTA_KMH;
    const headingDelta = options.headingDeltaDeg ?? DEFAULT_HEADING_DELTA_DEG;
    const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;

    // Selección base de eventos: si se indica organizationId, filtrar por organización.
    // En modo incrementalOnly, excluir los que ya tienen fila en stability_event_corroboration.
    const events: StabilityEventRow[] = await prisma.$queryRawUnsafe(
        `SELECT se.id, se.timestamp, se.session_id
         FROM stability_events se
         JOIN "Session" s ON s.id = se.session_id
         WHERE ($1::text IS NULL OR s."organizationId" = $1)
           AND ($2::timestamptz IS NULL OR se.timestamp >= $2)
           AND ($3::timestamptz IS NULL OR se.timestamp < $3)
           AND ($4::boolean = FALSE OR NOT EXISTS (
                SELECT 1 FROM stability_event_corroboration c WHERE c.event_id = se.id
           ))
         ORDER BY se.timestamp ASC`,
        options.organizationId ?? null,
        options.from ?? null,
        options.to ?? null,
        options.incrementalOnly === true,
    );

    let corroborated = 0;
    let skippedNoGps = 0;
    const toUpsert: Array<{ id: string; speed: number; heading: number }> = [];

    for (const ev of events) {
        const evT = ev.timestamp.getTime();
        const gps = await prisma.gpsMeasurement.findMany({
            where: {
                sessionId: ev.session_id,
                timestamp: { gte: new Date(evT - windowMs), lte: new Date(evT + windowMs) },
            },
            select: { latitude: true, longitude: true, speed: true, timestamp: true },
            orderBy: { timestamp: 'asc' },
            take: 20,
        });

        if (gps.length < 2) {
            skippedNoGps++;
            continue;
        }

        const result = evaluateCorroboration(gps, speedDelta, headingDelta);
        if (result.ok) {
            corroborated++;
            toUpsert.push({ id: ev.id, speed: result.dSpeed, heading: result.maxHeading });
        }
    }

    let upsertedRows = 0;
    if (toUpsert.length > 0) {
        for (let i = 0; i < toUpsert.length; i += 500) {
            const chunk = toUpsert.slice(i, i + 500);
            const values = chunk.map((_, j) => `($${j * 4 + 1}, $${j * 4 + 2}, $${j * 4 + 3}, $${j * 4 + 4})`).join(', ');
            const params = chunk.flatMap((d) => [d.id, method, d.speed, d.heading]);
            const result: unknown = await prisma.$executeRawUnsafe(
                `INSERT INTO stability_event_corroboration(event_id, method, speed_delta_kmh, heading_delta_deg)
                 VALUES ${values}
                 ON CONFLICT (event_id) DO UPDATE SET
                    method = EXCLUDED.method,
                    speed_delta_kmh = EXCLUDED.speed_delta_kmh,
                    heading_delta_deg = EXCLUDED.heading_delta_deg,
                    computed_at = NOW()`,
                ...params,
            );
            upsertedRows += typeof result === 'number' ? result : chunk.length;
        }
    }

    const durationMs = Date.now() - started;
    logger.info('[StabilityCorroboration] recómputo completado', {
        eventsScanned: events.length,
        eventsCorroborated: corroborated,
        eventsSkippedNoGps: skippedNoGps,
        upsertedRows,
        durationMs,
        method,
        incrementalOnly: options.incrementalOnly === true,
    });

    return {
        eventsScanned: events.length,
        eventsCorroborated: corroborated,
        eventsSkippedNoGps: skippedNoGps,
        upsertedRows,
        durationMs,
    };
}
