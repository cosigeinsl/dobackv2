import { create } from 'zustand';
import { TelemetryData } from '../types';
import { telemetryService } from '../services/telemetryService';

interface TelemetryState {
    data: TelemetryData[];
    loading: boolean;
    error: string | null;
}

interface TelemetryActions {
    fetchCurrentTelemetry: (vehicleId: number) => Promise<void>;
    fetchHistoricalTelemetry: (vehicleId: number, startDate: string, endDate: string) => Promise<void>;
    uploadTelemetry: (data: Partial<TelemetryData>) => Promise<void>;
    setTelemetryData: (data: TelemetryData[]) => void;
    addTelemetryData: (data: TelemetryData) => void;
    setLoading: (loading: boolean) => void;
    setError: (error: string | null) => void;
    clearError: () => void;
}

export const useTelemetryStore = create<TelemetryState & TelemetryActions>((set) => ({
    data: [],
    loading: false,
    error: null,

    fetchCurrentTelemetry: async (vehicleId: number) => {
        set({ loading: true, error: null });
        try {
            const data = await telemetryService.getCurrent(vehicleId);
            set({ data: [data], loading: false });
        } catch (err) {
            set({ loading: false, error: (err as Error).message || 'Error al cargar telemetría actual' });
        }
    },

    fetchHistoricalTelemetry: async (vehicleId: number, startDate: string, endDate: string) => {
        set({ loading: true, error: null });
        try {
            const data = await telemetryService.getHistory(vehicleId, new Date(startDate), new Date(endDate));
            set({ data, loading: false });
        } catch (err) {
            set({ loading: false, error: (err as Error).message || 'Error al cargar historial de telemetría' });
        }
    },

    uploadTelemetry: async (data: Partial<TelemetryData>) => {
        try {
            const result = await telemetryService.upload(data);
            set({ data: [result] });
        } catch (err) {
            set({ error: (err as Error).message || 'Error al subir telemetría' });
        }
    },

    setTelemetryData: (data) => set({ data }),
    addTelemetryData: (data) => set((state) => {
        const newData = [...state.data, data];
        if (newData.length > 50) newData.shift();
        return { data: newData };
    }),
    setLoading: (loading) => set({ loading }),
    setError: (error) => set({ error }),
    clearError: () => set({ error: null })
}));
