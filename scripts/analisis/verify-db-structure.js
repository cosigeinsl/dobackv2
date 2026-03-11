/**
 * VERIFICACIÓN DE ESTRUCTURA DE BASE DE DATOS
 * Comprueba integridad, índices y consistencia de datos
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('../utils/logger');
const prisma = new PrismaClient();

async function verifyDatabase() {
    logger.info('═══════════════════════════════════════════════════════════════');
    logger.info('🗄️  VERIFICACIÓN DE BASE DE DATOS');
    logger.info('═══════════════════════════════════════════════════════════════\n');

    try {
        // 1. Contar sesiones
        logger.info('📊 TABLA: Session\n');
        const sessionCount = await prisma.session.count();
        logger.info(`  Total sesiones: ${sessionCount}`);

        const sessionSample = await prisma.session.findMany({
            take: 3,
            select: {
                id: true,
                vehicleId: true,
                startTime: true,
                endTime: true,
                sessionNumber: true,
                organizationId: true,
                _count: {
                    select: {
                        GpsMeasurement: true,
                        StabilityMeasurement: true,
                        RotativoMeasurement: true
                    }
                }
            },
            orderBy: { startTime: 'desc' }
        });

        logger.info('\n  MUESTRA (3 sesiones más recientes):\n');
        sessionSample.forEach((s, idx) => {
            logger.info(`  ${idx + 1}. Sesión ${s.sessionNumber}`);
            logger.info(`     ID: ${s.id.substring(0, 13)}...`);
            logger.info(`     Vehículo: ${s.vehicleId.substring(0, 13)}...`);
            logger.info(`     Inicio: ${s.startTime.toISOString()}`);
            logger.info(`     Fin: ${s.endTime?.toISOString() || 'NULL'}`);
            logger.info(`     Datos: GPS=${s._count.GpsMeasurement}, Estabilidad=${s._count.StabilityMeasurement}, Rotativo=${s._count.RotativoMeasurement}`);
            logger.info('');
        });

        // 2. Verificar mediciones GPS
        logger.info('🛰️  TABLA: GpsMeasurement\n');
        const gpsCount = await prisma.gpsMeasurement.count();
        const gpsWithCoords = await prisma.gpsMeasurement.count({
            where: {
                AND: [
                    { latitude: { not: 0 } },
                    { longitude: { not: 0 } },
                    { latitude: { gte: -90, lte: 90 } },
                    { longitude: { gte: -180, lte: 180 } }
                ]
            }
        });

        logger.info(`  Total registros GPS: ${gpsCount.toLocaleString()}`);
        logger.info(`  Con coordenadas válidas: ${gpsWithCoords.toLocaleString()} (${((gpsWithCoords/gpsCount)*100).toFixed(1)}%)`);

        // Muestra de GPS
        const gpsSample = await prisma.gpsMeasurement.findMany({
            take: 3,
            where: {
                latitude: { not: 0 },
                longitude: { not: 0 }
            },
            orderBy: { timestamp: 'desc' }
        });

        logger.info('\n  MUESTRA (3 puntos GPS recientes):\n');
        gpsSample.forEach((g, idx) => {
            logger.info(`  ${idx + 1}. ${g.timestamp.toISOString()}`);
            logger.info(`     Coordenadas: [${g.latitude}, ${g.longitude}]`);
            logger.info(`     Velocidad: ${g.speed} km/h`);
            logger.info(`     Satélites: ${g.satellites}`);
            logger.info('');
        });

        // 3. Verificar eventos de estabilidad
        logger.info('⚠️  TABLA: stability_events\n');
        const eventsCount = await prisma.$queryRaw`
            SELECT COUNT(*)::int as total FROM stability_events
        `;
        const eventsBySeverity = await prisma.$queryRaw`
            SELECT severity, COUNT(*)::int as count
            FROM stability_events
            GROUP BY severity
            ORDER BY 
                CASE severity
                    WHEN 'GRAVE' THEN 1
                    WHEN 'MODERADA' THEN 2
                    WHEN 'LEVE' THEN 3
                    ELSE 4
                END
        `;

        logger.info(`  Total eventos: ${eventsCount[0].total.toLocaleString()}`);
        logger.info('\n  Por severidad:');
        eventsBySeverity.forEach(e => {
            logger.info(`    ${e.severity}: ${e.count.toLocaleString()}`);
        });

        // 4. Verificar segmentos operacionales
        logger.info('\n🔑 TABLA: operational_state_segments\n');
        const segments = await prisma.$queryRaw`
            SELECT clave, 
                   COUNT(*)::int as count,
                   SUM("durationSeconds")::int as total_seconds,
                   AVG("durationSeconds")::int as avg_seconds
            FROM operational_state_segments
            GROUP BY clave
            ORDER BY clave
        `;

        logger.info('  SEGMENTOS POR CLAVE:\n');
        segments.forEach(s => {
            const hours = (s.total_seconds / 3600).toFixed(2);
            const avgMin = (s.avg_seconds / 60).toFixed(1);
            const claveNames = ['Taller', 'En Parque', 'Emergencia', 'Siniestro', 'Retorno', 'Regreso'];
            logger.info(`    Clave ${s.clave} (${claveNames[s.clave]}): ${s.count.toLocaleString()} segmentos, ${hours}h total, ~${avgMin}min promedio`);
        });

        // 5. Verificar integridad referencial
        logger.info('\n🔗 VERIFICACIÓN DE INTEGRIDAD REFERENCIAL:\n');

        const orphanGPS = await prisma.$queryRaw`
            SELECT COUNT(*)::int as count
            FROM "GpsMeasurement" gps
            WHERE NOT EXISTS (
                SELECT 1 FROM "Session" s WHERE s.id::text = gps."sessionId"::text
            )
        `;

        const orphanStability = await prisma.$queryRaw`
            SELECT COUNT(*)::int as count
            FROM "StabilityMeasurement" sm
            WHERE NOT EXISTS (
                SELECT 1 FROM "Session" s WHERE s.id::text = sm."sessionId"::text
            )
        `;

        const orphanRotativo = await prisma.$queryRaw`
            SELECT COUNT(*)::int as count
            FROM "RotativoMeasurement" rm
            WHERE NOT EXISTS (
                SELECT 1 FROM "Session" s WHERE s.id::text = rm."sessionId"::text
            )
        `;

        const orphanSegments = await prisma.$queryRaw`
            SELECT COUNT(*)::int as count
            FROM operational_state_segments oss
            WHERE NOT EXISTS (
                SELECT 1 FROM "Session" s WHERE s.id::text = oss."sessionId"::text
            )
        `;

        logger.info(`  GPS huérfanos: ${orphanGPS[0].count} ${orphanGPS[0].count > 0 ? '❌' : '✅'}`);
        logger.info(`  Estabilidad huérfanos: ${orphanStability[0].count} ${orphanStability[0].count > 0 ? '❌' : '✅'}`);
        logger.info(`  Rotativo huérfanos: ${orphanRotativo[0].count} ${orphanRotativo[0].count > 0 ? '❌' : '✅'}`);
        logger.info(`  Segmentos huérfanos: ${orphanSegments[0].count} ${orphanSegments[0].count > 0 ? '❌' : '✅'}`);

        // 6. Verificar geocercas
        logger.info('\n🗺️  TABLA: park y zone\n');
        
        const parks = await prisma.park.count();
        const zones = await prisma.zone.count();

        logger.info(`  Parques: ${parks}`);
        logger.info(`  Zonas: ${zones}`);

        if (parks > 0) {
            const parkSample = await prisma.park.findFirst();
            logger.info('\n  MUESTRA DE PARQUE:');
            logger.info(`    Nombre: ${parkSample.name}`);
            logger.info(`    Geometry: ${JSON.stringify(parkSample.geometry).substring(0, 100)}...`);
        }

        logger.info('\n═══════════════════════════════════════════════════════════════');
        logger.info('✅ VERIFICACIÓN COMPLETADA');
        logger.info('═══════════════════════════════════════════════════════════════\n');

    } catch (error) {
        logger.error('❌ Error en verificación:', error.message);
    } finally {
        await prisma.$disconnect();
    }
}

verifyDatabase();

