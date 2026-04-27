/**
 * Filtro compartido para validacion-motor-velocidad y sanity-report-motor-velocidad.
 * Garantiza que ambos scripts usen exactamente el mismo criterio (analysisVersion + createdAt).
 */

import { ANALYSIS_VERSION } from '../services/speedAnalyzer';

export interface SpeedFilterArgs {
    allHistorical: boolean;
    sinceHours: number;
}

export interface SpeedFilterWhere {
    analysisVersion?: string;
    createdAt?: { gte: Date };
}

export function parseSpeedFilterArgs(): SpeedFilterArgs {
    const args = process.argv.slice(2);
    let allHistorical = false;
    let sinceHours = 2;
    for (const a of args) {
        if (a === '--all') allHistorical = true;
        else if (a.startsWith('--since=')) {
            const n = parseInt(a.split('=')[1], 10);
            if (!Number.isNaN(n) && n > 0) sinceHours = n;
        }
    }
    return { allHistorical, sinceHours };
}

export function buildSpeedFilterWhere(args: SpeedFilterArgs): { where: SpeedFilterWhere; since: Date } {
    const where: SpeedFilterWhere = {};
    const since = new Date();
    since.setHours(since.getHours() - args.sinceHours);
    if (!args.allHistorical) {
        where.analysisVersion = ANALYSIS_VERSION;
        where.createdAt = { gte: since };
    }
    return { where, since };
}
