/**
 * Command Center — shared TypeScript interfaces and constants
 *
 * All types used by the WebSocket layer, REST controller, services, and
 * frontend (via a shared package or copy) live here.
 *
 * @version 1.0.0
 */

// ---------------------------------------------------------------------------
// Vehicle & Fleet
// ---------------------------------------------------------------------------

/** Real-time vehicle position emitted by the GPS pipeline */
export interface VehiclePosition {
    vehicleId: string;
    organizationId: string;
    vehicleName?: string;
    latitude: number;
    longitude: number;
    altitude: number;
    heading: number;
    speed: number;
    satellites: number;
    accuracy: number;
    timestamp: string;
    receivedAt: string;
    status: VehicleStatus;
    metadata?: Record<string, unknown>;
}

export type VehicleStatus = 'moving' | 'idle' | 'stopped' | 'alert' | 'offline';

/** Fleet-level aggregated overview — REST endpoint response */
export interface FleetOverview {
    totalVehicles: number;
    activeVehicles: number;
    movingVehicles: number;
    idleVehicles: number;
    alertCount: {
        critical: number;
        high: number;
        medium: number;
        low: number;
    };
    avgStability: number;
    lastUpdated: Date;
}

/** Full vehicle detail — REST endpoint response */
export interface VehicleDetail {
    vehicleId: string;
    name: string;
    identifier: string;
    position: VehiclePosition | null;
    telemetry: {
        speed: number;
        rpm?: number;
        fuel?: number;
        temperature?: number;
        odometer?: number;
    } | null;
    stability: {
        ltr: number;
        ssf: number;
        drs: number;
        rsc: number;
        rollAngle: number;
        pitchAngle: number;
        yawAngle: number;
    } | null;
    activeAlerts: number;
    lastSession?: {
        id: string;
        startTime: Date;
        endTime?: Date;
    };
}

/** Historical route summary for a completed session */
export interface RouteSummary {
    sessionId: string;
    vehicleId: string;
    vehicleName: string;
    startTime: Date;
    endTime: Date;
    distance: number;
    duration: number;
    avgSpeed: number;
    maxSpeed: number;
    eventCount: number;
}

// ---------------------------------------------------------------------------
// WebSocket protocol
// ---------------------------------------------------------------------------

/** Connected Command Center WebSocket client descriptor */
export interface CommandCenterClient {
    id: string;
    /** Raw WebSocket instance typed as unknown to avoid pulling in the `ws` dep here */
    ws: unknown;
    organizationId: string;
    userId: string;
    authType: 'jwt' | 'apikey';
    subscriptions: Set<string>;
    isAlive: boolean;
    connectedAt: Date;
    /** T5-04: per-client unsubscribers so disconnects release their own listeners (no leak). */
    unsubscribers?: Array<() => void>;
}

/** All message types used over the Command Center WebSocket */
export type CCMessageType =
    | 'SUBSCRIBE'
    | 'UNSUBSCRIBE'
    | 'PING'
    | 'PONG'
    | 'POSITION_UPDATE'
    | 'POSITION_BATCH'
    | 'ALERT'
    | 'ALERT_ACKNOWLEDGED'
    | 'STABILITY_UPDATE'
    | 'EVENT'
    | 'ANOMALY'
    | 'VEHICLE_STATE_CHANGE'
    | 'CONNECTION_ESTABLISHED'
    | 'TRAINING_SESSION_STATE'
    | 'TRAINING_UPDATE'
    | 'ERROR';

/** Generic envelope for all WebSocket messages */
export interface CCWebSocketMessage {
    type: CCMessageType;
    data?: unknown;
    channel?: string;
    /** Unix ms timestamp for client-side ordering */
    timestamp: number;
}

// ---------------------------------------------------------------------------
// Anomaly detection
// ---------------------------------------------------------------------------

/** Detected anomaly pattern from the analytics engine */
export interface AnomalyPattern {
    id: string;
    type:
        | 'temporal_cluster'
        | 'spatial_cluster'
        | 'behavioral_drift'
        | 'fleet_anomaly';
    severity: 'critical' | 'high' | 'medium' | 'low';
    organizationId: string;
    vehicleIds: string[];
    eventType?: string;
    location?: {
        lat: number;
        lng: number;
        radius: number;
    };
    description: string;
    detectedAt: Date;
    metadata?: Record<string, unknown>;
}

// ---------------------------------------------------------------------------
// Subscription channels
// ---------------------------------------------------------------------------

/** Channels a client can subscribe to via the WebSocket SUBSCRIBE message */
export type CCSubscriptionChannel =
    | 'fleet:positions'
    | 'fleet:alerts'
    | 'fleet:stability'
    | `vehicle:${string}:telemetry`
    | `vehicle:${string}:events`
    | 'anomalies'
    | `training:${string}:live`; // Training live: sessionId:live

// ---------------------------------------------------------------------------
// Redis channel helpers
// ---------------------------------------------------------------------------

/**
 * Org-scoped Redis pub/sub channel names.
 * Always include orgId so messages are never cross-tenant.
 */
export const CC_REDIS_CHANNELS = {
    positions: (orgId: string) => `cc:org:${orgId}:positions`,
    alerts: (orgId: string) => `cc:org:${orgId}:alerts`,
    stability: (orgId: string) => `cc:org:${orgId}:stability`,
    eventsRaw: (orgId: string) => `cc:org:${orgId}:events:raw`,
    anomalies: (orgId: string) => `cc:org:${orgId}:anomalies`,
    vehicleState: (orgId: string) => `cc:org:${orgId}:vehicle-state`,
    trainingLive: (orgId: string, sessionId: string) => `cc:org:${orgId}:training:${sessionId}:live`
} as const;

/**
 * Org / vehicle scoped Redis cache keys for snapshot data.
 */
export const CC_REDIS_KEYS = {
    fleetSnapshot: (orgId: string) => `cc:fleet:${orgId}:snapshot`,
    vehiclePosition: (vehicleId: string) => `cc:vehicle:${vehicleId}:position`,
    recentEvents: (orgId: string) => `cc:org:${orgId}:events:recent`,
    alertCount: (orgId: string) => `cc:org:${orgId}:alert:count`
} as const;

// ---------------------------------------------------------------------------
// Vehicle WebSocket (RPi → Backend)
// ---------------------------------------------------------------------------

/** Tipos de mensajes que el vehículo envía al backend */
export type VehicleTelemetryType = 'GPS' | 'STABILITY' | 'ROTATIVO' | 'CAN' | 'STATUS' | 'HEARTBEAT';

/** Paquete de GPS enviado por el vehículo */
export interface VehicleGPSPacket {
    lat: number;
    lon: number;
    alt: number;
    speed: number;
    heading: number;
    hdop: number;
    satellites: number;
    fix: number;
}

/** Paquete de estabilidad enviado por el vehículo */
export interface VehicleStabilityPacket {
    ax: number;
    ay: number;
    az: number;
    gx: number;
    gy: number;
    gz: number;
    roll: number;
    pitch: number;
    yaw: number;
    si: number;
    accmag: number;
}

/** Paquete de estado rotativo enviado por el vehículo */
export interface VehicleRotativoPacket {
    status: 0 | 1;
}

/** Mensaje completo de telemetría del vehículo */
export interface VehicleTelemetryMessage {
    type: VehicleTelemetryType;
    timestamp: string; // ISO 8601
    data: VehicleGPSPacket | VehicleStabilityPacket | VehicleRotativoPacket | Record<string, unknown>;
}

/** Mensaje de comando del backend al vehículo */
export type VehicleCommandType = 'DIAGNOSTIC' | 'CONFIG_UPDATE' | 'REBOOT' | 'PING' | 'PONG' | 'ACK';

export interface VehicleCommandMessage {
    type: VehicleCommandType;
    data?: Record<string, unknown>;
    timestamp?: number;
}

/** Cliente conectado al WebSocket de vehículo */
export interface VehicleWSClient {
    id: string;
    ws: unknown;
    vehicleId: string;
    organizationId: string;
    deviceIdentifier: string;
    isAlive: boolean;
    connectedAt: Date;
}
