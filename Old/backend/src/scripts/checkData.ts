import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';


async function checkData() {
    const user = await prisma.user.findUnique({
        where: { email: 'admin@cosigein.com' },
        include: { Organization: true }
    });
    logger.info('Usuario:', user);

    if (!user?.organizationId) {
        logger.info('El usuario no tiene organización asignada.');
        return;
    }

    const vehicles = await prisma.vehicle.findMany({
        where: { organizationId: user.organizationId }
    });
    logger.info('Vehículos:', vehicles);

    const events = await prisma.event.findMany({
        where: {
            vehicles: {
                some: {
                    organizationId: user.organizationId
                }
            }
        },
        include: {
            vehicles: true
        }
    });
    logger.info('Eventos:', events);

    await prisma.$disconnect();
}

checkData();
