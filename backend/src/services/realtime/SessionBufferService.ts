/**
 * SessionBufferService — Buffer en memoria para telemetría de vehículos
 *
 * Acumula paquetes y los persiste a la base de datos periodicamente.
 *
 * Flujo:
 * - Paquete llega → buffer.push(vehicleId, packet)
 * - Si es primer paquete → crear Session (estado ACTIVE)
 * - Actualizar RealtimePosition en Redis (inmediato)
 * - Acumular en buffer
 * - Cada 30s → flush a BD (batch INSERT)
 * - Gap de 5 min sin datos → cerrar sesion
 */

import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';
import { redisService } from '../redisService';
import { CC_REDIS_KEYS, VehiclePosition, VehicleStatus } from '../../types/commandCenter';

const logger = createLogger('SessionBufferService');

const FLUSH_INTERVAL_MS = 30_000; // 30 segundos
const SESSION_GAP_MS = 5 * 60 * 1000; // 5 minutos
const MAX_BUFFER_SIZE = 1000; // max packets por vehicle antes de descartar

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface BufferedPacket {
    vehicleId: string;
    organizationId: string;
    type: 'GPS' | 'STABILITY' | 'ROTATIVO';
    timestamp: string;
    data: Record<string, unknown>;
}

interface ActiveSession {
    sessionId: string;
    vehicleId: string;
    organizationId: string;
    startTime: Date;
    lastPacketTime: Date;
    gpsBuffer: BufferedPacket[];
    stabilityBuffer: BufferedPacket[];
    rotativoBuffer: BufferedPacket[];
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

class SessionBufferService {
    private static instance: SessionBufferService;

    private activeSessions = new Map<string, ActiveSession>(); // vehicleId → session
    private flushInterval: NodeJS.Timeout | null = null;
    private running = false;

    private constructor() {}

    static getInstance(): SessionBufferService {
        if (!SessionBufferService.instance) {
            SessionBufferService.instance = new SessionBufferService();
        }
        return SessionBufferService.instance;
    }

    // -------------------------------------------------------------------------
    // Lifecycle
    // -------------------------------------------------------------------------

    start(): void {
        if (this.running) return;
        this.running = true;

        this.flushInterval = setInterval(() => {
            this.flushAll().catch((err) =>
                logger.error('[SessionBuffer] Error en flush', { err })
            );
        }, FLUSH_INTERVAL_MS);

        // Also run a gap checker every minute
        setInterval(() => {
            this.checkSessionGaps().catch((err) =>
                logger.error('[SessionBuffer] Error en gap check', { err })
            );
        }, 60_000);

        logger.info('[SessionBuffer] Servicio iniciado');
    }

    stop(): void {
        if (this.flushInterval) {
            clearInterval(this.flushInterval);
            this.flushInterval = null;
        }
        this.running = false;
        this.activeSessions.clear();
        logger.info('[SessionBuffer] Servicio detenido');
    }

    // -------------------------------------------------------------------------
    // Public API: Add packet
    // -------------------------------------------------------------------------

    /**
     * Añade un paquete al buffer. Crea sesión si no existe.
     */
    async addPacket(
        vehicleId: string,
        organizationId: string,
        type: 'GPS' | 'STABILITY' | 'ROTATIVO',
        timestamp: string,
        data: Record<string, unknown>
    ): Promise<void> {
        const packet: BufferedPacket = {
            vehicleId,
            organizationId,
            type,
            timestamp,
            data
        };

        // Get or create session
        let session = this.activeSessions.get(vehicleId);
        if (!session) {
            session = await this.createSession(vehicleId, organizationId, timestamp);
            if (!session) return; // Failed to create
        }

        // Update last packet time
        session.lastPacketTime = new Date(timestamp);

        // Add to appropriate buffer
        if (type === 'GPS') {
            if (session.gpsBuffer.length < MAX_BUFFER_SIZE) {
                session.gpsBuffer.push(packet);
            }
            // Update RealtimePosition in Redis immediately
            this.updateRealtimePosition(vehicleId, organizationId, data as any, timestamp);
        } else if (type === 'STABILITY') {
            if (session.stabilityBuffer.length < MAX_BUFFER_SIZE) {
                session.stabilityBuffer.push(packet);
            }
        } else if (type === 'ROTATIVO') {
            if (session.rotativoBuffer.length < MAX_BUFFER_SIZE) {
                session.rotativoBuffer.push(packet);
            }
        }
    }

    // -------------------------------------------------------------------------
    // Private: Create session
    // -------------------------------------------------------------------------

    private async createSession(
        vehicleId: string,
        organizationId: string,
        timestamp: string
    ): Promise<ActiveSession | undefined> {
        try {
            // Get next sequence for this vehicle
            const lastSession = await prisma.session.findFirst({
                where: { vehicleId },
                orderBy: { sequence: 'desc' },
                select: { sequence: true }
            });

            const nextSequence = (lastSession?.sequence ?? 0) + 1;

            const session = await prisma.session.create({
                data: {
                    vehicleId,
                    organizationId,
                    startTime: new Date(timestamp),
                    status: 'ACTIVE',
                    sequence: nextSequence,
                    sessionNumber: nextSequence,
                    source: 'WEBSOCKET',
                    updatedAt: new Date()
                }
            });

            const activeSession: ActiveSession = {
                sessionId: session.id,
                vehicleId,
                organizationId,
                startTime: new Date(timestamp),
                lastPacketTime: new Date(timestamp),
                gpsBuffer: [],
                stabilityBuffer: [],
                rotativoBuffer: []
            };

            this.activeSessions.set(vehicleId, activeSession);

            logger.info('[SessionBuffer] Sesión creada', {
                vehicleId,
                sessionId: session.id,
                sequence: nextSequence
            });

            return activeSession;
        } catch (err) {
            logger.error('[SessionBuffer] Error creando sesión', {
                vehicleId,
                err: err instanceof Error ? err.message : String(err)
            });
        }
        return undefined;
    }

    // -------------------------------------------------------------------------
    // Private: Flush all sessions
    // -------------------------------------------------------------------------

    private async flushAll(): Promise<void> {
        for (const [vehicleId, session] of this.activeSessions.entries()) {
            try {
                await this.flushSession(session);
            } catch (err) {
                logger.error('[SessionBuffer] Error flushing session', {
                    vehicleId,
                    sessionId: session.sessionId,
                    err
                });
            }
        }
    }

    private async flushSession(session: ActiveSession): Promise<void> {
        if (session.gpsBuffer.length === 0 &&
            session.stabilityBuffer.length === 0 &&
            session.rotativoBuffer.length === 0) {
            return;
        }

        logger.debug('[SessionBuffer] Flushing', {
            vehicleId: session.vehicleId,
            sessionId: session.sessionId,
            gpsCount: session.gpsBuffer.length,
            stabilityCount: session.stabilityBuffer.length,
            rotativoCount: session.rotativoBuffer.length
        });

        // Batch insert GPS measurements
        if (session.gpsBuffer.length > 0) {
            const gpsRecords = session.gpsBuffer.map(p => ({
                sessionId: session.sessionId,
                organizationId: session.organizationId,
                latitude: (p.data.lat as number) ?? 0,
                longitude: (p.data.lon as number) ?? 0,
                altitude: (p.data.alt as number) ?? 0,
                speed: (p.data.speed as number) ?? 0,
                heading: (p.data.heading as number) ?? 0,
                satellites: (p.data.satellites as number) ?? 0,
                hdop: (p.data.hdop as number) ?? null,
                fix: (p.data.fix as number)?.toString() ?? null,
                timestamp: new Date(p.timestamp),
                updatedAt: new Date()
            }));

            await prisma.gpsMeasurement.createMany({
                data: gpsRecords,
                skipDuplicates: true
            });

            session.gpsBuffer = [];
        }

        // Batch insert Stability measurements
        if (session.stabilityBuffer.length > 0) {
            const stabilityRecords = session.stabilityBuffer.map(p => {
                const data = p.data as Record<string, unknown>;
                return {
                    sessionId: session.sessionId,
                    organizationId: session.organizationId,
                    timestamp: new Date(p.timestamp),
                    ax: (data.ax as number) ?? 0,
                    ay: (data.ay as number) ?? 0,
                    az: (data.az as number) ?? 0,
                    gx: (data.gx as number) ?? 0,
                    gy: (data.gy as number) ?? 0,
                    gz: (data.gz as number) ?? 0,
                    roll: (data.roll as number) ?? null,
                    pitch: (data.pitch as number) ?? null,
                    yaw: (data.yaw as number) ?? null,
                    si: (data.si as number) ?? 0,
                    accmag: (data.accmag as number) ?? 0,
                    updatedAt: new Date()
                };
            });

            await prisma.stabilityMeasurement.createMany({
                data: stabilityRecords,
                skipDuplicates: true
            });

            session.stabilityBuffer = [];
        }

        // Batch insert Rotativo measurements
        if (session.rotativoBuffer.length > 0) {
            const rotativoRecords = session.rotativoBuffer.map(p => {
                const data = p.data as Record<string, unknown>;
                return {
                    sessionId: session.sessionId,
                    organizationId: session.organizationId,
                    timestamp: new Date(p.timestamp),
                    state: ((data.status as number) ?? 0).toString(),
                    updatedAt: new Date()
                };
            });

            await prisma.rotativoMeasurement.createMany({
                data: rotativoRecords,
                skipDuplicates: true
            });

            session.rotativoBuffer = [];
        }

        logger.info('[SessionBuffer] Flush completado', {
            vehicleId: session.vehicleId,
            sessionId: session.sessionId
        });
    }

    // -------------------------------------------------------------------------
    // Private: Check for session gaps
    // -------------------------------------------------------------------------

    private async checkSessionGaps(): Promise<void> {
        const now = Date.now();

        for (const [vehicleId, session] of this.activeSessions.entries()) {
            const gap = now - session.lastPacketTime.getTime();

            if (gap > SESSION_GAP_MS) {
                await this.closeSession(session);
                this.activeSessions.delete(vehicleId);
            }
        }
    }

    private async closeSession(session: ActiveSession): Promise<void> {
        try {
            // Flush remaining data first
            await this.flushSession(session);

            // Close the session
            await prisma.session.update({
                where: { id: session.sessionId },
                data: {
                    status: 'COMPLETED',
                    endTime: session.lastPacketTime,
                    updatedAt: new Date()
                }
            });

            logger.info('[SessionBuffer] Sesión cerrada', {
                vehicleId: session.vehicleId,
                sessionId: session.sessionId,
                durationMs: session.lastPacketTime.getTime() - session.startTime.getTime()
            });
        } catch (err) {
            logger.error('[SessionBuffer] Error cerrando sesión', {
                vehicleId: session.vehicleId,
                sessionId: session.sessionId,
                err
            });
        }
    }

    // -------------------------------------------------------------------------
    // Private: Update RealtimePosition in Redis
    // -------------------------------------------------------------------------

    private async updateRealtimePosition(
        vehicleId: string,
        organizationId: string,
        data: { lat: number; lon: number; alt: number; speed: number; heading: number; satellites: number; hdop: number },
        timestamp: string
    ): Promise<void> {
        let status: VehicleStatus = 'stopped';
        if (data.speed > 3) status = 'moving';
        else if (data.speed > 0.5) status = 'idle';

        const position: VehiclePosition = {
            vehicleId,
            organizationId,
            latitude: data.lat,
            longitude: data.lon,
            altitude: data.alt,
            speed: data.speed,
            heading: data.heading,
            satellites: data.satellites,
            accuracy: data.hdop,
            timestamp,
            receivedAt: new Date().toISOString(),
            status
        };

        try {
            await redisService.set(
                CC_REDIS_KEYS.vehiclePosition(vehicleId),
                position,
                { ttl: 120 }
            );
        } catch (err) {
            logger.error('[SessionBuffer] Error actualizando RealtimePosition', { err });
        }
    }

    // -------------------------------------------------------------------------
    // Stats
    // -------------------------------------------------------------------------

    getStats(): { activeSessions: number; sessionsByVehicle: Record<string, { gps: number; stability: number; rotativo: number }> } {
        const byVehicle: Record<string, { gps: number; stability: number; rotativo: number }> = {};

        for (const [vehicleId, session] of this.activeSessions.entries()) {
            byVehicle[vehicleId] = {
                gps: session.gpsBuffer.length,
                stability: session.stabilityBuffer.length,
                rotativo: session.rotativoBuffer.length
            };
        }

        return {
            activeSessions: this.activeSessions.size,
            sessionsByVehicle: byVehicle
        };
    }
}

// ---------------------------------------------------------------------------
// Singleton export
// ---------------------------------------------------------------------------

export const sessionBufferService = SessionBufferService.getInstance();
export default sessionBufferService;