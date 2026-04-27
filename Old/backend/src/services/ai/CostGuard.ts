/**
 * CostGuard — Rate limiter y spending cap para APIs de IA (OpenAI, etc.)
 *
 * Previene facturas descontroladas por:
 * - Loops de requests sin control
 * - Usuarios haciendo queries masivos
 * - Bugs que disparan llamadas en bucle
 *
 * T7-03: Estado persistido en Redis (sobrevive restarts). Si Redis no está disponible,
 * fallback a contadores en memoria.
 *
 * @version 2.0.0
 */

import { redisService } from '../redisService';
import { logger } from '../../utils/logger';

export interface CostGuardConfig {
    /** Máximo de requests por organización por hora */
    maxRequestsPerOrgPerHour: number;
    /** Máximo de requests por usuario por hora */
    maxRequestsPerUserPerHour: number;
    /** Máximo de requests globales por hora (todo el sistema) */
    maxRequestsGlobalPerHour: number;
    /** Costo estimado por request en USD (para logging) */
    estimatedCostPerRequest: number;
    /** Máximo gasto estimado diario global en USD (soft limit — solo warn) */
    dailyBudgetUSD: number;
}

const DEFAULT_CONFIG: CostGuardConfig = {
    maxRequestsPerOrgPerHour: 50,
    maxRequestsPerUserPerHour: 20,
    maxRequestsGlobalPerHour: 200,
    estimatedCostPerRequest: 0.03,  // ~$0.03 per gpt-4o request promedio
    dailyBudgetUSD: 10,
};

const HOUR_SECONDS = 60 * 60;
const DAY_SECONDS = 24 * 60 * 60;

interface RedisLike {
    isConnected(): boolean;
    sendCommand?: (args: string[]) => Promise<unknown>;
}

// Fallback in-memory counters (solo cuando Redis no está disponible)
interface RequestCount {
    count: number;
    windowStart: number;
}

export class CostGuard {
    private config: CostGuardConfig;
    private readonly keyPrefix = 'costguard';
    // Fallback en memoria
    private orgCounts = new Map<string, RequestCount>();
    private userCounts = new Map<string, RequestCount>();
    private globalCount: RequestCount = { count: 0, windowStart: Date.now() };
    private dailyTotal = { count: 0, dayStart: this.todayStart() };

    constructor(config: Partial<CostGuardConfig> = {}) {
        this.config = { ...DEFAULT_CONFIG, ...config };
    }

    private hourBucket(): number {
        return Math.floor(Date.now() / (HOUR_SECONDS * 1000));
    }

    private todayKey(): string {
        // YYYY-MM-DD en UTC (estable entre instancias)
        return new Date().toISOString().slice(0, 10);
    }

    private redisConnected(): boolean {
        const client = redisService as unknown as RedisLike;
        return typeof client.isConnected === 'function' && client.isConnected();
    }

    private async redisIncr(key: string, ttlSeconds: number): Promise<number | null> {
        try {
            const client = redisService as unknown as { sendCommand: (args: string[]) => Promise<unknown> };
            if (typeof client.sendCommand !== 'function') return null;
            const result = await client.sendCommand(['INCR', key]);
            const count = typeof result === 'number' ? result : parseInt(String(result), 10);
            if (count === 1) {
                await client.sendCommand(['EXPIRE', key, String(ttlSeconds)]);
            }
            return Number.isFinite(count) ? count : null;
        } catch (error) {
            logger.warn('CostGuard Redis INCR failed, falling back to memory', {
                key,
                error: error instanceof Error ? error.message : String(error)
            });
            return null;
        }
    }

    private async redisGet(key: string): Promise<number> {
        try {
            const client = redisService as unknown as { sendCommand: (args: string[]) => Promise<unknown> };
            if (typeof client.sendCommand !== 'function') return 0;
            const result = await client.sendCommand(['GET', key]);
            if (result == null) return 0;
            const count = parseInt(String(result), 10);
            return Number.isFinite(count) ? count : 0;
        } catch {
            return 0;
        }
    }

    /**
     * Verifica si un request está permitido. Retorna true si OK, false si bloqueado.
     * Cuando bloquea, loguea la razón con warn level.
     */
    async check(orgId: string, userId: string): Promise<{ allowed: boolean; reason?: string }> {
        if (this.redisConnected()) {
            return this.checkRedis(orgId, userId);
        }
        return this.checkMemory(orgId, userId);
    }

    private async checkRedis(orgId: string, userId: string): Promise<{ allowed: boolean; reason?: string }> {
        const bucket = this.hourBucket();
        const day = this.todayKey();

        const [globalCount, orgCount, userCount, dailyCount] = await Promise.all([
            this.redisGet(`${this.keyPrefix}:global:${bucket}`),
            this.redisGet(`${this.keyPrefix}:org:${orgId}:${bucket}`),
            this.redisGet(`${this.keyPrefix}:user:${userId}:${bucket}`),
            this.redisGet(`${this.keyPrefix}:daily:${day}`),
        ]);

        if (globalCount >= this.config.maxRequestsGlobalPerHour) {
            logger.warn('CostGuard BLOCKED: global hourly limit', { count: globalCount, limit: this.config.maxRequestsGlobalPerHour });
            return { allowed: false, reason: `Global limit: ${this.config.maxRequestsGlobalPerHour} req/hour reached` };
        }

        if (orgCount >= this.config.maxRequestsPerOrgPerHour) {
            logger.warn('CostGuard BLOCKED: org hourly limit', { orgId, count: orgCount });
            return { allowed: false, reason: `Org limit: ${this.config.maxRequestsPerOrgPerHour} req/hour reached` };
        }

        if (userCount >= this.config.maxRequestsPerUserPerHour) {
            logger.warn('CostGuard BLOCKED: user hourly limit', { userId, count: userCount });
            return { allowed: false, reason: `User limit: ${this.config.maxRequestsPerUserPerHour} req/hour reached` };
        }

        const estimatedDailyCost = dailyCount * this.config.estimatedCostPerRequest;
        if (estimatedDailyCost >= this.config.dailyBudgetUSD) {
            logger.warn('CostGuard: daily budget exceeded', { estimatedDailyCost, budget: this.config.dailyBudgetUSD });
            return { allowed: false, reason: `Daily AI budget of $${this.config.dailyBudgetUSD} exceeded` };
        }

        return { allowed: true };
    }

    private checkMemory(orgId: string, userId: string): { allowed: boolean; reason?: string } {
        const now = Date.now();
        const hourMs = HOUR_SECONDS * 1000;

        const today = this.todayStart();
        if (this.dailyTotal.dayStart !== today) {
            this.dailyTotal = { count: 0, dayStart: today };
        }

        if (now - this.globalCount.windowStart > hourMs) {
            this.globalCount = { count: 0, windowStart: now };
        }
        if (this.globalCount.count >= this.config.maxRequestsGlobalPerHour) {
            return { allowed: false, reason: `Global limit: ${this.config.maxRequestsGlobalPerHour} req/hour reached` };
        }

        const orgEntry = this.orgCounts.get(orgId);
        if (orgEntry && now - orgEntry.windowStart <= hourMs) {
            if (orgEntry.count >= this.config.maxRequestsPerOrgPerHour) {
                return { allowed: false, reason: `Org limit: ${this.config.maxRequestsPerOrgPerHour} req/hour reached` };
            }
        }

        const userEntry = this.userCounts.get(userId);
        if (userEntry && now - userEntry.windowStart <= hourMs) {
            if (userEntry.count >= this.config.maxRequestsPerUserPerHour) {
                return { allowed: false, reason: `User limit: ${this.config.maxRequestsPerUserPerHour} req/hour reached` };
            }
        }

        const estimatedDailyCost = this.dailyTotal.count * this.config.estimatedCostPerRequest;
        if (estimatedDailyCost >= this.config.dailyBudgetUSD) {
            return { allowed: false, reason: `Daily AI budget of $${this.config.dailyBudgetUSD} exceeded` };
        }

        return { allowed: true };
    }

    /**
     * Registra un request completado. Llamar DESPUÉS de que el request fue exitoso.
     */
    async record(orgId: string, userId: string): Promise<void> {
        if (this.redisConnected()) {
            const bucket = this.hourBucket();
            const day = this.todayKey();
            // Las 4 INCR son independientes y pueden paralelizarse.
            await Promise.all([
                this.redisIncr(`${this.keyPrefix}:global:${bucket}`, HOUR_SECONDS * 2),
                this.redisIncr(`${this.keyPrefix}:org:${orgId}:${bucket}`, HOUR_SECONDS * 2),
                this.redisIncr(`${this.keyPrefix}:user:${userId}:${bucket}`, HOUR_SECONDS * 2),
                this.redisIncr(`${this.keyPrefix}:daily:${day}`, DAY_SECONDS * 2),
            ]);
            return;
        }

        // Fallback en memoria
        const now = Date.now();
        const hourMs = HOUR_SECONDS * 1000;

        if (now - this.globalCount.windowStart > hourMs) {
            this.globalCount = { count: 1, windowStart: now };
        } else {
            this.globalCount.count++;
        }

        const orgEntry = this.orgCounts.get(orgId);
        if (!orgEntry || now - orgEntry.windowStart > hourMs) {
            this.orgCounts.set(orgId, { count: 1, windowStart: now });
        } else {
            orgEntry.count++;
        }

        const userEntry = this.userCounts.get(userId);
        if (!userEntry || now - userEntry.windowStart > hourMs) {
            this.userCounts.set(userId, { count: 1, windowStart: now });
        } else {
            userEntry.count++;
        }

        this.dailyTotal.count++;
    }

    /** Retorna estadísticas actuales (para monitoring/debug). Prefer Redis si está arriba. */
    async getStats(): Promise<{ global: number; daily: number; estimatedDailyCost: string; backend: 'redis' | 'memory' }> {
        if (this.redisConnected()) {
            const bucket = this.hourBucket();
            const day = this.todayKey();
            const [global, daily] = await Promise.all([
                this.redisGet(`${this.keyPrefix}:global:${bucket}`),
                this.redisGet(`${this.keyPrefix}:daily:${day}`),
            ]);
            return {
                global,
                daily,
                estimatedDailyCost: `$${(daily * this.config.estimatedCostPerRequest).toFixed(2)}`,
                backend: 'redis',
            };
        }

        return {
            global: this.globalCount.count,
            daily: this.dailyTotal.count,
            estimatedDailyCost: `$${(this.dailyTotal.count * this.config.estimatedCostPerRequest).toFixed(2)}`,
            backend: 'memory',
        };
    }

    private todayStart(): number {
        const d = new Date();
        d.setHours(0, 0, 0, 0);
        return d.getTime();
    }
}

/** Singleton global — compartido entre todos los servicios de IA */
export const aiCostGuard = new CostGuard();
