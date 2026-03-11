/**
 * Script para verificar datos de sesiones disponibles
 * Ejecutar: node scripts/check-sessions-data.js
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function checkSessionsData() {
    try {
        logger.info('🔍 Verificando datos de sesiones disponibles...');

        // Verificar organizaciones disponibles
        const organizations = await prisma.organization.findMany({
            select: {
                id: true,
                name: true
            }
        });

        logger.info('📋 Organizaciones disponibles:');
        organizations.forEach(org => {
            logger.info(`  - ${org.name} (ID: ${org.id})`);
        });

        // Usar la primera organización (asumiendo que es la de prueba)
        const orgId = organizations[0]?.id;
        if (!orgId) {
            logger.info('❌ No hay organizaciones disponibles');
            return;
        }

        logger.info(`\n🔍 Usando organización: ${organizations[0].name} (${orgId})`);

        // Contar sesiones totales
        const totalSessions = await prisma.session.count({
            where: { Vehicle: { organizationId: orgId } }
        });

        logger.info(`📊 Total de sesiones en la organización: ${totalSessions}`);

        if (totalSessions === 0) {
            logger.info('❌ No hay sesiones disponibles en la base de datos');
            return;
        }

        // Obtener rango de fechas de sesiones
        const dateRange = await prisma.session.aggregate({
            where: { Vehicle: { organizationId: orgId } },
            _min: { startTime: true },
            _max: { startTime: true }
        });

        logger.info(`📅 Rango de fechas de sesiones:`);
        logger.info(`  - Desde: ${dateRange._min.startTime}`);
        logger.info(`  - Hasta: ${dateRange._max.startTime}`);

        // Verificar sesiones para la fecha específica (2025-12-07)
        const targetDate = new Date('2025-12-07T00:00:00');
        const nextDay = new Date('2025-12-08T00:00:00');

        const sessionsOnDate = await prisma.session.findMany({
            where: {
                Vehicle: { organizationId: orgId },
                startTime: {
                    gte: targetDate,
                    lt: nextDay
                }
            },
            include: {
                Vehicle: {
                    select: {
                        id: true,
                        name: true,
                        identifier: true
                    }
                }
            }
        });

        logger.info(`\n📅 Sesiones para 2025-12-07:`);
        logger.info(`  - Cantidad: ${sessionsOnDate.length}`);

        if (sessionsOnDate.length > 0) {
            logger.info('  - Detalles:');
            sessionsOnDate.forEach(session => {
                logger.info(`    * ${session.Vehicle.name} (${session.Vehicle.identifier}): ${session.startTime} - ${session.endTime || 'En progreso'}`);
            });
        } else {
            logger.info('  - No hay sesiones para esta fecha');

            // Verificar si hay sesiones cercanas a esta fecha
            logger.info('\n🔍 Buscando sesiones en fechas cercanas...');

            const nearbySessions = await prisma.session.findMany({
                where: {
                    Vehicle: { organizationId: orgId },
                    startTime: {
                        gte: new Date('2025-12-01T00:00:00'),
                        lt: new Date('2025-12-15T00:00:00')
                    }
                },
                include: {
                    Vehicle: {
                        select: {
                            name: true,
                            identifier: true
                        }
                    }
                },
                orderBy: { startTime: 'asc' },
                take: 10
            });

            if (nearbySessions.length > 0) {
                logger.info('📅 Sesiones en diciembre 2025:');
                nearbySessions.forEach(session => {
                    const date = session.startTime.toISOString().split('T')[0];
                    logger.info(`  - ${date}: ${session.Vehicle.name} (${session.Vehicle.identifier})`);
                });
            } else {
                logger.info('❌ No hay sesiones en diciembre 2025');
            }
        }

        // Verificar vehículos disponibles
        const vehicles = await prisma.vehicle.findMany({
            where: { organizationId: orgId },
            select: {
                id: true,
                name: true,
                identifier: true,
                _count: {
                    select: { Session: true }
                }
            }
        });

        logger.info(`\n🚗 Vehículos disponibles (${vehicles.length}):`);
        vehicles.forEach(vehicle => {
            logger.info(`  - ${vehicle.name} (${vehicle.identifier}): ${vehicle._count.Session} sesiones`);
        });

    } catch (error) {
        logger.error('❌ Error al verificar datos:', error);
    } finally {
        await prisma.$disconnect();
    }
}

checkSessionsData();