#!/usr/bin/env ts-node
import * as path from 'path';
import * as dotenv from 'dotenv';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

/**
 * Importa límites de velocidad OSM de Madrid a road_speed_limits.
 * Fuente: Geofabrik madrid-latest.osm.pbf (sin APIs de pago).
 *
 * Uso:
 *   1. Descargar: https://download.geofabrik.de/europe/spain/madrid-latest.osm.pbf
 *   2. Guardar en backend/scripts/data/madrid-latest.osm.pbf
 *   3. npm run import:osm-madrid (desde backend)
 *
 * Requisitos: osm-pbf-parser (npm install osm-pbf-parser)
 */

import * as fs from 'fs';
import * as os from 'os';
import Database from 'better-sqlite3';
import { createLogger } from '../src/utils/logger';
import { prisma } from '../src/lib/prisma';

const logger = createLogger('ImportOSMMadrid');

/** Si el archivo supera este tamaño (bytes), usar SQLite en disco en lugar de Map en memoria (evita "Map maximum size exceeded") */
const LARGE_FILE_THRESHOLD = 50 * 1024 * 1024; // 50 MB (Madrid ~78 MB tiene muchos nodos)

const GEOFABRIK_URL = 'https://download.geofabrik.de/europe/spain/madrid-latest.osm.pbf';
const DEFAULT_PBF_PATH = path.join(__dirname, 'data', 'madrid-latest.osm.pbf');

type RoadTypeCode =
    | 'AUTOPISTA_AUTOVIA'
    | 'CONVENCIONAL_INTERURBANO'
    | 'URBANA_2_CARRILES'
    | 'URBANA_1_CARRIL'
    | 'PLATAFORMA_UNICA'
    | 'NO_PAVIMENTADA';

function mapHighwayToRoadType(highway: string, lanes?: number): RoadTypeCode {
    const h = (highway || '').toLowerCase();
    if (['motorway', 'motorway_link', 'trunk', 'trunk_link'].includes(h)) {
        return 'AUTOPISTA_AUTOVIA';
    }
    if (['primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link'].includes(h)) {
        return 'CONVENCIONAL_INTERURBANO';
    }
    if (['living_street', 'pedestrian'].includes(h)) {
        return 'PLATAFORMA_UNICA';
    }
    if (['track', 'path', 'footway', 'cycleway', 'bridleway'].includes(h)) {
        return 'NO_PAVIMENTADA';
    }
    if (['residential', 'unclassified', 'service', 'road'].includes(h)) {
        const lanesNum = lanes ?? 2;
        return lanesNum >= 2 ? 'URBANA_2_CARRILES' : 'URBANA_1_CARRIL';
    }
    return 'URBANA_2_CARRILES';
}

function parseMaxspeed(tags: Record<string, string>): number | null {
    const ms = tags?.maxspeed;
    if (!ms) return null;
    const n = parseInt(ms, 10);
    if (!Number.isNaN(n)) return n;
    return null;
}

async function ensureTable(): Promise<void> {
    await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS road_speed_limits (
            id SERIAL PRIMARY KEY,
            geom GEOMETRY(LINESTRING, 4326),
            maxspeed INTEGER,
            road_type VARCHAR(50),
            highway VARCHAR(50),
            zone_maxspeed VARCHAR(50),
            osm_way_id BIGINT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    try {
        await prisma.$executeRawUnsafe(`ALTER TABLE road_speed_limits ADD COLUMN IF NOT EXISTS osm_way_id BIGINT`);
    } catch {
        // Columna ya existe o tabla no existe aún
    }
    await prisma.$executeRaw`CREATE INDEX IF NOT EXISTS idx_road_speed_limits_geom ON road_speed_limits USING GIST (geom)`;
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS idx_road_speed_limits_osm_way_id ON road_speed_limits (osm_way_id) WHERE osm_way_id IS NOT NULL`);
    await prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS idx_road_speed_limits_geog ON road_speed_limits USING GIST ((geom::geography))
    `);
}

async function truncateTable(): Promise<void> {
    await prisma.$executeRawUnsafe('TRUNCATE road_speed_limits RESTART IDENTITY');
}

type WayToInsert = {
    coords: Array<{ lat: number; lon: number }>;
    maxspeed: number | null;
    roadType: RoadTypeCode;
    highway?: string | null;
    zoneMaxspeed?: string | null;
    osmWayId?: number | null;
};

const INSERT_BATCH_SIZE = 50;

async function insertBatch(ways: WayToInsert[]): Promise<void> {
    if (ways.length === 0) return;
    const values: string[] = [];
    const params: (string | number | null)[] = [];
    let paramIdx = 1;
    for (const w of ways) {
        if (w.coords.length < 2) continue;
        const wkt = `LINESTRING(${w.coords.map((c) => `${c.lon} ${c.lat}`).join(',')})`;
        values.push(`(ST_GeomFromText($${paramIdx}, 4326), $${paramIdx + 1}, $${paramIdx + 2}, $${paramIdx + 3}, $${paramIdx + 4}, $${paramIdx + 5})`);
        params.push(wkt, w.maxspeed ?? 50, w.roadType, w.highway ?? null, w.zoneMaxspeed ?? null, w.osmWayId ?? null);
        paramIdx += 6;
    }
    if (params.length === 0) return;
    const sql = `INSERT INTO road_speed_limits (geom, maxspeed, road_type, highway, zone_maxspeed, osm_way_id) VALUES ${values.join(', ')}`;
    await prisma.$executeRawUnsafe(sql, ...params);
}

type NodeStore = {
    get(id: number): { lat: number; lon: number } | undefined;
};

async function runImport(pbfPath: string): Promise<void> {
    const fileSize = fs.statSync(pbfPath).size;
    const useSqlite = fileSize > LARGE_FILE_THRESHOLD;
    logger.info(`Archivo ${(fileSize / 1024 / 1024).toFixed(0)} MB → modo ${useSqlite ? 'SQLite (disco)' : 'Map (memoria)'}`);

    let nodeStore: NodeStore;
    let db: Database.Database | null = null;
    let dbPath: string | null = null;

    if (useSqlite) {
        dbPath = path.join(os.tmpdir(), `osm-nodes-${Date.now()}.sqlite`);
        db = new Database(dbPath);
        db.exec('CREATE TABLE nodes (id INTEGER PRIMARY KEY, lat REAL, lon REAL)');
        db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;');
        const insertStmt = db.prepare('INSERT OR REPLACE INTO nodes (id, lat, lon) VALUES (?, ?, ?)');
        const insertMany = db.transaction((rows: Array<[number, number, number]>) => {
            for (const [id, lat, lon] of rows) insertStmt.run(id, lat, lon);
        });
        let batch: Array<[number, number, number]> = [];
        const BATCH_SIZE = 50000;

        nodeStore = {
            get(id: number) {
                const row = db!.prepare('SELECT lat, lon FROM nodes WHERE id = ?').get(id) as { lat: number; lon: number } | undefined;
                return row;
            }
        };

        const parseOSM = require('osm-pbf-parser') as () => NodeJS.ReadWriteStream;
        logger.info('Fase 1: Leyendo nodos a SQLite...');
        const stream1 = fs.createReadStream(pbfPath);
        const parser1 = parseOSM();
        await new Promise<void>((resolve, reject) => {
            stream1.pipe(parser1).on('data', (items: Array<{ type: string; id: number; lat?: number; lon?: number }>) => {
                for (const item of items) {
                    if (item.type === 'node' && item.lat != null && item.lon != null) {
                        batch.push([item.id, item.lat, item.lon]);
                        if (batch.length >= BATCH_SIZE) {
                            insertMany(batch);
                            batch = [];
                        }
                    }
                }
            });
            parser1.on('end', () => {
                if (batch.length > 0) insertMany(batch);
                resolve();
            });
            parser1.on('error', reject);
            stream1.on('error', reject);
        });
        const count = db.prepare('SELECT COUNT(*) as c FROM nodes').get() as { c: number };
        logger.info(`Nodos cargados: ${count.c}`);
        db.exec('CREATE INDEX IF NOT EXISTS idx_nodes_id ON nodes(id)');
    } else {
        const nodes = new Map<number, { lat: number; lon: number }>();
        const parseOSM = require('osm-pbf-parser') as () => NodeJS.ReadWriteStream;
        logger.info('Fase 1: Leyendo nodos...');
        const stream1 = fs.createReadStream(pbfPath);
        const parser1 = parseOSM();
        await new Promise<void>((resolve, reject) => {
            stream1.pipe(parser1).on('data', (items: Array<{ type: string; id: number; lat?: number; lon?: number }>) => {
                for (const item of items) {
                    if (item.type === 'node' && item.lat != null && item.lon != null) {
                        nodes.set(item.id, { lat: item.lat, lon: item.lon });
                    }
                }
            });
            parser1.on('end', resolve);
            parser1.on('error', reject);
            stream1.on('error', reject);
        });
        logger.info(`Nodos cargados: ${nodes.size}`);
        nodeStore = nodes;
    }

    logger.info('Fase 2: Procesando vías con highway (batch de ' + INSERT_BATCH_SIZE + ')...');
    let waysProcessed = 0;
    let waysInserted = 0;
    const batch: WayToInsert[] = [];
    let processing = Promise.resolve<void>(undefined);

    const parseOSM = require('osm-pbf-parser') as () => NodeJS.ReadWriteStream;
    const stream2 = fs.createReadStream(pbfPath);
    const parser2 = parseOSM();

    const flushBatch = async () => {
        if (batch.length === 0) return;
        const toInsert = batch.splice(0, batch.length);
        await insertBatch(toInsert);
        waysInserted += toInsert.length;
        if (waysInserted % 5000 === 0 || waysInserted < 5000) {
            logger.info(`Insertadas ${waysInserted} vías...`);
        }
    };

    await new Promise<void>((resolve, reject) => {
        stream2
            .pipe(parser2)
            .on(
                'data',
                (
                    items: Array<{
                        type: string;
                        tags?: Record<string, string>;
                        refs?: number[];
                    }>
                ) => {
                    processing = processing.then(async () => {
                        for (const item of items) {
                            if (item.type !== 'way' || !item.tags?.highway || !item.refs?.length) continue;
                            waysProcessed++;
                            const wayId = (item as { id?: number }).id;
                            const coords: Array<{ lat: number; lon: number }> = [];
                            for (const ref of item.refs) {
                                const n = nodeStore.get(ref);
                                if (n) coords.push(n);
                            }
                            if (coords.length < 2) continue;
                            const lanes = item.tags.lanes ? parseInt(item.tags.lanes, 10) : undefined;
                            const roadType = mapHighwayToRoadType(item.tags.highway, lanes);
                            const maxspeed = parseMaxspeed(item.tags);
                            const zoneMaxspeed = item.tags['zone:maxspeed'] ?? item.tags['maxspeed:type'] ?? null;
                            batch.push({ coords, maxspeed, roadType, highway: item.tags.highway, zoneMaxspeed, osmWayId: wayId ?? null });
                            if (batch.length >= INSERT_BATCH_SIZE) {
                                await flushBatch();
                            }
                        }
                    });
                }
            );
        parser2.on('end', () => {
            processing.then(async () => {
                await flushBatch();
                resolve();
            }).catch(reject);
        });
        parser2.on('error', reject);
        stream2.on('error', reject);
    });

    if (db && dbPath) {
        db.close();
        try {
            fs.unlinkSync(dbPath);
        } catch {
            /* ignorar */
        }
    }

    logger.info(`Vías procesadas: ${waysProcessed}, insertadas: ${waysInserted}`);
}

async function main(): Promise<void> {
    const pbfPath = process.argv[2] || DEFAULT_PBF_PATH;

    if (!fs.existsSync(pbfPath)) {
        logger.error(
            `Archivo no encontrado: ${pbfPath}\n` +
                `Opciones:\n` +
                `  Madrid:  ${GEOFABRIK_URL}\n` +
                `  España:  https://download.geofabrik.de/europe/spain-latest.osm.pbf\n` +
                `Guardar en backend/scripts/data/ y pasar ruta como argumento.`
        );
        process.exit(1);
    }

    try {
        await ensureTable();
        logger.info('Truncando tabla road_speed_limits...');
        await truncateTable();
        await runImport(pbfPath);
        logger.info('Importación completada.');
    } catch (err) {
        logger.error('Error en importación', { error: err });
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();
