/**
 * 🔄 MIGRACIÓN: Geocercas JSON → PostGIS
 * 
 * Convierte las geocercas existentes con geometría JSON a PostGIS
 */

import { prisma } from '../lib/prisma';
import { PostGISGeometryService } from '../services/PostGISGeometryService';
import { logger } from '../utils/logger';

async function migrateGeofencesToPostGIS() {
    logger.info('\n🔄 MIGRACIÓN: Geocercas JSON → PostGIS');
    logger.info('='.repeat(60));

    const postgisService = new PostGISGeometryService(prisma);
    let success = 0;
    let failed = 0;

    try {
        // Obtener geocercas sin PostGIS (usando raw query)
        const geofences = await prisma.$queryRaw<Array<{
            id: string;
            name: string;
            type: string;
            geometry: Record<string, unknown>;
        }>>`
            SELECT id, name, type, geometry
            FROM "Geofence"
            WHERE geometry_postgis IS NULL
        `;

        logger.info(`\n📍 Encontradas ${geofences.length} geocercas sin PostGIS\n`);

        for (const geofence of geofences) {
            try {
                logger.info(`Procesando: ${geofence.name} (${geofence.type})`);

                if (!geofence.geometry) {
                    logger.warn(`  ⚠️  Sin geometría JSON, saltando...`);
                    failed++;
                    continue;
                }

                // Convertir geometría JSON a PostGIS
                const postgisGeom = await postgisService.convertJsonToPostGIS(geofence.geometry);

                if (!postgisGeom) {
                    logger.error(`  ❌ Error: No se pudo convertir geometría`);
                    failed++;
                    continue;
                }

                // Actualizar en BD usando raw query para insertar PostGIS
                await prisma.$executeRawUnsafe(`
                    UPDATE "Geofence"
                    SET geometry_postgis = ST_GeomFromText($1, 4326)
                    WHERE id = $2
                `, postgisGeom, geofence.id);

                logger.info(`  ✅ Convertido exitosamente`);
                success++;

            } catch (error) {
                logger.error(`  ❌ Error: ${error instanceof Error ? error.message : 'Desconocido'}`);
                failed++;
            }
        }

        logger.info('\n' + '='.repeat(60));
        logger.info(`✅ Migración completada:`);
        logger.info(`   - Exitosas: ${success}`);
        logger.info(`   - Fallidas: ${failed}`);
        logger.info(`   - Total: ${geofences.length}`);

        // Verificar resultado
        const withPostGIS = await prisma.$queryRaw<Array<{ count: number }>>`
            SELECT COUNT(*) as count
            FROM "Geofence"
            WHERE geometry_postgis IS NOT NULL
        `;

        logger.info(`\n📊 Geocercas con PostGIS ahora: ${withPostGIS[0].count}`);

    } catch (error) {
        logger.error('Error en migración:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
migrateGeofencesToPostGIS()
    .then(() => {
        logger.info('\n✅ MIGRACIÓN FINALIZADA\n');
        process.exit(0);
    })
    .catch((error) => {
        logger.error('\n❌ Error en migración:', error);
        process.exit(1);
    });

