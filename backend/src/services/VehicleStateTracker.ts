import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { redisPubSub } from './RedisPubSubService';
import { redisService } from './redisService';
import { CC_REDIS_CHANNELS, VehiclePosition } from '../types/commandCenter';

const VEHICLE_STATE_CACHE_PREFIX = 'vehicle:state:';
const CACHE_TTL_SECONDS = 3600; // 1 hora

export interface VehicleStatePosition {
    latitude: number;
    longitude: number;
    altitude?: number | null;
    timestamp?: Date | null;
}

export interface VehicleState {
    vehicleId: string;
    lastState: number | null;
    lastSeenAt: Date | null;
    lastPosition: VehicleStatePosition | null;
    lastGeofenceId: string | null;
    inferred: boolean;
}

interface VehicleStateOptions {
    forceReload?: boolean;
}

const DEFAULT_STATE: VehicleState = {
    vehicleId: 'unknown',
    lastState: null,
    lastSeenAt: null,
    lastPosition: null,
    lastGeofenceId: null,
    inferred: false
};

class VehicleStateTrackerService {
    private static instance: VehicleStateTrackerService;
    private readonly cache = new Map<string, VehicleState>();

    private constructor() {}

    static getInstance(): VehicleStateTrackerService {
        if (!VehicleStateTrackerService.instance) {
            VehicleStateTrackerService.instance = new VehicleStateTrackerService();
        }
        return VehicleStateTrackerService.instance;
    }

    async getState(vehicleId: string, options: VehicleStateOptions = {}): Promise<VehicleState> {
        if (!vehicleId) {
            return { ...DEFAULT_STATE, vehicleId: 'unknown' };
        }

        // ✅ HIGH-02 FIX: Usar Redis como cache compartido entre instancias
        const cacheKey = `${VEHICLE_STATE_CACHE_PREFIX}${vehicleId}`;
        
        if (!options.forceReload) {
            const cached = await redisService.get<VehicleState>(cacheKey);
            if (cached) {
                logger.debug(`[VehicleStateTracker] Cache hit for ${vehicleId}`);
                return cached;
            }
        }

        const loaded = await this.loadStateFromDatabase(vehicleId);
        await redisService.set(cacheKey, loaded, { ttl: CACHE_TTL_SECONDS });
        return loaded;
    }

    async updateStateFromSession(sessionId: string): Promise<void> {
        const session = await prisma.session.findUnique({
            where: { id: sessionId },
            select: {
                id: true,
                vehicleId: true,
                endTime: true,
                startTime: true
            }
        });

        if (!session?.vehicleId) {
            logger.warn('⚠️ No se pudo actualizar VehicleState: sesión sin vehículo', { sessionId });
            return;
        }

        // ✅ CORRECCIÓN: Verificar que los modelos estén disponibles antes de usarlos
        const [lastSegment, lastGps, lastGeofence] = await Promise.all([
            // Usar $queryRaw si operationalStateSegment no está disponible
            (async () => {
                try {
                    if (prisma.operationalStateSegment) {
                        return await prisma.operationalStateSegment.findFirst({
                where: { sessionId },
                orderBy: { endTime: 'desc' },
                select: {
                    clave: true,
                    endTime: true
                }
                        });
                    } else {
                        // Fallback a $queryRaw
                        const result = await prisma.$queryRaw<Array<{
                            clave: number;
                            endTime: Date;
                        }>>`
                            SELECT clave, "endTime"
                            FROM operational_state_segments
                            WHERE "sessionId" = ${sessionId}
                            ORDER BY "endTime" DESC
                            LIMIT 1
                        `;
                        return result[0] || null;
                    }
                } catch (error: unknown) {
                    logger.debug('ℹ️ Error obteniendo último segmento operacional:', (error as { message?: string })?.message);
                    return null;
                }
            })(),
            // GPS Measurement
            (async () => {
                try {
                    if (prisma.gpsMeasurement) {
                        return await prisma.gpsMeasurement.findFirst({
                where: { sessionId },
                orderBy: { timestamp: 'desc' },
                select: {
                    latitude: true,
                    longitude: true,
                    altitude: true,
                    timestamp: true
                }
                        });
                    } else {
                        // Fallback a $queryRaw
                        const result = await prisma.$queryRaw<Array<{
                            latitude: number;
                            longitude: number;
                            altitude: number | null;
                            timestamp: Date;
                        }>>`
                            SELECT latitude, longitude, altitude, timestamp
                            FROM "GpsMeasurement"
                            WHERE "sessionId" = ${sessionId}
                            ORDER BY timestamp DESC
                            LIMIT 1
                        `;
                        return result[0] || null;
                    }
                } catch (error: unknown) {
                    logger.debug('ℹ️ Error obteniendo último GPS:', (error as { message?: string })?.message);
                    return null;
                }
            })(),
            // Geofence Event
            (async () => {
                try {
                    if (prisma.geofenceEvent) {
                        return await prisma.geofenceEvent.findFirst({
                where: { vehicleId: session.vehicleId },
                orderBy: { timestamp: 'desc' },
                select: {
                    geofenceId: true,
                    timestamp: true
                }
                        });
                    } else {
                        // Fallback a $queryRaw
                        const result = await prisma.$queryRaw<Array<{
                            geofenceId: string;
                            timestamp: Date;
                        }>>`
                            SELECT "geofenceId", timestamp
                            FROM "GeofenceEvent"
                            WHERE "vehicleId" = ${session.vehicleId}
                            ORDER BY timestamp DESC
                            LIMIT 1
                        `;
                        return result[0] || null;
                    }
                } catch (error: unknown) {
                logger.debug('ℹ️ geofenceEvent no disponible, continuando sin geocerca', { error: (error as { message?: string })?.message });
                return null;
                }
            })()
        ]);

        const lastState = lastSegment?.clave ?? null;
        const lastSeenAt = lastSegment?.endTime ?? session.endTime ?? session.startTime ?? null;
        const lastPosition = lastGps
            ? {
                  latitude: lastGps.latitude,
                  longitude: lastGps.longitude,
                  altitude: lastGps.altitude,
                  timestamp: lastGps.timestamp
              }
            : null;

        const state: VehicleState = {
            vehicleId: session.vehicleId,
            lastState,
            lastSeenAt,
            lastPosition,
            lastGeofenceId: lastGeofence?.geofenceId ?? null,
            inferred: false
        };

        this.cache.set(session.vehicleId, state);
        logger.info('🚚 VehicleState actualizado desde sesión', {
            sessionId,
            vehicleId: session.vehicleId,
            lastState,
            lastSeenAt
        });
    }

    async markInferredState(vehicleId: string, state: Partial<VehicleState>): Promise<VehicleState> {
        const current = await this.getState(vehicleId);
        const updated: VehicleState = {
            ...current,
            ...state,
            inferred: true,
            vehicleId
        };
        this.cache.set(vehicleId, updated);
        return updated;
    }

    clearCache(): void {
        this.cache.clear();
    }

    /**
     * Update the in-memory position for a vehicle from a live GPS event and
     * publish the state change to Redis PubSub so connected Command Center
     * clients receive the update in real time.
     *
     * @param vehicleId - The vehicle's DB id (UUID)
     * @param position  - The new VehiclePosition from RealTimeGPSServiceV2
     */
    async updatePosition(vehicleId: string, position: VehiclePosition): Promise<void> {
        const previousState = this.cache.has(vehicleId)
            ? this.cache.get(vehicleId)!
            : null;

        // Build a minimal state update from the incoming position
        const newState: VehicleState = {
            vehicleId,
            lastState: previousState?.lastState ?? null,
            lastSeenAt: new Date(),
            lastPosition: {
                latitude: position.latitude,
                longitude: position.longitude,
                altitude: position.altitude ?? null,
                timestamp: new Date()
            },
            lastGeofenceId: previousState?.lastGeofenceId ?? null,
            inferred: true
        };

        // ✅ HIGH-02 FIX: Actualizar cache Redis compartido entre instancias
        const cacheKey = `${VEHICLE_STATE_CACHE_PREFIX}${vehicleId}`;
        await redisService.set(cacheKey, newState, { ttl: CACHE_TTL_SECONDS });

        // Publish state change to Redis PubSub (scoped to org)
        try {
            await redisPubSub.publish(
                CC_REDIS_CHANNELS.vehicleState(position.organizationId),
                {
                    vehicleId,
                    organizationId: position.organizationId,
                    previousState,
                    newState
                }
            );
        } catch (err) {
            // Never crash the caller — log and continue
            logger.error('[VehicleStateTracker] Error publicando estado en Redis PubSub', {
                vehicleId,
                err
            });
        }
    }

    private async loadStateFromDatabase(vehicleId: string): Promise<VehicleState> {
        try {
            const latestSession = await prisma.session.findFirst({
                where: { vehicleId },
                orderBy: [
                    { endTime: 'desc' },
                    { startTime: 'desc' }
                ],
                select: {
                    id: true,
                    endTime: true,
                    startTime: true
                }
            });

            if (!latestSession) {
                return {
                    vehicleId,
                    lastState: null,
                    lastSeenAt: null,
                    lastPosition: null,
                    lastGeofenceId: null,
                    inferred: false
                };
            }

            // ✅ CORRECCIÓN: Verificar que los modelos estén disponibles antes de usarlos
            const [lastSegment, lastGps, lastGeofence] = await Promise.all([
                // Usar $queryRaw si operationalStateSegment no está disponible
                (async () => {
                    try {
                        if (prisma.operationalStateSegment) {
                            return await prisma.operationalStateSegment.findFirst({
                    where: { sessionId: latestSession.id },
                    orderBy: { endTime: 'desc' },
                    select: {
                        clave: true,
                        endTime: true
                    }
                            });
                        } else {
                            // Fallback a $queryRaw
                            const result = await prisma.$queryRaw<Array<{
                                clave: number;
                                endTime: Date;
                            }>>`
                                SELECT clave, "endTime"
                                FROM operational_state_segments
                                WHERE "sessionId" = ${latestSession.id}
                                ORDER BY "endTime" DESC
                                LIMIT 1
                            `;
                            return result[0] || null;
                        }
                    } catch (error: unknown) {
                        logger.debug('ℹ️ Error obteniendo último segmento operacional:', (error as { message?: string })?.message);
                        return null;
                    }
                })(),
                // GPS Measurement
                (async () => {
                    try {
                        if (prisma.gpsMeasurement) {
                            return await prisma.gpsMeasurement.findFirst({
                    where: { sessionId: latestSession.id },
                    orderBy: { timestamp: 'desc' },
                    select: {
                        latitude: true,
                        longitude: true,
                        altitude: true,
                        timestamp: true
                    }
                            });
                        } else {
                            // Fallback a $queryRaw
                            const result = await prisma.$queryRaw<Array<{
                                latitude: number;
                                longitude: number;
                                altitude: number | null;
                                timestamp: Date;
                            }>>`
                                SELECT latitude, longitude, altitude, timestamp
                                FROM "GpsMeasurement"
                                WHERE "sessionId" = ${latestSession.id}
                                ORDER BY timestamp DESC
                                LIMIT 1
                            `;
                            return result[0] || null;
                        }
                    } catch (error: unknown) {
                        logger.debug('ℹ️ Error obteniendo último GPS:', (error as { message?: string })?.message);
                        return null;
                    }
                })(),
                // Geofence Event
                (async () => {
                    try {
                        if (prisma.geofenceEvent) {
                            return await prisma.geofenceEvent.findFirst({
                    where: { vehicleId },
                    orderBy: { timestamp: 'desc' },
                    select: {
                        geofenceId: true,
                        timestamp: true
                    }
                            });
                        } else {
                            // Fallback a $queryRaw
                            const result = await prisma.$queryRaw<Array<{
                                geofenceId: string;
                                timestamp: Date;
                            }>>`
                                SELECT "geofenceId", timestamp
                                FROM "GeofenceEvent"
                                WHERE "vehicleId" = ${vehicleId}
                                ORDER BY timestamp DESC
                                LIMIT 1
                            `;
                            return result[0] || null;
                        }
                    } catch (error: unknown) {
                    logger.debug('ℹ️ geofenceEvent no disponible al cargar estado', { error: (error as { message?: string })?.message });
                    return null;
                    }
                })()
            ]);

            return {
                vehicleId,
                lastState: lastSegment?.clave ?? null,
                lastSeenAt: lastSegment?.endTime ?? latestSession.endTime ?? latestSession.startTime ?? null,
                lastPosition: lastGps
                    ? {
                          latitude: lastGps.latitude,
                          longitude: lastGps.longitude,
                          altitude: lastGps.altitude,
                          timestamp: lastGps.timestamp
                      }
                    : null,
                lastGeofenceId: lastGeofence?.geofenceId ?? null,
                inferred: false
            };
        } catch (error: unknown) {
            logger.error('❌ Error cargando VehicleState desde BD', { vehicleId, error: (error as { message?: string })?.message });
            return {
                vehicleId,
                lastState: null,
                lastSeenAt: null,
                lastPosition: null,
                lastGeofenceId: null,
                inferred: false
            };
        }
    }
}

export const VehicleStateTracker = VehicleStateTrackerService.getInstance();
