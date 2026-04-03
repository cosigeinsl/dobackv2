import { create } from 'zustand';
import { apiService } from '../services/api';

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
            const response = await apiService.get<StabilityData>(`/api/stability/current?vehicle_id=${vehicleId}`);
            set({ currentData: response.data, isLoading: false });
        } catch (err) {
            set({ isLoading: false, error: (err as Error).message || 'Error al cargar estabilidad actual' });
        }
    },

    fetchHistoricalStability: async (vehicleId: number, startDate: string, endDate: string) => {
        set({ isLoading: true, error: null });
        try {
            const response = await apiService.get<StabilityData[]>(`/api/stability/history?vehicle_id=${vehicleId}&start_date=${startDate}&end_date=${endDate}`);
            set({ historicalData: response.data, isLoading: false });
        } catch (err) {
            set({ isLoading: false, error: (err as Error).message || 'Error al cargar historial de estabilidad' });
        }
    },

    analyzeStability: async (data: Partial<StabilityData>) => {
        try {
            const response = await apiService.post<StabilityData>('/api/stability/analyze', data);
            set({ currentData: response.data });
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
