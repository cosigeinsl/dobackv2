import React from 'react';
import { severityColors } from '../../theme/designTokens';

interface LegendItem {
  label: string;
  color: string;
}

interface MapLegendProps {
  items?: LegendItem[];
  /** Por defecto: leyenda de severidad (estabilidad/velocidad) */
  variant?: 'severity' | 'custom';
}

const DEFAULT_SEVERITY_ITEMS: LegendItem[] = [
  { label: 'Grave', color: severityColors.grave.main },
  { label: 'Moderada', color: severityColors.moderada.main },
  { label: 'Leve', color: severityColors.leve.main },
];

/**
 * Leyenda fija en esquina del mapa con símbolos y colores.
 * Usar dentro del contenedor del mapa (como sibling de MapContainer o dentro).
 */
export const MapLegend: React.FC<MapLegendProps> = ({
  items = DEFAULT_SEVERITY_ITEMS,
  variant: _variant = 'severity',
}) => (
  <div
    className="leaflet-bottom leaflet-left"
    style={{ zIndex: 1000, marginBottom: 30, marginLeft: 10 }}
  >
    <div className="leaflet-control leaflet-bar bg-white rounded-lg shadow-lg border border-slate-200 p-2">
      <div className="text-xs font-semibold text-slate-700 mb-1.5">Leyenda</div>
      <div className="flex flex-col gap-1">
        {items.map((item) => (
          <div key={item.label} className="flex items-center gap-2">
            <div
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: item.color }}
            />
            <span className="text-xs text-slate-600">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  </div>
);
