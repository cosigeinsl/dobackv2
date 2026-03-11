/**
 * Lista vehículos en la BDD.
 * Uso: npx ts-node --transpile-only src/scripts/listar-vehiculos.ts
 */
import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

async function main() {
    const vehicles = await prisma.vehicle.findMany({
        select: {
            id: true,
            name: true,
            identifier: true,
            licensePlate: true,
            type: true,
            status: true,
            organizationId: true,
        },
        orderBy: { identifier: 'asc' },
    });
    logger.info('\nVehículos en la BDD:', vehicles.length);
    logger.info(JSON.stringify(
        vehicles.map((v) => ({
            id: v.id.slice(0, 8) + '...',
            name: v.name,
            identifier: v.identifier,
            licensePlate: v.licensePlate,
            type: v.type,
            status: v.status,
        })), null, 2
    ));
}

main()
    .catch((e) => {
        logger.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
