/**
 * Diagnóstico: violaciones con speedLimit = 20
 * Objetivo: analizar si los 20 km/h son plausibles o indican error de resolución.
 * NO modifica código ni datos.
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

type Row = Record<string, unknown>;

async function main() {
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('  DIAGNÓSTICO: speedLimit = 20 en speed_violations');
    console.log('═══════════════════════════════════════════════════════════════\n');

    // 1️⃣ Listado completo (ordenado por fecha desc)
    const listado = await prisma.$queryRaw<Row[]>`
        SELECT id, "sessionId", timestamp, lat, lon, "speedLimit",
               source, "limitSource", confidence, "confidenceScore", "reviewStatus",
               "roadType", "vehicleId", "organizationId"
        FROM speed_violations
        WHERE "speedLimit" = 20
        ORDER BY timestamp DESC
    `;

    console.log('1️⃣ LISTADO COMPLETO (speedLimit = 20)');
    console.log('───────────────────────────────────────────────────────────────');
    console.log(`Total registros: ${listado.length}\n`);
    if (listado.length > 0) {
        console.log('Primeros 15 registros:');
        listado.slice(0, 15).forEach((r, i) => {
            console.log(`  ${i + 1}. id=${r.id} | ${r.timestamp} | lat=${r.lat} lon=${r.lon} | source=${r.source ?? r.limitSource} | confidence=${r.confidence} | reviewStatus=${r.reviewStatus} | roadType=${r.roadType}`);
        });
        if (listado.length > 15) {
            console.log(`  ... y ${listado.length - 15} más`);
        }
    }
    console.log('');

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

    console.log('2️⃣ ESTADÍSTICA AGRUPADA (source, confidence, reviewStatus)');
    console.log('───────────────────────────────────────────────────────────────');
    stats.forEach((r) => {
        const pct = total20 > 0 ? ((Number(r.cnt) / total20) * 100).toFixed(1) : '0';
        console.log(`  source=${String(r.source).padEnd(20)} confidence=${String(r.confidence).padEnd(8)} reviewStatus=${String(r.reviewStatus).padEnd(12)} COUNT=${r.cnt} (${pct}%)`);
    });
    console.log(`  TOTAL: ${total20}`);
    console.log('');

    // 3️⃣ Análisis por roadType
    const byRoadType = await prisma.$queryRaw<Row[]>`
        SELECT "roadType", COUNT(*)::int AS cnt
        FROM speed_violations
        WHERE "speedLimit" = 20
        GROUP BY "roadType"
        ORDER BY cnt DESC
    `;

    console.log('3️⃣ AGRUPACIÓN POR roadType');
    console.log('───────────────────────────────────────────────────────────────');
    byRoadType.forEach((r) => {
        const pct = total20 > 0 ? ((Number(r.cnt) / total20) * 100).toFixed(1) : '0';
        console.log(`  roadType=${String(r.roadType).padEnd(20)} COUNT=${r.cnt} (${pct}%)`);
    });
    console.log('');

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

    console.log('4️⃣ MUESTRA DE PUNTOS REPRESENTATIVOS (distribuidos por roadType/source)');
    console.log('───────────────────────────────────────────────────────────────');
    muestra.forEach((r, i) => {
        console.log(`  ${i + 1}. lat=${r.lat} lon=${r.lon} | roadType=${r.roadType} | source=${r.source} | reviewStatus=${r.reviewStatus}`);
    });
    console.log('');

    // Interpretación breve
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('  INTERPRETACIÓN TÉCNICA');
    console.log('═══════════════════════════════════════════════════════════════');
    const valhallaCount = stats.filter((s) => String(s.source).includes('valhalla')).reduce((a, s) => a + Number(s.cnt), 0);
    const osmCount = stats.filter((s) => String(s.source).includes('osm')).reduce((a, s) => a + Number(s.cnt), 0);
    const heuristicCount = stats.filter((s) => String(s.source).includes('heuristic')).reduce((a, s) => a + Number(s.cnt), 0);
    const defaultCount = stats.filter((s) => String(s.source).includes('default') || String(s.source) === 'null').reduce((a, s) => a + Number(s.cnt), 0);
    const dudosaCount = stats.filter((s) => String(s.reviewStatus) === 'DUDOSA').reduce((a, s) => a + Number(s.cnt), 0);
    const evaluableCount = stats.filter((s) => String(s.reviewStatus) === 'EVALUABLE').reduce((a, s) => a + Number(s.cnt), 0);

    console.log(`• Total registros: ${total20}`);
    console.log(`• Origen: valhalla≈${valhallaCount} (${total20 > 0 ? ((valhallaCount / total20) * 100).toFixed(1) : 0}%) | osm≈${osmCount} (${total20 > 0 ? ((osmCount / total20) * 100).toFixed(1) : 0}%) | heuristic≈${heuristicCount} | default≈${defaultCount}`);
    console.log(`• reviewStatus: DUDOSA=${dudosaCount} | EVALUABLE=${evaluableCount}`);
    console.log(`• roadType: ${byRoadType.map((r) => `${r.roadType}(${r.cnt})`).join(', ')}`);
    console.log('');
    if (total20 > 0) {
        if (heuristicCount + defaultCount > total20 * 0.5) {
            console.log('⚠️  Muchos 20 vienen de heuristic/default → posible error de resolución.');
        }
        if (dudosaCount > total20 * 0.5) {
            console.log('⚠️  Mayoría DUDOSA → el sistema ya considera estos 20 sospechosos.');
        }
        if (valhallaCount + osmCount > total20 * 0.7) {
            console.log('✅  Mayoría de valhalla/osm → más plausibles si OSM tiene maxspeed=20.');
        }
    }
    console.log('═══════════════════════════════════════════════════════════════');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
