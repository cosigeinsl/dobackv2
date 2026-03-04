/**
 * Export "manual QA samples" para validar en mapa.
 * 1–2 violaciones por violationType (grave, moderada, leve, SPEED_EXCESS_NO_EVIDENCE)
 * 1–2 por highway (rawOsmTags->>'highway'): motorway, trunk, motorway_link, trunk_link,
 * secondary, residential, service, track/path (raros)
 *
 * Output: JSON + CSV. Ordenado por confirmationStatus (CONFIRMED primero).
 *
 * Uso:
 *   npm run export:manual-qa-samples
 *   npm run export:manual-qa-samples -- --since=24
 *   npm run export:manual-qa-samples -- --all
 */

import * as path from 'path';
import * as fs from 'fs';
import './regenerar-env';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { parseSpeedFilterArgs, buildSpeedFilterWhere } from './speed-filter-utils';

const VIOLATION_TYPES = ['grave', 'moderada', 'leve', 'SPEED_EXCESS_NO_EVIDENCE'] as const;
const HIGHWAYS = [
    'motorway',
    'trunk',
    'motorway_link',
    'trunk_link',
    'secondary',
    'residential',
    'service',
    'track',
    'path'
] as const;
const SAMPLES_PER_BUCKET = 2;
const CONFIRMATION_ORDER = ['CONFIRMED', 'NOT_CONFIRMED', 'REJECTED'];

interface ContextPoint {
    lat: number;
    lon: number;
    speed: number;
    timestamp: string;
    matchDistance?: number;
    highway?: string;
}

interface QASample {
    id: string;
    sessionId: string;
    timestamp: string;
    lat: number;
    lon: number;
    speed: number;
    speedLimit: number;
    violationType: string;
    /** Siempre presente: límite DGT por tipo vía (para entender finalLimit = min(truckLimitDgt, roadLimitReal)) */
    truckLimitDgt: number | null;
    /** Siempre presente: límite real de la vía OSM (señal) */
    roadLimitReal: number | null;
    roadLimitSource?: string;
    limitSource?: string;
    ruleApplied?: string;
    reasonCodes: string[];
    confirmationStatus: string | null;
    matchDistance?: number;
    matchType?: string;
    valhallaRoadClass?: string;
    roadType: string;
    highway?: string;
    vehicleId: string;
    vehicleName?: string;
    vehiclePlate?: string;
    hasLimitConflict: boolean;
    /** Cuando hasLimitConflict: origen del límite (wayId/spatial/valhalla) para identificar fuente del conflicto */
    conflictSource?: string;
    /** Ventana de contexto: ±2 puntos o ±30s para revisar continuidad */
    contextWindow?: { before: ContextPoint[]; after: ContextPoint[] };
}

function sortByConfirmation<T extends { confirmationStatus: string | null }>(items: T[]): T[] {
    return [...items].sort((a, b) => {
        const idxA = CONFIRMATION_ORDER.indexOf(a.confirmationStatus ?? '');
        const idxB = CONFIRMATION_ORDER.indexOf(b.confirmationStatus ?? '');
        const orderA = idxA >= 0 ? idxA : 999;
        const orderB = idxB >= 0 ? idxB : 999;
        return orderA - orderB;
    });
}

function toCSV(samples: QASample[]): string {
    const headers = [
        'id',
        'sessionId',
        'timestamp',
        'lat',
        'lon',
        'speed',
        'speedLimit',
        'violationType',
        'truckLimitDgt',
        'roadLimitReal',
        'roadLimitSource',
        'limitSource',
        'ruleApplied',
        'reasonCodes',
        'confirmationStatus',
        'matchDistance',
        'matchType',
        'valhallaRoadClass',
        'roadType',
        'highway',
        'vehicleId',
        'vehicleName',
        'vehiclePlate',
        'hasLimitConflict',
        'conflictSource'
    ];
    const escape = (v: unknown): string => {
        if (v == null) return '';
        const s = String(v);
        if (s.includes(',') || s.includes('"') || s.includes('\n')) {
            return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
    };
    const rows = samples.map((s) =>
        headers
            .map((h) => {
                const val = (s as unknown as Record<string, unknown>)[h];
                if (h === 'reasonCodes' && Array.isArray(val)) return escape(val.join(';'));
                return escape(val);
            })
            .join(',')
    );
    return [headers.join(','), ...rows].join('\n');
}

async function main() {
    const args = parseSpeedFilterArgs();
    const { where, since } = buildSpeedFilterWhere(args);

    if (!args.allHistorical) {
        logger.info(`Filtro: analysisVersion=SE3.2 y createdAt >= ${since.toISOString()} (últimas ${args.sinceHours}h)`);
    } else {
        logger.info('Modo --all: sin filtro (todo el histórico)');
    }

    const baseWhere = Object.keys(where).length > 0 ? { ...where } : {};

    const violations = await prisma.speedViolation.findMany({
        where: baseWhere,
        select: {
            id: true,
            sessionId: true,
            timestamp: true,
            lat: true,
            lon: true,
            speed: true,
            speedLimit: true,
            violationType: true,
            roadType: true,
            confirmationStatus: true,
            limitSource: true,
            ruleApplied: true,
            matchDistance: true,
            matchType: true,
            valhallaRoadClass: true,
            rawOsmTags: true,
            reasonCodes: true,
            vehicleId: true
        }
    });

    const violationById = new Map(violations.map((v) => [v.id, v]));

    const vehicleIds = [...new Set(violations.map((v) => v.vehicleId))];
    const vehicles = await prisma.vehicle.findMany({
        where: { id: { in: vehicleIds } },
        select: { id: true, name: true, licensePlate: true }
    });
    const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));

    const toSample = (v: (typeof violations)[0]): QASample => {
        const raw = v.rawOsmTags as {
            truckLimitDgt?: number;
            roadLimitReal?: number;
            roadLimitSource?: string;
            highway?: string;
        } | null;
        const codes = (v.reasonCodes as string[] | null) ?? [];
        const veh = vehicleMap.get(v.vehicleId);
        return {
            id: v.id,
            sessionId: v.sessionId,
            timestamp: v.timestamp.toISOString(),
            lat: v.lat,
            lon: v.lon,
            speed: v.speed,
            speedLimit: v.speedLimit,
            violationType: v.violationType,
            truckLimitDgt: raw?.truckLimitDgt ?? null,
            roadLimitReal: raw?.roadLimitReal ?? null,
            roadLimitSource: raw?.roadLimitSource,
            limitSource: v.limitSource ?? undefined,
            ruleApplied: v.ruleApplied ?? undefined,
            reasonCodes: codes,
            confirmationStatus: v.confirmationStatus,
            matchDistance: v.matchDistance ?? undefined,
            matchType: v.matchType ?? undefined,
            valhallaRoadClass: v.valhallaRoadClass ?? undefined,
            roadType: v.roadType,
            highway: raw?.highway ?? undefined,
            vehicleId: v.vehicleId,
            vehicleName: veh?.name ?? undefined,
            vehiclePlate: veh?.licensePlate ?? undefined,
            hasLimitConflict: codes.includes('LIMIT_CONFLICT_WITH_CORRIDOR'),
            conflictSource: codes.includes('LIMIT_CONFLICT_WITH_CORRIDOR')
                ? (raw?.roadLimitSource ?? v.limitSource ?? undefined)
                : undefined
        };
    };

    const allSamples = violations.map((v) => toSample(v));
    const seenIds = new Set<string>();
    const result: QASample[] = [];

    // Por violationType
    for (const vType of VIOLATION_TYPES) {
        const typed = allSamples.filter((s) => violationById.get(s.id)?.violationType === vType);
        const sorted = sortByConfirmation(typed);
        for (let i = 0; i < SAMPLES_PER_BUCKET && i < sorted.length; i++) {
            const s = sorted[i]!;
            if (!seenIds.has(s.id)) {
                seenIds.add(s.id);
                result.push(s);
            }
        }
    }

    // Por highway (rawOsmTags->>'highway')
    const highwayGroups: Record<string, string[]> = {
        motorway: ['motorway'],
        trunk: ['trunk'],
        motorway_link: ['motorway_link'],
        trunk_link: ['trunk_link'],
        secondary: ['secondary'],
        residential: ['residential'],
        service: ['service'],
        'track/path': ['track', 'path']
    };

    for (const [, hwValues] of Object.entries(highwayGroups)) {
        const byHighway = allSamples.filter((s) => {
            const h = (s.highway ?? '').toLowerCase();
            return hwValues.some((hv) => h === hv);
        });
        const sorted = sortByConfirmation(byHighway);
        for (let i = 0; i < SAMPLES_PER_BUCKET && i < sorted.length; i++) {
            const s = sorted[i]!;
            if (!seenIds.has(s.id)) {
                seenIds.add(s.id);
                result.push(s);
            }
        }
    }

    // Ordenar resultado final: CONFIRMED primero
    const finalSorted = sortByConfirmation(result);

    // Context window: ±2 puntos o ±30s por sample
    const sessionIds = [...new Set(finalSorted.map((s) => s.sessionId))];
    const violationsBySession = new Map<string, typeof violations>();
    for (const sid of sessionIds) {
        const sessViols = violations
            .filter((v) => v.sessionId === sid)
            .sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
        violationsBySession.set(sid, sessViols);
    }
    const WINDOW_MS = 30 * 1000;
    for (const sample of finalSorted) {
        const sessViols = violationsBySession.get(sample.sessionId) ?? [];
        const sampleTime = new Date(sample.timestamp).getTime();
        const idx = sessViols.findIndex((v) => v.id === sample.id);
        const toContextPoint = (v: (typeof violations)[0]): ContextPoint => {
            const r = v.rawOsmTags as { highway?: string } | null;
            return {
                lat: v.lat,
                lon: v.lon,
                speed: v.speed,
                timestamp: v.timestamp.toISOString(),
                matchDistance: v.matchDistance ?? undefined,
                highway: r?.highway ?? undefined
            };
        };
        let before: ContextPoint[] = [];
        let after: ContextPoint[] = [];
        if (idx >= 0) {
            before = sessViols
                .slice(Math.max(0, idx - 2), idx)
                .map(toContextPoint);
            after = sessViols
                .slice(idx + 1, idx + 3)
                .map(toContextPoint);
        }
        if (before.length < 2 || after.length < 2) {
            const byTime = sessViols.filter(
                (v) => Math.abs(v.timestamp.getTime() - sampleTime) <= WINDOW_MS && v.id !== sample.id
            );
            const beforeByTime = byTime.filter((v) => v.timestamp.getTime() < sampleTime).slice(-2);
            const afterByTime = byTime.filter((v) => v.timestamp.getTime() > sampleTime).slice(0, 2);
            if (before.length < 2 && beforeByTime.length > before.length) before = beforeByTime.map(toContextPoint);
            if (after.length < 2 && afterByTime.length > after.length) after = afterByTime.map(toContextPoint);
        }
        sample.contextWindow = { before, after };
    }

    const auditDir = path.join(__dirname, '../audit');
    if (!fs.existsSync(auditDir)) fs.mkdirSync(auditDir, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

    const output = {
        filter: { analysisVersion: 'SE3.2', since: since.toISOString(), allHistorical: args.allHistorical },
        totalSamples: finalSorted.length,
        violations: finalSorted
    };

    const jsonPath = path.join(auditDir, `manual-qa-samples-${timestamp}.json`);
    fs.writeFileSync(jsonPath, JSON.stringify(output, null, 2), 'utf-8');

    const csvPath = path.join(auditDir, `manual-qa-samples-${timestamp}.csv`);
    fs.writeFileSync(csvPath, toCSV(finalSorted), 'utf-8');

    logger.info(`✅ QA samples exportados: ${jsonPath}`);
    logger.info(`✅ CSV: ${csvPath} (${finalSorted.length} muestras)`);
}

main()
    .then(() => process.exit(0))
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    });
