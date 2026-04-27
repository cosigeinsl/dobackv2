// Tipos para el módulo Panel & KPIs (backend, sin depender del frontend)

export interface KPIData {
    vehiclesActive: number;
    km: number;
    // v15 FINDING-V15-MATHRANDOM: time* son `null` mientras la lógica de geocerca operativa
    // no esté implementada. Antes eran Math.random() servido al frontend como si fuera real.
    timeInYard: number | null;
    timeOutYard: number | null;
    timeInWorkshop: number | null;
    speeding: {
        count: number;
        topVehicles: Array<{
            vehicleId: string;
            vehicleName: string;
            count: number;
        }>;
    };
    incidentsBySeverity: {
        LOW: number;
        MEDIUM: number;
        HIGH: number;
        CRITICAL: number;
    };
    geofence: {
        entries: number;
        exits: number;
        violations: number;
    };
}

export interface HeatmapData {
    type: 'speeding' | 'critical' | 'violations';
    points: Array<{
        lat: number;
        lng: number;
        intensity: number;
        timestamp: string;
        vehicleId: string;
        eventType?: string;
    }>;
}

export interface Alert {
    id: string;
    timestamp: string;
    type: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    vehicleId: string;
    vehicleName: string;
    message: string;
    location?: {
        lat: number;
        lng: number;
    };
    metadata?: unknown;
}

export interface RealtimeEvent {
    id: string;
    timestamp: string;
    type: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    vehicleId: string;
    vehicleName: string;
    location: {
        lat: number;
        lng: number;
    };
    data: unknown;
}

export interface VehicleStats {
    vehicleId: string;
    vehicleName: string;
    totalKm: number;
    totalTime: number;
    avgSpeed: number;
    maxSpeed: number;
    incidentsCount: number;
    lastUpdate: string;
}

export interface TimeStats {
    inYard: number;
    outYard: number;
    inWorkshop: number;
    total: number;
}

export interface SpeedStats {
    totalViolations: number;
    avgViolationSpeed: number;
    maxViolationSpeed: number;
    topViolationZones: Array<{
        lat: number;
        lng: number;
        count: number;
        avgSpeed: number;
    }>;
}

export interface GeofenceStats {
    totalEntries: number;
    totalExits: number;
    totalViolations: number;
    mostActiveGeofences: Array<{
        geofenceId: string;
        geofenceName: string;
        entries: number;
        exits: number;
        violations: number;
    }>;
}
