import { PrismaClient } from '@prisma/client';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function checkSessions() {
    try {
        logger.info('Buscando sesiones...');

        const sessions = await prisma.session.findMany({
            take: 5
        });

        logger.info(`Encontradas ${sessions.length} sesiones:`);

        sessions.forEach((session, index) => {
            logger.info(`${index + 1}. ID: ${session.id}`);
            logger.info(`   Vehicle: ${session.vehicleId}`);
            logger.info(`   Start: ${session.startTime}`);
            logger.info(`   Status: ${session.status}`);
            logger.info('---');
        });

        if (sessions.length > 0) {
            const firstSession = sessions[0];

            // Verificar datos de la primera sesión
            const stabilityCount = await prisma.stabilityMeasurement.count({
                where: { sessionId: firstSession.id }
            });

            const gpsCount = await prisma.gpsMeasurement.count({
                where: { sessionId: firstSession.id }
            });

            const canCount = await prisma.canMeasurement.count({
                where: { sessionId: firstSession.id }
            });

            logger.info(`\nDatos de la sesión ${firstSession.id}:`);
            logger.info(`- Stability measurements: ${stabilityCount}`);
            logger.info(`- GPS measurements: ${gpsCount}`);
            logger.info(`- CAN measurements: ${canCount}`);
        }
    } catch (error) {
        logger.error('Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

checkSessions();
