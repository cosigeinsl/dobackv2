import { PrismaClient } from '@prisma/client';
import { geofenceService } from '../src/services/GeofenceService';

const { logger } = require('./utils/logger');
const prisma = new PrismaClient();
async function testGeofenceDetection() {
    try {
        logger.info('🧪 Probando detección de geofences...\n');

        // Obtener organización de Bomberos Madrid
        const organization = await prisma.organization.findFirst({
            where: {
                name: {
                    contains: 'Bomberos',
                    mode: 'insensitive'
                }
            }
        });

        if (!organization) {
            logger.info('❌ No se encontró la organización de Bomberos Madrid');
            return;
        }

        logger.info(`✅ Organización: ${organization.name}`);
        logger.info(`   ID: ${organization.id}\n`);

        // Obtener todas las geofences
        const geofences = await prisma.geofence.findMany({
            where: { organizationId: organization.id }
        });

        logger.info(`📍 Geofences configuradas: ${geofences.length}\n`);

        // Puntos de prueba en Madrid
        const testPoints = [
            {
                name: 'Puerta del Sol (dentro Parque Central)',
                vehicleId: 'DOBACK001',
                latitude: 40.4168,
                longitude: -3.7038,
                speed: 15,
                heading: 90
            },
            {
                name: 'Gran Vía (dentro Zona de Alto Riesgo)',
                vehicleId: 'DOBACK002',
                latitude: 40.4195,
                longitude: -3.7100,
                speed: 25,
                heading: 180
            },
            {
                name: 'Fuera de todas las zonas',
                vehicleId: 'DOBACK003',
                latitude: 40.5000,
                longitude: -3.8000,
                speed: 40,
                heading: 270
            },
            {
                name: 'Hospital La Paz (dentro zona prioritaria)',
                vehicleId: 'DOBACK004',
                latitude: 40.4789,
                longitude: -3.7112,
                speed: 30,
                heading: 45
            }
        ];

        logger.info('🚗 Simulando movimientos de vehículos...\n');

        for (const point of testPoints) {
            logger.info(`📍 Procesando: ${point.name}`);
            logger.info(`   Vehículo: ${point.vehicleId}`);
            logger.info(`   Coordenadas: ${point.latitude}, ${point.longitude}`);

            await geofenceService.processGPSPoints(
                point.vehicleId,
                organization.id,
                [{
                    latitude: point.latitude,
                    longitude: point.longitude,
                    timestamp: new Date().toISOString(),
                    speed: point.speed,
                    heading: point.heading
                }]
            );

            logger.info('   ✅ Procesado\n');
        }

        // Verificar eventos generados
        const events = await prisma.geofenceEvent.findMany({
            where: { organizationId: organization.id },
            include: {
                geofence: {
                    select: {
                        name: true,
                        type: true
                    }
                }
            },
            orderBy: { timestamp: 'desc' },
            take: 20
        });

        logger.info(`\n🎯 Eventos detectados: ${events.length}\n`);

        if (events.length > 0) {
            logger.info('📋 Últimos eventos:');
            for (const event of events) {
                logger.info(`   ${event.type === 'ENTER' ? '🟢 ENTRADA' : '🔴 SALIDA'} - ${event.geofence.name}`);
                logger.info(`      Vehículo: ${event.vehicleId}`);
                logger.info(`      Timestamp: ${event.timestamp}`);
                logger.info(`      Velocidad: ${event.speed || 'N/A'} km/h\n`);
            }
        } else {
            logger.info('⚠️  No se detectaron eventos. Verifica que las coordenadas estén dentro de las geofences.');
        }

        logger.info('\n✨ Prueba completada');

    } catch (error) {
        logger.error('❌ Error en prueba:', error);
    } finally {
        await prisma.$disconnect();
    }
}

testGeofenceDetection();

