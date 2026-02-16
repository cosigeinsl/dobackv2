/**
 * Importar geocercas Alcobendas y Las Rozas a la tabla Geofence
 *
 * Las geocercas estaban en Radar/MongoDB pero no en PostgreSQL tras la migración.
 * Ejecutar: npx tsx src/scripts/importar-geocercas-alcobendas-lasrozas.ts <organizationId>
 */

import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('ImportarGeocercas');

const GEOCERCAS_RADAR = [
    {
        _id: '68db36628bca41a4743fe196',
        description: 'Parque Alcobendas',
        tag: 'parque',
        externalId: 'alcobendas',
        type: 'polygon',
        mode: 'car',
        geometryCenter: {
            type: 'Point',
            coordinates: [-3.618328905581324, 40.53553949812811]
        },
        geometryRadius: 71,
        geometry: {
            type: 'Polygon',
            coordinates: [
                [
                    [-3.6182157851212655, 40.536219940618956],
                    [-3.6187156196533077, 40.535932037075234],
                    [-3.6190628730376395, 40.53536422371056],
                    [-3.6187156196533077, 40.53474842065209],
                    [-3.6174055269571213, 40.53521227257284],
                    [-3.6178580090653005, 40.53576009413895],
                    [-3.6182157851212655, 40.536219940618956]
                ]
            ]
        },
        enabled: true,
        live: true
    },
    {
        _id: '68db4b4aeff6af4d34e55b39',
        description: 'Parque Las Rozas',
        tag: 'parque',
        externalId: 'rozas',
        type: 'polygon',
        mode: 'car',
        geometryCenter: {
            type: 'Point',
            coordinates: [-3.8843106756167662, 40.520432778616794]
        },
        geometryRadius: 222,
        geometry: {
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
        },
        enabled: true,
        live: true
    }
];

async function importar(organizationId: string) {
    logger.info(`\n📍 Importando geocercas Alcobendas y Las Rozas para org ${organizationId}`);

    const org = await prisma.organization.findUnique({
        where: { id: organizationId }
    });
    if (!org) {
        throw new Error(`Organización ${organizationId} no encontrada`);
    }

    for (const radar of GEOCERCAS_RADAR) {
        const existing = await prisma.geofence.findFirst({
            where: {
                organizationId,
                OR: [
                    { externalId: radar._id },
                    { externalId: radar.externalId },
                    { name: radar.description }
                ]
            }
        });

        if (existing) {
            logger.info(`   ⏭️ Ya existe: ${radar.description} (${existing.id})`);
            continue;
        }

        const geometryCenter = radar.geometryCenter as { type: string; coordinates: number[] };
        const [lon, lat] = geometryCenter.coordinates;

        const geofence = await prisma.geofence.create({
            data: {
                name: radar.description,
                description: radar.description,
                tag: radar.tag,
                externalId: radar.externalId,
                type: radar.type.toUpperCase() as 'POLYGON',
                mode: radar.mode.toUpperCase() as 'CAR',
                enabled: radar.enabled,
                live: radar.live,
                geometry: radar.geometry,
                geometryCenter: {
                    type: 'Point',
                    coordinates: [lon, lat]
                },
                geometryRadius: radar.geometryRadius,
                organizationId,
                updatedAt: new Date()
            }
        });

        logger.info(`   ✅ Creada: ${geofence.name} (${geofence.id})`);
    }

    logger.info('\n✅ Importación completada. Regenerar segmentos para aplicar clave 1.');
}

const orgId = process.argv[2];
if (!orgId) {
    logger.error('Uso: npx tsx src/scripts/importar-geocercas-alcobendas-lasrozas.ts <organizationId>');
    process.exit(1);
}

importar(orgId)
    .then(() => process.exit(0))
    .catch((e) => {
        logger.error('Error:', e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
