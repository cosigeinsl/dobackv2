/**
 * Script de auditoría manual: 2 violaciones por violationType (grave, moderada, leve, SPEED_EXCESS_NO_EVIDENCE).
 * Para inspección con Google Maps + visor interno.
 *
 * Uso:
 *   npm run audit:manual-sample
 *   npm run audit:manual-sample -- --since=24
 *   npm run audit:manual-sample -- --all
 */

import * as path from 'path';
import * as fs from 'fs';
import './regenerar-env';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { parseSpeedFilterArgs, buildSpeedFilterWhere } from './speed-filter-utils';

const VIOLATION_TYPES = ['grave', 'moderada', 'leve', 'SPEED_EXCESS_NO_EVIDENCE'] as const;
const SAMPLES_PER_TYPE = 2;
const CONFIRMATION_ORDER = ['CONFIRMED', 'NOT_CONFIRMED', 'REJECTED'];

async function main() {
    const args = parseSpeedFilterArgs();
    const { where, since } = buildSpeedFilterWhere(args);

    if (!args.allHistorical) {
        logger.info(`Filtro: analysisVersion=SE3.2 y createdAt >= ${since.toISOString()} (últimas ${args.sinceHours}h)`);
    } else {
        logger.info('Modo --all: sin filtro (todo el histórico)');
    }

    const baseWhere = Object.keys(where).length > 0 ? { ...where } : {};

    const samples: Array<{
        id: string;
        sessionId: string;
        timestamp: Date;
        lat: number;
        lon: number;
        speed: number;
        speedLimit: number;
        violationType: string;
        confirmationStatus: string | null;
        matchDistance: number | null;
        matchType: string | null;
        valhallaRoadClass: string | null;
        roadType: string;
        limitSource: string | null;
        ruleApplied: string | null;
        truckLimitDgt?: number;
        roadLimitReal?: number;
        roadLimitSource?: string;
        highway?: string;
        reasonCodes: string[];
        hasLimitConflict: boolean;
    }> = [];

    for (const vType of VIOLATION_TYPES) {
        const violations = await prisma.speedViolation.findMany({
            where: { ...baseWhere, violationType: vType },
            select: {
                id: true,
                sessionId: true,
                timestamp: true,
                lat: true,
                lon: true,
                speed: true,
                speedLimit: true,
                violationType: true,
                confirmationStatus: true,
                matchDistance: true,
                matchType: true,
                valhallaRoadClass: true,
                roadType: true,
                limitSource: true,
                ruleApplied: true,
                rawOsmTags: true,
                reasonCodes: true
            },
            take: 50
        });

        // Ordenar: CONFIRMED primero, NOT_CONFIRMED, REJECTED
        const sorted = violations.sort((a, b) => {
            const idxA = CONFIRMATION_ORDER.indexOf(a.confirmationStatus ?? '');
            const idxB = CONFIRMATION_ORDER.indexOf(b.confirmationStatus ?? '');
            const orderA = idxA >= 0 ? idxA : 999;
            const orderB = idxB >= 0 ? idxB : 999;
            return orderA - orderB;
        });

        const selected = sorted.slice(0, SAMPLES_PER_TYPE);

        for (const v of selected) {
            const raw = v.rawOsmTags as { truckLimitDgt?: number; roadLimitReal?: number; roadLimitSource?: string; highway?: string } | null;
            const codes = (v.reasonCodes as string[] | null) ?? [];
            samples.push({
                id: v.id,
                sessionId: v.sessionId,
                timestamp: v.timestamp,
                lat: v.lat,
                lon: v.lon,
                speed: v.speed,
                speedLimit: v.speedLimit,
                violationType: v.violationType,
                confirmationStatus: v.confirmationStatus,
                matchDistance: v.matchDistance,
                matchType: v.matchType,
                valhallaRoadClass: v.valhallaRoadClass,
                roadType: v.roadType,
                limitSource: v.limitSource,
                ruleApplied: v.ruleApplied,
                truckLimitDgt: raw?.truckLimitDgt,
                roadLimitReal: raw?.roadLimitReal,
                roadLimitSource: raw?.roadLimitSource,
                highway: raw?.highway,
                reasonCodes: codes,
                hasLimitConflict: codes.includes('LIMIT_CONFLICT_WITH_CORRIDOR')
            });
        }

        if (selected.length < SAMPLES_PER_TYPE) {
            logger.info(`  ${vType}: ${selected.length} (disponibles < ${SAMPLES_PER_TYPE})`);
        }
    }

    const auditDir = path.join(__dirname, '../audit');
    if (!fs.existsSync(auditDir)) fs.mkdirSync(auditDir, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const auditPath = path.join(auditDir, `manual-audit-sample-${timestamp}.json`);

    const output = {
        filter: { analysisVersion: 'SE3.2', since: since.toISOString(), allHistorical: args.allHistorical },
        samplesPerType: SAMPLES_PER_TYPE,
        totalSamples: samples.length,
        violations: samples
    };

    fs.writeFileSync(auditPath, JSON.stringify(output, null, 2), 'utf-8');
    logger.info(`✅ Auditoría guardada: ${auditPath} (${samples.length} violaciones)`);
}

main()
    .then(() => process.exit(0))
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    });
