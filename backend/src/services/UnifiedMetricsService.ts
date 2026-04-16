/**
 * UnifiedMetricsService - Servicio Unificado de Métricas
 * 
 * PROPÓSITO: Centralizar todos los cálculos de métricas para garantizar
 * consistencia entre diferentes endpoints (KPIs, Hotspots, Daily Summary, etc.)
 * 
 * REGLA ÚNICA DE SEVERIDAD:
 *   - SI <= 0.20 → grave/critical
 *   - 0.20 < SI <= 0.35 → moderada/moderate
 *   - 0.35 < SI <= 0.50 → leve/light
 *   - SI > 0.50 o null → leve/light
 * 
 * Si no hay SI, se usa el campo severity como fallback.
 */

import { Prisma, PrismaClient } from '@prisma/client';
import { prisma, withPrismaReconnect } from '../lib/prisma';
import { createLogger } from '../utils/logger';
import { haversineDistanceKm as geoHaversineDistanceKm } from '../utils/geo';

const logger = createLogger('UnifiedMetricsService');

// ============================================================================
// TIPOS E INTERFACES
// ============================================================================

export type SeverityLevel = 'grave' | 'moderada' | 'leve';

export interface StabilityMetrics {
    total: number;
    grave: number;
    moderada: number;
    leve: number;
}

export interface ActivityMetrics {
    kmTotal: number;
    drivingSeconds: number;  // Tiempo fuera de parque (claves 2+3+5)
    movementSeconds: number; // Tiempo en movimiento (claves 2+5)
    rotativoSeconds: number;
    rotativoPercentage: number;
    emergencyDepartures: number;
    averageSpeed: number;
    maxSpeed: number;
}

export interface StateMetrics {
    clave0Seconds: number; // Taller
    clave1Seconds: number; // Parque
    clave2Seconds: number; // Emergencia
    clave3Seconds: number; // Siniestro
    clave5Seconds: number; // Fuera sin rotativo
    totalSeconds: number;
    timeOutsideStationSeconds: number;
}

export interface UnifiedDailySummary {
    vehicleId: string;
    vehicleName: string;
    vehicleIdentifier: string;
    date: string;
    sessionIds: string[];
    activity: ActivityMetrics;
    states: StateMetrics;
    stability: StabilityMetrics;
}

export interface MetricsQueryParams {
    organizationId: string;
    vehicleIds?: string[];
    dateFrom?: Date;
    dateTo?: Date;
    sessionIds?: string[];
}

// ============================================================================
// CONSTANTES
// ============================================================================

// Umbrales de severidad (ÚNICA FUENTE DE VERDAD)
export const SEVERITY_THRESHOLDS = {
    GRAVE_MAX: 0.20,      // SI <= 0.20 es grave
    MODERADA_MAX: 0.35,   // 0.20 < SI <= 0.35 es moderada
    LEVE_MAX: 0.50        // 0.35 < SI <= 0.50 es leve
} as const;

// Claves operacionales
export const OPERATIONAL_KEYS = {
    TALLER: 0,
    PARQUE: 1,
    EMERGENCIA: 2,
    SINIESTRO: 3,
    FUERA_SIN_ROTATIVO: 5
} as const;

// Configuración de cálculo de distancia GPS
export const GPS_CONFIG = {
    MOVING_THRESHOLD_KMH: 2,
    MAX_REASONABLE_SPEED_KMH: 160,
    MAX_POINT_GAP_SECONDS: 90,
    MAX_SEGMENT_DISTANCE_KM: 10,
    SMOOTHING_ALPHA: 0.6,
    // Límites de coordenadas para Madrid/España
    LAT_MIN: 40.15,
    LAT_MAX: 40.80,
    LON_MIN: -4.10,
    LON_MAX: -3.30,
    MIN_SATELLITES: 4
} as const;

// ============================================================================
// FUNCIONES DE UTILIDAD
// ============================================================================

/**
 * Clasifica la severidad de un evento basándose ÚNICAMENTE en el SI
 * Esta es la función CANÓNICA que debe usarse en toda la aplicación
 * 
 * @param si - Índice de estabilidad (0-1, donde menor es más grave)
 * @param fallbackSeverity - Severidad del campo de texto como fallback
 * @returns Nivel de severidad normalizado
 */
export function classifySeverity(
    si: number | null | undefined,
    fallbackSeverity?: string | null
): SeverityLevel {
    // Si hay SI válido, usarlo como fuente de verdad
    if (si !== null && si !== undefined && !isNaN(si) && si > 0) {
        if (si <= SEVERITY_THRESHOLDS.GRAVE_MAX) {
            return 'grave';
        } else if (si <= SEVERITY_THRESHOLDS.MODERADA_MAX) {
            return 'moderada';
        } else {
            return 'leve';
        }
    }

    // Fallback: usar campo severity normalizado
    if (fallbackSeverity) {
        const normalized = fallbackSeverity
            .normalize('NFD')
            .replace(/\p{Diacritic}/gu, '')
            .toLowerCase()
            .trim();

        if (
            normalized.includes('grave') ||
            normalized.includes('critica') ||
            normalized.includes('critical') ||
            normalized === 'g'
        ) {
            return 'grave';
        }

        if (
            normalized.includes('moderada') ||
            normalized.includes('moderado') ||
            normalized.includes('moderate') ||
            normalized === 'm'
        ) {
            return 'moderada';
        }
    }

    // Default: leve
    return 'leve';
}

/**
 * Normaliza el valor de SI que puede venir en diferentes formatos
 * @param rawSi - Valor raw del SI (puede ser 0.009, 0.9, 90, etc.)
 * @returns SI normalizado entre 0 y 1
 */
export function normalizeSI(rawSi: unknown): number | null {
    if (rawSi === null || rawSi === undefined) return null;

    const value = Number(rawSi);
    if (!Number.isFinite(value) || value < 0) return null;

    // SI is already normalized to [0,1] by RobustStabilityParser at ingestion time.
    // DO NOT re-scale values — the old heuristic (multiply <0.2 by 100) was inverting
    // severity: SI=0.15 (GRAVE) became 1.0 (STABLE). Only clamp to [0,1].
    // For legacy data where SI might still be in percentage form (>1), divide by 100.
    if (value > 1 && value <= 120) {
        return Math.min(value / 100, 1);
    }

    return Math.min(value, 1);
}

/**
 * Calcula distancia Haversine entre dos puntos
 * @deprecated Usar haversineDistanceKm de src/utils/geo.ts
 */
export function haversineDistanceKm(
    lat1: number, lon1: number,
    lat2: number, lon2: number
): number {
    return geoHaversineDistanceKm(lat1, lon1, lat2, lon2);
}

/**
 * Valida si un punto GPS es válido para el área de Madrid
 */
export function isValidGPSPoint(
    lat: number | null,
    lon: number | null,
    satellites?: number | null
): boolean {
    if (lat === null || lon === null) return false;
    if (lat === 0 || lon === 0) return false;
    if (lat < GPS_CONFIG.LAT_MIN || lat > GPS_CONFIG.LAT_MAX) return false;
    if (lon < GPS_CONFIG.LON_MIN || lon > GPS_CONFIG.LON_MAX) return false;
    if (satellites !== null && satellites !== undefined && satellites < GPS_CONFIG.MIN_SATELLITES) {
        return false;
    }
    return true;
}

/**
 * Formatea duración en segundos a string legible
 */
export function formatDuration(seconds: number): string {
    if (seconds < 0) seconds = 0;
    const totalMinutes = Math.floor(seconds / 60);
    const days = Math.floor(totalMinutes / (24 * 60));
    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
    const minutes = totalMinutes % 60;

    if (days > 0) {
        return `${days}d:${hours.toString().padStart(2, '0')}h:${minutes.toString().padStart(2, '0')}m`;
    }
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
}

// ============================================================================
// SERVICIO PRINCIPAL
// ============================================================================

class UnifiedMetricsService {
    private prisma: PrismaClient;

    constructor() {
        this.prisma = prisma;
    }

    /**
     * Obtiene métricas de estabilidad para un conjunto de sesiones
     * VERSIÓN UNIFICADA que debe usarse en todos los endpoints
     */
    async getStabilityMetrics(params: MetricsQueryParams): Promise<StabilityMetrics> {
        const { organizationId, vehicleIds, dateFrom, dateTo, sessionIds } = params;

        logger.debug('Obteniendo métricas de estabilidad unificadas', {
            organizationId,
            vehicleIdsCount: vehicleIds?.length || 0,
            sessionIdsCount: sessionIds?.length || 0,
            dateRange: { from: dateFrom, to: dateTo }
        });

        const conditions: Prisma.Sql[] = [
            Prisma.sql`s."organizationId" = ${organizationId}`,
            Prisma.sql`s."type" != 'TRAINING'`
        ];

        if (sessionIds && sessionIds.length > 0) {
            const sessionList = sessionIds.map(id => Prisma.sql`${id}`);
            conditions.push(Prisma.sql`se."session_id" = ANY(ARRAY[${Prisma.join(sessionList, ', ')}]::text[])`);
        }

        if (vehicleIds && vehicleIds.length > 0) {
            const vehicleList = vehicleIds.map(id => Prisma.sql`${id}`);
            conditions.push(Prisma.sql`s."vehicleId" = ANY(ARRAY[${Prisma.join(vehicleList, ', ')}]::text[])`);
        }

        if (dateFrom) {
            conditions.push(Prisma.sql`se."timestamp" >= ${dateFrom}`);
        }

        if (dateTo) {
            conditions.push(Prisma.sql`se."timestamp" < ${dateTo}`);
        }

        const whereClause = Prisma.join(conditions, ' AND ');

        // Query que usa la lógica UNIFICADA de clasificación
        // Prioriza SI, con fallback a severity string
        const rawQuery = Prisma.sql`
            WITH events_with_si AS (
                SELECT 
                    se.id,
                    se.severity,
                    COALESCE(
                        NULLIF(se.details->>'si', '')::numeric,
                        NULLIF(se.details#>>'{valores,si}', '')::numeric
                    ) as raw_si
                FROM stability_events se
                JOIN "Session" s ON se."session_id" = s.id
                WHERE ${whereClause}
            ),
            classified AS (
                SELECT
                    id,
                    severity,
                    raw_si,
                    CASE
                        -- Priorizar SI si está disponible y es válido (>0 y <=1)
                        WHEN raw_si IS NOT NULL 
                             AND raw_si > 0 
                             AND raw_si <= 1 THEN
                            CASE
                                WHEN raw_si <= ${SEVERITY_THRESHOLDS.GRAVE_MAX} THEN 'grave'
                                WHEN raw_si <= ${SEVERITY_THRESHOLDS.MODERADA_MAX} THEN 'moderada'
                                WHEN raw_si <= ${SEVERITY_THRESHOLDS.LEVE_MAX} THEN 'leve'
                                ELSE NULL  -- SI > 0.50: fuera de rango, no contar
                            END
                        -- SI puede estar almacenado como porcentaje (0-100)
                        WHEN raw_si IS NOT NULL 
                             AND raw_si > 1 
                             AND raw_si <= 120 THEN
                            CASE
                                WHEN (raw_si / 100) <= ${SEVERITY_THRESHOLDS.GRAVE_MAX} THEN 'grave'
                                WHEN (raw_si / 100) <= ${SEVERITY_THRESHOLDS.MODERADA_MAX} THEN 'moderada'
                                WHEN (raw_si / 100) <= ${SEVERITY_THRESHOLDS.LEVE_MAX} THEN 'leve'
                                ELSE NULL  -- SI > 0.50: fuera de rango, no contar
                            END
                        -- SI puede estar almacenado como fracción pequeña (0.009 → 0.9)
                        WHEN raw_si IS NOT NULL 
                             AND raw_si > 0 
                             AND raw_si < 0.2 THEN
                            CASE
                                WHEN (raw_si * 100) <= ${SEVERITY_THRESHOLDS.GRAVE_MAX} THEN 'grave'
                                WHEN (raw_si * 100) <= ${SEVERITY_THRESHOLDS.MODERADA_MAX} THEN 'moderada'
                                WHEN (raw_si * 100) <= ${SEVERITY_THRESHOLDS.LEVE_MAX} THEN 'leve'
                                ELSE NULL  -- SI > 0.50: fuera de rango, no contar
                            END
                        -- Fallback: usar severity string (solo si no hay SI válido)
                        WHEN UPPER(COALESCE(severity, '')) IN ('CRÍTICA', 'CRITICA', 'GRAVE', 'G', 'CRITICAL', 'HIGH') THEN 'grave'
                        WHEN UPPER(COALESCE(severity, '')) IN ('MODERADA', 'MODERADO', 'M', 'MODERATE', 'MEDIUM') THEN 'moderada'
                        ELSE 'leve'
                    END as classified_severity
                FROM events_with_si
            )
            SELECT
                COUNT(*)::bigint as total,
                SUM(CASE WHEN classified_severity = 'grave' THEN 1 ELSE 0 END)::bigint as grave,
                SUM(CASE WHEN classified_severity = 'moderada' THEN 1 ELSE 0 END)::bigint as moderada,
                SUM(CASE WHEN classified_severity = 'leve' THEN 1 ELSE 0 END)::bigint as leve
            FROM classified
            WHERE classified_severity IS NOT NULL  -- ✅ FILTRAR eventos con SI > 0.50
        `;
        const result = await withPrismaReconnect(() =>
            (this.prisma as { $queryRaw: (q: unknown) => Promise<Array<{ total: bigint; grave: bigint; moderada: bigint; leve: bigint }>> }).$queryRaw(rawQuery)
        );

        const metrics: StabilityMetrics = {
            total: Number(result[0]?.total || 0),
            grave: Number(result[0]?.grave || 0),
            moderada: Number(result[0]?.moderada || 0),
            leve: Number(result[0]?.leve || 0)
        };

        logger.info('✅ Métricas de estabilidad calculadas (unificado)', metrics);

        return metrics;
    }

    /**
     * Obtiene métricas de estados operacionales para un conjunto de sesiones
     */
    async getStateMetrics(params: MetricsQueryParams): Promise<StateMetrics> {
        const { organizationId, sessionIds, dateFrom, dateTo } = params;

        if (!sessionIds || sessionIds.length === 0) {
            return {
                clave0Seconds: 0,
                clave1Seconds: 0,
                clave2Seconds: 0,
                clave3Seconds: 0,
                clave5Seconds: 0,
                totalSeconds: 0,
                timeOutsideStationSeconds: 0
            };
        }

        const segments = await withPrismaReconnect(() => this.prisma.operationalStateSegment.findMany({
            where: {
                sessionId: { in: sessionIds }
            },
            select: {
                clave: true,
                startTime: true,
                endTime: true
            }
        }));

        const durations: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 5: 0 };

        for (const seg of segments) {
            const rangeStart = dateFrom?.getTime() || seg.startTime.getTime();
            const rangeEnd = dateTo?.getTime() || Date.now();

            const segStart = Math.max(seg.startTime.getTime(), rangeStart);
            const segEnd = Math.min(seg.endTime?.getTime() || Date.now(), rangeEnd);
            const duration = Math.max(0, (segEnd - segStart) / 1000);

            if (seg.clave in durations) {
                durations[seg.clave] += duration;
            }
        }

        const totalSeconds = Object.values(durations).reduce((a, b) => a + b, 0);
        const timeOutsideStationSeconds = durations[2] + durations[3] + durations[5];

        return {
            clave0Seconds: Math.round(durations[0]),
            clave1Seconds: Math.round(durations[1]),
            clave2Seconds: Math.round(durations[2]),
            clave3Seconds: Math.round(durations[3]),
            clave5Seconds: Math.round(durations[5]),
            totalSeconds: Math.round(totalSeconds),
            timeOutsideStationSeconds: Math.round(timeOutsideStationSeconds)
        };
    }

    /**
     * Calcula métricas de actividad desde GPS para un conjunto de sesiones
     */
    async getActivityMetrics(params: MetricsQueryParams): Promise<ActivityMetrics> {
        const { sessionIds } = params;

        if (!sessionIds || sessionIds.length === 0) {
            return {
                kmTotal: 0,
                drivingSeconds: 0,
                movementSeconds: 0,
                rotativoSeconds: 0,
                rotativoPercentage: 0,
                emergencyDepartures: 0,
                averageSpeed: 0,
                maxSpeed: 0
            };
        }

        let totalDistanceKm = 0;
        let movingSeconds = 0;
        let maxSpeed = 0;

        // BATCH: fetch GPS for ALL sessions in ONE query (fixes N+1 — audit A4-5)
        const allGpsPointsUM = await withPrismaReconnect(() => this.prisma.gpsMeasurement.findMany({
            where: { sessionId: { in: sessionIds } },
            orderBy: { timestamp: 'asc' },
            select: {
                latitude: true,
                longitude: true,
                timestamp: true,
                speed: true,
                satellites: true,
                sessionId: true
            },
        }));
        const gpsBySessionUM = new Map<string, typeof allGpsPointsUM>();
        for (const pt of allGpsPointsUM) {
            if (!gpsBySessionUM.has(pt.sessionId)) gpsBySessionUM.set(pt.sessionId, []);
            gpsBySessionUM.get(pt.sessionId)!.push(pt);
        }

        for (const sessionId of sessionIds) {
            const gpsPoints = (gpsBySessionUM.get(sessionId) || []).slice(0, 10000);

            let previousPoint: typeof gpsPoints[0] | null = null;

            for (const point of gpsPoints) {
                if (!isValidGPSPoint(point.latitude, point.longitude, point.satellites)) {
                    continue;
                }

                if (point.speed !== null && point.speed > 0) {
                    const speedKmh = point.speed < 100 ? point.speed * 3.6 : point.speed;
                    if (speedKmh <= GPS_CONFIG.MAX_REASONABLE_SPEED_KMH) {
                        maxSpeed = Math.max(maxSpeed, speedKmh);
                    }
                }

                if (previousPoint) {
                    const segmentKm = haversineDistanceKm(
                        previousPoint.latitude, previousPoint.longitude,
                        point.latitude, point.longitude
                    );

                    const deltaSeconds = Math.min(
                        GPS_CONFIG.MAX_POINT_GAP_SECONDS,
                        Math.max(0, Math.floor((point.timestamp.getTime() - previousPoint.timestamp.getTime()) / 1000))
                    );

                    if (segmentKm <= GPS_CONFIG.MAX_SEGMENT_DISTANCE_KM) {
                        totalDistanceKm += segmentKm;

                        if (deltaSeconds > 0) {
                            const segmentSpeed = segmentKm / (deltaSeconds / 3600);
                            if (Number.isFinite(segmentSpeed) && segmentSpeed >= GPS_CONFIG.MOVING_THRESHOLD_KMH) {
                                movingSeconds += deltaSeconds;
                            }
                        }
                    }
                }

                previousPoint = point;
            }
        }

        // Obtener estados
        const states = await this.getStateMetrics(params);
        const drivingSeconds = states.timeOutsideStationSeconds;
        const movementTime = states.clave2Seconds + states.clave5Seconds;

        // Calcular rotativo
        const rotativoMeasurements = await withPrismaReconnect(() => this.prisma.rotativoMeasurement.findMany({
            where: {
                sessionId: { in: sessionIds },
                state: { in: ['1', '2'] }
            }
        }));

        const rotativoSeconds = rotativoMeasurements.length * 15;
        const rotativoPercentage = drivingSeconds > 0
            ? Math.min(100, (rotativoSeconds / drivingSeconds) * 100)
            : 0;

        // Calcular salidas de emergencia
        const segments = await withPrismaReconnect(() => this.prisma.operationalStateSegment.findMany({
            where: { sessionId: { in: sessionIds } },
            select: { clave: true, startTime: true },
            orderBy: { startTime: 'asc' }
        }));

        let emergencyDepartures = 0;
        let previousClave: number | null = null;

        for (const seg of segments) {
            if (previousClave !== null && previousClave !== 2 && seg.clave === 2) {
                emergencyDepartures++;
            }
            previousClave = seg.clave;
        }

        // Velocidad promedio usando tiempo de movimiento
        const speedSeconds = movementTime > 0 ? movementTime : drivingSeconds;
        const averageSpeed = speedSeconds > 0 && totalDistanceKm > 0
            ? totalDistanceKm / (speedSeconds / 3600)
            : 0;

        return {
            kmTotal: Math.round(totalDistanceKm * 100) / 100,
            drivingSeconds: Math.round(drivingSeconds),
            movementSeconds: Math.round(movingSeconds),
            rotativoSeconds: Math.round(rotativoSeconds),
            rotativoPercentage: Math.round(rotativoPercentage * 10) / 10,
            emergencyDepartures,
            averageSpeed: Math.round(averageSpeed * 10) / 10,
            maxSpeed: Math.round(maxSpeed * 10) / 10
        };
    }

    /**
     * Obtiene todas las métricas unificadas para un conjunto de sesiones
     */
    async getUnifiedMetrics(params: MetricsQueryParams): Promise<{
        activity: ActivityMetrics;
        states: StateMetrics;
        stability: StabilityMetrics;
    }> {
        logger.info('📊 Obteniendo métricas unificadas', {
            organizationId: params.organizationId,
            sessionIdsCount: params.sessionIds?.length || 0
        });

        const [activity, states, stability] = await Promise.all([
            this.getActivityMetrics(params),
            this.getStateMetrics(params),
            this.getStabilityMetrics(params)
        ]);

        return { activity, states, stability };
    }

    /**
     * Obtiene resúmenes diarios por vehículo usando métricas unificadas
     */
    async getDailySummaries(params: {
        organizationId: string;
        vehicleId?: string;
        dateFrom?: Date;
        dateTo?: Date;
    }): Promise<UnifiedDailySummary[]> {
        const { organizationId, vehicleId, dateFrom, dateTo } = params;

        // Obtener sesiones
        const where: Prisma.SessionWhereInput = {
            organizationId,
            type: { not: 'TRAINING' }
        };

        if (vehicleId) {
            where.vehicleId = vehicleId;
        }

        if (dateFrom || dateTo) {
            where.startTime = {};
            if (dateFrom) where.startTime.gte = dateFrom;
            if (dateTo) {
                const toEnd = new Date(dateTo);
                toEnd.setHours(23, 59, 59, 999);
                where.startTime.lte = toEnd;
            }
        }

        const sessions = await withPrismaReconnect(() => this.prisma.session.findMany({
            where,
            include: {
                Vehicle: {
                    select: {
                        id: true,
                        name: true,
                        identifier: true
                    }
                }
            },
            orderBy: { startTime: 'asc' }
        }));

        // Agrupar por vehículo y día
        const groupedSessions = new Map<string, typeof sessions>();

        for (const session of sessions) {
            const dateKey = session.startTime.toISOString().split('T')[0];
            const groupKey = `${session.vehicleId}_${dateKey}`;

            if (!groupedSessions.has(groupKey)) {
                groupedSessions.set(groupKey, []);
            }
            groupedSessions.get(groupKey)!.push(session);
        }

        // Calcular métricas para cada grupo
        const summaries: UnifiedDailySummary[] = [];

        for (const [groupKey, groupSessions] of groupedSessions.entries()) {
            const [vehicleIdPart, date] = groupKey.split('_');
            const firstSession = groupSessions[0];
            const sessionIds = groupSessions.map(s => s.id);

            const metricsParams: MetricsQueryParams = {
                organizationId,
                sessionIds,
                dateFrom: new Date(`${date}T00:00:00Z`),
                dateTo: new Date(`${date}T23:59:59Z`)
            };

            const { activity, states, stability } = await this.getUnifiedMetrics(metricsParams);

            summaries.push({
                vehicleId: vehicleIdPart,
                vehicleName: firstSession.Vehicle?.name || 'Desconocido',
                vehicleIdentifier: firstSession.Vehicle?.identifier || '',
                date,
                sessionIds,
                activity,
                states,
                stability
            });
        }

        return summaries;
    }
}

// Exportar instancia singleton
export const unifiedMetricsService = new UnifiedMetricsService();

// Exportar clase para tests
export { UnifiedMetricsService };

