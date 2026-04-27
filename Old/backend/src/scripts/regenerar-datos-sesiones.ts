/**
 * 🔄 REGENERAR DATOS DE SESIONES
 *
 * Regenera segmentos, eventos, geocercas, distancia y violaciones para todas las sesiones de una organización.
 * Orden alineado con UploadPostProcessor: segmentos primero (para keyType correcto en eventos).
 *
 * USO:
 * npx tsx src/scripts/regenerar-datos-sesiones.ts [organizationId] [--force] [--from-date YYYY-MM-DD] [--to-date YYYY-MM-DD]
 * Siempre ejecuta pipeline completo: datos + violaciones + KPIs
 */

import './regenerar-env'; // Carga .env y ajusta pool Prisma
import { prisma } from '../lib/prisma';
import { geofenceDetectorService } from '../services/geoprocessing/GeofenceDetectorService';
import { createLogger } from '../utils/logger';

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
    verbose: boolean;
    maxSessions?: number;
    fromDate?: Date;
    toDate?: Date;
    vehicleId?: string;
    /** Sesiones en paralelo en Fase 2 (eventos estabilidad). Default 3. Subir acelera pero exige más conexiones Prisma/Postgres. */
    eventConcurrency: number;
}

/** Errores detallados para reporte final (sessionId completo + razón) */
const erroresDetalle: Array<{ fase: string; sessionId: string; vehicleId?: string; startTime?: string; error: string }> = [];

async function regenerarDatosSesiones(organizationId: string, options: Options): Promise<void> {
    logger.info('\n🔄 REGENERACIÓN DE DATOS DE SESIONES');
    logger.info('='.repeat(80));
    logger.info(`Organización: ${organizationId}`);
    logger.info(`Opciones:`, options);
    logger.info('-'.repeat(80));

    try {
        // 1. Obtener sesiones (opcionalmente filtradas por fromDate y vehicleId)
        const sessionWhere: { organizationId: string; startTime?: { gte?: Date; lt?: Date }; vehicleId?: string } = { organizationId };
        if (options.fromDate || options.toDate) {
            sessionWhere.startTime = {};
            if (options.fromDate) {
                sessionWhere.startTime.gte = options.fromDate;
                logger.info(`📅 Filtrando sesiones desde: ${options.fromDate.toISOString().split('T')[0]}`);
            }
            if (options.toDate) {
                sessionWhere.startTime.lt = options.toDate;
                logger.info(`📅 Filtrando sesiones hasta: ${options.toDate.toISOString().split('T')[0]} (exclusivo)`);
            }
        }
        if (options.vehicleId) {
            sessionWhere.vehicleId = options.vehicleId;
            logger.info(`🚗 Filtrando sesiones por vehículo: ${options.vehicleId}`);
        }
        let sessions = await prisma.session.findMany({
            where: sessionWhere,
            select: { id: true, vehicleId: true, organizationId: true, startTime: true },
            orderBy: { startTime: 'desc' }
        });

        if (options.verbose) {
            logger.info(`\n📋 LISTADO DE SESIONES A PROCESAR (${sessions.length}):`);
            sessions.slice(0, 100).forEach((s, i) => {
                logger.info(`   [${i + 1}] ${s.id} | vehicleId=${s.vehicleId} | startTime=${s.startTime?.toISOString()}`);
            });
            if (sessions.length > 100) logger.info(`   ... y ${sessions.length - 100} más (ver logs de progreso)`);
        }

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
                    if (options.verbose) {
                        logger.info(`${progress} ✅ Segmentos: ${segmentos.length} (clave1=${clave1Count}) | sessionId=${session.id} | vehicleId=${session.vehicleId}`);
                    } else if ((i + 1) % 50 === 0) {
                        logger.info(`${progress} 📊 Progreso segmentos: ${i + 1}/${sessions.length} - Total: ${segmentosRegenerados} segmentos`);
                    } else if (clave1Count > 0) {
                        logger.info(`${progress} ✅ Segmentos: ${segmentos.length} (clave 1 en parque: ${clave1Count}) sesión ${session.id.substring(0, 8)}...`);
                    }
                } catch (error: unknown) {
                    const message = error instanceof Error ? error.message : String(error);
                    erroresDetalle.push({ fase: 'segmentos', sessionId: session.id, vehicleId: session.vehicleId, startTime: session.startTime?.toISOString(), error: message });
                    logger.error(`${progress} ❌ Error segmentos | sessionId=${session.id} | vehicleId=${session.vehicleId} | error=${message}`);
                    errores++;
                }
            }
        } else {
            logger.info('\n📌 Fase 1: Omitida (--only-events o --only-violations activo)');
        }

        // FASE 2: EVENTOS (después de segmentos, para keyType correcto)
        if (!options.onlySegments && !options.onlyViolations) {
            logger.info('\n📌 Fase 2: Regenerando eventos de estabilidad...');
            if (!options.force) {
                logger.warn(
                    '⚠️ Sin --force no se ejecuta deleteMany de stability_events por sesión. Pueden quedar eventos obsoletos y el PDF seguirá contando filas antiguas mezcladas con las nuevas.'
                );
            }
            try {
                const preWhere =
                    options.vehicleId != null
                        ? { Session: { vehicleId: options.vehicleId, organizationId: organizationId } }
                        : { Session: { organizationId: organizationId } };
                const preEventTotal = await prisma.stability_events.count({ where: preWhere });
                logger.info(
                    `📊 [Auditoría Fase 2] stability_events en BD ANTES de regenerar: ${preEventTotal} (${options.vehicleId ? `vehicleId=${options.vehicleId}` : 'toda la org'})`
                );
            } catch (e: unknown) {
                const eMsg = e instanceof Error ? e.message : String(e);
                logger.warn(`No se pudo contar stability_events previos: ${eMsg}`);
            }
            const BATCH_SIZE = Math.max(1, Math.min(16, options.eventConcurrency));
            if (BATCH_SIZE > 6) {
                logger.warn(
                    `⚠️ eventConcurrency=${BATCH_SIZE}: si ves timeouts de Prisma/Postgres, baja el valor o añade connection_limit en DATABASE_URL (ej. ?connection_limit=20).`
                );
            }
            logger.info(`⚡ Fase 2: hasta ${BATCH_SIZE} sesiones en paralelo (--event-concurrency)`);
            type SessionItem = typeof sessions[number];
            const processSession = async (session: SessionItem, index: number) => {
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
                } catch (error: unknown) {
                    const message = error instanceof Error ? error.message : String(error);
                    erroresDetalle.push({ fase: 'eventos', sessionId: session.id, vehicleId: session.vehicleId, startTime: session.startTime?.toISOString(), error: message });
                    logger.error(`${progress} ❌ Error eventos | sessionId=${session.id} | vehicleId=${session.vehicleId} | error=${message}`);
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
                    ]).catch((error: unknown) => {
                        const message = error instanceof Error ? error.message : String(error);
                        const session = batch[batchIndex];
                        erroresDetalle.push({ fase: 'eventos', sessionId: session.id, vehicleId: session.vehicleId, startTime: session.startTime?.toISOString(), error: message });
                        logger.error(`[${index}/${sessions.length}] ❌ Error/timeout eventos | sessionId=${session.id} | vehicleId=${session.vehicleId} | error=${message}`);
                        return { eventos: 0, total: 0, progress: `[${index}/${sessions.length}]`, error: true };
                    });
                });

                const batchResults = await Promise.allSettled(batchWithTimeout);
                batchResults.forEach((result, batchIndex) => {
                    const session = batch[batchIndex];
                    if (result.status === 'fulfilled') {
                        const value = result.value as { eventos: number; total: number; progress: string; error?: boolean };
                        if (value.error) {
                            errores++;
                        } else {
                            eventosRegenerados += value.eventos;
                            if (options.verbose) {
                                logger.info(`${value.progress} ✅ Eventos: ${value.eventos}/${value.total} | sessionId=${session.id} | vehicleId=${session.vehicleId}`);
                            } else {
                                logger.info(`${value.progress} ✅ Eventos: ${value.eventos} (de ${value.total} detectados) para sesión ${session.id.substring(0, 8)}...`);
                            }
                        }
                    } else {
                        errores++;
                        erroresDetalle.push({ fase: 'eventos', sessionId: session.id, vehicleId: session.vehicleId, startTime: session.startTime?.toISOString(), error: 'Promise rejected' });
                    }
                });
                const progreso = Math.min(i + BATCH_SIZE, sessions.length);
                const porcentaje = ((progreso / sessions.length) * 100).toFixed(1);
                logger.info(`\n📊 Progreso eventos: ${progreso}/${sessions.length} (${porcentaje}%) - ${eventosRegenerados} eventos - ${errores} errores`);
            }
            try {
                const postWhere =
                    options.vehicleId != null
                        ? { Session: { vehicleId: options.vehicleId, organizationId: organizationId } }
                        : { Session: { organizationId: organizationId } };
                const postEventTotal = await prisma.stability_events.count({ where: postWhere });
                logger.info(
                    `📊 [Auditoría Fase 2] stability_events en BD DESPUÉS de regenerar: ${postEventTotal} | suma guardados en lote: ${eventosRegenerados} | --force=${options.force}`
                );
            } catch (e: unknown) {
                const eMsg = e instanceof Error ? e.message : String(e);
                logger.warn(`No se pudo contar stability_events finales: ${eMsg}`);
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
                                    `.catch((): never[] => []);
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
                        } catch (error: unknown) {
                            const message = error instanceof Error ? error.message : String(error);
                            erroresDetalle.push({ fase: 'geocercas_distancia', sessionId: session.id, vehicleId: session.vehicleId, startTime: session.startTime?.toISOString(), error: message });
                            logger.error(`${progress} ❌ Error geocercas/distancia | sessionId=${session.id} | vehicleId=${session.vehicleId} | error=${message}`);
                            errores++;
                        }
                    }

                    if (options.verbose && faseGeofenceDistancia) {
                        logger.info(`${progress} ✅ Geocercas/distancia OK | sessionId=${session.id} | vehicleId=${session.vehicleId}`);
                    }

                    // 5. Violaciones: se procesan en lote tras el loop (motor avanzado con durationConsecutiveIntervalsSeconds)
                } catch (error: unknown) {
                    const message = error instanceof Error ? error.message : String(error);
                    erroresDetalle.push({ fase: 'sesion', sessionId: session.id, vehicleId: session.vehicleId, startTime: session.startTime?.toISOString(), error: message });
                    logger.error(`${progress} ❌ Error procesando sesión | sessionId=${session.id} | vehicleId=${session.vehicleId} | error=${message}`);
                    errores++;
                }
            }

            // 5. Regenerar violaciones con motor avanzado (episodios + durationConsecutiveIntervalsSeconds)
            if (faseViolaciones && sessions.length > 0) {
                const idsToProcess = sessions.filter(s => sessionIdsConGps.has(s.id)).map(s => s.id);
                if (idsToProcess.length > 0) {
                    try {
                        if (options.force) {
                            await prisma.speedViolation.deleteMany({
                                where: { sessionId: { in: idsToProcess } }
                            });
                        }
                        const { processSessionsWithAdvancedViolations } = await import('../services/SpeedViolationPostProcessor');
                        const res = await processSessionsWithAdvancedViolations(idsToProcess, { skipSpatial: false });
                        violacionesRegeneradas = res.totalViolations;
                        if (res.errors.length > 0) {
                            res.errors.forEach(e => logger.warn(`Violaciones: ${e}`));
                            errores += res.errors.length;
                        }
                        logger.info(`📌 Fase 5: Motor avanzado → ${violacionesRegeneradas} violaciones en ${res.sessionsWithViolations} sesiones`);
                    } catch (error: unknown) {
                        const message = error instanceof Error ? error.message : String(error);
                        logger.error(`❌ Error generando violaciones (motor avanzado): ${message}`);
                        errores++;
                    }
                } else {
                    logger.warn('📌 Fase 5: No hay sesiones con GPS para violaciones');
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
        if (erroresDetalle.length > 0) {
            logger.info('\n📋 REPORTE DETALLADO DE ERRORES (sessionId completo + razón):');
            erroresDetalle.forEach((e, i) => {
                logger.info(`   [${i + 1}] fase=${e.fase} | sessionId=${e.sessionId} | vehicleId=${e.vehicleId || 'N/A'} | startTime=${e.startTime || 'N/A'} | error=${e.error}`);
            });
        }
        logger.info('='.repeat(80));

    } catch (error: unknown) {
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

const toDateIdx = process.argv.indexOf('--to-date');
const toDateStr = toDateIdx >= 0 && process.argv[toDateIdx + 1] ? process.argv[toDateIdx + 1] : undefined;
const toDate = toDateStr ? (() => {
    const d = new Date(toDateStr);
    d.setHours(0, 0, 0, 0);
    return isNaN(d.getTime()) ? undefined : d;
})() : undefined;

const vehicleIdIdx = process.argv.indexOf('--vehicle-id');
const vehicleId = vehicleIdIdx >= 0 && process.argv[vehicleIdIdx + 1] ? process.argv[vehicleIdIdx + 1] : undefined;

const eventConcIdx = process.argv.indexOf('--event-concurrency');
const eventConcRaw =
    eventConcIdx >= 0 && process.argv[eventConcIdx + 1] ? parseInt(process.argv[eventConcIdx + 1], 10) : NaN;
const eventConcurrency = Number.isFinite(eventConcRaw) ? eventConcRaw : 3;

const options: Options = {
    force: process.argv.includes('--force'),
    onlyEvents: process.argv.includes('--only-events'),
    onlySegments: process.argv.includes('--only-segments'),
    onlyViolations: process.argv.includes('--only-violations'),
    skipViolations: process.argv.includes('--skip-violations') || process.argv.includes('--no-violations'),
    verbose: process.argv.includes('--verbose') || process.argv.includes('-v') || process.env.REGENERATION_VERBOSE === '1',
    maxSessions: maxSessions && !isNaN(maxSessions) ? maxSessions : undefined,
    fromDate,
    toDate,
    vehicleId,
    eventConcurrency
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
    logger.info('  --to-date YYYY-MM-DD    Solo sesiones con startTime < fecha (exclusivo)');
    logger.info('  --vehicle-id <guid>   Solo sesiones del vehículo indicado');
    logger.info('  --event-concurrency N  Fase 2: sesiones en paralelo (default 3, max 16). Más rápido; puede requerir más connection_limit en DATABASE_URL');
    logger.info('  --verbose, -v        Log máximo: cada sesión, sessionId completo, reporte detallado de errores');
    logger.info('  REGENERATION_VERBOSE=1  Alternativa por variable de entorno');
    process.exit(1);
}

regenerarDatosSesiones(organizationId, options)
    .then(async () => {
        // Si se invocó con --skip-violations, el caller (runRegeneration) ejecutará violaciones y KPIs.
        // No llamar runRegeneration aquí para evitar doble ejecución.
        if (options.skipViolations) {
            logger.info('\n✅ Datos completados (violaciones y KPIs los ejecutará el caller).');
            process.exit(0);
            return;
        }
        logger.info('\n✅ Datos completados. Ejecutando KPIs y postcheck (violaciones ya ejecutadas)...');
        const { runRegeneration } = await import('./run-regeneration');
        const result = await runRegeneration(organizationId, {
            fromDate: fromDateStr || undefined,
            skipPreflight: true,
            skipDatos: true,
            skipViolations: true,
            verbose: options.verbose
        });
        if (result.success) {
            logger.info('\n✅ Pipeline completo finalizado');
            process.exit(0);
        } else {
            const failed = result.steps.find((s) => !s.success);
            logger.error('❌ Pipeline falló:', failed?.error);
            process.exit(1);
        }
    })
    .catch((error) => {
        logger.error('❌ Error:', error);
        process.exit(1);
    });


