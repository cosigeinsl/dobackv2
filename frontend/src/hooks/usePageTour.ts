/**
 * Hook para iniciar el tour específico de la página actual.
 * Solo páginas con tour definido en pageTours.ts devuelven hasTour: true.
 */

import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import { useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { getTourForPath } from '../components/onboarding/pageTours';
import { logger } from '../utils/logger';

/** Filtra pasos cuyo elemento no existe en el DOM (evita errores en tours condicionales) */
function filterStepsByExistingElements(steps: import('driver.js').DriveStep[]): import('driver.js').DriveStep[] {
  return steps.filter((step) => {
    const el = (step as { element?: string | Element }).element;
    if (!el) return true;
    if (typeof el === 'string') {
      try {
        return !!document.querySelector(el);
      } catch {
        return false;
      }
    }
    return document.contains(el);
  });
}

export function usePageTour() {
  const { pathname } = useLocation();
  const steps = getTourForPath(pathname);

  const startTour = useCallback(() => {
    if (!steps || steps.length === 0) {
      logger.warn('No hay tour definido para esta página', { pathname });
      return;
    }
    const filteredSteps = filterStepsByExistingElements(steps);
    if (filteredSteps.length === 0) {
      logger.warn('No hay elementos visibles para el tour en esta página', { pathname });
      return;
    }
    const driverObj = driver({
      showProgress: true,
      steps: filteredSteps,
      onDestroyStarted: () => {
        driverObj.destroy();
      },
    });
    driverObj.drive();
    logger.info('Tour de página iniciado', { pathname, totalSteps: filteredSteps.length });
  }, [pathname, steps]);

  return {
    startTour,
    hasTour: !!steps && steps.length > 0,
  };
}
