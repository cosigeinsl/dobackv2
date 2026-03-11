/**
 * Ver contenido RAW de las geocercas
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function verGeocercasRaw() {
    try {
        const parques = await prisma.zone.findMany({
            where: { type: 'PARK' }
        });

        for (const p of parques) {
            logger.info(`\n📍 ${p.name}`);
            logger.info('Geometry RAW:');
            logger.info(JSON.stringify(p.geometry, null, 2));
            logger.info('\n---');
        }

    } catch (error) {
        logger.error('Error:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

verGeocercasRaw();

