/**
 * 🧪 CREAR EVENTOS DE PRUEBA - GEOCERCAS
 * 
 * Crea eventos de ejemplo para verificar que la visualización funciona
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';

async function crearEventosPrueba() {
    logger.info('\n🧪 CREANDO EVENTOS DE PRUEBA');
    logger.info('='.repeat(80));

    try {
        // 1. Obtener geocercas activas
        const geofences = await prisma.geofence.findMany({
            where: { enabled: true }
        });

        if (geofences.length === 0) {
            logger.warn('❌ No hay geocercas activas');
            return;
        }

        logger.info(`✅ Geocercas encontradas: ${geofences.length}`);

        // 2. Obtener un vehículo
        const vehicle = await prisma.vehicle.findFirst({
            where: { licensePlate: { contains: 'DOBACK' } }
        });

        if (!vehicle) {
            logger.warn('❌ No se encontró vehículo');
            return;
        }

        logger.info(`✅ Vehículo: ${vehicle.licensePlate}`);

        // 3. Crear eventos de prueba para cada geocerca
        let count = 0;
        const now = new Date();

        for (const geofence of geofences) {
            const center = geofence.geometryCenter as { coordinates: [number, number] };
            if (!center) continue;

            const lat = center.coordinates[1];
            const lon = center.coordinates[0];

            logger.info(`📍 Creando eventos para: ${geofence.name}`);

            // Evento ENTER (hace 2 horas)
            const enterTime = new Date(now.getTime() - 2 * 60 * 60 * 1000);
            await prisma.$executeRaw`
                INSERT INTO "GeofenceEvent" (
                    id, "geofenceId", "vehicleId", "organizationId",
                    type, timestamp, latitude, longitude, status, "updatedAt"
                ) VALUES (
                    (gen_random_uuid())::text,
                    ${geofence.id},
                    ${vehicle.id},
                    ${vehicle.organizationId},
                    'ENTER'::"GeofenceEventType",
                    ${enterTime},
                    ${lat},
                    ${lon},
                    'ACTIVE'::"GeofenceEventStatus",
                    NOW()
                )
            `;
            logger.info(`   ✅ ENTER @ ${enterTime.toISOString()}`);
            count++;

            // Evento EXIT (hace 1 hora)
            const exitTime = new Date(now.getTime() - 1 * 60 * 60 * 1000);
            await prisma.$executeRaw`
                INSERT INTO "GeofenceEvent" (
                    id, "geofenceId", "vehicleId", "organizationId",
                    type, timestamp, latitude, longitude, status, "updatedAt"
                ) VALUES (
                    (gen_random_uuid())::text,
                    ${geofence.id},
                    ${vehicle.id},
                    ${vehicle.organizationId},
                    'EXIT'::"GeofenceEventType",
                    ${exitTime},
                    ${lat},
                    ${lon},
                    'ACTIVE'::"GeofenceEventStatus",
                    NOW()
                )
            `;
            logger.info(`   ✅ EXIT @ ${exitTime.toISOString()}`);
            count++;
        }

        logger.info(`✅ EVENTOS CREADOS: ${count}`);
        logger.info('🎉 Ahora ve a "Geofences" → "Eventos de Geocercas" para verlos!');

        // Verificar
        const totalEvents = await prisma.geofenceEvent.count();
        logger.info(`📊 Total eventos en BD: ${totalEvents}`);

    } catch (error) {
        logger.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
        process.exit(0);
    }
}

crearEventosPrueba();




















