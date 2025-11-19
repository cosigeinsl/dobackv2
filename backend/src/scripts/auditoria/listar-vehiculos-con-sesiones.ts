/**
 * Script para listar vehículos que tienen sesiones
 */

import { PrismaClient } from '@prisma/client';
import { dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

async function listVehiclesWithSessions() {
    console.log('🔍 Buscando vehículos con sesiones...\n');

    // Buscar todos los vehículos con sesiones
    const vehicles = await prisma.vehicle.findMany({
        where: {
            Session: {
                some: {}
            }
        },
        select: {
            id: true,
            identifier: true,
            name: true,
            organizationId: true,
            _count: {
                select: {
                    Session: true
                }
            }
        },
        orderBy: {
            identifier: 'asc'
        },
        take: 20
    });

    if (vehicles.length === 0) {
        console.log('❌ No se encontraron vehículos con sesiones');
        return;
    }

    console.log(`✅ Encontrados ${vehicles.length} vehículos con sesiones:\n`);

    for (const vehicle of vehicles) {
        console.log(`🚗 ${vehicle.identifier.toUpperCase()} (${vehicle.name})`);
        console.log(`   ID: ${vehicle.id}`);
        console.log(`   Identifier EXACTO: "${vehicle.identifier}"`);
        console.log(`   Organization ID: ${vehicle.organizationId}`);
        console.log(`   Total sesiones: ${vehicle._count.Session}`);

        // Buscar primera y última sesión
        const firstSession = await prisma.session.findFirst({
            where: {
                vehicleId: vehicle.id
            },
            orderBy: {
                startTime: 'asc'
            },
            select: {
                startTime: true
            }
        });

        const lastSession = await prisma.session.findFirst({
            where: {
                vehicleId: vehicle.id
            },
            orderBy: {
                startTime: 'desc'
            },
            select: {
                startTime: true
            }
        });

        if (firstSession && lastSession) {
            console.log(`   Primera sesión: ${firstSession.startTime.toISOString().split('T')[0]}`);
            console.log(`   Última sesión: ${lastSession.startTime.toISOString().split('T')[0]}`);
        }

        console.log('');
    }

    // Mostrar organization IDs únicos
    const orgIds = [...new Set(vehicles.map(v => v.organizationId))];
    console.log(`\n📋 Organization IDs encontrados: ${orgIds.join(', ')}`);
}

async function main() {
    try {
        await listVehiclesWithSessions();
    } catch (error) {
        console.error('❌ Error:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main().catch(console.error);

