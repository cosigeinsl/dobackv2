import { PdfV2EventDTO } from '../types/pdfV2ReportDto';
import { normalizeAddress } from './geocodingNormalizer';

export function normalizeStabilityEvents(events: Record<string, unknown>[]): PdfV2EventDTO[] {
    return events.map((event) => {
        const details = event.details as Record<string, unknown> | null | undefined;
        const can = details?.can as Record<string, unknown> | null | undefined;
        return {
            id: String(event.id),
            sessionId: String(event.session_id),
            category: 'stability',
            type: String(event.type || 'stability_event'),
            severity: normalizeSeverity(event.severity),
            timestamp: new Date(event.timestamp as string).toISOString(),
            location: {
                lat: (event.lat as number) ?? null,
                lng: (event.lon as number) ?? null,
                address: normalizeAddress(details?.address as string | undefined)
            },
            metrics: {
                speedKmh: toNullableNumber(event.speed),
                stabilityIndex: toNullableNumber(details?.si),
                rpm: toNullableNumber(can?.engineRPM)
            }
        };
    });
}

export function normalizeSpeedEvents(events: Record<string, unknown>[]): PdfV2EventDTO[] {
    return events.map((event) => {
        const data = event.data as Record<string, unknown> | null | undefined;
        return {
            id: String(event.id),
            sessionId: String(event.sessionId),
            category: 'speed',
            type: String(event.violationType || 'speed_violation'),
            severity: normalizeSeverity(event.violationType),
            timestamp: new Date(event.timestamp as string).toISOString(),
            location: {
                lat: (event.lat as number) ?? null,
                lng: (event.lon as number) ?? null,
                address: normalizeAddress(data?.address as string | undefined)
            },
            metrics: {
                speedKmh: toNullableNumber(event.speed),
                speedLimitKmh: toNullableNumber(event.speedLimit),
                excessKmh: toNullableNumber(event.excess)
            }
        };
    });
}

export function normalizeGeofenceEvents(events: Record<string, unknown>[]): PdfV2EventDTO[] {
    return events.map((event) => {
        const data = event.data as Record<string, unknown> | null | undefined;
        return {
            id: String(event.id),
            sessionId: String(event.sessionId),
            category: 'geofence',
            type: String(event.type || 'geofence_event'),
            severity: 'info',
            timestamp: new Date(event.timestamp as string).toISOString(),
            location: {
                lat: (event.latitude as number) ?? null,
                lng: (event.longitude as number) ?? null,
                address: normalizeAddress(data?.address as string | undefined)
            },
            metrics: {
                speedKmh: toNullableNumber(event.speed)
            }
        };
    });
}

function normalizeSeverity(raw: unknown): 'grave' | 'moderada' | 'leve' | 'info' {
    const normalized = String(raw || '').toUpperCase();
    if (normalized.includes('GRAVE') || normalized.includes('CRITICAL') || normalized.includes('HIGH')) return 'grave';
    if (normalized.includes('MODER')) return 'moderada';
    if (normalized.includes('LEVE') || normalized.includes('LOW')) return 'leve';
    return 'info';
}

function toNullableNumber(value: unknown): number | null {
    if (typeof value !== 'number' || Number.isNaN(value)) return null;
    return Number.isFinite(value) ? value : null;
}
