/**
 * Script para verificar datos de sesiones disponibles
 * Ejecutar: node scripts/check-sessions-data.js
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function checkSessionsData() {
    try {
        console.log('🔍 Verificando datos de sesiones disponibles...');

        // Verificar organizaciones disponibles
        const organizations = await prisma.organization.findMany({
            select: {
                id: true,
                name: true
            }
        });

        console.log('📋 Organizaciones disponibles:');
        organizations.forEach(org => {
            console.log(`  - ${org.name} (ID: ${org.id})`);
        });

        // Usar la primera organización (asumiendo que es la de prueba)
        const orgId = organizations[0]?.id;
        if (!orgId) {
            console.log('❌ No hay organizaciones disponibles');
            return;
        }

        console.log(`\n🔍 Usando organización: ${organizations[0].name} (${orgId})`);

        // Contar sesiones totales
        const totalSessions = await prisma.session.count({
            where: { Vehicle: { organizationId: orgId } }
        });

        console.log(`📊 Total de sesiones en la organización: ${totalSessions}`);

        if (totalSessions === 0) {
            console.log('❌ No hay sesiones disponibles en la base de datos');
            return;
        }

        // Obtener rango de fechas de sesiones
        const dateRange = await prisma.session.aggregate({
            where: { Vehicle: { organizationId: orgId } },
            _min: { startTime: true },
            _max: { startTime: true }
        });

        console.log(`📅 Rango de fechas de sesiones:`);
        console.log(`  - Desde: ${dateRange._min.startTime}`);
        console.log(`  - Hasta: ${dateRange._max.startTime}`);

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

        console.log(`\n📅 Sesiones para 2025-12-07:`);
        console.log(`  - Cantidad: ${sessionsOnDate.length}`);

        if (sessionsOnDate.length > 0) {
            console.log('  - Detalles:');
            sessionsOnDate.forEach(session => {
                console.log(`    * ${session.Vehicle.name} (${session.Vehicle.identifier}): ${session.startTime} - ${session.endTime || 'En progreso'}`);
            });
        } else {
            console.log('  - No hay sesiones para esta fecha');

            // Verificar si hay sesiones cercanas a esta fecha
            console.log('\n🔍 Buscando sesiones en fechas cercanas...');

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
                console.log('📅 Sesiones en diciembre 2025:');
                nearbySessions.forEach(session => {
                    const date = session.startTime.toISOString().split('T')[0];
                    console.log(`  - ${date}: ${session.Vehicle.name} (${session.Vehicle.identifier})`);
                });
            } else {
                console.log('❌ No hay sesiones en diciembre 2025');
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

        console.log(`\n🚗 Vehículos disponibles (${vehicles.length}):`);
        vehicles.forEach(vehicle => {
            console.log(`  - ${vehicle.name} (${vehicle.identifier}): ${vehicle._count.Session} sesiones`);
        });

    } catch (error) {
        console.error('❌ Error al verificar datos:', error);
    } finally {
        await prisma.$disconnect();
    }
}

checkSessionsData();