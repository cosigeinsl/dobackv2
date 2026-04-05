/**
 * Servicio de Generación de Informes Avanzados para Formación
 * 
 * Genera informes PDF/Word para:
 * - Visor Operativo (sesión única)
 * - Comparador Dual (dos sesiones comparadas)
 */

import { prisma } from '../lib/prisma';
import { logger } from '../utils/logger';
import { WordExportService, WordReportConfig, WordReportData } from './WordExportService';
import jsPDF from 'jspdf';
import * as fs from 'fs/promises';
import * as path from 'path';
import { generateSIChart, generateRollPitchChart, generateAngularVelocityChart } from '../utils/report/chartGenerator';
import { haversineDistanceKm as geoHaversineDistanceKm } from '../utils/geo';
import { generateRouteMap } from '../utils/report/staticMap';
import { getSystemVersion, generateReportId, formatFullDate } from '../utils/report/getSystemVersion';
import { ReportCache } from '../utils/cache/ReportCache';
import { calculateAdvancedStatistics } from '../utils/report/advancedStatistics';
import { generateExecutiveSummary, generateAIRecommendations, detectPatternInsights, type AIRecommendations, type PatternInsights } from '../utils/report/aiReportAnalysis';
import { PDF_EVENT_LIMITS } from '../utils/pdfLimits'; // ✅ CORRECCIÓN P1: Importar límites unificados

// Fix: Timeout constante para consultas Prisma (evita memory leak con sesiones grandes)
const PRISMA_QUERY_TIMEOUT_MS = 30000; // 30 segundos

/**
 * Wrapper para ejecutar consultas Prisma con timeout.
 * Si la consulta tarda más de PRISMA_QUERY_TIMEOUT_MS, retorna null en vez de colgar.
 */
async function withTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number = PRISMA_QUERY_TIMEOUT_MS,
    label: string = 'query'
): Promise<T | null> {
    const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error(`Query timeout: ${label} exceeded ${timeoutMs}ms`)), timeoutMs);
    });

    try {
        return await Promise.race([promise, timeoutPromise]);
    } catch (error) {
        logger.error(`FormacionReportService query failed`, {
            label,
            timeoutMs,
            error: (error as Error)?.message,
        });
        return null;
    }
}

export interface FormacionReportConfig {
    type: 'visor' | 'comparison';
    sessionIds: string[];
    format: 'pdf' | 'word';
    organizationId: string;
    options?: {
        includeMetrics?: boolean;
        includeEvents?: boolean;
        includeCharts?: boolean;
        includeMaps?: boolean;
        includeNarratives?: boolean;
        includeAnalysis?: boolean;
        includeComparison?: boolean; // Solo para comparison
    };
}

export interface FormacionReportData {
    // Datos de sesión(es)
    sessions: Array<{
        sessionId: string;
        vehicleId: string;
        vehicleName: string;
        startTime: string;
        endTime: string | null;
        date: string;
    }>;

    // Métricas
    metrics: Array<{
        sessionId: string;
        totalDistanceKm: number;
        totalDurationSeconds: number;
        avgSpeed: number;
        maxSpeed: number;
        rotativoTimeSeconds: number;
        rotativoPercentage: number;
        totalEvents: number;
        stabilityEvents: number;
        speedViolations: number;
        geofenceEvents: number;
        segments: Array<{
            clave: number;
            nombre: string;
            duracionSegundos: number;
            percentage: number;
        }>;
    }>;

    // Eventos
    events: Array<{
        sessionId: string;
        stabilityEvents: Array<{
            timestamp: string;
            tipo: string;
            severidad: string;
            si: number;
            lat: number;
            lon: number;
            turnDirection?: string;
        }>;
        speedViolations: Array<{
            timestamp: string;
            velocidad: number;
            limite: number;
            exceso: number;
            tipoVia?: string;
            lat: number;
            lon: number;
        }>;
        geofenceEvents: Array<{
            timestamp: string;
            type: 'ENTER' | 'EXIT';
            geofenceName: string;
            lat: number;
            lon: number;
        }>;
    }>;

    // Datos de estabilidad para gráficas
    stabilityData: Array<{
        sessionId: string;
        measurements: Array<{
            timestamp: string;
            si: number;
            roll: number;
            pitch: number;
            gx: number;
            gy: number;
            gz: number;
        }>;
    }>;

    // Narrativas IA (si disponibles)
    narratives?: Array<{
        sessionId: string;
        narratives: Array<{
            timestamp: string;
            text: string;
            type: string;
        }>;
    }>;

    // Análisis comparativo (solo para comparison)
    comparison?: {
        differences: Array<{
            metric: string;
            sessionA: number | string;
            sessionB: number | string;
            difference: number | string;
            percentage?: number;
        }>;
        recommendations: string[];
    };

    // ✅ NUEVO: Estadísticas avanzadas
    advancedStatistics?: {
        temporal: {
            byHour: Array<{ hour: number; count: number; percentage: number }>;
            byDayOfWeek: Array<{ day: string; count: number; percentage: number }>;
            peakHours: Array<{ hour: number; count: number }>;
            peakDays: Array<{ day: string; count: number }>;
        };
        byVehicle: Array<{
            vehicleId: string;
            vehicleName: string;
            totalEvents: number;
            percentage: number;
            byType: { stability: number; speed: number; geofence: number; operational: number };
            bySeverity: { grave: number; moderada: number; leve: number };
        }>;
        patterns: {
            clusters: Array<{
                center: { lat: number; lon: number };
                radius: number;
                eventCount: number;
                severity: string;
                description: string;
            }>;
            trends: Array<{
                metric: string;
                direction: string;
                change: number;
                description: string;
            }>;
        };
        summary: {
            totalEvents: number;
            avgEventsPerHour: number;
            mostActiveVehicle: string;
            mostActiveHour: number;
            mostActiveDay: string;
            riskLevel: string;
        };
    };

    // Análisis IA (si se generó)
    aiAnalysis?: {
        executiveSummary: {
            overview?: string;
            summary?: string;
            keyFindings?: string[];
            riskAssessment?: { level: string; description: string };
            performance: { score: number; description?: string };
        };
        recommendations: AIRecommendations[];
        patternInsights: PatternInsights[];
    };
}

export class FormacionReportService {
    /**
     * Genera un informe avanzado para formación
     */
    static async generateReport(
        config: FormacionReportConfig
    ): Promise<{ filePath: string; size: number; downloadUrl: string }> {
        try {
            logger.info('Iniciando generación de informe de formación', {
                type: config.type,
                sessionIds: config.sessionIds,
                format: config.format
            });

            // 1. Recopilar todos los datos necesarios
            const reportData = await this.gatherReportData(config);

            // 2. Generar informe según formato
            if (config.format === 'word') {
                return await this.generateWordReport(config, reportData);
            } else {
                return await this.generatePDFReport(config, reportData);
            }
        } catch (error) {
            logger.error('Error generando informe de formación', {
                error: error instanceof Error ? error.message : String(error),
                config
            });
            throw error;
        }
    }

    /**
     * Recopila todos los datos necesarios para el informe
     */
    private static async gatherReportData(
        config: FormacionReportConfig
    ): Promise<FormacionReportData> {
        const sessions: FormacionReportData['sessions'] = [];
        const sessionTypes: string[] = [];
        const metrics: FormacionReportData['metrics'] = [];
        const events: FormacionReportData['events'] = [];
        const stabilityData: FormacionReportData['stabilityData'] = [];

        // Obtener todas las sesiones en una sola query (evita N+1)
        const allSessions = await prisma.session.findMany({
            where: {
                id: { in: config.sessionIds },
                organizationId: config.organizationId
            },
            include: {
                Vehicle: {
                    select: {
                        id: true,
                        name: true
                    }
                }
            }
        });
        const sessionMap = new Map(allSessions.map(s => [s.id, s]));

        for (const sessionId of config.sessionIds) {
            const session = sessionMap.get(sessionId);

            if (!session) {
                logger.warn(`Sesión ${sessionId} no encontrada`);
                continue;
            }

            const sessionDate = session.startTime.toISOString().split('T')[0];

            sessions.push({
                sessionId: session.id,
                vehicleId: session.vehicleId,
                vehicleName: session.Vehicle.name ?? '',
                startTime: session.startTime.toISOString(),
                endTime: session.endTime?.toISOString() || null,
                date: sessionDate
            });
            sessionTypes.push(session.type);

            // ✅ OPTIMIZACIÓN: Intentar obtener métricas del caché primero
            const cachedMetricsRaw = await ReportCache.getSessionMetrics(sessionId);
            const cachedMetrics = cachedMetricsRaw as { totalDistanceKm: number; totalDurationSeconds: number; avgSpeed: number; maxSpeed: number } | null;
            let officialMetrics: {
                totalDistanceKm: number;
                totalDurationSeconds: number;
                avgSpeed: number;
                maxSpeed: number;
            } | null = cachedMetrics || null;

            if (!cachedMetrics) {
                try {
                    // Llamar al servicio de timeline para obtener métricas oficiales
                    const { generateTimelineFromSessions } = await import('./TimelineGeneratorService');
                    const timelineData = await generateTimelineFromSessions([sessionId], config.organizationId);

                    // Calcular métricas desde el timeline generado
                    if (timelineData?.timeline && timelineData.timeline.length > 0) {
                        // Calcular distancia desde puntos GPS del timeline
                        const timelineGPSPoints = timelineData.timeline
                            .filter(p => p.lat && p.lon)
                            .map(p => ({ latitude: p.lat, longitude: p.lon }));

                        const calculatedDistance = timelineGPSPoints.length > 1
                            ? this.calculateDistance(timelineGPSPoints)
                            : 0;

                        // Calcular duración desde primer y último punto
                        const firstPoint = timelineData.timeline[0];
                        const lastPoint = timelineData.timeline[timelineData.timeline.length - 1];
                        const calculatedDuration = firstPoint && lastPoint
                            ? Math.floor((lastPoint.tMs - firstPoint.tMs) / 1000)
                            : 0;

                        // Calcular velocidades
                        const speeds = timelineData.timeline
                            .map(p => p.speedKmh)
                            .filter((s): s is number => s !== null && s > 0 && s < 200);

                        const calculatedAvgSpeed = calculatedDuration > 0 && calculatedDistance > 0
                            ? (calculatedDistance / (calculatedDuration / 3600))
                            : (speeds.length > 0 ? speeds.reduce((a, b) => a + b, 0) / speeds.length : 0);

                        const calculatedMaxSpeed = speeds.length > 0 ? Math.max(...speeds) : 0;

                        officialMetrics = {
                            totalDistanceKm: calculatedDistance,
                            totalDurationSeconds: calculatedDuration,
                            avgSpeed: calculatedAvgSpeed,
                            maxSpeed: calculatedMaxSpeed
                        };

                        // Cachear métricas
                        await ReportCache.cacheSessionMetrics(sessionId, officialMetrics);

                        logger.info('Métricas calculadas desde timeline', { sessionId, officialMetrics });
                    }
                } catch (error) {
                    logger.warn('No se pudieron obtener métricas del timeline, usando cálculo desde BD', {
                        sessionId,
                        error: error instanceof Error ? error.message : String(error)
                    });
                }
            }

            // Fix: usar withTimeout para evitar memory leak con sesiones grandes
            const gpsPoints = await withTimeout(
                prisma.gpsMeasurement.findMany({
                    where: { sessionId },
                    select: {
                        timestamp: true,
                        speed: true,
                        latitude: true,
                        longitude: true
                    },
                    orderBy: { timestamp: 'asc' },
                    take: 50000, // Límite máximo de puntos GPS
                }),
                PRISMA_QUERY_TIMEOUT_MS,
                'gpsMeasurement.findMany'
            ) ?? [];

            const stabilityEvents = await withTimeout(
                prisma.stability_events.findMany({
                    where: { session_id: sessionId },
                    orderBy: { timestamp: 'asc' },
                    take: 10000,
                }),
                PRISMA_QUERY_TIMEOUT_MS,
                'stability_events.findMany'
            ) ?? [];

            const speedViolations = await withTimeout(
                prisma.speedViolation.findMany({
                    where: { sessionId },
                    orderBy: { timestamp: 'asc' },
                    take: 10000,
                }),
                PRISMA_QUERY_TIMEOUT_MS,
                'speedViolation.findMany'
            ) ?? [];

            // GeofenceEvent no tiene sessionId directamente, buscar por vehicleId y timestamp
            const geofenceEvents = await withTimeout(
                prisma.geofenceEvent.findMany({
                    where: {
                        vehicleId: session.vehicleId,
                        timestamp: {
                            gte: session.startTime,
                            lte: session.endTime || new Date()
                        },
                        organizationId: config.organizationId
                    },
                    include: {
                        Geofence: {
                            select: {
                                name: true
                            }
                        }
                    },
                    orderBy: { timestamp: 'asc' },
                    take: 5000,
                }),
                PRISMA_QUERY_TIMEOUT_MS,
                'geofenceEvent.findMany'
            ) ?? [];

            // Calcular métricas básicas (usar oficiales si están disponibles)
            const totalDistanceKm = officialMetrics?.totalDistanceKm ?? this.calculateDistance(gpsPoints);
            const totalDurationSeconds = officialMetrics?.totalDurationSeconds ?? (session.endTime
                ? Math.floor((session.endTime.getTime() - session.startTime.getTime()) / 1000)
                : 0);
            const avgSpeed = officialMetrics?.avgSpeed ?? (totalDurationSeconds > 0
                ? (totalDistanceKm / (totalDurationSeconds / 3600))
                : 0);
            const maxSpeed = officialMetrics?.maxSpeed ?? (gpsPoints.length > 0
                ? Math.max(...gpsPoints.map(p => p.speed || 0))
                : 0);

            // Calcular tiempo con rotativo (desde rotativoMeasurement)
            const rotativoMeasurements = await withTimeout(
                prisma.rotativoMeasurement.findMany({
                    where: { sessionId },
                    orderBy: { timestamp: 'asc' },
                    take: 10000,
                }),
                PRISMA_QUERY_TIMEOUT_MS,
                'rotativoMeasurement.findMany'
            ) ?? [];

            const rotativoTimeSeconds = this.calculateRotativoTime(
                rotativoMeasurements,
                session.startTime,
                session.endTime || new Date()
            );

            const rotativoPercentage = totalDurationSeconds > 0
                ? (rotativoTimeSeconds / totalDurationSeconds) * 100
                : 0;

            // Calcular segmentos operativos (desde OperationalStateSegments)
            const segments = await withTimeout(
                prisma.operationalStateSegment.findMany({
                    where: { sessionId },
                    orderBy: { startTime: 'asc' },
                    take: 1000,
                }),
                PRISMA_QUERY_TIMEOUT_MS,
                'operationalStateSegment.findMany'
            ) ?? [];

            const segmentMetrics = this.calculateSegmentMetrics(segments, totalDurationSeconds);

            metrics.push({
                sessionId: session.id,
                totalDistanceKm,
                totalDurationSeconds,
                avgSpeed,
                maxSpeed,
                rotativoTimeSeconds,
                rotativoPercentage,
                totalEvents: stabilityEvents.length + speedViolations.length + geofenceEvents.length,
                stabilityEvents: stabilityEvents.length,
                speedViolations: speedViolations.length,
                geofenceEvents: geofenceEvents.length,
                segments: segmentMetrics
            });

            // Formatear eventos
            events.push({
                sessionId: session.id,
                stabilityEvents: stabilityEvents.map(e => ({
                    timestamp: e.timestamp.toISOString(),
                    tipo: e.type,
                    severidad: e.severity ?? '',
                    si: ((e.details as Record<string, unknown>)?.['si'] as number | undefined) || 0,
                    lat: e.lat || 0,
                    lon: e.lon || 0,
                    turnDirection: (e.details as Record<string, unknown>)?.['turnDirection'] as string | undefined
                })),
                speedViolations: speedViolations.map(v => ({
                    timestamp: v.timestamp.toISOString(),
                    velocidad: v.speed || 0,
                    limite: v.speedLimit || 0,
                    exceso: (v.speed || 0) - (v.speedLimit || 0),
                    tipoVia: v.roadType || undefined,
                    lat: v.lat ?? 0,
                    lon: v.lon ?? 0
                })),
                geofenceEvents: geofenceEvents.map(e => ({
                    timestamp: e.timestamp.toISOString(),
                    type: e.type as 'ENTER' | 'EXIT',
                    geofenceName: e.Geofence?.name ?? 'Geocerca',
                    lat: (e as { lat?: number; latitude?: number }).lat ?? (e as { lat?: number; latitude?: number }).latitude ?? 0,
                    lon: (e as { lon?: number; longitude?: number }).lon ?? (e as { lon?: number; longitude?: number }).longitude ?? 0
                }))
            });

            // ✅ OPTIMIZACIÓN: Obtener datos de estabilidad para gráficas (con downsampling mejorado)
            if (config.options?.includeCharts) {
                // Aplicar downsampling en la consulta: obtener cada N punto
                const totalMeasurements = await prisma.stabilityMeasurement.count({
                    where: { sessionId }
                });

                const MAX_POINTS = 2000; // Máximo de puntos para gráficas
                const step = totalMeasurements > MAX_POINTS
                    ? Math.ceil(totalMeasurements / MAX_POINTS)
                    : 1;

                // Si hay muchos puntos, usar skip/take para downsampling
                let stabilityMeasurements;
                if (step > 1) {
                    // Obtener todos y hacer downsampling en memoria (más preciso)
                    const allMeasurements = await prisma.stabilityMeasurement.findMany({
                        where: { sessionId },
                        select: {
                            timestamp: true,
                            si: true,
                            roll: true,
                            pitch: true,
                            gx: true,
                            gy: true,
                            gz: true
                        },
                        orderBy: { timestamp: 'asc' }
                    });

                    // Downsampling uniforme
                    stabilityMeasurements = allMeasurements.filter((_, idx) => idx % step === 0);
                    logger.debug('Downsampling aplicado a datos de estabilidad', {
                        sessionId,
                        original: totalMeasurements,
                        sampled: stabilityMeasurements.length,
                        step
                    });
                } else {
                    stabilityMeasurements = await prisma.stabilityMeasurement.findMany({
                        where: { sessionId },
                        select: {
                            timestamp: true,
                            si: true,
                            roll: true,
                            pitch: true,
                            gx: true,
                            gy: true,
                            gz: true
                        },
                        orderBy: { timestamp: 'asc' }
                    });
                }

                stabilityData.push({
                    sessionId: session.id,
                    measurements: stabilityMeasurements.map(m => ({
                        timestamp: m.timestamp.toISOString(),
                        si: m.si,
                        roll: m.roll || 0,
                        pitch: m.pitch || 0,
                        gx: m.gx,
                        gy: m.gy,
                        gz: m.gz
                    }))
                });
            }
        }

        // DOM-002: Validar que las sesiones a comparar tengan el mismo tipo
        if (config.type === 'comparison' && sessionTypes.length === 2 && sessionTypes[0] !== sessionTypes[1]) {
            throw new Error('Las sesiones a comparar deben ser del mismo tipo (ROUTINE, TRAINING, etc.)');
        }

        // Calcular análisis comparativo si es tipo comparison
        let comparison: FormacionReportData['comparison'] | undefined;
        if (config.type === 'comparison' && metrics.length === 2) {
            comparison = this.calculateComparison(metrics[0], metrics[1]);
        }

        // ✅ NUEVO: Calcular estadísticas avanzadas
        let advancedStatistics: FormacionReportData['advancedStatistics'] | undefined;
        let aiAnalysis: FormacionReportData['aiAnalysis'] | undefined;
        if (config.options?.includeAnalysis) {
            try {
                // Preparar todos los eventos en formato unificado
                const allEvents: Array<{
                    timestamp: string | Date;
                    vehicleId?: string;
                    vehicleName?: string;
                    type?: string;
                    severity?: string;
                    lat?: number;
                    lon?: number;
                    speed?: number;
                }> = [];

                events.forEach(eventData => {
                    // Eventos de estabilidad
                    eventData.stabilityEvents.forEach(e => {
                        allEvents.push({
                            timestamp: e.timestamp,
                            vehicleId: sessions.find(s => s.sessionId === eventData.sessionId)?.vehicleId,
                            vehicleName: sessions.find(s => s.sessionId === eventData.sessionId)?.vehicleName,
                            type: 'estabilidad',
                            severity: e.severidad,
                            lat: e.lat,
                            lon: e.lon
                        });
                    });

                    // Violaciones de velocidad
                    eventData.speedViolations.forEach(v => {
                        allEvents.push({
                            timestamp: v.timestamp,
                            vehicleId: sessions.find(s => s.sessionId === eventData.sessionId)?.vehicleId,
                            vehicleName: sessions.find(s => s.sessionId === eventData.sessionId)?.vehicleName,
                            type: 'velocidad',
                            severity: v.exceso > 20 ? 'grave' : v.exceso > 10 ? 'moderada' : 'leve',
                            lat: v.lat,
                            lon: v.lon,
                            speed: v.velocidad
                        });
                    });

                    // Eventos de geocercas
                    eventData.geofenceEvents.forEach(g => {
                        allEvents.push({
                            timestamp: g.timestamp,
                            vehicleId: sessions.find(s => s.sessionId === eventData.sessionId)?.vehicleId,
                            vehicleName: sessions.find(s => s.sessionId === eventData.sessionId)?.vehicleName,
                            type: 'geofence',
                            severity: 'leve',
                            lat: g.lat,
                            lon: g.lon
                        });
                    });
                });

                // Obtener lista de vehículos
                const vehicles = sessions.map(s => ({
                    id: s.vehicleId,
                    name: s.vehicleName
                }));

                // Calcular estadísticas avanzadas
                const stats = calculateAdvancedStatistics(allEvents, vehicles);

                advancedStatistics = {
                    temporal: {
                        byHour: stats.temporal.byHour,
                        byDayOfWeek: stats.temporal.byDayOfWeek,
                        peakHours: stats.temporal.peakHours,
                        peakDays: stats.temporal.peakDays
                    },
                    byVehicle: stats.byVehicle.map(v => ({
                        vehicleId: v.vehicleId,
                        vehicleName: v.vehicleName,
                        totalEvents: v.totalEvents,
                        percentage: v.percentage,
                        byType: v.byType,
                        bySeverity: v.bySeverity
                    })),
                    patterns: {
                        clusters: stats.patterns.clusters.map(c => ({
                            center: c.center,
                            radius: c.radius,
                            eventCount: c.eventCount,
                            severity: c.severity,
                            description: c.description
                        })),
                        trends: stats.patterns.trends.map(t => ({
                            metric: t.metric,
                            direction: t.direction,
                            change: t.change,
                            description: t.description
                        }))
                    },
                    summary: {
                        totalEvents: stats.summary.totalEvents,
                        avgEventsPerHour: stats.summary.avgEventsPerHour,
                        mostActiveVehicle: stats.summary.mostActiveVehicle,
                        mostActiveHour: stats.summary.mostActiveHour,
                        mostActiveDay: stats.summary.mostActiveDay,
                        riskLevel: stats.summary.riskLevel
                    }
                };

                logger.info('Estadísticas avanzadas calculadas', {
                    totalEvents: stats.summary.totalEvents,
                    riskLevel: stats.summary.riskLevel
                });

                // ✅ NUEVO: Generar análisis IA si está habilitado
                if (config.options?.includeNarratives || config.options?.includeAnalysis) {
                    try {
                        const vehicleName = sessions.length > 0 ? sessions[0].vehicleName : 'Vehículo';
                        const executiveSummary = generateExecutiveSummary(stats, metrics, vehicleName);
                        const recommendations = generateAIRecommendations(stats, metrics, executiveSummary);
                        const patternInsights = detectPatternInsights(stats);

                        aiAnalysis = {
                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                            executiveSummary: executiveSummary as any,
                            recommendations,
                            patternInsights
                        };

                        logger.info('Análisis IA generado', {
                            recommendationsCount: recommendations.length,
                            insightsCount: patternInsights.length,
                            performanceScore: executiveSummary.performance.score
                        });
                    } catch (error) {
                        logger.warn('Error generando análisis IA', {
                            error: error instanceof Error ? error.message : String(error)
                        });
                    }
                }
            } catch (error) {
                logger.warn('Error calculando estadísticas avanzadas', {
                    error: error instanceof Error ? error.message : String(error)
                });
            }
        }

        return {
            sessions,
            metrics,
            events,
            stabilityData,
            comparison,
            advancedStatistics,
            aiAnalysis
        };
    }

    /**
     * Calcula distancia total desde puntos GPS
     */
    private static calculateDistance(gpsPoints: Array<{ latitude: number; longitude: number }>): number {
        if (gpsPoints.length < 2) return 0;

        let totalDistance = 0;
        for (let i = 1; i < gpsPoints.length; i++) {
            const prev = gpsPoints[i - 1];
            const curr = gpsPoints[i];
            totalDistance += this.haversineDistance(
                prev.latitude,
                prev.longitude,
                curr.latitude,
                curr.longitude
            );
        }

        return totalDistance / 1000; // Convertir a km
    }

    /**
     * Fórmula de Haversine para calcular distancia entre dos puntos GPS
     * @deprecated Usar haversineDistance de src/utils/geo.ts
     */
    private static haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
        return geoHaversineDistanceKm(lat1, lon1, lat2, lon2) * 1000; // Convert km to meters
    }

    /**
     * Calcula tiempo con rotativo encendido
     */
    private static calculateRotativoTime(
        rotativoMeasurements: Array<{ timestamp: Date; state: string | boolean }>,
        startTime: Date,
        endTime: Date
    ): number {
        if (rotativoMeasurements.length === 0) return 0;

        let totalTime = 0;
        let lastState: 'ON' | 'OFF' = 'OFF';
        let lastTimestamp = startTime;

        for (const measurement of rotativoMeasurements) {
            // RotativoMeasurement.state puede ser string ('ON'/'OFF') o boolean
            const stateValue = typeof measurement.state === 'boolean'
                ? (measurement.state ? 'ON' : 'OFF')
                : String(measurement.state);
            const currentState = stateValue === 'ON' ? 'ON' : 'OFF';

            if (lastState === 'ON' && currentState === 'ON') {
                // Continuar contando
                const duration = (measurement.timestamp.getTime() - lastTimestamp.getTime()) / 1000;
                totalTime += duration;
            } else if (lastState === 'OFF' && currentState === 'ON') {
                // Inicio de período ON
                lastState = 'ON';
            } else if (lastState === 'ON' && currentState === 'OFF') {
                // Fin de período ON
                const duration = (measurement.timestamp.getTime() - lastTimestamp.getTime()) / 1000;
                totalTime += duration;
                lastState = 'OFF';
            }

            lastTimestamp = measurement.timestamp;
        }

        // Si terminó con rotativo ON, contar hasta endTime
        if (lastState === 'ON') {
            const duration = (endTime.getTime() - lastTimestamp.getTime()) / 1000;
            totalTime += duration;
        }

        return totalTime;
    }

    /**
     * Calcula métricas por segmento operativo
     */
    private static calculateSegmentMetrics(
        segments: Array<{ clave: number; startTime: Date; endTime: Date; durationSeconds: number }>,
        totalDuration: number
    ): Array<{ clave: number; nombre: string; duracionSegundos: number; percentage: number }> {
        const segmentNames: Record<number, string> = {
            0: 'Clave 0 - Mantenimiento',
            1: 'Clave 1 - Base',
            2: 'Clave 2 - Traslado',
            3: 'Clave 3 - Intervención',
            5: 'Clave 5 - Traslado con Rotativo'
        };

        const segmentDurations: Record<number, number> = {};

        for (const segment of segments) {
            // Usar durationSeconds si está disponible, sino calcular
            const duration = segment.durationSeconds ||
                ((segment.endTime.getTime() - segment.startTime.getTime()) / 1000);
            segmentDurations[segment.clave] = (segmentDurations[segment.clave] || 0) + duration;
        }

        return Object.entries(segmentDurations).map(([clave, duracion]) => ({
            clave: Number(clave),
            nombre: segmentNames[Number(clave)] || `Clave ${clave}`,
            duracionSegundos: duracion,
            percentage: totalDuration > 0 ? (duracion / totalDuration) * 100 : 0
        }));
    }

    /**
     * Calcula análisis comparativo entre dos sesiones
     */
    private static calculateComparison(
        metricsA: FormacionReportData['metrics'][0],
        metricsB: FormacionReportData['metrics'][0]
    ): FormacionReportData['comparison'] {
        const differences: NonNullable<FormacionReportData['comparison']>['differences'] = [];
        const recommendations: string[] = [];

        // Comparar distancia
        const distanceDiff = metricsA.totalDistanceKm - metricsB.totalDistanceKm;
        const distancePct = metricsB.totalDistanceKm > 0
            ? (distanceDiff / metricsB.totalDistanceKm) * 100
            : 0;
        differences.push({
            metric: 'Distancia Total',
            sessionA: `${metricsA.totalDistanceKm.toFixed(2)} km`,
            sessionB: `${metricsB.totalDistanceKm.toFixed(2)} km`,
            difference: `${distanceDiff > 0 ? '+' : ''}${distanceDiff.toFixed(2)} km`,
            percentage: distancePct
        });

        // Comparar duración
        const durationDiff = metricsA.totalDurationSeconds - metricsB.totalDurationSeconds;
        const durationPct = metricsB.totalDurationSeconds > 0
            ? (durationDiff / metricsB.totalDurationSeconds) * 100
            : 0;
        differences.push({
            metric: 'Duración',
            sessionA: this.formatDuration(metricsA.totalDurationSeconds),
            sessionB: this.formatDuration(metricsB.totalDurationSeconds),
            difference: `${durationDiff > 0 ? '+' : ''}${this.formatDuration(Math.abs(durationDiff))}`,
            percentage: durationPct
        });

        // Comparar velocidad promedio
        const speedDiff = metricsA.avgSpeed - metricsB.avgSpeed;
        differences.push({
            metric: 'Velocidad Promedio',
            sessionA: `${metricsA.avgSpeed.toFixed(1)} km/h`,
            sessionB: `${metricsB.avgSpeed.toFixed(1)} km/h`,
            difference: `${speedDiff > 0 ? '+' : ''}${speedDiff.toFixed(1)} km/h`
        });

        // Comparar velocidad máxima
        const maxSpeedDiff = metricsA.maxSpeed - metricsB.maxSpeed;
        differences.push({
            metric: 'Velocidad Máxima',
            sessionA: `${metricsA.maxSpeed.toFixed(1)} km/h`,
            sessionB: `${metricsB.maxSpeed.toFixed(1)} km/h`,
            difference: `${maxSpeedDiff > 0 ? '+' : ''}${maxSpeedDiff.toFixed(1)} km/h`
        });

        // Comparar tiempo con rotativo
        const rotativoDiff = metricsA.rotativoPercentage - metricsB.rotativoPercentage;
        differences.push({
            metric: 'Tiempo con Rotativo',
            sessionA: `${metricsA.rotativoPercentage.toFixed(1)}%`,
            sessionB: `${metricsB.rotativoPercentage.toFixed(1)}%`,
            difference: `${rotativoDiff > 0 ? '+' : ''}${rotativoDiff.toFixed(1)}%`
        });

        // Comparar eventos totales
        const eventsDiff = metricsA.totalEvents - metricsB.totalEvents;
        const eventsPct = metricsB.totalEvents > 0
            ? (eventsDiff / metricsB.totalEvents) * 100
            : 0;
        differences.push({
            metric: 'Total Eventos',
            sessionA: metricsA.totalEvents.toString(),
            sessionB: metricsB.totalEvents.toString(),
            difference: `${eventsDiff > 0 ? '+' : ''}${eventsDiff}`,
            percentage: eventsPct
        });

        // Comparar eventos de estabilidad
        const stabilityEventsDiff = metricsA.stabilityEvents - metricsB.stabilityEvents;
        differences.push({
            metric: 'Eventos de Estabilidad',
            sessionA: metricsA.stabilityEvents.toString(),
            sessionB: metricsB.stabilityEvents.toString(),
            difference: `${stabilityEventsDiff > 0 ? '+' : ''}${stabilityEventsDiff}`
        });

        // Comparar violaciones de velocidad
        const speedViolationsDiff = metricsA.speedViolations - metricsB.speedViolations;
        differences.push({
            metric: 'Violaciones de Velocidad',
            sessionA: metricsA.speedViolations.toString(),
            sessionB: metricsB.speedViolations.toString(),
            difference: `${speedViolationsDiff > 0 ? '+' : ''}${speedViolationsDiff}`
        });

        // Comparar distribución de claves operativas
        if (metricsA.segments.length > 0 && metricsB.segments.length > 0) {
            const segmentNames = new Set([
                ...metricsA.segments.map(s => s.nombre),
                ...metricsB.segments.map(s => s.nombre)
            ]);

            for (const segmentName of segmentNames) {
                const segmentA = metricsA.segments.find(s => s.nombre === segmentName);
                const segmentB = metricsB.segments.find(s => s.nombre === segmentName);

                if (segmentA && segmentB) {
                    const pctDiff = segmentA.percentage - segmentB.percentage;
                    differences.push({
                        metric: `Tiempo en ${segmentName}`,
                        sessionA: `${segmentA.percentage.toFixed(1)}%`,
                        sessionB: `${segmentB.percentage.toFixed(1)}%`,
                        difference: `${pctDiff > 0 ? '+' : ''}${pctDiff.toFixed(1)}%`
                    });
                }
            }
        }

        // Generar recomendaciones mejoradas
        const eventsDiffAbs = Math.abs(eventsDiff);
        if (eventsDiffAbs > 0) {
            if (metricsA.totalEvents > metricsB.totalEvents) {
                recommendations.push(
                    `La sesión A presenta ${eventsDiffAbs} evento${eventsDiffAbs > 1 ? 's' : ''} más que la sesión B ` +
                    `(${eventsPct > 0 ? '+' : ''}${eventsPct.toFixed(1)}%). ` +
                    `Se recomienda analizar las causas de los eventos adicionales y aplicar técnicas de conducción más suaves.`
                );
            } else {
                recommendations.push(
                    `La sesión B presenta ${eventsDiffAbs} evento${eventsDiffAbs > 1 ? 's' : ''} más que la sesión A. ` +
                    `La sesión A muestra un mejor desempeño en términos de estabilidad. ` +
                    `Se recomienda replicar las técnicas de conducción de la sesión A.`
                );
            }
        }

        const speedPct = metricsB.avgSpeed > 0
            ? ((metricsA.avgSpeed - metricsB.avgSpeed) / metricsB.avgSpeed) * 100
            : 0;
        if (Math.abs(speedPct) > 10) {
            if (speedPct > 0) {
                recommendations.push(
                    `La sesión A tiene una velocidad promedio ${speedPct.toFixed(1)}% mayor que la sesión B. ` +
                    `Velocidades más altas pueden aumentar el riesgo de eventos de estabilidad. ` +
                    `Se recomienda mantener velocidades más moderadas para mejorar la estabilidad.`
                );
            } else {
                recommendations.push(
                    `La sesión B tiene una velocidad promedio ${Math.abs(speedPct).toFixed(1)}% mayor que la sesión A. ` +
                    `Aunque mayor velocidad puede ser eficiente, debe balancearse con la seguridad y estabilidad.`
                );
            }
        }

        if (Math.abs(rotativoDiff) > 10) {
            if (rotativoDiff > 0) {
                recommendations.push(
                    `La sesión A utilizó el rotativo ${rotativoDiff.toFixed(1)}% más tiempo que la sesión B. ` +
                    `Mayor uso del rotativo puede indicar más actividad operativa o emergencias.`
                );
            } else {
                recommendations.push(
                    `La sesión B utilizó el rotativo ${Math.abs(rotativoDiff).toFixed(1)}% más tiempo que la sesión A. ` +
                    `Esto puede indicar diferencias en el tipo de operación entre sesiones.`
                );
            }
        }

        if (speedViolationsDiff > 0) {
            recommendations.push(
                `La sesión A tiene ${speedViolationsDiff} violación${speedViolationsDiff > 1 ? 'es' : ''} de velocidad más que la sesión B. ` +
                `Se recomienda revisar el cumplimiento de límites de velocidad y aplicar técnicas de conducción más respetuosas con las normas.`
            );
        } else if (speedViolationsDiff < 0) {
            recommendations.push(
                `La sesión B tiene ${Math.abs(speedViolationsDiff)} violación${Math.abs(speedViolationsDiff) > 1 ? 'es' : ''} de velocidad más que la sesión A. ` +
                `La sesión A muestra mejor cumplimiento de límites de velocidad.`
            );
        }

        // Análisis de eficiencia
        const efficiencyA = metricsA.totalDistanceKm / (metricsA.totalDurationSeconds / 3600);
        const efficiencyB = metricsB.totalDistanceKm / (metricsB.totalDurationSeconds / 3600);
        if (Math.abs(efficiencyA - efficiencyB) > 5) {
            if (efficiencyA > efficiencyB) {
                recommendations.push(
                    `La sesión A muestra mayor eficiencia operativa (${efficiencyA.toFixed(1)} km/h promedio vs ${efficiencyB.toFixed(1)} km/h). ` +
                    `Esto indica mejor aprovechamiento del tiempo de operación.`
                );
            } else {
                recommendations.push(
                    `La sesión B muestra mayor eficiencia operativa (${efficiencyB.toFixed(1)} km/h promedio vs ${efficiencyA.toFixed(1)} km/h). ` +
                    `Se recomienda analizar los factores que contribuyen a esta mayor eficiencia.`
                );
            }
        }

        // Resumen general
        if (recommendations.length === 0) {
            recommendations.push(
                'Ambas sesiones muestran métricas similares. No se detectaron diferencias significativas que requieran atención inmediata.'
            );
        }

        return {
            differences,
            recommendations
        };
    }

    /**
     * Formatea duración en segundos a formato legible
     */
    private static formatDuration(seconds: number): string {
        const hours = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);

        if (hours > 0) {
            return `${hours}h ${mins}m ${secs}s`;
        } else if (mins > 0) {
            return `${mins}m ${secs}s`;
        } else {
            return `${secs}s`;
        }
    }

    /**
     * Genera informe Word
     */
    private static async generateWordReport(
        config: FormacionReportConfig,
        data: FormacionReportData
    ): Promise<{ filePath: string; size: number; downloadUrl: string }> {
        // Preparar configuración para WordExportService
        const wordConfig: WordReportConfig = {
            title: config.type === 'comparison'
                ? 'Informe Comparativo de Sesiones'
                : 'Informe de Sesión Operativa',
            organizationId: config.organizationId,
            sessionId: config.sessionIds[0],
            date: new Date()
        };

        // Preparar datos para WordExportService con información completa
        const sessionMetrics = data.metrics[0];
        const sessionInfo = data.sessions[0];

        type ExtendedWordReportData = WordReportData & {
            narratives?: FormacionReportData['narratives'];
            aiAnalysis?: FormacionReportData['aiAnalysis'];
        };
        const wordData: ExtendedWordReportData = {
            summary: {
                totalSamples: data.stabilityData[0]?.measurements.length || 0,
                minStability: data.stabilityData[0] && data.stabilityData[0].measurements.length > 0
                    ? Math.min(...data.stabilityData[0].measurements.map(m => m.si))
                    : 1.0,
                avgStability: data.stabilityData[0] && data.stabilityData[0].measurements.length > 0
                    ? data.stabilityData[0].measurements.reduce((sum, m) => sum + m.si, 0) / data.stabilityData[0].measurements.length
                    : 0.0,
                totalEvents: data.events[0]?.stabilityEvents.length || 0,
                criticalEvents: data.events[0]?.stabilityEvents.filter(e => e.severidad === 'GRAVE').length || 0
            },
            criticalPoints: data.events[0]?.stabilityEvents
                .filter(e => e.severidad === 'GRAVE' || e.severidad === 'MODERADA')
                .slice(0, PDF_EVENT_LIMITS.MAX_SAMPLE_EVENTS) // ✅ CORRECCIÓN P1: Usar límite unificado
                .map(e => ({
                    timestamp: new Date(e.timestamp),
                    stability: e.si,
                    lat: e.lat,
                    lon: e.lon,
                    type: e.tipo
                }))
        };

        // Añadir información adicional al título y metadatos
        if (sessionInfo) {
            wordConfig.vehicle = sessionInfo.vehicleName;
            wordConfig.client = `Sesión del ${new Date(sessionInfo.date).toLocaleDateString('es-ES')}`;
        }

        // Añadir información de métricas al resumen si está disponible
        if (sessionMetrics) {
            // Extender el resumen con métricas operativas
            wordData.summary.operationalMetrics = {
                totalDistanceKm: sessionMetrics.totalDistanceKm,
                totalDurationSeconds: sessionMetrics.totalDurationSeconds,
                avgSpeed: sessionMetrics.avgSpeed,
                maxSpeed: sessionMetrics.maxSpeed,
                rotativoTimeSeconds: sessionMetrics.rotativoTimeSeconds,
                rotativoPercentage: sessionMetrics.rotativoPercentage,
                segments: sessionMetrics.segments
            };
        }

        // Generar gráficas si hay datos de estabilidad y está habilitado
        if (config.options?.includeCharts && data.stabilityData.length > 0 && data.stabilityData[0].measurements.length > 0) {
            const measurements = data.stabilityData[0].measurements;
            const chartsDir = path.join(process.env.REPORTS_DIR || path.resolve('./reports'), 'charts');
            await fs.mkdir(chartsDir, { recursive: true });

            const charts: Array<{ path: string; title: string; description?: string }> = [];

            try {
                // ✅ OPTIMIZACIÓN: Usar caché para gráficas
                const sessionId = data.sessions[0]?.sessionId || 'unknown';
                const dataHash = ReportCache.hashData(measurements);

                // Gráfica de SI
                const siChartKey = ReportCache.generateChartKey('si', sessionId, dataHash);
                let siChart = await ReportCache.getChart(siChartKey);
                if (!siChart) {
                    siChart = await generateSIChart(measurements);
                    if (siChart) {
                        await ReportCache.cacheChart(siChartKey, siChart);
                    }
                }
                if (siChart) {
                    const siPath = path.join(chartsDir, `si-${Date.now()}.png`);
                    await fs.writeFile(siPath, siChart);
                    charts.push({
                        path: siPath,
                        title: 'Evolución del Stability Index (SI)',
                        description: 'Gráfica que muestra la evolución del índice de estabilidad a lo largo de la sesión'
                    });
                }

                // Gráfica de Roll/Pitch
                const rollPitchChartKey = ReportCache.generateChartKey('roll-pitch', sessionId, dataHash);
                let rollPitchChart = await ReportCache.getChart(rollPitchChartKey);
                if (!rollPitchChart) {
                    rollPitchChart = await generateRollPitchChart(measurements);
                    if (rollPitchChart) {
                        await ReportCache.cacheChart(rollPitchChartKey, rollPitchChart);
                    }
                }
                if (rollPitchChart) {
                    const rollPitchPath = path.join(chartsDir, `roll-pitch-${Date.now()}.png`);
                    await fs.writeFile(rollPitchPath, rollPitchChart);
                    charts.push({
                        path: rollPitchPath,
                        title: 'Evolución de Roll y Pitch',
                        description: 'Gráfica que muestra la evolución de los ángulos de inclinación lateral (roll) y longitudinal (pitch)'
                    });
                }

                // Gráfica de Velocidad Angular
                const angularChartKey = ReportCache.generateChartKey('angular-velocity', sessionId, dataHash);
                let angularVelocityChart = await ReportCache.getChart(angularChartKey);
                if (!angularVelocityChart) {
                    angularVelocityChart = await generateAngularVelocityChart(measurements);
                    if (angularVelocityChart) {
                        await ReportCache.cacheChart(angularChartKey, angularVelocityChart);
                    }
                }
                if (angularVelocityChart) {
                    const angularPath = path.join(chartsDir, `angular-${Date.now()}.png`);
                    await fs.writeFile(angularPath, angularVelocityChart);
                    charts.push({
                        path: angularPath,
                        title: 'Velocidad Angular (GX, GY, GZ)',
                        description: 'Gráfica que muestra la evolución de la velocidad angular en los tres ejes'
                    });
                }
            } catch (error) {
                logger.warn('Error generando gráficas para Word', {
                    error: error instanceof Error ? error.message : String(error)
                });
            }

            wordData.charts = charts;
        }

        // Generar mapas si está habilitado
        if (config.options?.includeMaps && data.sessions.length > 0) {
            const sessionId = data.sessions[0].sessionId;
            const mapsDir = path.join(process.env.REPORTS_DIR || path.resolve('./reports'), 'maps');
            await fs.mkdir(mapsDir, { recursive: true });

            const maps: Array<{ path: string; title: string; description?: string }> = [];

            try {
                // Obtener puntos GPS de la sesión
                const gpsPoints = await prisma.gpsMeasurement.findMany({
                    where: { sessionId },
                    select: {
                        latitude: true,
                        longitude: true
                    },
                    orderBy: { timestamp: 'asc' },
                    take: PDF_EVENT_LIMITS.MAX_EVENTS_FROM_DB // ✅ CORRECCIÓN P1: Usar límite unificado
                });

                if (gpsPoints.length > 0) {
                    const gpsPointsFormatted = gpsPoints
                        .filter(p => p.latitude && p.longitude)
                        .map(p => ({ lat: p.latitude!, lon: p.longitude! }));

                    // Obtener eventos críticos para marcadores
                    const criticalEvents = data.events[0]?.stabilityEvents
                        .filter(e => e.severidad === 'GRAVE' || e.severidad === 'MODERADA')
                        .map(e => ({ lat: e.lat, lon: e.lon, type: e.tipo })) || [];

                    // Generar mapa
                    const routeMap = await generateRouteMap(gpsPointsFormatted, criticalEvents);
                    if (routeMap) {
                        const mapPath = path.join(mapsDir, `route-${Date.now()}.png`);
                        await fs.writeFile(mapPath, routeMap);
                        maps.push({
                            path: mapPath,
                            title: 'Mapa de Ruta',
                            description: 'Mapa que muestra la ruta GPS de la sesión con marcadores de eventos críticos'
                        });
                    }
                }
            } catch (error) {
                logger.warn('Error generando mapa para Word', {
                    error: error instanceof Error ? error.message : String(error)
                });
            }

            wordData.maps = maps;
        }

        // Añadir narrativas si están disponibles
        if (data.narratives && data.narratives.length > 0) {
            wordData.narratives = data.narratives;
        }

        // ✅ NUEVO: Añadir análisis IA si está disponible
        if (data.aiAnalysis) {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- AI analysis shape varies
            wordData.aiAnalysis = data.aiAnalysis as any;
        }

        const { filePath, size } = await WordExportService.generateWordReport(wordConfig, wordData);

        const fileName = path.basename(filePath);
        const downloadUrl = `/api/formacion/reports/download/${encodeURIComponent(fileName)}`;

        return { filePath, size, downloadUrl };
    }

    /**
     * Renderiza tabla de eventos de estabilidad en el PDF
     */
    private static renderStabilityEventsTable(
        doc: jsPDF,
        events: Array<{ timestamp: string; tipo?: string; severidad?: string; si?: number; lat?: number; lon?: number }>,
        margin: number,
        pageWidth: number,
        yPosition: number,
        pageHeight: number,
        lineHeight: number
    ): number {
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        for (const e of events) {
            if (yPosition > pageHeight - 25) {
                doc.addPage();
                yPosition = 20;
            }
            const line = `${e.timestamp} | ${e.tipo ?? '-'} | ${e.severidad ?? '-'} | SI: ${e.si ?? '-'}`;
            doc.text(line, margin + 5, yPosition);
            yPosition += lineHeight;
        }
        return yPosition;
    }

    /**
     * Genera informe PDF nativo usando jsPDF
     */
    private static async generatePDFReport(
        config: FormacionReportConfig,
        data: FormacionReportData
    ): Promise<{ filePath: string; size: number; downloadUrl: string }> {
        try {
            logger.info('Generando PDF nativo para informe de formación', {
                type: config.type,
                sessionIds: config.sessionIds
            });

            // ✅ NUEVO: Obtener metadatos del sistema
            const systemVersion = getSystemVersion();
            const reportId = generateReportId();
            const generatedAt = new Date();
            const fullDate = formatFullDate(generatedAt);

            const doc = new jsPDF();
            const pageWidth = doc.internal.pageSize.getWidth();
            const pageHeight = doc.internal.pageSize.getHeight();
            let yPosition = 20;
            const margin = 20;
            const lineHeight = 7;
            const sectionSpacing = 25;
            /** Espaciado tras títulos de sección (16pt) - evita solapamiento con contenido */
            const titleSpacing = 22;
            /** Espaciado tras subtítulos (14pt) */
            const subtitleSpacing = 14;
            const minSpaceBeforeSection = 50;

            const ensureSpace = (required: number) => {
                if (yPosition > pageHeight - required) {
                    doc.addPage();
                    yPosition = 20;
                }
            };

            // ✅ MEJORA: Portada profesional con metadatos completos
            // Header con fondo
            doc.setFillColor(30, 58, 138); // Azul primario
            doc.rect(0, 0, pageWidth, 50, 'F');

            doc.setFontSize(24);
            doc.setTextColor(255, 255, 255);
            doc.setFont('helvetica', 'bold');
            const title = config.type === 'comparison'
                ? 'Informe Comparativo de Sesiones'
                : 'Informe de Sesión Operativa';
            doc.text(title, pageWidth / 2, 25, { align: 'center' });

            doc.setFontSize(12);
            doc.setFont('helvetica', 'normal');
            doc.text('DobackSoft - Sistema de Análisis de Flota', pageWidth / 2, 35, { align: 'center' });

            yPosition = 60;

            const isComparison = config.type === 'comparison' && data.sessions.length >= 2;
            const sessionA = data.sessions[0];
            const sessionB = data.sessions[1];

            // ✅ BLOQUE PRINCIPAL: Sesiones en comparación (solo comparison)
            if (isComparison && sessionA && sessionB) {
                const formatSessionTime = (s: { startTime?: string; endTime?: string }) => {
                    if (!s.startTime) return '-';
                    const start = new Date(s.startTime);
                    const end = s.endTime ? new Date(s.endTime) : null;
                    let out = start.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
                    if (end) out += ` - ${end.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
                    return out;
                };
                const durationSec = (s: { startTime?: string; endTime?: string }) => {
                    if (!s.startTime || !s.endTime) return 0;
                    return Math.floor((new Date(s.endTime).getTime() - new Date(s.startTime).getTime()) / 1000);
                };

                doc.setFillColor(30, 58, 138);
                doc.rect(margin, yPosition, pageWidth - (2 * margin), 6, 'F');
                doc.setFontSize(11);
                doc.setTextColor(255, 255, 255);
                doc.setFont('helvetica', 'bold');
                doc.text('SESIONES EN COMPARACIÓN', margin + 5, yPosition + 4);
                yPosition += 12;

                const colWidth = (pageWidth - 2 * margin - 15) / 2;
                const leftX = margin + 5;
                const rightX = margin + colWidth + 15;

                doc.setFillColor(239, 246, 255);
                doc.rect(margin, yPosition, colWidth + 5, 42, 'F');
                doc.setFillColor(254, 249, 195);
                doc.rect(margin + colWidth + 10, yPosition, colWidth + 5, 42, 'F');

                doc.setFontSize(10);
                doc.setTextColor(30, 58, 138);
                doc.setFont('helvetica', 'bold');
                doc.text('SESIÓN A (referencia)', leftX, yPosition + 8);
                doc.text('SESIÓN B (comparada)', rightX, yPosition + 8);

                doc.setFontSize(9);
                doc.setTextColor(15, 23, 42);
                doc.setFont('helvetica', 'normal');
                doc.text(`Vehículo: ${sessionA.vehicleName}`, leftX, yPosition + 16);
                doc.text(`Vehículo: ${sessionB.vehicleName}`, rightX, yPosition + 16);
                doc.text(`Fecha: ${new Date(sessionA.date).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}`, leftX, yPosition + 22);
                doc.text(`Fecha: ${new Date(sessionB.date).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}`, rightX, yPosition + 22);
                doc.text(`Horario: ${formatSessionTime({ startTime: sessionA.startTime, endTime: sessionA.endTime ?? undefined })}`, leftX, yPosition + 28);
                doc.text(`Horario: ${formatSessionTime({ startTime: sessionB.startTime, endTime: sessionB.endTime ?? undefined })}`, rightX, yPosition + 28);
                doc.text(`Duración: ${this.formatDuration(durationSec({ startTime: sessionA.startTime, endTime: sessionA.endTime ?? undefined }))}`, leftX, yPosition + 34);
                doc.text(`Duración: ${this.formatDuration(durationSec({ startTime: sessionB.startTime, endTime: sessionB.endTime ?? undefined }))}`, rightX, yPosition + 34);
                doc.text(`ID: ${sessionA.sessionId.substring(0, 8)}...`, leftX, yPosition + 40);
                doc.text(`ID: ${sessionB.sessionId.substring(0, 8)}...`, rightX, yPosition + 40);

                yPosition += 50;
                doc.setFontSize(8);
                doc.setTextColor(100, 116, 139);
                doc.text('Este informe compara la Sesión A con la Sesión B para identificar diferencias en métricas, eventos y patrones de conducción.', margin, yPosition);
                yPosition += 10;
            }

            // Caja de Metadatos del Reporte (versión, ID, fecha generación)
            doc.setFillColor(248, 250, 252);
            const metadataBoxHeight = 32;
            doc.roundedRect(margin, yPosition, pageWidth - (2 * margin), metadataBoxHeight, 3, 3, 'F');
            doc.setFontSize(9);
            doc.setTextColor(30, 58, 138);
            doc.setFont('helvetica', 'bold');
            doc.text('INFORMACIÓN DEL REPORTE', margin + 5, yPosition + 8);
            doc.setFontSize(8);
            doc.setTextColor(15, 23, 42);
            doc.setFont('helvetica', 'normal');
            doc.text(`Versión: ${systemVersion.full}  |  Fecha generación: ${fullDate}  |  ID: ${reportId}`, margin + 5, yPosition + 18);
            yPosition += metadataBoxHeight + sectionSpacing;

            // ✅ Resumen Comparativo (solo para comparison) - tabla Sesión A vs Sesión B
            if (config.type === 'comparison' && data.metrics.length >= 2 && data.comparison) {
                ensureSpace(minSpaceBeforeSection);
                doc.setFontSize(16);
                doc.setFont('helvetica', 'bold');
                doc.text('Resumen Comparativo de Métricas', margin, yPosition);
                yPosition += titleSpacing;

                doc.setFontSize(9);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(71, 85, 105);
                const compareIntro = `Comparando: ${sessionA?.vehicleName ?? 'Sesión A'} (${sessionA ? new Date(sessionA.date).toLocaleDateString('es-ES') : '-'}) vs ${sessionB?.vehicleName ?? 'Sesión B'} (${sessionB ? new Date(sessionB.date).toLocaleDateString('es-ES') : '-'})`;
                const introLines = doc.splitTextToSize(compareIntro, pageWidth - 2 * margin);
                doc.text(introLines, margin, yPosition);
                yPosition += introLines.length * lineHeight + 8;
                doc.setTextColor(0, 0, 0);

                const m0 = data.metrics[0];
                const m1 = data.metrics[1];
                const labelA = `Sesión A: ${(sessionA?.vehicleName ?? 'N/A').substring(0, 14)}`;
                const labelB = `Sesión B: ${(sessionB?.vehicleName ?? 'N/A').substring(0, 14)}`;
                const tblColWidth = (pageWidth - 2 * margin - 20) / 3;
                const headerY = yPosition;

                doc.setFontSize(9);
                doc.setFont('helvetica', 'bold');
                doc.text('Métrica', margin + 5, headerY);
                doc.text(labelA, margin + 5 + tblColWidth, headerY);
                doc.text(labelB, margin + 5 + 2 * tblColWidth, headerY);
                yPosition += lineHeight + 2;

                doc.setDrawColor(226, 232, 240);
                doc.line(margin, yPosition, pageWidth - margin, yPosition);
                yPosition += 5;

                doc.setFont('helvetica', 'normal');
                const rows: [string, string, string][] = [
                    ['Distancia (km)', m0.totalDistanceKm.toFixed(2), m1.totalDistanceKm.toFixed(2)],
                    ['Duración', this.formatDuration(m0.totalDurationSeconds), this.formatDuration(m1.totalDurationSeconds)],
                    ['Vel. media (km/h)', m0.avgSpeed.toFixed(1), m1.avgSpeed.toFixed(1)],
                    ['Vel. máx (km/h)', m0.maxSpeed.toFixed(1), m1.maxSpeed.toFixed(1)],
                    ['Rotativo (%)', m0.rotativoPercentage.toFixed(1), m1.rotativoPercentage.toFixed(1)],
                    ['Eventos totales', String(m0.totalEvents), String(m1.totalEvents)],
                    ['Eventos estabilidad', String(m0.stabilityEvents), String(m1.stabilityEvents)],
                    ['Excesos velocidad', String(m0.speedViolations), String(m1.speedViolations)]
                ];
                rows.forEach(([metric, vA, vB]) => {
                    if (yPosition > pageHeight - 25) {
                        doc.addPage();
                        yPosition = 20;
                    }
                    doc.text(metric, margin + 5, yPosition);
                    doc.text(vA, margin + 5 + tblColWidth, yPosition);
                    doc.text(vB, margin + 5 + 2 * tblColWidth, yPosition);
                    yPosition += lineHeight;
                });
                yPosition += sectionSpacing;
            }

            // Métricas de Estabilidad (para comparison: ambas sesiones con etiquetas)
            if (data.metrics.length > 0) {
                ensureSpace(minSpaceBeforeSection);
                doc.setFontSize(16);
                doc.setFont('helvetica', 'bold');
                doc.text('Métricas de Estabilidad', margin, yPosition);
                yPosition += titleSpacing;

                doc.setFontSize(10);
                doc.setFont('helvetica', 'normal');

                for (let idx = 0; idx < (isComparison ? Math.min(2, data.metrics.length) : 1); idx++) {
                    const metrics = data.metrics[idx];
                    const stabilityData = data.stabilityData[idx];
                    const sessionLabel = isComparison ? (idx === 0 ? `Sesión A (${sessionA?.vehicleName ?? 'N/A'})` : `Sesión B (${sessionB?.vehicleName ?? 'N/A'})`) : '';

                    if (isComparison) {
                        doc.setFont('helvetica', 'bold');
                        doc.setTextColor(30, 58, 138);
                        doc.text(sessionLabel, margin + 10, yPosition);
                        yPosition += lineHeight + 2;
                        doc.setFont('helvetica', 'normal');
                        doc.setTextColor(0, 0, 0);
                    }

                    if (stabilityData && stabilityData.measurements.length > 0) {
                        const samples = stabilityData.measurements.length;
                        const siValues = stabilityData.measurements.map(m => m.si);
                        const minSI = Math.min(...siValues);
                        const avgSI = siValues.reduce((a, b) => a + b, 0) / siValues.length;
                        doc.text(`  Muestras: ${samples}`, margin + 10, yPosition);
                        yPosition += lineHeight;
                        doc.text(`  Índice estabilidad (mín): ${minSI.toFixed(3)}`, margin + 10, yPosition);
                        yPosition += lineHeight;
                        doc.text(`  Índice estabilidad (media): ${avgSI.toFixed(3)}`, margin + 10, yPosition);
                        yPosition += lineHeight;
                    }
                    doc.text(`  Total eventos: ${metrics.totalEvents}`, margin + 10, yPosition);
                    yPosition += lineHeight;
                    const criticalEvents = data.events[idx]?.stabilityEvents.filter(e => e.severidad === 'GRAVE').length || 0;
                    doc.text(`  Eventos críticos: ${criticalEvents}`, margin + 10, yPosition);
                    yPosition += isComparison ? sectionSpacing : lineHeight;
                }
                yPosition += sectionSpacing;
            }

            // Métricas Operativas (para comparison: ambas sesiones con etiquetas)
            if (data.metrics.length > 0) {
                if (yPosition > pageHeight - 60) {
                    doc.addPage();
                    yPosition = 20;
                }
                ensureSpace(minSpaceBeforeSection);
                doc.setFontSize(16);
                doc.setFont('helvetica', 'bold');
                doc.text('Métricas Operativas', margin, yPosition);
                yPosition += titleSpacing;

                doc.setFontSize(10);
                doc.setFont('helvetica', 'normal');
                for (let idx = 0; idx < (isComparison ? Math.min(2, data.metrics.length) : 1); idx++) {
                    const metrics = data.metrics[idx];
                    const sessionLabel = isComparison ? (idx === 0 ? `Sesión A (${sessionA?.vehicleName ?? 'N/A'})` : `Sesión B (${sessionB?.vehicleName ?? 'N/A'})`) : '';
                    if (isComparison) {
                        doc.setFont('helvetica', 'bold');
                        doc.setTextColor(30, 58, 138);
                        doc.text(sessionLabel, margin + 10, yPosition);
                        yPosition += lineHeight + 2;
                        doc.setFont('helvetica', 'normal');
                        doc.setTextColor(0, 0, 0);
                    }
                    doc.text(`  Distancia total: ${metrics.totalDistanceKm.toFixed(2)} km`, margin + 10, yPosition);
                    yPosition += lineHeight;
                    doc.text(`  Duración total: ${this.formatDuration(metrics.totalDurationSeconds)}`, margin + 10, yPosition);
                    yPosition += lineHeight;
                    doc.text(`  Velocidad promedio: ${metrics.avgSpeed.toFixed(1)} km/h`, margin + 10, yPosition);
                    yPosition += lineHeight;
                    doc.text(`  Velocidad máxima: ${metrics.maxSpeed.toFixed(1)} km/h`, margin + 10, yPosition);
                    yPosition += lineHeight;
                    doc.text(`  Tiempo con rotativo: ${metrics.rotativoPercentage.toFixed(1)}%`, margin + 10, yPosition);
                    yPosition += isComparison ? lineHeight + 4 : lineHeight;
                }
                yPosition += sectionSpacing;
            }

            // Distribución por Clave Operativa (para comparison: ambas sesiones)
            if (data.metrics.length > 0) {
                const hasSegments = data.metrics.some(m => m.segments && m.segments.length > 0);
                if (hasSegments) {
                    if (yPosition > pageHeight - 80) {
                        doc.addPage();
                        yPosition = 20;
                    }
                    ensureSpace(minSpaceBeforeSection);
                    doc.setFontSize(16);
                    doc.setFont('helvetica', 'bold');
                    doc.text('Distribución por Clave Operativa', margin, yPosition);
                    yPosition += titleSpacing;

                    doc.setFontSize(10);
                    doc.setFont('helvetica', 'normal');
                    for (let idx = 0; idx < (isComparison ? Math.min(2, data.metrics.length) : 1); idx++) {
                        const segments = data.metrics[idx].segments;
                        if (!segments || segments.length === 0) continue;
                        const sessionLabel = isComparison ? (idx === 0 ? `Sesión A (${sessionA?.vehicleName ?? 'N/A'})` : `Sesión B (${sessionB?.vehicleName ?? 'N/A'})`) : '';
                        if (isComparison) {
                            doc.setFont('helvetica', 'bold');
                            doc.setTextColor(30, 58, 138);
                            doc.text(sessionLabel, margin + 10, yPosition);
                            yPosition += lineHeight + 2;
                            doc.setFont('helvetica', 'normal');
                            doc.setTextColor(0, 0, 0);
                        }
                        for (const segment of segments) {
                            doc.text(`  ${segment.nombre}: ${this.formatDuration(segment.duracionSegundos)} (${segment.percentage.toFixed(1)}%)`,
                                margin + 10, yPosition);
                            yPosition += lineHeight;
                        }
                        yPosition += isComparison ? 6 : 0;
                    }
                    yPosition += sectionSpacing;
                }
            }

            // ✅ MEJORA: Eventos de Estabilidad Separados por Tipo y Severidad (para comparison: ambas sesiones)
            for (let evIdx = 0; evIdx < (isComparison ? Math.min(2, data.events.length) : 1); evIdx++) {
                const stabilityEvents = data.events[evIdx]?.stabilityEvents ?? [];
                if (stabilityEvents.length === 0) continue;

                const evSessionLabel = isComparison ? (evIdx === 0 ? ' [Sesión A]' : ' [Sesión B]') : '';

                // Agrupar por severidad
                const graveEvents = stabilityEvents.filter(e => e.severidad === 'GRAVE');
                const moderadaEvents = stabilityEvents.filter(e => e.severidad === 'MODERADA');
                const leveEvents = stabilityEvents.filter(e => e.severidad === 'LEVE' || !e.severidad);

                // Renderizar tabla de GRAVES
                if (graveEvents.length > 0) {
                    if (yPosition > pageHeight - 100) {
                        doc.addPage();
                        yPosition = 20;
                    }

                    doc.setFillColor(220, 38, 38); // Rojo
                    doc.rect(margin, yPosition, pageWidth - (2 * margin), 8, 'F');
                    doc.setFontSize(14);
                    doc.setTextColor(255, 255, 255);
                    doc.setFont('helvetica', 'bold');
                    doc.text(`EVENTOS DE ESTABILIDAD - GRAVES (${graveEvents.length})${evSessionLabel}`, margin + 5, yPosition + 6);
                    yPosition += 14;

                    yPosition = this.renderStabilityEventsTable(doc, graveEvents, margin, pageWidth, yPosition, pageHeight, lineHeight);
                    yPosition += sectionSpacing;
                }

                // Renderizar tabla de MODERADAS
                if (moderadaEvents.length > 0) {
                    if (yPosition > pageHeight - 100) {
                        doc.addPage();
                        yPosition = 20;
                    }

                    doc.setFillColor(251, 146, 60); // Naranja
                    doc.rect(margin, yPosition, pageWidth - (2 * margin), 8, 'F');
                    doc.setFontSize(14);
                    doc.setTextColor(255, 255, 255);
                    doc.setFont('helvetica', 'bold');
                    doc.text(`EVENTOS DE ESTABILIDAD - MODERADAS (${moderadaEvents.length})${evSessionLabel}`, margin + 5, yPosition + 6);
                    yPosition += 14;

                    yPosition = this.renderStabilityEventsTable(doc, moderadaEvents, margin, pageWidth, yPosition, pageHeight, lineHeight);
                    yPosition += sectionSpacing;
                }

                // Renderizar tabla de LEVES (solo si hay muchos)
                if (leveEvents.length > 0 && leveEvents.length <= 20) {
                    if (yPosition > pageHeight - 100) {
                        doc.addPage();
                        yPosition = 20;
                    }

                    doc.setFillColor(234, 179, 8); // Amarillo
                    doc.rect(margin, yPosition, pageWidth - (2 * margin), 8, 'F');
                    doc.setFontSize(14);
                    doc.setTextColor(255, 255, 255);
                    doc.setFont('helvetica', 'bold');
                    doc.text(`EVENTOS DE ESTABILIDAD - LEVES (${leveEvents.length})${evSessionLabel}`, margin + 5, yPosition + 6);
                    yPosition += 14;

                    yPosition = this.renderStabilityEventsTable(doc, leveEvents, margin, pageWidth, yPosition, pageHeight, lineHeight);
                }
            }

            // Narrativas IA (si están disponibles)
            if (data.narratives && data.narratives.length > 0) {
                if (yPosition > pageHeight - 100) {
                    doc.addPage();
                    yPosition = 20;
                }

                ensureSpace(minSpaceBeforeSection);
                doc.setFontSize(16);
                doc.setFont('helvetica', 'bold');
                doc.text('Análisis Narrativo', margin, yPosition);
                yPosition += titleSpacing;

                doc.setFontSize(10);
                doc.setFont('helvetica', 'normal');

                for (let narIdx = 0; narIdx < data.narratives.length; narIdx++) {
                    const sessionNarratives = data.narratives[narIdx];
                    const narSessionLabel = isComparison && data.narratives.length >= 2
                        ? (narIdx === 0 ? `Sesión A (${sessionA?.vehicleName ?? 'N/A'})` : `Sesión B (${sessionB?.vehicleName ?? 'N/A'})`)
                        : '';
                    for (const narrative of sessionNarratives.narratives) {
                        if (yPosition > pageHeight - 20) {
                            doc.addPage();
                            yPosition = 20;
                        }
                        if (narSessionLabel && narrative === sessionNarratives.narratives[0]) {
                            doc.setFont('helvetica', 'bold');
                            doc.setTextColor(30, 58, 138);
                            doc.text(narSessionLabel, margin, yPosition);
                            yPosition += lineHeight + 2;
                            doc.setFont('helvetica', 'normal');
                            doc.setTextColor(0, 0, 0);
                        }
                        const lines = doc.splitTextToSize(narrative.text, pageWidth - margin * 2);
                        doc.text(lines, margin, yPosition);
                        yPosition += lines.length * lineHeight + 5;
                    }
                }
                yPosition += sectionSpacing;
            }

            // ✅ NUEVO: Análisis IA (Resumen Ejecutivo y Recomendaciones)
            if (data.aiAnalysis) {
                if (yPosition > pageHeight - 100) {
                    doc.addPage();
                    yPosition = 20;
                }

                ensureSpace(minSpaceBeforeSection);
                doc.setFontSize(16);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(30, 58, 138);
                doc.text('Análisis Inteligente', margin, yPosition);
                yPosition += titleSpacing;

                // Resumen Ejecutivo
                doc.setFontSize(14);
                doc.setFont('helvetica', 'bold');
                doc.setTextColor(0, 0, 0);
                doc.text('Resumen Ejecutivo', margin, yPosition);
                yPosition += subtitleSpacing;

                doc.setFontSize(10);
                doc.setFont('helvetica', 'normal');
                const overviewText = data.aiAnalysis.executiveSummary.overview ?? data.aiAnalysis.executiveSummary.summary ?? '';
                const overviewLines = doc.splitTextToSize(overviewText, pageWidth - (2 * margin));
                doc.text(overviewLines, margin, yPosition);
                yPosition += overviewLines.length * lineHeight + 5;

                // Hallazgos Clave
                if ((data.aiAnalysis.executiveSummary.keyFindings ?? []).length > 0) {
                    doc.setFont('helvetica', 'bold');
                    doc.text('Hallazgos Clave:', margin, yPosition);
                    yPosition += lineHeight + 2;
                    doc.setFont('helvetica', 'normal');

                    (data.aiAnalysis.executiveSummary.keyFindings ?? []).forEach(finding => {
                        if (yPosition > pageHeight - 20) {
                            doc.addPage();
                            yPosition = 20;
                        }
                        const findingLines = doc.splitTextToSize(`• ${finding}`, pageWidth - (2 * margin) - 10);
                        doc.text(findingLines, margin + 10, yPosition);
                        yPosition += findingLines.length * lineHeight;
                    });
                    yPosition += 5;
                }

                // Evaluación de Riesgo
                doc.setFont('helvetica', 'bold');
                doc.text('Evaluación de Riesgo:', margin, yPosition);
                yPosition += lineHeight + 2;
                doc.setFont('helvetica', 'normal');

                const riskLevel = data.aiAnalysis.executiveSummary.riskAssessment?.level ?? 'low';
                const riskColor: [number, number, number] = riskLevel === 'critical' ? [220, 38, 38] :
                    riskLevel === 'high' ? [251, 146, 60] :
                        riskLevel === 'medium' ? [234, 179, 8] : [34, 197, 94];

                doc.setTextColor(riskColor[0], riskColor[1], riskColor[2]);
                doc.text(`Nivel: ${riskLevel.toUpperCase()}`, margin + 10, yPosition);
                yPosition += lineHeight;

                doc.setTextColor(0, 0, 0);
                const riskDesc = data.aiAnalysis.executiveSummary.riskAssessment?.description ?? '';
                const riskDescLines = doc.splitTextToSize(riskDesc, pageWidth - (2 * margin) - 10);
                doc.text(riskDescLines, margin + 10, yPosition);
                yPosition += riskDescLines.length * lineHeight + 5;

                // Desempeño
                doc.setFont('helvetica', 'bold');
                doc.text('Desempeño:', margin, yPosition);
                yPosition += lineHeight + 2;
                doc.setFont('helvetica', 'normal');

                doc.text(`Puntuación: ${data.aiAnalysis.executiveSummary.performance.score}/100`, margin + 10, yPosition);
                yPosition += lineHeight;

                const perfDesc = data.aiAnalysis.executiveSummary.performance.description ?? '';
                const perfDescLines = doc.splitTextToSize(perfDesc, pageWidth - (2 * margin) - 10);
                doc.text(perfDescLines, margin + 10, yPosition);
                yPosition += perfDescLines.length * lineHeight + 10;

                // Recomendaciones
                if (data.aiAnalysis.recommendations.length > 0) {
                    if (yPosition > pageHeight - 100) {
                        doc.addPage();
                        yPosition = 20;
                    }

                    doc.setFontSize(14);
                    doc.setFont('helvetica', 'bold');
                    doc.text('Recomendaciones', margin, yPosition);
                    yPosition += subtitleSpacing;

                    doc.setFontSize(10);
                    doc.setFont('helvetica', 'normal');

                    data.aiAnalysis.recommendations.forEach((rec, idx) => {
                        if (yPosition > pageHeight - 80) {
                            doc.addPage();
                            yPosition = 20;
                        }

                        const priorityColor: [number, number, number] = rec.priority === 'high' ? [220, 38, 38] :
                            rec.priority === 'medium' ? [251, 146, 60] : [234, 179, 8];

                        doc.setFillColor(priorityColor[0], priorityColor[1], priorityColor[2]);
                        doc.rect(margin, yPosition, pageWidth - (2 * margin), 6, 'F');
                        doc.setFont('helvetica', 'bold');
                        doc.setTextColor(255, 255, 255);
                        doc.text(`${String(rec.priority).toUpperCase()} - ${String(rec.category).toUpperCase()}: ${rec.title}`, margin + 3, yPosition + 4);
                        yPosition += 8;

                        doc.setTextColor(0, 0, 0);
                        doc.setFont('helvetica', 'normal');
                        const descLines = doc.splitTextToSize(rec.description, pageWidth - (2 * margin) - 10);
                        doc.text(descLines, margin + 10, yPosition);
                        yPosition += descLines.length * lineHeight + 3;

                        doc.setFont('helvetica', 'bold');
                        doc.text('Impacto:', margin + 10, yPosition);
                        yPosition += lineHeight + 2;
                        doc.setFont('helvetica', 'normal');
                        const impactLines = doc.splitTextToSize(rec.impact, pageWidth - (2 * margin) - 20);
                        doc.text(impactLines, margin + 20, yPosition);
                        yPosition += impactLines.length * lineHeight + 3;

                        if ((rec.actionable?.length ?? 0) > 0) {
                            doc.setFont('helvetica', 'bold');
                            doc.text('Acciones:', margin + 10, yPosition);
                            yPosition += lineHeight + 2;
                            doc.setFont('helvetica', 'normal');

                            (rec.actionable ?? []).forEach(action => {
                                if (yPosition > pageHeight - 20) {
                                    doc.addPage();
                                    yPosition = 20;
                                }
                                const actionLines = doc.splitTextToSize(`• ${action}`, pageWidth - (2 * margin) - 20);
                                doc.text(actionLines, margin + 20, yPosition);
                                yPosition += actionLines.length * lineHeight;
                            });
                        }

                        yPosition += sectionSpacing;
                    });
                }

                // Insights de Patrones
                if (data.aiAnalysis.patternInsights.length > 0) {
                    if (yPosition > pageHeight - 100) {
                        doc.addPage();
                        yPosition = 20;
                    }

                    doc.setFontSize(14);
                    doc.setFont('helvetica', 'bold');
                    doc.text('Insights de Patrones Detectados', margin, yPosition);
                    yPosition += subtitleSpacing;

                    doc.setFontSize(10);
                    doc.setFont('helvetica', 'normal');

                    data.aiAnalysis.patternInsights.forEach(insight => {
                        if (yPosition > pageHeight - 60) {
                            doc.addPage();
                            yPosition = 20;
                        }

                        doc.setFont('helvetica', 'bold');
                        doc.text(`${(insight.type ?? 'insight').toUpperCase()}: ${insight.description}`, margin + 10, yPosition);
                        yPosition += lineHeight;
                        doc.setFont('helvetica', 'normal');

                        if ((insight.evidence?.length ?? 0) > 0) {
                            doc.text('Evidencia:', margin + 20, yPosition);
                            yPosition += lineHeight + 2;
                            (insight.evidence ?? []).forEach((evidence: string) => {
                                const evidenceLines = doc.splitTextToSize(`  • ${evidence}`, pageWidth - (2 * margin) - 30);
                                doc.text(evidenceLines, margin + 30, yPosition);
                                yPosition += evidenceLines.length * lineHeight;
                            });
                        }

                        doc.setFont('helvetica', 'italic');
                        const recLines = doc.splitTextToSize(`Recomendación: ${insight.recommendation ?? ''}`, pageWidth - (2 * margin) - 20);
                        doc.text(recLines, margin + 20, yPosition);
                        yPosition += recLines.length * lineHeight + sectionSpacing;
                        doc.setFont('helvetica', 'normal');
                    });
                }
            }

            // Análisis Comparativo (solo para comparison)
            if (config.type === 'comparison' && data.comparison) {
                if (yPosition > pageHeight - 100) {
                    doc.addPage();
                    yPosition = 20;
                }

                ensureSpace(minSpaceBeforeSection);
                doc.setFontSize(16);
                doc.setFont('helvetica', 'bold');
                doc.text('Análisis Comparativo', margin, yPosition);
                yPosition += titleSpacing;

                doc.setFontSize(10);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(71, 85, 105);
                const compIntro = `Este apartado compara la Sesión A (${sessionA?.vehicleName ?? 'N/A'}, ${sessionA ? new Date(sessionA.date).toLocaleDateString('es-ES') : '-'}) con la Sesión B (${sessionB?.vehicleName ?? 'N/A'}, ${sessionB ? new Date(sessionB.date).toLocaleDateString('es-ES') : '-'}).`;
                const compIntroLines = doc.splitTextToSize(compIntro, pageWidth - 2 * margin);
                doc.text(compIntroLines, margin, yPosition);
                yPosition += compIntroLines.length * lineHeight + 8;
                doc.setTextColor(0, 0, 0);

                if (data.comparison.differences.length > 0) {
                    doc.setFont('helvetica', 'bold');
                    doc.text('Diferencias detectadas (Sesión A vs Sesión B):', margin + 10, yPosition);
                    yPosition += lineHeight + 3;
                    doc.setFont('helvetica', 'normal');

                    data.comparison.differences.forEach(diff => {
                        if (yPosition > pageHeight - 25) {
                            doc.addPage();
                            yPosition = 20;
                        }
                        const diffText = `• ${diff.metric}: Sesión A = ${diff.sessionA}  |  Sesión B = ${diff.sessionB}  →  ${diff.difference}`;
                        const diffLines = doc.splitTextToSize(diffText, pageWidth - 2 * margin - 20);
                        doc.text(diffLines, margin + 15, yPosition);
                        yPosition += diffLines.length * lineHeight;
                    });
                    yPosition += 8;
                }

                if (data.comparison.recommendations.length > 0) {
                    doc.setFont('helvetica', 'bold');
                    doc.text('Recomendaciones:', margin + 10, yPosition);
                    yPosition += lineHeight + 3;
                    doc.setFont('helvetica', 'normal');

                    data.comparison.recommendations.forEach(rec => {
                        if (yPosition > pageHeight - 20) {
                            doc.addPage();
                            yPosition = 20;
                        }
                        const lines = doc.splitTextToSize(`• ${rec}`, pageWidth - margin * 2 - 15);
                        doc.text(lines, margin + 15, yPosition);
                        yPosition += lines.length * lineHeight;
                    });
                }
            }

            // ✅ MEJORA: Footer detallado en todas las páginas
            const totalPages = doc.getNumberOfPages();
            for (let i = 1; i <= totalPages; i++) {
                doc.setPage(i);

                // Línea superior del footer
                doc.setDrawColor(226, 232, 240);
                doc.line(margin, pageHeight - 18, pageWidth - margin, pageHeight - 18);

                doc.setFontSize(7);
                doc.setFont('helvetica', 'normal');
                doc.setTextColor(100, 116, 139);

                // Versión del software (izquierda)
                doc.text(
                    systemVersion.full,
                    margin,
                    pageHeight - 12,
                    { align: 'left' }
                );

                // Fecha de generación (centro)
                doc.text(
                    `Generado: ${fullDate}`,
                    pageWidth / 2,
                    pageHeight - 12,
                    { align: 'center' }
                );

                // Página X de Y (derecha)
                doc.text(
                    `Página ${i} de ${totalPages}`,
                    pageWidth - margin,
                    pageHeight - 12,
                    { align: 'right' }
                );

                // Copyright (centro, línea inferior)
                doc.setFontSize(6);
                doc.text(
                    `© ${new Date().getFullYear()} DobackSoft - Todos los derechos reservados`,
                    pageWidth / 2,
                    pageHeight - 6,
                    { align: 'center' }
                );

                // ID del reporte (solo en primera página)
                if (i === 1) {
                    doc.text(
                        `ID: ${reportId}`,
                        margin,
                        pageHeight - 6,
                        { align: 'left' }
                    );
                }
            }

            // Guardar archivo
            const reportsDir = process.env.REPORTS_DIR || path.resolve('./reports');
            await fs.mkdir(reportsDir, { recursive: true });

            const fileName = `informe-formacion-${config.type}-${Date.now()}.pdf`;
            const filePath = path.join(reportsDir, fileName);
            const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
            await fs.writeFile(filePath, pdfBuffer);

            const size = pdfBuffer.length;
            const downloadUrl = `/api/formacion/reports/download/${encodeURIComponent(fileName)}`;

            logger.info('PDF generado exitosamente', {
                filePath,
                size,
                type: config.type
            });

            return { filePath, size, downloadUrl };

        } catch (error) {
            logger.error('Error generando PDF para formación', {
                error: error instanceof Error ? error.message : String(error),
                config
            });
            // Fallback a Word si hay error
            logger.warn('Usando Word como fallback debido a error en PDF');
            return await this.generateWordReport(config, data);
        }
    }
}
