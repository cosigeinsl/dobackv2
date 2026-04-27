/**
 * Servicio unificado de captura de mapas para PDF y exportación.
 * Centraliza html2canvas + fallbacks (dom-to-image) en un único punto para
 * SpeedAnalysisTab, BlackSpotsTab, useRouteExportFunction y el servicio de PDF.
 */

import { logger } from '../utils/logger';
import { captureMethod2_DomToImage } from '../utils/mapCaptureMethods';

export interface CaptureMapOptions {
    /** Escala del canvas (por defecto 2 para mejor resolución) */
    scale?: number;
    /** Tiempo de espera antes de capturar en ms (por defecto 1500) */
    waitMs?: number;
    /** Color de fondo (por defecto #ffffff) */
    backgroundColor?: string;
    /** Usar CORS para tiles externos */
    useCORS?: boolean;
    /** Permitir contenido "tainted" si es necesario */
    allowTaint?: boolean;
    /** Ancho sugerido si el elemento no tiene dimensiones */
    width?: number;
    /** Alto sugerido si el elemento no tiene dimensiones */
    height?: number;
}

const DEFAULT_OPTIONS: Required<CaptureMapOptions> = {
    scale: 2,
    waitMs: 1500,
    backgroundColor: '#ffffff',
    useCORS: true,
    allowTaint: true,
    width: 1200,
    height: 800
};

/**
 * Captura un elemento de mapa (p. ej. .leaflet-container) como imagen base64.
 * Prueba html2canvas primero; si falla, usa dom-to-image como fallback.
 * Único punto de uso para ajustes de CORS, timeouts y calidad.
 */
export async function captureMapElement(
    element: HTMLElement | null,
    options: CaptureMapOptions = {}
): Promise<string | null> {
    if (!element) {
        logger.warn('captureMapElement: elemento nulo');
        return null;
    }

    const opts = { ...DEFAULT_OPTIONS, ...options };

    try {
        await new Promise(resolve => setTimeout(resolve, opts.waitMs));
    } catch (e) {
        logger.warn('captureMapElement: error en espera inicial', { e });
    }

    // 1) Intentar html2canvas (más común y suficiente en muchos entornos)
    try {
        const html2canvas = (await import('html2canvas')).default;
        const canvas = await html2canvas(element, {
            scale: opts.scale,
            useCORS: opts.useCORS,
            allowTaint: opts.allowTaint,
            backgroundColor: opts.backgroundColor,
            logging: false,
            ignoreElements: (el) => {
                const htmlEl = el as HTMLElement;
                return !!(htmlEl.closest?.('.leaflet-control-container') || htmlEl.closest?.('.leaflet-control'));
            }
        });
        const dataUrl = canvas.toDataURL('image/png');
        if (dataUrl && dataUrl.length > 100) {
            logger.info('Mapa capturado con html2canvas', { size: dataUrl.length });
            return dataUrl;
        }
    } catch (error: unknown) {
        logger.warn('captureMapElement: html2canvas falló, intentando dom-to-image', { error });
    }

    // 2) Fallback: dom-to-image (reutiliza mapCaptureMethods)
    try {
        const result = await captureMethod2_DomToImage([], [], {
            mapElement: element,
            width: opts.width,
            height: opts.height
        });
        if (result && result.length > 100) {
            logger.info('Mapa capturado con dom-to-image', { size: result.length });
            return result;
        }
    } catch (error: unknown) {
        logger.warn('captureMapElement: dom-to-image falló', { error });
    }

    return null;
}
