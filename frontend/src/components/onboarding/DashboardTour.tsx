/**
 * Tour de onboarding para nuevos usuarios del Panel de Control.
 * Usa driver.js para guiar por filtros, KPIs y exportación.
 */

import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';
import React, { useCallback } from 'react';
import { logger } from '../../utils/logger';

const TOUR_STORAGE_KEY = 'dobacksoft_dashboard_tour_completed';

const getTourSteps = (): DriveStep[] => [
  {
    element: '[data-tour="filters-bar"]',
    popover: {
      title: 'Filtros',
      description: 'Selecciona vehículos, rango de fechas y presets para filtrar los datos del panel.',
      side: 'bottom',
      align: 'start',
    },
  },
  {
    element: '[data-tour="kpis-grid"]',
    popover: {
      title: 'KPIs',
      description: 'Indicadores clave: horas de conducción, km recorridos, incidencias y tiempo con rotativo.',
      side: 'bottom',
      align: 'start',
    },
  },
  {
    element: '[data-tour="export-button"]',
    popover: {
      title: 'Exportar PDF',
      description: 'Genera un reporte PDF con las opciones que elijas. Puedes incluir mapas, gráficas y narrativas.',
      side: 'left',
      align: 'start',
    },
  },
];

export function useDashboardTour() {
  const startTour = useCallback(() => {
    const driverObj = driver({
      showProgress: true,
      steps: getTourSteps(),
      onDestroyStarted: () => {
        driverObj.destroy();
        try {
          localStorage.setItem(TOUR_STORAGE_KEY, 'true');
        } catch {
          // ignore
        }
      },
    });

    driverObj.drive();
    logger.info('Tour de onboarding iniciado');
  }, []);

  const hasCompletedTour = (): boolean => {
    try {
      return localStorage.getItem(TOUR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  };

  const resetTour = useCallback(() => {
    try {
      localStorage.removeItem(TOUR_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  return { startTour, hasCompletedTour, resetTour };
}
