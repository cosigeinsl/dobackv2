/**
 * Script simple para verificar datos en BD usando el mismo Prisma que backend-final.js
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./logger');
const prisma = new PrismaClient({
    log: ['error', 'warn']
});

async function main() {
    logger.info('\n========================================');
    logger.info('VERIFICACIÓN DE DATOS EN BASE DE DATOS');
    logger.info('========================================\n');

    try {
        // 1. Contar tablas principales
        logger.info('📊 CONTEO DE REGISTROS:\n');
        
        const sessionCount = await prisma.session.count().catch(() => 0);
        logger.info(`Sessions: ${sessionCount}`);
        
        const vehicleCount = await prisma.vehicle.count().catch(() => 0);
        logger.info(`Vehicles: ${vehicleCount}`);
        
        const rotativoCount = await prisma.rotativoMeasurement.count().catch(() => 0);
        logger.info(`RotativoMeasurement: ${rotativoCount}`);
        
        const gpsCount = await prisma.gpsMeasurement.count().catch(() => 0);
        logger.info(`GpsMeasurement: ${gpsCount}`);
        
        const eventsCount = await prisma.stability_events.count().catch(() => 0);
        logger.info(`stability_events: ${eventsCount}`);
        
        const geofenceCount = await prisma.geofence.count().catch(() => 0);
        logger.info(`Geofences: ${geofenceCount}\n`);

        // 2. Listar vehículos
        logger.info('🚒 VEHÍCULOS:\n');
        const vehicles = await prisma.vehicle.findMany({
            select: { id: true, name: true, licensePlate: true }
        });
        vehicles.forEach(v => {
            logger.info(`   • ${v.name} (${v.licensePlate}) - ${v.id}`);
        });
        logger.info();

        // 3. Listar sesiones recientes
        logger.info('📋 ÚLTIMAS 3 SESIONES:\n');
        const sessions = await prisma.session.findMany({
            take: 3,
            orderBy: { startTime: 'desc' },
            select: {
                id: true,
                vehicleId: true,
                startTime: true,
                endTime: true
            }
        });
        
        for (const s of sessions) {
            const rotCount = await prisma.rotativoMeasurement.count({ where: { sessionId: s.id } });
            const gpsCountSession = await prisma.gpsMeasurement.count({ where: { sessionId: s.id } });
            const eventsCountSession = await prisma.stability_events.count({ where: { sessionId: s.id } });
            
            logger.info(`   Sesión: ${s.id}`);
            logger.info(`   Inicio: ${s.startTime?.toISOString() || 'null'}`);
            logger.info(`   Fin: ${s.endTime?.toISOString() || 'null'}`);
            logger.info(`   Rotativo: ${rotCount} | GPS: ${gpsCountSession} | Eventos: ${eventsCountSession}\n`);
        }

        // 4. Verificar geocercas
        logger.info('🗺️  GEOCERCAS:\n');
        const geofences = await prisma.geofence.findMany({
            select: { id: true, name: true, type: true }
        });
        
        if (geofences.length === 0) {
            logger.info('   ⚠️  NO HAY GEOCERCAS CONFIGURADAS\n');
        } else {
            geofences.forEach(g => {
                logger.info(`   • ${g.name} (${g.type})`);
            });
            logger.info();
        }

        // 5. Análisis de una sesión con datos
        logger.info('🔬 ANÁLISIS DE SESIÓN CON DATOS:\n');
        const sessionWithData = await prisma.session.findFirst({
            where: {
                RotativoMeasurement: { some: {} }
            },
            include: {
                vehicle: { select: { name: true } },
                RotativoMeasurement: {
                    take: 10,
                    orderBy: { timestamp: 'asc' },
                    select: { state: true, timestamp: true }
                }
            }
        });

        if (!sessionWithData) {
            logger.info('   ⚠️  NO HAY SESIONES CON DATOS DE ROTATIVO\n');
        } else {
            logger.info(`   Sesión: ${sessionWithData.id}`);
            logger.info(`   Vehículo: ${sessionWithData.vehicle.name}`);
            logger.info(`   Primeras 10 mediciones de rotativo:`);
            sessionWithData.RotativoMeasurement.forEach(r => {
                logger.info(`      ${r.timestamp.toISOString()} - Clave ${r.state}`);
            });
            logger.info();
        }

        logger.info('========================================');
        logger.info('VERIFICACIÓN COMPLETADA');
        logger.info('========================================\n');

    } catch (error) {
        logger.error('❌ ERROR:', error.message);
        logger.error(error);
    } finally {
        await prisma.$disconnect();
    }
}

main();

