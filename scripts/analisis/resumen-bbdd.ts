/**
 * 📊 RESUMEN COMPLETO DE BASE DE DATOS
 * 
 * Muestra un resumen general del estado de la base de datos
 */

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function resumenBBDD() {
    console.log('\n📊 RESUMEN DE BASE DE DATOS');
    console.log('═══════════════════════════════════════════════════════════════\n');

    try {
        // 1. Geocercas
        const totalGeofences = await prisma.geofence.count();
        const geofencesHabilitadas = await prisma.geofence.count({ where: { enabled: true } });
        const geofencesPolygon = await prisma.geofence.count({ where: { type: 'POLYGON', enabled: true } });
        const geofencesCircle = await prisma.geofence.count({ where: { type: 'CIRCLE', enabled: true } });
        
        console.log('🗺️  GEOCERCAS:');
        console.log(`   Total: ${totalGeofences}`);
        console.log(`   Habilitadas: ${geofencesHabilitadas}`);
        console.log(`   POLYGON: ${geofencesPolygon}`);
        console.log(`   CIRCLE: ${geofencesCircle}`);

        // Verificar geometry_postgis
        const geofencesConPostgis = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*)::bigint as count
            FROM "Geofence"
            WHERE enabled = true AND geometry_postgis IS NOT NULL
        `;
        console.log(`   Con geometry_postgis: ${geofencesConPostgis[0]?.count || 0}`);

        // 2. Sesiones
        const totalSessions = await prisma.session.count();
        const sessionsRecientes = await prisma.session.count({
            where: {
                startTime: {
                    gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) // Últimos 7 días
                }
            }
        });
        console.log(`\n📦 SESIONES:`);
        console.log(`   Total: ${totalSessions}`);
        console.log(`   Últimos 7 días: ${sessionsRecientes}`);

        // 3. Violaciones de velocidad
        const totalViolations = await prisma.speed_violations.count();
        const violationsRecientes = await prisma.speed_violations.count({
            where: {
                timestamp: {
                    gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
                }
            }
        });
        console.log(`\n🚗 VIOLACIONES DE VELOCIDAD:`);
        console.log(`   Total: ${totalViolations}`);
        console.log(`   Últimos 7 días: ${violationsRecientes}`);

        // 4. Eventos de geocerca
        const totalGeofenceEvents = await prisma.geofenceEvent.count();
        console.log(`\n🎯 EVENTOS DE GEOCERCA:`);
        console.log(`   Total: ${totalGeofenceEvents}`);

        // 5. Verificar problemas conocidos
        console.log(`\n🔍 VERIFICACIONES:`);
        
        // Geocercas sin geometry_postgis pero con geometry JSON
        const geofencesSinPostgis = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*)::bigint as count
            FROM "Geofence"
            WHERE enabled = true 
              AND type = 'POLYGON'
              AND geometry_postgis IS NULL
              AND geometry IS NOT NULL
        `;
        console.log(`   Geocercas POLYGON sin geometry_postgis: ${geofencesSinPostgis[0]?.count || 0}`);

        // Geocercas con geometry JSON potencialmente problemático
        const geofencesConGeometry = await prisma.geofence.findMany({
            where: {
                enabled: true,
                type: 'POLYGON'
            },
            select: {
                id: true,
                name: true,
                geometry: true
            },
            take: 5
        });

        if (geofencesConGeometry.length > 0) {
            console.log(`\n   Muestra de geometry JSON (primeras 5):`);
            geofencesConGeometry.forEach((gf, idx) => {
                const geom = typeof gf.geometry === 'string' 
                    ? JSON.parse(gf.geometry as string) 
                    : gf.geometry;
                console.log(`     ${idx + 1}. ${gf.name}: tipo=${geom?.type}, coords=${geom?.coordinates?.length || 0} anillos`);
            });
        }

        // 6. Verificar si hay valores problemáticos en violaciones
        const violationsConCoordenadasInvalidas = await prisma.$queryRaw<Array<{ count: bigint }>>`
            SELECT COUNT(*)::bigint as count
            FROM speed_violations
            WHERE lat IS NULL 
               OR lon IS NULL
               OR lat < -90 OR lat > 90
               OR lon < -180 OR lon > 180
               OR lat::text = 'NaN'
               OR lon::text = 'NaN'
        `;
        console.log(`\n   Violaciones con coordenadas inválidas: ${violationsConCoordenadasInvalidas[0]?.count || 0}`);

        console.log('\n═══════════════════════════════════════════════════════════════\n');
        console.log('✅ Revisión completada\n');

    } catch (error: any) {
        console.error('❌ Error:', error);
    } finally {
        await prisma.$disconnect();
    }
}

resumenBBDD()
    .then(() => process.exit(0))
    .catch((error) => {
        console.error('❌ Error fatal:', error);
        process.exit(1);
    });
