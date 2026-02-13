/**
 * AppModeContext - View Mode y Modo Feria (anonymize).
 * Proporciona viewMode, anonymize y helpers para filtrar módulos visibles.
 */
import React, { createContext, useCallback, useContext, useMemo } from 'react';
import type { ViewMode } from '../types/auth';
import { useAuth } from './AuthContext';

const VIEW_MODE_ROUTES: Record<ViewMode, string[]> = {
  STANDARD: [
    '/dashboard',
    '/dashboard/puntos-negros',
    '/dashboard/velocidad',
    '/dashboard/sesiones',
    '/dashboard/panel',
    '/dashboard/estados-tiempos'
  ],
  OPERATIVO: [
    '/dashboard',
    '/dashboard/puntos-negros',
    '/dashboard/velocidad',
    '/dashboard/sesiones',
    '/dashboard/panel',
    '/dashboard/estados-tiempos',
    '/dashboard/visor-operativo',
    '/dashboard/tendencias',
    '/formacion/visor',
    '/formacion/casos',
    '/formacion/comparador',
    '/formacion/subida-manual'
  ],
  EVALUACION: [
    '/dashboard',
    '/dashboard/puntos-negros',
    '/dashboard/velocidad',
    '/dashboard/sesiones',
    '/dashboard/panel',
    '/dashboard/estados-tiempos',
    '/dashboard/visor-operativo',
    '/dashboard/tendencias',
    '/formacion/visor',
    '/formacion/casos',
    '/formacion/comparador',
    '/formacion/subida-manual',
    '/formacion/conductores',
    '/formacion/evaluacion'
  ]
};

interface AppModeContextValue {
  viewMode: ViewMode;
  anonymize: boolean;
  organizationId: string | null;
  hasViewModeModule: (path: string) => boolean;
}

const AppModeContext = createContext<AppModeContextValue | undefined>(undefined);

export const AppModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const viewMode = (user?.viewMode ?? 'STANDARD') as ViewMode;
  const anonymize = user?.anonymize ?? false;
  const organizationId = user?.organizationId ?? null;

  const hasViewModeModule = useCallback(
    (path: string): boolean => {
      const normalized = path.replace(/\/$/, '') || '/';
      const isViewModeRestricted =
        normalized.startsWith('/dashboard') || normalized.startsWith('/formacion');
      if (!isViewModeRestricted) return true;
      const allowed = VIEW_MODE_ROUTES[viewMode] ?? VIEW_MODE_ROUTES.STANDARD;
      return allowed.some((p) => normalized === p || normalized.startsWith(p + '/'));
    },
    [viewMode]
  );

  const value = useMemo<AppModeContextValue>(
    () => ({
      viewMode,
      anonymize,
      organizationId,
      hasViewModeModule
    }),
    [viewMode, anonymize, organizationId, hasViewModeModule]
  );

  return <AppModeContext.Provider value={value}>{children}</AppModeContext.Provider>;
};

export function useAppMode(): AppModeContextValue {
  const ctx = useContext(AppModeContext);
  if (!ctx) {
    throw new Error('useAppMode must be used within AppModeProvider');
  }
  return ctx;
}
