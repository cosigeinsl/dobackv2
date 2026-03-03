/**
 * 🔄 POST-PROCESSOR DE UPLOAD
 * 
 * Ejecuta tareas automáticas tras crear sesiones:
 * - Generar eventos de estabilidad (usando detector canónico EventDetectorWithGPS)
 * - Generar segmentos operacionales
 * - Invalidar cache de KPIs
 * 
 * @version 1.1
 * @date 2025-10-15
 * @updated 2026-01-13 - Migrado de detector legacy a EventDetectorWithGPS (canónico)
 */

import { prisma } from '../../lib/prisma';
import { logger } from '../../utils/logger';
import { createHash, randomUUID } from 'crypto';
// ✅ FIX: Migrado de detector legacy a detector canónico
// import { generateStabilityEventsForSession } from '../eventDetector'; // ❌ DEPRECATED
import { EventDetectorWithGPS } from '../EventDetectorWithGPS';
import { geofenceDetectorService } from '../geoprocessing/GeofenceDetectorService';
import { kpiCacheService } from '../KPICacheService';
import { invalidateCachesByOrganization } from '../CacheService';
import { convertSegmentsToOperationalKeys, generateOperationalSegments } from '../OperationalKeyCalculator';

/**
 * Genera un UUID determinístico a partir de un string
 * Usa SHA-256 hash y convierte a formato UUID v4
 * ✅ CORRECCIÓN: Asegurar que el UUID generado sea válido para PostgreSQL
 */
function generateDeterministicUUID(content: string): string {
    const hash = createHash('sha256').update(content).digest('hex');
    // Tomar los primeros 32 caracteres y formatear como UUID v4
    // Formato UUID v4: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx
    // donde y es 8, 9, A, o B (variante)
    // ✅ CORRECCIÓN: Asegurar que el variant field (4to grupo) tenga primer dígito 8, 9, A, o B
    const variantByte = parseInt(hash.substring(16, 18), 16);
    // Variant bits: bit 7 = 1, bit 6 = 0
    // Esto da valores 0x80-0xBF, pero necesitamos asegurar que el primer hex digit sea 8, 9, A, o B
    // Máscara: & 0x3f (mantiene bits 0-5) | 0x80 (fija bit 7 = 1, bit 6 = 0)
    const variantValue = (variantByte & 0x3f) | 0x80; // 0x80-0xBF
    // ✅ VERIFICACIÓN: Asegurar que el primer hex digit sea 8, 9, A, o B
    // Si el valor es 0xC0-0xBF, ajustar a 0x80-0xBF
    const adjustedVariant = variantValue > 0xBF ? (variantValue & 0x3f) | 0x80 : variantValue;
    
    const uuid = [
        hash.substring(0, 8),
        hash.substring(8, 12),
        '4' + hash.substring(13, 16), // Versión 4
        adjustedVariant.toString(16).padStart(2, '0') + hash.substring(18, 20), // Variante (8, 9, A, o B)
        hash.substring(20, 32)
    ].join('-');
    
    // ✅ VALIDACIÓN: Verificar que el UUID generado sea válido
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(uuid)) {
        logger.error(`❌ UUID generado inválido: ${uuid} (contenido: ${content})`);
        // Fallback: generar UUID aleatorio si el determinístico falla
        return randomUUID();
    }
    
    return uuid;
}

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

        const runPass = async (ids: string[], isRetry: boolean) => {
            const prefix = isRetry ? '[reintento] ' : '';
            for (const sessionId of ids) {
                try {
                    const sessionSummary = await this.processSession(sessionId, results);
                    if (sessionSummary) {
                        results.sessionDetails!.push(sessionSummary);
                    }
                } catch (error: any) {
                    logger.error(`${prefix}❌ Error procesando sesión ${sessionId}:`, error);
                    results.errors.push(`${prefix}Sesión ${sessionId}: ${error.message}`);
                }
            }
        };

        // Primera pasada
        await runPass(sessionIds, false);

        // ✅ PR-M2.5-2: Reintento al menos 1 vez para sesiones que fallaron
        const firstPassErrors = results.errors.length;
        if (firstPassErrors > 0) {
            const toRetry = sessionIds.filter(id => results.errors.some(e => e.includes(id) && !e.includes('[reintento]')));
            if (toRetry.length > 0) {
                logger.info(`🔄 Reintentando post-proceso para ${toRetry.length} sesiones que fallaron`);
                await runPass(toRetry, true);
            }
        }
        // Desde M2.5-3: GeofenceEvents son idempotentes (dedupe por sessionId+geofenceId+eventType+timestamp).

        // Invalidar cache de KPIs para la organización
        try {
            await this.invalidateCache(sessionIds[0]);
        } catch (error: any) {
            logger.error('❌ Error invalidando cache:', error);
            results.errors.push(`Cache: ${error.message}`);
        }

        results.duration = Date.now() - startTime;

        // ✅ MEJORADO: Resumen final detallado del post-procesamiento
        const totalSessions = results.sessionIds.length;
        const sessionsWithEvents = results.sessionDetails?.filter(s => s.eventsGenerated > 0).length || 0;
        const sessionsWithGeofenceEvents = results.sessionDetails?.filter(s => (s.geofenceEvents || 0) > 0).length || 0;
        const totalViolations = results.sessionDetails?.reduce((sum, s) => sum + (s.speedViolations || 0), 0) || 0;
        const totalGeofenceEvents = results.sessionDetails?.reduce((sum, s) => sum + (s.geofenceEvents || 0), 0) || 0;

        logger.info(`✅ Post-procesamiento completado en ${results.duration}ms`, {
            sesiones_procesadas: totalSessions,
            eventos_estabilidad: {
                total: results.eventsGenerated,
                sesiones_con_eventos: sessionsWithEvents,
                promedio_por_sesion: totalSessions > 0 ? (results.eventsGenerated / totalSessions).toFixed(1) : '0'
            },
            eventos_geocerca: {
                total: totalGeofenceEvents,
                sesiones_con_eventos: sessionsWithGeofenceEvents
            },
            violaciones_velocidad: {
                total: totalViolations,
                sesiones_con_violaciones: results.sessionDetails?.filter(s => (s.speedViolations || 0) > 0).length || 0
            },
            segmentos_operacionales: {
                total: results.segmentsGenerated,
                promedio_por_sesion: totalSessions > 0 ? (results.segmentsGenerated / totalSessions).toFixed(1) : '0'
            },
            errores: results.errors.length,
            detalles_por_sesion: results.sessionDetails?.map(s => ({
                sessionId: s.sessionId.substring(0, 8) + '...',
                eventos_estabilidad: s.eventsGenerated,
                eventos_geocerca: s.geofenceEvents || 0,
                violaciones_velocidad: s.speedViolations || 0,
                segmentos: s.segmentsGenerated
            }))
        });

        return results;
    }

    /**
     * Clave de deduplicación Geofence (PR-M2.5-3): sessionId + geofenceId + eventType + timestamp.
     * Devuelve un Set de claves "geofenceId|type|tsMs" para los eventos ya existentes en la sesión.
     */
    private static async getExistingGeofenceEventKeys(sessionId: string): Promise<Set<string>> {
        const keys = new Set<string>();
        try {
            const rows = await prisma.$queryRaw<Array<{ geofenceId: string; type: string; timestamp: Date }>>`
                SELECT "geofenceId", type, timestamp FROM "GeofenceEvent" WHERE "sessionId" = ${sessionId}
            `;
            for (const r of rows) keys.add(`${r.geofenceId}|${r.type}|${new Date(r.timestamp).getTime()}`);
        } catch (e: any) {
            if (e?.code === '42703') {
                try {
                    const rows = await prisma.$queryRaw<Array<{ geofenceId: string; eventType: string; occurredAt: Date }>>`
                        SELECT "geofenceId", "eventType"::text as "eventType", "occurredAt"
                        FROM "GeofenceEvent" WHERE "sessionId" = ${sessionId}
                    `;
                    for (const r of rows) keys.add(`${r.geofenceId}|${r.eventType}|${new Date(r.occurredAt).getTime()}`);
                } catch (e2: any) {
                    logger.warn(`getExistingGeofenceEventKeys: ${e2?.message}`);
                }
            } else {
                logger.warn(`getExistingGeofenceEventKeys: ${e?.message}`);
            }
        }
        return keys;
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
            // ✅ CORRECCIÓN: Verificar que los modelos estén disponibles antes de usarlos
            if (!prisma.gpsMeasurement || !prisma.stabilityMeasurement) {
                logger.warn(`⚠️ Modelos de Prisma no disponibles, usando consultas raw`);
                const [gpsResult, stabilityResult] = await Promise.all([
                    prisma.$queryRaw<Array<{ count: bigint }>>`
                        SELECT COUNT(*)::bigint as count FROM "GpsMeasurement" WHERE "sessionId" = ${sessionId}
                    `,
                    prisma.$queryRaw<Array<{ count: bigint }>>`
                        SELECT COUNT(*)::bigint as count FROM "StabilityMeasurement" WHERE "sessionId" = ${sessionId}
                    `
                ]);
                summary.gpsPoints = Number(gpsResult[0]?.count || 0);
                summary.stabilityMeasurements = Number(stabilityResult[0]?.count || 0);
            } else {
            const [gpsCount, stabilityCount] = await Promise.all([
                prisma.gpsMeasurement.count({ where: { sessionId } }),
                prisma.stabilityMeasurement.count({ where: { sessionId } })
            ]);
            summary.gpsPoints = gpsCount;
            summary.stabilityMeasurements = stabilityCount;
            }
        } catch (error: any) {
            logger.warn(`⚠️ Error obteniendo conteo de mediciones: ${error.message}`);
            // Continuar con valores por defecto (0)
            summary.gpsPoints = 0;
            summary.stabilityMeasurements = 0;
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
        // ✅ FIX: Usar detector canónico EventDetectorWithGPS en lugar de legacy
        // ✅ Ahora los eventos pueden usar los segmentos para calcular keyType correctamente
        try {
            logger.info(`🔍 [DETECCIÓN EVENTOS] Iniciando para sesión ${sessionId.substring(0, 8)}...:`, {
                mediciones_estabilidad: summary.stabilityMeasurements,
                puntos_gps: summary.gpsPoints,
                tiene_datos_suficientes: summary.stabilityMeasurements > 0 && summary.gpsPoints > 0
            });
            
            const detector = new EventDetectorWithGPS();
            const detectionResult = await detector.detectarYGuardarEventos(sessionId);
            const eventsCount = detectionResult.guardados;
            results.eventsGenerated += eventsCount;
            summary.eventsGenerated = eventsCount;

            // ✅ MEJORADO: Calcular porcentaje basado en mediciones de estabilidad disponibles
            const porcentajeDetectado = summary.stabilityMeasurements > 0 
                ? ((detectionResult.total / summary.stabilityMeasurements) * 100).toFixed(2) + '%' 
                : '0%';

            // ✅ Logging adicional para diagnosticar eventos
            // ✅ MEJORADO: Logging más visible y detallado de eventos de estabilidad
            logger.info(`📊 [EVENTOS ESTABILIDAD] Sesión ${sessionId.substring(0, 8)}...:`, {
                eventos_detectados: detectionResult.total,
                eventos_guardados: eventsCount,
                eventos_descartados: detectionResult.total - eventsCount,
                tiene_eventos: eventsCount > 0,
                porcentaje_guardado: detectionResult.total > 0 
                    ? ((eventsCount / detectionResult.total) * 100).toFixed(1) + '%' 
                    : '0%',
                porcentaje_detectado: porcentajeDetectado,
                mediciones_analizadas: summary.stabilityMeasurements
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
                totalDetected: detectionResult.total,
                totalSaved: eventsCount
            });

            summary.events = savedEvents.map(e => ({
                type: e.type,
                severity: e.severity,
                timestamp: e.timestamp,
                lat: e.lat || undefined,
                lon: e.lon || undefined
            }));

            logger.info(`✅ Eventos generados para sesión ${sessionId} (detector canónico):`, {
                total: detectionResult.total,
                guardados: eventsCount
            });

            // ... existing code ...
            // 🚦 Validación: detectar eventos guardados sin GPS válido
            // ✅ NUEVO: Eventos sin GPS son válidos ahora (Opción C implementada)
            const eventsWithGps = savedEvents.filter(e => {
                const hasValidCoords = e.lat && e.lon && e.lat !== 0 && e.lon !== 0;
                const inValidRange = hasValidCoords && 
                    e.lat >= 35 && e.lat <= 45 && 
                    e.lon >= -10 && e.lon <= 5;
                return inValidRange;
            });
            const eventsWithoutGps = savedEvents.filter(e => {
                const hasValidCoords = e.lat && e.lon && e.lat !== 0 && e.lon !== 0;
                const inValidRange = hasValidCoords && 
                    e.lat >= 35 && e.lat <= 45 && 
                    e.lon >= -10 && e.lon <= 5;
                return !inValidRange;
            });
            
            // ✅ NUEVO: Logging informativo (no warning) para eventos sin GPS
            if (eventsWithoutGps.length > 0) {
                logger.info('ℹ️ Eventos de estabilidad sin coordenadas GPS válidas (esperado para gaps de arranque)', {
                    sessionId,
                    totalSaved: savedEvents.length,
                    withGps: eventsWithGps.length,
                    withoutGps: eventsWithoutGps.length,
                    percentageWithoutGps: ((eventsWithoutGps.length / savedEvents.length) * 100).toFixed(2) + '%',
                    sample: eventsWithoutGps.slice(0, 2).map(e => ({
                        type: e.type,
                        severity: e.severity,
                        timestamp: e.timestamp
                    }))
                });
            }
            // ✅ NUEVO: No restar de eventsGenerated - eventos sin GPS son válidos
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

        // 4.2. ✅ DETECCIÓN DE GEOCERCAS (HABILITADO) — PR-M2.5-3: idempotente (dedupe por sessionId+geofenceId+eventType+timestamp)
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

                const session = await prisma.session.findUnique({
                    where: { id: sessionId },
                    select: { vehicleId: true, organizationId: true }
                });

                if (session && geofenceEvents.length > 0) {
                    // Clave de deduplicación: sessionId + geofenceId + eventType + timestamp (idempotencia M2.5-3)
                    const existingKeys = await UploadPostProcessor.getExistingGeofenceEventKeys(sessionId);
                    const toInsert = geofenceEvents.filter(e => {
                        const key = `${e.geofenceId}|${e.type}|${e.timestamp.getTime()}`;
                        return !existingKeys.has(key);
                    });

                    for (const event of toInsert) {
                        await prisma.$executeRaw`
                            INSERT INTO "GeofenceEvent" (
                                id, "geofenceId", "vehicleId", "organizationId", "sessionId",
                                type, timestamp, latitude, longitude, status, "updatedAt"
                            ) VALUES (
                                (gen_random_uuid())::text,
                                ${event.geofenceId},
                                ${session.vehicleId},
                                ${session.organizationId},
                                ${sessionId},
                                ${event.type}::text::"GeofenceEventType",
                                ${event.timestamp},
                                ${event.lat},
                                ${event.lon},
                                'ACTIVE'::"GeofenceEventStatus",
                                NOW()
                            )
                        `;
                    }

                    summary.geofenceEvents = toInsert.length;
                    if (toInsert.length < geofenceEvents.length) {
                        logger.debug(`🗺️ Geocercas: ${toInsert.length} nuevos de ${geofenceEvents.length} (${geofenceEvents.length - toInsert.length} ya existían, idempotente)`);
                    } else {
                        logger.info(`✅ Geocercas OK: ${toInsert.length} eventos detectados en sesión ${sessionId}`);
                    }
                } else if (session) {
                    summary.geofenceEvents = 0;
                }
            }
        } catch (geoError: any) {
            logger.warn(`⚠️ Error en detección de geocercas: ${geoError.message}`);
            // No fallar el procesamiento completo si falla geocercas
        }

        // 5. ✅ EXCESOS DE VELOCIDAD (NUEVO - CRÍTICO PARA RENDIMIENTO)
        // Procesar y guardar excesos durante el upload para evitar recalcular en tiempo real
        try {
            logger.debug(`🚦 Ejecutando análisis de velocidad para sesión ${sessionId}`);
            
            const { detectarExcesosSesion } = await import('../speedAnalyzer');
            const { excesos } = await detectarExcesosSesion(sessionId);

            if (excesos.length > 0) {
                const session = await prisma.session.findUnique({
                    where: { id: sessionId },
                    select: {
                        vehicleId: true,
                        organizationId: true
                    }
                });

                if (session) {
                    // ✅ OPTIMIZACIÓN N+1: Cargar todas las geocercas una vez y verificar en batch
                    const geofences = await prisma.geofence.findMany({
                        where: {
                            organizationId: session.organizationId,
                            enabled: true
                        },
                        select: {
                            type: true,
                            geometryCenter: true,
                            geometryRadius: true,
                            geometry: true
                        }
                    });

                    // Filtrar excesos dentro de geocercas (parques o talleres)
                    const speedViolationsData: any[] = [];
                    let descartadasPorGeocerca = 0;

                    // ✅ OPTIMIZACIÓN: Verificar todos los excesos usando PostGIS
                    // Usar verificación individual (más robusto que batch, evita errores de parsing)
                    let pointsInsideGeofences: Set<number> = new Set();
                    
                    if (excesos.length > 0 && geofences.length > 0) {
                        // Verificar cada punto individualmente (más robusto que batch)
                        for (let idx = 0; idx < excesos.length; idx++) {
                            const exceso = excesos[idx];
                            const lon = Number(exceso.lon);
                            const lat = Number(exceso.lat);

                            // Validar coordenadas
                            if (isNaN(lon) || isNaN(lat) || !isFinite(lon) || !isFinite(lat) ||
                                lat < -90 || lat > 90 || lon < -180 || lon > 180) {
                                continue;
                            }
                            
                            try {
                                // Verificar si está dentro de alguna geocerca
                                const result = await prisma.$queryRaw<Array<{ count: bigint }>>`
                                    SELECT COUNT(*)::bigint as count
                                FROM "Geofence"
                                WHERE "organizationId" = ${session.organizationId}
                                  AND enabled = true
                                      AND (
                                        (type = 'CIRCLE' 
                                         AND "geometryCenter" IS NOT NULL 
                                         AND "geometryRadius" IS NOT NULL
                                         AND ("geometryCenter"->>'lng') IS NOT NULL
                                         AND ("geometryCenter"->>'lat') IS NOT NULL
                                         AND (("geometryCenter"->>'lng')::text)::float IS NOT NULL
                                         AND (("geometryCenter"->>'lat')::text)::float IS NOT NULL
                                         AND ("geometryRadius"::float)::int > 0
                                         AND ST_DWithin(
                                             ST_SetSRID(ST_MakePoint(${lon}::float, ${lat}::float), 4326)::geography,
                                             ST_SetSRID(ST_MakePoint(
                                                 (("geometryCenter"->>'lng')::text)::float,
                                                 (("geometryCenter"->>'lat')::text)::float
                                             ), 4326)::geography,
                                             ("geometryRadius"::float)::int
                                         ))
                                OR
                                        (type = 'POLYGON' 
                                         AND geometry_postgis IS NOT NULL 
                                         AND ST_IsValid(geometry_postgis)
                                         AND ST_Within(
                                             ST_SetSRID(ST_MakePoint(${lon}::float, ${lat}::float), 4326),
                                             geometry_postgis
                                         ))
                            )
                                `;
                                
                                const count = result[0]?.count ? Number(result[0].count) : 0;
                                if (count > 0) {
                                    pointsInsideGeofences.add(idx);
                                }
                            } catch (pointError: any) {
                                // Si falla la verificación de un punto, continuar con el siguiente
                                logger.debug(`⚠️ Error verificando punto (${lat}, ${lon}) en geocercas: ${pointError.message}`);
                                // No agregar a pointsInsideGeofences, continuar procesando
                                continue;
                            }
                        }
                    }

                    // Procesar excesos, descartando los que están dentro de geocercas
                    for (let idx = 0; idx < excesos.length; idx++) {
                        if (pointsInsideGeofences.has(idx)) {
                            descartadasPorGeocerca++;
                            continue;
                        }

                        const exceso = excesos[idx];

                        // Convertir ExcesoVelocidad a formato de speed_violations
                        // ✅ CORRECCIÓN: Generar UUID válido determinístico basado en el contenido
                        const violationContent = `${sessionId}_${exceso.timestamp.getTime()}_${exceso.lat}_${exceso.lon}`;
                        speedViolationsData.push({
                            id: generateDeterministicUUID(violationContent),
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
                            confidence: exceso.limitSource === 'osm' ? 'high' : exceso.limitSource === 'heuristic' ? 'medium' : 'low',
                            source: exceso.limitSource ?? 'unknown'
                        });
                    }

                    if (speedViolationsData.length > 0) {
                        // Limpiar registros previos para esta sesión
                        // ✅ CORRECCIÓN: Verificar que el modelo esté disponible antes de usarlo
                        try {
                            if (prisma.speedViolation) {
                                await prisma.speedViolation.deleteMany({
                            where: { sessionId: sessionId }
                                });
                            } else {
                                // Fallback a $executeRaw
                                await prisma.$executeRaw`
                                    DELETE FROM speed_violations
                                    WHERE "sessionId" = ${sessionId}
                                `;
                            }
                        } catch (deleteError: any) {
                            logger.debug(`⚠️ Error eliminando excesos previos para sesión ${sessionId}:`, deleteError?.message);
                            // Continuar aunque falle la eliminación
                        }

                        // Guardar nuevos excesos
                        try {
                            if (prisma.speedViolation) {
                                await prisma.speedViolation.createMany({
                            data: speedViolationsData,
                            skipDuplicates: true
                        });
                            } else {
                                // Fallback a $executeRaw (insert individual)
                                for (const violation of speedViolationsData) {
                                    await prisma.$executeRaw`
                                        INSERT INTO speed_violations (
                                            id, "sessionId", timestamp, lat, lon, speed, "speedLimit", excess,
                                            "violationType", "roadType", "rotativoOn", "inPark", "vehicleId",
                                            "organizationId", confidence, source
                                        ) VALUES (
                                            ${violation.id}::uuid, ${violation.sessionId}::uuid, ${violation.timestamp},
                                            ${violation.lat}, ${violation.lon}, ${violation.speed}, ${violation.speedLimit},
                                            ${violation.excess}, ${violation.violationType}, ${violation.roadType},
                                            ${violation.rotativoOn}, ${violation.inPark}, ${violation.vehicleId}::uuid,
                                            ${violation.organizationId}::uuid, ${violation.confidence}, ${violation.source}
                                        )
                                        ON CONFLICT (id) DO NOTHING
                                    `;
                                }
                            }
                        } catch (createError: any) {
                            // Si es error de duplicado (P2002), ignorar (idempotencia)
                            if (createError?.code === 'P2002') {
                                logger.debug(`ℹ️ Excesos duplicados para sesión ${sessionId}, omitiendo.`);
                            } else {
                                throw createError;
                            }
                        }

                        summary.speedViolations = speedViolationsData.length;
                        logger.info(`✅ ${speedViolationsData.length} excesos de velocidad guardados para sesión ${sessionId} (${descartadasPorGeocerca} descartados por estar en geocercas)`);
                    } else {
                        logger.info(`✅ ${descartadasPorGeocerca} excesos de velocidad descartados (todos dentro de geocercas) para sesión ${sessionId}`);
                    }
                }
            } else {
                logger.debug(`   ℹ️ No se detectaron excesos de velocidad para sesión ${sessionId}`);
            }
        } catch (speedError: any) {
            // ✅ MEJORA: Logging más detallado del error
            logger.warn(`⚠️ Error analizando excesos de velocidad para sesión ${sessionId}:`, {
                error: speedError?.message,
                stack: speedError?.stack?.split('\n').slice(0, 3).join('\n'), // Primeras 3 líneas del stack
                name: speedError?.name,
                code: speedError?.code
            });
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

