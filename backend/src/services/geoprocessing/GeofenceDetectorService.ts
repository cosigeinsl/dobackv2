import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { multiPolygon, point, polygon } from '@turf/helpers';
import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';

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
     * ✅ MEJORADO: Verificar cada punto GPS individualmente con PostGIS
     * Reemplaza el método anterior que filtraba con LineString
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

            // ✅ MEJORADO: Obtener todas las geocercas habilitadas (sin filtrar por LineString)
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

            logger.debug(`${geofences.length} geocercas habilitadas encontradas, verificando ${points.length} puntos GPS`);

            // ✅ MEJORADO: Para cada geocerca, verificar cada punto GPS con PostGIS
            const events: GeofenceEvent[] = [];
            const stateMap = new Map<string, boolean>(); // geofenceId -> wasInside

            // Inicializar estado inicial para cada geocerca
            for (const geofence of geofences) {
                stateMap.set(geofence.id, false);
            }

            // Procesar puntos en batches para optimizar consultas
            const BATCH_SIZE = 50;
            for (let i = 0; i < points.length; i += BATCH_SIZE) {
                const batch = points.slice(i, i + BATCH_SIZE);
                
                // Para cada geocerca, verificar batch de puntos
                for (const geofence of geofences) {
                    let wasInside = stateMap.get(geofence.id) || false;
                    
                    // Verificar batch de puntos con PostGIS
                    const batchResults = await this.checkBatchPointsInGeofence(
                        geofence.id,
                        batch,
                        session.organizationId
                    );

                    // Detectar transiciones
                    for (let j = 0; j < batch.length; j++) {
                        const point = batch[j];
                        const isInside = batchResults[j];

                        // Detectar entrada
                        if (isInside && !wasInside) {
                            events.push({
                                geofenceId: geofence.id,
                                geofenceName: geofence.name,
                                type: 'ENTER',
                                timestamp: point.timestamp,
                                lat: point.lat,
                                lon: point.lon
                            });
                        }

                        // Detectar salida
                        if (!isInside && wasInside) {
                            events.push({
                                geofenceId: geofence.id,
                                geofenceName: geofence.name,
                                type: 'EXIT',
                                timestamp: point.timestamp,
                                lat: point.lat,
                                lon: point.lon
                            });
                        }

                        wasInside = isInside;
                    }

                    // Persistir estado final para la siguiente tanda
                    stateMap.set(geofence.id, wasInside);
                }
            }

            logger.info(`Detectados ${events.length} eventos de geocerca para sesión ${sessionId}`);

            return events;

        } catch (error: unknown) {
            logger.error('Error detectando eventos de geocerca:', error);
            return [];
        }
    }

    /**
     * ✅ NUEVO: Verificar batch de puntos GPS contra una geocerca usando PostGIS
     * Optimizado: verifica múltiples puntos en paralelo
     */
    private async checkBatchPointsInGeofence(
        geofenceId: string,
        points: Array<{ lat: number; lon: number; timestamp: Date }>,
        organizationId: string
    ): Promise<boolean[]> {
        try {
            // Verificar todos los puntos en paralelo para mejor rendimiento
            const promises = points.map(point => 
                prisma.$queryRaw<Array<{ is_inside: boolean }>>`
                    SELECT ST_Contains(
                        g.geometry_postgis,
                        ST_SetSRID(ST_MakePoint(${point.lon}, ${point.lat}), 4326)
                    ) as is_inside
                    FROM "Geofence" g
                    WHERE g.id = ${geofenceId}
                      AND g."organizationId" = ${organizationId}
                      AND g.geometry_postgis IS NOT NULL
                `
            );

            const results = await Promise.all(promises);
            
            // Extraer resultados
            return results.map(r => r[0]?.is_inside || false);

        } catch (error) {
            logger.error(`Error verificando batch de puntos para geocerca ${geofenceId}:`, error);
            // Fallback: verificar punto por punto secuencialmente
            return await this.checkPointsIndividually(geofenceId, points, organizationId);
        }
    }

    /**
     * ✅ NUEVO: Fallback: verificar puntos individualmente
     */
    private async checkPointsIndividually(
        geofenceId: string,
        points: Array<{ lat: number; lon: number; timestamp: Date }>,
        organizationId: string
    ): Promise<boolean[]> {
        const results: boolean[] = [];
        
        for (const point of points) {
            try {
                const result = await prisma.$queryRaw<Array<{ is_inside: boolean }>>`
                    SELECT ST_Contains(
                        g.geometry_postgis,
                        ST_SetSRID(ST_MakePoint(${point.lon}, ${point.lat}), 4326)
                    ) as is_inside
                    FROM "Geofence" g
                    WHERE g.id = ${geofenceId}
                      AND g."organizationId" = ${organizationId}
                      AND g.geometry_postgis IS NOT NULL
                `;
                
                results.push(result[0]?.is_inside || false);
            } catch (error) {
                logger.error(`Error verificando punto individual:`, error);
                results.push(false);
            }
        }
        
        return results;
    }
}

export const geofenceDetectorService = new GeofenceDetectorService();

