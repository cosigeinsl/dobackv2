#!/usr/bin/env node

/**
 * Script para importar la geocerca del Parque de Bomberos de Las Rozas
 * desde radar.com al sistema DobackSoft
 */

import { PrismaClient } from '@prisma/client';
import { geofenceService } from '../src/services/GeofenceService';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
// Datos de la geocerca de Las Rozas desde radar.com
const rozasGeofenceData = {
    "_id": "68db4b4aeff6af4d34e55b39",
    "createdAt": "2025-09-30T03:15:22.125Z",
    "updatedAt": "2025-09-30T03:15:22.124Z",
    "live": true,
    "description": "Parque Las Rozas",
    "tag": "parque",
    "externalId": "rozas",
    "type": "polygon",
    "mode": "car",
    "geometryCenter": {
        "type": "Point",
        "coordinates": [
            -3.8841334864808306,
            40.5202177500439
        ]
    },
    "geometryRadius": 194,
    "disallowedPrecedingTagSubstrings": [],
    "geometry": {
        "type": "Polygon",
        "coordinates": [
            [
                [
                    -3.8824916163242125,
                    40.52197243635178
                ],
                [
                    -3.8851186084482996,
                    40.5211501677684
                ],
                [
                    -3.8850606602334543,
                    40.52090789012914
                ],
                [
                    -3.8854566405618645,
                    40.5207610548202
                ],
                [
                    -3.8854373247357885,
                    40.51932205133368
                ],
                [
                    -3.884809550811229,
                    40.51823543735193
                ],
                [
                    -3.880560004250965,
                    40.51917521255216
                ],
                [
                    -3.8824916163242125,
                    40.52197243635178
                ]
            ]
        ]
    },
    "ip": [],
    "enabled": true,
    "place": {}
};

async function importRozasGeofence() {
    try {
        logger.info('🚀 Iniciando importación de geocerca de Las Rozas...');

        // Obtener la primera organización disponible (Bomberos Madrid)
        let organization = await prisma.organization.findFirst();

        if (!organization) {
            logger.info('📝 Creando organización de prueba...');
            organization = await prisma.organization.create({
                data: {
                    name: 'Bomberos Madrid',
                    apiKey: 'test-api-key-' + Date.now()
                }
            });
            logger.info(`✅ Organización creada: ${organization.name} (ID: ${organization.id})`);
        } else {
            logger.info(`✅ Usando organización existente: ${organization.name} (ID: ${organization.id})`);
        }

        // Verificar si la geocerca ya existe
        const existingGeofence = await prisma.geofence.findFirst({
            where: {
                OR: [
                    { externalId: rozasGeofenceData._id },
                    { name: rozasGeofenceData.description }
                ]
            }
        });

        if (existingGeofence) {
            logger.info(`⚠️  La geocerca ya existe: ${existingGeofence.name} (ID: ${existingGeofence.id})`);
            logger.info('🔄 Actualizando geocerca existente...');

            const updatedGeofence = await geofenceService.updateGeofence(existingGeofence.id, {
                name: rozasGeofenceData.description,
                description: rozasGeofenceData.description,
                tag: rozasGeofenceData.tag,
                type: rozasGeofenceData.type.toUpperCase() as any,
                mode: rozasGeofenceData.mode.toUpperCase() as any,
                enabled: rozasGeofenceData.enabled,
                live: rozasGeofenceData.live,
                geometry: rozasGeofenceData.geometry,
                geometryCenter: rozasGeofenceData.geometryCenter,
                geometryRadius: rozasGeofenceData.geometryRadius,
                disallowedPrecedingTagSubstrings: rozasGeofenceData.disallowedPrecedingTagSubstrings,
                ip: rozasGeofenceData.ip,
                organizationId: organization.id
            });

            logger.info(`✅ Geocerca actualizada exitosamente: ${updatedGeofence.name}`);
            logger.info(`📍 Centro: ${updatedGeofence.geometryCenter?.coordinates?.[1]}, ${updatedGeofence.geometryCenter?.coordinates?.[0]}`);
            logger.info(`📏 Radio: ${updatedGeofence.geometryRadius} metros`);

        } else {
            logger.info('🆕 Creando nueva geocerca...');

            const newGeofence = await geofenceService.importFromRadar(rozasGeofenceData, organization.id);

            logger.info(`✅ Geocerca creada exitosamente: ${newGeofence.name}`);
            logger.info(`📍 Centro: ${newGeofence.geometryCenter?.coordinates?.[1]}, ${newGeofence.geometryCenter?.coordinates?.[0]}`);
            logger.info(`📏 Radio: ${newGeofence.geometryRadius} metros`);
            logger.info(`🆔 ID interno: ${newGeofence.id}`);
        }

        // Mostrar información de la geocerca
        logger.info('\n📊 Información de la geocerca:');
        logger.info(`   Nombre: ${rozasGeofenceData.description}`);
        logger.info(`   Tipo: ${rozasGeofenceData.type.toUpperCase()}`);
        logger.info(`   Modo: ${rozasGeofenceData.mode.toUpperCase()}`);
        logger.info(`   Habilitada: ${rozasGeofenceData.enabled}`);
        logger.info(`   En vivo: ${rozasGeofenceData.live}`);
        logger.info(`   Coordenadas del polígono:`);

        rozasGeofenceData.geometry.coordinates[0].forEach((coord, index) => {
            logger.info(`     ${index + 1}. ${coord[1]}, ${coord[0]}`);
        });

        // Mostrar resumen de todas las geocercas
        const totalGeofences = await prisma.geofence.count({
            where: { organizationId: organization.id }
        });

        logger.info('\n🗺️ Resumen de geocercas en la organización:');
        logger.info(`   Total: ${totalGeofences}`);

        const allGeofences = await prisma.geofence.findMany({
            where: { organizationId: organization.id },
            select: { name: true, type: true, enabled: true }
        });

        allGeofences.forEach((geofence, index) => {
            logger.info(`   ${index + 1}. ${geofence.name} (${geofence.type}) - ${geofence.enabled ? 'Activa' : 'Inactiva'}`);
        });

    } catch (error) {
        logger.error('❌ Error importando geocerca:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar el script
if (require.main === module) {
    importRozasGeofence()
        .then(() => {
            logger.info('\n🎉 Importación completada exitosamente!');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('\n💥 Error en la importación:', error);
            process.exit(1);
        });
}

export { importRozasGeofence };
