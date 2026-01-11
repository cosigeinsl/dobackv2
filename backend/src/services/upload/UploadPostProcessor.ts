/**
 * 🔄 POST-PROCESSOR DE UPLOAD
 * 
 * Ejecuta tareas automáticas tras crear sesiones:
 * - Generar eventos de estabilidad
 * - Generar segmentos operacionales
 * - Invalidar cache de KPIs
 * 
 * @version 1.0
 * @date 2025-10-15
 */

import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { generateStabilityEventsForSession } from '../eventDetector';
import { geofenceDetectorService } from '../geoprocessing/GeofenceDetectorService';
import { kpiCacheService } from '../KPICacheService';
import { invalidateCachesByOrganization } from '../CacheService';
import { convertSegmentsToOperationalKeys, generateOperationalSegments } from '../OperationalKeyCalculator';

export interface SessionEventsSummary {
    sessionId: string;
    eventsGenerated: number;
    segmentsGenerated: number;
    events?: Array<{
        type: string;
        severity: string;
        timestamp: Date;
        lat?: number;
        lon?: number;
    }>;
    geofenceEvents?: number;
    routeDistance?: number;
    routeConfidence?: number;
    speedViolations?: number;
    gpsPoints?: number;
    stabilityMeasurements?: number;
}

export interface PostProcessingResult {
    sessionIds: string[];
    eventsGenerated: number;
    segmentsGenerated: number;
    errors: string[];
    duration: number;
    sessionDetails?: SessionEventsSummary[]; // ✅ NUEVO: Detalle por sesión
}

export class UploadPostProcessor {
    /**
     * Procesa una lista de sesiones recién creadas
     * @param sessionIds - IDs de sesiones a procesar
     * @returns Resultado del procesamiento
     */
    static async process(sessionIds: string[]): Promise<PostProcessingResult> {
        const startTime = Date.now();
        const results: PostProcessingResult = {
            sessionIds,
            eventsGenerated: 0,
            segmentsGenerated: 0,
            errors: [],
            duration: 0,
            sessionDetails: [] // ✅ NUEVO
        };

        logger.info(`🔄 Iniciando post-procesamiento de ${sessionIds.length} sesiones`, {
            sessionIds
        });

        if (sessionIds.length === 0) {
            logger.warn('⚠️ No hay sesiones para post-procesar');
            return results;
        }

        // Procesar cada sesión
        for (const sessionId of sessionIds) {
            try {
                const sessionSummary = await this.processSession(sessionId, results);
                if (sessionSummary) {
                    results.sessionDetails!.push(sessionSummary);
                }
            } catch (error: any) {
                logger.error(`❌ Error procesando sesión ${sessionId}:`, error);
                results.errors.push(`Sesión ${sessionId}: ${error.message}`);
            }
        }

        // Invalidar cache de KPIs para la organización
        try {
            await this.invalidateCache(sessionIds[0]);
        } catch (error: any) {
            logger.error('❌ Error invalidando cache:', error);
            results.errors.push(`Cache: ${error.message}`);
        }

        results.duration = Date.now() - startTime;

        logger.info(`✅ Post-procesamiento completado en ${results.duration}ms`, {
            eventsGenerated: results.eventsGenerated,
            segmentsGenerated: results.segmentsGenerated,
            errorsCount: results.errors.length
        });

        return results;
    }

    /**
     * Procesa una sesión individual
     * @returns Resumen de eventos y segmentos generados para esta sesión
     */
    private static async processSession(
        sessionId: string,
        results: PostProcessingResult
    ): Promise<SessionEventsSummary | null> {
        logger.info(`📊 Procesando sesión ${sessionId}`);

        const summary: SessionEventsSummary = {
            sessionId,
            eventsGenerated: 0,
            segmentsGenerated: 0,
            events: [],
            geofenceEvents: 0,
            routeDistance: 0,
            routeConfidence: 0,
            speedViolations: 0,
            gpsPoints: 0,
            stabilityMeasurements: 0
        };

        // 1. Obtener conteo de mediciones
        try {
            const [gpsCount, stabilityCount] = await Promise.all([
                prisma.gpsMeasurement.count({ where: { sessionId } }),
                prisma.stabilityMeasurement.count({ where: { sessionId } })
            ]);
            summary.gpsPoints = gpsCount;
            summary.stabilityMeasurements = stabilityCount;
        } catch (error: any) {
            logger.warn(`⚠️ Error obteniendo conteo de mediciones: ${error.message}`);
        }

        // 2. ✅ CORRECCIÓN: Generar segmentos operacionales PRIMERO (antes de eventos)
        // Esto permite que los eventos puedan calcular correctamente el keyType
        try {
            const segments = await generateOperationalSegments(sessionId);
            results.segmentsGenerated += segments.length;
            summary.segmentsGenerated = segments.length;
            logger.info(`✅ Segmentos generados para sesión ${sessionId}:`, {
                count: segments.length
            });

            // 2.1 Convertir segmentos a OperationalKeys (DESACTIVADO - tabla obsoleta)
            // ✅ Los KPIs ahora leen directamente de operational_state_segments
            // ❌ La tabla operationalKey es obsoleta y causaba errores PostGIS
            /*
            try {
                const keysCreated = await convertSegmentsToOperationalKeys(sessionId);
                logger.info(`✅ ${keysCreated} OperationalKeys creados para sesión ${sessionId}`);
            } catch (keyError: any) {
                logger.error(`❌ Error convirtiendo segmentos a OperationalKeys: ${keyError.message}`);
                // No fallar todo el proceso si esto falla
            }
            */
            logger.info(`✅ Segmentos guardados en operational_state_segments (conversión a operationalKey desactivada)`);
        } catch (error: any) {
            logger.error(`❌ Error generando segmentos para sesión ${sessionId}:`, error);
            // No fallar si no hay datos de rotativo
            if (!error.message.includes('Sin datos de rotativo')) {
                throw new Error(`Segmentos: ${error.message}`);
            }
        }

        // 3. Generar eventos de estabilidad (DESPUÉS de segmentos operacionales)
        // ✅ Ahora los eventos pueden usar los segmentos para calcular keyType correctamente
        try {
            const events = await generateStabilityEventsForSession(sessionId);
            results.eventsGenerated += events.length;
            summary.eventsGenerated = events.length;

            // ✅ Logging adicional para diagnosticar eventos
            logger.info(`📊 Generación de eventos para ${sessionId}:`, {
                eventos_detectados: events.length,
                tiene_eventos: events.length > 0
            });

            // ✅ NUEVO: Obtener los eventos guardados de la BD para incluir en el resumen
            const savedEvents = await prisma.$queryRaw<Array<{
                type: string;
                severity: string;
                timestamp: Date;
                lat: number | null;
                lon: number | null;
            }>>`
                SELECT type, severity, timestamp, lat, lon
                FROM stability_events
                WHERE session_id = ${sessionId}
                ORDER BY timestamp ASC
                LIMIT 10
            `;

            logger.info(`📋 Eventos recuperados de BD para sesión ${sessionId}:`, {
                count: savedEvents.length,
                totalDetected: events.length
            });

            summary.events = savedEvents.map(e => ({
                type: e.type,
                severity: e.severity,
                timestamp: e.timestamp,
                lat: e.lat || undefined,
                lon: e.lon || undefined
            }));

            logger.info(`✅ Eventos generados para sesión ${sessionId}:`, {
                count: events.length
            });

            // ... existing code ...
            // 🚦 Validación: detectar eventos guardados sin GPS válido
            const eventsWithoutGps = savedEvents.filter(e => !e.lat || !e.lon || e.lat === 0 || e.lon === 0);
            if (eventsWithoutGps.length > 0) {
                logger.warn('⚠️ Eventos de estabilidad sin coordenadas GPS válidas', {
                    sessionId,
                    totalSaved: savedEvents.length,
                    withoutGps: eventsWithoutGps.length,
                    sample: eventsWithoutGps.slice(0, 3)
                });
                summary.eventsGenerated = summary.eventsGenerated - eventsWithoutGps.length;
            }
            // ... existing code ...
        } catch (error: any) {
            logger.error(`❌ Error generando eventos para sesión ${sessionId}:`, error);
            throw new Error(`Eventos: ${error.message}`);
        }

        // 4. ✅ CALCULAR DISTANCIA (matcheddistance) Y DETECCIÓN DE GEOCERCAS
        // Obtener puntos GPS una sola vez para ambos procesos
        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: { sessionId },
            select: {
                latitude: true,
                longitude: true,
                timestamp: true,
                satellites: true
            },
            orderBy: { timestamp: 'asc' }
        });

        // 4.1. Calcular distancia total desde GPS con los mismos filtros que el sistema
        try {
            logger.debug(`📏 Calculando distancia para sesión ${sessionId}`);

            if (gpsPoints.length > 1) {
                let totalDistanceKm = 0;
                
                // Aplicar filtros y calcular distancia punto por punto
                for (let i = 1; i < gpsPoints.length; i++) {
                    const prev = gpsPoints[i - 1];
                    const curr = gpsPoints[i];

                    // Filtrar puntos GPS inválidos (misma lógica que TelemetryV2Controller)
                    if (prev.latitude === 0 && prev.longitude === 0) continue;
                    if (curr.latitude === 0 && curr.longitude === 0) continue;
                    if (prev.latitude < 35 || prev.latitude > 45) continue;
                    if (curr.latitude < 35 || curr.latitude > 45) continue;
                    if (prev.longitude < -10 || prev.longitude > 5) continue;
                    if (curr.longitude < -10 || curr.longitude > 5) continue;
                    
                    // Filtrar por satélites (si está disponible)
                    if (prev.satellites !== null && prev.satellites < 4) continue;
                    if (curr.satellites !== null && curr.satellites < 4) continue;

                    // Calcular distancia usando Haversine
                    const distance = this.calculateHaversineDistance(
                        prev.latitude, prev.longitude,
                        curr.latitude, curr.longitude
                    );

                    // Filtrar saltos > 10 km entre puntos consecutivos
                    if (distance <= 10) {
                        totalDistanceKm += distance;
                    }
                }

                // Actualizar sesión con distancia calculada (en metros)
                const distanceMeters = totalDistanceKm * 1000;
                await prisma.session.update({
                    where: { id: sessionId },
                    data: { matcheddistance: distanceMeters }
                });

                summary.routeDistance = totalDistanceKm;
                logger.info(`✅ Distancia calculada para sesión ${sessionId}: ${totalDistanceKm.toFixed(2)} km`);
            } else {
                logger.debug(`⏭️ No hay suficientes puntos GPS para calcular distancia en sesión ${sessionId}`);
            }
        } catch (distanceError: any) {
            logger.warn(`⚠️ Error calculando distancia: ${distanceError.message}`);
            // No fallar el procesamiento completo si falla el cálculo de distancia
        }

        // 4.2. ✅ DETECCIÓN DE GEOCERCAS (HABILITADO)
        // Detecta eventos de entrada/salida de geocercas
        // NO requiere TomTom API, usa solo PostGIS + Turf.js
        try {
            logger.debug(`🗺️ Ejecutando detección de geocercas para sesión ${sessionId}`);

            if (gpsPoints.length === 0) {
                logger.debug(`⏭️ No hay puntos GPS para detectar geocercas en sesión ${sessionId}`);
            } else {
                // Detectar eventos de geocerca
                const geofenceEvents = await geofenceDetectorService.detectGeofenceEvents(
                    sessionId,
                    gpsPoints.map(p => ({
                        lat: p.latitude,
                        lon: p.longitude,
                        timestamp: p.timestamp
                    }))
                );

                // Guardar eventos en BD
                const session = await prisma.session.findUnique({
                    where: { id: sessionId },
                    select: { vehicleId: true, organizationId: true }
                });

                if (session) {
                    for (const event of geofenceEvents) {
                        await prisma.$executeRaw`
                            INSERT INTO "GeofenceEvent" (
                                id, "geofenceId", "vehicleId", "organizationId",
                                type, timestamp, latitude, longitude, status, "updatedAt"
                            ) VALUES (
                                (gen_random_uuid())::text,
                                ${event.geofenceId},
                                ${session.vehicleId},
                                ${session.organizationId},
                                ${event.type}::text::"GeofenceEventType",
                                ${event.timestamp},
                                ${event.lat},
                                ${event.lon},
                                'ACTIVE'::"GeofenceEventStatus",
                                NOW()
                            )
                        `;
                    }
                }

                summary.geofenceEvents = geofenceEvents.length;
                logger.info(`✅ Geocercas OK: ${geofenceEvents.length} eventos detectados en sesión ${sessionId}`);
            }
        } catch (geoError: any) {
            logger.warn(`⚠️ Error en detección de geocercas: ${geoError.message}`);
            // No fallar el procesamiento completo si falla geocercas
        }

        // 5. ✅ VIOLACIONES DE VELOCIDAD (NUEVO - CRÍTICO PARA RENDIMIENTO)
        // Procesar y guardar violaciones durante el upload para evitar recalcular en tiempo real
        try {
            logger.debug(`🚦 Ejecutando análisis de velocidad para sesión ${sessionId}`);
            
            const { detectarExcesosSesion } = await import('../speedAnalyzer');
            const excesos = await detectarExcesosSesion(sessionId);

            if (excesos.length > 0) {
                const session = await prisma.session.findUnique({
                    where: { id: sessionId },
                    select: {
                        vehicleId: true,
                        organizationId: true
                    }
                });

                if (session) {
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
                            id: `${sessionId}_${exceso.timestamp.getTime()}_${exceso.lat}_${exceso.lon}`.replace(/[^a-zA-Z0-9_-]/g, '_'),
                            sessionId: sessionId,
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
                            where: { sessionId: sessionId }
                        }).catch(() => {});

                        // Guardar nuevas violaciones
                        await prisma.speed_violations.createMany({
                            data: speedViolationsData,
                            skipDuplicates: true
                        });

                        summary.speedViolations = speedViolationsData.length;
                        logger.info(`✅ ${speedViolationsData.length} violaciones de velocidad guardadas para sesión ${sessionId} (${descartadasPorGeocerca} descartadas por estar en geocercas)`);
                    } else {
                        logger.info(`✅ ${descartadasPorGeocerca} violaciones de velocidad descartadas (todas dentro de geocercas) para sesión ${sessionId}`);
                    }
                }
            } else {
                logger.debug(`   ℹ️ No se detectaron excesos de velocidad para sesión ${sessionId}`);
            }
        } catch (speedError: any) {
            logger.warn(`⚠️ Error analizando violaciones de velocidad para sesión ${sessionId}:`, speedError?.message);
            // No fallar el procesamiento completo si falla velocidad
        }

        return summary;
    }

    /**
     * ✅ MEJORA: Invalida TODAS las cachés relevantes para la organización
     * Esto asegura que Panel de Control, Puntos Negros, Velocidad y Sesiones
     * muestren los datos actualizados inmediatamente después de subir archivos
     */
    private static async invalidateCache(sessionId: string): Promise<void> {
        const session = await prisma.session.findUnique({
            where: { id: sessionId },
            select: { organizationId: true }
        });

        if (!session) {
            logger.warn(`⚠️ Sesión no encontrada para invalidar cache: ${sessionId}`);
            return;
        }

        const organizationId = session.organizationId;

        // 1. Invalidar cache de KPIs (específico)
        kpiCacheService.invalidate(organizationId);
        
        // 2. Invalidar TODAS las cachés de endpoint por organización
        // Esto incluye: dashboard, hotspots, speed, sessions, telemetry
        const totalInvalidated = invalidateCachesByOrganization(organizationId);

        logger.info('✅ Todas las cachés invalidadas para organización', {
            organizationId,
            kpiCacheInvalidated: true,
            endpointCachesInvalidated: totalInvalidated
        });
    }

    /**
     * Calcula la distancia entre dos puntos GPS usando la fórmula de Haversine
     * @param lat1 Latitud del primer punto
     * @param lon1 Longitud del primer punto
     * @param lat2 Latitud del segundo punto
     * @param lon2 Longitud del segundo punto
     * @returns Distancia en kilómetros
     */
    private static calculateHaversineDistance(
        lat1: number,
        lon1: number,
        lat2: number,
        lon2: number
    ): number {
        const R = 6371; // Radio de la Tierra en km
        const toRad = (deg: number) => (deg * Math.PI) / 180;
        
        const dLat = toRad(lat2 - lat1);
        const dLon = toRad(lon2 - lon1);
        
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        
        return R * c;
    }
}

