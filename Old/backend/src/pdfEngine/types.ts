/**
 * PDF Engine — Interfaces y tipos compartidos
 */

// ────────────────────────────────────────
// Primitivas de estilo
// ────────────────────────────────────────

export type RGB = [number, number, number];

export interface FontStyle {
    family: string;
    style: 'normal' | 'bold' | 'italic' | 'bolditalic';
    size: number;
    color: RGB;
}

export interface BoxStyle {
    backgroundColor?: RGB;
    borderColor?: RGB;
    borderWidth?: number;
    borderRadius?: number;
    padding?: number;
}

// ────────────────────────────────────────
// Layout
// ────────────────────────────────────────

export interface PageMargins {
    top: number;
    bottom: number;
    left: number;
    right: number;
}

export interface LayoutConfig {
    pageSize: 'A4' | 'letter';
    orientation: 'portrait' | 'landscape';
    margins: PageMargins;
    headerHeight: number;
    footerHeight: number;
}

export const DEFAULT_LAYOUT: LayoutConfig = {
    pageSize: 'A4',
    orientation: 'portrait',
    margins: { top: 20, bottom: 15, left: 15, right: 15 },
    headerHeight: 12,
    footerHeight: 10,
};

/** A4 dimensions in points (72 dpi) */
export const A4 = {
    width: 595.28,
    height: 841.89,
    /** Usable width inside default margins (in points) */
    contentWidth(margins: PageMargins): number {
        return this.width - margins.left - margins.right;
    },
};

// ────────────────────────────────────────
// Report metadata
// ────────────────────────────────────────

export interface ReportMetadata {
    title: string;
    subtitle?: string;
    reportId: string;
    generatedAt: Date;
    organizationName: string;
    organizationId: string;
    /** e.g. "StabilSafe V3 — DobackSoft" */
    systemVersion: string;
}

// ────────────────────────────────────────
// Evento unificado (fuente única de verdad para todos los informes)
// ────────────────────────────────────────

export type EventCategory = 'stability' | 'speed' | 'geofence';
export type Severity = 'GRAVE' | 'MODERADA' | 'LEVE';

export interface UnifiedEvent {
    timestamp: Date;
    category: EventCategory;
    /** Tipo detallado: INCLINACION_LATERAL_EXCESIVA, CURVA_ALTA_VELOCIDAD, etc. */
    type: string;
    severity: Severity;
    /** Stability Index (0-1). Solo para stability events. */
    si?: number;
    lat: number;
    lon: number;
    /** Dirección geocodificada o "Ubicación no disponible" */
    location: string;
    /** Datos extra dependientes del tipo */
    details: StabilityEventDetails | SpeedViolationDetails | GeofenceEventDetails;
}

export interface StabilityEventDetails {
    kind: 'stability';
    turnDirection?: 'LEFT' | 'RIGHT' | 'UNDEFINED';
    rollDeg?: number;
    pitchDeg?: number;
    speed?: number;
}

export interface SpeedViolationDetails {
    kind: 'speed';
    actualSpeed: number;
    speedLimit: number;
    excess: number;
    roadType?: string;
    rotativoOn?: boolean;
}

export interface GeofenceEventDetails {
    kind: 'geofence';
    action: 'ENTER' | 'EXIT';
    geofenceName: string;
}

// ────────────────────────────────────────
// Session metrics (fuente única)
// ────────────────────────────────────────

export interface SessionMetrics {
    sessionId: string;
    vehicleId: string;
    vehicleName: string;
    conductorName?: string;
    startTime: Date;
    endTime: Date | null;

    totalDistanceKm: number;
    totalDurationSeconds: number;
    avgSpeedKmh: number;
    maxSpeedKmh: number;

    rotativoTimeSeconds: number;
    rotativoPercentage: number;

    /** Breakdown por clave operativa */
    operationalSegments: OperationalSegment[];

    /** Conteos de eventos */
    stabilityEventCount: number;
    speedViolationCount: number;
    geofenceEventCount: number;
    totalEventCount: number;

    /** Breakdown por severidad */
    eventsBySeverity: { grave: number; moderada: number; leve: number };
}

export interface OperationalSegment {
    clave: number;
    name: string;
    durationSeconds: number;
    percentage: number;
}

// ────────────────────────────────────────
// GPS points
// ────────────────────────────────────────

export interface GPSPoint {
    lat: number;
    lon: number;
    timestamp?: Date;
    speedKmh?: number;
}

// ────────────────────────────────────────
// Chart data
// ────────────────────────────────────────

export interface ChartImageResult {
    buffer: Buffer;
    width: number;
    height: number;
}

// ────────────────────────────────────────
// Table data
// ────────────────────────────────────────

export interface TableConfig {
    title?: string;
    headers: string[];
    /** Column widths as fractions (should sum to ~1.0) */
    columnWidths: number[];
    rows: string[][];
    /** Highlight specific rows (0-indexed) */
    highlightRows?: number[];
    footnote?: string;
}

// ────────────────────────────────────────
// Map config
// ────────────────────────────────────────

export interface RouteMapConfig {
    gpsPoints: GPSPoint[];
    events?: Array<{ lat: number; lon: number; severity: Severity; type?: string }>;
    width?: number;
    height?: number;
    showStartEndMarkers?: boolean;
}

export interface DualRouteMapConfig {
    routeA: { points: GPSPoint[]; label: string };
    routeB: { points: GPSPoint[]; label: string };
    events?: Array<{ lat: number; lon: number; session: 'A' | 'B'; severity: Severity }>;
    width?: number;
    height?: number;
}

// ────────────────────────────────────────
// Report configs
// ────────────────────────────────────────

export interface SessionReportConfig {
    sessionId: string;
    organizationId: string;
    options?: {
        includeMetrics?: boolean;
        includeMap?: boolean;
        includeCharts?: boolean;
        includeStabilityEvents?: boolean;
        includeSpeedViolations?: boolean;
        includeGeofenceEvents?: boolean;
        includeOperational?: boolean;
        includeRecommendations?: boolean;
    };
}

export interface ComparatorReportConfig {
    sessionIdA: string;
    sessionIdB: string;
    organizationId: string;
    options?: {
        includeMetrics?: boolean;
        includeDualMap?: boolean;
        includeCharts?: boolean;
        includeStabilityEvents?: boolean;
        includeSpeedViolations?: boolean;
        includeGeofenceEvents?: boolean;
        includeOperational?: boolean;
        includeRecommendations?: boolean;
    };
}

export interface DashboardReportConfig {
    organizationId: string;
    dateRange: { start: Date; end: Date };
    vehicleIds?: string[];
    options?: {
        includeKPIs?: boolean;
        includeCharts?: boolean;
        includeMap?: boolean;
        includeEvents?: boolean;
        includeOperational?: boolean;
        includeRecommendations?: boolean;
    };
}

export interface SpeedAnalysisReportConfig {
    organizationId: string;
    dateRange: { start: Date; end: Date };
    vehicleIds?: string[];
    options?: {
        includeCharts?: boolean;
        includeMap?: boolean;
        includeDetails?: boolean;
        includeRecommendations?: boolean;
    };
}

export interface BlackSpotsReportConfig {
    organizationId: string;
    dateRange: { start: Date; end: Date };
    vehicleIds?: string[];
    /** Minimum event count to qualify as a blackspot */
    minEventCount?: number;
    options?: {
        includeMap?: boolean;
        includeDetails?: boolean;
        includeRecommendations?: boolean;
    };
}

export interface KPIsReportConfig {
    organizationId: string;
    dateRange: { start: Date; end: Date };
    vehicleIds?: string[];
    options?: {
        includeCharts?: boolean;
        includeVehicleRanking?: boolean;
        includeRecommendations?: boolean;
    };
}

export interface EventsReportConfig {
    organizationId: string;
    dateRange: { start: Date; end: Date };
    vehicleIds?: string[];
    /** Filter by event category */
    category?: EventCategory;
    /** Filter by severity */
    severity?: Severity;
    options?: {
        includeCharts?: boolean;
        includeMap?: boolean;
        includeDetails?: boolean;
        includeRecommendations?: boolean;
    };
}

// ────────────────────────────────────────
// Aggregated data for multi-session reports
// ────────────────────────────────────────

export interface VehicleSummary {
    vehicleId: string;
    vehicleName: string;
    sessionCount: number;
    totalDistanceKm: number;
    totalDurationSeconds: number;
    avgSpeedKmh: number;
    maxSpeedKmh: number;
    stabilityEventCount: number;
    speedViolationCount: number;
    geofenceEventCount: number;
    graveEventCount: number;
    rotativoPercentage: number;
}

export interface BlackSpot {
    lat: number;
    lon: number;
    location: string;
    eventCount: number;
    graveCount: number;
    moderadaCount: number;
    leveCount: number;
    eventTypes: string[];
    vehicleNames: string[];
}

export interface DashboardData {
    totalSessions: number;
    totalDistanceKm: number;
    totalDurationSeconds: number;
    avgSpeedKmh: number;
    maxSpeedKmh: number;
    totalStabilityEvents: number;
    totalSpeedViolations: number;
    totalGeofenceEvents: number;
    eventsBySeverity: { grave: number; moderada: number; leve: number };
    eventsByType: Array<{ type: string; count: number }>;
    eventsByDay: Array<{ date: string; count: number }>;
    vehicleSummaries: VehicleSummary[];
    /** All events (limited) for map/table */
    recentEvents: UnifiedEvent[];
    /** All speed violations (limited) */
    recentSpeedViolations: UnifiedEvent[];
    /** GPS points from all sessions (downsampled) for heatmap */
    allGpsPoints: GPSPoint[];
    rotativoPercentage: number;
    parkTimePercentage: number;
}

// ────────────────────────────────────────
// Comparison data
// ────────────────────────────────────────

export interface MetricComparison {
    metric: string;
    valueA: string;
    valueB: string;
    difference: string;
    percentageChange?: number;
    /** 'better' if A improved over B, 'worse' if degraded, 'neutral' if similar */
    trend: 'better' | 'worse' | 'neutral';
}
