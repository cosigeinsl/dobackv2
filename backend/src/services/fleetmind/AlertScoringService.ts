import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import type { FleetMindWeights, AlertScoreResult, AlertScoreDimension, DEFAULT_FLEETMIND_WEIGHTS } from '../../types/fleetmind';

const DEFAULTS: FleetMindWeights = {
    severity: 0.30,
    recency: 0.25,
    frequency: 0.20,
    vehicleCriticality: 0.15,
    operationalContext: 0.10
};

const SEVERITY_MAP: Record<string, number> = {
    CRITICAL: 1.0,
    HIGH: 0.75,
    MEDIUM: 0.5,
    LOW: 0.25,
    INFO: 0.1
};

const VEHICLE_TYPE_CRITICALITY: Record<string, number> = {
    FIRE_TRUCK: 1.0,
    AMBULANCE: 1.0,
    BUS: 0.8,
    TRUCK: 0.7,
    VAN: 0.5,
    CAR: 0.4,
    MOTORCYCLE: 0.3
};

/**
 * Score an alert using 5-dimension utility scoring.
 * NEVER throws — returns score=0 on any error to avoid blocking alert creation.
 */
export async function score(
    alertData: { type?: string; severity?: string; vehicleId?: string | null; organizationId: string; metadata?: Record<string, unknown> },
    organizationId: string
): Promise<AlertScoreResult> {
    try {
        const weights = await loadWeights(organizationId);

        const severityDim = scoreSeverity(alertData.severity);
        const recencyDim = 1.0; // New alert = max recency
        const frequencyDim = await scoreFrequency(alertData.type, organizationId);
        const vehicleDim = await scoreVehicleCriticality(alertData.vehicleId, organizationId);
        const operationalDim = scoreOperationalContext(alertData.metadata);

        const dimensions: AlertScoreDimension[] = [
            { name: 'severity', raw: severityDim, weighted: severityDim * weights.severity },
            { name: 'recency', raw: recencyDim, weighted: recencyDim * weights.recency },
            { name: 'frequency', raw: frequencyDim, weighted: frequencyDim * weights.frequency },
            { name: 'vehicleCriticality', raw: vehicleDim, weighted: vehicleDim * weights.vehicleCriticality },
            { name: 'operationalContext', raw: operationalDim, weighted: operationalDim * weights.operationalContext }
        ];

        const totalScore = dimensions.reduce((sum, d) => sum + d.weighted, 0);

        return {
            score: Math.min(Math.max(totalScore, 0), 1),
            dimensions,
            scoredAt: new Date().toISOString()
        };
    } catch (error) {
        logger.error('[AlertScoringService] Scoring failed, returning 0', {
            organizationId,
            error: error instanceof Error ? error.message : String(error)
        });
        return {
            score: 0,
            dimensions: [],
            scoredAt: new Date().toISOString()
        };
    }
}

/**
 * Get ranked alerts for an org, sorted by FleetMind score with live recency adjustment.
 */
export async function getRankedAlerts(
    organizationId: string,
    options?: { limit?: number; acknowledged?: boolean }
): Promise<Array<{ id: string; type: string; severity: string; title: string; metadata: Record<string, unknown>; createdAt: Date; fleetmindScore: number }>> {
    const limit = options?.limit ?? 50;

    const alerts = await prisma.alert.findMany({
        where: {
            organizationId,
            ...(options?.acknowledged !== undefined ? { acknowledged: options.acknowledged } : {})
        },
        orderBy: { createdAt: 'desc' },
        take: limit * 2, // Fetch extra for re-ranking
        select: {
            id: true,
            type: true,
            severity: true,
            title: true,
            metadata: true,
            createdAt: true
        }
    });

    const ranked = alerts.map(alert => {
        const meta = (alert.metadata ?? {}) as Record<string, unknown>;
        const baseScore = typeof meta.fleetmindScore === 'number' ? meta.fleetmindScore : 0;
        const scoredAt = typeof meta.fleetmindScoredAt === 'string' ? meta.fleetmindScoredAt : alert.createdAt.toISOString();

        const adjustedScore = adjustScoreForRecency(baseScore, scoredAt);

        return {
            ...alert,
            metadata: meta,
            fleetmindScore: adjustedScore
        };
    });

    ranked.sort((a, b) => b.fleetmindScore - a.fleetmindScore);

    return ranked.slice(0, limit);
}

// ── Dimension scorers ──────────────────────────────────────────

function scoreSeverity(severity?: string): number {
    if (!severity) return 0.5;
    return SEVERITY_MAP[severity.toUpperCase()] ?? 0.5;
}

async function scoreFrequency(alertType: string | undefined, organizationId: string): Promise<number> {
    if (!alertType) return 0.3;

    const cutoff = new Date(Date.now() - 48 * 60 * 60 * 1000); // 48h window
    const count = await prisma.alert.count({
        where: {
            organizationId,
            type: alertType,
            createdAt: { gte: cutoff }
        }
    });

    // Normalize: 1 alert = 0.2, 5+ = 1.0
    return Math.min(count / 5, 1.0);
}

async function scoreVehicleCriticality(vehicleId: string | null | undefined, organizationId: string): Promise<number> {
    if (!vehicleId) return 0.5;

    const vehicle = await prisma.vehicle.findFirst({
        where: { id: vehicleId, organizationId },
        select: { type: true }
    });

    if (!vehicle?.type) return 0.5;
    return VEHICLE_TYPE_CRITICALITY[vehicle.type] ?? 0.5;
}

function scoreOperationalContext(metadata?: Record<string, unknown>): number {
    if (!metadata) return 0.5;

    let score = 0.5;

    // Boost if on critical route / outside park / emergency lights on
    if (metadata.rotativoOn === true) score = Math.max(score, 0.9);
    if (metadata.inPark === false) score = Math.max(score, 0.7);
    if (metadata.routeCritical === true) score = Math.max(score, 0.8);

    return score;
}

// ── Utilities ──────────────────────────────────────────────────

async function loadWeights(organizationId: string): Promise<FleetMindWeights> {
    try {
        const orgConfig = await prisma.organizationConfig.findUnique({
            where: { organizationId },
            select: { fleetmindWeights: true }
        });

        if (orgConfig?.fleetmindWeights && typeof orgConfig.fleetmindWeights === 'object') {
            const w = orgConfig.fleetmindWeights as Record<string, unknown>;
            return {
                severity: typeof w.severity === 'number' ? w.severity : DEFAULTS.severity,
                recency: typeof w.recency === 'number' ? w.recency : DEFAULTS.recency,
                frequency: typeof w.frequency === 'number' ? w.frequency : DEFAULTS.frequency,
                vehicleCriticality: typeof w.vehicleCriticality === 'number' ? w.vehicleCriticality : DEFAULTS.vehicleCriticality,
                operationalContext: typeof w.operationalContext === 'number' ? w.operationalContext : DEFAULTS.operationalContext
            };
        }
    } catch {
        // Fall through to defaults
    }

    return { ...DEFAULTS };
}

function adjustScoreForRecency(baseScore: number, scoredAt: string): number {
    const ageMs = Date.now() - new Date(scoredAt).getTime();
    const ageHours = ageMs / (1000 * 60 * 60);

    // Recency decay: half-life of 4 hours
    const decayFactor = Math.exp(-ageHours * Math.LN2 / 4);

    // The recency component (25% of total) decays, rest stays stable
    const recencyContribution = baseScore * 0.25;
    const stableContribution = baseScore * 0.75;

    return stableContribution + recencyContribution * decayFactor;
}
