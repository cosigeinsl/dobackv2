/**
 * Script de migración usando Prisma ORM para evitar problemas de tipos SQL
 */

const { PrismaClient } = require('@prisma/client');
const { logger } = require('./scripts/utils/logger');
const prisma = new PrismaClient();
const KEY_TYPE_NAMES = {
    0: 'TALLER',
    1: 'PARQUE',
    2: 'EMERGENCIA',
    3: 'INCENDIO',
    5: 'REGRESO'
};

async function convertSegmentsToOperationalKeys(sessionId) {
    logger.info(`  🔄 Procesando sesión ${sessionId.substring(0, 8)}...`);

    // Verificar si ya existen OperationalKeys para esta sesión
    const existingCount = await prisma.operationalKey.count({
        where: { sessionId }
    });

    if (existingCount > 0) {
        logger.info(`  ⏭️  Ya existen ${existingCount} claves, saltando...`);
        return existingCount;
    }

    // Obtener segmentos de la sesión usando queryRaw (tabla no tiene modelo Prisma)
    const segments = await prisma.$queryRaw`
        SELECT id, clave, "startTime", "endTime", "durationSeconds"
        FROM operational_state_segments
        WHERE "sessionId"::text = ${sessionId}
        ORDER BY "startTime" ASC
    `;

    if (segments.length === 0) {
        return 0;
    }

    // Obtener datos GPS de la sesión
    const gpsData = await prisma.gpsMeasurement.findMany({
        where: { sessionId },
        select: {
            timestamp: true,
            latitude: true,
            longitude: true
        },
        orderBy: { timestamp: 'asc' }
    });

    // Crear OperationalKeys usando Prisma ORM
    let created = 0;
    for (const segment of segments) {
        // Buscar GPS más cercano al inicio y fin
        let startGps = null;
        let endGps = null;
        
        if (gpsData.length > 0) {
            let minDiffStart = Infinity;
            let minDiffEnd = Infinity;
            
            for (const gps of gpsData) {
                const diffStart = Math.abs(gps.timestamp.getTime() - segment.startTime.getTime());
                const diffEnd = Math.abs(gps.timestamp.getTime() - segment.endTime.getTime());
                
                if (diffStart < minDiffStart && diffStart < 10000) {
                    minDiffStart = diffStart;
                    startGps = gps;
                }
                
                if (diffEnd < minDiffEnd && diffEnd < 10000) {
                    minDiffEnd = diffEnd;
                    endGps = gps;
                }
            }
        }

        // Obtener estado del rotativo
        const rotativoMeasurement = await prisma.rotativoMeasurement.findFirst({
            where: {
                sessionId,
                timestamp: {
                    gte: segment.startTime,
                    lte: segment.endTime
                }
            },
            select: { state: true },
            orderBy: { timestamp: 'asc' }
        });

        const rotativoState = rotativoMeasurement ? 
            (rotativoMeasurement.state === '1' || rotativoMeasurement.state === '2') : false;

        const keyTypeName = KEY_TYPE_NAMES[segment.clave] || `CLAVE_${segment.clave}`;
        const duration = segment.durationSeconds || Math.floor((segment.endTime.getTime() - segment.startTime.getTime()) / 1000);

        // Crear usando Prisma ORM
        await prisma.operationalKey.create({
            data: {
                sessionId,
                keyType: segment.clave,
                keyTypeName,
                startTime: segment.startTime,
                endTime: segment.endTime,
                duration,
                startLat: startGps?.latitude || null,
                startLon: startGps?.longitude || null,
                endLat: endGps?.latitude || null,
                endLon: endGps?.longitude || null,
                rotativoState,
                geofenceId: null,
                geofenceName: null,
                details: {
                    segmentId: segment.id,
                    hasGPS: !!startGps
                }
            }
        });

        created++;
    }

    logger.info(`  ✅ ${created} claves creadas`);
    return created;
}

async function main() {
    logger.info('🔑 Iniciando migración de OperationalKeys (usando Prisma ORM)...\n');

    try {
        await prisma.$connect();
        logger.info('✅ Conexión a base de datos establecida\n');

        // Obtener sesiones pendientes
        const sessionsWithSegments = await prisma.$queryRaw`
            SELECT DISTINCT "sessionId", COUNT(*) as "segmentCount"
            FROM operational_state_segments
            WHERE "sessionId" NOT IN (
                SELECT DISTINCT "sessionId" FROM "OperationalKey"
            )
            GROUP BY "sessionId"
            ORDER BY "sessionId"
        `;

        if (sessionsWithSegments.length === 0) {
            logger.info('✅ No hay sesiones pendientes de convertir\n');
            return;
        }

        logger.info(`📊 Encontradas ${sessionsWithSegments.length} sesiones con segmentos\n`);

        let totalKeysCreated = 0;
        let sessionsProcessed = 0;
        let sessionsFailed = 0;
        let errors = [];

        for (const session of sessionsWithSegments) {
            try {
                const keysCreated = await convertSegmentsToOperationalKeys(session.sessionId);
                totalKeysCreated += keysCreated;
                sessionsProcessed++;
            } catch (error) {
                sessionsFailed++;
                if (sessionsFailed <= 3) {
                    // Guardar los primeros 3 errores
                    errors.push({
                        sessionId: session.sessionId.substring(0, 8),
                        error: error.message
                    });
                }
            }
        }

        logger.info('\n╔═══════════════════════════════════════════════════════════════╗');
        logger.info('║           RESUMEN DE MIGRACIÓN DE OPERATIONAL KEYS           ║');
        logger.info('╠═══════════════════════════════════════════════════════════════╣');
        logger.info(`║  Sesiones encontradas:     ${String(sessionsWithSegments.length).padStart(4)} sesiones             ║`);
        logger.info(`║  Sesiones procesadas:      ${String(sessionsProcessed).padStart(4)} sesiones             ║`);
        logger.info(`║  Sesiones fallidas:        ${String(sessionsFailed).padStart(4)} sesiones             ║`);
        logger.info(`║  Total claves creadas:     ${String(totalKeysCreated).padStart(4)} claves              ║`);
        logger.info('╚═══════════════════════════════════════════════════════════════╝\n');

        if (errors.length > 0) {
            logger.info('\n❌ Primeros errores encontrados:');
            errors.forEach((e, i) => {
                logger.info(`   ${i + 1}. Sesión ${e.sessionId}: ${e.error}`);
            });
            logger.info('');
        }

        logger.info('✅ Migración completada\n');

    } catch (error) {
        logger.error('\n❌ ERROR FATAL:', error.message);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

main()
    .then(() => {
        logger.info('🎉 Script finalizado');
        process.exit(0);
    })
    .catch((error) => {
        logger.error('💥 Error fatal');
        process.exit(1);
    });





















