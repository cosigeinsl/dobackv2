/**
 * Diagnóstico SPEED_EXCESS_NO_EVIDENCE
 * Métricas separadas: sancionables vs auditoría NO_EVIDENCE.
 * Distribución por roadClass, matchType, matchDistance, candidatesCount y _noEvidenceAudit.
 */

import './regenerar-env';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

const ROAD_CLASSES_AUDIT = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'service_other'];

async function main() {
    const noEvidence = await prisma.speedViolation.findMany({
        where: { violationType: 'SPEED_EXCESS_NO_EVIDENCE' },
        select: {
            id: true,
            sessionId: true,
            timestamp: true,
            speed: true,
            valhallaRoadClass: true,
            matchType: true,
            matchDistance: true,
            rawOsmTags: true,
            limitSource: true,
            ruleApplied: true
        },
        take: 2000
    });

    if (noEvidence.length === 0) {
        logger.info('No hay SPEED_EXCESS_NO_EVIDENCE en la BD');
        return;
    }

    const byRoadClass: Record<string, number> = {};
    const byMatchType: Record<string, number> = {};
    const matchDistBuckets = { '0-15': 0, '15-30': 0, '30-50': 0, '>50': 0, null: 0 };
    const hasCandidates = { yes: 0, no: 0 };
    let roadClassAudit = 0;
    let matchedDist15 = 0;
    const motorwayMatchedDist15: Array<Record<string, unknown>> = [];

    for (const v of noEvidence) {
        const rc = v.valhallaRoadClass ?? 'null';
        byRoadClass[rc] = (byRoadClass[rc] || 0) + 1;

        const rcLower = (rc as string).toLowerCase();
        if (ROAD_CLASSES_AUDIT.some((r) => rcLower.includes(r))) roadClassAudit++;

        const mt = v.matchType ?? 'null';
        byMatchType[mt] = (byMatchType[mt] || 0) + 1;

        const md = v.matchDistance;
        if (md == null) matchDistBuckets.null++;
        else if (md < 15) {
            matchDistBuckets['0-15']++;
            if (mt === 'matched') matchedDist15++;
        } else if (md < 30) matchDistBuckets['15-30']++;
        else if (md < 50) matchDistBuckets['30-50']++;
        else matchDistBuckets['>50']++;

        const raw = v.rawOsmTags as { _noEvidenceCandidates?: unknown[]; _noEvidenceAudit?: Record<string, unknown> } | null;
        const candidates = raw?._noEvidenceCandidates;
        const audit = raw?._noEvidenceAudit;
        if (candidates && Array.isArray(candidates) && candidates.length > 0) hasCandidates.yes++;
        else hasCandidates.no++;

        const isMotorway = rcLower.includes('motorway') || rcLower.includes('trunk');
        if (isMotorway && v.matchType === 'matched' && (v.matchDistance ?? 999) < 15) {
            motorwayMatchedDist15.push({
                sessionId: v.sessionId,
                timestamp: v.timestamp,
                speed: v.speed,
                roadClass: v.valhallaRoadClass,
                matchType: v.matchType,
                matchDistance: v.matchDistance,
                hasCandidates: !!(candidates && candidates.length > 0),
                candidatesCount: Array.isArray(candidates) ? candidates.length : 0,
                audit
            });
        }
    }

    const total = noEvidence.length;
    const pct = (n: number) => ((n / total) * 100).toFixed(1);

    logger.info('=== DIAGNÓSTICO SPEED_EXCESS_NO_EVIDENCE ===');
    logger.info(`Total muestreado: ${total}`);
    logger.info('--- Métricas separadas (sancionables vs auditoría) ---');
    logger.info(`  % con roadClass in (motorway,trunk,primary,secondary,tertiary,service_other): ${pct(roadClassAudit)}%`);
    logger.info(`  % con matchType=matched y dist<15: ${pct(matchedDist15)}%`);
    logger.info(`  % con candidatesCount=0: ${pct(hasCandidates.no)}%`);
    logger.info(`  % con candidatesCount>0: ${pct(hasCandidates.yes)}%`);
    logger.info('--- Por valhallaRoadClass ---');
    for (const [k, v] of Object.entries(byRoadClass).sort((a, b) => b[1] - a[1])) {
        logger.info(`  ${k}: ${v} (${pct(v)})`);
    }
    logger.info('--- Por matchType ---');
    for (const [k, v] of Object.entries(byMatchType).sort((a, b) => b[1] - a[1])) {
        logger.info(`  ${k}: ${v} (${pct(v)})`);
    }
    logger.info('--- Por matchDistance ---');
    logger.info(`  0-15m: ${matchDistBuckets['0-15']} (${pct(matchDistBuckets['0-15'])})`);
    logger.info(`  15-30m: ${matchDistBuckets['15-30']} (${pct(matchDistBuckets['15-30'])})`);
    logger.info(`  30-50m: ${matchDistBuckets['30-50']} (${pct(matchDistBuckets['30-50'])})`);
    logger.info(`  >50m: ${matchDistBuckets['>50']} (${pct(matchDistBuckets['>50'])})`);
    logger.info(`  null: ${matchDistBuckets.null} (${pct(matchDistBuckets.null)})`);
    logger.info('--- Candidatos (_noEvidenceCandidates) ---');
    logger.info(`  Con candidatos: ${hasCandidates.yes} (${pct(hasCandidates.yes)})`);
    logger.info(`  Sin candidatos: ${hasCandidates.no} (${pct(hasCandidates.no)})`);

    if (motorwayMatchedDist15.length > 0) {
        logger.warn(`BUG POTENCIAL: motorway+matched+dist<15 (pérdida evidencia): ${motorwayMatchedDist15.length}`);
        logger.info('Sample: ' + JSON.stringify(motorwayMatchedDist15.slice(0, 5), null, 2));
    } else {
        logger.info('No hay motorway+matched+dist<15 → contabilidad, no bug');
    }

    const sample = noEvidence.slice(0, 20).map((v) => {
        const raw = v.rawOsmTags as { _noEvidenceCandidates?: unknown[]; _noEvidenceAudit?: Record<string, unknown> } | null;
        const candidates = raw?._noEvidenceCandidates;
        return {
            sessionId: v.sessionId,
            ts: v.timestamp,
            speed: v.speed,
            roadClass: v.valhallaRoadClass,
            matchType: v.matchType,
            matchDist: v.matchDistance,
            candidatesCount: Array.isArray(candidates) ? candidates.length : 0,
            audit: raw?._noEvidenceAudit
        };
    });
    logger.info('--- 20 LÍNEAS SAMPLE REAL ---');
    logger.info(JSON.stringify(sample, null, 2));
}

main()
    .then(() => process.exit(0))
    .catch((e) => {
        console.error(e);
        process.exit(1);
    });
