import type { Organization } from './domain';

export type VehicleType = 'car' | 'truck' | 'van' | 'bus' | 'motorcycle' | 'other' | 'BOMBA_ESCALERA' | 'NODRIZA' | 'AUTOESCALA' | 'BOMBA_URBANA' | 'UNIDAD_RESCATE';
export type VehicleStatus = 'ACTIVE' | 'MAINTENANCE' | 'INACTIVE' | 'REPAIR';

export interface Vehicle {
  id: string;
  name: string;
  plate: string;
  /** Alias legacy en algunas respuestas API */
  plateNumber?: string;
  licensePlate?: string;
  model: string;
  brand: string;
  type: VehicleType;
  status: string;
  organization?: Organization;
  organizationId?: string;
  year?: number;
}

export interface VehicleStats {
  totalSessions: number;
  sessionsWithEvents: number;
  totalDistance: number;
  totalDuration: number;
  averageSpeed: number;
  lastMaintenance: string | null;
  nextMaintenance: string | null;
  activeAlarms: number;
  waterPressure: number;
  foamConcentration: number;
  /** Compatibilidad snake_case API */
  total_sessions?: number;
  total_distance?: number;
  total_duration?: number;
  sessions_with_events?: number;
  last_critical_event?: string | null;
}

export interface VehicleWithStats extends Vehicle {
  stats: VehicleStats;
  stabilitySessions?: unknown[];
  canGpsSessions?: unknown[];
  events?: unknown[];
  alarms?: unknown[];
  maintenanceRequests?: unknown[];
}

export interface VehicleLocation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  lastUpdate: string;
  plate?: string;
  status?: string;
} 