export const PDFV2_GEOCODING_FALLBACK = 'Ubicación no disponible';

export type PdfV2EventCategory = 'stability' | 'speed' | 'geofence';

export interface PdfV2EventDTO {
    id: string;
    sessionId: string;
    category: PdfV2EventCategory;
    type: string;
    severity: 'grave' | 'moderada' | 'leve' | 'info';
    timestamp: string;
    location: {
        lat: number | null;
        lng: number | null;
        address: string;
    };
    metrics?: {
        speedKmh?: number | null;
        stabilityIndex?: number | null;
        rpm?: number | null;
        speedLimitKmh?: number | null;
        excessKmh?: number | null;
    };
}

export interface PdfV2RotativoEvidence {
    source: 'rotativo_measurement' | 'operational_key' | 'none';
    secondsOn: number;
    totalSeconds: number;
    note?: string;
}

export interface PdfV2SessionMetricsDTO {
    distanceKm: number;
    distanceSource: 'official' | 'gps_haversine' | 'none';
    distanceNote?: string;
    durationSeconds: number;
    avgSpeedKmh: number;
    maxSpeedKmh: number;
    rotativo: PdfV2RotativoEvidence;
    totalEvents: number;
    totalStabilityEvents: number;
    totalSpeedEvents: number;
    totalGeofenceEvents: number;
}

export interface PdfV2SessionReportDTO {
    sessionId: string;
    vehicleId: string;
    vehicleLabel: string;
    startedAt: string;
    endedAt: string | null;
    metrics: PdfV2SessionMetricsDTO;
    events: PdfV2EventDTO[];
}

export interface PdfV2ComparatorReportDTO {
    sessionA: PdfV2SessionReportDTO;
    sessionB: PdfV2SessionReportDTO;
}
