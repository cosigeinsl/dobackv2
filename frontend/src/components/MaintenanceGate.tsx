/**
 * Gate de modo mantenimiento: si está activo (API o VITE_MAINTENANCE_MODE) y el usuario no es ADMIN,
 * muestra la pantalla amigable; en caso contrario renderiza children.
 * Los administradores que usan "Cambio de rol temporal" (originalRole === ADMIN) siguen pudiendo trabajar.
 */

import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useMaintenanceMode } from '../contexts/MaintenanceModeContext';
import { logger } from '../utils/logger';
import { MaintenanceModePage } from '../pages/MaintenanceModePage';

const isMaintenanceModeFromEnv = (): boolean =>
    import.meta.env.VITE_MAINTENANCE_MODE === 'true' || import.meta.env.VITE_MAINTENANCE_MODE === '1';

/** Usuario con campos opcionales tras cambio de rol temporal (authService.switchRole) */
interface UserWithOriginalRole {
    role?: string;
    originalRole?: string;
}

const toUserWithOriginalRole = (user: unknown): UserWithOriginalRole | null => {
    if (!user || typeof user !== 'object') return null;
    return user as UserWithOriginalRole;
};

function canBypassMaintenance(user: UserWithOriginalRole | null): boolean {
    if (!user) return false;
    if (user.role === 'ADMIN') return true;
    return user.originalRole === 'ADMIN';
}

interface MaintenanceGateProps {
    children: React.ReactNode;
}

export const MaintenanceGate: React.FC<MaintenanceGateProps> = ({ children }) => {
    const { user } = useAuth();
    const { enabled: apiEnabled, isLoading, error } = useMaintenanceMode();
    const maintenanceOn = !isLoading && !error ? apiEnabled : isMaintenanceModeFromEnv();
    const bypass = canBypassMaintenance(toUserWithOriginalRole(user));

    if (maintenanceOn && !bypass) {
        if (import.meta.env.DEV) {
            logger.info('Modo mantenimiento activo: mostrando pantalla amigable (usuario no-admin)');
        }
        return <MaintenanceModePage />;
    }

    return <>{children}</>;
};
