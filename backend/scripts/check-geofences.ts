import { PrismaClient } from '@prisma/client';
import { logger } from '../src/utils/logger';

const prisma = new PrismaClient();

async function checkGeofences() {
    try {
        logger.info('🔍 Verificando geofences en la base de datos...\n');

        // Contar total de geofences
        const totalGeofences = await prisma.geofence.count();
        logger.info(`📊 Total de geofences: ${totalGeofences}`);

        // Contar geofences activas
        const activeGeofences = await prisma.geofence.count({
            where: { enabled: true }
        });
        logger.info(`✅ Geofences activas: ${activeGeofences}`);

        // Contar geofences por organización
        const geofencesByOrg = await prisma.geofence.groupBy({
            by: ['organizationId'],
            _count: {
                id: true
            }
        });

        logger.info('\n📋 Geofences por organización:');
        for (const org of geofencesByOrg) {
            const orgData = await prisma.organization.findUnique({
                where: { id: org.organizationId },
                select: { name: true }
            });
            logger.info(`   - ${orgData?.name || org.organizationId}: ${org._count.id} geofences`);
        }

        // Mostrar algunas geofences de ejemplo
        const sampleGeofences = await prisma.geofence.findMany({
            take: 5,
            orderBy: { createdAt: 'desc' },
            select: {
                id: true,
                name: true,
                type: true,
                enabled: true,
                live: true,
                organizationId: true,
                createdAt: true
            }
        });

        logger.info('\n📍 Últimas geofences creadas:');
        for (const gf of sampleGeofences) {
            logger.info(`   - ${gf.name} (${gf.type}) - ${gf.enabled ? '✅' : '❌'} ${gf.live ? '🔴 LIVE' : ''}`);
        }

        // Verificar eventos de geofences
        const totalEvents = await prisma.geofenceEvent.count();
        logger.info(`\n🎯 Total de eventos de geofences: ${totalEvents}`);

        if (totalGeofences === 0) {
            logger.warn('\n⚠️  No hay geofences en la base de datos.');
            logger.info('💡 Ejecuta el endpoint POST /api/geofences/create-real-data para crear datos de prueba.');
        }

    } catch (error) {
        logger.error('❌ Error verificando geofences:', error);
    } finally {
        await prisma.$disconnect();
    }
}

checkGeofences();

