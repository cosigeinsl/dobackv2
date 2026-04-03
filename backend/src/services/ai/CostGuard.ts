/**
 * CostGuard — Rate limiter y spending cap para APIs de IA (OpenAI, etc.)
 *
 * Previene facturas descontroladas por:
 * - Loops de requests sin control
 * - Usuarios haciendo queries masivos
 * - Bugs que disparan llamadas en bucle
 *
 * Tracking en memoria (se resetea con restart del servidor).
 * Para persistencia, los totales se loguean en AuditLog periódicamente.
 *
 * @version 1.0.0
 */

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

interface RequestCount {
    count: number;
    windowStart: number;
}

export class CostGuard {
    private config: CostGuardConfig;
    private orgCounts = new Map<string, RequestCount>();
    private userCounts = new Map<string, RequestCount>();
    private globalCount: RequestCount = { count: 0, windowStart: Date.now() };
    private dailyTotal = { count: 0, dayStart: this.todayStart() };

    constructor(config: Partial<CostGuardConfig> = {}) {
        this.config = { ...DEFAULT_CONFIG, ...config };
    }

    /**
     * Verifica si un request está permitido. Retorna true si OK, false si bloqueado.
     * Cuando bloquea, loguea la razón con warn level.
     */
    check(orgId: string, userId: string): { allowed: boolean; reason?: string } {
        const now = Date.now();
        const hourMs = 60 * 60 * 1000;

        // Reset daily counter si cambió el día
        const today = this.todayStart();
        if (this.dailyTotal.dayStart !== today) {
            if (this.dailyTotal.count > 0) {
                logger.info('CostGuard daily reset', {
                    previousDay: new Date(this.dailyTotal.dayStart).toISOString().slice(0, 10),
                    totalRequests: this.dailyTotal.count,
                    estimatedCost: `$${(this.dailyTotal.count * this.config.estimatedCostPerRequest).toFixed(2)}`,
                });
            }
            this.dailyTotal = { count: 0, dayStart: today };
        }

        // Check global
        if (now - this.globalCount.windowStart > hourMs) {
            this.globalCount = { count: 0, windowStart: now };
        }
        if (this.globalCount.count >= this.config.maxRequestsGlobalPerHour) {
            logger.warn('CostGuard BLOCKED: global hourly limit', {
                count: this.globalCount.count,
                limit: this.config.maxRequestsGlobalPerHour,
            });
            return { allowed: false, reason: `Global limit: ${this.config.maxRequestsGlobalPerHour} req/hour reached` };
        }

        // Check per-org
        const orgEntry = this.orgCounts.get(orgId);
        if (orgEntry && now - orgEntry.windowStart <= hourMs) {
            if (orgEntry.count >= this.config.maxRequestsPerOrgPerHour) {
                logger.warn('CostGuard BLOCKED: org hourly limit', { orgId, count: orgEntry.count });
                return { allowed: false, reason: `Org limit: ${this.config.maxRequestsPerOrgPerHour} req/hour reached` };
            }
        }

        // Check per-user
        const userEntry = this.userCounts.get(userId);
        if (userEntry && now - userEntry.windowStart <= hourMs) {
            if (userEntry.count >= this.config.maxRequestsPerUserPerHour) {
                logger.warn('CostGuard BLOCKED: user hourly limit', { userId, count: userEntry.count });
                return { allowed: false, reason: `User limit: ${this.config.maxRequestsPerUserPerHour} req/hour reached` };
            }
        }

        // Daily budget soft check (warn only, don't block)
        const estimatedDailyCost = this.dailyTotal.count * this.config.estimatedCostPerRequest;
        if (estimatedDailyCost >= this.config.dailyBudgetUSD) {
            logger.warn('CostGuard WARNING: daily budget exceeded', {
                estimatedCost: `$${estimatedDailyCost.toFixed(2)}`,
                budget: `$${this.config.dailyBudgetUSD}`,
                totalRequests: this.dailyTotal.count,
            });
        }

        return { allowed: true };
    }

    /**
     * Registra un request completado. Llamar DESPUÉS de que el request fue exitoso.
     */
    record(orgId: string, userId: string): void {
        const now = Date.now();
        const hourMs = 60 * 60 * 1000;

        // Global
        if (now - this.globalCount.windowStart > hourMs) {
            this.globalCount = { count: 1, windowStart: now };
        } else {
            this.globalCount.count++;
        }

        // Per-org
        const orgEntry = this.orgCounts.get(orgId);
        if (!orgEntry || now - orgEntry.windowStart > hourMs) {
            this.orgCounts.set(orgId, { count: 1, windowStart: now });
        } else {
            orgEntry.count++;
        }

        // Per-user
        const userEntry = this.userCounts.get(userId);
        if (!userEntry || now - userEntry.windowStart > hourMs) {
            this.userCounts.set(userId, { count: 1, windowStart: now });
        } else {
            userEntry.count++;
        }

        // Daily
        this.dailyTotal.count++;
    }

    /** Retorna estadísticas actuales (para monitoring/debug) */
    getStats(): { global: number; daily: number; estimatedDailyCost: string; orgs: number; users: number } {
        return {
            global: this.globalCount.count,
            daily: this.dailyTotal.count,
            estimatedDailyCost: `$${(this.dailyTotal.count * this.config.estimatedCostPerRequest).toFixed(2)}`,
            orgs: this.orgCounts.size,
            users: this.userCounts.size,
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
