/**
 * Script para diagnosticar por qué los KPIs aparecen en 0
 * Verifica datos en la base de datos y el endpoint de KPIs
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./utils/logger');
const prisma = new PrismaClient();

async function diagnoseKPIZeros() {
    logger.info('🔍 DIAGNÓSTICO DE KPIs EN CERO');
    logger.info('================================\n');

    try {
        // 1. Verificar conexión a la base de datos
        logger.info('1. Verificando conexión a la base de datos...');
        await prisma.$connect();
        logger.info('✅ Conexión exitosa\n');

        // 2. Verificar datos de sesiones
        logger.info('2. Verificando sesiones en la base de datos...');
        const totalSessions = await prisma.session.count();
        logger.info(`   Total de sesiones: ${totalSessions}`);

        if (totalSessions > 0) {
            const recentSessions = await prisma.session.findMany({
                take: 5,
                orderBy: { startTime: 'desc' },
                select: {
                    id: true,
                    startTime: true,
                    endTime: true,
                    vehicleId: true,
                    organizationId: true
                }
            });
            logger.info('   Últimas 5 sesiones:');
            recentSessions.forEach(session => {
                logger.info(`   - ${session.id}: ${session.startTime} - ${session.endTime || 'En curso'} (Vehículo: ${session.vehicleId})`);
            });
        }
        logger.info('');

        // 3. Verificar datos GPS
        logger.info('3. Verificando datos GPS...');
        const totalGPS = await prisma.gpsMeasurement.count();
        logger.info(`   Total de mediciones GPS: ${totalGPS}`);

        if (totalGPS > 0) {
            const recentGPS = await prisma.gpsMeasurement.findMany({
                take: 5,
                orderBy: { timestamp: 'desc' },
                select: {
                    sessionId: true,
                    timestamp: true,
                    latitude: true,
                    longitude: true,
                    speed: true
                }
            });
            logger.info('   Últimas 5 mediciones GPS:');
            recentGPS.forEach(gps => {
                logger.info(`   - ${gps.sessionId}: ${gps.timestamp} - Lat: ${gps.latitude}, Lon: ${gps.longitude}, Vel: ${gps.speed} km/h`);
            });
        }
        logger.info('');

        // 4. Verificar datos de rotativo
        logger.info('4. Verificando datos de rotativo...');
        const totalRotativo = await prisma.rotativoMeasurement.count();
        logger.info(`   Total de mediciones de rotativo: ${totalRotativo}`);

        if (totalRotativo > 0) {
            const recentRotativo = await prisma.rotativoMeasurement.findMany({
                take: 5,
                orderBy: { timestamp: 'desc' },
                select: {
                    sessionId: true,
                    timestamp: true,
                    state: true
                }
            });
            logger.info('   Últimas 5 mediciones de rotativo:');
            recentRotativo.forEach(rot => {
                logger.info(`   - ${rot.sessionId}: ${rot.timestamp} - Estado: ${rot.state}`);
            });
        }
        logger.info('');

        // 5. Verificar eventos de estabilidad
        logger.info('5. Verificando eventos de estabilidad...');
        try {
            const totalEvents = await prisma.stabilityEvent.count();
            logger.info(`   Total de eventos de estabilidad: ${totalEvents}`);
        } catch (error) {
            logger.info(`   Error accediendo a eventos de estabilidad: ${error.message}`);
            logger.info(`   Probablemente la tabla no existe o tiene otro nombre`);
        }

        // Intentar obtener eventos si la tabla existe
        try {
            const recentEvents = await prisma.stabilityEvent.findMany({
                take: 5,
                orderBy: { timestamp: 'desc' },
                select: {
                    session_id: true,
                    timestamp: true,
                    type: true
                }
            });
            if (recentEvents.length > 0) {
                logger.info('   Últimos 5 eventos:');
                recentEvents.forEach(event => {
                    logger.info(`   - ${event.session_id}: ${event.timestamp} - Tipo: ${event.type}`);
                });
            }
        } catch (error) {
            logger.info('   No se pudieron obtener eventos de estabilidad');
        }
        logger.info('');

        // 6. Verificar organizaciones
        logger.info('6. Verificando organizaciones...');
        const organizations = await prisma.organization.findMany({
            select: {
                id: true,
                name: true
            }
        });
        logger.info(`   Total de organizaciones: ${organizations.length}`);
        organizations.forEach(org => {
            logger.info(`   - ${org.id}: ${org.name}`);
        });
        logger.info('');

        // 7. Verificar vehículos
        logger.info('7. Verificando vehículos...');
        const totalVehicles = await prisma.vehicle.count();
        logger.info(`   Total de vehículos: ${totalVehicles}`);

        if (totalVehicles > 0) {
            const vehicles = await prisma.vehicle.findMany({
                take: 5,
                select: {
                    id: true,
                    name: true,
                    organizationId: true
                }
            });
            logger.info('   Primeros 5 vehículos:');
            vehicles.forEach(vehicle => {
                logger.info(`   - ${vehicle.id}: ${vehicle.name} (Org: ${vehicle.organizationId})`);
            });
        }
        logger.info('');

        // 8. Simular consulta de KPIs para el rango de fechas mostrado en el dashboard
        logger.info('8. Simulando consulta de KPIs para el rango 2025-09-29 a 2025-10-08...');
        const dateFrom = new Date('2025-09-29T00:00:00.000Z');
        const dateTo = new Date('2025-10-08T23:59:59.999Z');
        
        logger.info(`   Rango: ${dateFrom.toISOString()} a ${dateTo.toISOString()}`);

        // Buscar sesiones en ese rango
        const sessionsInRange = await prisma.session.findMany({
            where: {
                startTime: {
                    gte: dateFrom,
                    lte: dateTo
                }
            },
            select: {
                id: true,
                startTime: true,
                endTime: true,
                vehicleId: true,
                organizationId: true
            }
        });
        logger.info(`   Sesiones en rango: ${sessionsInRange.length}`);

        if (sessionsInRange.length > 0) {
            const sessionIds = sessionsInRange.map(s => s.id);
            
            // Verificar GPS en rango
            const gpsInRange = await prisma.gpsMeasurement.count({
                where: {
                    sessionId: { in: sessionIds },
                    timestamp: { gte: dateFrom, lte: dateTo }
                }
            });
            logger.info(`   Mediciones GPS en rango: ${gpsInRange}`);

            // Verificar rotativo en rango
            const rotativoInRange = await prisma.rotativoMeasurement.count({
                where: {
                    sessionId: { in: sessionIds },
                    timestamp: { gte: dateFrom, lte: dateTo }
                }
            });
            logger.info(`   Mediciones rotativo en rango: ${rotativoInRange}`);

            // Verificar eventos en rango
            const eventsInRange = await prisma.stabilityEvent.count({
                where: {
                    session_id: { in: sessionIds },
                    timestamp: { gte: dateFrom, lte: dateTo }
                }
            });
            logger.info(`   Eventos de estabilidad en rango: ${eventsInRange}`);
        }

        logger.info('\n✅ Diagnóstico completado');

    } catch (error) {
        logger.error('❌ Error durante el diagnóstico:', error);
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar diagnóstico
diagnoseKPIZeros().catch((err) => logger.error(err));
