import { PrismaClient } from '@prisma/client';
import { logger } from '../../utils/logger';

const prisma = new PrismaClient();

async function main() {
    const vehicles = await prisma.vehicle.findMany({
        take: 10,
        select: {
            id: true,
            name: true,
            identifier: true,
            organizationId: true
        }
    });
    
    logger.info('Vehículos encontrados:');
    logger.info(JSON.stringify(vehicles, null, 2));

    const sessions = await prisma.session.findMany({
        take: 10,
        select: {
            id: true,
            vehicleId: true,
            startTime: true,
            organizationId: true
        },
        orderBy: {
            startTime: 'desc'
        }
    });
    
    logger.info('\nÚltimas sesiones:');
    logger.info(JSON.stringify(sessions, null, 2));

    // Buscar sesiones de octubre 2025
    const octSessions = await prisma.session.findMany({
        where: {
            startTime: {
                gte: new Date('2025-10-01'),
                lte: new Date('2025-10-31T23:59:59')
            }
        },
        select: {
            id: true,
            vehicleId: true,
            startTime: true,
            organizationId: true
        },
        take: 5
    });

    logger.info('\nSesiones octubre 2025:');
    logger.info(JSON.stringify(octSessions, null, 2));

    await prisma.$disconnect();
}

main().catch((err) => logger.error(err));

