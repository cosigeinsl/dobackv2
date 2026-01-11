/**
 * 🔄 REGENERAR DATOS DE SESIONES
 * 
 * Regenera eventos, segmentos y violaciones para todas las sesiones de una organización.
 * Útil después de cambios en la lógica de procesamiento.
 * 
 * USO:
 * npx tsx src/scripts/regenerar-datos-sesiones.ts [organizationId] [--force] [--only-events] [--only-segments] [--only-violations]
 */

import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';

const logger = createLogger('RegenerarDatosSesiones');

interface Options {
    force: boolean;
    onlyEvents: boolean;
    onlySegments: boolean;
    onlyViolations: boolean;
}

async function regenerarDatosSesiones(organizationId: string, options: Options): Promise<void> {
    console.log('\n🔄 REGENERACIÓN DE DATOS DE SESIONES');
    console.log('='.repeat(80));
    console.log(`Organización: ${organizationId}`);
    console.log(`Opciones:`, options);
    console.log('-'.repeat(80));

    try {
        // 1. Obtener todas las sesiones
        const sessions = await prisma.session.findMany({
            where: { organizationId },
            select: { id: true, vehicleId: true, startTime: true },
            orderBy: { startTime: 'desc' }
        });

        console.log(`\n📊 Sesiones encontradas: ${sessions.length}`);

        if (sessions.length === 0) {
            console.log('❌ No hay sesiones para procesar');
            return;
        }

        let eventosRegenerados = 0;
        let segmentosRegenerados = 0;
        let violacionesRegeneradas = 0;
        let errores = 0;

        // 2. Procesar cada sesión
        for (let i = 0; i < sessions.length; i++) {
            const session = sessions[i];
            const progress = `[${i + 1}/${sessions.length}]`;

            try {
                // 2.1. Regenerar eventos
                if (!options.onlySegments && !options.onlyViolations) {
                    try {
                        const { generateStabilityEventsForSession } = await import('../services/eventDetector');
                        const eventos = await generateStabilityEventsForSession(session.id, { force: options.force });
                        eventosRegenerados += eventos.length;
                        console.log(`${progress} ✅ Eventos: ${eventos.length} para sesión ${session.id}`);
                    } catch (error: any) {
                        console.error(`${progress} ❌ Error generando eventos: ${error.message}`);
                        errores++;
                    }
                }

                // 2.2. Regenerar segmentos
                if (!options.onlyEvents && !options.onlyViolations) {
                    try {
                        // Eliminar segmentos existentes si se fuerza
                        if (options.force) {
                            await prisma.operational_state_segments.deleteMany({
                                where: { sessionId: session.id }
                            });
                        }

                        const { generateOperationalSegments } = await import('../services/OperationalKeyCalculator');
                        const segmentos = await generateOperationalSegments(session.id);
                        segmentosRegenerados += segmentos.length;
                        console.log(`${progress} ✅ Segmentos: ${segmentos.length} para sesión ${session.id}`);
                    } catch (error: any) {
                        console.error(`${progress} ❌ Error generando segmentos: ${error.message}`);
                        errores++;
                    }
                }

                // 2.3. Regenerar violaciones
                if (!options.onlyEvents && !options.onlySegments) {
                    try {
                        // Eliminar violaciones existentes si se fuerza
                        if (options.force) {
                            await prisma.speed_violations.deleteMany({
                                where: { sessionId: session.id }
                            });
                        }

                        const { detectarExcesosSesion } = await import('../services/speedAnalyzer');
                        const excesos = await detectarExcesosSesion(session.id);

                        if (excesos.length > 0) {
                            const sessionData = await prisma.session.findUnique({
                                where: { id: session.id },
                                select: { vehicleId: true, organizationId: true }
                            });

                            if (sessionData) {
                                // Filtrar violaciones dentro de geocercas
                                const speedViolationsData: any[] = [];
                                for (const exceso of excesos) {
                                    const geocercaResult = await prisma.$queryRaw<Array<{ count: bigint }>>`
                                        SELECT COUNT(*)::bigint as count
                                        FROM "Geofence"
                                        WHERE "organizationId" = ${sessionData.organizationId}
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
                                    `.catch(() => [{ count: BigInt(0) }]);

                                    const count = geocercaResult[0]?.count ? Number(geocercaResult[0].count) : 0;
                                    if (count > 0) continue; // Descartar si está en geocerca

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
                                        vehicleId: sessionData.vehicleId,
                                        organizationId: sessionData.organizationId,
                                        confidence: 'calculated',
                                        source: 'speedAnalyzer'
                                    });
                                }

                                if (speedViolationsData.length > 0) {
                                    await prisma.speed_violations.createMany({
                                        data: speedViolationsData,
                                        skipDuplicates: true
                                    });
                                    violacionesRegeneradas += speedViolationsData.length;
                                    console.log(`${progress} ✅ Violaciones: ${speedViolationsData.length} para sesión ${session.id}`);
                                }
                            }
                        }
                    } catch (error: any) {
                        console.error(`${progress} ❌ Error generando violaciones: ${error.message}`);
                        errores++;
                    }
                }

            } catch (error: any) {
                console.error(`${progress} ❌ Error procesando sesión ${session.id}: ${error.message}`);
                errores++;
            }

            // Mostrar progreso cada 10 sesiones
            if ((i + 1) % 10 === 0) {
                console.log(`\n📊 Progreso: ${i + 1}/${sessions.length} sesiones procesadas`);
            }
        }

        // 3. Resumen
        console.log('\n' + '='.repeat(80));
        console.log('📊 RESUMEN:');
        console.log(`   Eventos regenerados: ${eventosRegenerados.toLocaleString()}`);
        console.log(`   Segmentos regenerados: ${segmentosRegenerados.toLocaleString()}`);
        console.log(`   Violaciones regeneradas: ${violacionesRegeneradas.toLocaleString()}`);
        console.log(`   Errores: ${errores}`);
        console.log('='.repeat(80));

    } catch (error: any) {
        console.error('❌ Error en regeneración:', error);
        logger.error('Error regenerando datos', { error, organizationId });
        throw error;
    }
}

// Parsear argumentos
const organizationId = process.argv[2];
const options: Options = {
    force: process.argv.includes('--force'),
    onlyEvents: process.argv.includes('--only-events'),
    onlySegments: process.argv.includes('--only-segments'),
    onlyViolations: process.argv.includes('--only-violations')
};

if (!organizationId) {
    console.error('❌ Error: Se requiere organizationId');
    console.log('\nUso:');
    console.log('  npx tsx src/scripts/regenerar-datos-sesiones.ts <organizationId> [opciones]');
    console.log('\nOpciones:');
    console.log('  --force              Forzar regeneración (elimina datos existentes)');
    console.log('  --only-events        Solo regenerar eventos');
    console.log('  --only-segments      Solo regenerar segmentos');
    console.log('  --only-violations    Solo regenerar violaciones');
    process.exit(1);
}

regenerarDatosSesiones(organizationId, options)
    .then(() => {
        console.log('\n✅ Regeneración completada');
        process.exit(0);
    })
    .catch((error) => {
        console.error('❌ Error:', error);
        process.exit(1);
    });


