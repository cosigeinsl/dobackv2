/**
 * Script para listar vehículos que tienen sesiones
 */

import { PrismaClient } from '@prisma/client';
import { dirname } from 'path';
import { fileURLToPath } from 'url';
import { logger } from '../../utils/logger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

async function listVehiclesWithSessions() {
    logger.info('🔍 Buscando vehículos con sesiones...\n');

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
        logger.warn('❌ No se encontraron vehículos con sesiones');
        return;
    }

    logger.info(`✅ Encontrados ${vehicles.length} vehículos con sesiones:\n`);

    for (const vehicle of vehicles) {
        logger.info(`🚗 ${vehicle.identifier.toUpperCase()} (${vehicle.name})`);
        logger.info(`   ID: ${vehicle.id}`);
        logger.info(`   Identifier EXACTO: "${vehicle.identifier}"`);
        logger.info(`   Organization ID: ${vehicle.organizationId}`);
        logger.info(`   Total sesiones: ${vehicle._count.Session}`);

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
            logger.info(`   Primera sesión: ${firstSession.startTime.toISOString().split('T')[0]}`);
            logger.info(`   Última sesión: ${lastSession.startTime.toISOString().split('T')[0]}`);
        }

        logger.info('');
    }

    // Mostrar organization IDs únicos
    const orgIds = [...new Set(vehicles.map(v => v.organizationId))];
    logger.info(`\n📋 Organization IDs encontrados: ${orgIds.join(', ')}`);
}

async function main() {
    try {
        await listVehiclesWithSessions();
    } catch (error) {
        logger.error('❌ Error:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((err) => logger.error(err));

