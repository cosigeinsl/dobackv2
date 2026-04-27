/**
 * Validación objetiva del motor de velocidad post-regeneración.
 * Reporta: % SPEED_EXCESS_NO_EVIDENCE, % TRUCK_ONLY_DGT, % MIN_TRUCK_AND_ROAD,
 * distribución roadLimitReal, fuente roadLimitReal, motorway/trunk matched dist<15 en NO_EVIDENCE.
 *
 * IMPORTANTE: Por defecto filtra por el último run (analysisVersion + createdAt) para no mezclar
 * histórico viejo (sin campos diagnóstico) con el run reciente. Sin filtro, el histórico contamina
 * las métricas (ej: 78% NO_EVIDENCE cuando el run actual tiene 1.6%).
 *
 * Uso:
 *   npm run validacion:motor-velocidad           # Solo último run (analysisVersion + últimas 2h)
 *   npm run validacion:motor-velocidad -- --all   # Todo el histórico (comparación)
 *   npm run validacion:motor-velocidad -- --since=24  # Últimas 24h
 */

import './regenerar-env';
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { parseSpeedFilterArgs, buildSpeedFilterWhere } from './speed-filter-utils';

async function main() {
    const args = parseSpeedFilterArgs();
    const { where, since } = buildSpeedFilterWhere(args);

    if (!args.allHistorical) {
        logger.info(`Filtro: analysisVersion=SE3.2 y createdAt >= ${since.toISOString()} (últimas ${args.sinceHours}h)`);
    } else {
        logger.info('Modo --all: sin filtro (todo el histórico)');
    }

    const filterApplied = Object.keys(where).length > 0;

    const violations = await prisma.speedViolation.findMany({
        where: filterApplied ? where : undefined,
        select: {
            sessionId: true,
            violationType: true,
            ruleApplied: true,
            rawOsmTags: true,
            valhallaRoadClass: true,
            matchType: true,
            matchDistance: true
        }
    });

    const all = violations;
    const sesionesDistintas = new Set(violations.map((v) => v.sessionId)).size;

    const total = all.length;

    // Diagnóstico OSM: % puntos con wayIdResult, osmSpatialResult, osmSpatialSourceOsm
    type RawWithDiag = { hadWayIdResult?: boolean; hadOsmSpatialResult?: boolean; osmSpatialSourceOsm?: boolean; _noEvidenceAudit?: { hadWayIdResult?: boolean; hadOsmSpatialResult?: boolean; osmSpatialSourceOsm?: boolean } };
    let withWayIdResult = 0;
    let withOsmSpatialResult = 0;
    let withOsmSpatialSourceOsm = 0;
    let withDiagFields = 0;
    if (total === 0) {
        if (!args.allHistorical) {
            logger.info('No hay violaciones en la ventana filtrada. Probar --since=24 o --all para ampliar.');
        } else {
            logger.info('No hay violaciones en la BD. Ejecutar regeneración primero.');
        }
        return;
    }

    const byType: Record<string, number> = {};
    const byRule: Record<string, number> = {};
    let noEvidence = 0;
    let motorwayTrunkMatchedDist15 = 0;
    const minTruckRoad: Array<{ roadLimitReal: number; roadLimitSource?: string }> = [];
    const roadLimitDist: Record<number, number> = {};
    const roadLimitSourceCount: Record<string, number> = { wayId: 0, spatial: 0, valhalla: 0 };

    for (const v of all) {
        byType[v.violationType] = (byType[v.violationType] || 0) + 1;
        const rule = v.ruleApplied ?? 'null';
        byRule[rule] = (byRule[rule] || 0) + 1;

        if (v.violationType === 'SPEED_EXCESS_NO_EVIDENCE') {
            noEvidence++;
            const rc = (v.valhallaRoadClass ?? '').toLowerCase();
            const isMotorway = rc.includes('motorway') || rc.includes('trunk');
            if (isMotorway && v.matchType === 'matched' && (v.matchDistance ?? 999) < 15) {
                motorwayTrunkMatchedDist15++;
            }
        }

        const raw = v.rawOsmTags as RawWithDiag | null;
        const hadWay = raw?.hadWayIdResult ?? raw?._noEvidenceAudit?.hadWayIdResult;
        const hadSpatial = raw?.hadOsmSpatialResult ?? raw?._noEvidenceAudit?.hadOsmSpatialResult;
        const spatialOsm = raw?.osmSpatialSourceOsm ?? raw?._noEvidenceAudit?.osmSpatialSourceOsm;
        if (hadWay != null || hadSpatial != null || spatialOsm != null) {
            withDiagFields++;
            if (hadWay === true) withWayIdResult++;
            if (hadSpatial === true) withOsmSpatialResult++;
            if (spatialOsm === true) withOsmSpatialSourceOsm++;
        }

        if (v.ruleApplied === 'MIN_TRUCK_AND_ROAD') {
            const raw = v.rawOsmTags as { roadLimitReal?: number; roadLimitSource?: string } | null;
            const rlr = raw?.roadLimitReal;
            const src = raw?.roadLimitSource;
            if (rlr != null && Number.isFinite(rlr)) {
                minTruckRoad.push({ roadLimitReal: rlr, roadLimitSource: src });
                roadLimitDist[rlr] = (roadLimitDist[rlr] || 0) + 1;
                if (src === 'wayId') roadLimitSourceCount.wayId++;
                else if (src === 'spatial') roadLimitSourceCount.spatial++;
                else if (src === 'valhalla') roadLimitSourceCount.valhalla++;
            }
        }
    }

    const pct = (n: number) => ((n / total) * 100).toFixed(1);

    logger.info('=== VALIDACIÓN MOTOR VELOCIDAD (post-regeneración) ===');
    logger.info(`Filtro: analysisVersion=SE3.2, createdAt >= ${since.toISOString()} (mismo que sanity-report)`);
    logger.info(`Total violaciones: ${total}`);
    logger.info(`Sesiones distintas: ${sesionesDistintas}`);
    logger.info('');
    logger.info('--- % por violationType ---');
    logger.info(`  SPEED_EXCESS_NO_EVIDENCE: ${noEvidence} (${pct(noEvidence)}%)`);
    for (const [k, c] of Object.entries(byType).filter(([k]) => k !== 'SPEED_EXCESS_NO_EVIDENCE').sort((a, b) => b[1] - a[1])) {
        logger.info(`  ${k}: ${c} (${pct(c)}%)`);
    }
    logger.info('');
    logger.info('--- % por ruleApplied ---');
    logger.info(`  TRUCK_ONLY_DGT: ${byRule.TRUCK_ONLY_DGT ?? 0} (${pct(byRule.TRUCK_ONLY_DGT ?? 0)}%)`);
    logger.info(`  MIN_TRUCK_AND_ROAD: ${byRule.MIN_TRUCK_AND_ROAD ?? 0} (${pct(byRule.MIN_TRUCK_AND_ROAD ?? 0)}%)`);
    for (const [k, c] of Object.entries(byRule).filter(([k]) => !['TRUCK_ONLY_DGT', 'MIN_TRUCK_AND_ROAD'].includes(k)).sort((a, b) => b[1] - a[1])) {
        logger.info(`  ${k}: ${c} (${pct(c)}%)`);
    }

    if (minTruckRoad.length > 0) {
        const totalMin = minTruckRoad.length;
        const pctMin = (n: number) => ((n / totalMin) * 100).toFixed(1);
        logger.info('');
        logger.info('--- MIN_TRUCK_AND_ROAD: distribución roadLimitReal ---');
        for (const [limit, count] of Object.entries(roadLimitDist).sort((a, b) => Number(a[0]) - Number(b[0]))) {
            logger.info(`  roadLimitReal=${limit}: ${count} (${pctMin(count)}%)`);
        }
        logger.info('');
        logger.info('--- MIN_TRUCK_AND_ROAD: fuente roadLimitReal (wayId > spatial > valhalla) ---');
        logger.info(`  wayId: ${roadLimitSourceCount.wayId} (${pctMin(roadLimitSourceCount.wayId)}%)`);
        logger.info(`  spatial: ${roadLimitSourceCount.spatial} (${pctMin(roadLimitSourceCount.spatial)}%)`);
        logger.info(`  valhalla: ${roadLimitSourceCount.valhalla} (${pctMin(roadLimitSourceCount.valhalla)}%)`);
    }

    logger.info('');
    logger.info('--- SPEED_EXCESS_NO_EVIDENCE: motorway/trunk + matched + dist<15 ---');
    logger.info(`  Casos (debería ser ~0): ${motorwayTrunkMatchedDist15}`);

    if (withDiagFields > 0) {
        const pctDiag = (n: number) => ((n / withDiagFields) * 100).toFixed(1);
        logger.info('');
        logger.info('--- Diagnóstico OSM (violaciones con campos hadWayIdResult/hadOsmSpatialResult) ---');
        logger.info(`  Violaciones con campos diagnóstico: ${withDiagFields} (${((withDiagFields / total) * 100).toFixed(1)}% del total)`);
        logger.info(`  % con wayIdResult (OSM wayId en road_speed_limits): ${withWayIdResult} (${pctDiag(withWayIdResult)}%)`);
        logger.info(`  % con osmSpatialResult (top3 espacial con datos): ${withOsmSpatialResult} (${pctDiag(withOsmSpatialResult)}%)`);
        logger.info(`  % con osmSpatialResult.source === 'osm': ${withOsmSpatialSourceOsm} (${pctDiag(withOsmSpatialSourceOsm)}%)`);
    }

    logger.info('');
    logger.info('--- Confirmación prioridad roadLimitReal ---');
    logger.info('  Código: wayId > spatial > valhalla (CanonicalLimitResolver)');
    logger.info('  Spatial: NO hay filtro explícito service/parking cuando corredor motorway/trunk (pendiente si se requiere)');
}

main()
    .then(() => process.exit(0))
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    });
