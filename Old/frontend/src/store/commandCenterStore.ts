import { create } from 'zustand';
import type { FleetOverview, VehiclePosition } from '../types/commandCenter';

interface CommandCenterState {
    /** vehicleId -> latest position */
    positions: Map<string, VehiclePosition>;
    fleetOverview: FleetOverview | null;
    connected: boolean;
    selectedVehicleId: string | null;
}

interface CommandCenterActions {
    updatePosition: (position: VehiclePosition) => void;
    updatePositionBatch: (positions: VehiclePosition[]) => void;
    setFleetOverview: (overview: FleetOverview) => void;
    setConnected: (connected: boolean) => void;
    selectVehicle: (vehicleId: string | null) => void;
    clearPositions: () => void;
}

export const useCommandCenterStore = create<CommandCenterState & CommandCenterActions>((set) => ({
    positions: new Map(),
    fleetOverview: null,
    connected: false,
    selectedVehicleId: null,

    updatePosition: (position) =>
        set((state) => {
            const next = new Map(state.positions);
            next.set(position.vehicleId, position);
            return { positions: next };
        }),

    updatePositionBatch: (positions) =>
        set((state) => {
            const next = new Map(state.positions);
            for (const p of positions) {
                next.set(p.vehicleId, p);
            }
            return { positions: next };
        }),

    setFleetOverview: (overview) => set({ fleetOverview: overview }),

    setConnected: (connected) => set({ connected }),

    selectVehicle: (vehicleId) => set({ selectedVehicleId: vehicleId }),

    clearPositions: () => set({ positions: new Map(), fleetOverview: null }),
}));
