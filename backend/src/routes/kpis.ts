/**
 * Rutas API para KPIs operativos.
 * Implementación TypeScript para backend Node.js/Express
 * ACTUALIZADO: Usa kpiCalculator con datos reales + Redis Caché
 * 06/Nov/2025: Añadida validación organizationId (ChatGPT P0 CRÍTICO)
 */
import { Prisma } from '@prisma/client';
import { Request, Response, Router } from 'express';
import fs from 'fs';
import path from 'path';
import { performance } from 'perf_hooks';
import { prisma, withPrismaReconnect } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { cacheMiddleware } from '../middleware/cache';
import { validateOrganization } from '../middleware/validateOrganization';
import { kpiCacheService } from '../services/KPICacheService';
import { VehicleState, VehicleStateTracker } from '../services/VehicleStateTracker';
import { createLogger } from '../utils/logger';

const router = Router();
const logger = createLogger('KPIRoutes');

// Función auxiliar para formatear duración
function formatDuration(seconds: number): string {
    if (seconds < 0) seconds = 0;
    const totalMinutes = Math.floor(seconds / 60);
    const days = Math.floor(totalMinutes / (24 * 60));
    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
    const minutes = totalMinutes % 60;
    return `${days}d:${hours.toString().padStart(2, '0')}h:${minutes.toString().padStart(2, '0')}m`;
}

const KPI_TIME_ZONE = 'Europe/Madrid';
const KPI_DEFAULT_KEY: OperationalKey = 1;
const KPI_CONTINUITY_TTL_SECONDS = 2 * 3600; // 2 horas máximas de continuidad sin muestras
const KPI_KEY_TTLS: Partial<Record<OperationalKey, number>> = {
    0: 3 * 3600, // Clave 0 (taller) máximo 3h
    2: 1 * 3600, // Clave 2 (emergencia) máximo 1h
    3: 1 * 3600, // Clave 3 (siniestro) máximo 1h
    5: 2 * 3600  // Clave 5 (fuera de parque sin rotativo) máximo 2h
};
const KPI_KEYS: ReadonlyArray<OperationalKey> = [0, 1, 2, 3, 5];
const KPI_STATE_NAMES: Record<OperationalKey, string> = {
    0: 'Taller',
    1: 'Operativo en Parque',
    2: 'Salida en Emergencia',
    3: 'En Siniestro',
    5: 'Fuera de Parque sin Rotativo'
};

const kpiDateFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: KPI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
});

const kpiDateTimeFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: KPI_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
});

interface DayBoundary {
    start: Date;
    end: Date;
    localLabel: string;
}

type OperationalKey = 0 | 1 | 2 | 3 | 5;

type DurationMap = Record<OperationalKey, number>;

interface RawSegmentRecord {
    vehicleId: string;
    sessionId: string;
    clave: number;
    startTime: Date;
    endTime: Date | null;
}

interface TimelineSegmentEntry {
    vehicleId: string;
    clave: OperationalKey;
    start: Date;
    end: Date;
    inferred: boolean;
    gap?: boolean;
}

interface FillDecision {
    key: OperationalKey;
    isGap: boolean;
}

function createEmptyDurationMap(): DurationMap {
    return { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };
}

function clipDurationToRange(
    segmentStart: Date,
    segmentEnd: Date | null,
    rangeStart?: Date,
    rangeEndExclusive?: Date
): number {
    const safeEnd = segmentEnd ?? new Date();
    const startMs = segmentStart.getTime();
    const endMs = Math.max(safeEnd.getTime(), startMs);

    let clippedStart = startMs;
    let clippedEnd = endMs;

    if (rangeStart) {
        clippedStart = Math.max(clippedStart, rangeStart.getTime());
    }
    if (rangeEndExclusive) {
        clippedEnd = Math.min(clippedEnd, rangeEndExclusive.getTime());
    }

    const duration = clippedEnd - clippedStart;
    return duration > 0 ? duration / 1000 : 0;
}

// Normaliza SI almacenado como 0.009 → 0.9 y restringe a [0, 1]
function normalizeSi(raw: unknown): number | null {
    if (raw === null || raw === undefined) return null;
    const value = Number(raw);
    if (!Number.isFinite(value)) {
        return null;
    }

    if (value < 0) {
        return Math.max(value, 0);
    }

    // Valores muy pequeños (0.009 → 0.9) se escalan cuando el resultado permanece bajo 1.2
    if (value > 0 && value < 0.2) {
        const scaled = value * 100;
        if (scaled <= 1.2) {
            return Math.min(Math.max(scaled, 0), 1);
        }
    }

    // Valores almacenados como porcentajes (90 → 0.9)
    if (value > 1 && value <= 120) {
        return Math.min(Math.max(value / 100, 0), 1);
    }

    return Math.min(Math.max(value, 0), 1);
}

function makeFallbackKey(sessionId: string, timestamp: Date): string {
    return `${sessionId}|${timestamp.getTime()}`;
}

async function buildFallbackSiMap(
    events: Array<{ session_id: string; bucket: Date; raw_si: number | null }>
): Promise<Map<string, number>> {
    const fallbackMap = new Map<string, number>();

    const eventsNeedingFallback = events.filter(event => {
        const normalized = normalizeSi(event.raw_si);
        return normalized === null || normalized === 0;
    });

    if (eventsNeedingFallback.length === 0) {
        return fallbackMap;
    }

    const grouped = new Map<string, Date[]>();
    for (const event of eventsNeedingFallback) {
        if (!grouped.has(event.session_id)) {
            grouped.set(event.session_id, []);
        }
        grouped.get(event.session_id)!.push(event.bucket);
    }

    for (const [sessionId, buckets] of grouped.entries()) {
        if (buckets.length === 0) {
            continue;
        }

        const timestampsMs = buckets.map(bucket => bucket.getTime());
        const minWindow = Math.min(...timestampsMs) - 30_000;
        const maxWindow = Math.max(...timestampsMs) + 30_000;

        const measurements = await withPrismaReconnect(() => prisma.stabilityMeasurement.findMany({
            where: {
                sessionId,
                timestamp: {
                    gte: new Date(minWindow),
                    lte: new Date(maxWindow)
                }
            },
            select: {
                timestamp: true,
                si: true
            },
            orderBy: {
                timestamp: 'asc'
            }
        }));

        if (measurements.length === 0) {
            continue;
        }

        for (const bucket of buckets) {
            let closestSi: number | null = null;
            let closestDiff = Number.POSITIVE_INFINITY;

            for (const measurement of measurements) {
                const normalizedMeasurement = normalizeSi(measurement.si);
                if (normalizedMeasurement === null || normalizedMeasurement === 0) {
                    continue;
                }

                const diff = Math.abs(measurement.timestamp.getTime() - bucket.getTime());
                if (diff < closestDiff) {
                    closestDiff = diff;
                    closestSi = normalizedMeasurement;
                    if (diff === 0) {
                        break;
                    }
                }
            }

            if (closestSi !== null) {
                fallbackMap.set(makeFallbackKey(sessionId, bucket), closestSi);
            }
        }
    }

    return fallbackMap;
}

function mapSeverity(severity?: string | null): 'critical' | 'moderate' | 'light' {
    if (!severity) return 'light';
    const normalized = severity.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    if (normalized.includes('cri') || normalized.includes('grav')) return 'critical';
    if (normalized.includes('mod')) return 'moderate';
    return 'light';
}

function getReadableType(type?: string | null, typeMap?: Record<string, string>): string {
    if (!type) return 'SIN_TIPO';
    const normalized = typeMap?.[type] || type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
    return normalized;
}

// Función auxiliar para calcular distancia Haversine
function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000; // Radio de la Tierra en metros
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function buildSummaryCacheKey(filters: { organizationId: string; from?: Date; to?: Date; vehicleIds?: string[] }): string {
    const vehiclesPart = filters.vehicleIds && filters.vehicleIds.length > 0
        ? [...filters.vehicleIds].sort().join(',')
        : 'all-vehicles';

    return [
        filters.organizationId,
        filters.from ? filters.from.toISOString() : 'no-from',
        filters.to ? filters.to.toISOString() : 'no-to',
        vehiclesPart
    ].join('|');
}

/**
 * ✅ CORRECCIÓN CRÍTICA: Calcula resúmenes diarios usando la misma lógica validada de getDailySummary
 * Esta función reutiliza la lógica de FASE 10.3 y FASE 11 para obtener distancia y tiempo de conducción real
 * desde GPS, NO desde segmentos rotos.
 */
async function calculateDailySummariesForKPIs(params: {
    organizationId: string;
    vehicleIds?: string[];
    dateFrom?: Date;
    dateToExclusive?: Date;
    sessionIds: string[];
}): Promise<Array<{ totalDistanceKm: number; totalDurationSeconds: number }>> {
    const { organizationId, vehicleIds, dateFrom, dateToExclusive, sessionIds } = params;

    if (sessionIds.length === 0) {
        return [];
    }

    // Obtener sesiones con sus métricas (misma lógica que getDailySummary)
    const where: any = {
        id: { in: sessionIds },
        organizationId
    };

    if (vehicleIds && vehicleIds.length > 0) {
        where.vehicleId = { in: vehicleIds };
    }

    const sessions = await withPrismaReconnect(() => prisma.session.findMany({
        where,
        select: {
            id: true,
            vehicleId: true,
            startTime: true,
            endTime: true
        },
        orderBy: {
            startTime: 'asc'
        }
    }));

    if (sessions.length === 0) {
        return [];
    }

    // Calcular distancia y tiempo de conducción por sesión (misma lógica que getDailySummary)
    const sessionsWithMetrics = await Promise.all(sessions.map(async (session) => {
        let sessionDistanceKm = 0;
        let drivingSeconds = 0; // ✅ CRÍTICO: Tiempo de conducción real desde GPS

        // ✅ CRÍTICO: Siempre calcular drivingSeconds desde GPS (tiempo real de conducción)
        // ✅ La distancia también se calcula desde GPS con smoothing (no se usa matchedDistance)
        const gpsPoints = await withPrismaReconnect(() => prisma.gpsMeasurement.findMany({
            where: { sessionId: session.id },
            orderBy: { timestamp: 'asc' },
            select: {
                latitude: true,
                longitude: true,
                timestamp: true,
                speed: true,
                satellites: true,
                sessionId: true
            },
            take: 10000 // Limitar para rendimiento
        }));

        // ✅ MEJORA: Eliminar matchedDistance, usar siempre cálculo desde GPS con smoothing
        if (gpsPoints.length > 1) {
            const { calculateDistanceFromGPS } = await import('../utils/distanceCalculator');

            // ✅ AJUSTE: Alpha 0.6 para reducir menos (alpha 0.3 era demasiado agresivo, -46%)
            const distanceResult = calculateDistanceFromGPS(gpsPoints, {
                enableSmoothing: true,
                smoothingAlpha: 0.6
            });

            sessionDistanceKm = distanceResult.totalDistanceKm;

            // Calcular tiempo de conducción desde GPS (tiempo en movimiento)
            const MOVING_THRESHOLD_KMH = 2;
            const MAX_REASONABLE_SPEED_KMH = 160;
            const MAX_POINT_GAP_SECONDS = 90;

            let previousPoint: typeof gpsPoints[number] | null = null;

            for (const point of gpsPoints) {
                if (!point || typeof point.latitude !== 'number' || typeof point.longitude !== 'number') {
                    continue;
                }

                // Aplicar mismos filtros que distancia
                const coordsValid = point.latitude >= 40.15 && point.latitude <= 40.80 &&
                    point.longitude >= -4.10 && point.longitude <= -3.30 &&
                    point.latitude !== 0 && point.longitude !== 0;
                const satellitesCount = typeof point.satellites === 'number' ? point.satellites : null;
                const satellitesValid = satellitesCount === null || satellitesCount >= 4;
                const speedValid = !point.speed || point.speed <= MAX_REASONABLE_SPEED_KMH;

                if (!coordsValid || !satellitesValid || !speedValid) {
                    continue;
                }

                if (previousPoint) {
                    const deltaSeconds = Math.min(
                        MAX_POINT_GAP_SECONDS,
                        Math.max(0, Math.floor((point.timestamp.getTime() - previousPoint.timestamp.getTime()) / 1000))
                    );

                    if (deltaSeconds > 0) {
                        const toRad = (deg: number) => (deg * Math.PI) / 180;
                        const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
                            const R = 6371;
                            const dLat = toRad(lat2 - lat1);
                            const dLon = toRad(lon2 - lon1);
                            const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                                Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
                                Math.sin(dLon / 2) * Math.sin(dLon / 2);
                            const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                            return R * c;
                        };

                        const segmentKm = haversineKm(
                            previousPoint.latitude, previousPoint.longitude,
                            point.latitude, point.longitude
                        );

                        // Filtrar saltos imposibles (>10 km entre puntos consecutivos)
                        if (segmentKm <= 10) {
                            const segmentSpeed = deltaSeconds > 0 ? (segmentKm / (deltaSeconds / 3600)) : 0;
                            if (Number.isFinite(segmentSpeed) && segmentSpeed > 0) {
                                const clampedSpeed = Math.min(MAX_REASONABLE_SPEED_KMH, Math.max(0, segmentSpeed));
                                if (clampedSpeed >= MOVING_THRESHOLD_KMH) {
                                    drivingSeconds += deltaSeconds;
                                }
                            }
                        }
                    }
                }

                previousPoint = point;
            }

            // Si no hay tiempo de conducción calculado desde GPS, usar duración de sesión como fallback
            if (drivingSeconds === 0 && session.endTime) {
                drivingSeconds = Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000);
            }
        } else {
            // Si no hay GPS, usar duración de sesión como fallback
            if (session.endTime) {
                drivingSeconds = Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000);
            }
        }

        // ✅ CRÍTICO: Usar tiempo de conducción real desde GPS, NO duración total de sesión
        const finalDrivingSeconds = drivingSeconds > 0
            ? drivingSeconds
            : (session.endTime
                ? Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000)
                : 0);

        return {
            sessionId: session.id,
            vehicleId: session.vehicleId,
            dateKey: session.startTime.toISOString().split('T')[0],
            distanceKm: Math.round(sessionDistanceKm * 100) / 100,
            durationSeconds: finalDrivingSeconds
        };
    }));

    // Agrupar por día y sumar
    const dailyMap = new Map<string, { totalDistanceKm: number; totalDurationSeconds: number }>();

    for (const sessionData of sessionsWithMetrics) {
        if (!dailyMap.has(sessionData.dateKey)) {
            dailyMap.set(sessionData.dateKey, {
                totalDistanceKm: 0,
                totalDurationSeconds: 0
            });
        }

        const daily = dailyMap.get(sessionData.dateKey)!;
        daily.totalDistanceKm += sessionData.distanceKm;
        daily.totalDurationSeconds += sessionData.durationSeconds;
    }

    return Array.from(dailyMap.values());
}


interface KPIFilters {
    from?: string;
    to?: string;
    vehicleIds?: string[];
    organizationId: string;
}

/**
 * GET /api/v1/kpis/test
 * Endpoint de prueba simple
 */
router.get('/test', authenticate, async (req: Request, res: Response) => {
    try {
        logger.info('🧪 Endpoint de prueba ejecutándose');
        res.json({
            success: true,
            message: 'Endpoint de prueba funcionando',
            timestamp: new Date().toISOString()
        });
    } catch (error: any) {
        logger.error('Error en endpoint de prueba:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * GET /api/v1/kpis/summary
 * Retorna resumen completo con todos los KPIs
 */
// ✅ CHATGPT P0 CRÍTICO: Validar organizationId antes de procesar
router.get('/summary',
    authenticate,
    validateOrganization,
    cacheMiddleware({ ttl: 300, keyPrefix: 'kpis' }), // ✅ Caché de 5 minutos
    async (req: Request, res: Response) => {
        try {
            logger.info('🚀 Iniciando /api/kpis/summary');

            const requestStart = performance.now();
            const timings: Array<{ label: string; durationMs: number }> = [];
            let lastMark = requestStart;
            const mark = (label: string) => {
                const now = performance.now();
                timings.push({ label, durationMs: Math.round(now - lastMark) });
                lastMark = now;
            };
            const flushTimings = (stage: string) => {
                const totalMs = Math.round(performance.now() - requestStart);
                logger.info('⏱️ KPIs summary timings', { stage, totalMs, timings });
            };

            const organizationId = (req as any).user?.organizationId;

            if (!organizationId) {
                logger.error('❌ Organization ID not found');
                return res.status(400).json({
                    success: false,
                    error: 'Organization ID not found'
                });
            }

            // Aceptar ambos formatos: from/to y startDate/endDate (compatibilidad frontend)
            const from = (req.query.from as string) || (req.query.startDate as string);
            const to = (req.query.to as string) || (req.query.endDate as string);
            const force = (req.query.force as string) === 'true';

            // MANDAMIENTO M8.1: Validar rango de fechas obligatorio
            logger.info('📅 Validando fechas', { from, to });
            if (!from || !to) {
                logger.error('❌ Fechas faltantes:', { from, to });
                return res.status(400).json({
                    success: false,
                    error: 'Rango de fechas obligatorio: from y to (YYYY-MM-DD)'
                });
            }

            // IMPORTANTE: Express puede parsear como vehicleIds[] O vehicleIds
            const vehicleIdsRaw = req.query['vehicleIds[]'] || req.query.vehicleIds;
            let vehicleIds: string[] | undefined;

            if (vehicleIdsRaw) {
                if (Array.isArray(vehicleIdsRaw)) {
                    vehicleIds = vehicleIdsRaw as string[];
                } else {
                    // Si es string, puede venir separado por comas
                    const vehicleIdsStr = vehicleIdsRaw as string;
                    vehicleIds = vehicleIdsStr.includes(',')
                        ? vehicleIdsStr.split(',').map(id => id.trim())
                        : [vehicleIdsStr];
                }
            }

            // DEBUG: Ver qué parámetros llegan
            logger.info('📊 Filtros recibidos en /api/kpis/summary', {
                from,
                to,
                vehicleIds,
                queryCompleta: req.query,
                vehicleIdsLength: vehicleIds?.length || 0
            });

            // Construir filtros de fecha (usar fin de día exclusivo para 'to')
            let dateFrom: Date | undefined;
            let dateToExclusive: Date | undefined;

            if (from && to) {
                dateFrom = new Date(from);
                const toDate = new Date(to);
                // Hacer 'to' inclusivo llevando el límite a < (to + 1 día)
                dateToExclusive = new Date(toDate.getTime());
                dateToExclusive.setDate(dateToExclusive.getDate() + 1);
            }

            const cacheVehicleIds = vehicleIds && vehicleIds.length > 0 ? [...vehicleIds].sort() : undefined;
            const cacheFilters: { organizationId: string; from?: Date; to?: Date; vehicleIds?: string[] } = {
                organizationId,
                from: dateFrom,
                to: dateToExclusive,
                vehicleIds: cacheVehicleIds
            };
            const cacheKey = buildSummaryCacheKey(cacheFilters);

            if (!force) {
                const cachedSummary = kpiCacheService.get(cacheFilters);
                if (cachedSummary) {
                    mark('cacheHit');
                    logger.info('♻️ Respondiendo con KPIs desde cache', { cacheKey });
                    flushTimings('cached-summary');
                    return res.json({
                        success: true,
                        data: cachedSummary
                    });
                }
            }

            // Si se solicita forzar, invalidar cache de KPIs para esta organización
            if (force) {
                try {
                    kpiCacheService.invalidate(organizationId);
                    logger.info('Cache de KPIs invalidado por force=true');
                } catch (e: any) {
                    logger.warn('No se pudo invalidar cache de KPIs', { error: e?.message });
                }
            }

            // Consultar sesiones básicas
            let sessions: Array<{ id: string; startTime: Date; endTime: Date | null; vehicleId: string }> = [];
            let sessionIds: string[] = [];

            try {
                logger.info('🔍 Consultando sesiones...');

                // Construir filtro de sesiones
                const sessionsWhere: any = { organizationId };

                if (vehicleIds && vehicleIds.length > 0) {
                    sessionsWhere.vehicleId = { in: vehicleIds };
                }

                if (dateFrom && dateToExclusive) {
                    sessionsWhere.startTime = {
                        gte: dateFrom,
                        lt: dateToExclusive
                    };
                }

                sessions = await withPrismaReconnect(() => prisma.session.findMany({
                    where: sessionsWhere,
                    select: { id: true, startTime: true, endTime: true, vehicleId: true }
                }));

                sessionIds = sessions.map(s => s.id);
                logger.info(`✅ Encontradas ${sessions.length} sesiones`);
                mark('sessionsFetched');

                if (dateFrom && dateToExclusive && process.env.KPI_USE_PRECOMPUTED === 'true') {
                    const fastSummary = await buildSummaryFromStoredKPIs({
                        organizationId,
                        vehicleIds,
                        dateFrom,
                        dateToExclusive,
                        sessionIds,
                        sessionCount: sessions.length
                    });

                    if (fastSummary) {
                        flushTimings('fast-summary');
                        return res.json({
                            success: true,
                            data: fastSummary
                        });
                    }
                }

            } catch (e: any) {
                logger.error('❌ Error consultando sesiones:', e);
                return res.status(500).json({
                    success: false,
                    error: 'Error consultando sesiones'
                });
            }

            // Calcular KPIs reales basados en las sesiones encontradas
            logger.info(`📊 Calculando KPIs para ${sessions.length} sesiones`);

            let summary: any = {
                states: {
                    states: [],
                    total_time_seconds: 0,
                    total_time_formatted: '00:00:00',
                    time_outside_station: 0,
                    time_outside_formatted: '00:00:00'
                },
                activity: {
                    km_total: 0,
                    driving_hours: 0,
                    driving_hours_formatted: '00:00:00',
                    rotativo_on_seconds: 0,
                    rotativo_on_percentage: 0,
                    rotativo_on_formatted: '00:00:00',
                    emergency_departures: 0,
                    average_speed: 0
                },
                stability: {
                    total_incidents: 0,
                    critical: 0,
                    moderate: 0,
                    light: 0
                },
                metadata: {
                    sesiones_analizadas: sessions.length,
                    fecha_calculo: new Date().toISOString()
                }
            };

            let timeOutside = 0;

            // Asegurar que el cálculo de estabilidad se ejecute siempre
            if (sessionIds.length > 0) {
                logger.info('🔍 Ejecutando cálculos con sesiones filtradas');
            } else {
                logger.warn('⚠️ No hay sessionIds, usando valores por defecto');
            }

            if (sessionIds.length > 0) {
                let totalTime = 0;
                let rotativoSeconds = 0;
                let emergencyDepartures = 0;

                try {
                    logger.info('🔑 Calculando estados operacionales agregados', { sessionIdsCount: sessionIds.length });

                    const rangeStart = dateFrom;
                    const rangeEndExclusive = dateToExclusive;

                    let dayBoundaries = buildDayBoundaries(rangeStart, rangeEndExclusive);
                    if (dayBoundaries.length === 0 && rangeStart && rangeEndExclusive) {
                        dayBoundaries = [{
                            start: rangeStart,
                            end: rangeEndExclusive,
                            localLabel: getLocalDateString(rangeStart)
                        }];
                    }

                    const rawSegments = await withPrismaReconnect(() => prisma.operational_state_segments.findMany({
                        where: {
                            sessionId: { in: sessionIds },
                            ...(rangeStart && rangeEndExclusive ? {
                                AND: [
                                    { startTime: { lt: rangeEndExclusive } },
                                    { endTime: { gt: rangeStart } }
                                ]
                            } : {})
                        },
                        select: {
                            sessionId: true,
                            clave: true,
                            startTime: true,
                            endTime: true,
                            Session: {
                                select: { vehicleId: true }
                            }
                        }
                    }));

                    const segmentsByVehicle = new Map<string, RawSegmentRecord[]>();
                    const vehiclesInRange = new Set<string>();

                    for (const session of sessions) {
                        if (session.vehicleId) {
                            vehiclesInRange.add(session.vehicleId);
                        }
                    }

                    for (const segment of rawSegments) {
                        const vehicleId = segment.Session?.vehicleId;
                        if (!vehicleId) {
                            continue;
                        }
                        vehiclesInRange.add(vehicleId);
                        if (!segmentsByVehicle.has(vehicleId)) {
                            segmentsByVehicle.set(vehicleId, []);
                        }
                        segmentsByVehicle.get(vehicleId)!.push({
                            vehicleId,
                            sessionId: segment.sessionId,
                            clave: segment.clave,
                            startTime: segment.startTime,
                            endTime: segment.endTime
                        });
                    }

                    const trackerStates = await loadVehicleStates(Array.from(vehiclesInRange));

                    const timelineAggregation = buildTimelineAggregation({
                        vehicles: Array.from(vehiclesInRange),
                        dayBoundaries,
                        segmentsByVehicle,
                        trackerStates,
                        ttlSeconds: KPI_CONTINUITY_TTL_SECONDS,
                        defaultKey: KPI_DEFAULT_KEY
                    });

                    timelineAggregation.perDayTotals.forEach(entry => {
                        const expectedSeconds = (entry.dayEnd.getTime() - entry.dayStart.getTime()) / 1000;
                        const coverageSeconds = entry.totalSeconds + entry.gapSeconds;
                        const delta = Math.abs(expectedSeconds - coverageSeconds);
                        const shouldWarn = entry.gapSeconds >= 600;
                        const shouldLog = shouldWarn || process.env.KPI_TIMELINE_DEBUG === 'true';
                        if (shouldLog) {
                            const logLevel: 'warn' | 'debug' = shouldWarn ? 'warn' : 'debug';
                            logger[logLevel]('🗓️ Validación diaria de timeline', {
                                vehicleId: entry.vehicleId,
                                day: entry.localLabel,
                                totalSeconds: entry.totalSeconds,
                                gapSeconds: entry.gapSeconds,
                                coverageSeconds,
                                expectedSeconds,
                                deltaSeconds: Math.round(delta)
                            });
                        }
                    });

                    const durations = timelineAggregation.durations;
                    const counts = timelineAggregation.counts;

                    // Calcular totalTime como suma de todas las claves (no suma de vehículos)
                    const sumOfAllKeys = KPI_KEYS.reduce((sum, clave) => sum + durations[clave], 0);
                    totalTime = sumOfAllKeys;

                    // Validar que la suma de claves coincida con el total del timeline
                    const timelineTotal = timelineAggregation.totalSeconds;
                    const diff = Math.abs(sumOfAllKeys - timelineTotal);
                    if (diff > 1) { // Tolerancia de 1 segundo por errores de redondeo
                        logger.warn('⚠️ Inconsistencia en suma de claves vs timeline total', {
                            sumOfAllKeys,
                            timelineTotal,
                            diff
                        });
                        // Usar la suma de claves como fuente de verdad
                        totalTime = sumOfAllKeys;
                    }

                    timeOutside = durations[2] + durations[3] + durations[5];

                    // ✅ MEJORA: Contar salidas de emergencia por transición (clave ≠2 → 2)
                    // En lugar de solo contar segmentos con clave 2
                    try {
                        const rawSegments = await withPrismaReconnect(() => prisma.operational_state_segments.findMany({
                            where: {
                                sessionId: { in: sessionIds },
                                ...(rangeStart && rangeEndExclusive ? {
                                    AND: [
                                        { startTime: { lt: rangeEndExclusive } },
                                        { endTime: { gt: rangeStart } }
                                    ]
                                } : {})
                            },
                            select: {
                                clave: true,
                                startTime: true
                            },
                            orderBy: [
                                { sessionId: 'asc' },
                                { startTime: 'asc' }
                            ]
                        }));

                        // Ordenar por timestamp y detectar transiciones
                        const sortedSegments = rawSegments.sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
                        let transitionCount = 0;
                        let previousClave: number | null = null;

                        for (const seg of sortedSegments) {
                            // Transición: clave anterior !== 2 && clave actual === 2
                            if (previousClave !== null && previousClave !== 2 && seg.clave === 2) {
                                transitionCount++;
                            }
                            previousClave = seg.clave;
                        }

                        emergencyDepartures = transitionCount;
                        logger.info('✅ Salidas de emergencia calculadas por transición', { count: emergencyDepartures });
                    } catch (transitionError: any) {
                        // Fallback: usar counts[2] si falla el cálculo por transición
                        emergencyDepartures = counts[2];
                        logger.warn('⚠️ Error calculando salidas por transición, usando counts[2]', { error: transitionError?.message });
                    }

                    // ✅ CORRECCIÓN CRÍTICA: Calcular tiempo rotativo desde muestras reales SOLO durante tiempo fuera de parque
                    // Los segmentos pueden tener rotativo OFF en Clave 3, así que usamos las muestras reales
                    // IMPORTANTE: Solo contar muestras rotativo durante tiempo fuera de parque (claves 2, 3, 5)
                    try {
                        // Obtener segmentos fuera de parque para filtrar muestras rotativo
                        const segmentosFueraParque = await withPrismaReconnect(() => prisma.operational_state_segments.findMany({
                            where: {
                                sessionId: { in: sessionIds },
                                clave: { in: [2, 3, 5] } // Solo claves fuera de parque
                            },
                            select: {
                                sessionId: true,
                                startTime: true,
                                endTime: true
                            }
                        }));

                        // Obtener todas las muestras rotativo
                        const rotativoData = await withPrismaReconnect(() => prisma.rotativoMeasurement.findMany({
                            where: { sessionId: { in: sessionIds } },
                            orderBy: { timestamp: 'asc' }
                        }));

                        // Filtrar muestras rotativo que están dentro de segmentos fuera de parque
                        // ✅ FIX: Usar Set para evitar contar muestras duplicadas
                        const muestrasContadas = new Set<string>();
                        let muestrasONFueraParque = 0;
                        const ROTATIVO_SAMPLE_INTERVAL = 15; // segundos por muestra

                        // ✅ FIX: Calcular tiempo total de segmentos fuera de parque para validación
                        let tiempoTotalSegmentos = 0;
                        for (const seg of segmentosFueraParque) {
                            const segStart = seg.startTime.getTime();
                            const segEnd = seg.endTime ? seg.endTime.getTime() : segStart;
                            tiempoTotalSegmentos += (segEnd - segStart) / 1000; // Convertir a segundos
                        }

                        for (const muestra of rotativoData) {
                            // Solo contar si está ON
                            if (muestra.state !== '1' && muestra.state !== '2') {
                                continue;
                            }

                            // ✅ FIX: Crear clave única para evitar duplicados
                            const muestraKey = `${muestra.sessionId}-${muestra.timestamp.getTime()}`;
                            if (muestrasContadas.has(muestraKey)) {
                                continue; // Ya contada
                            }

                            // Verificar si la muestra está dentro de algún segmento fuera de parque
                            const estaFueraParque = segmentosFueraParque.some(seg => {
                                if (seg.sessionId !== muestra.sessionId) {
                                    return false;
                                }
                                const muestraTime = muestra.timestamp.getTime();
                                const segStart = seg.startTime.getTime();
                                const segEnd = seg.endTime ? seg.endTime.getTime() : segStart;
                                // ✅ FIX: Validación más estricta (dentro del rango, no en los bordes)
                                return muestraTime > segStart && muestraTime < segEnd;
                            });

                            if (estaFueraParque) {
                                muestrasContadas.add(muestraKey);
                                muestrasONFueraParque++;
                            }
                        }

                        // Calcular tiempo rotativo desde muestras reales (solo fuera de parque)
                        rotativoSeconds = muestrasONFueraParque * ROTATIVO_SAMPLE_INTERVAL;

                        // ✅ FIX: Validar que rotativoSeconds no exceda tiempoFueraParque
                        // Si excede, usar el tiempo de los segmentos como máximo
                        const tiempoFueraParqueCalculado = durations[2] + durations[3] + durations[5];
                        if (rotativoSeconds > tiempoFueraParqueCalculado) {
                            logger.warn('⚠️ rotativoSeconds excede tiempoFueraParque, usando tiempo de segmentos como límite', {
                                rotativoSeconds,
                                tiempoFueraParqueCalculado,
                                tiempoTotalSegmentos,
                                muestrasONFueraParque,
                                diferencia: rotativoSeconds - tiempoFueraParqueCalculado
                            });
                            // Limitar a tiempoFueraParque como máximo
                            rotativoSeconds = Math.min(rotativoSeconds, tiempoFueraParqueCalculado);
                        }

                        logger.info('✅ Tiempo rotativo calculado desde muestras reales (solo fuera de parque)', {
                            muestrasONFueraParque,
                            rotativoSeconds,
                            tiempoFueraParqueCalculado,
                            tiempoTotalSegmentos,
                            totalMuestras: rotativoData.length,
                            segmentosFueraParque: segmentosFueraParque.length,
                            muestrasUnicas: muestrasContadas.size
                        });
                    } catch (rotativoError: any) {
                        logger.warn('⚠️ Error calculando rotativo desde muestras, usando fallback de segmentos', { error: rotativoError?.message });
                        // Fallback: usar segmentos (menos preciso)
                        rotativoSeconds = durations[2] + durations[3];
                    }

                    const states = KPI_KEYS.map(clave => ({
                        key: clave,
                        name: KPI_STATE_NAMES[clave],
                        duration_seconds: durations[clave],
                        duration_formatted: formatDuration(durations[clave]),
                        count: counts[clave]
                    }));

                    summary.states = {
                        states,
                        total_time_seconds: totalTime,
                        total_time_formatted: formatDuration(totalTime),
                        time_outside_station: timeOutside,
                        time_outside_formatted: formatDuration(timeOutside)
                    };

                    const coverageGapSeconds = timelineAggregation.totalGapSeconds;
                    const vehiclesWithGaps = Array.from(timelineAggregation.gapSecondsByVehicle.entries())
                        .filter(([, seconds]) => seconds > 0)
                        .map(([vehicleId, seconds]) => ({
                            vehicleId,
                            gap_seconds: seconds,
                            gap_formatted: formatDuration(seconds)
                        }));

                    summary.metadata = {
                        ...summary.metadata,
                        coverage_gap_seconds: coverageGapSeconds,
                        coverage_gap_formatted: formatDuration(coverageGapSeconds),
                        vehicles_con_gap: vehiclesWithGaps
                    };

                    logger.info(`✅ Estados agregados calculados`, {
                        totalTimeSeconds: totalTime,
                        timeOutsideSeconds: timeOutside,
                        coverageGapSeconds: timelineAggregation.totalGapSeconds
                    });

                    // -----------------------------------------------------------------
                    // Métricas de actividad
                    // ✅ CORRECCIÓN CRÍTICA: Usar daily-summary validado en lugar de segmentos rotos
                    // -----------------------------------------------------------------
                    logger.info('📈 Calculando métricas de actividad usando daily-summary validado');

                    const parseNumber = (value: any): number => {
                        if (value === null || value === undefined) return 0;
                        const asNumber = Number(value);
                        return Number.isFinite(asNumber) ? asNumber : 0;
                    };

                    // ✅ NUEVO: Obtener valores validados desde daily-summary
                    // Esto usa la misma lógica validada en FASE 10.3 y FASE 11
                    let kmTotal = 0;
                    // ✅ CORRECCIÓN CRÍTICA: NO usar drivingSeconds desde GPS (solo movimiento)
                    // Usaremos timeOutside (tiempo fuera de parque) como tiempo de operación
                    let drivingSeconds = 0;

                    try {
                        // Obtener resúmenes diarios usando la misma lógica que getDailySummary
                        const dailySummaries = await calculateDailySummariesForKPIs({
                            organizationId,
                            vehicleIds,
                            dateFrom,
                            dateToExclusive,
                            sessionIds
                        });

                        // Agregar distancias de todos los días (la distancia desde GPS está correcta)
                        kmTotal = dailySummaries.reduce((sum, d) => sum + (d.totalDistanceKm || 0), 0);
                        // ⚠️ NO usar totalDurationSeconds aquí - es solo tiempo en movimiento
                        // Usaremos timeOutside (claves 2+3+5) como tiempo de operación

                        logger.info('✅ Distancia desde daily-summary validado', {
                            kmTotal: Math.round(kmTotal * 10) / 10,
                            daysCount: dailySummaries.length
                        });
                    } catch (dailySummaryError: any) {
                        logger.warn('⚠️ Error obteniendo daily-summary, usando fallback GPS', {
                            error: dailySummaryError?.message
                        });
                        // Fallback: calcular desde GPS (misma lógica que antes)
                        kmTotal = 0;
                    }

                    // ✅ CORRECCIÓN CRÍTICA: Usar tiempo fuera de parque como tiempo de operación
                    // NO usar tiempo de movimiento desde GPS (solo cuenta velocidad > 2 km/h)
                    // El tiempo fuera de parque (claves 2+3+5) es el tiempo real de operación
                    // Esto incluye: conducción, emergencia parado, regreso
                    // timeOutside ya está calculado arriba: durations[2] + durations[3] + durations[5]
                    drivingSeconds = timeOutside;

                    logger.info('✅ Tiempo de operación (fuera de parque) usado para KPIs', {
                        drivingSeconds,
                        timeOutside,
                        durations: {
                            clave2: durations[2],
                            clave3: durations[3],
                            clave5: durations[5]
                        }
                    });

                    // ✅ MEJORA: Eliminar matchedDistance completamente, usar siempre cálculo desde GPS con smoothing
                    if (kmTotal <= 0 || drivingSeconds <= 0) {
                        try {
                            const gpsWhere: any = {
                                sessionId: { in: sessionIds },
                                Session: { organizationId }
                            };

                            if (dateFrom && dateToExclusive) {
                                gpsWhere.timestamp = {
                                    gte: dateFrom,
                                    lt: dateToExclusive
                                };
                            }

                            const gpsPoints = await withPrismaReconnect(() => prisma.gpsMeasurement.findMany({
                                where: gpsWhere,
                                select: {
                                    sessionId: true,
                                    timestamp: true,
                                    latitude: true,
                                    longitude: true,
                                    speed: true,
                                    satellites: true
                                },
                                orderBy: [
                                    { sessionId: 'asc' },
                                    { timestamp: 'asc' }
                                ]
                            }));

                            const MAX_POINTS_ALLOWED = 200_000;
                            if (gpsPoints.length > MAX_POINTS_ALLOWED) {
                                logger.warn('Cálculo GPS abortado: demasiados puntos a procesar', {
                                    puntos: gpsPoints.length,
                                    limite: MAX_POINTS_ALLOWED,
                                    rango: { from, to }
                                });
                            } else {
                                // ✅ MEJORA: Usar calculadora de distancia con smoothing
                                const { calculateDistanceFromGPS } = await import('../utils/distanceCalculator');

                                // ✅ AJUSTE: Alpha 0.6 para reducir menos (alpha 0.3 era demasiado agresivo, -46%)
                                const distanceResult = calculateDistanceFromGPS(gpsPoints, {
                                    enableSmoothing: true,
                                    smoothingAlpha: 0.6
                                });

                                const fallbackKm = distanceResult.totalDistanceKm;

                                // Calcular tiempo de conducción desde GPS (tiempo en movimiento)
                                const MOVING_THRESHOLD_KMH = 2;
                                const MAX_REASONABLE_SPEED_KMH = 160;
                                const MAX_POINT_GAP_SECONDS = 90;

                                let fallbackDrivingSeconds = 0;
                                let previousPoint: typeof gpsPoints[number] | null = null;

                                for (const point of gpsPoints) {
                                    if (!point || typeof point.latitude !== 'number' || typeof point.longitude !== 'number') {
                                        continue;
                                    }

                                    // Aplicar mismos filtros que distancia
                                    const coordsValid = point.latitude >= 40.15 && point.latitude <= 40.80 &&
                                        point.longitude >= -4.10 && point.longitude <= -3.30 &&
                                        point.latitude !== 0 && point.longitude !== 0;
                                    const satellitesCount = typeof point.satellites === 'number' ? point.satellites : null;
                                    const satellitesValid = satellitesCount === null || satellitesCount >= 4;
                                    const speedValid = !point.speed || point.speed <= MAX_REASONABLE_SPEED_KMH;

                                    if (!coordsValid || !satellitesValid || !speedValid) {
                                        continue;
                                    }

                                    if (previousPoint && previousPoint.sessionId !== point.sessionId) {
                                        previousPoint = point;
                                        continue;
                                    }

                                    if (previousPoint) {
                                        const deltaSeconds = Math.min(
                                            MAX_POINT_GAP_SECONDS,
                                            Math.max(0, Math.floor((point.timestamp.getTime() - previousPoint.timestamp.getTime()) / 1000))
                                        );

                                        if (deltaSeconds > 0) {
                                            const toRad = (deg: number) => (deg * Math.PI) / 180;
                                            const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
                                                const R = 6371;
                                                const dLat = toRad(lat2 - lat1);
                                                const dLon = toRad(lon2 - lon1);
                                                const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
                                                    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
                                                    Math.sin(dLon / 2) * Math.sin(dLon / 2);
                                                const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                                                return R * c;
                                            };

                                            const segmentKm = haversineKm(previousPoint.latitude, previousPoint.longitude, point.latitude, point.longitude);

                                            if (segmentKm <= 10) {
                                                const segmentSpeed = deltaSeconds > 0 ? (segmentKm / (deltaSeconds / 3600)) : 0;
                                                if (Number.isFinite(segmentSpeed) && segmentSpeed > 0) {
                                                    const clampedSpeed = Math.min(MAX_REASONABLE_SPEED_KMH, Math.max(0, segmentSpeed));
                                                    if (clampedSpeed >= MOVING_THRESHOLD_KMH) {
                                                        fallbackDrivingSeconds += deltaSeconds;
                                                    }
                                                }
                                            }
                                        }
                                    }

                                    previousPoint = point;
                                }

                                // ✅ MEJORA: Usar SIEMPRE cálculo desde GPS (eliminado matchedDistance)
                                kmTotal = fallbackKm;
                                logger.info('✅ Usando distancia calculada desde GPS con smoothing', {
                                    kmTotal: Math.round(kmTotal * 10) / 10,
                                    stats: distanceResult.stats
                                });

                                if (drivingSeconds <= 0 && fallbackDrivingSeconds > 0) {
                                    drivingSeconds = fallbackDrivingSeconds;
                                }

                                if (fallbackKm > 0 || fallbackDrivingSeconds > 0) {
                                    logger.info('Actividad calculada usando GPS con smoothing', {
                                        kmTotalFinal: Math.round(kmTotal * 10) / 10,
                                        drivingSecondsFinal: drivingSeconds
                                    });
                                }
                            }
                        } catch (gpsError: any) {
                            logger.warn('No se pudo calcular distancia desde GPS', { error: gpsError?.message });
                        }
                    }

                    // ✅ CORRECCIÓN CRÍTICA: Velocidad promedio sobre tiempo fuera de parque
                    // NO sobre tiempo de movimiento (que subestima el tiempo real)
                    // La velocidad promedio debe ser: distancia / tiempo fuera de parque
                    // Esto da una velocidad más realista (incluye paradas, esperas, etc.)
                    const averageSpeed = drivingSeconds > 0 && kmTotal > 0
                        ? kmTotal / (drivingSeconds / 3600)
                        : 0;

                    // ✅ CORRECCIÓN CRÍTICA: Porcentaje rotativo sobre tiempo fuera de parque (claves 2 + 3 + 5)
                    // No sobre tiempo total, porque el rotativo solo se usa fuera de parque
                    const tiempoFueraParque = durations[2] + durations[3] + durations[5];
                    
                    // ✅ FIX: Validar que rotativoSeconds no exceda tiempoFueraParque (imposible físicamente)
                    // Si excede, clamp a 100% y loggear el error para diagnóstico
                    let rotativoPercentage = 0;
                    if (tiempoFueraParque > 0) {
                        const rawPercentage = (rotativoSeconds / tiempoFueraParque) * 100;
                        
                        // Validar razonabilidad: el rotativo no puede estar encendido más tiempo del que el vehículo está fuera de parque
                        if (rawPercentage > 100) {
                            logger.error('⚠️ Porcentaje rotativo > 100% detectado (error en cálculo)', {
                                rotativoSeconds,
                                tiempoFueraParque,
                                porcentajeRaw: rawPercentage,
                                muestrasONFueraParque: rotativoSeconds / 15, // Aproximado
                                durations: {
                                    clave2: durations[2],
                                    clave3: durations[3],
                                    clave5: durations[5]
                                }
                            });
                            // Clamp a 100% como máximo razonable
                            rotativoPercentage = 100;
                        } else if (rawPercentage < 0) {
                            logger.warn('⚠️ Porcentaje rotativo < 0% detectado', {
                                rotativoSeconds,
                                tiempoFueraParque,
                                porcentajeRaw: rawPercentage
                            });
                            rotativoPercentage = 0;
                        } else {
                            rotativoPercentage = rawPercentage;
                        }
                    }

                    summary.activity = {
                        km_total: Math.round(kmTotal * 10) / 10,
                        driving_hours: Math.round((drivingSeconds / 3600) * 10) / 10,
                        driving_hours_formatted: formatDuration(drivingSeconds),
                        rotativo_on_seconds: Math.round(rotativoSeconds),
                        rotativo_on_percentage: Math.round(rotativoPercentage * 10) / 10,
                        rotativo_on_formatted: formatDuration(rotativoSeconds),
                        emergency_departures: emergencyDepartures,
                        average_speed: Math.round(averageSpeed * 10) / 10
                    };

                    logger.info('✅ Actividad calculada', {
                        km_total: summary.activity.km_total,
                        driving_seconds: drivingSeconds,
                        rotativo_seconds: rotativoSeconds,
                        average_speed: summary.activity.average_speed,
                        emergency_departures: emergencyDepartures
                    });
                    mark('activityCalculated');

                } catch (error) {
                    logger.error('❌ Error calculando estados u actividad:', error);
                }

                try {
                    // Calcular métricas de estabilidad
                    logger.info('⚖️ Calculando métricas de estabilidad');

                    // Obtener eventos con datos relacionados usando Prisma ORM
                    logger.info(`🔍 Obteniendo eventos para ${sessionIds.length} sesiones`);

                    const eventWhere: any = {
                        Session: {
                            organizationId
                        }
                    };

                    if (sessionIds.length > 0) {
                        eventWhere.session_id = { in: sessionIds };
                    }

                    if (dateFrom && dateToExclusive) {
                        eventWhere.timestamp = {
                            gte: dateFrom,
                            lt: dateToExclusive
                        };
                    }

                    if (vehicleIds && vehicleIds.length > 0) {
                        eventWhere.Session.vehicleId = { in: vehicleIds };
                    }

                    const typeMap: Record<string, string> = {
                        'dangerous_drift': 'Derrape Peligroso',
                        'rollover_risk': 'Riesgo de Vuelco',
                        'hard_braking': 'Frenada Brusca',
                        'sharp_turn': 'Giro Brusco',
                        'excessive_acceleration': 'Aceleración Excesiva',
                        'high_lateral_g': 'Fuerza Lateral Alta',
                        'stability_loss': 'Pérdida de Estabilidad'
                    };

                    const eventFilters: Prisma.Sql[] = [Prisma.sql`s."organizationId" = ${organizationId}`];
                    if (dateFrom && dateToExclusive) {
                        eventFilters.push(Prisma.sql`se."timestamp" >= ${dateFrom}`);
                        eventFilters.push(Prisma.sql`se."timestamp" < ${dateToExclusive}`);
                    }
                    if (vehicleIds && vehicleIds.length > 0) {
                        const vehicleList = Prisma.join(vehicleIds.map(id => Prisma.sql`${id}`), ', ');
                        eventFilters.push(Prisma.sql`s."vehicleId" = ANY(ARRAY[${vehicleList}]::text[])`);
                    }
                    if (sessionIds.length > 0) {
                        const sessionList = Prisma.join(sessionIds.map(id => Prisma.sql`${id}`), ', ');
                        eventFilters.push(Prisma.sql`se."session_id" = ANY(ARRAY[${sessionList}]::text[])`);
                    }
                    const whereClauseSql = eventFilters.length > 0
                        ? Prisma.join(eventFilters, ' AND ')
                        : Prisma.sql`TRUE`;

                    // ✅ CORREGIDO: Para conteos de KPIs, NO deduplicar eventos
                    // La deduplicación solo se aplica a eventos_detallados para evitar listas muy largas
                    // Pero los conteos (total_incidents, critical, moderate, light) deben ser exactos
                    const eventsQuery = Prisma.sql`
                        SELECT
                            se."session_id",
                            se."timestamp" AS bucket,
                            se.type,
                            se.severity,
                            s."vehicleId",
                            s."startTime" AS session_start,
                            COALESCE(
                                NULLIF(se.details->>'si', '')::numeric,
                                NULLIF(se.details#>>'{valores,si}', '')::numeric
                            ) AS raw_si,
                            v.identifier AS vehicle_identifier,
                            v.name AS vehicle_name
                        FROM stability_events se
                        JOIN "Session" s ON se."session_id" = s.id
                        JOIN "Vehicle" v ON v.id = s."vehicleId"
                        WHERE ${whereClauseSql}
                        ORDER BY se."timestamp" DESC
                    `;

                    // Query con deduplicación SOLO para eventos_detallados (listado)
                    const dedupQueryForDetails = Prisma.sql`
                        WITH base AS (
                            SELECT
                                se."session_id",
                                se."timestamp",
                                se.type,
                                se.severity,
                                s."vehicleId",
                                s."startTime" AS session_start,
                                COALESCE(
                                    NULLIF(se.details->>'si', '')::numeric,
                                    NULLIF(se.details#>>'{valores,si}', '')::numeric
                                ) AS raw_si,
                                floor(EXTRACT(EPOCH FROM se."timestamp") / 10) AS bucket_key,
                                ROW_NUMBER() OVER (
                                    PARTITION BY se."session_id", se.type, floor(EXTRACT(EPOCH FROM se."timestamp") / 10)
                                    ORDER BY
                                        CASE
                                            WHEN se.severity ILIKE '%cri%' OR se.severity ILIKE '%grav%' THEN 1
                                            WHEN se.severity ILIKE '%mod%' THEN 2
                                            ELSE 3
                                        END,
                                        se."timestamp"
                                ) AS rn
                            FROM stability_events se
                            JOIN "Session" s ON se."session_id" = s.id
                            WHERE ${whereClauseSql}
                        )
                        SELECT
                            b."session_id",
                            to_timestamp(b.bucket_key * 10) AS bucket,
                            b.type,
                            b.severity,
                            b.raw_si,
                            v.identifier AS vehicle_identifier,
                            v.name AS vehicle_name,
                            b.session_start
                        FROM base b
                        JOIN "Vehicle" v ON v.id = b."vehicleId"
                        WHERE b.rn = 1
                        ORDER BY bucket DESC
                    `;

                    // ✅ CORREGIDO: Obtener TODOS los eventos para conteos exactos
                    const allEvents = await prisma.$queryRaw<Array<{
                        session_id: string;
                        bucket: Date;
                        type: string | null;
                        severity: string | null;
                        raw_si: number | null;
                        vehicle_identifier: string | null;
                        vehicle_name: string | null;
                        session_start: Date | null;
                    }>>(eventsQuery);

                    // Obtener eventos deduplicados SOLO para el listado detallado
                    const dedupEvents = await prisma.$queryRaw<Array<{
                        session_id: string;
                        bucket: Date;
                        type: string | null;
                        severity: string | null;
                        raw_si: number | null;
                        vehicle_identifier: string | null;
                        vehicle_name: string | null;
                        session_start: Date | null;
                    }>>(dedupQueryForDetails);

                    const eventsByType: Record<string, number> = {};
                    const eventsBySeverity: Record<string, any[]> = {
                        critical: [],
                        moderate: [],
                        light: []
                    };
                    const severityCounters = {
                        critical: 0,
                        moderate: 0,
                        light: 0
                    };
                    const MAX_EVENTS_PER_SEVERITY = Number.MAX_SAFE_INTEGER;

                    // ✅ CORREGIDO: Usar TODOS los eventos para conteos, no solo los deduplicados
                    const fallbackSiMap = await buildFallbackSiMap(allEvents);

                    let totalIncidents = 0;
                    let critical = 0;
                    let moderate = 0;
                    let light = 0;
                    let skippedForMissingSi = 0;

                    // Contar TODOS los eventos (sin deduplicación) para KPIs exactos
                    for (const event of allEvents) {
                        let normalizedSi = normalizeSi(event.raw_si);

                        if (normalizedSi === null || normalizedSi === 0) {
                            const fallbackValue = fallbackSiMap.get(makeFallbackKey(event.session_id, event.bucket));
                            if (fallbackValue !== undefined) {
                                normalizedSi = fallbackValue;
                            }
                        }

                        if (normalizedSi === null || normalizedSi === 0) {
                            logger.warn('⚠️ Evento sin SI válido, se omite en métricas', {
                                sessionId: event.session_id,
                                bucket: event.bucket.toISOString(),
                                rawSi: event.raw_si
                            });
                            skippedForMissingSi += 1;
                            continue;
                        }

                        if (normalizedSi >= 0.50) {
                            continue; // Fuera de rango: no debería contarse como incidencia
                        }

                        totalIncidents += 1;

                        const bucketKey = normalizedSi < 0.20 ? 'critical' : normalizedSi < 0.35 ? 'moderate' : 'light';

                        if (bucketKey === 'critical') critical += 1;
                        else if (bucketKey === 'moderate') moderate += 1;
                        else light += 1;

                        const typeReadable = getReadableType(event.type, typeMap);
                        eventsByType[typeReadable] = (eventsByType[typeReadable] || 0) + 1;

                        if (severityCounters[bucketKey] < MAX_EVENTS_PER_SEVERITY) {
                            eventsBySeverity[bucketKey].push({
                                session_id: event.session_id,
                                vehicle_identifier: event.vehicle_identifier || 'N/A',
                                vehicle_name: event.vehicle_name || '',
                                session_date: event.session_start,
                                tipo: typeReadable,
                                si: Number(normalizedSi.toFixed(3)),
                                timestamp: event.bucket
                            });
                            severityCounters[bucketKey] += 1;
                        }
                    }

                    const withoutSi = Math.max(skippedForMissingSi, 0);

                    summary.stability = {
                        total_incidents: totalIncidents,
                        critical,
                        moderate,
                        light,
                        por_tipo: eventsByType,
                        eventos_detallados: eventsBySeverity
                    };

                    logger.info('✅ Estabilidad calculada correctamente', {
                        totalIncidents,
                        critical,
                        moderate,
                        light,
                        eventosSinIndice: withoutSi
                    });

                } catch (e: any) {
                    logger.error('❌ Error calculando métricas de estabilidad:', e);
                    logger.error('❌ Stack trace:', e.stack);
                    // Asegurar que stability tenga valores por defecto
                    summary.stability = {
                        total_incidents: 0,
                        critical: 0,
                        moderate: 0,
                        light: 0
                    };
                }
            }

            // El cálculo de estabilidad ya se hizo arriba, no duplicar

            // Calcular quality metrics (índice de estabilidad)
            try {
                logger.info('📊 Calculando quality metrics');
                const siAggregate = await withPrismaReconnect(() => prisma.stabilityMeasurement.aggregate({
                    where: { sessionId: { in: sessionIds } },
                    _avg: { si: true },
                    _count: { si: true }
                }));

                const indicePromedio = normalizeSi(siAggregate._avg.si || 0) || 0;
                const totalMuestras = siAggregate._count.si || 0;

                let calificacion = 'DEFICIENTE';
                let estrellas = '⭐⭐';

                if (indicePromedio >= 0.90) {
                    calificacion = 'EXCELENTE';
                    estrellas = '⭐⭐⭐⭐⭐';
                } else if (indicePromedio >= 0.85) {
                    calificacion = 'BUENA';
                    estrellas = '⭐⭐⭐⭐';
                } else if (indicePromedio >= 0.75) {
                    calificacion = 'REGULAR';
                    estrellas = '⭐⭐⭐';
                }

                summary.quality = {
                    indice_promedio: indicePromedio,
                    calificacion,
                    estrellas,
                    total_muestras: totalMuestras
                };

                logger.info(`✅ Quality calculado: SI=${indicePromedio.toFixed(3)}, ${calificacion} ${estrellas}`);
            } catch (e: any) {
                logger.error('❌ Error calculando quality metrics:', e);
                summary.quality = {
                    indice_promedio: 0,
                    calificacion: 'N/A',
                    estrellas: '',
                    total_muestras: 0
                };
            }

            if (!force) {
                try {
                    kpiCacheService.set(cacheFilters, summary);
                    logger.debug('💾 KPIs summary almacenado en cache', { cacheKey });
                } catch (cacheError: any) {
                    logger.warn('⚠️ No se pudo almacenar KPIs en cache', {
                        cacheKey,
                        error: cacheError?.message
                    });
                }
            }

            logger.info('✅ Enviando respuesta con KPIs calculados');
            flushTimings('full-summary');
            return res.json({
                success: true,
                data: summary
            });

        } catch (error: any) {
            logger.error('Error obteniendo resumen de KPIs:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
            logger.error('⏱️ KPIs summary timings error', {
                totalMs: Math.round(performance.now() - requestStart),
                timings
            });
        }
    });

/**
 * GET /api/v1/kpis/ingestion-summary
 * Resumen de ingesta por sesión (solo lectura) con conteos de mediciones
 */
router.get('/ingestion-summary', authenticate, async (req: Request, res: Response) => {
    try {
        const organizationId = (req as any).user?.organizationId;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID not found'
            });
        }

        const from = req.query.from as string;
        const to = req.query.to as string;
        const vehicleIdsRaw = req.query['vehicleIds[]'] || req.query.vehicleIds;
        const vehicleIds = vehicleIdsRaw
            ? (Array.isArray(vehicleIdsRaw) ? vehicleIdsRaw : [vehicleIdsRaw]) as string[]
            : undefined;

        const sessionsWhere: any = { organizationId };
        if (from && to) {
            sessionsWhere.startTime = {
                gte: new Date(from),
                lte: new Date(to)
            };
        }
        if (vehicleIds && vehicleIds.length > 0) {
            sessionsWhere.vehicleId = { in: vehicleIds };
        }

        const sessions = await prisma.session.findMany({
            where: sessionsWhere,
            select: { id: true, vehicleId: true, startTime: true, endTime: true }
        });

        // Calcular conteos por sesión (serie de consultas por sesión; si el dataset crece, optimizar con groupBy)
        const results = [] as Array<{
            sessionId: string;
            vehicleId: string;
            startTime: Date | null;
            endTime: Date | null;
            gpsCount: number;
            stabilityCount: number;
            rotativoCount: number;
        }>;

        for (const s of sessions) {
            const [gpsCount, stabilityCount, rotativoCount] = await Promise.all([
                prisma.gpsMeasurement.count({ where: { sessionId: s.id } }),
                prisma.stabilityMeasurement.count({ where: { sessionId: s.id } }),
                prisma.rotativoMeasurement.count({ where: { sessionId: s.id } })
            ]);

            results.push({
                sessionId: s.id,
                vehicleId: s.vehicleId,
                startTime: s.startTime,
                endTime: s.endTime,
                gpsCount,
                stabilityCount,
                rotativoCount
            });
        }

        const totals = results.reduce((acc, r) => {
            acc.sessions += 1;
            acc.gps += r.gpsCount;
            acc.stability += r.stabilityCount;
            acc.rotativo += r.rotativoCount;
            return acc;
        }, { sessions: 0, gps: 0, stability: 0, rotativo: 0 });

        logger.info('[IngestionSummary] Resumen generado', {
            organizationId,
            sessions: totals.sessions,
            gps: totals.gps,
            stability: totals.stability,
            rotativo: totals.rotativo
        });

        res.json({
            success: true,
            data: {
                totals,
                sessions: results
            }
        });
    } catch (error: any) {
        logger.error('Error obteniendo resumen de ingesta:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * GET /api/v1/kpis/states
 * Retorna resumen de estados (claves 0-5) con datos reales usando keyCalculator
 */
router.get('/states', authenticate, async (req: Request, res: Response) => {
    try {
        const organizationId = (req as any).user?.organizationId;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID not found'
            });
        }

        // Extraer filtros de la query
        const from = req.query.from as string;
        const to = req.query.to as string;
        const vehicleIds = req.query['vehicleIds[]']
            ? (Array.isArray(req.query['vehicleIds[]'])
                ? req.query['vehicleIds[]']
                : [req.query['vehicleIds[]']]) as string[]
            : undefined;

        logger.info('Obteniendo estados con filtros', { from, to, vehicleIds });

        // Construir filtros para sesiones
        const sessionsWhere: any = { organizationId };

        if (from && to) {
            sessionsWhere.startTime = {
                gte: new Date(from),
                lte: new Date(to)
            };
        }

        if (vehicleIds && vehicleIds.length > 0) {
            sessionsWhere.vehicleId = { in: vehicleIds };
        }

        // Obtener sesiones que coincidan con los filtros

        const sessions = await prisma.session.findMany({
            where: sessionsWhere,
            select: { id: true }
        });

        const sessionIds = sessions.map(s => s.id);

        logger.info(`Calculando timeline para ${sessionIds.length} sesiones en /states`);

        let dateFrom: Date | undefined;
        let dateToExclusive: Date | undefined;

        if (from && to) {
            dateFrom = new Date(from);
            const toDate = new Date(to);
            dateToExclusive = new Date(toDate.getTime());
            dateToExclusive.setDate(dateToExclusive.getDate() + 1);
        }

        const rawSegments = await prisma.operational_state_segments.findMany({
            where: {
                sessionId: { in: sessionIds }
            },
            select: {
                sessionId: true,
                clave: true,
                startTime: true,
                endTime: true,
                Session: {
                    select: { vehicleId: true, startTime: true, endTime: true }
                }
            }
        });

        if (!dateFrom || !dateToExclusive) {
            const sortedByStart = [...rawSegments]
                .filter(seg => seg.startTime)
                .sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
            const sortedByEnd = [...rawSegments]
                .filter(seg => (seg.endTime ?? seg.startTime))
                .sort((a, b) => (a.endTime ?? a.startTime).getTime() - (b.endTime ?? b.startTime).getTime());

            if (!dateFrom && sortedByStart.length > 0) {
                dateFrom = sortedByStart[0].startTime;
            }

            if (!dateToExclusive && sortedByEnd.length > 0) {
                const lastEnd = sortedByEnd[sortedByEnd.length - 1].endTime ?? sortedByEnd[sortedByEnd.length - 1].startTime;
                dateToExclusive = new Date(lastEnd.getTime() + 1000);
            }
        }

        let dayBoundaries = buildDayBoundaries(dateFrom, dateToExclusive);
        if (dayBoundaries.length === 0 && dateFrom && dateToExclusive) {
            dayBoundaries = [{
                start: dateFrom,
                end: dateToExclusive,
                localLabel: getLocalDateString(dateFrom)
            }];
        }

        const segmentsByVehicle = new Map<string, RawSegmentRecord[]>();
        const vehiclesInRange = new Set<string>();

        for (const segment of rawSegments) {
            const vehicleId = segment.Session?.vehicleId;
            if (!vehicleId) {
                continue;
            }
            vehiclesInRange.add(vehicleId);
            if (!segmentsByVehicle.has(vehicleId)) {
                segmentsByVehicle.set(vehicleId, []);
            }
            segmentsByVehicle.get(vehicleId)!.push({
                vehicleId,
                sessionId: segment.sessionId,
                clave: segment.clave,
                startTime: segment.startTime,
                endTime: segment.endTime
            });
        }

        const trackerStates = await loadVehicleStates(Array.from(vehiclesInRange));

        const timelineAggregation = buildTimelineAggregation({
            vehicles: Array.from(vehiclesInRange),
            dayBoundaries,
            segmentsByVehicle,
            trackerStates,
            ttlSeconds: KPI_CONTINUITY_TTL_SECONDS,
            defaultKey: KPI_DEFAULT_KEY
        });

        const durations = timelineAggregation.durations;
        const counts = timelineAggregation.counts;

        // Calcular totalTime como suma de todas las claves (no suma de vehículos)
        const sumOfAllKeys = KPI_KEYS.reduce((sum, clave) => sum + durations[clave], 0);
        const timelineTotal = timelineAggregation.totalSeconds;
        const diff = Math.abs(sumOfAllKeys - timelineTotal);
        if (diff > 1) { // Tolerancia de 1 segundo por errores de redondeo
            logger.warn('⚠️ Inconsistencia en suma de claves vs timeline total', {
                sumOfAllKeys,
                timelineTotal,
                diff
            });
        }
        const totalTime = sumOfAllKeys; // Usar la suma de claves como fuente de verdad
        const timeOutside = durations[2] + durations[3] + durations[5];

        const states = {
            states: KPI_KEYS.map(clave => ({
                key: clave,
                name: KPI_STATE_NAMES[clave],
                duration_seconds: durations[clave],
                duration_formatted: formatDuration(durations[clave]),
                count: counts[clave]
            })),
            total_time_seconds: totalTime,
            total_time_formatted: formatDuration(totalTime),
            time_outside_station: timeOutside,
            time_outside_formatted: formatDuration(timeOutside)
        };

        logger.info('Estados calculados correctamente', {
            total_time: states.total_time_formatted,
            clave2: states.states[2].duration_formatted,
            clave5: states.states[4].duration_formatted
        });

        res.json({
            success: true,
            data: states
        });
    } catch (error: any) {
        logger.error('Error obteniendo estados:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * Helper function para formatear segundos a HH:MM:SS
 */
function formatSeconds(seconds: number): string {
    const totalSeconds = Math.max(0, Math.floor(seconds));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function getLocalDateString(date: Date): string {
    return kpiDateFormatter.format(date);
}

function getUtcMidnightForLocalDate(localDate: string): Date {
    const [year, month, day] = localDate.split('-').map(Number);
    const approximateUtc = new Date(Date.UTC(year, month - 1, day));
    const offset = getTimezoneOffsetMilliseconds(approximateUtc);
    return new Date(approximateUtc.getTime() - offset);
}

function incrementLocalDate(localDate: string): string {
    const [year, month, day] = localDate.split('-').map(Number);
    const tentative = new Date(Date.UTC(year, month - 1, day, 12));
    tentative.setUTCDate(tentative.getUTCDate() + 1);
    return kpiDateFormatter.format(tentative);
}

function addLocalDays(utcDate: Date, days: number): Date {
    let local = getLocalDateString(utcDate);
    let result = utcDate;
    for (let i = 0; i < days; i++) {
        local = incrementLocalDate(local);
        result = getUtcMidnightForLocalDate(local);
    }
    return result;
}

function buildDayBoundaries(dateFrom?: Date, dateToExclusive?: Date): DayBoundary[] {
    if (!dateFrom || !dateToExclusive || dateFrom >= dateToExclusive) {
        return [];
    }

    const boundaries: DayBoundary[] = [];
    let cursor = getUtcMidnightForLocalDate(getLocalDateString(dateFrom));

    if (cursor < dateFrom) {
        cursor = dateFrom;
    }

    while (cursor < dateToExclusive) {
        const localLabel = getLocalDateString(cursor);
        let next = addLocalDays(cursor, 1);
        if (next <= cursor) {
            next = new Date(cursor.getTime() + 24 * 3600 * 1000);
        }
        const dayStart = cursor < dateFrom ? dateFrom : cursor;
        const dayEnd = next > dateToExclusive ? dateToExclusive : next;
        boundaries.push({ start: dayStart, end: dayEnd, localLabel });
        cursor = next;
    }

    return boundaries;
}

function getTimezoneOffsetMilliseconds(date: Date): number {
    const parts = kpiDateTimeFormatter.formatToParts(date);
    const map: Record<string, string> = {};
    for (const part of parts) {
        if (part.type !== 'literal') {
            map[part.type] = part.value;
        }
    }
    const year = Number(map.year);
    const month = Number(map.month);
    const day = Number(map.day);
    const hour = Number(map.hour);
    const minute = Number(map.minute);
    const second = Number(map.second);
    const asUtc = Date.UTC(year, month - 1, day, hour, minute, second);
    return asUtc - date.getTime();
}

function isSegmentOverlapping(segment: RawSegmentRecord, start: Date, end: Date): boolean {
    const segStart = segment.startTime;
    const segEnd = segment.endTime ?? segment.startTime;
    return segStart < end && segEnd > start;
}

function clipSegmentToBoundary(segment: RawSegmentRecord, start: Date, end: Date): { start: Date; end: Date } | null {
    const segStart = segment.startTime > start ? segment.startTime : start;
    const segEndRaw = segment.endTime ?? segment.startTime;
    const segEnd = segEndRaw < end ? segEndRaw : end;
    if (segEnd <= segStart) {
        return null;
    }
    return { start: segStart, end: segEnd };
}

function determineFillKey(
    currentKey: OperationalKey | null,
    lastObservedAt: Date | null,
    gapStart: Date,
    ttlSeconds: number,
    defaultKey: OperationalKey
): FillDecision {
    if (currentKey === null || !lastObservedAt || lastObservedAt > gapStart) {
        return {
            key: defaultKey,
            isGap: true
        };
    }

    const diffSeconds = (gapStart.getTime() - lastObservedAt.getTime()) / 1000;
    const keySpecificTtl = KPI_KEY_TTLS[currentKey] ?? ttlSeconds;
    const ttlForKey = Math.min(ttlSeconds, keySpecificTtl);

    if (diffSeconds <= ttlForKey) {
        return {
            key: currentKey,
            isGap: false
        };
    }

    return {
        key: currentKey,
        isGap: true
    };
}

function buildDailyTimelineForVehicle(params: {
    vehicleId: string;
    dayStart: Date;
    dayEnd: Date;
    segments: RawSegmentRecord[];
    initialKey: OperationalKey | null;
    lastObservedAt: Date | null;
    ttlSeconds: number;
    defaultKey: OperationalKey;
}): { timeline: TimelineSegmentEntry[]; lastKey: OperationalKey | null; lastObservedAt: Date | null } {
    const { vehicleId, dayStart, dayEnd, segments, initialKey, lastObservedAt, ttlSeconds, defaultKey } = params;
    const relevantSegments = segments
        .filter(segment => isSegmentOverlapping(segment, dayStart, dayEnd))
        .map(segment => ({ segment, clipped: clipSegmentToBoundary(segment, dayStart, dayEnd) }))
        .filter(entry => entry.clipped !== null)
        .sort((a, b) => a.clipped!.start.getTime() - b.clipped!.start.getTime());

    const timeline: TimelineSegmentEntry[] = [];
    let cursor = dayStart;
    let currentKey: OperationalKey | null = initialKey;
    let observedAt: Date | null = lastObservedAt;

    for (const entry of relevantSegments) {
        const { segment, clipped } = entry;
        if (!clipped) continue;
        const { start, end } = clipped;

        if (start > cursor) {
            const fillDecision = determineFillKey(currentKey, observedAt, cursor, ttlSeconds, defaultKey);
            timeline.push({
                vehicleId,
                clave: fillDecision.key,
                start: cursor,
                end: start,
                inferred: true,
                gap: fillDecision.isGap
            });
            if (fillDecision.isGap) {
                currentKey = null;
                observedAt = null;
            } else {
                currentKey = fillDecision.key;
            }
            cursor = start;
        }

        timeline.push({
            vehicleId,
            clave: (segment.clave === 4 ? 5 : segment.clave) as OperationalKey,
            start,
            end,
            inferred: false
        });
        cursor = end;
        currentKey = (segment.clave === 4 ? 5 : segment.clave) as OperationalKey;
        observedAt = end;
    }

    if (cursor < dayEnd) {
        const fillDecision = determineFillKey(currentKey, observedAt, cursor, ttlSeconds, defaultKey);
        timeline.push({
            vehicleId,
            clave: fillDecision.key,
            start: cursor,
            end: dayEnd,
            inferred: true,
            gap: fillDecision.isGap
        });
        if (fillDecision.isGap) {
            currentKey = null;
            observedAt = null;
        } else {
            currentKey = fillDecision.key;
        }
    }

    return {
        timeline,
        lastKey: currentKey,
        lastObservedAt: observedAt
    };
}

function loadVehicleStates(vehicleIds: string[]): Promise<Map<string, VehicleState>> {
    return Promise.allSettled(vehicleIds.map(id => VehicleStateTracker.getState(id))).then(results => {
        const map = new Map<string, VehicleState>();
        results.forEach((result, index) => {
            const vehicleId = vehicleIds[index];
            if (result.status === 'fulfilled') {
                map.set(vehicleId, result.value);
            } else {
                logger.warn('⚠️ No se pudo cargar VehicleState', {
                    vehicleId,
                    error: result.reason?.message || result.reason
                });
            }
        });
        return map;
    });
}

function buildTimelineAggregation(params: {
    vehicles: string[];
    dayBoundaries: DayBoundary[];
    segmentsByVehicle: Map<string, RawSegmentRecord[]>;
    trackerStates: Map<string, VehicleState>;
    ttlSeconds: number;
    defaultKey: OperationalKey;
}): {
    durations: DurationMap;
    counts: DurationMap;
    totalSeconds: number;
    totalGapSeconds: number;
    gapSecondsByVehicle: Map<string, number>;
    perDayTotals: Array<{ vehicleId: string; dayStart: Date; dayEnd: Date; localLabel: string; totalSeconds: number; gapSeconds: number }>;
} {
    const { vehicles, dayBoundaries, segmentsByVehicle, trackerStates, ttlSeconds, defaultKey } = params;
    const durations = createEmptyDurationMap();
    const counts = createEmptyDurationMap();
    const perDayTotals: Array<{ vehicleId: string; dayStart: Date; dayEnd: Date; localLabel: string; totalSeconds: number; gapSeconds: number }> = [];
    let totalSeconds = 0;
    let totalGapSeconds = 0;
    const gapSecondsByVehicle = new Map<string, number>();

    for (const vehicleId of vehicles) {
        const vehicleSegments = (segmentsByVehicle.get(vehicleId) || []).sort((a, b) => a.startTime.getTime() - b.startTime.getTime());
        const trackerState = trackerStates.get(vehicleId);

        if (vehicleSegments.length === 0) {
            for (const day of dayBoundaries) {
                const duration = (day.end.getTime() - day.start.getTime()) / 1000;
                if (duration <= 0) continue;
                totalGapSeconds += duration;
                gapSecondsByVehicle.set(vehicleId, (gapSecondsByVehicle.get(vehicleId) ?? 0) + duration);
                perDayTotals.push({
                    vehicleId,
                    dayStart: day.start,
                    dayEnd: day.end,
                    localLabel: day.localLabel,
                    totalSeconds: 0,
                    gapSeconds: duration
                });
            }
            continue;
        }

        for (const day of dayBoundaries) {
            const dayDurationSeconds = Math.max((day.end.getTime() - day.start.getTime()) / 1000, 0);
            let dayTotal = 0;
            let dayGapSeconds = dayDurationSeconds;

            for (const segment of vehicleSegments) {
                const segmentStart = segment.startTime;
                const segmentEnd = segment.endTime ?? segment.startTime;

                if (segmentEnd.getTime() <= day.start.getTime()) {
                    continue;
                }
                if (segmentStart.getTime() >= day.end.getTime()) {
                    break;
                }

                const segmentKey = segment.clave === 4 ? 5 : segment.clave;
                if (!KPI_KEYS.includes(segmentKey as OperationalKey)) {
                    continue;
                }

                const duration = clipDurationToRange(segmentStart, segmentEnd, day.start, day.end);
                if (duration <= 0) {
                    continue;
                }

                durations[segmentKey as OperationalKey] += duration;
                counts[segmentKey as OperationalKey] += 1;
                totalSeconds += duration;
                dayTotal += duration;
                dayGapSeconds = Math.max(dayGapSeconds - duration, 0);
            }

            totalGapSeconds += dayGapSeconds;
            gapSecondsByVehicle.set(vehicleId, (gapSecondsByVehicle.get(vehicleId) ?? 0) + dayGapSeconds);
            perDayTotals.push({
                vehicleId,
                dayStart: day.start,
                dayEnd: day.end,
                localLabel: day.localLabel,
                totalSeconds: dayTotal,
                gapSeconds: dayGapSeconds
            });
        }

        if (!trackerState) {
            continue;
        }
    }

    return {
        durations,
        counts,
        totalSeconds,
        totalGapSeconds,
        gapSecondsByVehicle,
        perDayTotals
    };
}

/**
 * GET /api/v1/kpis/geofences-report
 * Devuelve el reporte generado en temp/analisis/geocercas-rotativo-gps
 */
router.get('/geofences-report', authenticate, async (req: Request, res: Response) => {
    try {
        const organizationId = (req as any).user?.organizationId;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID not found'
            });
        }

        const candidatePaths = [
            path.resolve(process.cwd(), 'temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json'),
            path.resolve(process.cwd(), '..', 'temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json'),
            path.resolve(process.cwd(), '..', '..', 'temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json'),
            path.resolve(__dirname, '../../..', 'temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json'),
            path.resolve(__dirname, '../../../../', 'temp', 'analisis', 'geocercas-rotativo-gps', 'reporte_geocercas_rotativo_gps.json')
        ];

        const reportPath = candidatePaths.find(candidate => fs.existsSync(candidate));

        if (!reportPath) {
            logger.warn('Reporte geocercas no encontrado en rutas candidatas', { candidatePaths });
            return res.status(404).json({
                success: false,
                error: 'Reporte no disponible actualmente',
                candidatePaths
            });
        }

        logger.info('Reporte geocercas localizado', { reportPath });

        const rawContent = await fs.promises.readFile(reportPath, 'utf8');
        const payload = JSON.parse(rawContent);

        return res.json({
            success: true,
            organizationId,
            data: payload
        });
    } catch (error: any) {
        logger.error('Error leyendo reporte geocercas + rotativo + GPS', {
            error: error?.message || error
        });
        return res.status(500).json({
            success: false,
            error: 'No se pudo leer el reporte solicitado'
        });
    }
});

/**
 * GET /api/v1/kpis/activity
 * Retorna métricas de actividad
 */
router.get('/activity', authenticate, async (req: Request, res: Response) => {
    try {
        const organizationId = (req as any).user?.organizationId;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID not found'
            });
        }

        const activity = {
            km_total: 0,
            driving_hours: 0,
            driving_hours_formatted: '00:00:00',
            rotativo_on_seconds: 0,
            rotativo_on_percentage: 0,
            rotativo_on_formatted: '00:00:00',
            emergency_departures: 0
        };

        res.json({
            success: true,
            data: activity
        });
    } catch (error: any) {
        logger.error('Error obteniendo métricas de actividad:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

/**
 * GET /api/v1/kpis/stability
 * Retorna métricas de estabilidad
 */
router.get('/stability', authenticate, async (req: Request, res: Response) => {
    try {
        const organizationId = (req as any).user?.organizationId;

        if (!organizationId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID not found'
            });
        }

        const stability = {
            total_incidents: 0,
            critical: 0,
            moderate: 0,
            light: 0
        };

        res.json({
            success: true,
            data: stability
        });
    } catch (error: any) {
        logger.error('Error obteniendo métricas de estabilidad:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

async function buildSummaryFromStoredKPIs(params: {
    organizationId: string;
    vehicleIds?: string[];
    dateFrom?: Date;
    dateToExclusive?: Date;
    sessionIds: string[];
    sessionCount: number;
}): Promise<any | null> {
    const { organizationId, vehicleIds, dateFrom, dateToExclusive, sessionIds, sessionCount } = params;

    if (!dateFrom || !dateToExclusive) {
        return null;
    }

    const vehicleFilter = vehicleIds && vehicleIds.length > 0 ? Array.from(new Set(vehicleIds)) : undefined;

    const storedKPIs = await withPrismaReconnect(() => prisma.advancedVehicleKPI.findMany({
        where: {
            organizationId,
            date: {
                gte: dateFrom,
                lt: dateToExclusive
            },
            ...(vehicleFilter ? { vehicleId: { in: vehicleFilter } } : {}),
            isValid: true
        },
        select: {
            vehicleId: true,
            date: true,
            tiempoEnParque: true,
            tiempoEnTaller: true,
            tiempoFueraParqueConRotativo: true,
            tiempoFueraParqueSinRotativo: true,
            tiempoEnParqueConRotativo: true,
            tiempoEnTallerConRotativo: true,
            clave2Minutes: true,
            clave5Minutes: true,
            timeInWorkshop: true,
            outOfParkMinutes: true,
            distanciaRecorrida: true,
            tiempoEnMovimiento: true,
            totalTiempo: true,
            eventosCriticos: true,
            eventosPeligrosos: true,
            eventosModerados: true,
            eventosLeves: true
        }
    }));

    if (storedKPIs.length === 0) {
        logger.warn('📦 Sin KPIs precomputados en el rango solicitado');
        return null;
    }

    const vehiclesSet = new Set(vehicleFilter ?? storedKPIs.map(record => record.vehicleId));
    if (vehiclesSet.size === 0) {
        logger.warn('📦 No hay vehículos con KPIs precomputados en el rango');
        return null;
    }

    const dayBoundaries = buildDayBoundaries(dateFrom, dateToExclusive);
    if (dayBoundaries.length === 0) {
        return null;
    }

    const durations = createEmptyDurationMap();
    const counts = createEmptyDurationMap();
    const secondsByVehicleDay = new Map<string, number>();

    let kmTotal = 0;
    let drivingMinutes = 0;
    let rotativoOnMinutes = 0;
    let totalMinutesObserved = 0;

    let criticalEvents = 0;
    let dangerousEvents = 0;
    let moderateEvents = 0;
    let lightEvents = 0;

    const toNumber = (value: unknown): number => Number(value ?? 0);

    for (const record of storedKPIs) {
        if (!vehiclesSet.has(record.vehicleId)) {
            continue;
        }

        const recordDate = record.date instanceof Date ? record.date : new Date(record.date);
        const dayLabel = getLocalDateString(recordDate);
        const vehicleDayKey = `${record.vehicleId}|${dayLabel}`;
        const totalMinutesDay = toNumber(record.totalTiempo);
        if (totalMinutesDay > 0) {
            secondsByVehicleDay.set(
                vehicleDayKey,
                (secondsByVehicleDay.get(vehicleDayKey) ?? 0) + totalMinutesDay * 60
            );
        }

        durations[0] += toNumber(record.timeInWorkshop) * 60;
        durations[1] += toNumber(record.tiempoEnParque) * 60;
        durations[2] += toNumber(record.clave2Minutes) * 60;

        const outsideRotOnMinutes = toNumber(record.tiempoFueraParqueConRotativo);
        const clave3Minutes = Math.max(0, outsideRotOnMinutes - toNumber(record.clave2Minutes));
        durations[3] += clave3Minutes * 60;
        durations[5] += toNumber(record.clave5Minutes) * 60;

        kmTotal += Number(record.distanciaRecorrida ?? 0);
        drivingMinutes += toNumber(record.tiempoEnMovimiento);
        rotativoOnMinutes += toNumber(record.tiempoEnParqueConRotativo) + outsideRotOnMinutes + toNumber(record.tiempoEnTallerConRotativo);
        totalMinutesObserved += totalMinutesDay;

        criticalEvents += toNumber(record.eventosCriticos);
        dangerousEvents += toNumber(record.eventosPeligrosos);
        moderateEvents += toNumber(record.eventosModerados);
        lightEvents += toNumber(record.eventosLeves);
    }

    if (sessionIds.length > 0) {
        const segmentCounts = await withPrismaReconnect(() => prisma.operational_state_segments.groupBy({
            by: ['clave'],
            where: {
                sessionId: { in: sessionIds }
            },
            _count: { _all: true }
        }));

        for (const row of segmentCounts) {
            const clave = row.clave as OperationalKey;
            counts[clave] = Number(row._count?._all ?? 0);
        }
    }

    let totalGapSeconds = 0;
    const coverageGapByVehicle = new Map<string, number>();

    for (const vehicleId of vehiclesSet) {
        let vehicleGap = 0;
        for (const boundary of dayBoundaries) {
            const expectedSeconds = (boundary.end.getTime() - boundary.start.getTime()) / 1000;
            const observed = secondsByVehicleDay.get(`${vehicleId}|${boundary.localLabel}`) ?? 0;
            const gap = Math.max(0, expectedSeconds - observed);
            vehicleGap += gap;
        }
        if (vehicleGap > 0) {
            coverageGapByVehicle.set(vehicleId, vehicleGap);
            totalGapSeconds += vehicleGap;
        }
    }

    const totalTimeSeconds = KPI_KEYS.reduce((sum, key) => sum + durations[key], 0);
    const timeOutsideSeconds = durations[2] + durations[3] + durations[5];
    const drivingHours = drivingMinutes / 60;
    const rotativoOnSeconds = Math.round(rotativoOnMinutes * 60);
    const rotativoPct = totalMinutesObserved > 0 ? Math.min(100, Math.max(0, (rotativoOnMinutes / totalMinutesObserved) * 100)) : 0;
    const averageSpeed = drivingHours > 0 ? Math.round((kmTotal / drivingHours) * 10) / 10 : 0;
    const emergencyDepartures = counts[2] || 0;

    const totalIncidents = criticalEvents + dangerousEvents + moderateEvents + lightEvents;
    const stability = {
        total_incidents: totalIncidents,
        critical: criticalEvents,
        moderate: dangerousEvents + moderateEvents,
        light: lightEvents,
        por_tipo: {},
        eventos_detallados: {
            critical: [],
            moderate: [],
            light: []
        }
    };

    let quality: any = undefined;
    if (sessionIds.length > 0) {
        const siAggregate = await withPrismaReconnect(() => prisma.stabilityMeasurement.aggregate({
            where: { sessionId: { in: sessionIds } },
            _avg: { si: true },
            _count: { si: true }
        }));

        const indicePromedio = normalizeSi(siAggregate._avg.si || 0) || 0;
        const totalMuestras = siAggregate._count.si || 0;

        let calificacion = 'DEFICIENTE';
        let estrellas = '⭐⭐';

        if (indicePromedio >= 0.90) {
            calificacion = 'EXCELENTE';
            estrellas = '⭐⭐⭐⭐⭐';
        } else if (indicePromedio >= 0.85) {
            calificacion = 'BUENA';
            estrellas = '⭐⭐⭐⭐';
        } else if (indicePromedio >= 0.75) {
            calificacion = 'REGULAR';
            estrellas = '⭐⭐⭐';
        }

        quality = {
            indice_promedio: indicePromedio,
            calificacion,
            estrellas,
            total_muestras: totalMuestras
        };
    }

    const states = KPI_KEYS.map(clave => ({
        key: clave,
        name: KPI_STATE_NAMES[clave],
        duration_seconds: Math.round(durations[clave]),
        duration_formatted: formatDuration(durations[clave]),
        count: counts[clave] || 0
    }));

    const vehiclesConGap = Array.from(coverageGapByVehicle.entries()).map(([vehicleId, gapSeconds]) => ({
        vehicleId,
        gap_seconds: gapSeconds,
        gap_formatted: formatDuration(gapSeconds)
    }));

    const summary = {
        states: {
            states,
            total_time_seconds: totalTimeSeconds,
            total_time_formatted: formatDuration(totalTimeSeconds),
            time_outside_station: timeOutsideSeconds,
            time_outside_formatted: formatDuration(timeOutsideSeconds)
        },
        activity: {
            km_total: Math.round(kmTotal * 10) / 10,
            driving_hours: Math.round(drivingHours * 10) / 10,
            driving_hours_formatted: formatDuration(Math.round(drivingHours * 3600)),
            rotativo_on_seconds: rotativoOnSeconds,
            rotativo_on_percentage: Math.round(rotativoPct * 10) / 10,
            rotativo_on_formatted: formatDuration(rotativoOnSeconds),
            emergency_departures: emergencyDepartures,
            average_speed: averageSpeed
        },
        stability,
        metadata: {
            sesiones_analizadas: sessionCount,
            fecha_calculo: new Date().toISOString(),
            coverage_gap_seconds: totalGapSeconds,
            coverage_gap_formatted: formatDuration(totalGapSeconds),
            vehicles_con_gap: vehiclesConGap
        }
    } as any;

    if (quality) {
        summary.quality = quality;
    }

    logger.info('⚡ KPIs generados desde AdvancedVehicleKPI', {
        registros: storedKPIs.length,
        vehicles: vehiclesSet.size,
        dias: dayBoundaries.length
    });

    return summary;
}

export default router;

