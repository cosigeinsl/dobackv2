import { prisma } from '../../../lib/prisma';
import { logger } from '../../../utils/logger';
import { PdfV2EventDTO, PdfV2SessionReportDTO } from '../types/pdfV2ReportDto';
import { normalizeGeofenceEvents, normalizeSpeedEvents, normalizeStabilityEvents } from '../normalizers/eventsNormalizer';
import { normalizeRotativoEvidence } from '../normalizers/rotativoNormalizer';
import haversine from 'haversine-distance';

const GPS_OUTLIER_METERS = 5000;

export interface SessionCollectorResult {
    report: PdfV2SessionReportDTO;
    gpsRoute: Array<{ lat: number; lng: number }>;
}

export async function collectSessionReport(sessionId: string, orgId: string): Promise<SessionCollectorResult> {
    const session = await prisma.session.findFirst({
        where: { id: sessionId, organizationId: orgId },
        include: { Vehicle: true }
    });

    if (!session) {
        throw new Error('Sesión no encontrada para la organización');
    }

    const [gps, stability, speed, geofence, rotativoMeasurements, operationalKeys] = await Promise.all([
        prisma.gpsMeasurement.findMany({ where: { sessionId }, orderBy: { timestamp: 'asc' }, select: { latitude: true, longitude: true, speed: true } }),
        prisma.stability_events.findMany({ where: { session_id: sessionId }, orderBy: { timestamp: 'asc' } }),
        prisma.speedViolation.findMany({ where: { sessionId }, orderBy: { timestamp: 'asc' } }),
        prisma.geofenceEvent.findMany({ where: { sessionId }, orderBy: { timestamp: 'asc' } }),
        prisma.rotativoMeasurement.findMany({ where: { sessionId }, orderBy: { timestamp: 'asc' }, select: { state: true } }),
        prisma.operationalKey.findMany({ where: { sessionId }, orderBy: { startTime: 'asc' }, select: { rotativoState: true, keyTypeName: true, startTime: true, endTime: true, duration: true } })
    ]);

    const durationSeconds = session.endTime
        ? Math.max(1, Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000))
        : 1;

    const distanceMetersFromGps = gps.reduce((sum, point, idx) => {
        if (idx === 0) return sum;
        const prev = gps[idx - 1];
        const segment = haversine(
            { lat: prev.latitude, lon: prev.longitude },
            { lat: point.latitude, lon: point.longitude }
        );

        if (!Number.isFinite(segment) || segment <= 0) return sum;
        if (segment > GPS_OUTLIER_METERS) return sum;
        return sum + segment;
    }, 0);

    const officialDistanceMeters =
        typeof session.matcheddistance === 'number' && Number.isFinite(session.matcheddistance) && session.matcheddistance > 0
            ? session.matcheddistance
            : null;

    const distanceMeters = officialDistanceMeters ?? distanceMetersFromGps;
    const distanceSource: 'official' | 'gps_haversine' | 'none' = officialDistanceMeters
        ? 'official'
        : (distanceMetersFromGps > 0 ? 'gps_haversine' : 'none');
    const distanceNote = distanceSource === 'official'
        ? 'Distancia oficial de sesión (Session.matcheddistance).'
        : (distanceSource === 'gps_haversine'
            ? 'Distancia estimada por GPS (haversine con filtro de outliers).'
            : 'No hay datos suficientes para calcular distancia.');
    const distanceKm = Number((distanceMeters / 1000).toFixed(2));

    const avgSpeed = gps.length > 0 ? gps.reduce((sum, point) => sum + (point.speed || 0), 0) / gps.length : 0;
    const maxSpeed = gps.length > 0 ? Math.max(...gps.map((point) => point.speed || 0)) : 0;

    const stabilityEvents = normalizeStabilityEvents(stability);
    const speedEvents = normalizeSpeedEvents(speed);
    const geofenceEvents = normalizeGeofenceEvents(geofence);

    const rotativo = normalizeRotativoEvidence({
        measurements: rotativoMeasurements,
        operationalKeys,
        totalSeconds: durationSeconds
    });

    if (rotativo.source !== 'none' && rotativo.secondsOn === 0) {
        logger.warn('Rotativo evidence encontrada con 0s; revisar datos', { sessionId, source: rotativo.source });
    }

    const events: PdfV2EventDTO[] = [...stabilityEvents, ...speedEvents, ...geofenceEvents].sort((a, b) =>
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    return {
        report: {
            sessionId: session.id,
            vehicleId: session.vehicleId,
            vehicleLabel: session.Vehicle?.licensePlate || session.Vehicle?.name || session.vehicleId,
            startedAt: session.startTime.toISOString(),
            endedAt: session.endTime ? session.endTime.toISOString() : null,
            metrics: {
                distanceKm,
                distanceSource,
                distanceNote,
                durationSeconds,
                avgSpeedKmh: Number(avgSpeed.toFixed(2)),
                maxSpeedKmh: Number(maxSpeed.toFixed(2)),
                rotativo,
                totalEvents: events.length,
                totalStabilityEvents: stabilityEvents.length,
                totalSpeedEvents: speedEvents.length,
                totalGeofenceEvents: geofenceEvents.length
            },
            events
        },
        gpsRoute: gps.map((p) => ({ lat: p.latitude, lng: p.longitude }))
    };
}
