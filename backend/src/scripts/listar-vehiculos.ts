/**
 * Lista vehículos en la BDD.
 * Uso: npx ts-node --transpile-only src/scripts/listar-vehiculos.ts
 */
import { prisma } from '../lib/prisma';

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
    console.log('\nVehículos en la BDD:', vehicles.length);
    console.table(
        vehicles.map((v) => ({
            id: v.id.slice(0, 8) + '...',
            name: v.name,
            identifier: v.identifier,
            licensePlate: v.licensePlate,
            type: v.type,
            status: v.status,
        }))
    );
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
