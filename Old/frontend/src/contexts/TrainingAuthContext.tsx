import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { API_CONFIG, TRAINING_ENDPOINTS, TRAINING_TOKEN_STORAGE_KEY, TRAINING_REFRESH_TOKEN_STORAGE_KEY, createTrainingAuthHeaders, trainingFetch } from '../config/api';
import { logger } from '../utils/logger';

const TRAINING_TOKEN_KEY = TRAINING_TOKEN_STORAGE_KEY;
const TRAINING_REFRESH_TOKEN_KEY = TRAINING_REFRESH_TOKEN_STORAGE_KEY;
const TRAINING_USER_KEY = 'training_user';
const TRAINING_KIOSK_VEHICLE_KEY = 'training_kiosk_vehicle';
const TRAINING_KIOSK_CODE_KEY = 'training_kiosk_code';

export type TrainingRole = 'ALUMNO' | 'INSTRUCTOR' | 'ADMIN_TRAINING';

export interface TrainingUser {
    id: string;
    role: TrainingRole;
    organizationId: string;
    identifier: string;
    displayName: string;
}

export interface TrainingRoute {
    id: string;
    code: string;
    name: string;
    order: number;
}

interface ActiveSession {
    sessionId: string;
    routeId: string;
}

interface TrainingAuthState {
    user: TrainingUser | null;
    token: string | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    activeSession: ActiveSession | null;
    kioskVehicleId: string | null;
    kioskCode: string | null;
}

interface TrainingAuthContextType extends TrainingAuthState {
    loginRfid: (uid: string, kioskCode?: string) => Promise<{ ok: boolean; error?: string }>;
    loginDev: (identifier: string, kioskCode?: string) => Promise<{ ok: boolean; error?: string }>;
    logout: () => void;
    refreshMe: () => Promise<void>;
    setKioskInfo: (vehicleId: string, kioskCode: string) => void;
}

const TrainingAuthContext = createContext<TrainingAuthContextType | undefined>(undefined);

export const TrainingAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [state, setState] = useState<TrainingAuthState>({
        user: null,
        token: null,
        isAuthenticated: false,
        isLoading: true,
        activeSession: null,
        kioskVehicleId: null,
        kioskCode: null,
    });

    const loadFromStorage = useCallback(() => {
        try {
            const token = localStorage.getItem(TRAINING_TOKEN_KEY);
            const userStr = localStorage.getItem(TRAINING_USER_KEY);
            const kioskVehicleId = localStorage.getItem(TRAINING_KIOSK_VEHICLE_KEY);
            const kioskCode = localStorage.getItem(TRAINING_KIOSK_CODE_KEY);
            if (token && userStr) {
                const user = JSON.parse(userStr) as TrainingUser;
                setState({
                    user,
                    token,
                    isAuthenticated: true,
                    isLoading: false,
                    activeSession: null,
                    kioskVehicleId,
                    kioskCode,
                });
                return;
            }
        } catch (e) {
            logger.debug('TrainingAuthContext loadFromStorage parse failed', { error: e });
        }
        setState({
            user: null,
            token: null,
            isAuthenticated: false,
            isLoading: false,
            activeSession: null,
            kioskVehicleId: localStorage.getItem(TRAINING_KIOSK_VEHICLE_KEY),
            kioskCode: localStorage.getItem(TRAINING_KIOSK_CODE_KEY),
        });
    }, []);

    useEffect(() => {
        loadFromStorage();
    }, [loadFromStorage]);

    const fetchActiveSession = useCallback(async () => {
        const token = localStorage.getItem(TRAINING_TOKEN_KEY);
        const userStr = localStorage.getItem(TRAINING_USER_KEY);
        if (!token || !userStr) return;
        try {
            const user = JSON.parse(userStr) as TrainingUser;
            if (user.role !== 'ALUMNO') {
                setState((prev) => (prev.activeSession ? { ...prev, activeSession: null } : prev));
                return;
            }
            const res = await trainingFetch(TRAINING_ENDPOINTS.STUDENT_ROUTES, {
                headers: createTrainingAuthHeaders(token),
                timeout: API_CONFIG.TIMEOUTS.REQUEST,
            });
            if (!res.ok) return;
            const data = await res.json();
            const routes = data.routes ?? [];
            const running = routes.find((r: { trainingStatus: string }) => r.trainingStatus === 'RUNNING');
            if (running?.sessionId && running?.id) {
                setState((prev) => ({
                    ...prev,
                    activeSession: { sessionId: running.sessionId, routeId: running.id },
                }));
            } else {
                setState((prev) => (prev.activeSession ? { ...prev, activeSession: null } : prev));
            }
        } catch {
            // ignore
        }
    }, []);

    useEffect(() => {
        if (!(state.user?.role === 'ALUMNO' && state.token)) {
            setState((prev) => (prev.activeSession ? { ...prev, activeSession: null } : prev));
            return undefined;
        }

        let interval: ReturnType<typeof setInterval> | null = null;

        const startPolling = () => {
            if (interval) clearInterval(interval);
            interval = setInterval(fetchActiveSession, 60_000);
        };

        const stopPolling = () => {
            if (interval) {
                clearInterval(interval);
                interval = null;
            }
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                fetchActiveSession();
                startPolling();
            } else {
                stopPolling();
            }
        };

        fetchActiveSession();
        startPolling();
        document.addEventListener('visibilitychange', handleVisibilityChange);

        return () => {
            stopPolling();
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [state.user?.role, state.token, fetchActiveSession]);

    const refreshMe = useCallback(async () => {
        const token = localStorage.getItem(TRAINING_TOKEN_KEY);
        if (!token) return;
        try {
            const res = await trainingFetch(TRAINING_ENDPOINTS.ME, {
                headers: createTrainingAuthHeaders(token),
                timeout: API_CONFIG.TIMEOUTS.AUTH,
            });
            if (res.ok) {
                const data = await res.json();
                const user = data.me as TrainingUser;
                localStorage.setItem(TRAINING_USER_KEY, JSON.stringify(user));
                setState((prev) => ({
                    ...prev,
                    user,
                    isAuthenticated: true,
                }));
            } else {
                localStorage.removeItem(TRAINING_TOKEN_KEY);
                localStorage.removeItem(TRAINING_USER_KEY);
                setState({ user: null, token: null, isAuthenticated: false, isLoading: false, activeSession: null, kioskVehicleId: null, kioskCode: null });
            }
        } catch {
            loadFromStorage();
            return;
        }
    }, [loadFromStorage]);

    const loginRfid = useCallback(async (uid: string, kioskCode?: string) => {
        try {
            const body: { uid: string; kioskCode?: string } = { uid: uid.trim() };
            if (kioskCode) body.kioskCode = kioskCode.trim();
            const res = await trainingFetch(TRAINING_ENDPOINTS.AUTH_RFID, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
                timeout: API_CONFIG.TIMEOUTS.AUTH,
            });
            const data = await res.json();
            if (!res.ok) {
                return { ok: false, error: data.error || 'Error de autenticación' };
            }
            // KNOWN RISK (RISK-07): Training tokens stored in localStorage.
            // Accepted for kiosk-targeted UI. Migration to httpOnly cookies planned for future sprint.
            // See: docs/CALIDAD/AUDIT-v9-CLOSABLE/RISK-REGISTER.md
            localStorage.setItem(TRAINING_TOKEN_KEY, data.token);
            if (data.refreshToken) localStorage.setItem(TRAINING_REFRESH_TOKEN_KEY, data.refreshToken);
            localStorage.setItem(TRAINING_USER_KEY, JSON.stringify(data.me));
            if (data.kioskVehicleId) localStorage.setItem(TRAINING_KIOSK_VEHICLE_KEY, data.kioskVehicleId);
            if (data.kioskCode) localStorage.setItem(TRAINING_KIOSK_CODE_KEY, data.kioskCode);
            setState((prev) => ({
                ...prev,
                user: data.me,
                token: data.token,
                isAuthenticated: true,
                isLoading: false,
                kioskVehicleId: data.kioskVehicleId ?? prev.kioskVehicleId,
                kioskCode: data.kioskCode ?? prev.kioskCode,
            }));
            logger.info('Training RFID login OK', { identifier: data.me?.identifier });
            return { ok: true };
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Error de conexión';
            return { ok: false, error: msg };
        }
    }, []);

    const loginDev = useCallback(async (identifier: string, kioskCode?: string) => {
        try {
            const body: { identifier: string; kioskCode?: string } = { identifier: identifier.trim() };
            if (kioskCode) body.kioskCode = kioskCode.trim();
            const res = await trainingFetch(TRAINING_ENDPOINTS.AUTH_DEV_LOGIN, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
                timeout: API_CONFIG.TIMEOUTS.AUTH,
            });
            const data = await res.json();
            if (!res.ok) {
                return { ok: false, error: data.error || 'Error de autenticación' };
            }
            // KNOWN RISK (RISK-07): Training tokens stored in localStorage.
            // Accepted for kiosk-targeted UI. Migration to httpOnly cookies planned for future sprint.
            // See: docs/CALIDAD/AUDIT-v9-CLOSABLE/RISK-REGISTER.md
            localStorage.setItem(TRAINING_TOKEN_KEY, data.token);
            if (data.refreshToken) localStorage.setItem(TRAINING_REFRESH_TOKEN_KEY, data.refreshToken);
            localStorage.setItem(TRAINING_USER_KEY, JSON.stringify(data.me));
            if (data.kioskVehicleId) localStorage.setItem(TRAINING_KIOSK_VEHICLE_KEY, data.kioskVehicleId);
            if (data.kioskCode) localStorage.setItem(TRAINING_KIOSK_CODE_KEY, data.kioskCode);
            setState((prev) => ({
                ...prev,
                user: data.me,
                token: data.token,
                isAuthenticated: true,
                isLoading: false,
                kioskVehicleId: data.kioskVehicleId ?? prev.kioskVehicleId,
                kioskCode: data.kioskCode ?? prev.kioskCode,
            }));
            logger.info('Training dev login OK', { identifier: data.me?.identifier });
            return { ok: true };
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Error de conexión';
            return { ok: false, error: msg };
        }
    }, []);

    const logout = useCallback(() => {
        localStorage.removeItem(TRAINING_TOKEN_KEY);
        localStorage.removeItem(TRAINING_REFRESH_TOKEN_KEY);
        localStorage.removeItem(TRAINING_USER_KEY);
        const kioskVehicleId = localStorage.getItem(TRAINING_KIOSK_VEHICLE_KEY);
        const kioskCode = localStorage.getItem(TRAINING_KIOSK_CODE_KEY);
        setState({
            user: null,
            token: null,
            isAuthenticated: false,
            isLoading: false,
            activeSession: null,
            kioskVehicleId: kioskVehicleId,
            kioskCode: kioskCode,
        });
    }, []);

    useEffect(() => {
        const handleStorageChange = (e: StorageEvent) => {
            if (e.key === TRAINING_TOKEN_KEY && !e.newValue) {
                // Otra pestaña hizo logout — limpiar estado local
                logout();
            }
        };
        window.addEventListener('storage', handleStorageChange);
        return () => window.removeEventListener('storage', handleStorageChange);
    }, [logout]);

    // Sincronizar React state cuando trainingFetch refresca el token automáticamente (ej: sesión larga > 2h)
    useEffect(() => {
        const handleTokenRefreshed = (e: Event) => {
            const newToken = (e as CustomEvent<{ token: string }>).detail?.token;
            if (!newToken) return;
            setState((prev) => (prev.isAuthenticated ? { ...prev, token: newToken } : prev));
        };
        window.addEventListener('trainingTokenRefreshed', handleTokenRefreshed);
        return () => window.removeEventListener('trainingTokenRefreshed', handleTokenRefreshed);
    }, []);

    // Auto-refresh del access token: se ejecuta cada 105 minutos (7/8 del tiempo de vida de 2h).
    // Si el refresh falla con error HTTP (token expirado/inválido), hace logout.
    // Si falla por red, no hace logout — lo reintentará en el siguiente ciclo.
    useEffect(() => {
        if (!state.isAuthenticated) return undefined;

        const REFRESH_INTERVAL = 105 * 60 * 1000; // 105 minutos en ms

        const intervalId = setInterval(async () => {
            const storedRefreshToken = localStorage.getItem(TRAINING_REFRESH_TOKEN_KEY);
            if (!storedRefreshToken) return;

            try {
                const res = await trainingFetch(TRAINING_ENDPOINTS.AUTH_REFRESH, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ refreshToken: storedRefreshToken }),
                    timeout: API_CONFIG.TIMEOUTS.AUTH,
                });
                if (res.ok) {
                    const data = await res.json() as { token: string; refreshToken?: string };
                    localStorage.setItem(TRAINING_TOKEN_KEY, data.token);
                    if (data.refreshToken) localStorage.setItem(TRAINING_REFRESH_TOKEN_KEY, data.refreshToken);
                    setState((prev) => ({ ...prev, token: data.token }));
                    logger.info('Training token refreshed OK');
                } else {
                    // El refresh token expiró o es inválido — forzar logout
                    logger.warn('Training token refresh failed — logging out');
                    logout();
                }
            } catch {
                // Error de red — no hacer logout, se reintentará en el próximo ciclo
                logger.debug('Training token refresh: network error, will retry');
            }
        }, REFRESH_INTERVAL);

        return () => clearInterval(intervalId);
    }, [state.isAuthenticated, logout]);

    const setKioskInfo = useCallback((vehicleId: string, kioskCode: string) => {
        localStorage.setItem(TRAINING_KIOSK_VEHICLE_KEY, vehicleId);
        localStorage.setItem(TRAINING_KIOSK_CODE_KEY, kioskCode);
        setState((prev) => ({ ...prev, kioskVehicleId: vehicleId, kioskCode }));
    }, []);

    const value: TrainingAuthContextType = {
        ...state,
        loginRfid,
        loginDev,
        logout,
        refreshMe,
        setKioskInfo,
    };

    return (
        <TrainingAuthContext.Provider value={value}>
            {children}
        </TrainingAuthContext.Provider>
    );
};

export const useTrainingAuth = () => {
    const ctx = useContext(TrainingAuthContext);
    if (ctx === undefined) {
        throw new Error('useTrainingAuth must be used within TrainingAuthProvider');
    }
    return ctx;
};
