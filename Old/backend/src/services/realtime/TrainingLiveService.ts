/**
 * TrainingLiveService — Tiempo real para sesiones de Training
 *
 * Permite que el instructor vea la posición y estabilidad del alumno
 * en tiempo real durante una sesión de training.
 *
 * Canales:
 * - cc:org:{orgId}:training:{sessionId}:live
 *
 * Datos publicados:
 * - POSITION_UPDATE: posición GPS del vehículo
 * - STABILITY_UPDATE: datos de estabilidad
 * - SESSION_UPDATE: cambio de estado (START, FINISH, etc.)
 */

import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';
import { redisPubSub } from '../RedisPubSubService';
import { CC_REDIS_CHANNELS } from '../../types/commandCenter';

const logger = createLogger('TrainingLiveService');

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TrainingLivePosition {
    sessionId: string;
    vehicleId: string;
    vehicleName: string;
    latitude: number;
    longitude: number;
    speed: number;
    heading: number;
    timestamp: string;
}

export interface TrainingLiveSession {
    sessionId: string;
    studentId: string;
    studentName: string;
    routeId: string;
    routeName: string;
    vehicleId: string;
    vehicleName: string;
    status: 'STARTED' | 'RUNNING' | 'FINISHED' | 'CANCELLED';
    startedAt: Date;
    currentPosition?: TrainingLivePosition;
}

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

class TrainingLiveService {
    private static instance: TrainingLiveService;
    private activeSessions = new Map<string, TrainingLiveSession>(); // sessionId → session

    private constructor() {}

    static getInstance(): TrainingLiveService {
        if (!TrainingLiveService.instance) {
            TrainingLiveService.instance = new TrainingLiveService();
        }
        return TrainingLiveService.instance;
    }

    // -------------------------------------------------------------------------
    // Session lifecycle
    // -------------------------------------------------------------------------

    /**
     * Inicia el seguimiento en tiempo real de una sesión de training.
     * Se llama cuando una sesión pasa a estado RUNNING.
     */
    async startSessionTracking(
        sessionId: string,
        orgId: string,
        studentId: string,
        studentName: string,
        routeId: string,
        routeName: string,
        vehicleId: string,
        vehicleName: string
    ): Promise<void> {
        const session: TrainingLiveSession = {
            sessionId,
            studentId,
            studentName,
            routeId,
            routeName,
            vehicleId,
            vehicleName,
            status: 'STARTED',
            startedAt: new Date()
        };

        this.activeSessions.set(sessionId, session);

        await this.publishSessionUpdate(orgId, {
            type: 'SESSION_START',
            session,
            timestamp: new Date().toISOString()
        });

        logger.info('[TrainingLive] Session tracking started', { sessionId, studentName });
    }

    /**
     * Actualiza la posición del vehículo durante la sesión.
     * Se llama cuando llega un paquete GPS del vehículo.
     */
    async updatePosition(
        sessionId: string,
        orgId: string,
        position: Omit<TrainingLivePosition, 'sessionId'>
    ): Promise<void> {
        const session = this.activeSessions.get(sessionId);
        if (!session) {
            logger.warn('[TrainingLive] Session not tracked', { sessionId });
            return;
        }

        const fullPosition: TrainingLivePosition = {
            sessionId,
            ...position
        };

        session.currentPosition = fullPosition;
        session.status = 'RUNNING';

        await this.publishSessionUpdate(orgId, {
            type: 'POSITION_UPDATE',
            sessionId,
            position: fullPosition,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * Actualiza datos de estabilidad durante la sesión.
     */
    async updateStability(
        sessionId: string,
        orgId: string,
        stability: Record<string, unknown>
    ): Promise<void> {
        const session = this.activeSessions.get(sessionId);
        if (!session) return;

        await this.publishSessionUpdate(orgId, {
            type: 'STABILITY_UPDATE',
            sessionId,
            stability,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * Finaliza el seguimiento de la sesión.
     */
    async finishSessionTracking(
        sessionId: string,
        orgId: string,
        reason: 'COMPLETED' | 'CANCELLED' | 'ERROR'
    ): Promise<void> {
        const session = this.activeSessions.get(sessionId);
        if (!session) {
            logger.warn('[TrainingLive] Session not tracked', { sessionId });
            return;
        }

        session.status = reason === 'COMPLETED' ? 'FINISHED' : 'CANCELLED';

        await this.publishSessionUpdate(orgId, {
            type: 'SESSION_END',
            sessionId,
            reason,
            finalStatus: session.status,
            timestamp: new Date().toISOString()
        });

        this.activeSessions.delete(sessionId);

        logger.info('[TrainingLive] Session tracking finished', { sessionId, reason });
    }

    // -------------------------------------------------------------------------
    // REST API: Get active sessions
    // -------------------------------------------------------------------------

    /**
     * Obtiene todas las sesiones de training activas para una org.
     */
    getActiveSessions(orgId: string): TrainingLiveSession[] {
        return Array.from(this.activeSessions.values())
            .filter(s => s.status !== 'FINISHED' && s.status !== 'CANCELLED');
    }

    /**
     * Obtiene una sesión específica.
     */
    getSession(sessionId: string): TrainingLiveSession | undefined {
        return this.activeSessions.get(sessionId);
    }

    // -------------------------------------------------------------------------
    // Private: Publish to Redis
    // -------------------------------------------------------------------------

    private async publishSessionUpdate(
        orgId: string,
        message: Record<string, unknown>
    ): Promise<void> {
        // Extract sessionId from message for channel
        const sessionId = (message.sessionId as string) || 
                          (message.session as TrainingLiveSession)?.sessionId;

        if (!sessionId) {
            logger.warn('[TrainingLive] No sessionId in message', { message });
            return;
        }

        const channel = CC_REDIS_CHANNELS.trainingLive(orgId, sessionId);

        try {
            await redisPubSub.publish(channel, message);
        } catch (err) {
            logger.error('[TrainingLive] Error publishing', { channel, err });
        }
    }
}

// ---------------------------------------------------------------------------
// Singleton export
// ---------------------------------------------------------------------------

export const trainingLiveService = TrainingLiveService.getInstance();
export default trainingLiveService;