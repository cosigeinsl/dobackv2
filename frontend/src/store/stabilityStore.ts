import { create } from 'zustand';

export interface StabilityData {
    id: string;
    roll: number;
    pitch: number;
    yaw: number;
    timestamp: number;
}

interface StabilityState {
    currentData: StabilityData | null;
    historicalData: StabilityData[];
    isLoading: boolean;
    error: string | null;
    data: StabilityData[];
}

interface StabilityActions {
    fetchCurrentStability: (vehicleId: number) => Promise<void>;
    fetchHistoricalStability: (vehicleId: number, startDate: string, endDate: string) => Promise<void>;
    analyzeStability: (data: Partial<StabilityData>) => Promise<void>;
    clearError: () => void;
    clearHistoricalData: () => void;
    addStabilityData: (data: StabilityData) => void;
    clearStabilityData: () => void;
    setLoading: (loading: boolean) => void;
    setError: (error: string | null) => void;
}

export const useStabilityStore = create<StabilityState & StabilityActions>((set) => ({
    currentData: null,
    historicalData: [],
    isLoading: false,
    error: null,
    data: [],

    fetchCurrentStability: async (vehicleId: number) => {
        set({ isLoading: true, error: null });
        try {
            const response = await fetch(`/api/stability/current?vehicle_id=${vehicleId}`);
            const data = await response.json();
            set({ currentData: data as unknown as StabilityData, isLoading: false });
        } catch (err) {
            set({ isLoading: false, error: (err as Error).message || 'Error al cargar estabilidad actual' });
        }
    },

    fetchHistoricalStability: async (vehicleId: number, startDate: string, endDate: string) => {
        set({ isLoading: true, error: null });
        try {
            const response = await fetch(`/api/stability/history?vehicle_id=${vehicleId}&start_date=${startDate}&end_date=${endDate}`);
            const data = await response.json();
            set({ historicalData: data as unknown as StabilityData[], isLoading: false });
        } catch (err) {
            set({ isLoading: false, error: (err as Error).message || 'Error al cargar historial de estabilidad' });
        }
    },

    analyzeStability: async (data: Partial<StabilityData>) => {
        try {
            const response = await fetch('/api/stability/analyze', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            const result = await response.json();
            set({ currentData: result as unknown as StabilityData });
        } catch (err) {
            set({ error: (err as Error).message || 'Error al analizar estabilidad' });
        }
    },

    clearError: () => set({ error: null }),
    clearHistoricalData: () => set({ historicalData: [] }),
    addStabilityData: (data) => set((state) => ({ data: [...state.data, data] })),
    clearStabilityData: () => set({ data: [] }),
    setLoading: (loading) => set({ isLoading: loading }),
    setError: (error) => set({ error })
}));
