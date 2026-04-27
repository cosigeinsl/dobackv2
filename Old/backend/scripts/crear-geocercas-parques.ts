/**
 * 🏢 SCRIPT PARA CREAR GEOCERCAS DE PARQUES DE BOMBEROS
 * Crea las geocercas necesarias para keyCalculator
 */

import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
// IDs reales del proyecto
const ORGANIZATION_ID = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'; // CMadrid

// Parques de bomberos (coordenadas reales)
const PARQUES_BOMBEROS = [
    {
        name: 'Parque Alcobendas',
        identifier: 'PARK_ALCOBENDAS',
        type: 'PARQUE' as const,
        lat: 40.5419,
        lon: -3.6319,
        radio: 100, // metros
        geometry: {
            type: 'Polygon',
            coordinates: [[
                [-3.6329, 40.5409], // SW
                [-3.6309, 40.5409], // SE
                [-3.6309, 40.5429], // NE
                [-3.6329, 40.5429], // NW
                [-3.6329, 40.5409]  // Close polygon
            ]]
        }
    },
    {
        name: 'Parque Las Rozas',
        identifier: 'PARK_ROZAS',
        type: 'PARQUE' as const,
        lat: 40.4919,
        lon: -3.8738,
        radio: 100,
        geometry: {
            type: 'Polygon',
            coordinates: [[
                [-3.8748, 40.4909],
                [-3.8728, 40.4909],
                [-3.8728, 40.4929],
                [-3.8748, 40.4929],
                [-3.8748, 40.4909]
            ]]
        }
    }
];

// Geocerca de taller (opcional, para Clave 0)
const TALLERES = [
    {
        name: 'Taller Principal',
        identifier: 'TALLER_PRINCIPAL',
        type: 'TALLER' as const,
        lat: 40.5200,
        lon: -3.6500,
        radio: 50,
        geometry: {
            type: 'Polygon',
            coordinates: [[
                [-3.6505, 40.5195],
                [-3.6495, 40.5195],
                [-3.6495, 40.5205],
                [-3.6505, 40.5205],
                [-3.6505, 40.5195]
            ]]
        }
    }
];

async function crearGeocercasParques() {
    logger.info('🏢 Creando geocercas de parques de bomberos...\n');

    try {
        // Verificar que la organización existe
        const org = await prisma.organization.findUnique({
            where: { id: ORGANIZATION_ID }
        });

        if (!org) {
            logger.error('❌ Organización no encontrada:', ORGANIZATION_ID);
            return;
        }

        logger.info(`✅ Organización encontrada: ${org.name}\n`);

        let creados = 0;
        let existentes = 0;

        // Crear parques
        logger.info('📍 Creando parques de bomberos...');
        for (const parque of PARQUES_BOMBEROS) {
            try {
                // Verificar si ya existe
                const existing = await prisma.park.findFirst({
                    where: {
                        identifier: parque.identifier,
                        organizationId: ORGANIZATION_ID
                    }
                });

                if (existing) {
                    logger.info(`  ⚠️  Ya existe: ${parque.name}`);
                    existentes++;
                    continue;
                }

                // Crear parque
                const park = await prisma.park.create({
                    data: {
                        name: parque.name,
                        identifier: parque.identifier,
                        geometry: parque.geometry,
                        geometry_postgis: JSON.stringify(parque.geometry),
                        organizationId: ORGANIZATION_ID
                    }
                });

                logger.info(`  ✅ Creado: ${park.name} (${park.id})`);
                creados++;
            } catch (error) {
                logger.error(`  ❌ Error creando ${parque.name}:`, error);
            }
        }

        // Crear geocercas genéricas para talleres
        logger.info('\n🔧 Creando geocercas de talleres...');
        for (const taller of TALLERES) {
            try {
                // Verificar si ya existe
                const existing = await prisma.geofence.findFirst({
                    where: {
                        identifier: taller.identifier,
                        organizationId: ORGANIZATION_ID
                    }
                });

                if (existing) {
                    logger.info(`  ⚠️  Ya existe: ${taller.name}`);
                    existentes++;
                    continue;
                }

                // Crear geocerca
                const geofence = await prisma.geofence.create({
                    data: {
                        name: taller.name,
                        identifier: taller.identifier,
                        type: taller.type,
                        geometry: taller.geometry,
                        radius: taller.radio,
                        organizationId: ORGANIZATION_ID,
                        isActive: true
                    }
                });

                logger.info(`  ✅ Creado: ${geofence.name} (${geofence.id})`);
                creados++;
            } catch (error) {
                logger.error(`  ❌ Error creando ${taller.name}:`, error);
            }
        }

        // Resumen
        logger.info('\n' + '='.repeat(60));
        logger.info('📊 RESUMEN:');
        logger.info(`  ✅ Geocercas creadas: ${creados}`);
        logger.info(`  ⚠️  Ya existían: ${existentes}`);
        logger.info(`  📍 Total de parques: ${PARQUES_BOMBEROS.length}`);
        logger.info(`  🔧 Total de talleres: ${TALLERES.length}`);
        logger.info('='.repeat(60));

        // Verificar geocercas creadas
        logger.info('\n🔍 Verificando geocercas en BD...');
        
        const parks = await prisma.park.findMany({
            where: { organizationId: ORGANIZATION_ID },
            select: { id: true, name: true, identifier: true }
        });

        const geofences = await prisma.geofence.findMany({
            where: { organizationId: ORGANIZATION_ID, type: 'TALLER' },
            select: { id: true, name: true, identifier: true, type: true }
        });

        logger.info(`\n✅ Parques en BD: ${parks.length}`);
        parks.forEach(p => logger.info(`   - ${p.name} (${p.identifier})`));

        logger.info(`\n✅ Geocercas en BD: ${geofences.length}`);
        geofences.forEach(g => logger.info(`   - ${g.name} (${g.identifier}, tipo: ${g.type})`));

        logger.info('\n🎉 Geocercas de parques creadas correctamente!\n');
        logger.info('✅ keyCalculator ahora puede calcular las claves operativas (0,1,2,3,5)\n');

    } catch (error) {
        logger.error('❌ Error fatal:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
crearGeocercasParques()
    .then(() => {
        logger.info('✅ Script completado exitosamente');
        process.exit(0);
    })
    .catch((error) => {
        logger.error('❌ Error fatal:', error);
        process.exit(1);
    });

