/**
 * Script para actualizar únicamente la geocerca "Parque Las Rozas"
 * usando la geometría ampliada proporcionada.
 * Ejecutar con: npx ts-node backend/scripts/ampliar-geocercas.ts
 */
// ... existing code ...
import { PrismaClient } from '@prisma/client';
import { PostGISGeometryService } from '../src/services/PostGISGeometryService';
import { logger } from '../src/utils/logger';
// ... existing code ...

const prisma = new PrismaClient();
const postgisService = new PostGISGeometryService(prisma);

// Datos proporcionados para Parque Las Rozas
const ORGANIZATION_ID = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';
const TARGET_GEOFENCE_ID = '9874ad5a-beef-4294-8f3e-2bce62a3affd';
const TARGET_EXTERNAL_ID = 'rozas';
const TARGET_GEOMETRY = {
    type: 'Polygon',
    coordinates: [
        [
            [-3.882527830598985, 40.522446644291804],
            [-3.885049401361806, 40.52202614940602],
            [-3.8860568185063227, 40.52123119187465],
            [-3.8857337990522645, 40.52059276350729],
            [-3.8854373247357885, 40.51932205133368],
            [-3.884809550811229, 40.51823543735193],
            [-3.880560004250965, 40.51917521255216],
            [-3.882527830598985, 40.522446644291804]
        ]
    ]
};
const TARGET_CENTER = {
    type: 'Point',
    coordinates: [-3.8843106756167662, 40.520432778616794]
};
const TARGET_RADIUS_METERS = 222;

/**
 * Actualiza la geocerca de Las Rozas con la geometría proporcionada
 */
async function updateLasRozasGeofence() {
    try {
        logger.info('[AmpliarGeocercas] Buscando geocerca Las Rozas...');

        // Buscar geocerca por externalId o id, siempre filtrando por organización
        const geofence = await prisma.geofence.findFirst({
            where: {
                organizationId: ORGANIZATION_ID,
                OR: [
                    { id: TARGET_GEOFENCE_ID },
                    { externalId: TARGET_EXTERNAL_ID }
                ]
            }
        });

        if (!geofence) {
            logger.warn('[AmpliarGeocercas] No se encontró la geocerca Las Rozas');
            return;
        }

        if (geofence.type !== 'POLYGON') {
            logger.warn(`[AmpliarGeocercas] Tipo inesperado: ${geofence.type}`);
            return;
        }

        logger.info(`[AmpliarGeocercas] Geocerca encontrada: ${geofence.name} (${geofence.id})`);
        logger.info(`[AmpliarGeocercas] Organización: ${geofence.organizationId}`);

        // Generar PostGIS
        let geometryPostgis: string | null = null;
        try {
            geometryPostgis = await postgisService.convertJsonToPostGIS(TARGET_GEOMETRY);
            logger.info(`[AmpliarGeocercas] Geometría PostGIS generada: ${geometryPostgis ? 'SÍ' : 'NO'}`);
        } catch (error) {
            logger.warn('[AmpliarGeocercas] Error generando PostGIS, se continúa sin PostGIS', error);
        }

        // Construir update
        const updateData = {
            geometry: TARGET_GEOMETRY,
            geometryCenter: TARGET_CENTER,
            geometryRadius: TARGET_RADIUS_METERS
        };

        // ... existing code ...
        if (geometryPostgis) {
            await prisma.$executeRawUnsafe(`
                UPDATE "Geofence"
                SET 
                    geometry = $1::jsonb,
                    "geometryCenter" = $2::jsonb,
                    "geometryRadius" = $3,
                    "geometry_postgis" = ST_GeomFromText($4, 4326),
                    "updatedAt" = NOW()
                WHERE id = $5 AND "organizationId" = $6
            `,
                JSON.stringify(updateData.geometry),
                JSON.stringify(updateData.geometryCenter),
                updateData.geometryRadius,
                geometryPostgis,
                geofence.id,
                geofence.organizationId
            );
        } else {
            await prisma.geofence.updateMany({
                where: {
                    id: geofence.id,
                    organizationId: geofence.organizationId
                },
                data: updateData
            });
        }

        logger.info('[AmpliarGeocercas] ✅ Geocerca Las Rozas actualizada con la nueva área');
    } catch (error) {
        logger.error('[AmpliarGeocercas] Error actualizando Las Rozas:', error);
        throw error;
    }
}

// ... existing code ...
async function main() {
    try {
        logger.info('🗺️ Iniciando actualización de Parque Las Rozas...');
        await updateLasRozasGeofence();
        logger.info('✅ Proceso finalizado');
    } catch (error) {
        logger.error('❌ Error en el script:', error);
        if (error instanceof Error) {
            logger.error(`   Mensaje: ${error.message}`);
            if (error.stack) {
                logger.error(`   Stack: ${error.stack}`);
            }
        }
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main();

