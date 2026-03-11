/**
 * Verificar que SOLO Rozas y Alcobendas son geocercas válidas
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function checkGeocercas() {
    logger.info('═══════════════════════════════════════════════════════════════');
    logger.info('🗺️  VERIFICACIÓN DE GEOCERCAS - SOLO ROZAS Y ALCOBENDAS');
    logger.info('═══════════════════════════════════════════════════════════════\n');

    try {
        const parks = await prisma.park.findMany({
            select: {
                id: true,
                name: true,
                geometry: true,
                organizationId: true
            }
        });

        logger.info(`Total parques en BD: ${parks.length}\n`);

        const validParks = [];
        const invalidParks = [];

        parks.forEach(park => {
            const isValid = park.name.toLowerCase().includes('rozas') || 
                          park.name.toLowerCase().includes('alcobendas');
            
            if (isValid) {
                validParks.push(park);
            } else {
                invalidParks.push(park);
            }
        });

        logger.info(`✅ PARQUES VÁLIDOS: ${validParks.length}\n`);
        validParks.forEach(p => {
            logger.info(`   ${p.name}`);
            const geom = typeof p.geometry === 'string' ? JSON.parse(p.geometry) : p.geometry;
            logger.info(`     Tipo: ${geom.type}`);
            
            if (geom.type === 'Polygon') {
                const coords = geom.coordinates[0];
                const lats = coords.map(c => c[1]);
                const lons = coords.map(c => c[0]);
                const centerLat = lats.reduce((a,b) => a+b, 0) / lats.length;
                const centerLon = lons.reduce((a,b) => a+b, 0) / lons.length;
                logger.info(`     Centro: [${centerLat.toFixed(6)}, ${centerLon.toFixed(6)}]`);
            }
            logger.info('');
        });

        if (invalidParks.length > 0) {
            logger.info(`❌ PARQUES INVÁLIDOS (DEBEN ELIMINARSE): ${invalidParks.length}\n`);
            invalidParks.forEach(p => {
                logger.info(`   ${p.name} (ID: ${p.id.substring(0, 13)}...)`);
            });
            logger.info('');
            logger.info('ACCIÓN REQUERIDA: Eliminar estos parques de la BD\n');
        }

        logger.info('═══════════════════════════════════════════════════════════════\n');

    } catch (error) {
        logger.error('❌ Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

checkGeocercas();

