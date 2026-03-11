/**
 * Script para probar el query PostGIS directamente
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

(async () => {
    logger.info('\n🔍 TEST POSTGIS CLUSTERING\n');

    // Simular los parámetros del endpoint
    const organizationId = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';
    const startDate = '2025-10-04';
    const endDate = '2025-12-09';
    const clusterRadius = 30; // metros
    const minPoints = 2;

    // 1. Verificar eventos con geog en el rango de fechas
    const eventsCheck = await prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(*) as count
        FROM stability_events se
        INNER JOIN "Session" s ON se.session_id = s.id
        WHERE s."organizationId" = ${organizationId}
          AND se.geog IS NOT NULL
          AND se.timestamp >= ${startDate}::date
          AND se.timestamp < (${endDate}::date + INTERVAL '1 day')
    `;
    logger.info(`✅ Eventos con geog en rango: ${eventsCheck[0].count}`);

    if (Number(eventsCheck[0].count) === 0) {
        logger.info('❌ No hay eventos con geog en el rango de fechas especificado.');

        // Verificar qué fechas tienen eventos
        const dateRange = await prisma.$queryRaw<Array<{ min_date: Date; max_date: Date }>>`
            SELECT 
                MIN(DATE(se.timestamp)) as min_date,
                MAX(DATE(se.timestamp)) as max_date
            FROM stability_events se
            INNER JOIN "Session" s ON se.session_id = s.id
            WHERE s."organizationId" = ${organizationId}
              AND se.geog IS NOT NULL
        `;
        logger.info(`\n📅 Rango de fechas de eventos con geog:`);
        logger.info(`   Desde: ${dateRange[0].min_date}`);
        logger.info(`   Hasta: ${dateRange[0].max_date}`);
        
        await prisma.$disconnect();
        return;
    }

    // 2. Ejecutar query de clustering
    logger.info(`\n🔄 Ejecutando clustering (radius=${clusterRadius}m, minPoints=${minPoints})...`);
    
    const clusters = await prisma.$queryRawUnsafe<any[]>(`
        WITH clustered AS (
            SELECT
                se.id,
                se.lat,
                se.lon,
                se.severity,
                se.type,
                se.timestamp,
                se.session_id,
                ST_Transform(se.geog::geometry, 3857) AS geom_3857,
                ST_ClusterDBSCAN(
                    ST_Transform(se.geog::geometry, 3857),
                    $1::float8,
                    $2::int
                ) OVER () AS cluster_id
            FROM stability_events se
            INNER JOIN "Session" s ON se.session_id = s.id
            WHERE s."organizationId" = $3
              AND se.geog IS NOT NULL
              AND se.timestamp >= $4::date
              AND se.timestamp < ($5::date + INTERVAL '1 day')
        )
        SELECT
            cluster_id,
            COUNT(DISTINCT id)::int AS event_count,
            AVG(lat)::float8 AS center_lat,
            AVG(lon)::float8 AS center_lon
        FROM clustered
        WHERE cluster_id IS NOT NULL
        GROUP BY cluster_id
        HAVING COUNT(DISTINCT id) >= $6::int
        ORDER BY event_count DESC
        LIMIT 15
    `, clusterRadius, minPoints, organizationId, startDate, endDate, minPoints);

    logger.info(`\n📊 RESULTADOS:`);
    logger.info(`   Clusters encontrados: ${clusters.length}`);

    if (clusters.length > 0) {
        logger.info('\n🎯 Top 5 clusters:');
        clusters.slice(0, 5).forEach((c, i) => {
            logger.info(`   ${i+1}. Cluster ${c.cluster_id}: ${c.event_count} eventos @ (${c.center_lat.toFixed(6)}, ${c.center_lon.toFixed(6)})`);
        });
    } else {
        logger.info('\n⚠️  No se encontraron clusters con los parámetros especificados.');
        logger.info(`   Intenta reducir minPoints (actualmente ${minPoints}) o aumentar clusterRadius (actualmente ${clusterRadius}m)`);
    }

    await prisma.$disconnect();
})();
