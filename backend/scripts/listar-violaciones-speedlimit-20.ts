#!/usr/bin/env ts-node
/**
 * Lista violaciones con speedLimit=20 para reproducir falsos positivos en Madrid centro.
 * Uso: npx ts-node scripts/listar-violaciones-speedlimit-20.ts [minLat] [maxLat] [minLon] [maxLon]
 *
 * Por defecto: Madrid centro (40.40-40.45, -3.72 a -3.65)
 * Para diagnosticar cada caso: npm run diagnostico:limites -- <lat> <lon>
 */

import * as path from 'path';
import * as dotenv from 'dotenv';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { prisma } from '../src/lib/prisma';

const { logger } = require('./utils/logger');
const MADRID_CENTRO = {
    minLat: 40.40,
    maxLat: 40.45,
    minLon: -3.72,
    maxLon: -3.65
};
async function main() {
    const args = process.argv.slice(2);
    const minLat = args[0] ? parseFloat(args[0]) : MADRID_CENTRO.minLat;
    const maxLat = args[1] ? parseFloat(args[1]) : MADRID_CENTRO.maxLat;
    const minLon = args[2] ? parseFloat(args[2]) : MADRID_CENTRO.minLon;
    const maxLon = args[3] ? parseFloat(args[3]) : MADRID_CENTRO.maxLon;

    logger.info('\n=== VIOLACIONES CON SPEEDLIMIT=20 ===\n');
    logger.info(`Zona: lat [${minLat}, ${maxLat}], lon [${minLon}, ${maxLon}]\n`);

    const violations = await prisma.$queryRaw<
        Array<{
            id: string;
            sessionId: string;
            lat: number;
            lon: number;
            timestamp: Date;
            speed: number;
            speedLimit: number;
            excess: number;
            source: string | null;
            roadType: string | null;
            reviewStatus: string | null;
            confidenceScore: number | null;
            osmWayId: bigint | null;
        }>
    >`
        SELECT id, "sessionId", lat, lon, timestamp, speed, "speedLimit", excess, source, "roadType",
               "reviewStatus", "confidenceScore", "osmWayId"
        FROM speed_violations
        WHERE "speedLimit" = 20
          AND lat BETWEEN ${minLat} AND ${maxLat}
          AND lon BETWEEN ${minLon} AND ${maxLon}
        ORDER BY timestamp DESC
        LIMIT 20
    `;

    if (violations.length === 0) {
        logger.info('No se encontraron violaciones con speedLimit=20 en la zona indicada.');
        logger.info('\nPara diagnosticar un punto: npm run diagnostico:limites -- <lat> <lon>\n');
        await prisma.$disconnect();
        return;
    }

    logger.info(`Encontradas ${violations.length} violaciones:\n`);
    logger.info(
        '| # | sessionId | lat | lon | speed | limit | excess | source | reviewStatus | conf | osmWayId |'
    );
    logger.info('|---|-----------|-----|-----|-------|-------|-------|--------|--------------|------|----------|');

    violations.forEach((v, i) => {
        const wayId = v.osmWayId != null ? String(v.osmWayId) : '-';
        const conf = v.confidenceScore != null ? v.confidenceScore.toFixed(2) : '-';
        logger.info(
            `| ${i + 1} | ${v.sessionId.slice(0, 8)}... | ${v.lat.toFixed(4)} | ${v.lon.toFixed(4)} | ${v.speed} | ${v.speedLimit} | ${v.excess} | ${v.source ?? '-'} | ${v.reviewStatus ?? '-'} | ${conf} | ${wayId} |`
        );
    });

    logger.info('\nPara diagnosticar cada punto:');
    violations.slice(0, 5).forEach((v, i) => {
        logger.info(`  ${i + 1}. npm run diagnostico:limites -- ${v.lat} ${v.lon}`);
    });
    logger.info('\nClasificación (A/B/C):');
    logger.info('  (A) OSM tiene maxspeed=20 en esa vía');
    logger.info('  (B) Vía sin maxspeed; default por tipo (living_street)');
    logger.info('  (C) Vía paralela errónea (matching malo)\n');
    await prisma.$disconnect();
}

main().catch((e) => {
    logger.error(e);
    process.exit(1);
});
