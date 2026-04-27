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

// v15 RISK-11: los fetch HTTP (`fetchCurrentStability`, `fetchHistoricalStability`,
// `analyzeStability`) estaban definidos pero ningún componente los consumía —
// dead code que duplicaba lo que React Query ya hace bien en el resto del app.
// Retirados para cerrar RISK-11 (Zustand/Query duplication INFERENCIA).
// Si en el futuro se necesita fetch de estabilidad, usar `useQuery` con
// `queryKeys.stability.*` — no reintroducir fetch dentro del store.
interface StabilityActions {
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

    clearError: () => set({ error: null }),
    clearHistoricalData: () => set({ historicalData: [] }),
    addStabilityData: (data) => set((state) => ({ data: [...state.data, data] })),
    clearStabilityData: () => set({ data: [] }),
    setLoading: (loading) => set({ isLoading: loading }),
    setError: (error) => set({ error })
}));
