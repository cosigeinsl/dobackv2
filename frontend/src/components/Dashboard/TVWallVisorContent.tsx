/**
 * Contenido TV Wall para Visor (formacion/visor, dashboard/visor-operativo).
 * Renderiza DualTimelineViewer con los filtros actuales en fullscreen.
 */

import React from 'react';
import { useGlobalFilters } from '../../hooks/useGlobalFilters';
import { DualTimelineViewer } from '../formacion/DualTimelineViewer';

export const TVWallVisorContent: React.FC = () => {
  const { filters } = useGlobalFilters();
  const selectedVehicleId = filters.vehicles?.[0] ?? '';
  const selectedDay = filters.dateRange?.start ?? '';

  if (!selectedVehicleId || !selectedDay) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-slate-900 p-8 text-slate-400">
        <p className="text-center text-lg font-medium">
          Selecciona un vehículo y una fecha para ver el visor en TV Wall
        </p>
        <p className="text-center text-sm">
          Usa los filtros de la página para elegir qué jornada visualizar en TV Wall.
        </p>
      </div>
    );
  }

  return (
    <div className="h-full w-full">
      <DualTimelineViewer
        mode="single"
        preferMapWidth={true}
        primaryVehicleId={selectedVehicleId}
        primaryDate={selectedDay}
        comparisonSessionId={null}
        onComparisonSelect={() => { /* noop */ }}
      />
    </div>
  );
};
