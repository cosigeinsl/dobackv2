/**
 * Importa vías de OpenStreetMap con sus límites de velocidad a road_speed_limits.
 * Fuente: Overpass API (no requiere Valhalla ni archivos PBF).
 *
 * Cubre el área operativa de la flota (Comunidad de Madrid ampliada).
 * Esto habilita la capa 2 (OSM espacial) del CanonicalLimitResolver,
 * permitiendo resolver speed limits SIN depender de Valhalla.
 *
 * Uso: npx ts-node scripts/import-osm-speed-limits.ts
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Bounding box: Madrid ampliado (flota opera en 40.44-40.77, -4.02 a -3.40)
const BBOX = {
    south: 40.30,
    west: -4.15,
    north: 40.85,
    east: -3.25
};

const HIGHWAY_TYPES = [
    'motorway', 'motorway_link',
    'trunk', 'trunk_link',
    'primary', 'primary_link',
    'secondary', 'secondary_link',
    'tertiary', 'tertiary_link',
    'residential', 'living_street',
    'unclassified', 'service'
];

interface OverpassElement {
    type: 'way';
    id: number;
    tags?: Record<string, string>;
    geometry?: Array<{ lat: number; lon: number }>;
}

interface OverpassResponse {
    elements: OverpassElement[];
}

function parseMaxspeed(raw: string | undefined): number | null {
    if (!raw) return null;
    // "50" → 50, "ES:urban" → null (handled by zone_maxspeed), "30 mph" → ~48
    const num = parseInt(raw, 10);
    if (isNaN(num)) return null;
    if (raw.includes('mph')) return Math.round(num * 1.60934);
    return num;
}

function geometryToWKT(points: Array<{ lat: number; lon: number }>): string {
    const coords = points.map(p => `${p.lon} ${p.lat}`).join(',');
    return `SRID=4326;LINESTRING(${coords})`;
}

async function fetchOverpassData(): Promise<OverpassElement[]> {
    const bbox = `${BBOX.south},${BBOX.west},${BBOX.north},${BBOX.east}`;
    const highwayFilter = HIGHWAY_TYPES.join('|');

    const query = `
        [out:json][timeout:120];
        way["highway"~"^(${highwayFilter})$"](${bbox});
        out geom;
    `;

    console.log(`📡 Consultando Overpass API para Madrid (${bbox})...`);
    console.log(`   Tipos de vía: ${HIGHWAY_TYPES.length}`);

    const response = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(query)}`
    });

    if (!response.ok) {
        throw new Error(`Overpass API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json() as OverpassResponse;
    console.log(`   ✅ Recibidas ${data.elements.length} vías`);
    return data.elements;
}

async function importToDatabase(ways: OverpassElement[]): Promise<void> {
    // Limpiar datos anteriores
    const deleted = await prisma.$executeRaw`TRUNCATE road_speed_limits RESTART IDENTITY`;
    console.log(`🗑️  Tabla road_speed_limits limpiada`);

    const BATCH_SIZE = 500;
    let imported = 0;
    let skipped = 0;
    let withMaxspeed = 0;

    for (let i = 0; i < ways.length; i += BATCH_SIZE) {
        const batch = ways.slice(i, i + BATCH_SIZE);

        for (const way of batch) {
            if (!way.geometry || way.geometry.length < 2) {
                skipped++;
                continue;
            }

            const highway = way.tags?.highway ?? null;
            const maxspeedRaw = way.tags?.maxspeed;
            const maxspeed = parseMaxspeed(maxspeedRaw);
            const zoneMaxspeed = way.tags?.['zone:maxspeed'] ?? way.tags?.['source:maxspeed'] ?? null;
            const wkt = geometryToWKT(way.geometry);

            if (maxspeed) withMaxspeed++;

            try {
                await prisma.$executeRaw`
                    INSERT INTO road_speed_limits (geom, maxspeed, road_type, highway, zone_maxspeed, osm_way_id)
                    VALUES (
                        ST_GeomFromEWKT(${wkt}),
                        ${maxspeed},
                        ${highway},
                        ${highway},
                        ${zoneMaxspeed},
                        ${BigInt(way.id)}
                    )
                `;
                imported++;
            } catch (err: unknown) {
                skipped++;
            }
        }

        if ((i + BATCH_SIZE) % 5000 === 0 || i + BATCH_SIZE >= ways.length) {
            console.log(`   📊 Progreso: ${imported}/${ways.length} importadas, ${skipped} omitidas`);
        }
    }

    console.log(`\n✅ Importación completa:`);
    console.log(`   Vías importadas: ${imported}`);
    console.log(`   Vías omitidas: ${skipped}`);
    console.log(`   Con maxspeed explícito: ${withMaxspeed} (${((withMaxspeed / imported) * 100).toFixed(1)}%)`);
    console.log(`   Sin maxspeed (usarán road_class fallback): ${imported - withMaxspeed}`);
}

async function verifyImport(): Promise<void> {
    const total = await prisma.$queryRaw<[{ count: bigint }]>`SELECT COUNT(*) as count FROM road_speed_limits`;
    const withSpeed = await prisma.$queryRaw<[{ count: bigint }]>`SELECT COUNT(*) as count FROM road_speed_limits WHERE maxspeed > 0`;
    const byHighway = await prisma.$queryRaw<Array<{ highway: string; count: bigint; avg_speed: number }>>`
        SELECT highway, COUNT(*) as count, ROUND(AVG(NULLIF(maxspeed, 0))) as avg_speed
        FROM road_speed_limits
        GROUP BY highway
        ORDER BY count DESC
    `;

    console.log(`\n📊 Verificación:`);
    console.log(`   Total vías: ${total[0].count}`);
    console.log(`   Con speed limit: ${withSpeed[0].count}`);
    console.log(`\n   Por tipo de vía:`);
    for (const row of byHighway) {
        const avgStr = row.avg_speed ? `avg ${row.avg_speed} km/h` : 'sin maxspeed';
        console.log(`     ${row.highway?.padEnd(20)} ${String(row.count).padStart(6)} vías  (${avgStr})`);
    }
}

async function main(): Promise<void> {
    console.log('🚀 Import OSM Speed Limits — Madrid\n');

    try {
        const ways = await fetchOverpassData();
        await importToDatabase(ways);
        await verifyImport();
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
