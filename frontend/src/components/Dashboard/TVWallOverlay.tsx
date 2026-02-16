import { XMarkIcon } from '@heroicons/react/24/outline';
import React, { Suspense, lazy, useCallback, useEffect } from 'react';
import { useTVWallMode } from '../../contexts/TVWallModeContext';
import { hasTVWallForPath } from '../onboarding/pageTours';
import { OptimizedLoadingSpinner } from '../ui/OptimizedLoadingSpinner';

const KPIsTab = lazy(() =>
  import('./ExecutiveDashboard/tabs/KPIsTab').then((m) => ({ default: m.default }))
);
const EstadosYTiemposTab = lazy(() =>
  import('./EstadosYTiemposTab').then((m) => ({ default: m.default }))
);
const TrendsTab = lazy(() =>
  import('./TrendsTab').then((m) => ({ default: m.default }))
);
const SpeedAnalysisTab = lazy(() =>
  import('../speed/SpeedAnalysisTab').then((m) => ({ default: m.default }))
);
const BlackSpotsTab = lazy(() =>
  import('../stability/BlackSpotsTab').then((m) => ({ default: m.default }))
);
const SessionsSimpleView = lazy(() =>
  import('../sessions/SessionsSimpleView').then((m) => ({ default: m.SessionsSimpleView }))
);
const TVWallVisorContent = lazy(() =>
  import('./TVWallVisorContent').then((m) => ({ default: m.TVWallVisorContent }))
);

/**
 * Overlay fullscreen para modo TV Wall: contenido dinámico por página.
 * Dashboard = KPIs; Velocidad/Puntos/Sesiones = mapa fullscreen.
 */
export const TVWallOverlay: React.FC = () => {
  const { isTVWall, setTVWall, tvWallPage } = useTVWallMode();
  const page = tvWallPage || '/dashboard';

  const handleEscape = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTVWall(false);
      }
    },
    [setTVWall]
  );

  useEffect(() => {
    if (isTVWall) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = '';
    };
  }, [isTVWall, handleEscape]);

  if (!isTVWall) return null;

  const isMapPage = ['/dashboard/velocidad', '/dashboard/puntos-negros', '/dashboard/sesiones'].includes(page);
  const bgStyle = isMapPage
    ? { backgroundColor: '#0f172a', color: '#f8fafc' }
    : { backgroundColor: '#0f172a', color: '#f8fafc' };

  return (
    <div
      className="fixed inset-0 z-[10000] flex flex-col"
      style={bgStyle}
      role="dialog"
      aria-label={`Modo TV Wall - ${page}`}
    >
      <button
        type="button"
        onClick={() => setTVWall(false)}
        className="absolute top-4 right-4 z-10 flex items-center gap-2 rounded-lg bg-slate-700/80 px-4 py-2 text-sm font-medium text-white hover:bg-slate-600 transition-colors"
        aria-label="Salir del modo TV Wall"
        autoFocus
      >
        <XMarkIcon className="h-5 w-5" />
        Salir
      </button>

      <div className={`flex-1 overflow-auto ${isMapPage ? 'p-0' : 'p-8 pt-16'}`}>
        <Suspense
          fallback={
            <div className="flex h-full items-center justify-center">
              <OptimizedLoadingSpinner message="Cargando..." variant="spinner" />
            </div>
          }
        >
          {page === '/dashboard' || page === '/dashboard/panel' ? (
            <div className="tvwall-kpis-wrapper">
              <KPIsTab tvWallMode />
            </div>
          ) : page === '/dashboard/estados-tiempos' ? (
            <div className="tvwall-kpis-wrapper">
              <EstadosYTiemposTab />
            </div>
          ) : page === '/dashboard/tendencias' ? (
            <div className="tvwall-kpis-wrapper">
              <TrendsTab />
            </div>
          ) : page === '/dashboard/velocidad' ? (
            <SpeedAnalysisTab tvWallMode />
          ) : page === '/dashboard/puntos-negros' ? (
            <BlackSpotsTab tvWallMode />
          ) : page === '/dashboard/sesiones' ? (
            <SessionsSimpleView tvWallMode />
          ) : page === '/dashboard/visor-operativo' || page === '/formacion/visor' ? (
            <TVWallVisorContent />
          ) : page === '/formacion/comparador' ? (
            <div className="flex h-full w-full items-center justify-center bg-slate-900 p-8 text-slate-400">
              <p className="text-center">
                TV Wall para Comparador: selecciona dos sesiones en la página principal.
              </p>
            </div>
          ) : hasTVWallForPath(page) ? (
            <div className="tvwall-kpis-wrapper">
              <KPIsTab tvWallMode />
            </div>
          ) : (
            <div className="flex h-full items-center justify-center text-slate-400">
              TV Wall no disponible para esta página
            </div>
          )}
        </Suspense>
      </div>
    </div>
  );
};
