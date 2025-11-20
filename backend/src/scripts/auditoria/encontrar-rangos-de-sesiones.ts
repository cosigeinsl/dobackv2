/**
 * Script para encontrar rangos de fechas donde existen sesiones
 * Útil para determinar qué fechas usar en FASE 11
 */

import { PrismaClient } from '@prisma/client';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

async function findSessionRanges(vehicleIdentifiers: string[], organizationId: string) {
    console.log('🔍 Buscando rangos de sesiones...\n');

    for (const vehicleIdentifier of vehicleIdentifiers) {
        console.log(`\n🚗 Vehículo: ${vehicleIdentifier.toUpperCase()}`);

        // Buscar el vehículo por identifier (case-insensitive)
        const vehicle = await prisma.vehicle.findFirst({
            where: {
                identifier: {
                    equals: vehicleIdentifier,
                    mode: 'insensitive'
                },
                organizationId
            },
            select: {
                id: true
            }
        });

        if (!vehicle) {
            console.log('  ❌ Vehículo no encontrado en BBDD');
            continue;
        }

        // Buscar primera y última sesión
        const firstSession = await prisma.session.findFirst({
            where: {
                vehicleId: vehicle.id,
                organizationId
            },
            orderBy: {
                startTime: 'asc'
            },
            select: {
                startTime: true,
                id: true
            }
        });

        const lastSession = await prisma.session.findFirst({
            where: {
                vehicleId: vehicle.id,
                organizationId
            },
            orderBy: {
                startTime: 'desc'
            },
            select: {
                startTime: true,
                id: true
            }
        });

        if (!firstSession || !lastSession) {
            console.log('  ❌ No hay sesiones para este vehículo');
            continue;
        }

        console.log(`  📅 Primera sesión: ${firstSession.startTime.toISOString().split('T')[0]}`);
        console.log(`  📅 Última sesión: ${lastSession.startTime.toISOString().split('T')[0]}`);

        // Contar sesiones por mes
        const sessions = await prisma.session.findMany({
            where: {
                vehicleId: vehicle.id,
                organizationId
            },
            select: {
                startTime: true,
                id: true
            },
            orderBy: {
                startTime: 'asc'
            }
        });

        console.log(`  📊 Total sesiones: ${sessions.length}`);

        // Agrupar por mes
        const byMonth = new Map<string, number>();
        for (const session of sessions) {
            const monthKey = session.startTime.toISOString().substring(0, 7); // YYYY-MM
            byMonth.set(monthKey, (byMonth.get(monthKey) || 0) + 1);
        }

        console.log(`  📈 Sesiones por mes:`);
        for (const [month, count] of Array.from(byMonth.entries()).sort()) {
            console.log(`     ${month}: ${count} sesiones`);
        }

        // Contar eventos por mes
        const events = await prisma.stability_events.findMany({
            where: {
                session_id: { in: sessions.map(s => s.id) }
            },
            select: {
                timestamp: true
            }
        });

        const eventsByMonth = new Map<string, number>();
        for (const event of events) {
            const monthKey = event.timestamp.toISOString().substring(0, 7);
            eventsByMonth.set(monthKey, (eventsByMonth.get(monthKey) || 0) + 1);
        }

        if (events.length > 0) {
            console.log(`  🎯 Eventos por mes:`);
            for (const [month, count] of Array.from(eventsByMonth.entries()).sort()) {
                console.log(`     ${month}: ${count} eventos`);
            }
        } else {
            console.log(`  🎯 Eventos: 0`);
        }

        // Recomendar mejor mes
        let bestMonth = '';
        let maxSessions = 0;
        for (const [month, count] of byMonth.entries()) {
            if (count > maxSessions) {
                maxSessions = count;
                bestMonth = month;
            }
        }

        if (bestMonth) {
            console.log(`  ✅ Mejor mes para validación: ${bestMonth} (${maxSessions} sesiones)`);
        }
    }
}

async function main() {
    try {
        const vehicleIds = process.argv[2]?.split(',') || ['doback023', 'doback027', 'doback028'];
        const organizationId = process.argv[3] || 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';

        console.log('🚀 Buscando rangos de sesiones...\n');
        console.log(`Vehículos: ${vehicleIds.join(', ')}`);
        console.log(`Organization ID: ${organizationId}\n`);

        await findSessionRanges(vehicleIds, organizationId);

    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main().catch(console.error);

