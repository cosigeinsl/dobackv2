/**
 * Diagnóstico: violaciones con speedLimit = 20
 * Objetivo: analizar si los 20 km/h son plausibles o indican error de resolución.
 * NO modifica código ni datos.
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
type Row = Record<string, unknown>;

async function main() {
    logger.info('═══════════════════════════════════════════════════════════════');
    logger.info('  DIAGNÓSTICO: speedLimit = 20 en speed_violations');
    logger.info('═══════════════════════════════════════════════════════════════\n');

    // 1️⃣ Listado completo (ordenado por fecha desc)
    const listado = await prisma.$queryRaw<Row[]>`
        SELECT id, "sessionId", timestamp, lat, lon, "speedLimit",
               source, "limitSource", confidence, "confidenceScore", "reviewStatus",
               "roadType", "vehicleId", "organizationId"
        FROM speed_violations
        WHERE "speedLimit" = 20
        ORDER BY timestamp DESC
    `;

    logger.info('1️⃣ LISTADO COMPLETO (speedLimit = 20)');
    logger.info('───────────────────────────────────────────────────────────────');
    logger.info(`Total registros: ${listado.length}\n`);
    if (listado.length > 0) {
        logger.info('Primeros 15 registros:');
        listado.slice(0, 15).forEach((r, i) => {
            logger.info(`  ${i + 1}. id=${r.id} | ${r.timestamp} | lat=${r.lat} lon=${r.lon} | source=${r.source ?? r.limitSource} | confidence=${r.confidence} | reviewStatus=${r.reviewStatus} | roadType=${r.roadType}`);
        });
        if (listado.length > 15) {
            logger.info(`  ... y ${listado.length - 15} más`);
        }
    }
    logger.info('');

    // 2️⃣ Estadística agrupada por source, confidence, reviewStatus
    const total20 = listado.length;
    const stats = await prisma.$queryRaw<Row[]>`
        SELECT COALESCE(source, "limitSource", 'null') AS source,
               COALESCE(confidence, 'null') AS confidence,
               COALESCE("reviewStatus", 'null') AS "reviewStatus",
               COUNT(*)::int AS cnt
        FROM speed_violations
        WHERE "speedLimit" = 20
        GROUP BY 1, 2, 3
        ORDER BY cnt DESC
    `;

    logger.info('2️⃣ ESTADÍSTICA AGRUPADA (source, confidence, reviewStatus)');
    logger.info('───────────────────────────────────────────────────────────────');
    stats.forEach((r) => {
        const pct = total20 > 0 ? ((Number(r.cnt) / total20) * 100).toFixed(1) : '0';
        logger.info(`  source=${String(r.source).padEnd(20)} confidence=${String(r.confidence).padEnd(8)} reviewStatus=${String(r.reviewStatus).padEnd(12)} COUNT=${r.cnt} (${pct}%)`);
    });
    logger.info(`  TOTAL: ${total20}`);
    logger.info('');

    // 3️⃣ Análisis por roadType
    const byRoadType = await prisma.$queryRaw<Row[]>`
        SELECT "roadType", COUNT(*)::int AS cnt
        FROM speed_violations
        WHERE "speedLimit" = 20
        GROUP BY "roadType"
        ORDER BY cnt DESC
    `;

    logger.info('3️⃣ AGRUPACIÓN POR roadType');
    logger.info('───────────────────────────────────────────────────────────────');
    byRoadType.forEach((r) => {
        const pct = total20 > 0 ? ((Number(r.cnt) / total20) * 100).toFixed(1) : '0';
        logger.info(`  roadType=${String(r.roadType).padEnd(20)} COUNT=${r.cnt} (${pct}%)`);
    });
    logger.info('');

    // 4️⃣ Muestra de 20 puntos representativos (distribuidos por roadType/source)
    const muestra = await prisma.$queryRaw<Row[]>`
        WITH ranked AS (
            SELECT
                lat, lon, "roadType", source, "limitSource", "reviewStatus",
                ROW_NUMBER() OVER (PARTITION BY "roadType", COALESCE(source, "limitSource", 'null') ORDER BY RANDOM()) AS rn
            FROM speed_violations
            WHERE "speedLimit" = 20
        )
        SELECT lat, lon, "roadType", COALESCE(source, "limitSource") AS source, "reviewStatus"
        FROM ranked
        WHERE rn = 1
        ORDER BY "roadType", source
        LIMIT 20
    `;

    logger.info('4️⃣ MUESTRA DE PUNTOS REPRESENTATIVOS (distribuidos por roadType/source)');
    logger.info('───────────────────────────────────────────────────────────────');
    muestra.forEach((r, i) => {
        logger.info(`  ${i + 1}. lat=${r.lat} lon=${r.lon} | roadType=${r.roadType} | source=${r.source} | reviewStatus=${r.reviewStatus}`);
    });
    logger.info('');

    // Interpretación breve
    logger.info('═══════════════════════════════════════════════════════════════');
    logger.info('  INTERPRETACIÓN TÉCNICA');
    logger.info('═══════════════════════════════════════════════════════════════');
    const valhallaCount = stats.filter((s) => String(s.source).includes('valhalla')).reduce((a, s) => a + Number(s.cnt), 0);
    const osmCount = stats.filter((s) => String(s.source).includes('osm')).reduce((a, s) => a + Number(s.cnt), 0);
    const heuristicCount = stats.filter((s) => String(s.source).includes('heuristic')).reduce((a, s) => a + Number(s.cnt), 0);
    const defaultCount = stats.filter((s) => String(s.source).includes('default') || String(s.source) === 'null').reduce((a, s) => a + Number(s.cnt), 0);
    const dudosaCount = stats.filter((s) => String(s.reviewStatus) === 'DUDOSA').reduce((a, s) => a + Number(s.cnt), 0);
    const evaluableCount = stats.filter((s) => String(s.reviewStatus) === 'EVALUABLE').reduce((a, s) => a + Number(s.cnt), 0);

    logger.info(`• Total registros: ${total20}`);
    logger.info(`• Origen: valhalla≈${valhallaCount} (${total20 > 0 ? ((valhallaCount / total20) * 100).toFixed(1) : 0}%) | osm≈${osmCount} (${total20 > 0 ? ((osmCount / total20) * 100).toFixed(1) : 0}%) | heuristic≈${heuristicCount} | default≈${defaultCount}`);
    logger.info(`• reviewStatus: DUDOSA=${dudosaCount} | EVALUABLE=${evaluableCount}`);
    logger.info(`• roadType: ${byRoadType.map((r) => `${r.roadType}(${r.cnt})`).join(', ')}`);
    logger.info('');
    if (total20 > 0) {
        if (heuristicCount + defaultCount > total20 * 0.5) {
            logger.info('⚠️  Muchos 20 vienen de heuristic/default → posible error de resolución.');
        }
        if (dudosaCount > total20 * 0.5) {
            logger.info('⚠️  Mayoría DUDOSA → el sistema ya considera estos 20 sospechosos.');
        }
        if (valhallaCount + osmCount > total20 * 0.7) {
            logger.info('✅  Mayoría de valhalla/osm → más plausibles si OSM tiene maxspeed=20.');
        }
    }
    logger.info('═══════════════════════════════════════════════════════════════');
}

main()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
