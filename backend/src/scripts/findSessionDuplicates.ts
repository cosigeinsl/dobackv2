import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

async function findDuplicates() {
    const result = await prisma.$queryRawUnsafe<any[]>(
        `SELECT "vehicleId", "startTime", COUNT(*) as count
     FROM "Session"
     GROUP BY "vehicleId", "startTime"
     HAVING COUNT(*) > 1`
    );

    if (result.length === 0) {
        logger.info('No se encontraron duplicados.');
    } else {
        logger.info('Duplicados encontrados:');
        result.forEach((row) => {
            logger.info(
                `vehicleId: ${row.vehicleId}, startTime: ${row.startTime}, count: ${row.count}`
            );
        });
    }
}

findDuplicates()
    .catch((e) => {
        logger.error(e);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
