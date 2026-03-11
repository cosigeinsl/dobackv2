/**
 * Script para añadir la geofence de Cosigein
 * Ejecutar con: npx ts-node backend/scripts/add-cosigein-geofence.ts
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
// Datos de la geofence de Cosigein
const cosigeinGeofence = {
    externalId: "cosigein",
    name: "Cosigein",
    description: "Cosigein",
    tag: "parque",
    type: "POLYGON" as const,
    mode: "CAR" as const,
    enabled: true,
    live: true,
    geometry: {
        type: "Polygon",
        coordinates: [
            [
                [-4.729269210908455, 37.908072370532295],
                [-4.730110351590055, 37.90811300263531],
                [-4.730196182278222, 37.90752383489577],
                [-4.729290668580484, 37.90748658842087],
                [-4.729269210908455, 37.908072370532295]
            ]
        ]
    },
    geometryCenter: {
        type: "Point",
        coordinates: [-4.729716603339304, 37.90779894912106]
    },
    geometryRadius: 50,
    disallowedPrecedingTagSubstrings: [],
    ip: []
};

async function main() {
    try {
        logger.info('🗺️ Añadiendo geofence de Cosigein...');

        // Obtener o crear la organización de Bomberos Madrid
        let organization = await prisma.organization.findFirst({
            where: {
                OR: [
                    { name: { contains: 'Bomberos', mode: 'insensitive' } },
                    { name: { contains: 'Madrid', mode: 'insensitive' } },
                    { id: 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26' } // DEFAULT_ORGANIZATION_ID
                ]
            }
        });

        if (!organization) {
            logger.info('📝 Organización no encontrada, creando Bomberos Madrid...');
            const apiKey = `bmad_${Date.now()}_${Math.random().toString(36).substring(7)}`;
            organization = await prisma.organization.create({
                data: {
                    name: 'Bomberos Madrid',
                    apiKey: apiKey
                }
            });
            logger.info(`✅ Organización creada: ${organization.id}`);
        } else {
            logger.info(`✅ Organización encontrada: ${organization.name} (${organization.id})`);
        }

        // Verificar si ya existe una geofence con el mismo externalId
        const existingGeofence = await prisma.geofence.findFirst({
            where: {
                externalId: cosigeinGeofence.externalId,
                organizationId: organization.id
            }
        });

        if (existingGeofence) {
            logger.info(`⚠️ Ya existe una geofence con externalId "${cosigeinGeofence.externalId}"`);
            logger.info(`   ID: ${existingGeofence.id}`);
            logger.info(`   Nombre: ${existingGeofence.name}`);
            logger.info(`   Eliminando la existente para reemplazarla...`);
            
            // Eliminar eventos relacionados
            await prisma.geofenceEvent.deleteMany({
                where: { geofenceId: existingGeofence.id }
            });

            // Eliminar estados de vehículos relacionados
            await prisma.geofenceVehicleState.deleteMany({
                where: { geofenceId: existingGeofence.id }
            });

            // Eliminar la geofence existente
            await prisma.geofence.delete({
                where: { id: existingGeofence.id }
            });

            logger.info('🗑️ Geofence existente eliminada');
        }

        // Crear la geofence directamente con Prisma
        const geofence = await prisma.geofence.create({
            data: {
                ...cosigeinGeofence,
                organizationId: organization.id
            }
        });

        logger.info(`✅ Geofence creada exitosamente:`);
        logger.info(`   ID: ${geofence.id}`);
        logger.info(`   Nombre: ${geofence.name}`);
        logger.info(`   External ID: ${geofence.externalId}`);
        logger.info(`   Tipo: ${geofence.type}`);
        logger.info(`   Tag: ${geofence.tag}`);
        logger.info(`   Habilitada: ${geofence.enabled}`);
        logger.info(`   En vivo: ${geofence.live}`);
        logger.info(`\n🎉 ¡Geofence de Cosigein añadida correctamente!`);

    } catch (error) {
        logger.error('❌ Error añadiendo geofence:', error);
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

