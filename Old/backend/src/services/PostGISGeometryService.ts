import { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../lib/prisma';
import { logger } from '../utils/logger';

export class PostGISGeometryService {
    private prisma: PrismaClient;

    constructor(prisma?: PrismaClient) {
        this.prisma = prisma ?? defaultPrisma;
    }

    /**
     * Convierte geometría JSON a formato PostGIS
     */
    async convertJsonToPostGIS(geometry: {
        type?: string;
        coordinates?: unknown;
        center?: { lat: number; lon: number };
        radius?: number;
    } | null | undefined): Promise<string | null> {
        try {
            if (!geometry || typeof geometry !== 'object') {
                return null;
            }

            const { type, coordinates, center, radius } = geometry;

            if (type === 'Circle' && center && radius) {
                // Convertir círculo a polígono usando PostGIS
                const result = await this.prisma.$queryRaw<Array<{ geom: string }>>`
          SELECT ST_AsText(
            ST_Buffer(
              ST_SetSRID(ST_MakePoint(${center.lon}, ${center.lat}), 4326)::geography,
              ${radius},
              32
            )::geometry
          ) as geom
        `;

                return result[0]?.geom || null;
            }

            if (type === 'Polygon' && coordinates) {
                // Convertir GeoJSON Polygon a PostGIS
                const result = await this.prisma.$queryRaw<Array<{ geom: string }>>`
          SELECT ST_AsText(ST_GeomFromGeoJSON(${JSON.stringify(geometry)})) as geom
        `;

                return result[0]?.geom || null;
            }

            return null;
        } catch (error) {
            logger.error('Error convirtiendo geometría a PostGIS:', error);
            return null;
        }
    }

    /**
     * Verifica si un punto está dentro de una zona usando PostGIS
     */
    async isPointInZone(
        pointLon: number,
        pointLat: number,
        zoneId: string,
        organizationId: string
    ): Promise<boolean> {
        try {
            const result = await this.prisma.$queryRaw<Array<{ is_inside: boolean }>>`
        SELECT ST_Contains(
          z.geometry_postgis,
          ST_SetSRID(ST_Point(${pointLon}, ${pointLat}), 4326)
        ) as is_inside
        FROM "Zone" z
        WHERE z.id = ${zoneId} 
        AND z."organizationId" = ${organizationId}
        AND z.geometry_postgis IS NOT NULL
      `;

            return result[0]?.is_inside || false;
        } catch (error) {
            logger.error('Error verificando punto en zona:', error);
            return false;
        }
    }

    /**
     * ✅ OPTIMIZACIÓN N+1: Verifica un punto contra todas las zonas en una sola query
     * Retorna la primera zona que contiene el punto, ordenada por prioridad (PARK > WORKSHOP > SENSITIVE)
     */
    async findZoneForPoint(
        pointLon: number,
        pointLat: number,
        organizationId: string
    ): Promise<{ id: string; type: string } | null> {
        try {
            const result = await this.prisma.$queryRaw<Array<{ id: string; type: string }>>`
                SELECT 
                    z.id,
                    z.type
                FROM "Zone" z
                WHERE z."organizationId" = ${organizationId}
                  AND z.geometry_postgis IS NOT NULL
                  AND ST_Contains(
                      z.geometry_postgis,
                      ST_SetSRID(ST_Point(${pointLon}, ${pointLat}), 4326)
                  )
                ORDER BY 
                    CASE z.type
                        WHEN 'PARK' THEN 1
                        WHEN 'WORKSHOP' THEN 2
                        WHEN 'SENSITIVE' THEN 3
                        ELSE 4
                    END
                LIMIT 1
            `;

            return result[0] || null;
        } catch (error) {
            logger.error('Error encontrando zona para punto:', error);
            return null;
        }
    }

    /**
     * Verifica si un punto está dentro de un parque usando PostGIS
     */
    async isPointInPark(
        pointLon: number,
        pointLat: number,
        parkId: string,
        organizationId: string
    ): Promise<boolean> {
        try {
            const result = await this.prisma.$queryRaw<Array<{ is_inside: boolean }>>`
        SELECT ST_Contains(
          p.geometry_postgis,
          ST_SetSRID(ST_Point(${pointLon}, ${pointLat}), 4326)
        ) as is_inside
        FROM "Park" p
        WHERE p.id = ${parkId} 
        AND p."organizationId" = ${organizationId}
        AND p.geometry_postgis IS NOT NULL
      `;

            return result[0]?.is_inside || false;
        } catch (error) {
            logger.error('Error verificando punto en parque:', error);
            return false;
        }
    }

    /**
     * Encuentra todas las zonas que contienen un punto
     */
    async findZonesContainingPoint(
        pointLon: number,
        pointLat: number,
        organizationId: string
    ): Promise<Array<{ id: string; name: string; type: string }>> {
        try {
            const result = await this.prisma.$queryRaw<Array<{ id: string; name: string; type: string }>>`
        SELECT 
          z.id,
          z.name,
          z.type
        FROM "Zone" z
        WHERE ST_Contains(
          z.geometry_postgis,
          ST_SetSRID(ST_Point(${pointLon}, ${pointLat}), 4326)
        )
        AND z."organizationId" = ${organizationId}
        AND z.geometry_postgis IS NOT NULL
      `;

            return result;
        } catch (error) {
            logger.error('Error encontrando zonas que contienen punto:', error);
            return [];
        }
    }

    /**
     * Encuentra todos los parques que contienen un punto
     */
    async findParksContainingPoint(
        pointLon: number,
        pointLat: number,
        organizationId: string
    ): Promise<Array<{ id: string; name: string; identifier: string }>> {
        try {
            const result = await this.prisma.$queryRaw<Array<{ id: string; name: string; identifier: string }>>`
        SELECT 
          p.id,
          p.name,
          p.identifier
        FROM "Park" p
        WHERE ST_Contains(
          p.geometry_postgis,
          ST_SetSRID(ST_Point(${pointLon}, ${pointLat}), 4326)
        )
        AND p."organizationId" = ${organizationId}
        AND p.geometry_postgis IS NOT NULL
      `;

            return result;
        } catch (error) {
            logger.error('Error encontrando parques que contienen punto:', error);
            return [];
        }
    }

    /**
     * Calcula la distancia entre dos puntos en metros
     */
    async calculateDistance(
        lon1: number,
        lat1: number,
        lon2: number,
        lat2: number
    ): Promise<number> {
        try {
            const result = await this.prisma.$queryRaw<Array<{ distance: number }>>`
        SELECT ST_Distance(
          ST_SetSRID(ST_MakePoint(${lon1}, ${lat1}), 4326)::geography,
          ST_SetSRID(ST_MakePoint(${lon2}, ${lat2}), 4326)::geography
        ) as distance
      `;

            return result[0]?.distance || 0;
        } catch (error) {
            logger.error('Error calculando distancia:', error);
            return 0;
        }
    }

    /**
     * BATCH N+1 FIX: Resuelve la zona para múltiples puntos GPS en una sola query PostGIS.
     * Usa unnest para hacer un spatial join en una sola pasada.
     * @returns Map<index, { id, type, name }> — los índices sin zona no aparecen en el Map
     */
    async batchFindZonesForPoints(
        points: Array<{ lat: number; lon: number }>,
        organizationId: string
    ): Promise<Map<number, { id: string; type: string; name: string }>> {
        const result = new Map<number, { id: string; type: string; name: string }>();

        if (points.length === 0) return result;

        try {
            // Construir arrays de lats/lons en el orden original para preservar el índice
            const lats = points.map(p => p.lat);
            const lons = points.map(p => p.lon);

            // Un solo spatial join: para cada punto devuelve la zona de mayor prioridad
            // DISTINCT ON (ord) garantiza un resultado por índice, ORDER BY prioridad
            const rows = await this.prisma.$queryRaw<Array<{
                ord: number;
                id: string;
                type: string;
                name: string;
            }>>`
                SELECT DISTINCT ON (pts.ord)
                    (pts.ord - 1)::int AS ord,
                    z.id,
                    z.type,
                    z.name
                FROM unnest(
                    ${lats}::float8[],
                    ${lons}::float8[]
                ) WITH ORDINALITY AS pts(lat, lon, ord)
                JOIN "Zone" z
                  ON z."organizationId" = ${organizationId}
                 AND z.geometry_postgis IS NOT NULL
                 AND ST_Contains(
                     z.geometry_postgis,
                     ST_SetSRID(ST_MakePoint(pts.lon, pts.lat), 4326)
                 )
                ORDER BY pts.ord,
                    CASE z.type
                        WHEN 'PARK'      THEN 1
                        WHEN 'WORKSHOP'  THEN 2
                        WHEN 'SENSITIVE' THEN 3
                        ELSE 4
                    END
            `;

            for (const row of rows) {
                result.set(row.ord, { id: row.id, type: row.type, name: row.name });
            }
        } catch (error) {
            logger.error('[PostGIS] Error en batchFindZonesForPoints:', error);
            // Devolver mapa vacío — el caller usará 'fuera' para todos los puntos
        }

        return result;
    }

    /**
     * BATCH N+1 FIX: Resuelve el contexto de geocercas (parque + taller) para múltiples
     * puntos GPS en dos queries (una para parques, otra para talleres) en lugar de
     * 3 queries × N puntos.
     * @returns Map<index, { enParque, enTaller }>
     */
    async batchFindGeofenceContextForPoints(
        points: Array<{ lat: number; lon: number }>,
        organizationId: string,
        opts?: { toleranceMeters?: number }
    ): Promise<Map<number, { enParque: boolean; enTaller: boolean }>> {
        const result = new Map<number, { enParque: boolean; enTaller: boolean }>();

        if (points.length === 0) return result;

        const tol = opts?.toleranceMeters ?? 30;
        const orgId = String(organizationId);

        try {
            const lats = points.map(p => p.lat);
            const lons = points.map(p => p.lon);

            // Query 1: parques (Geofence con tag PARQUE* + tolerancia + tabla Park como fallback)
            const parquesRows = await this.prisma.$queryRaw<Array<{ ord: number }>>`
                SELECT DISTINCT (pts.ord - 1)::int AS ord
                FROM unnest(${lats}::float8[], ${lons}::float8[]) WITH ORDINALITY AS pts(lat, lon, ord)
                WHERE EXISTS (
                    SELECT 1 FROM "Geofence" g
                    WHERE g."organizationId" = ${orgId}
                      AND g.enabled = true
                      AND (UPPER(TRIM(COALESCE(g.tag, ''))) = 'PARQUE'
                           OR UPPER(TRIM(COALESCE(g.tag, ''))) LIKE 'PARQUE%')
                      AND (g.geometry_postgis IS NOT NULL OR g.geometry IS NOT NULL)
                      AND (
                          ST_Contains(
                              COALESCE(g.geometry_postgis, ST_SetSRID(ST_GeomFromGeoJSON(g.geometry::text), 4326)),
                              ST_SetSRID(ST_MakePoint(pts.lon, pts.lat), 4326)
                          )
                          OR ST_DWithin(
                              COALESCE(g.geometry_postgis, ST_SetSRID(ST_GeomFromGeoJSON(g.geometry::text), 4326))::geography,
                              ST_SetSRID(ST_MakePoint(pts.lon, pts.lat), 4326)::geography,
                              ${tol}
                          )
                      )
                )
                OR EXISTS (
                    SELECT 1 FROM "Park" p
                    WHERE p."organizationId" = ${orgId}
                      AND p.geometry IS NOT NULL
                      AND ST_Contains(
                          ST_SetSRID(ST_GeomFromGeoJSON(p.geometry::text), 4326),
                          ST_SetSRID(ST_MakePoint(pts.lon, pts.lat), 4326)
                      )
                )
            `;

            // Query 2: talleres
            const talleresRows = await this.prisma.$queryRaw<Array<{ ord: number }>>`
                SELECT DISTINCT (pts.ord - 1)::int AS ord
                FROM unnest(${lats}::float8[], ${lons}::float8[]) WITH ORDINALITY AS pts(lat, lon, ord)
                WHERE EXISTS (
                    SELECT 1 FROM "Geofence" g
                    WHERE g."organizationId" = ${orgId}
                      AND g.enabled = true
                      AND UPPER(g.tag) = 'TALLER'
                      AND (g.geometry_postgis IS NOT NULL OR g.geometry IS NOT NULL)
                      AND ST_Contains(
                          COALESCE(g.geometry_postgis, ST_SetSRID(ST_GeomFromGeoJSON(g.geometry::text), 4326)),
                          ST_SetSRID(ST_MakePoint(pts.lon, pts.lat), 4326)
                      )
                )
            `;

            const parquesSet = new Set(parquesRows.map(r => r.ord));
            const talleresSet = new Set(talleresRows.map(r => r.ord));

            for (let i = 0; i < points.length; i++) {
                result.set(i, {
                    enParque: parquesSet.has(i),
                    enTaller: talleresSet.has(i)
                });
            }
        } catch (error) {
            logger.error('[PostGIS] Error en batchFindGeofenceContextForPoints:', error);
            // Devolver mapa vacío — el caller tomará valores por defecto
        }

        return result;
    }

    /**
     * BATCH N+1 FIX: Resuelve TODAS las geocercas que contienen cada punto GPS.
     * Devuelve un mapa donde cada índice de punto tiene un array de IDs de geocercas que lo contienen.
     * @returns Map<index, string[]> — array de geofenceIds que contienen el punto
     */
    async batchFindAllGeofencesForPoints(
        points: Array<{ lat: number; lon: number }>,
        organizationId: string
    ): Promise<Map<number, string[]>> {
        const result = new Map<number, string[]>();

        if (points.length === 0) return result;

        const lats = points.map(p => p.lat);
        const lons = points.map(p => p.lon);

        try {
            const rows = await this.prisma.$queryRaw<Array<{ ord: number; geofenceId: string }>>`
                SELECT (pts.ord - 1)::int AS ord, g.id AS "geofenceId"
                FROM unnest(${lats}::float8[], ${lons}::float8[]) WITH ORDINALITY AS pts(lat, lon, ord)
                JOIN "Geofence" g
                  ON g."organizationId" = ${organizationId}
                 AND g.enabled = true
                 AND g.geometry_postgis IS NOT NULL
                 AND ST_Contains(
                     g.geometry_postgis,
                     ST_SetSRID(ST_MakePoint(pts.lon, pts.lat), 4326)
                 )
            `;

            for (const row of rows) {
                const existing = result.get(row.ord) || [];
                existing.push(row.geofenceId);
                result.set(row.ord, existing);
            }

            for (let i = 0; i < points.length; i++) {
                if (!result.has(i)) {
                    result.set(i, []);
                }
            }
        } catch (error) {
            logger.error('[PostGIS] Error en batchFindAllGeofencesForPoints:', error);
        }

        return result;
    }

    /**
     * Encuentra zonas dentro de un radio de un punto
     */
    async findZonesInRadius(
        centerLon: number,
        centerLat: number,
        radiusMeters: number,
        organizationId: string
    ): Promise<Array<{ id: string; name: string; type: string; distance: number }>> {
        try {
            const result = await this.prisma.$queryRaw<Array<{ id: string; name: string; type: string; distance: number }>>`
        SELECT
          z.id,
          z.name,
          z.type,
          ST_Distance(
            z.geometry_postgis::geography,
            ST_SetSRID(ST_MakePoint(${centerLon}, ${centerLat}), 4326)::geography
          ) as distance
        FROM "Zone" z
        WHERE ST_DWithin(
          z.geometry_postgis::geography,
          ST_SetSRID(ST_MakePoint(${centerLon}, ${centerLat}), 4326)::geography,
          ${radiusMeters}
        )
        AND z."organizationId" = ${organizationId}
        AND z.geometry_postgis IS NOT NULL
        ORDER BY distance ASC
      `;

            return result;
        } catch (error) {
            logger.error('Error encontrando zonas en radio:', error);
            return [];
        }
    }

    /**
     * Migra geometrías existentes a PostGIS
     */
    async migrateExistingGeometries(): Promise<{ success: number; errors: number }> {
        let success = 0;
        let errors = 0;

        try {
            // Migrar parques
            const parks = await this.prisma.park.findMany({
                where: { geometry_postgis: null },
                select: { id: true, geometry: true }
            });

            for (const park of parks) {
                try {
                    const postgisGeom = await this.convertJsonToPostGIS(park.geometry as { type?: string; coordinates?: unknown; center?: { lat: number; lon: number; }; radius?: number; });
                    if (postgisGeom) {
                        await this.prisma.park.update({
                            where: { id: park.id },
                            data: { geometry_postgis: postgisGeom }
                        });
                        success++;
                    }
                } catch (error) {
                    logger.error(`Error migrando parque ${park.id}:`, error);
                    errors++;
                }
            }

            // Migrar zonas
            const zones = await this.prisma.zone.findMany({
                where: { geometry_postgis: null },
                select: { id: true, geometry: true }
            });

            for (const zone of zones) {
                try {
                    const postgisGeom = await this.convertJsonToPostGIS(zone.geometry as { type?: string; coordinates?: unknown; center?: { lat: number; lon: number; }; radius?: number; });
                    if (postgisGeom) {
                        await this.prisma.zone.update({
                            where: { id: zone.id },
                            data: { geometry_postgis: postgisGeom }
                        });
                        success++;
                    }
                } catch (error) {
                    logger.error(`Error migrando zona ${zone.id}:`, error);
                    errors++;
                }
            }

            logger.info(`Migración completada: ${success} exitosas, ${errors} errores`);
        } catch (error) {
            logger.error('Error en migración masiva:', error);
        }

        return { success, errors };
    }
} 