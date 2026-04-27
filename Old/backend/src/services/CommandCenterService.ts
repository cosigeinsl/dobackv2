/**
 * CommandCenterService — Orchestration layer for the Live Command Center
 *
 * Connects RealTimeGPSServiceV2 (data source) → RedisPubSubService (transport)
 * and exposes high-level queries for REST endpoints and WebSocket consumers.
 *
 * Responsibilities:
 *   - Materialize fleet overview from cached positions
 *   - Provide vehicle detail enriched with DB data
 *   - Subscribe to Redis channels and forward to WebSocket gateway
 *   - Manage fleet snapshot cache in Redis
 */

import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';
import { redisService } from './redisService';
import { redisPubSub } from './RedisPubSubService';
import { realTimeGPSServiceV2, GPS_OFFLINE_THRESHOLD_MS } from './RealTimeGPSServiceV2';
import {
    CC_REDIS_CHANNELS,
    CC_REDIS_KEYS,
    FleetOverview,
    VehicleDetail,
    VehiclePosition,
    VehicleStatus
} from '../types/commandCenter';

const logger = createLogger('CommandCenterService');

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

class CommandCenterService {
    private static instance: CommandCenterService;

    /** Callback registry — WS gateway registers here to receive forwarded messages */
    private positionListeners = new Map<string, Set<(orgId: string, data: VehiclePosition) => void>>();

    /** Live position cache — updated by WebSocket vehicle pipeline via Redis PubSub */
    private livePositions = new Map<string, VehiclePosition>(); // vehicleId → last position
    private alertListeners = new Map<string, Set<(orgId: string, data: unknown) => void>>();
    private stabilityListeners = new Map<string, Set<(orgId: string, data: unknown) => void>>();
    private vehicleStateListeners = new Map<string, Set<(orgId: string, data: unknown) => void>>();

    private constructor() {}

    static getInstance(): CommandCenterService {
        if (!CommandCenterService.instance) {
            CommandCenterService.instance = new CommandCenterService();
        }
        return CommandCenterService.instance;
    }

    // -----------------------------------------------------------------------
    // Initialization
    // -----------------------------------------------------------------------

    /**
     * Start the command center: launch GPS pipeline and subscribe to org channels.
     * Called once from index.ts after server starts.
     */
    async start(): Promise<void> {
        logger.info('[CommandCenter] Iniciando servicio');

        // Start the GPS data pipeline (no-ops if disabled via config)
        await realTimeGPSServiceV2.start();

        // Subscribe to position updates from all orgs — we use a pattern
        // subscription so new orgs are picked up automatically.
        await redisPubSub.psubscribe('cc:org:*:positions', (channel, data) => {
            const orgId = this.extractOrgIdFromChannel(channel);
            if (!orgId) return;

            const position = data as VehiclePosition;
            this.livePositions.set(position.vehicleId, position);
            this.notifyPositionListeners(orgId, position);
        });

        // Subscribe to alert updates from all orgs
        await redisPubSub.psubscribe('cc:org:*:alerts', (channel, data) => {
            const orgId = this.extractOrgIdFromChannel(channel);
            if (!orgId) return;

            this.notifyAlertListeners(orgId, data);
        });

        // Subscribe to stability updates from all orgs
        await redisPubSub.psubscribe('cc:org:*:stability', (channel, data) => {
            const orgId = this.extractOrgIdFromChannel(channel);
            if (!orgId) return;

            this.notifyStabilityListeners(orgId, data);
        });

        // Subscribe to vehicle state changes from all orgs
        await redisPubSub.psubscribe('cc:org:*:vehicle-state', (channel, data) => {
            const orgId = this.extractOrgIdFromChannel(channel);
            if (!orgId) return;

            this.notifyVehicleStateListeners(orgId, data);
        });

        logger.info('[CommandCenter] Servicio iniciado correctamente');
    }

    /**
     * Graceful shutdown — stops GPS pipeline and unsubscribes.
     */
    async stop(): Promise<void> {
        realTimeGPSServiceV2.stop();
        this.positionListeners.clear();
        this.alertListeners.clear();
        this.stabilityListeners.clear();
        this.vehicleStateListeners.clear();
        logger.info('[CommandCenter] Servicio detenido');
    }

    // -----------------------------------------------------------------------
    // Listener registration (used by WS gateway)
    // -----------------------------------------------------------------------

    /**
     * Register a callback that fires whenever a position update arrives for `orgId`.
     * Returns an unsubscribe function.
     */
    onPositionUpdate(
        orgId: string,
        callback: (orgId: string, data: VehiclePosition) => void
    ): () => void {
        if (!this.positionListeners.has(orgId)) {
            this.positionListeners.set(orgId, new Set());
        }
        this.positionListeners.get(orgId)!.add(callback);

        return () => {
            this.positionListeners.get(orgId)?.delete(callback);
        };
    }

    /**
     * Register a callback that fires whenever an alert arrives for `orgId`.
     * Returns an unsubscribe function.
     */
    onAlertUpdate(
        orgId: string,
        callback: (orgId: string, data: unknown) => void
    ): () => void {
        if (!this.alertListeners.has(orgId)) {
            this.alertListeners.set(orgId, new Set());
        }
        this.alertListeners.get(orgId)!.add(callback);

        return () => {
            this.alertListeners.get(orgId)?.delete(callback);
        };
    }

    /**
     * Register a callback that fires whenever a stability update arrives for `orgId`.
     * Returns an unsubscribe function.
     */
    onStabilityUpdate(
        orgId: string,
        callback: (orgId: string, data: unknown) => void
    ): () => void {
        if (!this.stabilityListeners.has(orgId)) {
            this.stabilityListeners.set(orgId, new Set());
        }
        this.stabilityListeners.get(orgId)!.add(callback);

        return () => {
            this.stabilityListeners.get(orgId)?.delete(callback);
        };
    }

    /**
     * Register a callback that fires whenever a vehicle state change arrives for `orgId`.
     * Returns an unsubscribe function.
     */
    onVehicleStateUpdate(
        orgId: string,
        callback: (orgId: string, data: unknown) => void
    ): () => void {
        if (!this.vehicleStateListeners.has(orgId)) {
            this.vehicleStateListeners.set(orgId, new Set());
        }
        this.vehicleStateListeners.get(orgId)!.add(callback);

        return () => {
            this.vehicleStateListeners.get(orgId)?.delete(callback);
        };
    }

    // -----------------------------------------------------------------------
    // REST API: Fleet Overview
    // -----------------------------------------------------------------------

    /**
     * Build a FleetOverview for a given organization from cached positions.
     */
    async getFleetOverview(orgId: string): Promise<FleetOverview> {
        const positions = this.getOrgPositions(orgId);

        const now = Date.now();
        let moving = 0;
        let idle = 0;
        let active = 0;

        for (const pos of positions) {
            const age = now - new Date(pos.receivedAt).getTime();
            if (age > GPS_OFFLINE_THRESHOLD_MS) continue;

            active++;
            if (pos.status === 'moving') moving++;
            else if (pos.status === 'idle') idle++;
        }

        // Alert counts from DB (lightweight query)
        const alertCounts = await this.getAlertCounts(orgId);

        // Total vehicles from DB (includes those without GPS)
        const totalVehicles = await prisma.vehicle.count({
            where: { organizationId: orgId, active: true }
        });

        return {
            totalVehicles,
            activeVehicles: active,
            movingVehicles: moving,
            idleVehicles: idle,
            alertCount: alertCounts,
            avgStability: 0, // TODO: derive from precomputed KPIs when available
            lastUpdated: new Date()
        };
    }

    // -----------------------------------------------------------------------
    // REST API: Vehicle Detail
    // -----------------------------------------------------------------------

    async getVehicleDetail(vehicleId: string, orgId: string): Promise<VehicleDetail | null> {
        const vehicle = await prisma.vehicle.findFirst({
            where: { id: vehicleId, organizationId: orgId, active: true },
            select: {
                id: true,
                name: true,
                identifier: true
            }
        });

        if (!vehicle) return null;

        const position = realTimeGPSServiceV2.getLastPosition(vehicleId) ?? null;

        return {
            vehicleId: vehicle.id,
            name: vehicle.name,
            identifier: vehicle.identifier,
            position,
            telemetry: position
                ? { speed: position.speed }
                : null,
            stability: null, // Available when stability events are wired
            activeAlerts: 0,
            lastSession: undefined
        };
    }

    // -----------------------------------------------------------------------
    // REST API: All positions for an org
    // -----------------------------------------------------------------------

    getOrgPositions(orgId: string): VehiclePosition[] {
        // Merge legacy GPS file positions + live WebSocket positions
        const merged = new Map<string, VehiclePosition>();

        // Legacy file-based GPS (lower priority)
        for (const p of realTimeGPSServiceV2.getAllLastPositions()) {
            if (p.organizationId === orgId) merged.set(p.vehicleId, p);
        }

        // Live WebSocket positions (higher priority — overwrites legacy)
        for (const p of this.livePositions.values()) {
            if (p.organizationId === orgId) merged.set(p.vehicleId, p);
        }

        return Array.from(merged.values());
    }

    // -----------------------------------------------------------------------
    // Single vehicle position lookup
    // -----------------------------------------------------------------------

    /**
     * Return the last known position for a single vehicle from the GPS cache.
     */
    getVehiclePosition(vehicleId: string): VehiclePosition | undefined {
        return this.livePositions.get(vehicleId)
            ?? realTimeGPSServiceV2.getLastPosition(vehicleId);
    }

    // -----------------------------------------------------------------------
    // Internal helpers
    // -----------------------------------------------------------------------

    private notifyPositionListeners(orgId: string, position: VehiclePosition): void {
        const listeners = this.positionListeners.get(orgId);
        if (!listeners) return;

        for (const cb of listeners) {
            try {
                cb(orgId, position);
            } catch (err) {
                logger.error('[CommandCenter] Error en position listener', {
                    orgId,
                    error: err instanceof Error ? err.message : String(err)
                });
            }
        }
    }

    private notifyAlertListeners(orgId: string, alert: unknown): void {
        const listeners = this.alertListeners.get(orgId);
        if (!listeners) return;

        for (const cb of listeners) {
            try {
                cb(orgId, alert);
            } catch (err) {
                logger.error('[CommandCenter] Error en alert listener', {
                    orgId,
                    error: err instanceof Error ? err.message : String(err)
                });
            }
        }
    }

    private notifyStabilityListeners(orgId: string, data: unknown): void {
        const listeners = this.stabilityListeners.get(orgId);
        if (!listeners) return;

        for (const cb of listeners) {
            try {
                cb(orgId, data);
            } catch (err) {
                logger.error('[CommandCenter] Error en stability listener', {
                    orgId,
                    error: err instanceof Error ? err.message : String(err)
                });
            }
        }
    }

    private notifyVehicleStateListeners(orgId: string, data: unknown): void {
        const listeners = this.vehicleStateListeners.get(orgId);
        if (!listeners) return;

        for (const cb of listeners) {
            try {
                cb(orgId, data);
            } catch (err) {
                logger.error('[CommandCenter] Error en vehicle state listener', {
                    orgId,
                    error: err instanceof Error ? err.message : String(err)
                });
            }
        }
    }

    private extractOrgIdFromChannel(channel: string): string | null {
        // cc:org:<orgId>:positions → extract orgId
        const match = channel.match(/^cc:org:([^:]+):/);
        return match ? match[1] : null;
    }

    private async getAlertCounts(orgId: string): Promise<FleetOverview['alertCount']> {
        try {
            // Alert model uses `resolvedAt` (nullable DateTime), not a boolean `resolved` field.
            // Unresolved alerts have resolvedAt = null.
            const alerts = await prisma.alert.findMany({
                where: {
                    organizationId: orgId,
                    resolvedAt: null
                },
                select: { severity: true }
            });

            const counts = { critical: 0, high: 0, medium: 0, low: 0 };
            for (const row of alerts) {
                const sev = (row.severity ?? '').toLowerCase();
                if (sev in counts) {
                    counts[sev as keyof typeof counts]++;
                }
            }
            return counts;
        } catch {
            return { critical: 0, high: 0, medium: 0, low: 0 };
        }
    }
}

// ---------------------------------------------------------------------------
// Singleton export
// ---------------------------------------------------------------------------

export const commandCenterService = CommandCenterService.getInstance();
