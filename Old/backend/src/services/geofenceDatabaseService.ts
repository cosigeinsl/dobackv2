/**
 * 🗺️ SERVICIO DE BASE DE DATOS PARA GEOFENCES - BOMBEROS MADRID
 * Servicio completo para gestión de geofences con base de datos
 */


import { EventEmitter } from 'events';
import { Prisma, GeofenceType, GeofenceEventType } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { PostGISGeometryService } from './PostGISGeometryService';



interface GeofenceData {
    id?: string;
    externalId?: string;
    name: string;
    description?: string;
    tag?: string;
    type: 'POLYGON' | 'CIRCLE' | 'RECTANGLE';
    mode: 'CAR' | 'FOOT' | 'BIKE' | 'ALL';
    enabled: boolean;
    live: boolean;
    geometry: Record<string, unknown>;
    geometryCenter?: Record<string, unknown>;
    geometryRadius?: number;
    disallowedPrecedingTagSubstrings?: string[];
    ip?: string;
    organizationId: string;
}

interface GeofenceEventData {
    geofenceId: string;
    vehicleId: string;
    organizationId: string;
    type: 'ENTER' | 'EXIT' | 'INSIDE' | 'OUTSIDE';
    latitude: number;
    longitude: number;
    speed?: number;
    heading?: number;
    data?: Record<string, unknown>;
}

interface GeofenceQuery {
    organizationId: string;
    enabled?: boolean;
    type?: string;
    tag?: string;
    search?: string;
    limit?: number;
    offset?: number;
}

class GeofenceDatabaseService extends EventEmitter {
    private postgisService: PostGISGeometryService;

    constructor() {
        super();
        this.postgisService = new PostGISGeometryService(prisma);
    }

    /**
     * Crear una nueva geocerca
     */
    async createGeofence(data: GeofenceData): Promise<ReturnType<typeof prisma.geofence.create>> {
        try {
            logger.info(`[GeofenceDB] Creando geocerca: ${data.name}`);

            // ✅ Convertir geometría JSON a PostGIS
            let geometryPostgis: string | null = null;
            if (data.geometry) {
                geometryPostgis = await this.postgisService.convertJsonToPostGIS(data.geometry);
                logger.info(`[GeofenceDB] Geometría PostGIS generada: ${geometryPostgis ? 'SÍ' : 'NO'}`);
            }

            // ✅ Crear geocerca primero sin geometry_postgis
            const geofence = await prisma.geofence.create({
                data: {
                    externalId: data.externalId,
                    name: data.name,
                    description: data.description,
                    tag: data.tag,
                    type: data.type,
                    mode: data.mode,
                    enabled: data.enabled,
                    live: data.live,
                    geometry: data.geometry as Prisma.InputJsonValue,
                    geometryCenter: data.geometryCenter as Prisma.InputJsonValue,
                    geometryRadius: data.geometryRadius,
                    disallowedPrecedingTagSubstrings: data.disallowedPrecedingTagSubstrings,
                    ip: data.ip,
                    Organization: { connect: { id: data.organizationId } },
                    updatedAt: new Date()
                }
            });

            // ✅ Actualizar geometry_postgis usando consulta raw segura si existe
            if (geometryPostgis) {
                try {
                    // Validar formato de geometría PostGIS (debe ser WKT válido)
                    if (!geometryPostgis || typeof geometryPostgis !== 'string') {
                        logger.warn(`[GeofenceDB] Geometría PostGIS inválida (no es string), omitiendo: ${geofence.id}`);
                    } else if (geometryPostgis.trim().length === 0) {
                        logger.warn(`[GeofenceDB] Geometría PostGIS vacía, omitiendo: ${geofence.id}`);
                    } else if (geometryPostgis.includes("'") || geometryPostgis.includes(";") || geometryPostgis.includes("--")) {
                        logger.warn(`[GeofenceDB] Geometría PostGIS contiene caracteres peligrosos, omitiendo: ${geofence.id}`);
                    } else {
                        // Usar parámetros seguros con $executeRaw
                        await prisma.$executeRaw`
                            UPDATE "Geofence" 
                            SET geometry_postgis = ST_GeomFromText(${geometryPostgis}::text, 4326) 
                            WHERE id = ${geofence.id}
                        `;
                        logger.info(`[GeofenceDB] Geometría PostGIS actualizada para geocerca: ${geofence.id}`);
                    }
                } catch (error: unknown) {
                    const msg = error instanceof Error ? error.message : String(error);
                    logger.error(`[GeofenceDB] Error actualizando geometry_postgis para geocerca ${geofence.id}:`, {
                        error: msg,
                        geometryLength: geometryPostgis?.length,
                        geometryPreview: geometryPostgis?.substring(0, 50)
                    });
                    // No lanzar error, la geocerca ya está creada
                }
            }

            logger.info(`[GeofenceDB] Geocerca creada: ${geofence.id} (PostGIS: ${geometryPostgis ? 'SÍ' : 'NO'})`);
            this.emit('geofenceCreated', geofence);
            return geofence;
        } catch (error) {
            logger.error(`[GeofenceDB] Error creando geocerca:`, error);
            throw error;
        }
    }

    /**
     * Obtener geocerca por ID
     */
    async getGeofenceById(id: string, organizationId: string): Promise<Awaited<ReturnType<typeof prisma.geofence.findFirst>>> {
        try {
            const geofence = await prisma.geofence.findFirst({
                where: {
                    id,
                    organizationId
                },
                include: {
                    GeofenceEvent: {
                        orderBy: { timestamp: 'desc' },
                        take: 10
                    }
                }
            });

            return geofence;
        } catch (error) {
            logger.error(`[GeofenceDB] Error obteniendo geocerca ${id}:`, error);
            throw error;
        }
    }

    /**
     * Obtener todas las geocercas de una organización
     */
    async getGeofences(query: GeofenceQuery): Promise<{
        geofences: Awaited<ReturnType<typeof prisma.geofence.findMany>>;
        total: number;
        hasMore: boolean;
    }> {
        try {
            const {
                organizationId,
                enabled,
                type,
                tag,
                search,
                limit = 50,
                offset = 0
            } = query;

            const where: Prisma.GeofenceWhereInput & { OR?: unknown[] } = {
                organizationId
            };

            if (enabled !== undefined) {
                where.enabled = enabled;
            }

            if (type) {
                where.type = type as GeofenceType;
            }

            if (tag) {
                where.tag = tag;
            }

            if (search) {
                where.OR = [
                    { name: { contains: search, mode: 'insensitive' } },
                    { description: { contains: search, mode: 'insensitive' } }
                ];
            }

            const [geofences, total] = await Promise.all([
                prisma.geofence.findMany({
                    where,
                    include: {
                        _count: {
                            select: {
                                GeofenceEvent: true
                            }
                        }
                    },
                    orderBy: { createdAt: 'desc' },
                    take: limit,
                    skip: offset
                }),
                prisma.geofence.count({ where })
            ]);

            return {
                geofences,
                total,
                hasMore: offset + geofences.length < total
            };
        } catch (error) {
            logger.error(`[GeofenceDB] Error obteniendo geocercas:`, error);
            throw error;
        }
    }

    /**
     * Actualizar geocerca
     */
    async updateGeofence(id: string, organizationId: string, data: Partial<GeofenceData>): Promise<Awaited<ReturnType<typeof prisma.geofence.findFirst>>> {
        try {
            logger.info(`[GeofenceDB] Actualizando geocerca: ${id}`);

            // ✅ Convertir geometría JSON a PostGIS si se actualiza
            let geometryPostgis: string | null = null;
            if (data.geometry) {
                geometryPostgis = await this.postgisService.convertJsonToPostGIS(data.geometry);
                logger.info(`[GeofenceDB] Geometría PostGIS generada para actualización: ${geometryPostgis ? 'SÍ' : 'NO'}`);
            }

            const geofence = await prisma.geofence.updateMany({
                where: {
                    id,
                    organizationId
                },
                data: {
                    ...(data.name && { name: data.name }),
                    ...(data.description !== undefined && { description: data.description }),
                    ...(data.tag !== undefined && { tag: data.tag }),
                    ...(data.type && { type: data.type }),
                    ...(data.mode && { mode: data.mode }),
                    ...(data.enabled !== undefined && { enabled: data.enabled }),
                    ...(data.live !== undefined && { live: data.live }),
                    ...(data.geometry && { geometry: data.geometry as Prisma.InputJsonValue }),
                    ...(data.geometryCenter && { geometryCenter: data.geometryCenter as Prisma.InputJsonValue }),
                    ...(data.geometryRadius !== undefined && { geometryRadius: data.geometryRadius }),
                    ...(data.disallowedPrecedingTagSubstrings && { disallowedPrecedingTagSubstrings: data.disallowedPrecedingTagSubstrings }),
                    ...(data.ip && { ip: data.ip })
                // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Prisma Without<> discriminated union: dynamic spread of optional fields breaks strict type inference
                } as any
            });

            if (geofence.count === 0) {
                throw new Error('Geocerca no encontrada');
            }

            // ✅ Actualizar geometry_postgis si se generó nueva geometría
            if (geometryPostgis) {
                try {
                    if (!geometryPostgis || typeof geometryPostgis !== 'string' || geometryPostgis.trim().length === 0) {
                        logger.warn(`[GeofenceDB] Geometría PostGIS inválida para actualización, omitiendo: ${id}`);
                    } else if (geometryPostgis.includes("'") || geometryPostgis.includes(";") || geometryPostgis.includes("--")) {
                        logger.warn(`[GeofenceDB] Geometría PostGIS contiene caracteres peligrosos, omitiendo: ${id}`);
                    } else {
                        await prisma.$executeRaw`
                            UPDATE "Geofence" 
                            SET geometry_postgis = ST_GeomFromText(${geometryPostgis}::text, 4326) 
                            WHERE id = ${id} AND "organizationId" = ${organizationId}
                        `;
                        logger.info(`[GeofenceDB] Geometría PostGIS actualizada para geocerca: ${id}`);
                    }
                } catch (error: unknown) {
                    const msg = error instanceof Error ? error.message : String(error);
                    logger.error(`[GeofenceDB] Error actualizando geometry_postgis para geocerca ${id}:`, {
                        error: msg,
                        geometryLength: geometryPostgis?.length
                    });
                    // No lanzar error, la geocerca ya está actualizada
                }
            }

            const updatedGeofence = await this.getGeofenceById(id, organizationId);
            this.emit('geofenceUpdated', updatedGeofence);
            return updatedGeofence;
        } catch (error) {
            logger.error(`[GeofenceDB] Error actualizando geocerca ${id}:`, error);
            throw error;
        }
    }

    /**
     * Eliminar geocerca
     */
    async deleteGeofence(id: string, organizationId: string): Promise<boolean> {
        try {
            logger.info(`[GeofenceDB] Eliminando geocerca: ${id}`);

            const result = await prisma.geofence.deleteMany({
                where: {
                    id,
                    organizationId
                }
            });

            if (result.count === 0) {
                throw new Error('Geocerca no encontrada');
            }

            this.emit('geofenceDeleted', { id, organizationId });
            return true;
        } catch (error) {
            logger.error(`[GeofenceDB] Error eliminando geocerca ${id}:`, error);
            throw error;
        }
    }

    /**
     * Crear evento de geocerca
     */
    async createGeofenceEvent(data: GeofenceEventData): Promise<Awaited<ReturnType<typeof prisma.geofenceEvent.create>>> {
        try {
            const event = await prisma.geofenceEvent.create({
                data: {
                    Geofence: { connect: { id: data.geofenceId } },
                    Vehicle: { connect: { id: data.vehicleId } },
                    Organization: { connect: { id: data.organizationId } },
                    type: data.type,
                    timestamp: new Date(),
                    latitude: data.latitude,
                    longitude: data.longitude,
                    speed: data.speed,
                    heading: data.heading,
                    data: (data.data ?? undefined) as Prisma.InputJsonValue | undefined,
                    updatedAt: new Date()
                }
            });

            this.emit('geofenceEventCreated', event);
            return event;
        } catch (error) {
            logger.error(`[GeofenceDB] Error creando evento de geocerca:`, error);
            throw error;
        }
    }

    /**
     * Obtener eventos de geocerca
     */
    async getGeofenceEvents(filters: {
        geofenceId?: string;
        vehicleId?: string;
        organizationId: string;
        type?: string;
        startDate?: Date;
        endDate?: Date;
        limit?: number;
        offset?: number;
    }): Promise<{
        events: Awaited<ReturnType<typeof prisma.geofenceEvent.findMany>>;
        total: number;
        hasMore: boolean;
    }> {
        try {
            const {
                geofenceId,
                vehicleId,
                organizationId,
                type,
                startDate,
                endDate,
                limit = 100,
                offset = 0
            } = filters;

            const where: Prisma.GeofenceEventWhereInput & { timestamp?: Record<string, Date> } = {
                organizationId
            };

            if (geofenceId) {
                where.geofenceId = geofenceId;
            }

            if (vehicleId) {
                where.vehicleId = vehicleId;
            }

            if (type) {
                where.type = type as GeofenceEventType;
            }

            if (startDate || endDate) {
                where.timestamp = {};
                if (startDate) {
                    where.timestamp.gte = startDate;
                }
                if (endDate) {
                    where.timestamp.lte = endDate;
                }
            }

            const [events, total] = await Promise.all([
                prisma.geofenceEvent.findMany({
                    where,
                    include: {
                        Geofence: {
                            select: {
                                name: true,
                                type: true
                            }
                        }
                    },
                    orderBy: { timestamp: 'desc' },
                    take: limit,
                    skip: offset
                }),
                prisma.geofenceEvent.count({ where })
            ]);

            return {
                events,
                total,
                hasMore: offset + events.length < total
            };
        } catch (error) {
            logger.error(`[GeofenceDB] Error obteniendo eventos de geocerca:`, error);
            throw error;
        }
    }

    /**
     * Obtener estadísticas de geocercas
     */
    async getGeofenceStats(organizationId: string): Promise<{
        totalGeofences: number;
        activeGeofences: number;
        totalEvents: number;
        eventsByType: Record<string, number>;
        eventsLast24h: number;
        mostActiveGeofences: Array<{
            id: string;
            name: string;
            eventCount: number;
        }>;
    }> {
        try {
            const [
                totalGeofences,
                activeGeofences,
                totalEvents,
                eventsByType,
                eventsLast24h,
                mostActiveGeofences
            ] = await Promise.all([
                prisma.geofence.count({
                    where: { organizationId }
                }),
                prisma.geofence.count({
                    where: {
                        organizationId,
                        enabled: true
                    }
                }),
                prisma.geofenceEvent.count({
                    where: { organizationId }
                }),
                prisma.geofenceEvent.groupBy({
                    by: ['type'],
                    where: { organizationId },
                    _count: { type: true }
                }),
                prisma.geofenceEvent.count({
                    where: {
                        organizationId,
                        timestamp: {
                            gte: new Date(Date.now() - 24 * 60 * 60 * 1000)
                        }
                    }
                }),
                prisma.geofenceEvent.groupBy({
                    by: ['geofenceId'],
                    where: { organizationId },
                    _count: { geofenceId: true },
                    orderBy: { _count: { geofenceId: 'desc' } },
                    take: 5
                })
            ]);

            // Obtener nombres de geocercas más activas
            const geofenceNames = await prisma.geofence.findMany({
                where: {
                    id: { in: mostActiveGeofences.map(g => g.geofenceId) }
                },
                select: { id: true, name: true }
            });

            const geofenceNameMap = new Map(geofenceNames.map(g => [g.id, g.name]));

            return {
                totalGeofences,
                activeGeofences,
                totalEvents,
                eventsByType: eventsByType.reduce((acc, item) => {
                    acc[item.type] = item._count.type;
                    return acc;
                }, {} as Record<string, number>),
                eventsLast24h,
                mostActiveGeofences: mostActiveGeofences.map(g => ({
                    id: g.geofenceId,
                    name: geofenceNameMap.get(g.geofenceId) || 'Geocerca desconocida',
                    eventCount: g._count.geofenceId
                }))
            };
        } catch (error) {
            logger.error(`[GeofenceDB] Error obteniendo estadísticas:`, error);
            throw error;
        }
    }

    /**
     * Verificar si un vehículo está dentro de alguna geocerca
     */
    async checkVehicleInGeofences(
        vehicleId: string,
        organizationId: string,
        latitude: number,
        longitude: number
    ): Promise<{
        insideGeofences: Array<{
            geofenceId: string;
            geofenceName: string;
            type: string;
        }>;
        events: Awaited<ReturnType<typeof prisma.geofenceEvent.create>>[];
    }> {
        try {
            // Obtener todas las geocercas activas
            const geofences = await prisma.geofence.findMany({
                where: {
                    organizationId,
                    enabled: true
                }
            });

            const insideGeofences: Array<{ geofenceId: string; geofenceName: string; type: string }> = [];
            const events: Awaited<ReturnType<typeof prisma.geofenceEvent.create>>[] = [];

            // ✅ OPTIMIZACIÓN N+1: Identificar geocercas donde está el punto primero
            const geofencesInside: typeof geofences = [];
            for (const geofence of geofences) {
                let isInside = false;

                // Verificar si el punto está dentro de la geocerca
                if (geofence.type === 'CIRCLE' && geofence.geometryRadius && geofence.geometryCenter) {
                    const center = geofence.geometryCenter as { lat: number; lng: number };
                    const distance = this.calculateDistance(
                        [latitude, longitude],
                        [center.lat, center.lng]
                    );
                    isInside = distance <= geofence.geometryRadius;
                } else if (geofence.type === 'POLYGON' && geofence.geometry) {
                    const polygon = geofence.geometry as { coordinates: number[][] };
                    isInside = this.isPointInPolygon(
                        [latitude, longitude],
                        polygon.coordinates
                    );
                }

                if (isInside) {
                    insideGeofences.push({
                        geofenceId: geofence.id,
                        geofenceName: geofence.name,
                        type: geofence.type
                    });
                    geofencesInside.push(geofence);
                }
            }

            // ✅ OPTIMIZACIÓN N+1: Cargar todos los últimos eventos de una vez
            if (geofencesInside.length > 0) {
                const geofenceIds = geofencesInside.map(g => g.id);
                
                // Obtener el último evento para cada geocerca en una sola query
                const lastEvents = await prisma.$queryRaw<Array<{
                    geofenceId: string;
                    type: string;
                    timestamp: Date;
                }>>`
                    SELECT DISTINCT ON ("geofenceId")
                        "geofenceId",
                        type,
                        timestamp
                    FROM "GeofenceEvent"
                    WHERE "geofenceId" = ANY(${geofenceIds})
                      AND "vehicleId" = ${vehicleId}
                      AND "organizationId" = ${organizationId}
                    ORDER BY "geofenceId", timestamp DESC
                `.catch((): never[] => []);

                // Crear un mapa para acceso rápido
                const lastEventMap = new Map<string, { type: string; timestamp: Date }>();
                for (const event of lastEvents) {
                    lastEventMap.set(event.geofenceId, { type: event.type, timestamp: event.timestamp });
                }

                // Procesar eventos de entrada
                for (const geofence of geofencesInside) {
                    const lastEvent = lastEventMap.get(geofence.id);

                    if (!lastEvent || lastEvent.type === 'EXIT') {
                        const event = await this.createGeofenceEvent({
                            geofenceId: geofence.id,
                            vehicleId,
                            organizationId,
                            type: 'ENTER',
                            latitude,
                            longitude
                        });
                        events.push(event);
                    }
                }
            }

            return {
                insideGeofences,
                events
            };
        } catch (error) {
            logger.error(`[GeofenceDB] Error verificando geocercas:`, error);
            throw error;
        }
    }

    /**
     * Calcular distancia entre dos puntos
     */
    private calculateDistance(point1: [number, number], point2: [number, number]): number {
        const R = 6371000; // Radio de la Tierra en metros
        const [lat1, lng1] = point1;
        const [lat2, lng2] = point2;

        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLng = (lng2 - lng1) * Math.PI / 180;

        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);

        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        return R * c;
    }

    /**
     * Verificar si un punto está dentro de un polígono
     */
    private isPointInPolygon(point: [number, number], polygon: number[][]): boolean {
        const [x, y] = point;
        let inside = false;

        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
            const [xi, yi] = polygon[i];
            const [xj, yj] = polygon[j];

            if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) {
                inside = !inside;
            }
        }

        return inside;
    }

    /**
     * Obtener métricas de rendimiento
     */
    async getPerformanceMetrics(): Promise<{
        totalGeofences: number;
        totalEvents: number;
        avgEventsPerGeofence: number;
        lastActivity: Date | null;
    }> {
        try {
            const [totalGeofences, totalEvents, lastEvent] = await Promise.all([
                prisma.geofence.count(),
                prisma.geofenceEvent.count(),
                prisma.geofenceEvent.findFirst({
                    orderBy: { timestamp: 'desc' },
                    select: { timestamp: true }
                })
            ]);

            return {
                totalGeofences,
                totalEvents,
                avgEventsPerGeofence: totalGeofences > 0 ? totalEvents / totalGeofences : 0,
                lastActivity: lastEvent?.timestamp || null
            };
        } catch (error) {
            logger.error(`[GeofenceDB] Error obteniendo métricas:`, error);
            throw error;
        }
    }
}

export const geofenceDatabaseService = new GeofenceDatabaseService();
export default geofenceDatabaseService;
