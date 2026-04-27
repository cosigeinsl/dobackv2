/**
 * PDF Engine — Static Map Generator
 *
 * Fachada pública para generar mapas estáticos.
 * Garantiza que SIEMPRE devuelve un Buffer válido (nunca null, nunca blanco).
 */

import { generateRouteMapImage, generateDualRouteMapImage } from './tileComposer';
import type { RouteMapConfig, DualRouteMapConfig } from '../types';
import { logger } from '../../utils/logger';

export class StaticMapGenerator {
    /**
     * Generate a single-route map with events.
     * ALWAYS returns a valid PNG Buffer.
     */
    static async generateRouteMap(config: RouteMapConfig): Promise<Buffer> {
        logger.info('StaticMapGenerator: generating route map', {
            pointCount: config.gpsPoints.length,
            eventCount: config.events?.length ?? 0,
        });

        return generateRouteMapImage({
            gpsPoints: config.gpsPoints,
            events: config.events,
            width: config.width ?? 800,
            height: config.height ?? 400,
            showStartEndMarkers: config.showStartEndMarkers ?? true,
        });
    }

    /**
     * Generate a dual-route comparison map.
     * ALWAYS returns a valid PNG Buffer.
     */
    static async generateDualRouteMap(config: DualRouteMapConfig): Promise<Buffer> {
        logger.info('StaticMapGenerator: generating dual route map', {
            pointCountA: config.routeA.points.length,
            pointCountB: config.routeB.points.length,
        });

        return generateDualRouteMapImage({
            routeA: config.routeA,
            routeB: config.routeB,
            events: config.events,
            width: config.width ?? 800,
            height: config.height ?? 400,
        });
    }
}
