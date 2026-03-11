const { logger } = require('./utils/logger');

/**
 * Añade columnas faltantes a road_speed_limits (highway, zone_maxspeed, osm_way_id).
 * Útil cuando la tabla fue creada por SpeedLimitCorrectionService o un import antiguo.
 *
 * Uso: npm run ensure:road-speed-limits
 */

import * as path from 'path';
import * as dotenv from 'dotenv';
dotenv.config({ path: path.join(__dirname, '../.env') });
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { prisma } from '../src/lib/prisma';

async function main() {
    const alters = [
        'ALTER TABLE road_speed_limits ADD COLUMN IF NOT EXISTS highway VARCHAR(50)',
        'ALTER TABLE road_speed_limits ADD COLUMN IF NOT EXISTS zone_maxspeed VARCHAR(50)',
        'ALTER TABLE road_speed_limits ADD COLUMN IF NOT EXISTS osm_way_id BIGINT'
    ];
    for (const sql of alters) {
        try {
            await prisma.$executeRawUnsafe(sql);
            logger.info(`✅ ${sql}`);
        } catch (e) {
            logger.error(`❌ ${sql}:`, e instanceof Error ? e.message : e);
        }
    }
    // Índice GIST sobre geography para consultas ST_DWithin(geom::geography, ...) - evita bloqueos
    try {
        await prisma.$executeRawUnsafe(`
            CREATE INDEX IF NOT EXISTS idx_road_speed_limits_geog
            ON road_speed_limits USING GIST ((geom::geography))
        `);
        logger.info('✅ Índice idx_road_speed_limits_geog creado (geography)');
    } catch (e) {
        logger.error('❌ Índice geography:', e instanceof Error ? e.message : e);
    }
    logger.info('Listo. Ejecuta "npm run import:osm-madrid" para rellenar osm_way_id si usas Valhalla.');
}

main()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
