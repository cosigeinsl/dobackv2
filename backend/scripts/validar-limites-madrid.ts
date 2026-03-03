#!/usr/bin/env ts-node
/**
 * Valida límites de velocidad contra ground truth Madrid centro.
 * Ejecuta la cadena de resolución (Valhalla + OSM por wayId + espacial + heurística)
 * y compara con los límites esperados.
 *
 * Uso: npm run validar:limites-madrid
 *
 * Requiere: Valhalla habilitado y road_speed_limits con datos Madrid (opcional para fallback).
 */
import * as path from 'path';
import * as fs from 'fs';
import * as dotenv from 'dotenv';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { getTraceAttributes } from '../src/services/MapMatchingService';
import { localSpeedLimitService } from '../src/services/LocalSpeedLimitService';
import { obtenerLimiteVelocidadOptimizado, resolverLimiteVelocidad, detectarTipoVia, resolveLimit20WithEvidence } from '../src/services/speedAnalyzer';
import { config } from '../src/config/env';
import { createLogger } from '../src/utils/logger';

const logger = createLogger('ValidarLimitesMadrid');

interface GroundTruthPoint {
    name: string;
    lat: number;
    lon: number;
    expectedLimit: number;
}

async function resolveLimitForPoint(lat: number, lon: number, observedSpeed = 40): Promise<{ limit: number; source: string }> {
    const tracePoints = [{ lat, lon }, { lat: lat + 0.0001, lon: lon + 0.0001 }];
    const valhallaResponse = await getTraceAttributes(tracePoints);
    const valhallaResult = valhallaResponse.results?.[0];
    const valhallaLimit = valhallaResult?.speedLimit;
    const valhallaWayId = valhallaResult?.wayId ?? null;

    let rawLimit: number;
    let source: string;
    let rawOsmTags: { maxspeed?: number; highway?: string; zone_maxspeed?: string } | undefined;

    if (valhallaLimit != null && valhallaLimit > 0) {
        rawLimit = valhallaLimit;
        source = 'valhalla';
    } else if (valhallaWayId != null) {
        const wayLimit = await localSpeedLimitService.obtenerLimitePorWayId(valhallaWayId);
        if (wayLimit) {
            rawLimit = wayLimit.speedLimit;
            source = 'osm_way';
            rawOsmTags = wayLimit.rawOsmTags as { maxspeed?: number; highway?: string; zone_maxspeed?: string } | undefined;
        } else {
            const info = await obtenerLimiteVelocidadOptimizado(lat, lon, observedSpeed);
            rawLimit = info?.speedLimit ?? resolverLimiteVelocidad(detectarTipoVia(observedSpeed), false, false);
            source = info?.limitSource ?? 'fallback';
            rawOsmTags = info?.rawOsmTags as { maxspeed?: number; highway?: string; zone_maxspeed?: string } | undefined;
        }
    } else {
        const info = await obtenerLimiteVelocidadOptimizado(lat, lon, observedSpeed);
        rawLimit = info?.speedLimit ?? resolverLimiteVelocidad(detectarTipoVia(observedSpeed), false, false);
        source = info?.limitSource ?? 'fallback';
        rawOsmTags = info?.rawOsmTags as { maxspeed?: number; highway?: string; zone_maxspeed?: string } | undefined;
    }

    const resolved = resolveLimit20WithEvidence(rawLimit, rawOsmTags, valhallaResult?.roadClass ?? undefined);
    return { limit: resolved.finalLimit, source };
}

async function main(): Promise<void> {
    const dataPath = path.join(__dirname, 'data', 'madrid-centro-ground-truth.json');
    if (!fs.existsSync(dataPath)) {
        logger.error(`No encontrado: ${dataPath}`);
        process.exit(1);
    }

    const data = JSON.parse(fs.readFileSync(dataPath, 'utf-8')) as { points: GroundTruthPoint[] };
    const points = data.points;

    if (!points?.length) {
        logger.error('Ground truth vacío');
        process.exit(1);
    }

    logger.info(`Validando ${points.length} puntos Madrid centro...`);
    if (!config.valhalla.enabled) {
        logger.warn('Valhalla no habilitado. Solo se usará OSM espacial + heurística.');
    }

    const results: Array<{ point: GroundTruthPoint; obtained: number; source: string; ok: boolean }> = [];
    for (const point of points) {
        try {
            const { limit, source } = await resolveLimitForPoint(point.lat, point.lon);
            const ok = limit === point.expectedLimit;
            results.push({ point, obtained: limit, source, ok });
        } catch (err) {
            logger.warn(`Error en ${point.name}:`, err);
            results.push({ point, obtained: -1, source: 'error', ok: false });
        }
    }

    const okCount = results.filter((r) => r.ok).length;
    const pct = ((okCount / results.length) * 100).toFixed(1);
    logger.info(`\n=== RESULTADOS ===`);
    logger.info(`Aciertos: ${okCount}/${results.length} (${pct}%)`);

    const failures = results.filter((r) => !r.ok);
    if (failures.length > 0) {
        logger.info(`\nFallos:`);
        failures.forEach((f) => {
            logger.info(`  ${f.point.name}: esperado=${f.point.expectedLimit} obtenido=${f.obtained} source=${f.source}`);
        });
    }

    const limit20Count = results.filter((r) => r.obtained === 20).length;
    logger.info(`\n% speedLimit=20: ${((limit20Count / results.length) * 100).toFixed(1)}%`);

    process.exit(failures.length > 0 ? 1 : 0);
}

main().catch((err) => {
    logger.error('Error en validación', { error: err });
    process.exit(1);
});
