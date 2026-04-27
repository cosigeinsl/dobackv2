import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { PostGISGeometryService } from '../PostGISGeometryService';

export interface GeofenceEvent {
    geofenceId: string;
    geofenceName: string;
    type: 'ENTER' | 'EXIT';
    timestamp: Date;
    lat: number;
    lon: number;
}

export class GeofenceDetectorService {
    /**
     * ✅ OPTIMIZADO: Detectar eventos de geocerca usando batch geoespacial
     * Antes: N*M queries (N puntos × M geocercas)
     * Ahora: 1 query PostGIS con unnest + JOIN
     */
    async detectGeofenceEvents(
        sessionId: string,
        points: Array<{ lat: number; lon: number; timestamp: Date }>
    ): Promise<GeofenceEvent[]> {
        try {
            const session = await prisma.session.findUnique({
                where: { id: sessionId },
                select: { organizationId: true }
            });

            if (!session) {
                throw new Error(`Sesión ${sessionId} no encontrada`);
            }

            if (points.length === 0) {
                logger.debug(`No hay puntos GPS para procesar en sesión ${sessionId}`);
                return [];
            }

            const geofences = await prisma.$queryRaw<Array<{
                id: string;
                name: string;
                type: string;
            }>>`
                SELECT DISTINCT
                    g.id,
                    g.name,
                    g.type
                FROM "Geofence" g
                WHERE g."organizationId" = ${session.organizationId}
                  AND g.enabled = true
                  AND g.geometry_postgis IS NOT NULL
            `;

            if (geofences.length === 0) {
                logger.debug(`No hay geocercas habilitadas para organización ${session.organizationId}`);
                return [];
            }

            logger.debug(`${geofences.length} geocercas habilitadas, procesando ${points.length} puntos GPS`);

            // ✅ BATCH OPTIMIZATION: Obtener todas las geocercas para todos los puntos en UNA query
            const postGISService = new PostGISGeometryService();
            const pointsForBatch = points.map(p => ({ lat: p.lat, lon: p.lon }));
            const geofenceMap = await postGISService.batchFindAllGeofencesForPoints(
                pointsForBatch,
                session.organizationId
            );

            // Crear mapa de geofenceId -> name
            const geofenceNameMap = new Map(geofences.map(g => [g.id, g.name]));

            // Inicializar estado
            const stateMap = new Map<string, boolean>();
            for (const geofence of geofences) {
                stateMap.set(geofence.id, false);
            }

            // Procesar puntos y detectar transiciones
            const events: GeofenceEvent[] = [];
            for (let i = 0; i < points.length; i++) {
                const point = points[i];
                const pointGeofenceIds = geofenceMap.get(i) || [];
                const pointGeofenceSet = new Set(pointGeofenceIds);

                // Detectar entradas (geocercas donde no estaba y ahora sí)
                for (const geofenceId of pointGeofenceIds) {
                    const wasInside = stateMap.get(geofenceId) || false;
                    if (!wasInside) {
                        stateMap.set(geofenceId, true);
                        events.push({
                            geofenceId,
                            geofenceName: geofenceNameMap.get(geofenceId) || 'Unknown',
                            type: 'ENTER',
                            timestamp: point.timestamp,
                            lat: point.lat,
                            lon: point.lon
                        });
                    }
                }

                // Detectar salidas (geocercas donde estaba y ahora no)
                for (const geofence of geofences) {
                    const wasInside = stateMap.get(geofence.id) || false;
                    const isInside = pointGeofenceSet.has(geofence.id);
                    if (wasInside && !isInside) {
                        stateMap.set(geofence.id, false);
                        events.push({
                            geofenceId: geofence.id,
                            geofenceName: geofence.name,
                            type: 'EXIT',
                            timestamp: point.timestamp,
                            lat: point.lat,
                            lon: point.lon
                        });
                    }
                }
            }

            logger.info(`Detectados ${events.length} eventos de geocerca para sesión ${sessionId}`);
            return events;

        } catch (error: unknown) {
            logger.error('Error detectando eventos de geocerca:', error);
            return [];
        }
    }
}

export const geofenceDetectorService = new GeofenceDetectorService();

