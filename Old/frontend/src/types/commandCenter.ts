/**
 * Command Center — frontend TypeScript types
 *
 * Mirror of backend/src/types/commandCenter.ts for the subset needed by the UI.
 */

export type VehicleStatus = 'moving' | 'idle' | 'stopped' | 'alert' | 'offline';

/** Real-time vehicle position received via WebSocket */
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

/** Fleet-level aggregated overview from REST endpoint */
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
    lastUpdated: string;
}

/** WebSocket message types the frontend handles */
export type CCMessageType =
    | 'SUBSCRIBE'
    | 'UNSUBSCRIBE'
    | 'PING'
    | 'PONG'
    | 'POSITION_UPDATE'
    | 'POSITION_BATCH'
    | 'ALERT'
    | 'CONNECTION_ESTABLISHED'
    | 'ERROR';

/** Generic WebSocket message envelope */
export interface CCWebSocketMessage {
    type: CCMessageType;
    data?: unknown;
    channel?: string;
    timestamp: number;
}
