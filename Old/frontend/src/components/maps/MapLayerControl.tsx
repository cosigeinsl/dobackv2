import React from 'react';
import { LayersControl, TileLayer } from 'react-leaflet';

const { BaseLayer } = LayersControl;

/** URLs de capas de mapa (sin API key) */
const LAYER_URLS = {
  osm: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  satellite: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  terrain: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
} as const;

/**
 * Selector de capa de mapa (OpenStreetMap, Satélite, Terreno).
 * Usar dentro de MapContainer.
 */
export const MapLayerControl: React.FC = () => (
  <LayersControl position="topright">
    <BaseLayer checked name="Mapa">
      <TileLayer
        url={LAYER_URLS.osm}
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />
    </BaseLayer>
    <BaseLayer name="Satélite">
      <TileLayer
        url={LAYER_URLS.satellite}
        attribution="&copy; Esri"
      />
    </BaseLayer>
    <BaseLayer name="Terreno">
      <TileLayer
        url={LAYER_URLS.terrain}
        attribution='&copy; <a href="https://opentopomap.org">OpenTopoMap</a>'
      />
    </BaseLayer>
  </LayersControl>
);
