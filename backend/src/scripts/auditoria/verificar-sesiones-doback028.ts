import { prisma } from '../../lib/prisma';

async function main() {
    const vehicle = await prisma.vehicle.findFirst({
        where: { identifier: 'DOBACK028' },
        select: { id: true, identifier: true }
    });

    if (!vehicle) {
        console.log('❌ Vehículo DOBACK028 no encontrado');
        process.exit(1);
    }

    console.log(`✅ Vehículo encontrado: ${vehicle.id}`);

    const sessions = await prisma.session.findMany({
        where: { vehicleId: vehicle.id },
        select: { id: true, startTime: true, endTime: true },
        orderBy: { startTime: 'asc' }
    });

    console.log(`\n📊 Total de sesiones: ${sessions.length}`);

    if (sessions.length > 0) {
        const first = sessions[0];
        const last = sessions[sessions.length - 1];
        
        console.log(`\n📅 Primera sesión: ${first.startTime.toISOString().split('T')[0]}`);
        console.log(`📅 Última sesión: ${last.startTime.toISOString().split('T')[0]}`);

        // Agrupar por mes
        const byMonth = new Map<string, number>();
        sessions.forEach(s => {
            const month = s.startTime.toISOString().substring(0, 7); // YYYY-MM
            byMonth.set(month, (byMonth.get(month) || 0) + 1);
        });

        console.log(`\n📊 Sesiones por mes:`);
        Array.from(byMonth.entries())
            .sort()
            .forEach(([month, count]) => {
                console.log(`   ${month}: ${count} sesiones`);
            });
    }

    await prisma.$disconnect();
}

main().catch(console.error);

