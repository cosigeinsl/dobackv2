/**
 * 🔄 REGENERAR DATOS DE SESIONES
 *
 * Regenera segmentos, eventos, geocercas, distancia y violaciones para todas las sesiones de una organización.
 * Orden alineado con UploadPostProcessor: segmentos primero (para keyType correcto en eventos).
 *
 * USO:
 * npx tsx src/scripts/regenerar-datos-sesiones.ts [organizationId] [--force] [--only-events] [--only-segments] [--only-violations]
 */

import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';
import { geofenceDetectorService } from '../services/geoprocessing/GeofenceDetectorService';

const logger = createLogger('RegenerarDatosSesiones');

function calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

interface Options {
    force: boolean;
    onlyEvents: boolean;
    onlySegments: boolean;
    onlyViolations: boolean;
    skipViolations: boolean;
    maxSessions?: number;
    fromDate?: Date;
}

async function regenerarDatosSesiones(organizationId: string, options: Options): Promise<void> {
    logger.info('\n🔄 REGENERACIÓN DE DATOS DE SESIONES');
    logger.info('='.repeat(80));
    logger.info(`Organización: ${organizationId}`);
    logger.info(`Opciones:`, options);
    logger.info('-'.repeat(80));

    try {
        // 1. Obtener sesiones (opcionalmente filtradas por fromDate)
        const sessionWhere: { organizationId: string; startTime?: { gte: Date } } = { organizationId };
        if (options.fromDate) {
            sessionWhere.startTime = { gte: options.fromDate };
            logger.info(`📅 Filtrando sesiones desde: ${options.fromDate.toISOString().split('T')[0]}`);
        }
        let sessions = await prisma.session.findMany({
            where: sessionWhere,
            select: { id: true, vehicleId: true, organizationId: true, startTime: true },
            orderBy: { startTime: 'desc' }
        });

        const totalSessions = await prisma.session.count({ where: sessionWhere });
        if (options.maxSessions != null && options.maxSessions > 0) {
            sessions = sessions.slice(0, options.maxSessions);
            logger.info(`\n📊 Limitando a ${options.maxSessions} sesiones (de ${totalSessions} total)`);
        }

        // Diagnóstico: sesiones con/sin GpsMeasurement (las violaciones dependen de GPS)
        const gpsCounts = await prisma.gpsMeasurement.groupBy({
            by: ['sessionId'],
            where: { sessionId: { in: sessions.map(s => s.id) } },
            _count: { id: true }
        });
        const sessionIdsConGps = new Set(gpsCounts.map(g => g.sessionId));
        const conGps = sessions.filter(s => sessionIdsConGps.has(s.id)).length;
        const sinGps = sessions.length - conGps;
        logger.info(`\n📊 Sesiones encontradas: ${sessions.length} (${conGps} con GPS, ${sinGps} sin GPS)`);
        if (sinGps > 0) {
            logger.warn(`⚠️ ${sinGps} sesiones sin GpsMeasurement → no se generarán violaciones. Las violaciones requieren datos en GpsMeasurement.`);
        }

        if (sessions.length === 0) {
            logger.warn('❌ No hay sesiones para procesar');
            return;
        }

        let eventosRegenerados = 0;
        let segmentosRegenerados = 0;
        let geofenceEventsRegenerados = 0;
        let sesionesConDistancia = 0;
        let violacionesRegeneradas = 0;
        let errores = 0;

        // FASE 1: SEGMENTOS (primero, para que eventos tengan keyType correcto)
        if (!options.onlyEvents && !options.onlyViolations) {
            logger.info('\n📌 Fase 1: Regenerando segmentos operacionales (claves 0,1,2,3,5)...');
            for (let i = 0; i < sessions.length; i++) {
                const session = sessions[i];
                const progress = `[${i + 1}/${sessions.length}]`;
                try {
                    if (options.force) {
                        await prisma.operationalStateSegment.deleteMany({
                            where: { sessionId: session.id }
                        });
                    }
                    const { generateOperationalSegments } = await import('../services/OperationalKeyCalculator');
                    const segmentos = await generateOperationalSegments(session.id);
                    segmentosRegenerados += segmentos.length;
                    const clave1Count = segmentos.filter(s => s.clave === 1).length;
                    if ((i + 1) % 50 === 0) {
                        logger.info(`${progress} 📊 Progreso segmentos: ${i + 1}/${sessions.length} - Total: ${segmentosRegenerados} segmentos`);
                    } else if (clave1Count > 0) {
                        logger.info(`${progress} ✅ Segmentos: ${segmentos.length} (clave 1 en parque: ${clave1Count}) sesión ${session.id.substring(0, 8)}...`);
                    }
                } catch (error: any) {
                    logger.error(`${progress} ❌ Error generando segmentos: ${error.message}`);
                    errores++;
                }
            }
        } else {
            logger.info('\n📌 Fase 1: Omitida (--only-events o --only-violations activo)');
        }

        // FASE 2: EVENTOS (después de segmentos, para keyType correcto)
        if (!options.onlySegments && !options.onlyViolations) {
            logger.info('\n📌 Fase 2: Regenerando eventos de estabilidad...');
            const BATCH_SIZE = 3;
            const processSession = async (session: any, index: number) => {
                const progress = `[${index + 1}/${sessions.length}]`;
                try {
                    if (options.force) {
                        await prisma.stability_events.deleteMany({
                            where: { session_id: session.id }
                        });
                    }
                    const { EventDetectorWithGPS } = await import('../services/EventDetectorWithGPS');
                    const detector = new EventDetectorWithGPS();
                    const resultado = await detector.detectarYGuardarEventos(session.id);
                    return { eventos: resultado.guardados, total: resultado.total, progress };
                } catch (error: any) {
                    logger.error(`${progress} ❌ Error generando eventos: ${error.message}`);
                    throw error;
                }
            };

            for (let i = 0; i < sessions.length; i += BATCH_SIZE) {
                const batch = sessions.slice(i, i + BATCH_SIZE);
                const batchWithTimeout = batch.map((session, batchIndex) => {
                    const index = i + batchIndex + 1;
                    return Promise.race([
                        processSession(session, index),
                        new Promise<{ eventos: number; total: number; progress: string; error?: boolean }>((_, reject) =>
                            setTimeout(() => reject(new Error(`Timeout después de 5 minutos`)), 5 * 60 * 1000)
                        )
                    ]).catch((error: any) => {
                        logger.error(`[${index}/${sessions.length}] ❌ Error o timeout: ${error.message}`);
                        return { eventos: 0, total: 0, progress: `[${index}/${sessions.length}]`, error: true };
                    });
                });

                const batchResults = await Promise.allSettled(batchWithTimeout);
                batchResults.forEach((result, batchIndex) => {
                    if (result.status === 'fulfilled') {
                        const value = result.value as { eventos: number; total: number; progress: string; error?: boolean };
                        if (value.error) {
                            errores++;
                        } else {
                            eventosRegenerados += value.eventos;
                            logger.info(`${value.progress} ✅ Eventos: ${value.eventos} (de ${value.total} detectados) para sesión ${batch[batchIndex].id.substring(0, 8)}...`);
                        }
                    } else {
                        errores++;
                    }
                });
                const progreso = Math.min(i + BATCH_SIZE, sessions.length);
                const porcentaje = ((progreso / sessions.length) * 100).toFixed(1);
                logger.info(`\n📊 Progreso eventos: ${progreso}/${sessions.length} (${porcentaje}%) - ${eventosRegenerados} eventos - ${errores} errores`);
            }
        } else {
            logger.info('\n📌 Fase 2: Omitida (--only-segments o --only-violations activo)');
        }

        // FASE 3, 4, 5: GeofenceEvent, matcheddistance, Violaciones - procesamiento secuencial
        if (!options.onlyEvents) {
            const faseGeofenceDistancia = !options.onlyViolations && !options.onlySegments;
            const faseViolaciones = !options.onlySegments && !options.skipViolations;
            if (faseGeofenceDistancia) logger.info('\n📌 Fase 3-4: Regenerando geocercas y distancia...');
            if (faseViolaciones) logger.info('📌 Fase 5: Regenerando violaciones de velocidad...');
            if (!faseViolaciones && !options.onlySegments) logger.info('📌 Fase 5: Omitida (--skip-violations o --no-violations)');
            for (let i = 0; i < sessions.length; i++) {
                const session = sessions[i];
                const progress = `[${i + 1}/${sessions.length}]`;

                try {
                    // 3-4. GeofenceEvent y Session.matcheddistance (cargar GPS una vez)
                    if (faseGeofenceDistancia) {
                        try {
                            const gpsPoints = await prisma.gpsMeasurement.findMany({
                                where: { sessionId: session.id },
                                select: { latitude: true, longitude: true, timestamp: true, satellites: true },
                                orderBy: { timestamp: 'asc' }
                            });

                            // 3. GeofenceEvent
                            if (gpsPoints.length > 0) {
                                if (options.force) {
                                    await prisma.geofenceEvent.deleteMany({ where: { sessionId: session.id } });
                                }
                                const geofenceEvents = await geofenceDetectorService.detectGeofenceEvents(
                                    session.id,
                                    gpsPoints.map(p => ({ lat: p.latitude, lon: p.longitude, timestamp: p.timestamp }))
                                );
                                if (geofenceEvents.length > 0) {
                                    const existingRows = await prisma.$queryRaw<Array<{ geofenceId: string; type: string; timestamp: Date }>>`
                                        SELECT "geofenceId", type::text as type, timestamp FROM "GeofenceEvent" WHERE "sessionId" = ${session.id}
                                    `.catch(() => []);
                                    const existingKeys = new Set(existingRows.map(r => `${r.geofenceId}|${r.type}|${new Date(r.timestamp).getTime()}`));
                                    for (const event of geofenceEvents) {
                                        const key = `${event.geofenceId}|${event.type}|${event.timestamp.getTime()}`;
                                        if (existingKeys.has(key)) continue;
                                        await prisma.$executeRaw`
                                            INSERT INTO "GeofenceEvent" (
                                                id, "geofenceId", "vehicleId", "organizationId", "sessionId",
                                                type, timestamp, latitude, longitude, status, "updatedAt"
                                            ) VALUES (
                                                (gen_random_uuid())::text,
                                                ${event.geofenceId},
                                                ${session.vehicleId},
                                                ${session.organizationId},
                                                ${session.id},
                                                ${event.type}::text::"GeofenceEventType",
                                                ${event.timestamp},
                                                ${event.lat},
                                                ${event.lon},
                                                'ACTIVE'::"GeofenceEventStatus",
                                                NOW()
                                            )
                                        `;
                                        geofenceEventsRegenerados++;
                                        existingKeys.add(key);
                                    }
                                }
                            }

                            // 4. Session.matcheddistance
                            if (gpsPoints.length > 1) {
                                let totalDistanceKm = 0;
                                for (let j = 1; j < gpsPoints.length; j++) {
                                    const prev = gpsPoints[j - 1];
                                    const curr = gpsPoints[j];
                                    if (prev.latitude === 0 && prev.longitude === 0) continue;
                                    if (curr.latitude === 0 && curr.longitude === 0) continue;
                                    if (prev.latitude < 35 || prev.latitude > 45) continue;
                                    if (curr.latitude < 35 || curr.latitude > 45) continue;
                                    if (prev.longitude < -10 || prev.longitude > 5) continue;
                                    if (curr.longitude < -10 || curr.longitude > 5) continue;
                                    if (prev.satellites !== null && prev.satellites < 4) continue;
                                    if (curr.satellites !== null && curr.satellites < 4) continue;
                                    const distance = calculateHaversineDistance(prev.latitude, prev.longitude, curr.latitude, curr.longitude);
                                    if (distance <= 10) totalDistanceKm += distance;
                                }
                                const distanceMeters = totalDistanceKm * 1000;
                                await prisma.session.update({
                                    where: { id: session.id },
                                    data: { matcheddistance: distanceMeters }
                                });
                                sesionesConDistancia++;
                            }
                        } catch (error: any) {
                            logger.error(`${progress} ❌ Error geocercas/distancia: ${error.message}`);
                            errores++;
                        }
                    }

                    // 5. Regenerar violaciones (omitido si --skip-violations)
                    if (faseViolaciones) {
                        try {
                            // Eliminar violaciones existentes si se fuerza
                            if (options.force) {
                                await prisma.speedViolation.deleteMany({
                                    where: { sessionId: session.id }
                                });
                            }

                            const { detectarExcesosSesion } = await import('../services/speedAnalyzer');
                            const { excesos } = await detectarExcesosSesion(session.id);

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
                                            confidence: exceso.limitSource === 'osm' ? 'high' : exceso.limitSource === 'heuristic' ? 'medium' : 'low',
                                            source: exceso.limitSource ?? 'unknown'
                                        });
                                    }

                                    if (speedViolationsData.length > 0) {
                                        await prisma.speedViolation.createMany({
                                            data: speedViolationsData,
                                            skipDuplicates: true
                                        });
                                        violacionesRegeneradas += speedViolationsData.length;
                                        logger.info(`${progress} ✅ Violaciones: ${speedViolationsData.length} para sesión ${session.id}`);
                                    }
                                }
                            }
                        } catch (error: any) {
                            logger.error(`${progress} ❌ Error generando violaciones: ${error.message}`);
                            errores++;
                        }
                    }
                } catch (error: any) {
                    logger.error(`${progress} ❌ Error procesando sesión ${session.id}: ${error.message}`);
                    errores++;
                }
            }
        }

        // Resumen
        logger.info('\n' + '='.repeat(80));
        logger.info('📊 RESUMEN:');
        logger.info(`   Segmentos regenerados: ${segmentosRegenerados.toLocaleString()}`);
        logger.info(`   Eventos regenerados: ${eventosRegenerados.toLocaleString()}`);
        logger.info(`   Eventos geocercas: ${geofenceEventsRegenerados.toLocaleString()}`);
        logger.info(`   Sesiones con distancia actualizada: ${sesionesConDistancia.toLocaleString()}`);
        logger.info(`   Violaciones regeneradas: ${violacionesRegeneradas.toLocaleString()}`);
        logger.info(`   Errores: ${errores}`);
        logger.info('='.repeat(80));

    } catch (error: any) {
        logger.error('❌ Error en regeneración:', error);
        logger.error('Error regenerando datos', { error, organizationId });
        throw error;
    }
}

// Parsear argumentos
const organizationId = process.argv[2];
const limitIdx = process.argv.indexOf('--limit');
const maxSessions = limitIdx >= 0 && process.argv[limitIdx + 1] ? parseInt(process.argv[limitIdx + 1], 10) : undefined;

const fromDateIdx = process.argv.indexOf('--from-date');
const fromDateStr = fromDateIdx >= 0 && process.argv[fromDateIdx + 1] ? process.argv[fromDateIdx + 1] : undefined;
const fromDate = fromDateStr ? (() => {
    const d = new Date(fromDateStr);
    d.setHours(0, 0, 0, 0);
    return isNaN(d.getTime()) ? undefined : d;
})() : undefined;

const options: Options = {
    force: process.argv.includes('--force'),
    onlyEvents: process.argv.includes('--only-events'),
    onlySegments: process.argv.includes('--only-segments'),
    onlyViolations: process.argv.includes('--only-violations'),
    skipViolations: process.argv.includes('--skip-violations') || process.argv.includes('--no-violations'),
    maxSessions: maxSessions && !isNaN(maxSessions) ? maxSessions : undefined,
    fromDate
};

if (!organizationId) {
    logger.error('❌ Error: Se requiere organizationId');
    logger.info('\nUso:');
    logger.info('  npx tsx src/scripts/regenerar-datos-sesiones.ts <organizationId> [opciones]');
    logger.info('\nOpciones:');
    logger.info('  --force              Forzar regeneración (elimina datos existentes)');
    logger.info('  --only-events        Solo regenerar eventos');
    logger.info('  --only-segments      Solo regenerar segmentos');
    logger.info('  --only-violations    Solo regenerar violaciones');
    logger.info('  --skip-violations    Omitir violaciones básicas (paso 2 las sobrescribe con motor avanzado)');
    logger.info('  --limit N            Procesar solo las primeras N sesiones');
    logger.info('  --from-date YYYY-MM-DD  Solo sesiones con startTime >= fecha');
    process.exit(1);
}

regenerarDatosSesiones(organizationId, options)
    .then(() => {
        logger.info('\n✅ Regeneración completada');
        process.exit(0);
    })
    .catch((error) => {
        logger.error('❌ Error:', error);
        process.exit(1);
    });


