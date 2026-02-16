/**
 * AppModeContext - View Mode y Modo Feria (anonymize).
 * Proporciona viewMode, anonymize y helpers para filtrar módulos visibles.
 */
import React, { createContext, useCallback, useContext, useMemo } from 'react';
import type { ViewMode } from '../types/auth';
import { useAuth } from './AuthContext';

/**
 * Rutas permitidas por ViewMode (MANAGER / orgs con menú simplificado).
 * STANDARD, OPERATIVO, EVALUACION: sin panel/tendencias/visor-operativo/estados-tiempos.
 * ANALISTA, OPERACIONES, GEOFENCES, GESTION: modos específicos con conjuntos diferenciados.
 */
const VIEW_MODE_ROUTES: Record<ViewMode, string[]> = {
  /** Dashboard base: KPIs, puntos negros, velocidad, sesiones. Sin panel/tendencias/visor-operativo. */
  STANDARD: [
    '/dashboard',
    '/dashboard/puntos-negros',
    '/dashboard/velocidad',
    '/dashboard/sesiones',
  ],
  /** STANDARD + Formación (visor, casos, comparador, subida). Sin conductores/evaluación. */
  OPERATIVO: [
    '/dashboard',
    '/dashboard/puntos-negros',
    '/dashboard/velocidad',
    '/dashboard/sesiones',
    '/formacion/visor',
    '/formacion/casos',
    '/formacion/comparador',
    '/formacion/subida-manual',
  ],
  /** OPERATIVO + Conductores y Evaluación. */
  EVALUACION: [
    '/dashboard',
    '/dashboard/puntos-negros',
    '/dashboard/velocidad',
    '/dashboard/sesiones',
    '/formacion/visor',
    '/formacion/casos',
    '/formacion/comparador',
    '/formacion/subida-manual',
    '/formacion/conductores',
    '/formacion/evaluacion',
  ],
  /** Modo analista: análisis de datos, stability, telemetry, IA. Incluye vistas analíticas del dashboard. */
  ANALISTA: [
    '/dashboard',
    '/dashboard/panel',
    '/dashboard/estados-tiempos',
    '/dashboard/puntos-negros',
    '/dashboard/velocidad',
    '/dashboard/sesiones',
    '/dashboard/visor-operativo',
    '/dashboard/tendencias',
    '/stability',
    '/telemetry',
    '/ai',
  ],
  /** Modo operaciones: workflow diario, reportes, subida, ingesta. Sin análisis profundo. */
  OPERACIONES: [
    '/dashboard',
    '/dashboard/panel',
    '/dashboard/puntos-negros',
    '/dashboard/velocidad',
    '/dashboard/sesiones',
    '/dashboard/tendencias',
    '/operations',
    '/reports',
    '/upload',
    '/ingestion',
  ],
  /** Modo geofences: Panel + Geocercas + Estabilidad (según Perfil). */
  GEOFENCES: [
    '/dashboard',
    '/dashboard/panel',
    '/dashboard/puntos-negros',
    '/dashboard/velocidad',
    '/dashboard/sesiones',
    '/dashboard/visor-operativo',
    '/geofences',
    '/stability',
  ],
  /** Modo gestión: Panel + Formación + Operaciones + Reportes (según Perfil). */
  GESTION: [
    '/dashboard',
    '/dashboard/panel',
    '/dashboard/estados-tiempos',
    '/dashboard/puntos-negros',
    '/dashboard/velocidad',
    '/dashboard/sesiones',
    '/dashboard/visor-operativo',
    '/dashboard/tendencias',
    '/formacion/visor',
    '/formacion/casos',
    '/formacion/comparador',
    '/formacion/subida-manual',
    '/formacion/conductores',
    '/formacion/evaluacion',
    '/operations',
    '/reports',
    '/upload',
    '/ingestion',
  ],
  /** Acceso completo a todos los módulos. */
  COMPLETO: [
    '/dashboard',
    '/dashboard/panel',
    '/dashboard/estados-tiempos',
    '/dashboard/puntos-negros',
    '/dashboard/velocidad',
    '/dashboard/sesiones',
    '/dashboard/visor-operativo',
    '/dashboard/tendencias',
    '/formacion/visor',
    '/formacion/casos',
    '/formacion/comparador',
    '/formacion/subida-manual',
    '/formacion/conductores',
    '/formacion/evaluacion',
    '/stability',
    '/telemetry',
    '/ai',
    '/geofences',
    '/operations',
    '/reports',
    '/upload',
    '/ingestion',
  ],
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
      // ADMIN siempre ve todo
      if (user?.role === 'ADMIN') return true;
      const isViewModeRestricted =
        normalized.startsWith('/dashboard') ||
        normalized.startsWith('/formacion') ||
        normalized.startsWith('/stability') ||
        normalized.startsWith('/telemetry') ||
        normalized.startsWith('/ai') ||
        normalized.startsWith('/geofences') ||
        normalized.startsWith('/operations') ||
        normalized.startsWith('/reports') ||
        normalized.startsWith('/upload') ||
        normalized.startsWith('/ingestion');
      if (!isViewModeRestricted) return true;
      const allowed = VIEW_MODE_ROUTES[viewMode] ?? VIEW_MODE_ROUTES.STANDARD;
      // Dashboard: solo coincidencia exacta (evita que /dashboard permita /dashboard/tendencias, etc.)
      const isDashboard = normalized.startsWith('/dashboard');
      if (isDashboard) {
        return allowed.some((p) => normalized === p);
      }
      return allowed.some((p) => normalized === p || normalized.startsWith(p + '/'));
    },
    [viewMode, user?.role]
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
