/**
 * 🧪 SCRIPT DE TESTING - SISTEMA DE GEOCERCAS
 * 
 * Verifica el estado completo del sistema de geocercas
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

async function testGeofences() {
    logger.info('\n🧪 TESTING COMPLETO - SISTEMA DE GEOCERCAS');
    logger.info('='.repeat(60));

    try {
        // 1. Geocercas existentes
        logger.info('\n📍 1. GEOCERCAS EXISTENTES:');
        logger.info('-'.repeat(60));

        const geofences = await prisma.geofence.findMany({
            orderBy: { createdAt: 'desc' }
        });

        if (geofences.length === 0) {
            logger.info('⚠️  No hay geocercas configuradas');
        } else {
            for (const g of geofences) {
                const eventCount = await prisma.geofenceEvent.count({
                    where: { geofenceId: g.id }
                });

                logger.info(`\n${geofences.indexOf(g) + 1}. ${g.name}`);
                logger.info(`   Tipo: ${g.type} | Activa: ${g.enabled ? '✅' : '❌'} | Eventos: ${eventCount}`);
                logger.info(`   ID: ${g.id}`);
                if (g.geometryCenter) {
                    const center = g.geometryCenter as { coordinates: [number, number] };
                    logger.info(`   Centro: [${center.coordinates[1]}, ${center.coordinates[0]}]`);
                }
                if (g.geometryRadius) {
                    logger.info(`   Radio: ${g.geometryRadius}m`);
                }
            }
            logger.info(`\n✅ Total: ${geofences.length} geocercas (${geofences.filter(g => g.enabled).length} activas)`);
        }

        // 2. Eventos de geocercas
        logger.info('\n\n📊 2. EVENTOS DE GEOCERCAS:');
        logger.info('-'.repeat(60));

        const events = await prisma.geofenceEvent.findMany({
            orderBy: { timestamp: 'desc' },
            take: 10
        });

        if (events.length === 0) {
            logger.info('⚠️  No hay eventos de geocercas registrados');
        } else {
            for (const e of events) {
                const geofence = await prisma.geofence.findUnique({
                    where: { id: e.geofenceId },
                    select: { name: true }
                });
                const vehicle = await prisma.vehicle.findUnique({
                    where: { id: e.vehicleId },
                    select: { licensePlate: true }
                });

                logger.info(`\n${events.indexOf(e) + 1}. ${e.type} - ${geofence?.name || 'N/A'}`);
                logger.info(`   Vehículo: ${vehicle?.licensePlate || 'N/A'}`);
                logger.info(`   Timestamp: ${e.timestamp.toISOString()}`);
                logger.info(`   Coords: [${e.latitude}, ${e.longitude}]`);
                if (e.speed) logger.info(`   Velocidad: ${e.speed} km/h`);
            }
            logger.info(`\n✅ Mostrando últimos ${events.length} eventos`);
        }

        // 3. Estadísticas por geocerca
        logger.info('\n\n📈 3. ESTADÍSTICAS POR GEOCERCA:');
        logger.info('-'.repeat(60));

        const stats = await prisma.geofence.findMany();

        for (const g of stats) {
            const allEvents = await prisma.geofenceEvent.findMany({
                where: { geofenceId: g.id },
                select: { type: true, timestamp: true }
            });

            const enters = allEvents.filter(e => e.type === 'ENTER').length;
            const exits = allEvents.filter(e => e.type === 'EXIT').length;
            const lastEvent = allEvents.length > 0
                ? new Date(Math.max(...allEvents.map(e => e.timestamp.getTime())))
                : null;

            logger.info(`\n${g.enabled ? '✅' : '❌'} ${g.name}`);
            logger.info(`   Total eventos: ${allEvents.length}`);
            logger.info(`   Entradas: ${enters} | Salidas: ${exits}`);
            if (lastEvent) {
                logger.info(`   Último evento: ${lastEvent.toISOString()}`);
            }
        }

        // 4. Sesiones recientes con GPS
        logger.info('\n\n🚗 4. SESIONES RECIENTES CON GPS:');
        logger.info('-'.repeat(60));

        const sessions = await prisma.session.findMany({
            where: {
                startTime: {
                    gte: new Date('2025-09-01')
                }
            },
            orderBy: { startTime: 'desc' },
            take: 5
        });

        if (sessions.length === 0) {
            logger.info('⚠️  No hay sesiones con GPS desde sept 2025');
        } else {
            for (const s of sessions) {
                const vehicle = await prisma.vehicle.findUnique({
                    where: { id: s.vehicleId },
                    select: { licensePlate: true }
                });
                const gpsCount = await prisma.gpsMeasurement.count({
                    where: { sessionId: s.id }
                });

                logger.info(`\n${sessions.indexOf(s) + 1}. ${vehicle?.licensePlate || 'N/A'} - Sesión ${s.sessionNumber}`);
                logger.info(`   ID: ${s.id}`);
                logger.info(`   Inicio: ${s.startTime.toISOString()}`);
                logger.info(`   Puntos GPS: ${gpsCount}`);
            }
        }

        // 5. Resumen general
        logger.info('\n\n📊 5. RESUMEN GENERAL:');
        logger.info('-'.repeat(60));

        const totalGeofences = await prisma.geofence.count();
        const activeGeofences = await prisma.geofence.count({ where: { enabled: true } });
        const totalEvents = await prisma.geofenceEvent.count();
        const eventsLast24h = await prisma.geofenceEvent.count({
            where: {
                timestamp: {
                    gte: new Date(Date.now() - 24 * 60 * 60 * 1000)
                }
            }
        });
        const allSessions = await prisma.session.findMany({
            where: {
                startTime: {
                    gte: new Date('2025-09-01')
                }
            },
            select: { id: true }
        });

        let sessionsWithGPS = 0;
        for (const s of allSessions) {
            const gpsCount = await prisma.gpsMeasurement.count({
                where: { sessionId: s.id }
            });
            if (gpsCount > 0) sessionsWithGPS++;
        }

        logger.info(`\n✅ Geocercas totales: ${totalGeofences}`);
        logger.info(`✅ Geocercas activas: ${activeGeofences}`);
        logger.info(`✅ Eventos totales: ${totalEvents}`);
        logger.info(`✅ Eventos últimas 24h: ${eventsLast24h}`);
        logger.info(`✅ Sesiones con GPS (desde sept): ${sessionsWithGPS}`);

        // 6. Verificar geometrías PostGIS
        logger.info('\n\n🗺️  6. VERIFICACIÓN GEOMETRÍAS POSTGIS:');
        logger.info('-'.repeat(60));

        const geofencesWithPostGIS = await prisma.$queryRaw<Array<{
            name: string;
            type: string;
            has_postgis: boolean;
        }>>`
            SELECT 
                name,
                type,
                CASE WHEN geometry_postgis IS NOT NULL THEN true ELSE false END as has_postgis
            FROM "Geofence"
            WHERE enabled = true
        `;

        geofencesWithPostGIS.forEach(g => {
            logger.info(`${g.has_postgis ? '✅' : '❌'} ${g.name} (${g.type})`);
        });

        logger.info('\n\n✅ TESTING COMPLETADO');
        logger.info('='.repeat(60));

    } catch (error) {
        logger.error('Error en testing:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar
testGeofences()
    .then(() => process.exit(0))
    .catch((error) => {
        logger.error('❌ Error:', error);
        process.exit(1);
    });

