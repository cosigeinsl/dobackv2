import { TrainingUser } from '@prisma/client';

export interface ResolvedIdentity {
    user: TrainingUser;
    method: 'RFID_UID' | 'WEBFLEET_DRIVER';
    webfleetDriverId?: string;
}

export interface DriverIdentityResolver {
    /**
     * Resolve a driver's identity by vehicle.
     * Returns null if no active driver found for this vehicle in this org.
     */
    resolveByVehicle(vehicleId: string, organizationId: string): Promise<ResolvedIdentity | null>;
}
