/**
 * Leaflet + bundlers: el icono por defecto usa rutas relativas que suelen romperse.
 * Quita el método interno _getIconUrl y fija URLs explícitas vía mergeOptions.
 *
 * Para URLs del proyecto: {@link patchLeafletDefaultMarkerIconsCdn} (TRAINING_MAP_CONFIG en api.ts).
 */
import L from 'leaflet';
import { TRAINING_MAP_CONFIG } from '../config/api';

export type LeafletDefaultMarkerUrls = {
    iconRetinaUrl: string;
    iconUrl: string;
    shadowUrl: string;
};

type LeafletDefaultIconProto = L.Icon.Default & { _getIconUrl?: () => string };

export function patchLeafletDefaultMarkerIcons(urls: LeafletDefaultMarkerUrls): void {
    const proto = L.Icon.Default.prototype as LeafletDefaultIconProto;
    delete proto._getIconUrl;
    L.Icon.Default.mergeOptions(urls);
}

/** Mismas URLs CDN Leaflet 1.7.1 centralizadas en config (no duplicar strings en componentes). */
export function patchLeafletDefaultMarkerIconsCdn(): void {
    patchLeafletDefaultMarkerIcons({
        iconRetinaUrl: TRAINING_MAP_CONFIG.MARKER_ICON_RETINA,
        iconUrl: TRAINING_MAP_CONFIG.MARKER_ICON,
        shadowUrl: TRAINING_MAP_CONFIG.MARKER_SHADOW,
    });
}
