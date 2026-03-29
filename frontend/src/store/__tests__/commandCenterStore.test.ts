import { describe, it, expect, beforeEach } from 'vitest';
import { useCommandCenterStore } from '../commandCenterStore';
import type { VehiclePosition, FleetOverview } from '../../types/commandCenter';

function buildPosition(overrides?: Partial<VehiclePosition>): VehiclePosition {
    return {
        vehicleId: 'v-1',
        organizationId: 'org-1',
        vehicleName: 'Test Vehicle',
        latitude: 40.4168,
        longitude: -3.7038,
        altitude: 650,
        heading: 180,
        speed: 45,
        satellites: 8,
        accuracy: 2.5,
        timestamp: new Date().toISOString(),
        receivedAt: new Date().toISOString(),
        status: 'moving',
        ...overrides,
    };
}

function buildOverview(overrides?: Partial<FleetOverview>): FleetOverview {
    return {
        totalVehicles: 10,
        activeVehicles: 8,
        movingVehicles: 5,
        idleVehicles: 3,
        alertCount: { critical: 0, high: 1, medium: 2, low: 0 },
        avgStability: 0.85,
        lastUpdated: new Date().toISOString(),
        ...overrides,
    };
}

describe('commandCenterStore', () => {
    beforeEach(() => {
        // Reset store to initial state
        useCommandCenterStore.setState({
            positions: new Map(),
            fleetOverview: null,
            connected: false,
            selectedVehicleId: null,
        });
    });

    describe('initial state', () => {
        it('starts with empty positions map', () => {
            const { positions } = useCommandCenterStore.getState();
            expect(positions.size).toBe(0);
        });

        it('starts with connected=false', () => {
            expect(useCommandCenterStore.getState().connected).toBe(false);
        });

        it('starts with selectedVehicleId=null', () => {
            expect(useCommandCenterStore.getState().selectedVehicleId).toBeNull();
        });

        it('starts with fleetOverview=null', () => {
            expect(useCommandCenterStore.getState().fleetOverview).toBeNull();
        });
    });

    describe('updatePosition', () => {
        it('adds a new position to the map', () => {
            const pos = buildPosition({ vehicleId: 'v-1' });
            useCommandCenterStore.getState().updatePosition(pos);

            const { positions } = useCommandCenterStore.getState();
            expect(positions.size).toBe(1);
            expect(positions.get('v-1')).toEqual(pos);
        });

        it('updates an existing position for the same vehicleId', () => {
            const pos1 = buildPosition({ vehicleId: 'v-1', speed: 40 });
            const pos2 = buildPosition({ vehicleId: 'v-1', speed: 60 });

            useCommandCenterStore.getState().updatePosition(pos1);
            useCommandCenterStore.getState().updatePosition(pos2);

            const { positions } = useCommandCenterStore.getState();
            expect(positions.size).toBe(1);
            expect(positions.get('v-1')!.speed).toBe(60);
        });

        it('does not modify other positions', () => {
            const pos1 = buildPosition({ vehicleId: 'v-1' });
            const pos2 = buildPosition({ vehicleId: 'v-2' });

            useCommandCenterStore.getState().updatePosition(pos1);
            useCommandCenterStore.getState().updatePosition(pos2);

            const { positions } = useCommandCenterStore.getState();
            expect(positions.size).toBe(2);
            expect(positions.has('v-1')).toBe(true);
            expect(positions.has('v-2')).toBe(true);
        });
    });

    describe('updatePositionBatch', () => {
        it('adds multiple positions at once', () => {
            const batch = [
                buildPosition({ vehicleId: 'v-1' }),
                buildPosition({ vehicleId: 'v-2' }),
                buildPosition({ vehicleId: 'v-3' }),
            ];
            useCommandCenterStore.getState().updatePositionBatch(batch);

            expect(useCommandCenterStore.getState().positions.size).toBe(3);
        });

        it('updates existing entries in batch', () => {
            const initial = buildPosition({ vehicleId: 'v-1', speed: 10 });
            useCommandCenterStore.getState().updatePosition(initial);

            const batch = [
                buildPosition({ vehicleId: 'v-1', speed: 80 }),
                buildPosition({ vehicleId: 'v-2', speed: 50 }),
            ];
            useCommandCenterStore.getState().updatePositionBatch(batch);

            const { positions } = useCommandCenterStore.getState();
            expect(positions.size).toBe(2);
            expect(positions.get('v-1')!.speed).toBe(80);
        });
    });

    describe('setFleetOverview', () => {
        it('sets fleet overview data', () => {
            const overview = buildOverview();
            useCommandCenterStore.getState().setFleetOverview(overview);

            expect(useCommandCenterStore.getState().fleetOverview).toEqual(overview);
        });
    });

    describe('setConnected', () => {
        it('toggles connected state to true', () => {
            useCommandCenterStore.getState().setConnected(true);
            expect(useCommandCenterStore.getState().connected).toBe(true);
        });

        it('toggles connected state to false', () => {
            useCommandCenterStore.getState().setConnected(true);
            useCommandCenterStore.getState().setConnected(false);
            expect(useCommandCenterStore.getState().connected).toBe(false);
        });
    });

    describe('selectVehicle', () => {
        it('sets selectedVehicleId', () => {
            useCommandCenterStore.getState().selectVehicle('v-1');
            expect(useCommandCenterStore.getState().selectedVehicleId).toBe('v-1');
        });

        it('clears selection with null', () => {
            useCommandCenterStore.getState().selectVehicle('v-1');
            useCommandCenterStore.getState().selectVehicle(null);
            expect(useCommandCenterStore.getState().selectedVehicleId).toBeNull();
        });
    });

    describe('clearPositions', () => {
        it('resets positions map and fleetOverview', () => {
            useCommandCenterStore.getState().updatePosition(buildPosition());
            useCommandCenterStore.getState().setFleetOverview(buildOverview());

            useCommandCenterStore.getState().clearPositions();

            const state = useCommandCenterStore.getState();
            expect(state.positions.size).toBe(0);
            expect(state.fleetOverview).toBeNull();
        });

        it('does not affect connected or selectedVehicleId', () => {
            useCommandCenterStore.getState().setConnected(true);
            useCommandCenterStore.getState().selectVehicle('v-1');

            useCommandCenterStore.getState().clearPositions();

            const state = useCommandCenterStore.getState();
            expect(state.connected).toBe(true);
            expect(state.selectedVehicleId).toBe('v-1');
        });
    });
});
