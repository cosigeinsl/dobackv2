/**
 * 🔄 SCRIPT DE BACKFILL PARA POBLAR GEOG
 * 
 * Pobla el campo geog (geography PostGIS) en registros existentes
 * que tienen lat/lon pero no tienen geog poblado.
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function backfillGeog() {
    logger.info('\n🔄 Iniciando backfill de geog...\n');

    try {
        // =======================
        // 1. GPS MEASUREMENTS
        // =======================
        logger.info('📍 Poblando geog en GpsMeasurement...');
        
        const gpsResult = await prisma.$executeRaw`
            UPDATE "GpsMeasurement"
            SET geog = ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography
            WHERE geog IS NULL
              AND latitude IS NOT NULL
              AND longitude IS NOT NULL
              AND latitude BETWEEN -90 AND 90
              AND longitude BETWEEN -180 AND 180
        `;

        logger.info(`   ✅ ${gpsResult} registros GPS actualizados`);

        // Verificar resultado
        const gpsStats = await prisma.$queryRaw<Array<{
            total: bigint;
            con_geog: bigint;
            sin_geog: bigint;
        }>>`
            SELECT 
                COUNT(*) as total,
                COUNT(geog) as con_geog,
                COUNT(*) FILTER (WHERE geog IS NULL) as sin_geog
            FROM "GpsMeasurement"
        `;

        logger.info(`   📊 Estadísticas GPS:`);
        logger.info(`      Total: ${gpsStats[0].total}`);
        logger.info(`      Con geog: ${gpsStats[0].con_geog} (${((Number(gpsStats[0].con_geog) / Number(gpsStats[0].total)) * 100).toFixed(2)}%)`);
        logger.info(`      Sin geog: ${gpsStats[0].sin_geog} (${((Number(gpsStats[0].sin_geog) / Number(gpsStats[0].total)) * 100).toFixed(2)}%)`);

        // =======================
        // 2. STABILITY EVENTS
        // =======================
        logger.info('\n📊 Poblando geog en stability_events...');
        
        const eventsResult = await prisma.$executeRaw`
            UPDATE stability_events
            SET geog = ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography
            WHERE geog IS NULL
              AND lat IS NOT NULL
              AND lon IS NOT NULL
              AND lat != 0
              AND lon != 0
              AND lat BETWEEN -90 AND 90
              AND lon BETWEEN -180 AND 180
        `;

        logger.info(`   ✅ ${eventsResult} eventos actualizados`);

        // Verificar resultado
        const eventsStats = await prisma.$queryRaw<Array<{
            total: bigint;
            con_geog: bigint;
            sin_geog: bigint;
            con_lat_lon: bigint;
        }>>`
            SELECT 
                COUNT(*) as total,
                COUNT(geog) as con_geog,
                COUNT(*) FILTER (WHERE geog IS NULL) as sin_geog,
                COUNT(*) FILTER (WHERE lat IS NOT NULL AND lon IS NOT NULL) as con_lat_lon
            FROM stability_events
        `;

        logger.info(`   📊 Estadísticas Eventos:`);
        logger.info(`      Total: ${eventsStats[0].total}`);
        logger.info(`      Con geog: ${eventsStats[0].con_geog} (${((Number(eventsStats[0].con_geog) / Number(eventsStats[0].total)) * 100).toFixed(2)}%)`);
        logger.info(`      Sin geog: ${eventsStats[0].sin_geog} (${((Number(eventsStats[0].sin_geog) / Number(eventsStats[0].total)) * 100).toFixed(2)}%)`);
        logger.info(`      Con lat/lon: ${eventsStats[0].con_lat_lon}`);
        logger.info(`      Con lat/lon pero sin geog: ${Number(eventsStats[0].con_lat_lon) - Number(eventsStats[0].con_geog)}`);

        // =======================
        // 3. RESUMEN FINAL
        // =======================
        logger.info('\n✅ Backfill completado exitosamente\n');

    } catch (error: any) {
        logger.error('❌ Error en backfill:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
backfillGeog().catch(logger.error);
