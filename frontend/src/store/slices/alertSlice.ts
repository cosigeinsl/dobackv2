import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { alertService, type Alert } from '../../services/alert.service';
import { t as _t } from "../../i18n";

interface AlertState {
    alerts: Alert[];
    selectedAlert: Alert | null;
    isLoading: boolean;
    error: string | null;
}

const initialState: AlertState = {
    alerts: [],
    selectedAlert: null,
    isLoading: false,
    error: null,
};

export const fetchAllAlerts = createAsyncThunk(
    'alerts/fetchAll',
    async () => {
        return await alertService.getAll();
    }
);

export const fetchAlertById = createAsyncThunk(
    'alerts/fetchById',
    async (id: number | string) => {
        return await alertService.getById(String(id));
    }
);

export const acknowledgeAlert = createAsyncThunk(
    'alerts/acknowledge',
    async (id: number | string) => {
        return await alertService.acknowledge(String(id));
    }
);

export const resolveAlert = createAsyncThunk(
    'alerts/resolve',
    async (id: number | string) => {
        return await alertService.resolve(String(id));
    }
);

const alertSlice = createSlice({
    name: 'alert',
    initialState,
    reducers: {
        clearError: (state) => {
            state.error = null;
        },
        setSelectedAlert: (state, action) => {
            state.selectedAlert = action.payload;
        },
        addAlert: (state, action: PayloadAction<Alert>) => {
            state.alerts.push(action.payload);
        },
        removeAlert: (state, action: PayloadAction<string>) => {
            state.alerts = state.alerts.filter(alert => alert.id !== action.payload);
        },
        clearAlerts: (state) => {
            state.alerts = [];
        },
        setLoading: (state, action: PayloadAction<boolean>) => {
            state.isLoading = action.payload;
        },
        setError: (state, action: PayloadAction<string | null>) => {
            state.error = action.payload;
        }
    },
    extraReducers: (builder) => {
        builder
            .addCase(fetchAllAlerts.pending, (state) => {
                state.isLoading = true;
                state.error = null;
            })
            .addCase(fetchAllAlerts.fulfilled, (state, action) => {
                state.isLoading = false;
                state.alerts = action.payload;
            })
            .addCase(fetchAllAlerts.rejected, (state, action) => {
                state.isLoading = false;
                state.error = action.error.message || 'Error al cargar alertas';
            })
            .addCase(fetchAlertById.pending, (state) => {
                state.isLoading = true;
                state.error = null;
            })
            .addCase(fetchAlertById.fulfilled, (state, action) => {
                state.isLoading = false;
                state.selectedAlert = action.payload as Alert;
            })
            .addCase(fetchAlertById.rejected, (state, action) => {
                state.isLoading = false;
                state.error = action.error.message || 'Error al cargar alerta';
            })
            .addCase(acknowledgeAlert.fulfilled, (state, action) => {
                const payload = action.payload as Alert | undefined;
                if (payload?.id) {
                    const index = state.alerts.findIndex(a => a.id === payload.id);
                    if (index !== -1) state.alerts[index] = payload;
                    if (state.selectedAlert?.id === payload.id) state.selectedAlert = payload;
                }
            })
            .addCase(resolveAlert.fulfilled, (state, action) => {
                const payload = action.payload as Alert | undefined;
                if (payload?.id) {
                    const index = state.alerts.findIndex(a => a.id === payload.id);
                    if (index !== -1) state.alerts[index] = payload;
                    if (state.selectedAlert?.id === payload.id) state.selectedAlert = payload;
                }
            });
    },
});

export const { clearError, setSelectedAlert, addAlert, removeAlert, clearAlerts, setLoading, setError } = alertSlice.actions;
export default alertSlice.reducer; 