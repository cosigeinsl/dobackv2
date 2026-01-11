/**
 * 🔄 SCRIPT DE REGENERACIÓN DE VIOLACIONES DE VELOCIDAD
 * 
 * Regenera violaciones de velocidad para todas las sesiones existentes
 * o para una organización específica.
 * 
 * Uso:
 *   npx tsx src/scripts/regenerar-violaciones-velocidad.ts [organizationId]
 * 
 * Si no se proporciona organizationId, regenera para todas las organizaciones.
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { detectarExcesosSesion } from '../services/speedAnalyzer';

async function regenerarViolacionesVelocidad(organizationId?: string) {
    logger.info('🔄 Iniciando regeneración de violaciones de velocidad...');

    try {
        // 1. Obtener sesiones a procesar
        const whereClause: any = {};
        if (organizationId) {
            whereClause.organizationId = organizationId;
            logger.info(`📋 Filtrando por organización: ${organizationId}`);
        }

        const sessions = await prisma.session.findMany({
            where: whereClause,
            select: {
                id: true,
                vehicleId: true,
                organizationId: true,
                startTime: true
            },
            orderBy: { startTime: 'desc' }
        });

        logger.info(`📊 Encontradas ${sessions.length} sesiones para procesar`);

        if (sessions.length === 0) {
            logger.warn('⚠️ No se encontraron sesiones para procesar');
            return;
        }

        // 2. Estadísticas
        let totalViolations = 0;
        let totalDescartadas = 0;
        let sesionesProcesadas = 0;
        let sesionesConViolaciones = 0;
        let sesionesSinViolaciones = 0;
        let errores = 0;
        const erroresDetalle: string[] = [];

        // 3. Procesar cada sesión
        for (let i = 0; i < sessions.length; i++) {
            const session = sessions[i];
            const progress = `[${i + 1}/${sessions.length}]`;

            try {
                logger.info(`${progress} Procesando sesión ${session.id}...`);

                // Detectar excesos de velocidad
                const excesos = await detectarExcesosSesion(session.id);

                if (excesos.length > 0) {
                    // Filtrar violaciones dentro de geocercas (parques o talleres)
                    const speedViolationsData: any[] = [];
                    let descartadasPorGeocerca = 0;

                    for (const exceso of excesos) {
                        // Verificar si está dentro de una geocerca
                        const geocercaResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
                            SELECT COUNT(*)::bigint as count
                            FROM "Geofence"
                            WHERE "organizationId" = ${session.organizationId}
                              AND enabled = true
                              AND (
                                (type = 'CIRCLE' AND "geometryCenter" IS NOT NULL AND "geometryRadius" IS NOT NULL
                                 AND ST_DWithin(
                                     ST_SetSRID(ST_MakePoint(${exceso.lon}, ${exceso.lat}), 4326)::geography,
                                     ST_SetSRID(ST_MakePoint((("geometryCenter"->>'lng')::text)::float, (("geometryCenter"->>'lat')::text)::float), 4326)::geography,
                                     ("geometryRadius"::float)::int
                                 ))
                                OR
                                (type = 'POLYGON' AND geometry IS NOT NULL
                                 AND ST_Within(
                                     ST_SetSRID(ST_MakePoint(${exceso.lon}, ${exceso.lat}), 4326),
                                     ST_SetSRID(ST_GeomFromGeoJSON(geometry::text), 4326)
                                 ))
                              )
                        `.catch(() => {
                            return [{ count: BigInt(0) }];
                        });

                        const count = geocercaResult[0]?.count ? Number(geocercaResult[0].count) : 0;
                        const dentro = count > 0;

                        if (dentro) {
                            descartadasPorGeocerca++;
                            continue;
                        }

                        // Convertir ExcesoVelocidad a formato de speed_violations
                        speedViolationsData.push({
                            id: `${session.id}_${exceso.timestamp.getTime()}_${exceso.lat}_${exceso.lon}`.replace(/[^a-zA-Z0-9_-]/g, '_'),
                            sessionId: session.id,
                            timestamp: exceso.timestamp,
                            lat: exceso.lat,
                            lon: exceso.lon,
                            speed: exceso.velocidad,
                            speedLimit: exceso.limite,
                            excess: exceso.exceso,
                            violationType: exceso.severidad === 'GRAVE' ? 'grave' : exceso.severidad === 'MODERADA' ? 'moderada' : 'leve',
                            roadType: exceso.tipoVia || 'unknown',
                            rotativoOn: exceso.rotativoOn || false,
                            inPark: false,
                            vehicleId: session.vehicleId,
                            organizationId: session.organizationId,
                            confidence: 'calculated',
                            source: 'speedAnalyzer'
                        });
                    }

                    if (speedViolationsData.length > 0) {
                        // Limpiar registros previos para esta sesión
                        await prisma.speed_violations.deleteMany({
                            where: { sessionId: session.id }
                        }).catch(() => {});

                        // Guardar nuevas violaciones
                        await prisma.speed_violations.createMany({
                            data: speedViolationsData,
                            skipDuplicates: true
                        });

                        totalViolations += speedViolationsData.length;
                        totalDescartadas += descartadasPorGeocerca;
                        sesionesConViolaciones++;
                        sesionesProcesadas++;

                        logger.info(`${progress} ✅ ${speedViolationsData.length} violaciones guardadas (${descartadasPorGeocerca} descartadas por geocercas)`);
                    } else {
                        sesionesSinViolaciones++;
                        sesionesProcesadas++;
                        logger.info(`${progress} ✅ Sin violaciones (${descartadasPorGeocerca} descartadas por geocercas)`);
                    }
                } else {
                    // Limpiar violaciones previas si no hay excesos
                    await prisma.speed_violations.deleteMany({
                        where: { sessionId: session.id }
                    }).catch(() => {});

                    sesionesSinViolaciones++;
                    sesionesProcesadas++;
                    logger.debug(`${progress} ℹ️ Sin excesos de velocidad`);
                }

                // Mostrar progreso cada 10 sesiones
                if ((i + 1) % 10 === 0) {
                    logger.info(`📊 Progreso: ${i + 1}/${sessions.length} sesiones (${sesionesConViolaciones} con violaciones, ${totalViolations} total)`);
                }

            } catch (error: any) {
                errores++;
                const errorMsg = `Error procesando sesión ${session.id}: ${error.message}`;
                erroresDetalle.push(errorMsg);
                logger.error(`❌ ${progress} ${errorMsg}`);
                // Continuar con la siguiente sesión
            }
        }

        // 4. Resumen final
        logger.info('✅ Regeneración de violaciones de velocidad completada');
        logger.info('📊 RESUMEN:');
        logger.info(`   - Sesiones procesadas: ${sesionesProcesadas}`);
        logger.info(`   - Sesiones con violaciones: ${sesionesConViolaciones}`);
        logger.info(`   - Sesiones sin violaciones: ${sesionesSinViolaciones}`);
        logger.info(`   - Total violaciones guardadas: ${totalViolations}`);
        logger.info(`   - Violaciones descartadas (geocercas): ${totalDescartadas}`);
        logger.info(`   - Errores: ${errores}`);

        if (erroresDetalle.length > 0) {
            logger.warn('⚠️ Errores encontrados:');
            erroresDetalle.slice(0, 10).forEach(err => logger.warn(`   - ${err}`));
            if (erroresDetalle.length > 10) {
                logger.warn(`   ... y ${erroresDetalle.length - 10} errores más`);
            }
        }

    } catch (error: any) {
        logger.error('❌ Error crítico en regeneración de violaciones:', error);
        throw error;
    } finally {
        await prisma.$disconnect();
    }
}

// Ejecutar script
const organizationId = process.argv[2];

if (organizationId && organizationId !== '--help' && organizationId !== '-h') {
    regenerarViolacionesVelocidad(organizationId)
        .then(() => {
            logger.info('✅ Script completado exitosamente');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('❌ Script falló:', error);
            process.exit(1);
        });
} else if (organizationId === '--help' || organizationId === '-h') {
    console.log(`
🔄 SCRIPT DE REGENERACIÓN DE VIOLACIONES DE VELOCIDAD

Uso:
  npx tsx src/scripts/regenerar-violaciones-velocidad.ts [organizationId]

Parámetros:
  organizationId  (opcional) ID de la organización. Si no se proporciona, 
                  regenera para todas las organizaciones.

Ejemplos:
  # Regenerar para todas las organizaciones
  npx tsx src/scripts/regenerar-violaciones-velocidad.ts

  # Regenerar para una organización específica
  npx tsx src/scripts/regenerar-violaciones-velocidad.ts a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26

Notas:
  - El script procesa todas las sesiones de la organización
  - Elimina violaciones previas y regenera desde cero
  - Filtra violaciones dentro de geocercas (parques/talleres)
  - Puede tardar varios minutos dependiendo del número de sesiones
    `);
    process.exit(0);
} else {
    regenerarViolacionesVelocidad()
        .then(() => {
            logger.info('✅ Script completado exitosamente');
            process.exit(0);
        })
        .catch((error) => {
            logger.error('❌ Script falló:', error);
            process.exit(1);
        });
}


