#!/usr/bin/env ts-node
/**
 * Diagnóstico del sistema de límites de velocidad.
 * Verifica road_speed_limits y simula la consulta de LocalSpeedLimitService.
 *
 * Uso:
 *   npx tsx scripts/diagnostico-limites-velocidad.ts              # Estado general
 *   npx tsx scripts/diagnostico-limites-velocidad.ts 40.67 -3.61   # Punto concreto (lat, lon)
 */

import * as path from 'path';
import * as dotenv from 'dotenv';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { prisma } from '../src/lib/prisma';
import { localSpeedLimitService } from '../src/services/LocalSpeedLimitService';

const SEARCH_RADIUS_M = 200; // Debe coincidir con LocalSpeedLimitService

async function main() {
    const latArg = process.argv[2];
    const lonArg = process.argv[3];

    console.log('\n=== DIAGNÓSTICO LÍMITES DE VELOCIDAD ===\n');

    // 1. Verificar que la tabla existe
    try {
        const countResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*) as count FROM road_speed_limits
        `;
        const total = Number(countResult[0]?.count ?? 0);
        console.log(`✅ Tabla road_speed_limits existe. Filas: ${total}`);

        if (total === 0) {
            console.log('\n⚠️  La tabla está VACÍA. Ejecuta el import OSM:');
            console.log('   1. Descarga: https://download.geofabrik.de/europe/spain/madrid-latest.osm.pbf');
            console.log('   2. Guarda en: backend/scripts/data/madrid-latest.osm.pbf');
            console.log('   3. npm run import:osm-madrid (desde backend)\n');
            await prisma.$disconnect();
            return;
        }

        // Estadísticas por maxspeed
        const stats = await prisma.$queryRaw<Array<{ maxspeed: number; road_type: string; cnt: bigint }>>`
            SELECT maxspeed, road_type, COUNT(*) as cnt
            FROM road_speed_limits
            WHERE maxspeed > 0
            GROUP BY maxspeed, road_type
            ORDER BY maxspeed DESC
            LIMIT 15
        `;
        console.log('\nDistribución (top 15 maxspeed + road_type):');
        stats.forEach((r) => console.log(`   ${r.maxspeed} km/h | ${r.road_type} | ${r.cnt} segmentos`));
    } catch (err) {
        console.log('❌ Error accediendo a road_speed_limits:', err instanceof Error ? err.message : err);
        console.log('\n   La tabla puede no existir. El import OSM la crea automáticamente.');
        await prisma.$disconnect();
        return;
    }

    // 2. Si se pasan coordenadas, probar el punto
    if (latArg && lonArg) {
        const lat = parseFloat(latArg);
        const lon = parseFloat(lonArg);
        if (isNaN(lat) || isNaN(lon)) {
            console.log('\n❌ Coordenadas inválidas. Uso: npx tsx scripts/diagnostico-limites-velocidad.ts 40.67 -3.61');
            await prisma.$disconnect();
            return;
        }

        console.log(`\n--- Prueba en punto (${lat}, ${lon}) ---\n`);

        // Consulta raw (igual que LocalSpeedLimitService)
        const rows = await prisma.$queryRaw<
            Array<{ maxspeed: number; road_type: string | null; distance_m: number }>
        >`
            SELECT maxspeed, road_type,
                   ST_Distance(geom::geography, ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography) as distance_m
            FROM road_speed_limits
            WHERE ST_DWithin(
                geom::geography,
                ST_SetSRID(ST_MakePoint(${lon}, ${lat}), 4326)::geography,
                ${SEARCH_RADIUS_M}
            )
            ORDER BY maxspeed DESC NULLS LAST, distance_m
            LIMIT 10
        `;

        if (rows.length === 0) {
            console.log(`   ⚠️  Ningún segmento dentro de ${SEARCH_RADIUS_M} m.`);
            console.log('   Posibles causas: zona fuera del extracto Madrid, o sin datos OSM.');
        } else {
            console.log(`   Segmentos dentro de ${SEARCH_RADIUS_M} m (orden: maxspeed DESC, distancia):`);
            rows.forEach((r, i) => {
                const sel = i === 0 ? ' ← USADO' : '';
                console.log(`   ${i + 1}. maxspeed=${r.maxspeed} road_type=${r.road_type} dist=${Math.round(Number(r.distance_m))}m${sel}`);
            });
        }

        // Llamada real al servicio (con velocidad observada 55 para probar heurística)
        const result = await localSpeedLimitService.obtenerLimiteVelocidad(lat, lon, 55);
        console.log(`\n   LocalSpeedLimitService.obtenerLimiteVelocidad(${lat}, ${lon}, 55):`);
        console.log(`   → speedLimit: ${result.speedLimit} km/h`);
        console.log(`   → roadType: ${result.roadType}`);
        console.log(`   → source: ${result.source}`);
    }

    console.log('\n=== FIN DIAGNÓSTICO ===\n');
    await prisma.$disconnect();
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});
