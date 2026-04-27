import { create } from 'zustand';
import { TelemetryData } from '../types';

// v15 RISK-11: fetch HTTP (`fetchCurrentTelemetry`, `fetchHistoricalTelemetry`,
// `uploadTelemetry`) y `setTelemetryData` estaban definidos pero no los consume
// ningún componente — dead code que duplicaba React Query + telemetryService directo.
// Retirados para cerrar RISK-11. Los únicos consumidores activos usan `addTelemetryData`
// (push desde WebSocket) y los setters de loading/error — eso se preserva.

interface TelemetryState {
    data: TelemetryData[];
    loading: boolean;
    error: string | null;
}

interface TelemetryActions {
    addTelemetryData: (data: TelemetryData) => void;
    setLoading: (loading: boolean) => void;
    setError: (error: string | null) => void;
    clearError: () => void;
}

export const useTelemetryStore = create<TelemetryState & TelemetryActions>((set) => ({
    data: [],
    loading: false,
    error: null,

    addTelemetryData: (data) => set((state) => {
        const newData = [...state.data, data];
        if (newData.length > 50) newData.shift();
        return { data: newData };
    }),
    setLoading: (loading) => set({ loading }),
    setError: (error) => set({ error }),
    clearError: () => set({ error: null })
}));
