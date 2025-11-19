import { PrismaClient } from '@prisma/client';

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
    
    console.log('Vehículos encontrados:');
    console.log(JSON.stringify(vehicles, null, 2));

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
    
    console.log('\nÚltimas sesiones:');
    console.log(JSON.stringify(sessions, null, 2));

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

    console.log('\nSesiones octubre 2025:');
    console.log(JSON.stringify(octSessions, null, 2));

    await prisma.$disconnect();
}

main().catch(console.error);

