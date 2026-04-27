import { create } from 'zustand';
import { alertService, type Alert } from '../services/alert.service';

interface AlertState {
    alerts: Alert[];
    selectedAlert: Alert | null;
    isLoading: boolean;
    error: string | null;
}

interface AlertActions {
    fetchAllAlerts: () => Promise<void>;
    fetchAlertById: (id: number | string) => Promise<void>;
    acknowledgeAlert: (id: number | string) => Promise<void>;
    resolveAlert: (id: number | string) => Promise<void>;
    clearError: () => void;
    setSelectedAlert: (alert: Alert | null) => void;
    addAlert: (alert: Alert) => void;
    removeAlert: (id: string) => void;
    clearAlerts: () => void;
    setLoading: (loading: boolean) => void;
    setError: (error: string | null) => void;
}

export const useAlertStore = create<AlertState & AlertActions>((set, _get) => ({
    alerts: [],
    selectedAlert: null,
    isLoading: false,
    error: null,

    fetchAllAlerts: async () => {
        set({ isLoading: true, error: null });
        try {
            const alerts = await alertService.getAll();
            set({ alerts, isLoading: false });
        } catch (err) {
            set({ isLoading: false, error: (err as Error).message || 'Error al cargar alertas' });
        }
    },

    fetchAlertById: async (id: number | string) => {
        set({ isLoading: true, error: null });
        try {
            const alert = await alertService.getById(String(id));
            set({ selectedAlert: alert, isLoading: false });
        } catch (err) {
            set({ isLoading: false, error: (err as Error).message || 'Error al cargar alerta' });
        }
    },

    acknowledgeAlert: async (id: number | string) => {
        try {
            await alertService.acknowledge(String(id));
            const updatedAlert = await alertService.getById(String(id));
            set((state) => ({
                alerts: state.alerts.map((a) => a.id === updatedAlert.id ? updatedAlert : a),
                selectedAlert: state.selectedAlert?.id === updatedAlert.id ? updatedAlert : state.selectedAlert
            }));
        } catch (err) {
            set({ error: (err as Error).message || 'Error al reconocer alerta' });
        }
    },

    resolveAlert: async (id: number | string) => {
        try {
            await alertService.resolve(String(id));
            const updatedAlert = await alertService.getById(String(id));
            set((state) => ({
                alerts: state.alerts.map((a) => a.id === updatedAlert.id ? updatedAlert : a),
                selectedAlert: state.selectedAlert?.id === updatedAlert.id ? updatedAlert : state.selectedAlert
            }));
        } catch (err) {
            set({ error: (err as Error).message || 'Error al resolver alerta' });
        }
    },

    clearError: () => set({ error: null }),
    setSelectedAlert: (alert) => set({ selectedAlert: alert }),
    addAlert: (alert) => set((state) => ({ alerts: [...state.alerts, alert] })),
    removeAlert: (id) => set((state) => ({ alerts: state.alerts.filter((a) => a.id !== id) })),
    clearAlerts: () => set({ alerts: [] }),
    setLoading: (loading) => set({ isLoading: loading }),
    setError: (error) => set({ error })
}));
