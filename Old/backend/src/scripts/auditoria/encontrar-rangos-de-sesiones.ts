/**
 * Script para encontrar rangos de fechas donde existen sesiones
 * Útil para determinar qué fechas usar en FASE 11
 */

import { PrismaClient } from '@prisma/client';
import { dirname } from 'path';
import { fileURLToPath } from 'url';
import { logger } from '../../utils/logger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

async function findSessionRanges(vehicleIdentifiers: string[], organizationId: string) {
    logger.info('🔍 Buscando rangos de sesiones...\n');

    for (const vehicleIdentifier of vehicleIdentifiers) {
        logger.info(`\n🚗 Vehículo: ${vehicleIdentifier.toUpperCase()}`);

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
            logger.info('  ❌ Vehículo no encontrado en BBDD');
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
            logger.info('  ❌ No hay sesiones para este vehículo');
            continue;
        }

        logger.info(`  📅 Primera sesión: ${firstSession.startTime.toISOString().split('T')[0]}`);
        logger.info(`  📅 Última sesión: ${lastSession.startTime.toISOString().split('T')[0]}`);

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

        logger.info(`  📊 Total sesiones: ${sessions.length}`);

        // Agrupar por mes
        const byMonth = new Map<string, number>();
        for (const session of sessions) {
            const monthKey = session.startTime.toISOString().substring(0, 7); // YYYY-MM
            byMonth.set(monthKey, (byMonth.get(monthKey) || 0) + 1);
        }

        logger.info(`  📈 Sesiones por mes:`);
        for (const [month, count] of Array.from(byMonth.entries()).sort()) {
            logger.info(`     ${month}: ${count} sesiones`);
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
            logger.info(`  🎯 Eventos por mes:`);
            for (const [month, count] of Array.from(eventsByMonth.entries()).sort()) {
                logger.info(`     ${month}: ${count} eventos`);
            }
        } else {
            logger.info(`  🎯 Eventos: 0`);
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
            logger.info(`  ✅ Mejor mes para validación: ${bestMonth} (${maxSessions} sesiones)`);
        }
    }
}

async function main() {
    try {
        const vehicleIds = process.argv[2]?.split(',') || ['doback023', 'doback027', 'doback028'];
        const organizationId = process.argv[3] || 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26';

        logger.info('🚀 Buscando rangos de sesiones...\n');
        logger.info(`Vehículos: ${vehicleIds.join(', ')}`);
        logger.info(`Organization ID: ${organizationId}\n`);

        await findSessionRanges(vehicleIds, organizationId);

    } catch (error) {
        logger.error('❌ Error:', error);
        process.exit(1);
    } finally {
        await prisma.$disconnect();
    }
}

main().catch((err) => logger.error(err));

