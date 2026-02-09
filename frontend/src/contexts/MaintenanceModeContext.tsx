/**
 * Estado global del modo mantenimiento: lo sirve el backend (GET público, PUT solo ADMIN).
 * Uso: MaintenanceGate lee enabled; admin puede cambiar con setEnabled desde el menú.
 */

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { MAINTENANCE_MODE_ENDPOINTS } from '../config/api';
import { logger } from '../utils/logger';
import { apiService } from '../services/api';

interface MaintenanceModeContextValue {
  enabled: boolean;
  isLoading: boolean;
  error: boolean;
  setEnabled: (enabled: boolean) => Promise<void>;
  refetch: () => Promise<void>;
}

const MaintenanceModeContext = createContext<MaintenanceModeContextValue | null>(null);

export function MaintenanceModeProvider({ children }: { children: React.ReactNode }) {
  const [enabled, setEnabledState] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);

  const refetch = useCallback(async () => {
    try {
      setError(false);
      const res = await apiService.get<{ enabled?: boolean; data?: { enabled?: boolean } }>(MAINTENANCE_MODE_ENDPOINTS.GET);
      const enabledValue = (res as unknown as { enabled?: boolean; data?: { enabled?: boolean } }).enabled === true || (res as unknown as { data?: { enabled?: boolean } })?.data?.enabled === true;
      setEnabledState(enabledValue);
    } catch (e) {
      logger.warn('No se pudo obtener estado de modo mantenimiento', e);
      setError(true);
      setEnabledState(false);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const setEnabled = useCallback(
    async (value: boolean) => {
      const previous = enabled;
      setEnabledState(value);
      try {
        const res = await apiService.put<{ success?: boolean; enabled?: boolean; data?: { enabled?: boolean } }>(
          MAINTENANCE_MODE_ENDPOINTS.SET,
          { enabled: value }
        );
        const fromResponse = (res as unknown as { enabled?: boolean; data?: { enabled?: boolean } }).enabled ?? (res as unknown as { data?: { enabled?: boolean } })?.data?.enabled;
        if (typeof fromResponse === 'boolean') {
          setEnabledState(fromResponse);
        }
        logger.info('Modo mantenimiento actualizado', { enabled: typeof fromResponse === 'boolean' ? fromResponse : value });
      } catch (e) {
        setEnabledState(previous);
        logger.error('Error actualizando modo mantenimiento', e);
        throw e;
      }
    },
    [enabled]
  );

  const value: MaintenanceModeContextValue = {
    enabled,
    isLoading,
    error,
    setEnabled,
    refetch,
  };

  return (
    <MaintenanceModeContext.Provider value={value}>
      {children}
    </MaintenanceModeContext.Provider>
  );
}

export function useMaintenanceMode(): MaintenanceModeContextValue {
  const ctx = useContext(MaintenanceModeContext);
  if (!ctx) {
    return {
      enabled: false,
      isLoading: false,
      error: true,
      setEnabled: async () => { /* noop */ },
      refetch: async () => { /* noop */ },
    };
  }
  return ctx;
}
