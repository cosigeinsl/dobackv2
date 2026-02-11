import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import {
    unifiedCacheMiddleware
} from '../middleware/optimization';
import { requireFormacion } from '../middleware/requireFormacion';
import { requireFormacionCompleta } from '../middleware/requireFormacionCompleta';
import { requireOrg } from '../middleware/requireOrg';
import adminRoutes from './admin';
import aiRoutes from './ai';
import analyticsRoutes from './analytics';
import automatedReportsRoutes from './automatedReports';
import automaticUploadRoutes from './automaticUpload';
import trendsRoutes from './trends';
// import alertEscalationRoutes from './alertEscalation';
import alertRulesRoutes from './alert-rules';
import alertsRoutes from './alerts';
import authRoutes from './auth';
import dashboardRoutes from './dashboard';
import devicesRoutes from './devices';
import executiveDashboardRoutes from './executiveDashboard';
import scheduledReportsRoutes from './scheduledReports';
import systemStatusRoutes from './systemStatus';
// import emergencyDashboardRoutes from './emergencyDashboard';
// import emergencyReportsRoutes from './emergencyReports';
import eventRoutes from './event.routes';
import geofenceAlertsRoutes from './geofence-alerts';
import geofencesRoutes from './geofences';
// import geofencesAPIRoutes from './geofencesAPI';
import geocodingRoutes from './geocoding';
import gestorDeEventosRouter from './gestorDeEventos';
import hotspotsRoutes from './hotspots';
import ingestionRoutes from './ingestion';
import knowledgeRoutes from './knowledge';
// import intelligentAlertsRoutes from './intelligentAlerts';
import kpiCalculationRoutes from './kpiCalculation';
import kpiRoutes from './kpiRoutes';
// import advancedKPIRoutes from './advancedKPI';
import cacheRoutes from './cache';
import kpisOperationalRoutes from './kpis';
import kpisTempRoutes from './kpis-temp';
import maintenanceModeRoutes from './maintenanceMode';
import maintenanceRoutes from './maintenance';
import mantenimientosRouter from './mantenimientos';
import observabilityRoutes from './observability';
import operationsRoutes from './operations';
// import operationalCostsRoutes from './operationalCosts';
// import operationalEfficiencyRoutes from './operationalEfficiency';
import organizationProcessorRoutes from './organizationProcessor';
import { organizationRoutes } from './organizations';
import panelRoutes from './panel';
import parkKPIRoutes from './parkKPI';
import parksRoutes from './parks';
// import pushNotificationsRoutes from './pushNotifications';
import radarRoutes from './radar';
import reportsRoutes from './reports';
import routeAnalysisRoutes from './routeAnalysis';
import settingsRoutes from './settings';
import simpleReportsRoutes from './simple-reports';
import speedAnalysisRoutes from './speedAnalysis';
import stabilityFiltersRoutes from './stabilityFilters';
// import responseTimeRoutes from './responseTime';
// import riskZoneAnalysisRoutes from './riskZoneAnalysis';
// ⚠️ IMPORT DINÁMICO: getGeofenceServices se importa dinámicamente para evitar dependencia circular
// import { getGeofenceServices } from '../config/geofenceServices';
import csvExportRoutes from './csvExport';
import diagnosticsRoutes from './diagnostics';
import fireStationsRoutes from './fireStations';
import formacionReportsRoutes from './formacionReports';
import generateEventsRoutes from './generateEvents';
import pdfExportRoutes from './pdfExport';
import processingReportsRoutes from './processing-reports';
import processingStatsRoutes from './processing-stats';
import processingTrackingRoutes from './processingTracking';
import sessionsUploadRoutes from './sessionsUpload';
import stabilityRoutes from './stability';
import stabilityEventsRoutes from './stabilityEvents';
import wordExportRoutes from './wordExport';

// Rutas de módulos de emergencia - Bomberos Madrid
import { TelemetryV2Controller } from '../controllers/TelemetryV2Controller';
import { CacheService } from '../services/CacheService';
import { DailyMissionAnalyzer } from '../services/DailyMissionAnalyzer';
import { kpiCacheService } from '../services/KPICacheService';
import { haversineDistance } from '../services/parsers/gpsUtils';
import { generateTimelineFromSessions } from '../services/TimelineGeneratorService';
import { logger } from '../utils/logger';
import alertEscalationRoutes from './alertEscalation';
// ❌ DESACTIVADO: Rutas de emergencias no utilizadas según reglas del proyecto
// (Emergencias NO es módulo, la info se refleja en KPIs)
// import emergencyDashboardRoutes from './emergencyDashboard';
// import emergencyReportsRoutes from './emergencyReports';
// import intelligentAlertsRoutes from './intelligentAlerts';
import caseStudiesRoutes from './caseStudies';
import evaluationsRoutes from './evaluations';
import mapRoutes from './mapRoutes';
import notificacionesRoutes from './notificaciones';
import operationalKeysRoutes from './operationalKeys';
import pushNotificationsRoutes from './pushNotifications';
import conductorExercisesRoutes from './conductorExercises';
import conductoresRoutes from './conductores';
import telemetryRoutes from './telemetry';
import telemetryV2Routes from './telemetry-v2';
import uploadRoutes from './upload';
import uploadUnifiedRoutes from './upload-unified';
import uploadsRoutes from './uploads';
import { userRoutes } from './users';
import vehicleRoutes from './vehicles';
import zonesRoutes from './zones';

// ✅ Cache instance para timeline (30 minutos TTL)
const cacheService = new CacheService({ ttl: 30 * 60 * 1000 });

// Import opcional de debug (puede no existir en producción)
let debugRoutes: Router | null = null;
// Intentar cargar debug.ts de forma segura
try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const debugModule = require('./debug');
    debugRoutes = debugModule.default || debugModule;
} catch (error: any) {
    // Módulo debug no disponible o error al cargarlo, continuar sin él
    debugRoutes = null;
}

const router = Router();

// M6-1: Swagger UI movido a app.ts en /api-docs (assets bajo la misma ruta)

function formatDuration(totalSeconds: number): string {
    if (totalSeconds <= 0) {
        return '0m';
    }

    const totalMinutes = Math.floor(totalSeconds / 60);
    const days = Math.floor(totalMinutes / (24 * 60));
    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
    const minutes = totalMinutes % 60;

    const parts: string[] = [];
    if (days > 0) {
        parts.push(`${days}d`);
    }
    if (hours > 0) {
        parts.push(`${hours}h`);
    }
    if (minutes > 0 || parts.length === 0) {
        parts.push(`${minutes}m`);
    }

    return parts.join(' ');
}

/**
 * Severidad de evento de estabilidad: BD primero, luego SI, luego type+SI.
 * Usado por summary-by-session y session-route para que lista y mapa coincidan.
 */
function resolveStabilitySeverityForEvent(event: { severity: string | null; details: any; type?: string }): 'grave' | 'moderada' | 'leve' {
    const severityRaw = (event.severity || '').trim().toUpperCase();
    const graveMatch = severityRaw === 'GRAVE' || severityRaw === 'CRITICAL' || severityRaw === 'HIGH' ||
        severityRaw === 'CRITICA' || severityRaw === 'CRÍTICA' || /^CRITIC/.test(severityRaw);
    if (graveMatch) return 'grave';
    if (severityRaw === 'MODERADA' || severityRaw === 'MODERATE' || severityRaw === 'MEDIUM') return 'moderada';
    const si = (event.details as any)?.valores?.si ?? (event.details as any)?.si;
    if (si != null && typeof si === 'number') {
        if (si < 0.20) return 'grave';
        if (si < 0.35) return 'moderada';
    }
    const eventTypes = (event.type || '').toString().toUpperCase().split(',').map((t: string) => t.trim());
    const hasCriticalType = eventTypes.some((t: string) =>
        t === 'VUELCO_INMINENTE' || t === 'RIESGO_VUELCO' || t === 'DERIVA_PELIGROSA' ||
        t === 'DANGEROUS_DRIFT' || t === 'ROLLOVER_IMMINENT' || t === 'ROLLOVER_RISK'
    );
    const hasModerateType = eventTypes.some((t: string) =>
        t === 'MANIOBRA_BRUSCA' || t === 'HARSH_MANEUVER' || t === 'ABRUPT_MANEUVER'
    );
    if (hasCriticalType) return 'grave';
    if (hasModerateType) return 'moderada';
    if (si != null && typeof si === 'number') {
        if (si <= 0.20) return 'grave';
        if (si <= 0.35) return 'moderada';
    }
    return 'leve';
}

// Rutas de autenticación
router.use('/auth', authRoutes);

// Rutas de usuarios
router.use('/users', userRoutes);
router.use('/settings', settingsRoutes);

// Rutas de eventos (REST principal)
router.use('/events', eventRoutes);

// Rutas de eventos (usar gestorDeEventos como principal)
router.use('/eventos', gestorDeEventosRouter);

// Rutas de mantenimiento
router.use('/mantenimientos', mantenimientosRouter);

// Rutas de estabilidad
router.use('/stability', stabilityRoutes);

// Rutas de filtros de estabilidad
router.use('/stability-filters', stabilityFiltersRoutes);

// Rutas de análisis de velocidad
router.use('/speed', speedAnalysisRoutes);

// Rutas de puntos negros (hotspots)
router.use('/hotspots', hotspotsRoutes);

// Rutas de diagnóstico del dashboard
router.use('/diagnostics', diagnosticsRoutes);

// Rutas de control de dispositivos
router.use('/devices', devicesRoutes);

// Rutas del dashboard
router.use('/dashboard', dashboardRoutes);
router.use('/executive-dashboard', executiveDashboardRoutes);
router.use('/automated-reports', automatedReportsRoutes);

// Rutas de vehículos y telemetría
router.use('/vehicles', vehicleRoutes);
// router.use('/api/vehicles', vehicleRoutes); // Duplicado - ya está en línea 58
router.use('/telemetry', telemetryRoutes);
router.use('/telemetry-v2', telemetryV2Routes);

// Alias directo para /api/sessions -> /api/telemetry-v2/sessions
// ✅ CORRECCIÓN 2026-01-05: Reemplazado attachOrg por requireOrg
// ✅ OPTIMIZACIÓN CARGA: Cache en GET /sessions para reutilizar respuestas (mismo TTL que telemetry-v2)
const telemetryV2Controller = new TelemetryV2Controller();
router.get('/sessions', authenticate, requireOrg, unifiedCacheMiddleware, telemetryV2Controller.getSessions);
router.get('/sessions/ranking', authenticate, requireOrg, async (req, res) => {
    try {
        // ✅ Usar solo req.orgId (asignado por requireOrg)
        const orgId = (req as any).user?.organizationId || (req as any).orgId;
        if (!orgId) {
            logger.error('Organization ID no encontrado en /sessions/ranking');
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        const limit = parseInt(req.query.limit as string) || 10;
        const metric = (req.query.metric as string) || 'events'; // events, distance, duration, speed
        const vehicleIds = req.query.vehicleIds ? (req.query.vehicleIds as string).split(',') : undefined;
        const startDate = req.query.startDate as string;
        const endDate = req.query.endDate as string;
        // ✅ Visor Operativo: lista de IDs de sesión para devolver estabilidad solo de esas sesiones (misma lista que getSessions)
        const sessionIdsParam = req.query.sessionIds as string | undefined;
        const requestedSessionIds = sessionIdsParam ? sessionIdsParam.split(',').filter(Boolean) : undefined;

        logger.info('Obteniendo ranking de sesiones', {
            organizationId: orgId,
            metric,
            limit,
            sessionIdsCount: requestedSessionIds?.length ?? 0,
            user: (req as any).user,
            orgIdFromReq: (req as any).orgId
        });

        // Construir filtros
        const whereClause: any = {
            organizationId: orgId
        };

        // ✅ Si se pasan sessionIds, devolver solo esas sesiones (para alinear con la lista del Visor Operativo)
        if (requestedSessionIds && requestedSessionIds.length > 0) {
            whereClause.id = { in: requestedSessionIds };
        }

        // Filtro de vehículos
        if (vehicleIds && vehicleIds.length > 0) {
            whereClause.vehicleId = { in: vehicleIds };
        }

        // Filtro de fechas
        if (startDate || endDate) {
            whereClause.startTime = {};
            if (startDate) whereClause.startTime.gte = new Date(startDate);
            if (endDate) {
                const endDateObj = new Date(endDate);
                endDateObj.setHours(23, 59, 59, 999); // Incluir todo el día
                whereClause.startTime.lte = endDateObj;
            }
        }

        // ✅ Cuando hay sessionIds, no aplicar take (devolver todas las solicitadas); si no, usar limit
        const requestedLimit = req.query.limit ? parseInt(req.query.limit as string) : undefined;
        const shouldLimit = requestedLimit !== undefined && requestedLimit > 0;
        const maxLimit = shouldLimit ? Math.min(requestedLimit, 10000) : 10000;
        const takeSessions = requestedSessionIds?.length
            ? undefined
            : (shouldLimit ? maxLimit : 10000);

        // Obtener sesiones con conteo de eventos
        const sessions = await prisma.session.findMany({
            where: whereClause,
            include: {
                Vehicle: {  // ✅ Mayúscula
                    select: { name: true }
                }
            },
            orderBy: { startTime: 'desc' },
            ...(takeSessions !== undefined ? { take: takeSessions } : {})
        });

        logger.info(`Sesiones encontradas: ${sessions.length}`, {
            whereClause: JSON.stringify(whereClause),
            firstSession: sessions[0] ? {
                id: sessions[0].id,
                vehicleId: sessions[0].vehicleId,
                organizationId: sessions[0].organizationId
            } : null
        });

        if (sessions.length === 0) {
            return res.json({
                success: true,
                ranking: [],
                total: 0
            });
        }

        const sessionIds = sessions.map(s => s.id);

        // ✅ P0 CRÍTICO: Cargar todos los datos en batch para evitar N+1 queries
        logger.info(`Cargando datos GPS y eventos para ${sessionIds.length} sesiones en batch...`);

        // Cargar todos los GPS points de todas las sesiones en una sola query
        const allGpsPoints = await prisma.gpsMeasurement.findMany({
            where: { sessionId: { in: sessionIds } },
            select: {
                sessionId: true,
                latitude: true,
                longitude: true,
                speed: true,
                timestamp: true
            },
            orderBy: { timestamp: 'asc' }
        });

        // Cargar eventos de estabilidad:
        // - Si se pidieron sessionIds (Visor Operativo): contar TODOS los eventos de cada sesión (igual que session-route y BBDD).
        // - Si no (ranking genérico): filtrar por timestamp en rango (alineado con Puntos Negros).
        const eventsWhere: { session_id: { in: string[] }; timestamp?: { gte?: Date; lte?: Date } } = { session_id: { in: sessionIds } };
        if (!requestedSessionIds?.length && (startDate || endDate)) {
            eventsWhere.timestamp = {};
            if (startDate) eventsWhere.timestamp.gte = new Date(startDate.includes('T') ? startDate : startDate + 'T00:00:00');
            if (endDate) {
                const endDateObj = new Date(endDate.includes('T') ? endDate : endDate + 'T00:00:00');
                endDateObj.setHours(23, 59, 59, 999);
                eventsWhere.timestamp.lte = endDateObj;
            }
        }
        const allEvents = await prisma.stability_events.findMany({
            where: eventsWhere,
            select: {
                session_id: true,
                type: true
            }
        });

        // Agrupar GPS points por sessionId
        const gpsPointsBySession = new Map<string, typeof allGpsPoints>();
        for (const point of allGpsPoints) {
            if (!gpsPointsBySession.has(point.sessionId)) {
                gpsPointsBySession.set(point.sessionId, []);
            }
            gpsPointsBySession.get(point.sessionId)!.push(point);
        }

        // Agrupar eventos por sessionId
        const eventsBySession = new Map<string, typeof allEvents>();
        const eventCountsBySession = new Map<string, number>();
        for (const event of allEvents) {
            if (!eventsBySession.has(event.session_id)) {
                eventsBySession.set(event.session_id, []);
                eventCountsBySession.set(event.session_id, 0);
            }
            eventsBySession.get(event.session_id)!.push(event);
            eventCountsBySession.set(event.session_id, (eventCountsBySession.get(event.session_id) || 0) + 1);
        }

        logger.info(`Datos cargados: ${allGpsPoints.length} GPS points, ${allEvents.length} eventos`);

        // Procesar sesiones con métricas usando datos ya cargados
        const sessionsWithMetrics = sessions.map((session) => {
            const duration = session.endTime && session.startTime
                ? Math.round((session.endTime.getTime() - session.startTime.getTime()) / 1000)
                : 0;

            const durationHours = duration / 3600;
            const durationFormatted = formatDuration(duration);

            // ✅ P0 CRÍTICO: Obtener GPS points desde datos ya cargados (sin query adicional)
            const gpsPoints = gpsPointsBySession.get(session.id) || [];

            type ValidGpsPoint = {
                timestamp: Date;
                sessionId: string;
                latitude: number;
                longitude: number;
                speed: number | null;
            };

            const validPoints: ValidGpsPoint[] = gpsPoints
                .filter((point): point is ValidGpsPoint => {
                    if (
                        point.latitude === null ||
                        point.longitude === null ||
                        point.latitude === undefined ||
                        point.longitude === undefined
                    ) {
                        return false;
                    }

                    if (point.latitude === 0 && point.longitude === 0) {
                        return false;
                    }

                    if (point.latitude < 36 || point.latitude > 44) {
                        return false;
                    }

                    if (point.longitude < -10 || point.longitude > 5) {
                        return false;
                    }

                    return Number.isFinite(point.latitude) && Number.isFinite(point.longitude);
                });

            let distanceMeters = 0;
            for (let i = 1; i < validPoints.length; i += 1) {
                const prev = validPoints[i - 1];
                const curr = validPoints[i];
                const segmentMeters = haversineDistance(prev.latitude, prev.longitude, curr.latitude, curr.longitude);
                if (Number.isFinite(segmentMeters) && segmentMeters <= 10000) {
                    distanceMeters += segmentMeters;
                }
            }

            const distanceKmRaw = distanceMeters / 1000;
            const distance = Math.round(distanceKmRaw * 100) / 100;

            const speedSamples = validPoints
                .map((point) => (point.speed !== null && point.speed !== undefined && Number.isFinite(point.speed) ? point.speed : null))
                .filter((speed): speed is number => speed !== null && speed >= 0);

            const maxSpeed = speedSamples.length > 0
                ? Math.max(...speedSamples)
                : 0;

            // ✅ P0 CRÍTICO: Estandarizar cálculo de velocidad promedio como distance / time_movement
            // Priorizar distancia/tiempo sobre promedio de muestras para mayor precisión
            const avgSpeedFromDistance = durationHours > 0 && distanceKmRaw > 0
                ? distanceKmRaw / durationHours
                : 0;

            // Fallback a promedio de muestras solo si no hay distancia calculada
            const avgSpeedFromSamples = speedSamples.length > 0 && avgSpeedFromDistance === 0
                ? speedSamples.reduce((sum, value) => sum + value, 0) / speedSamples.length
                : 0;

            const avgSpeed = avgSpeedFromDistance > 0 ? avgSpeedFromDistance : avgSpeedFromSamples;

            // ✅ P0 CRÍTICO: Obtener conteo de eventos desde datos ya cargados (sin query adicional)
            const eventCount = eventCountsBySession.get(session.id) || 0;

            return {
                id: session.id,
                vehicleId: session.vehicleId,
                vehicleName: session.Vehicle?.name || session.vehicleId,  // ✅ Mayúscula
                startTime: session.startTime,
                endTime: session.endTime,
                duration,
                durationFormatted,
                distance,
                avgSpeed,
                maxSpeed,
                totalEvents: eventCount,
                status: session.status
            };
        });

        // Ordenar según métrica
        let sortedSessions = [...sessionsWithMetrics];

        switch (metric) {
            case 'events':
                sortedSessions.sort((a, b) => b.totalEvents - a.totalEvents);
                break;
            case 'distance':
                sortedSessions.sort((a, b) => b.distance - a.distance);
                break;
            case 'duration':
                sortedSessions.sort((a, b) => b.duration - a.duration);
                break;
            case 'speed':
                sortedSessions.sort((a, b) => b.avgSpeed - a.avgSpeed);
                break;
            default:
                sortedSessions.sort((a, b) => b.totalEvents - a.totalEvents);
        }

        // Si se pidieron sessionIds concretos (Visor Operativo), devolver todas; si no, top N por métrica
        const topSessions = requestedSessionIds?.length ? sortedSessions : sortedSessions.slice(0, limit);

        // ✅ P0 CRÍTICO: Procesar ranking usando eventos ya cargados (sin queries adicionales)
        const ranking = topSessions.map((session, index) => {
            try {
                // ✅ Obtener eventos desde datos ya cargados (sin query adicional)
                const events = eventsBySession.get(session.id) || [];

                // Clasificar eventos por severidad
                const mapSeverity = (eventType: string): string => {
                    const criticalEvents = ['CURVA_PELIGROSA', 'FRENADA_BRUSCA', 'ACELERACION_BRUSCA', 'VUELCO'];
                    const moderateEvents = ['CURVA_RAPIDA', 'FRENADO_MODERADO'];

                    if (criticalEvents.includes(eventType)) return 'grave';
                    if (moderateEvents.includes(eventType)) return 'moderada';
                    return 'leve';
                };

                const grave = events.filter(e => mapSeverity(e.type) === 'grave').length;
                const moderada = events.filter(e => mapSeverity(e.type) === 'moderada').length;
                const leve = events.filter(e => mapSeverity(e.type) === 'leve').length;

                return {
                    rank: index + 1,
                    sessionId: session.id,
                    vehicleName: session.vehicleName,
                    vehicleId: session.vehicleId,
                    startTime: session.startTime,
                    duration: session.durationFormatted,
                    distance: Math.round(session.distance * 10) / 10,
                    avgSpeed: Math.round(session.avgSpeed * 10) / 10,
                    maxSpeed: Math.round(session.maxSpeed * 10) / 10,
                    totalEvents: session.totalEvents,
                    grave,
                    moderada,
                    leve,
                    status: session.status
                };
            } catch (error: any) {
                // Fallback si falla el procesamiento de una sesión individual
                logger.warn(`⚠️ Error procesando sesión en ranking: ${error.message}`);
                return {
                    rank: index + 1,
                    sessionId: session.id,
                    vehicleName: session.vehicleName || 'Desconocido',
                    vehicleId: session.vehicleId,
                    startTime: session.startTime,
                    duration: session.durationFormatted || '00:00',
                    distance: Math.round(session.distance * 10) / 10,
                    avgSpeed: Math.round(session.avgSpeed * 10) / 10,
                    maxSpeed: Math.round(session.maxSpeed * 10) / 10,
                    totalEvents: session.totalEvents || 0,
                    grave: 0,
                    moderada: 0,
                    leve: 0,
                    status: session.status
                };
            }
        });

        logger.info(`Ranking generado: ${ranking.length} sesiones`);

        res.json({
            success: true,
            data: {
                ranking,
                total: sortedSessions.length,
                metric,
                filters: {
                    metric,
                    limit,
                    vehicleIds: vehicleIds || [],
                    startDate: startDate || null,
                    endDate: endDate || null
                }
            }
        });

    } catch (error: any) {
        logger.error('Error obteniendo ranking de sesiones:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor',
            details: error.message
        });
    }
});

// ✅ OPTIMIZACIÓN CARGA: Resumen por sesión (estabilidad + velocidad) para evitar N llamadas en frontend
router.get('/sessions/summary-by-session', authenticate, requireOrg, unifiedCacheMiddleware, async (req, res) => {
    try {
        const orgId = (req as any).user?.organizationId || (req as any).orgId;
        if (!orgId) {
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        const vehicleIds = req.query.vehicleIds ? (req.query.vehicleIds as string).split(',').filter(Boolean) : undefined;
        const startDate = req.query.startDate as string | undefined;
        const endDate = req.query.endDate as string | undefined;
        const sessionIdsParam = req.query.sessionIds as string | undefined;
        const requestedSessionIds = sessionIdsParam ? sessionIdsParam.split(',').filter(Boolean) : undefined;

        const whereClause: any = { organizationId: orgId };
        if (requestedSessionIds && requestedSessionIds.length > 0) {
            whereClause.id = { in: requestedSessionIds };
        }
        if (vehicleIds && vehicleIds.length > 0) {
            whereClause.vehicleId = { in: vehicleIds };
        }
        if (startDate || endDate) {
            whereClause.startTime = {};
            if (startDate) whereClause.startTime.gte = new Date(startDate.includes('T') ? startDate : startDate + 'T00:00:00');
            if (endDate) {
                const endDateObj = new Date(endDate.includes('T') ? endDate : endDate + 'T00:00:00');
                endDateObj.setHours(23, 59, 59, 999);
                whereClause.startTime.lte = endDateObj;
            }
        }

        const sessions = await prisma.session.findMany({
            where: whereClause,
            select: { id: true, vehicleId: true },
            orderBy: { startTime: 'desc' },
            take: requestedSessionIds?.length ? undefined : Math.min(parseInt(req.query.limit as string) || 500, 1000)
        });

        if (sessions.length === 0) {
            return res.json({
                success: true,
                data: { bySession: [] }
            });
        }

        const sessionIds = sessions.map(s => s.id);

        const eventsWhere: { session_id: { in: string[] }; timestamp?: { gte?: Date; lte?: Date } } = { session_id: { in: sessionIds } };
        if (!requestedSessionIds?.length && (startDate || endDate)) {
            eventsWhere.timestamp = {};
            if (startDate) eventsWhere.timestamp.gte = new Date(startDate.includes('T') ? startDate : startDate + 'T00:00:00');
            if (endDate) {
                const endDateObj = new Date(endDate.includes('T') ? endDate : endDate + 'T00:00:00');
                endDateObj.setHours(23, 59, 59, 999);
                eventsWhere.timestamp.lte = endDateObj;
            }
        }

        const speedViolationWhere: any = { organizationId: orgId };
        if (vehicleIds?.length) speedViolationWhere.vehicleId = { in: vehicleIds };
        if (startDate || endDate) {
            speedViolationWhere.timestamp = {};
            if (startDate) speedViolationWhere.timestamp.gte = new Date(startDate.includes('T') ? startDate : startDate + 'T00:00:00');
            if (endDate) {
                const endDateObj = new Date(endDate.includes('T') ? endDate : endDate + 'T00:00:00');
                endDateObj.setHours(23, 59, 59, 999);
                speedViolationWhere.timestamp.lte = endDateObj;
            }
        }

        const [allEvents, speedViolations] = await Promise.all([
            prisma.stability_events.findMany({
                where: eventsWhere,
                select: { session_id: true, type: true, details: true, severity: true }
            }),
            prisma.speedViolation.findMany({
                where: speedViolationWhere,
                select: { sessionId: true, violationType: true }
            })
        ]);

        const stabilityBySession = new Map<string, { totalEvents: number; grave: number; moderada: number; leve: number }>();
        for (const sessionId of sessionIds) {
            stabilityBySession.set(sessionId, { totalEvents: 0, grave: 0, moderada: 0, leve: 0 });
        }
        for (const event of allEvents) {
            const entry = stabilityBySession.get(event.session_id);
            if (!entry) continue;
            entry.totalEvents += 1;
            const sev = resolveStabilitySeverityForEvent(event);
            if (sev === 'grave') entry.grave += 1;
            else if (sev === 'moderada') entry.moderada += 1;
            else entry.leve += 1;
        }

        const speedBySession = new Map<string, { total: number; grave: number; moderada: number; leve: number }>();
        for (const sessionId of sessionIds) {
            speedBySession.set(sessionId, { total: 0, grave: 0, moderada: 0, leve: 0 });
        }
        for (const v of speedViolations) {
            if (!v.sessionId) continue;
            const entry = speedBySession.get(v.sessionId);
            if (!entry) continue;
            const t = (v.violationType || '').toLowerCase();
            if (t !== 'grave' && t !== 'moderada' && t !== 'leve') continue;
            entry.total += 1;
            if (t === 'grave') entry.grave += 1;
            else if (t === 'moderada') entry.moderada += 1;
            else entry.leve += 1;
        }

        const bySession = sessions.map(s => {
            const stability = stabilityBySession.get(s.id) || { totalEvents: 0, grave: 0, moderada: 0, leve: 0 };
            const speed = speedBySession.get(s.id) || { total: 0, grave: 0, moderada: 0, leve: 0 };
            return {
                sessionId: s.id,
                vehicleId: s.vehicleId,
                stability: { totalEvents: stability.totalEvents, grave: stability.grave, moderada: stability.moderada, leve: stability.leve },
                speed: { total: speed.total, grave: speed.grave, moderada: speed.moderada, leve: speed.leve }
            };
        });

        res.json({
            success: true,
            data: { bySession }
        });
    } catch (error: any) {
        logger.error('Error en /sessions/summary-by-session:', error);
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor',
            details: error.message
        });
    }
});

// ✅ NUEVO: Endpoint para generar timeline operativo desde sesiones en BD
// ✅ CORRECCIÓN 2026-01-05: Reemplazado attachOrg por requireOrg
// ✅ OPTIMIZACIÓN 2026-01-08: Añadido cache de 30 minutos para timelines
router.get('/sessions/timeline', authenticate, requireOrg, async (req, res) => {
    try {
        const { sessionIds } = req.query;
        const orgId = (req as any).orgId;

        if (!sessionIds || typeof sessionIds !== 'string') {
            return res.status(400).json({
                success: false,
                error: 'sessionIds es requerido (separados por comas)'
            });
        }

        const sessionIdArray = sessionIds.split(',').map(id => id.trim()).filter(id => id.length > 0);

        if (sessionIdArray.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Al menos un sessionId es requerido'
            });
        }

        // ✅ OPTIMIZACIÓN: Verificar cache primero (30 minutos para 2 usuarios)
        const cacheKey = `timeline:${sessionIdArray.sort().join(',')}`;
        const cached = cacheService.get<any>(cacheKey);

        if (cached) {
            logger.info(`🎯 Timeline servido desde cache`, {
                sessionCount: sessionIdArray.length,
                cacheKey,
                timelinePoints: cached.timeline?.length || 0
            });
            return res.json({
                success: true,
                ...cached,
                cached: true
            });
        }

        logger.info(`📊 Generando timeline para ${sessionIdArray.length} sesiones`, { sessionIds: sessionIdArray });

        // Verificar que las sesiones pertenecen a la organización
        const sessions = await prisma.session.findMany({
            where: {
                id: { in: sessionIdArray },
                organizationId: orgId
            },
            select: {
                id: true,
                vehicleId: true,
                startTime: true,
                endTime: true,
                organizationId: true
            }
        });

        if (sessions.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'No se encontraron sesiones válidas'
            });
        }

        const validSessionIds = sessions.map(s => s.id);

        // Cargar datos GPS de todas las sesiones
        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: { sessionId: { in: validSessionIds } },
            orderBy: { timestamp: 'asc' },
            select: {
                timestamp: true,
                latitude: true,
                longitude: true,
                speed: true
            }
        });

        // Cargar datos rotativo de todas las sesiones
        const rotativoPoints = await prisma.rotativoMeasurement.findMany({
            where: { sessionId: { in: validSessionIds } },
            orderBy: { timestamp: 'asc' },
            select: {
                timestamp: true,
                state: true
            }
        });

        // Cargar eventos de estabilidad
        const stabilityEvents = await prisma.stability_events.findMany({
            where: { session_id: { in: validSessionIds } },
            orderBy: { timestamp: 'asc' },
            select: {
                id: true,
                session_id: true,
                timestamp: true,
                lat: true,
                lon: true,
                type: true,
                severity: true,
                speed: true,
                rotativoState: true,
                // ✅ NUEVO: Campos de dirección y aceleraciones
                turn_direction: true,
                lateral_accel: true,
                longitudinal_accel: true,
                vertical_accel: true,
                angular_velocity: true,
                details: true,
                keyType: true
            }
        });

        // ✅ Logs detallados antes de generar timeline
        logger.info(`📊 Preparando timeline para ${validSessionIds.length} sesiones`, {
            sessionIds: validSessionIds,
            gpsPointsCount: gpsPoints.length,
            rotativoPointsCount: rotativoPoints.length,
            stabilityEventsCount: stabilityEvents.length,
            organizationId: orgId
        });

        if (gpsPoints.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'No se encontraron puntos GPS para las sesiones'
            });
        }

        // ✅ Usar servicio compartido para generar timeline (ya carga speed_violations internamente)
        const timelineData = await generateTimelineFromSessions(validSessionIds, orgId);

        logger.info(`✅ Timeline generado exitosamente`, {
            timelinePoints: timelineData.timeline.length,
            segments: timelineData.segments.length,
            stabilityEvents: timelineData.stabilityEvents.length,
            speedViolations: timelineData.speedViolations.length,
            geofenceEvents: timelineData.geofenceEvents.length,
            geofences: timelineData.geofences.length
        });

        // ✅ OPTIMIZACIÓN: Guardar en cache (30 minutos) SIN narrativas (se cargan bajo demanda)
        // TTL más largo porque los datos históricos no cambian frecuentemente
        cacheService.set(cacheKey, timelineData, 30 * 60 * 1000); // 30 minutos

        res.json({
            success: true,
            ...timelineData,
            cached: false
        });

    } catch (error: any) {
        logger.error('Error generando timeline de sesiones:', {
            error,
            message: error?.message,
            stack: error?.stack,
            name: error?.name
        });
        res.status(500).json({
            success: false,
            error: 'Error interno del servidor',
            details: error?.message || String(error),
            stack: process.env.NODE_ENV === 'development' ? error?.stack : undefined
        });
    }
});

// ✅ NUEVO: Endpoint para cargar narrativas bajo demanda (lazy loading)
// ✅ OPTIMIZACIÓN: Con geocoding en PostgreSQL cache y fallback a coordenadas
// ✅ GARANTÍA: Siempre retorna narrativas, incluso si el geocoding falla
router.get('/sessions/timeline/narratives', authenticate, requireOrg, async (req, res) => {
    const { sessionIds } = req.query;
    const orgId = (req as any).orgId;
    let sessionIdArray: string[] = [];

    try {
        if (!sessionIds || typeof sessionIds !== 'string') {
            return res.status(400).json({
                success: false,
                error: 'sessionIds es requerido (separados por comas)'
            });
        }

        sessionIdArray = sessionIds.split(',').map(id => id.trim()).filter(id => id.length > 0);

        if (sessionIdArray.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Al menos un sessionId es requerido'
            });
        }

        // ✅ OPTIMIZACIÓN: Verificar cache de narrativas (más largo: 60 minutos)
        const narrativesCacheKey = `narratives:${sessionIdArray.sort().join(',')}`;
        const cachedNarratives = cacheService.get<any>(narrativesCacheKey);

        if (cachedNarratives) {
            logger.info(`📝 Narrativas servidas desde cache`, {
                sessionCount: sessionIdArray.length,
                cacheKey: narrativesCacheKey
            });
            return res.json({
                success: true,
                narrativas: cachedNarratives,
                cached: true
            });
        }

        logger.info(`📝 Generando narrativas para ${sessionIdArray.length} sesiones`, { sessionIds: sessionIdArray });

        // Verificar que las sesiones pertenecen a la organización
        const sessions = await prisma.session.findMany({
            where: {
                id: { in: sessionIdArray },
                organizationId: orgId
            },
            select: { id: true }
        });

        if (sessions.length === 0) {
            return res.status(404).json({
                success: false,
                error: 'No se encontraron sesiones válidas'
            });
        }

        const validSessionIds = sessions.map(s => s.id);

        // Cargar timeline data (necesario para narrativas)
        const { generateTimelineFromSessions } = await import('../services/TimelineGeneratorService');
        const timelineData = await generateTimelineFromSessions(validSessionIds, orgId);

        // Generar narrativas
        const narrativasStartTime = Date.now();
        const { NarrativeGenerator } = await import('../services/debug/NarrativeGenerator');
        const { geocodeCacheService } = await import('../services/GeocodeCacheService');

        // Cargar datos necesarios desde las sesiones
        const sessionsData = await prisma.session.findMany({
            where: {
                id: { in: validSessionIds },
                organizationId: orgId
            },
            select: {
                id: true,
                startTime: true,
                endTime: true
            }
        });

        // Cargar GPS y rotativo de las sesiones
        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: {
                sessionId: { in: validSessionIds }
            },
            select: {
                timestamp: true,
                latitude: true,
                longitude: true,
                speed: true
            },
            orderBy: { timestamp: 'asc' }
        });

        const rotativoPoints = await prisma.rotativoMeasurement.findMany({
            where: {
                sessionId: { in: validSessionIds }
            },
            select: {
                timestamp: true,
                state: true
            },
            orderBy: { timestamp: 'asc' }
        });

        // ✅ MEJORADO: Función de geocoding con cache y timeout individual por coordenada
        const geocodeFn = async (lat: number, lon: number): Promise<string> => {
            try {
                // Timeout individual de 2 segundos por geocoding
                const promise = geocodeCacheService.getAddress(lat, lon);
                const timeout = new Promise<null>((resolve) =>
                    setTimeout(() => resolve(null), 2000)
                );

                const result = await Promise.race([promise, timeout]);

                if (result?.address) {
                    return result.address;
                }

                // Fallback: coordenadas formateadas
                return `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`;

            } catch (error: any) {
                if (process.env.NODE_ENV === 'development') {
                    logger.debug('Geocoding fallido, usando coordenadas', { lat, lon });
                }
                return `${lat.toFixed(4)}°, ${lon.toFixed(4)}°`;
            }
        };

        // ✅ Generar narrativas usando el método estático correcto
        const narrativas = await NarrativeGenerator.generar(
            sessionsData.map(s => {
                const duration = s.endTime
                    ? Math.round((s.endTime.getTime() - s.startTime.getTime()) / 1000)
                    : 0;
                return {
                    startTime: s.startTime.toISOString(),
                    endTime: (s.endTime || s.startTime).toISOString(),
                    durationSeconds: duration
                };
            }),
            gpsPoints.map(gps => ({
                timestamp: gps.timestamp,
                latitude: gps.latitude,
                longitude: gps.longitude,
                speed: gps.speed || 0
            })),
            rotativoPoints.map(rot => ({
                timestamp: rot.timestamp,
                state: rot.state
            })),
            true, // geocodificar = true
            geocodeFn // Función con cache y timeout
        );

        const narrativasDuration = Date.now() - narrativasStartTime;
        logger.info(`✅ Narrativas generadas exitosamente`, {
            salidas: narrativas.totalSalidas,
            intervenciones: narrativas.totalIntervenciones,
            duration: `${narrativasDuration}ms`,
            sessionCount: sessionIdArray.length
        });

        // ✅ Cache de narrativas (60 minutos - más largo porque rara vez cambian)
        cacheService.set(narrativesCacheKey, narrativas, 60 * 60 * 1000);

        res.json({
            success: true,
            narrativas,
            cached: false
        });

    } catch (error: any) {
        logger.error('❌ Error crítico generando narrativas', {
            error: error.message,
            stack: error.stack,
            sessionIds: sessionIdArray.length > 0 ? sessionIdArray : 'no definido',
            orgId
        });
        res.status(500).json({
            success: false,
            error: 'Error generando narrativas',
            details: error?.message || String(error)
        });
    }
});

// ✅ CORRECCIÓN 2026-01-05: Reemplazado attachOrg por requireOrg
router.get('/sessions/daily-report', authenticate, requireOrg, async (req, res) => {
    try {
        const { vehicleId, date } = req.query;
        const orgId = (req as any).orgId;

        if (!vehicleId || typeof vehicleId !== 'string') {
            return res.status(400).json({ success: false, error: 'vehicleId requerido' });
        }

        if (!date || typeof date !== 'string') {
            return res.status(400).json({ success: false, error: 'date requerido (ISO)' });
        }

        // ✅ Mejorar parsing de fecha - aceptar formato YYYY-MM-DD o ISO completo
        let parsedDate: Date;
        if (date.match(/^\d{4}-\d{2}-\d{2}$/)) {
            // Formato YYYY-MM-DD - usar UTC para evitar problemas de zona horaria
            parsedDate = new Date(`${date}T00:00:00Z`);
        } else {
            parsedDate = new Date(date);
        }

        if (isNaN(parsedDate.getTime())) {
            logger.warn('Fecha inválida recibida', { date, vehicleId, orgId });
            return res.status(400).json({ success: false, error: 'date inválido' });
        }

        logger.info('Generando reporte diario de misiones', {
            vehicleId,
            date,
            parsedDate: parsedDate.toISOString(),
            parsedDateLocal: parsedDate.toLocaleString('es-ES'),
            organizationId: orgId,
        });

        try {
            // ✅ Geocodificación activada para mostrar nombres de lugares en lugar de coordenadas
            // Usar timeout más corto para geocodificación para evitar bloqueos largos
            const analyzer = new DailyMissionAnalyzer({
                skipGeocoding: false, // Activar geocodificación para mostrar direcciones
                geocodeTimeoutMs: 8000, // Timeout de 8 segundos
                geocodePauseMs: 1200, // Pausa de 1.2 segundos entre requests para respetar límites de Nominatim
            });

            logger.info('Iniciando análisis del día', {
                vehicleId,
                parsedDate: parsedDate.toISOString(),
                orgId
            });

            const missions = await analyzer.analyzeDay(vehicleId, parsedDate, orgId);

            logger.info('Reporte diario generado exitosamente', {
                vehicleId,
                date,
                missionsCount: missions.length,
                missionsWithTimeline: missions.filter(m => m.timeline && m.timeline.length > 0).length,
                organizationId: orgId,
            });

            if (missions.length === 0) {
                logger.warn('No se generaron misiones para el reporte diario', {
                    vehicleId,
                    date,
                    parsedDate: parsedDate.toISOString(),
                    orgId
                });
            }

            res.json({ success: true, data: { missions } });
        } catch (analyzerError) {
            logger.error('Error en analyzer.analyzeDay', {
                error: analyzerError instanceof Error ? analyzerError.message : String(analyzerError),
                stack: analyzerError instanceof Error ? analyzerError.stack : undefined,
                vehicleId,
                date,
                parsedDate: parsedDate.toISOString(),
                orgId
            });
            throw analyzerError; // Re-lanzar para que se maneje en el catch general
        }
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        logger.error('Error generando reporte diario', {
            error: errorMessage,
            stack: error instanceof Error ? error.stack : undefined,
            vehicleId: req.query.vehicleId,
            date: req.query.date,
            organizationId: (req as any).orgId
        });
        res.status(500).json({
            success: false,
            error: 'Error generando reporte diario',
            details: process.env.NODE_ENV === 'development' ? errorMessage : undefined
        });
    }
});
// ✅ IMPORTANTE: /sessions/events-summary debe ir ANTES de /sessions/:id para evitar conflictos
// ✅ CORRECCIÓN 2026-01-05: Reemplazado attachOrg por requireOrg
router.get('/sessions/events-summary', authenticate, requireOrg, async (req, res) => {
    try {
        const orgId = (req as any).orgId;
        const { sessionId, clusterRadius = '30', timeWindow = '60' } = req.query;

        if (!sessionId) {
            return res.status(400).json({ success: false, error: 'sessionId es requerido' });
        }

        let sessionIds: string[] = [];
        const sessionIdStr = sessionId as string;

        // ✅ Manejar sesiones virtuales (días completos): day-{vehicleId}-{date}
        if (sessionIdStr.startsWith('day-')) {
            // Formato: day-{vehicleId}-{YYYY-MM-DD}
            // ✅ CORRECCIÓN: Buscar el patrón de fecha al final (YYYY-MM-DD tiene 2 guiones)
            // El patrón de fecha siempre tiene formato YYYY-MM-DD (10 caracteres con 2 guiones)
            const datePattern = /-(\d{4}-\d{2}-\d{2})$/;
            const dateMatch = sessionIdStr.match(datePattern);

            if (dateMatch) {
                const date = dateMatch[1]; // YYYY-MM-DD
                // El vehicleId está entre "day-" y el inicio del patrón de fecha
                const vehicleId = sessionIdStr.substring(4, dateMatch.index);

                logger.info('Procesando sesión virtual (día completo)', { vehicleId, date, sessionIdStr });

                // Obtener todas las sesiones del día para ese vehículo
                const startOfDay = new Date(`${date}T00:00:00`);
                const endOfDay = new Date(`${date}T23:59:59`);

                const sessions = await prisma.session.findMany({
                    where: {
                        vehicleId,
                        organizationId: orgId,
                        startTime: {
                            gte: startOfDay,
                            lte: endOfDay
                        }
                    },
                    select: { id: true }
                });

                sessionIds = sessions.map(s => s.id);
                logger.info('Sesiones encontradas para día completo', { count: sessionIds.length, date, vehicleId });
            } else {
                logger.warn('Formato de fecha inválido en sesión virtual', { sessionIdStr });
            }
        } else {
            // ID de sesión real
            sessionIds = [sessionIdStr];
        }

        if (sessionIds.length === 0) {
            return res.json({
                success: true,
                data: {
                    clusters: [],
                    totalEvents: 0,
                    stats: {
                        grave: 0,
                        moderada: 0,
                        leve: 0
                    }
                }
            });
        }

        // ✅ CORRECCIÓN: Obtener sesiones con vehículos para mapear eventos a vehículos
        const sessionsWithVehicles = await prisma.session.findMany({
            where: { id: { in: sessionIds } },
            select: {
                id: true,
                vehicleId: true,
                Vehicle: {
                    select: { name: true }
                }
            }
        });

        // Crear mapa de sessionId -> vehicleInfo
        const sessionToVehicleMap = new Map<string, { vehicleId: string; vehicleName: string }>();
        sessionsWithVehicles.forEach(session => {
            sessionToVehicleMap.set(session.id, {
                vehicleId: session.vehicleId,
                vehicleName: session.Vehicle?.name || session.vehicleId || 'Desconocido'
            });
        });

        // Obtener eventos de todas las sesiones
        let stabilityEvents: any[] = [];
        if (sessionIds.length > 0) {
            stabilityEvents = await prisma.stability_events.findMany({
                where: {
                    session_id: { in: sessionIds }
                },
                select: {
                    id: true,
                    session_id: true,
                    timestamp: true,
                    lat: true,
                    lon: true,
                    type: true,
                    severity: true,
                    speed: true,
                    rotativoState: true,
                    details: true,
                    keyType: true
                },
                orderBy: {
                    timestamp: 'asc'
                }
            }).catch((err) => {
                logger.error('Error obteniendo eventos', { error: err, sessionIds });
                return [];
            });
        }

        if (stabilityEvents.length === 0) {
            return res.json({
                success: true,
                data: {
                    clusters: [],
                    totalEvents: 0,
                    stats: {
                        grave: 0,
                        moderada: 0,
                        leve: 0
                    }
                }
            });
        }

        // ✅ CORRECCIÓN CRÍTICA: Obtener mediciones de estabilidad para correlacionar valores faltantes
        // Nota: stabilityMeasurement puede no tener campo speed, se obtendrá de GPS si es necesario
        const stabilityMeasurements = await prisma.stabilityMeasurement.findMany({
            where: { sessionId: { in: sessionIds } },
            select: {
                sessionId: true,
                timestamp: true,
                ax: true,
                ay: true,
                az: true,
                gx: true,
                gy: true,
                gz: true,
                roll: true,
                pitch: true,
                yaw: true,
                si: true
            },
            orderBy: { timestamp: 'asc' }
        });

        logger.info(`📊 Encontradas ${stabilityMeasurements.length} mediciones de estabilidad para correlación en events-summary`);

        // ✅ Obtener puntos GPS para correlacionar velocidad si es necesario
        const gpsPointsForSpeed = await prisma.gpsMeasurement.findMany({
            where: { sessionId: { in: sessionIds } },
            select: {
                sessionId: true,
                timestamp: true,
                speed: true,
                latitude: true,
                longitude: true
            },
            orderBy: { timestamp: 'asc' }
        });

        logger.info(`📊 Encontrados ${gpsPointsForSpeed.length} puntos GPS para correlación de velocidad`);

        // ✅ CORRECCIÓN CRÍTICA: Correlacionar eventos con mediciones de estabilidad para obtener valores faltantes
        for (const event of stabilityEvents) {
            const eventTime = new Date(event.timestamp).getTime();
            let closestMeasurement: any = null;
            let minTimeDiff = Infinity;

            // Buscar medición más cercana en ventana de ±5 segundos (mismo sessionId)
            for (const measurement of stabilityMeasurements) {
                if (measurement.sessionId !== event.session_id) continue;

                const measurementTime = new Date(measurement.timestamp).getTime();
                const timeDiff = Math.abs(measurementTime - eventTime);

                if (timeDiff <= 5000 && timeDiff < minTimeDiff) { // 5 segundos máximo
                    minTimeDiff = timeDiff;
                    closestMeasurement = measurement;
                }
            }

            if (closestMeasurement) {
                // Si el evento no tiene estos valores en details, agregarlos desde la medición
                let details: any = {};
                if (event.details) {
                    if (typeof event.details === 'string') {
                        try {
                            details = JSON.parse(event.details);
                        } catch {
                            details = {};
                        }
                    } else if (typeof event.details === 'object') {
                        details = event.details;
                    }
                }

                // ✅ Agregar valores faltantes desde la medición
                if (!details.roll && closestMeasurement.roll !== null) details.roll = closestMeasurement.roll;
                if (!details.ay && closestMeasurement.ay !== null) details.ay = closestMeasurement.ay;
                if (!details.ax && closestMeasurement.ax !== null) details.ax = closestMeasurement.ax;
                if (!details.az && closestMeasurement.az !== null) details.az = closestMeasurement.az;
                if (!details.gx && closestMeasurement.gx !== null) details.gx = closestMeasurement.gx;
                if (!details.gy && closestMeasurement.gy !== null) details.gy = closestMeasurement.gy;
                if (!details.gz && closestMeasurement.gz !== null) details.gz = closestMeasurement.gz;
                if (!details.si && closestMeasurement.si !== null) details.si = closestMeasurement.si;

                // Actualizar el evento con los details enriquecidos
                event.details = details;
            }
        }

        // ✅ CORRECCIÓN CRÍTICA: Intentar correlacionar eventos sin coordenadas con GPS disponible
        // ✅ IMPORTANTE: Solo correlacionar eventos que realmente no tienen coordenadas válidas
        // y usar una ventana temporal más estricta para evitar "inventar" eventos
        const eventsWithoutCoords = stabilityEvents.filter((e: any) =>
            !e.lat || !e.lon || e.lat === 0 || e.lon === 0 ||
            isNaN(Number(e.lat)) || isNaN(Number(e.lon))
        );

        if (eventsWithoutCoords.length > 0) {
            logger.info(`🔄 Intentando correlacionar ${eventsWithoutCoords.length} eventos sin coordenadas para clustering`);

            // Obtener puntos GPS de todas las sesiones
            const allGpsPoints = await prisma.gpsMeasurement.findMany({
                where: {
                    sessionId: { in: sessionIds }
                },
                select: {
                    timestamp: true,
                    latitude: true,
                    longitude: true
                },
                orderBy: { timestamp: 'asc' }
            });

            if (allGpsPoints.length > 0) {
                // ✅ DEDUPLICACIÓN: Usar un Set para evitar correlacionar el mismo evento múltiples veces
                const correlatedEventIds = new Set<string>();
                const correlationWindow = 30000; // ✅ REDUCIDO a 30 segundos para evitar correlaciones incorrectas

                for (const event of eventsWithoutCoords) {
                    // ✅ DEDUPLICACIÓN: Evitar correlacionar el mismo evento múltiples veces
                    if (correlatedEventIds.has(event.id)) {
                        continue;
                    }

                    const eventTime = new Date(event.timestamp).getTime();
                    let closestGPS: any = null;
                    let minTimeDiff = Infinity;

                    // Buscar GPS más cercano en ventana temporal estricta
                    for (const gps of allGpsPoints) {
                        const gpsTime = new Date(gps.timestamp).getTime();
                        const timeDiff = Math.abs(gpsTime - eventTime);

                        // ✅ Validar que el GPS tenga coordenadas válidas
                        const hasValidGpsCoords = gps.latitude && gps.longitude &&
                            gps.latitude !== 0 && gps.longitude !== 0 &&
                            !isNaN(Number(gps.latitude)) && !isNaN(Number(gps.longitude));

                        // ✅ CORRECCIÓN: Ventana temporal más estricta (30s) y validar coordenadas
                        if (hasValidGpsCoords && timeDiff <= correlationWindow && timeDiff < minTimeDiff) {
                            minTimeDiff = timeDiff;
                            closestGPS = gps;
                        }
                    }

                    // ✅ CORRECCIÓN: Solo correlacionar si la diferencia temporal es razonable (< 30s)
                    if (closestGPS && minTimeDiff <= correlationWindow) {
                        event.lat = closestGPS.latitude;
                        event.lon = closestGPS.longitude;
                        correlatedEventIds.add(event.id);
                    }
                }

                const correlatedCount = eventsWithoutCoords.filter((e: any) =>
                    e.lat && e.lon && e.lat !== 0 && e.lon !== 0
                ).length;
                logger.info(`✅ ${correlatedCount} de ${eventsWithoutCoords.length} eventos correlacionados con GPS (ventana: ${correlationWindow / 1000}s)`);
            }
        }

        // ✅ DEDUPLICACIÓN: Eliminar eventos duplicados antes de procesar
        // Usar un Map para mantener solo el primer evento con el mismo ID
        const uniqueEventsMap = new Map<string, any>();
        for (const event of stabilityEvents) {
            if (!uniqueEventsMap.has(event.id)) {
                uniqueEventsMap.set(event.id, event);
            }
        }
        const deduplicatedEvents = Array.from(uniqueEventsMap.values());

        logger.info(`📊 Eventos deduplicados para clustering: ${deduplicatedEvents.length} de ${stabilityEvents.length} totales`);

        // Parsear y normalizar eventos (usar eventos deduplicados)
        logger.info(`Procesando ${deduplicatedEvents.length} eventos para clustering (después de deduplicación)`, {
            sessionIds: sessionIds.length,
            sampleEvent: deduplicatedEvents[0] ? {
                id: deduplicatedEvents[0].id,
                lat: deduplicatedEvents[0].lat,
                lon: deduplicatedEvents[0].lon,
                hasDetails: !!deduplicatedEvents[0].details
            } : null
        });

        const normalizedEvents = deduplicatedEvents.map((e: any) => {
            // Parsear details
            let details: any = {};
            if (e.details) {
                if (typeof e.details === 'string') {
                    try {
                        details = JSON.parse(e.details);
                    } catch (parseError) {
                        logger.warn('Error parseando details JSON en events-summary', {
                            eventId: e.id,
                            error: parseError
                        });
                        details = {};
                    }
                } else if (typeof e.details === 'object') {
                    details = e.details;
                }
            }

            const valores = details.valores || {};
            const si = details.si ?? valores.si ?? 0;
            const roll = details.roll ?? valores.roll ?? 0;
            let ay = details.ay ?? valores.ay ?? 0;
            let gx = details.gx ?? valores.gx ?? 0;

            // ✅ CORRECCIÓN: Validar y limitar gx a valores físicamente posibles
            // Valores > 720°/s son físicamente imposibles para un vehículo
            if (Math.abs(gx) > 720) {
                logger.warn('Valor gx fuera de rango físico, estableciendo a 0', {
                    eventId: e.id,
                    gxValue: gx
                });
                gx = 0;
            }

            // Convertir ay si es necesario
            if (ay !== 0 && Math.abs(ay) < 1000) {
                ay = ay * 1000;
            }

            // ✅ CORRECCIÓN: Intentar obtener velocidad desde múltiples fuentes
            let speed = e.speed ?? valores.velocity ?? valores.speed ?? 0;

            // Si la velocidad es 0, intentar obtenerla de GPS correlacionado
            if (!speed || speed === 0) {
                const eventTime = new Date(e.timestamp).getTime();
                let closestGPS: any = null;
                let minTimeDiff = Infinity;

                // Buscar GPS más cercano en ventana de ±30 segundos
                for (const gps of gpsPointsForSpeed) {
                    if (gps.sessionId !== e.session_id) continue;
                    const gpsTime = new Date(gps.timestamp).getTime();
                    const timeDiff = Math.abs(gpsTime - eventTime);
                    if (timeDiff <= 30000 && timeDiff < minTimeDiff) { // 30 segundos
                        minTimeDiff = timeDiff;
                        closestGPS = gps;
                    }
                }

                // ✅ Obtener velocidad del GPS más cercano si está disponible
                if (closestGPS && closestGPS.speed) {
                    speed = closestGPS.speed;
                    // Convertir de m/s a km/h si es necesario (valores < 100 probablemente están en m/s)
                    if (speed > 0 && speed < 100) {
                        speed = speed * 3.6; // m/s → km/h
                    }
                }
            }

            // ✅ CORRECCIÓN: También intentar obtener gx desde mediciones si no está disponible o es inválido
            // Primero intentar desde details.valores si está disponible
            if ((!gx || Math.abs(gx) > 720) && valores.gx !== undefined && valores.gx !== null) {
                const valoresGx = Number(valores.gx);
                if (!isNaN(valoresGx) && Math.abs(valoresGx) <= 720) {
                    gx = valoresGx;
                }
            }

            // Si aún no está disponible o es inválido, buscar en mediciones de estabilidad
            if (!gx || Math.abs(gx) > 720) {
                const eventTime = new Date(e.timestamp).getTime();
                let closestMeasurement: any = null;
                let minTimeDiff = Infinity;

                for (const measurement of stabilityMeasurements) {
                    if (measurement.sessionId !== e.session_id) continue;
                    const measurementTime = new Date(measurement.timestamp).getTime();
                    const timeDiff = Math.abs(measurementTime - eventTime);
                    if (timeDiff <= 5000 && timeDiff < minTimeDiff) {
                        minTimeDiff = timeDiff;
                        closestMeasurement = measurement;
                    }
                }

                if (closestMeasurement && closestMeasurement.gx !== null && Math.abs(closestMeasurement.gx) <= 720) {
                    gx = closestMeasurement.gx;
                    logger.debug(`✅ gx obtenido desde medición de estabilidad para evento ${e.id}`, {
                        eventId: e.id,
                        gxValue: gx,
                        timeDiff: minTimeDiff
                    });
                } else if (!gx || Math.abs(gx) > 720) {
                    // Si aún no hay valor válido, establecer a 0 en lugar de mostrar error
                    logger.warn(`⚠️ No se pudo obtener gx válido para evento ${e.id}, estableciendo a 0`, {
                        eventId: e.id,
                        originalGx: gx,
                        hasClosestMeasurement: !!closestMeasurement,
                        closestGx: closestMeasurement?.gx
                    });
                    gx = 0;
                }
            }

            const canData = details.can || {};
            const rotativoState = e.rotativoState ?? (canData.rotativo ? 1 : 0);

            // ✅ CORRECCIÓN: Determinar severidad basándose en tipo Y SI (consistente con /session-route/:id)
            // Manejar tipos múltiples separados por coma (ej: "DERIVA_PELIGROSA,MANIOBRA_BRUSCA")
            const eventTypes = (e.type || '').toString().toUpperCase().split(',').map(t => t.trim());
            let severity = 'leve';

            // Primero verificar por tipo de evento (más crítico)
            // Tipos críticos: VUELCO_INMINENTE, RIESGO_VUELCO, DERIVA_PELIGROSA, dangerous_drift, rollover_imminent, rollover_risk
            const hasCriticalType = eventTypes.some(t =>
                t === 'VUELCO_INMINENTE' ||
                t === 'RIESGO_VUELCO' ||
                t === 'DERIVA_PELIGROSA' ||
                t === 'DANGEROUS_DRIFT' ||
                t === 'ROLLOVER_IMMINENT' ||
                t === 'ROLLOVER_RISK' ||
                t === 'ROLLOVER_IMMINENT' ||
                t === 'ROLLOVER_RISK'
            );

            // Tipos moderados: MANIOBRA_BRUSCA, HARSH_MANEUVER, abrupt_maneuver
            const hasModerateType = eventTypes.some(t =>
                t === 'MANIOBRA_BRUSCA' ||
                t === 'HARSH_MANEUVER' ||
                t === 'ABRUPT_MANEUVER'
            );

            if (hasCriticalType) {
                severity = 'grave';
            } else if (hasModerateType) {
                severity = 'moderada';
            } else {
                // ✅ CORRECCIÓN: Clasificación según umbrales oficiales
                // SI <= 0.20 → grave
                // 0.20 < SI <= 0.35 → moderada
                // 0.35 < SI <= 0.50 → leve
                if (si <= 0.20) {
                    severity = 'grave';
                } else if (si <= 0.35) {
                    severity = 'moderada';
                } else if (si <= 0.50) {
                    severity = 'leve';
                }
                // Si si > 0.50, severity ya es 'leve' (valor inicial)
            }

            // Validar coordenadas
            const lat = e.lat;
            const lon = e.lon;
            const hasValidCoordinates = lat !== null && lat !== undefined &&
                lon !== null && lon !== undefined &&
                lat !== 0 && lon !== 0 &&
                !isNaN(Number(lat)) && !isNaN(Number(lon)) &&
                Number(lat) >= -90 && Number(lat) <= 90 &&
                Number(lon) >= -180 && Number(lon) <= 180;

            // ✅ CORRECCIÓN: Obtener información del vehículo desde el mapa de sesiones
            const vehicleInfo = sessionToVehicleMap.get(e.session_id) || { vehicleId: e.session_id, vehicleName: 'Desconocido' };

            return {
                id: e.id,
                lat: hasValidCoordinates ? Number(lat) : null,
                lng: hasValidCoordinates ? Number(lon) : null,
                timestamp: e.timestamp,
                type: e.type || 'unknown',
                severity: severity,
                speed: speed,
                rotativoState: rotativoState,
                si: si,
                roll: roll,
                ay: ay,
                gx: gx,
                ax: details.ax ?? valores.ax ?? 0,
                az: details.az ?? valores.az ?? 0,
                gy: details.gy ?? valores.gy ?? 0,
                gz: details.gz ?? valores.gz ?? 0,
                session_id: e.session_id, // ✅ Mantener session_id
                vehicleId: vehicleInfo.vehicleId, // ✅ Agregar vehicleId
                vehicleName: vehicleInfo.vehicleName, // ✅ Agregar vehicleName
                hasValidCoordinates
            };
        }).filter((e: any) => e.hasValidCoordinates).map((e: any) => {
            const { hasValidCoordinates, ...event } = e;
            return event;
        });

        logger.info(`Eventos normalizados: ${normalizedEvents.length} con coordenadas válidas de ${deduplicatedEvents.length} totales (después de deduplicación)`);

        // Agrupar por cluster espacial
        // ✅ CORRECCIÓN: Usar parámetros consistentes con Puntos Negros y Velocidad
        const radiusMeters = parseInt(clusterRadius as string) || 30; // Radio en metros (mismo que Puntos Negros)
        const timeWindowSeconds = parseInt(timeWindow as string) || 60; // Ventana temporal en segundos (mismo que Puntos Negros)

        const clusters = clusterEventsSpatialTemporal(normalizedEvents, radiusMeters, timeWindowSeconds);

        // Calcular estadísticas
        const stats = {
            grave: normalizedEvents.filter(e => e.severity === 'grave').length,
            moderada: normalizedEvents.filter(e => e.severity === 'moderada').length,
            leve: normalizedEvents.filter(e => e.severity === 'leve').length
        };

        res.json({
            success: true,
            data: {
                clusters,
                totalEvents: normalizedEvents.length,
                stats
            }
        });
    } catch (error: any) {
        logger.error('Error en /sessions/events-summary:', {
            error: error.message,
            stack: error.stack,
            sessionId: req.query.sessionId,
            orgId: (req as any).orgId
        });
        res.status(500).json({
            success: false,
            error: 'Error generando resumen de eventos',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// PATCH /sessions/:id/conductor - Asignar conductor a sesión (solo org Formación)
router.patch('/sessions/:id/conductor', authenticate, requireOrg, requireFormacionCompleta, async (req, res) => {
    try {
        const { id } = req.params;
        const { conductorId } = req.body;
        const orgId = req.orgId;
        if (!orgId) {
            return res.status(401).json({ success: false, message: 'Organization ID requerido' });
        }
        const session = await prisma.session.findFirst({
            where: { id, organizationId: orgId }
        });
        if (!session) {
            return res.status(404).json({ success: false, message: 'Sesión no encontrada' });
        }
        if (conductorId) {
            const conductor = await prisma.conductores.findFirst({
                where: { id: conductorId, organization_id: orgId }
            });
            if (!conductor) {
                return res.status(404).json({ success: false, message: 'Conductor no encontrado' });
            }
        }
        const updated = await prisma.session.update({
            where: { id },
            data: { conductorId: conductorId || null }
        });
        logger.info('✅ Conductor asignado a sesión', { sessionId: id, conductorId: conductorId || 'null' });
        res.json({ success: true, data: updated });
    } catch (error: any) {
        logger.error('❌ Error asignando conductor:', error);
        res.status(500).json({ success: false, message: error.message });
    }
});

// ✅ CORRECCIÓN 2026-01-05: Reemplazado attachOrg por requireOrg
router.get('/sessions/:id', authenticate, requireOrg, telemetryV2Controller.getSession);
router.get('/sessions/:id/points', authenticate, requireOrg, telemetryV2Controller.getSessionPoints);

// ✅ FUNCIÓN: Clustering espacial y temporal (definida antes de usarse)
function clusterEventsSpatialTemporal(events: any[], radiusMeters: number, timeWindowSeconds: number): any[] {
    if (events.length === 0) return [];

    const clusters: any[] = [];
    const visited = new Set<string>();

    for (let i = 0; i < events.length; i++) {
        if (visited.has(events[i].id)) continue;

        const cluster: any = {
            id: `cluster_${clusters.length + 1}`,
            events: [],
            lat: 0,
            lng: 0,
            severity_counts: { grave: 0, moderada: 0, leve: 0 },
            timeSpan: { start: null, end: null }
        };

        const stack = [i];
        visited.add(events[i].id);

        while (stack.length > 0) {
            const currentIdx = stack.pop()!;
            const current = events[currentIdx];

            cluster.events.push(current);
            cluster.lat += current.lat;
            cluster.lng += current.lng;

            // Actualizar severidad
            if (current.severity === 'grave') cluster.severity_counts.grave++;
            else if (current.severity === 'moderada') cluster.severity_counts.moderada++;
            else cluster.severity_counts.leve++;

            // Actualizar timeSpan
            const currentTime = new Date(current.timestamp).getTime();
            if (!cluster.timeSpan.start || currentTime < cluster.timeSpan.start) {
                cluster.timeSpan.start = currentTime;
            }
            if (!cluster.timeSpan.end || currentTime > cluster.timeSpan.end) {
                cluster.timeSpan.end = currentTime;
            }

            // Buscar eventos cercanos (espacial y temporal)
            for (let j = 0; j < events.length; j++) {
                if (visited.has(events[j].id)) continue;

                const distance = haversineDistance(current.lat, current.lng, events[j].lat, events[j].lng);
                const timeDiff = Math.abs(
                    new Date(current.timestamp).getTime() - new Date(events[j].timestamp).getTime()
                ) / 1000;

                // Agrupar si está dentro del radio Y dentro de la ventana temporal
                if (distance <= radiusMeters && timeDiff <= timeWindowSeconds) {
                    visited.add(events[j].id);
                    stack.push(j);
                }
            }
        }

        if (cluster.events.length > 0) {
            // ✅ AGRUPACIÓN TEMPORAL MEJORADA: Agrupar eventos que ocurren en el mismo momento
            // Si múltiples eventos ocurren dentro de una ventana temporal (timeWindowSeconds),
            // se consideran como un solo evento y solo se devuelve el evento representativo (más severo)
            let groupedEvents: any[] = [];
            let temporalFrequency = 1;

            if (cluster.events.length > 1 && timeWindowSeconds > 0) {
                // Ordenar eventos por timestamp
                const sortedEvents = [...cluster.events].sort((a, b) => {
                    const timeA = new Date(a.timestamp).getTime();
                    const timeB = new Date(b.timestamp).getTime();
                    return timeA - timeB;
                });

                // Agrupar eventos en ventanas temporales
                const temporalWindows: any[][] = [];
                let currentWindow: any[] = [];
                let windowStart: number | null = null;

                for (const event of sortedEvents) {
                    const eventTime = new Date(event.timestamp).getTime();

                    if (windowStart === null) {
                        // Primer evento de la ventana
                        windowStart = eventTime;
                        currentWindow = [event];
                    } else {
                        const timeDiff = (eventTime - windowStart) / 1000; // Diferencia en segundos

                        if (timeDiff <= timeWindowSeconds) {
                            // Evento dentro de la ventana temporal actual
                            currentWindow.push(event);
                        } else {
                            // Nuevo evento fuera de la ventana, finalizar ventana actual e iniciar nueva
                            if (currentWindow.length > 0) {
                                temporalWindows.push(currentWindow);
                            }
                            currentWindow = [event];
                            windowStart = eventTime;
                        }
                    }
                }

                // Agregar última ventana
                if (currentWindow.length > 0) {
                    temporalWindows.push(currentWindow);
                }

                // Para cada ventana temporal, seleccionar el evento representativo (más severo)
                // Orden de severidad: grave > moderada > leve
                const severityPriority: Record<string, number> = { grave: 3, moderada: 2, leve: 1, 'CRÍTICA': 3, 'MODERADA': 2, 'LEVE': 1 };

                groupedEvents = temporalWindows.map(window => {
                    // Encontrar el evento más severo de la ventana
                    let representativeEvent = window[0];
                    let maxPriority = severityPriority[representativeEvent.severity?.toLowerCase()] || 1;

                    for (const event of window) {
                        const priority = severityPriority[event.severity?.toLowerCase()] || 1;
                        if (priority > maxPriority) {
                            maxPriority = priority;
                            representativeEvent = event;
                        } else if (priority === maxPriority && event.severity === representativeEvent.severity) {
                            // Si misma severidad, usar el primero (timestamp más temprano)
                            // ya que están ordenados por timestamp
                            continue;
                        }
                    }

                    // Si hay múltiples eventos en la ventana, añadir metadata sobre cuántos se agruparon
                    if (window.length > 1) {
                        representativeEvent = {
                            ...representativeEvent,
                            _groupedCount: window.length,
                            _groupedEvents: window.map(e => e.id || e.timestamp).filter(Boolean)
                        };
                    }

                    return representativeEvent;
                });

                // La frecuencia es el número de ventanas temporales únicas
                temporalFrequency = temporalWindows.length;
            } else {
                // Sin agrupación temporal, usar eventos originales
                groupedEvents = cluster.events;
                temporalFrequency = cluster.events.length;
            }

            // Recalcular centroide basado en eventos agrupados
            const sumLat = groupedEvents.reduce((sum, e) => sum + e.lat, 0);
            const sumLng = groupedEvents.reduce((sum, e) => sum + e.lng, 0);
            const centroidLat = sumLat / groupedEvents.length;
            const centroidLng = sumLng / groupedEvents.length;

            // ✅ IMPORTANTE: Mantener frecuencia original para filtros, pero usar frecuencia temporal para display
            // La frecuencia original es la cantidad de eventos espaciales del cluster
            const originalFrequency = cluster.events.length;

            cluster.lat = centroidLat;
            cluster.lng = centroidLng;
            cluster.events = groupedEvents; // ✅ Usar eventos agrupados temporalmente
            cluster.frequency = originalFrequency; // ✅ Usar frecuencia original para filtros (minFrequency)
            cluster.temporalFrequency = temporalFrequency; // ✅ Frecuencia temporal agrupada para display
            cluster.dominantSeverity = cluster.severity_counts.grave > 0 ? 'grave' :
                cluster.severity_counts.moderada > 0 ? 'moderada' : 'leve';
            cluster.location = `${centroidLat.toFixed(4)}, ${centroidLng.toFixed(4)}`;
            cluster.durationSeconds = cluster.timeSpan.end && cluster.timeSpan.start ?
                (cluster.timeSpan.end - cluster.timeSpan.start) / 1000 : 0;

            clusters.push(cluster);
        }
    }

    // Ordenar por frecuencia descendente
    return clusters.sort((a, b) => b.frequency - a.frequency);
}

// ✅ RUTA DUPLICADA ELIMINADA - La ruta está definida arriba (línea 577) antes de /sessions/:id

// Endpoint completo de sesión con ruta, eventos y estadísticas (compatible con backup)
// ✅ CORRECCIÓN 2026-01-05: Reemplazado attachOrg por requireOrg
// TODO [DEUDA TÉCNICA]: Extraer este handler (~890 líneas) a SessionRouteController.ts
// Incluye: GPS sampling, limpieza de track, correlación eventos-GPS, deduplicación, formateo
router.get('/session-route/:id', authenticate, requireOrg, async (req, res) => {
    type SessionGpsPoint = {
        latitude: number;
        longitude: number;
        timestamp: Date;
        speed?: number | null;
        sessionId?: string;
    };

    try {
        const { id } = req.params;
        const orgId = (req as any).orgId;

        // Obtener sesión con vehículo
        const session = await prisma.session.findFirst({
            where: { id, organizationId: orgId },
            include: { Vehicle: true }  // ✅ Mayúscula
        });

        if (!session) {
            return res.status(404).json({ success: false, error: 'Sesión no encontrada' });
        }

        // ✅ OPTIMIZACIÓN: Limitar puntos GPS para evitar timeouts (máximo 10,000 puntos)
        // Si hay más, se muestrean para mantener rendimiento
        const totalGpsCount = await prisma.gpsMeasurement.count({
            where: { sessionId: id }
        });

        const MAX_GPS_POINTS = 10000;
        const shouldSample = totalGpsCount > MAX_GPS_POINTS;

        let gpsPoints;
        if (shouldSample) {
            // Muestrear puntos GPS: tomar cada N-ésimo punto
            const sampleRate = Math.ceil(totalGpsCount / MAX_GPS_POINTS);
            logger.info(`⚠️ Sesión con ${totalGpsCount} puntos GPS, muestreando cada ${sampleRate} puntos para rendimiento`);

            // Obtener todos los puntos pero solo procesar una muestra
            const allPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: id },
                orderBy: { timestamp: 'asc' },
                select: { id: true }
            });

            const sampledIds = allPoints.filter((_, index) => index % sampleRate === 0).map(p => p.id);

            gpsPoints = await prisma.gpsMeasurement.findMany({
                where: {
                    sessionId: id,
                    id: { in: sampledIds }
                },
                orderBy: { timestamp: 'asc' },
                select: {
                    id: true,
                    sessionId: true,
                    latitude: true,
                    longitude: true,
                    speed: true,
                    timestamp: true
                }
            });
        } else {
            gpsPoints = await prisma.gpsMeasurement.findMany({
                where: { sessionId: id },
                orderBy: { timestamp: 'asc' },
                select: {
                    id: true,
                    sessionId: true,
                    latitude: true,
                    longitude: true,
                    speed: true,
                    timestamp: true
                }
            });
        }

        // Obtener eventos de estabilidad de esta sesión
        let stabilityEventsRaw = await prisma.stability_events.findMany({
            where: { session_id: id },
            orderBy: { timestamp: 'asc' },
            select: {
                id: true,
                session_id: true,
                timestamp: true,
                lat: true,
                lon: true,
                type: true,
                severity: true,
                speed: true,
                rotativoState: true,
                details: true,
                keyType: true,
                interpolatedGPS: true
            }
        });
        let stabilityEvents = stabilityEventsRaw as any[];

        // ✅ Fallback: si esta sesión tiene 0 eventos, cargar eventos del mismo vehículo el mismo día (como Puntos Negros)
        if (stabilityEvents.length === 0 && session.vehicleId && session.startTime) {
            const sessionStart = new Date(session.startTime);
            const startOfDay = new Date(Date.UTC(sessionStart.getUTCFullYear(), sessionStart.getUTCMonth(), sessionStart.getUTCDate(), 0, 0, 0, 0));
            const endOfDay = new Date(startOfDay);
            endOfDay.setUTCDate(endOfDay.getUTCDate() + 1);

            const otherSessionsSameDay = await prisma.session.findMany({
                where: {
                    organizationId: orgId,
                    vehicleId: session.vehicleId,
                    startTime: { gte: startOfDay, lt: endOfDay }
                },
                select: { id: true }
            });
            const sessionIdsSameDay = otherSessionsSameDay.map((s: any) => s.id);

            if (sessionIdsSameDay.length > 0) {
                const eventsSameDay = await prisma.stability_events.findMany({
                    where: { session_id: { in: sessionIdsSameDay } },
                    orderBy: { timestamp: 'asc' },
                    select: {
                        id: true,
                        session_id: true,
                        timestamp: true,
                        lat: true,
                        lon: true,
                        type: true,
                        severity: true,
                        speed: true,
                        rotativoState: true,
                        details: true,
                        keyType: true,
                        interpolatedGPS: true
                    }
                });
                stabilityEvents = eventsSameDay as any[];
                logger.info(`🔍 Fallback: 0 eventos en esta sesión; cargados ${stabilityEvents.length} eventos del mismo vehículo el mismo día (sesiones: ${sessionIdsSameDay.length})`);
            }
        }

        logger.info(`🔍 Encontrados ${stabilityEvents.length} eventos de estabilidad para sesión ${id}`);
        logger.info(`🔍 Encontrados ${gpsPoints.length} puntos GPS para sesión ${id}`);

        // ✅ LOGGING DETALLADO: Analizar eventos sin coordenadas
        const eventsWithoutCoordsEarly = stabilityEvents.filter((e: any) =>
            !e.lat || !e.lon || e.lat === 0 || e.lon === 0 ||
            isNaN(Number(e.lat)) || isNaN(Number(e.lon))
        );
        const eventsWithCoordsEarly = stabilityEvents.filter((e: any) =>
            e.lat && e.lon && e.lat !== 0 && e.lon !== 0 &&
            !isNaN(Number(e.lat)) && !isNaN(Number(e.lon))
        );

        logger.info(`📊 Análisis de eventos para sesión ${id}`, {
            total: stabilityEvents.length,
            conCoordenadas: eventsWithCoordsEarly.length,
            sinCoordenadas: eventsWithoutCoordsEarly.length,
            sampleEventWithCoords: eventsWithCoordsEarly[0] ? {
                id: eventsWithCoordsEarly[0].id,
                lat: eventsWithCoordsEarly[0].lat,
                lon: eventsWithCoordsEarly[0].lon,
                type: eventsWithCoordsEarly[0].type
            } : null,
            sampleEventWithoutCoords: eventsWithoutCoordsEarly[0] ? {
                id: eventsWithoutCoordsEarly[0].id,
                lat: eventsWithoutCoordsEarly[0].lat,
                lon: eventsWithoutCoordsEarly[0].lon,
                type: eventsWithoutCoordsEarly[0].type,
                hasDetails: !!eventsWithoutCoordsEarly[0].details
            } : null
        });

        if (eventsWithoutCoordsEarly.length > 0) {
            logger.warn(`⚠️ ${eventsWithoutCoordsEarly.length} eventos sin coordenadas válidas de ${stabilityEvents.length} totales`, {
                sessionId: id,
                sampleEvent: eventsWithoutCoordsEarly[0]
            });
        }

        const cleanedGpsPoints = cleanGpsTrack(gpsPoints);
        logger.info(`🔍 Puntos GPS tras limpieza continua: ${cleanedGpsPoints.length} de ${gpsPoints.length}`);

        // Función para calcular distancia entre dos puntos GPS (fórmula de Haversine)
        function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
            return haversine(lat1, lon1, lat2, lon2);
        }

        // PASO 2: Filtrar puntos con "callejeado" (validación de continuidad de ruta)
        // ✅ CORRECCIÓN CRÍTICA: Valores mucho más permisivos para no descartar puntos válidos
        // Un vehículo puede moverse varios km entre puntos GPS consecutivos si hay un gap temporal
        const MAX_DISTANCE_BETWEEN_POINTS = 2000; // 2km máximo entre puntos (movimiento normal en carretera)
        const MIN_POINTS_FOR_VALID_ROUTE = 5; // Mínimo 5 puntos para considerar ruta válida (reducido)
        const MAX_SPEED_KMH = 150; // Máximo 150 km/h (velocidad razonable en autopista)
        const MAX_ABSOLUTE_DISTANCE = 10000; // 10km máximo absoluto (filtra errores GPS masivos reales)
        const filteredRoutePoints: SessionGpsPoint[] = [];
        let skippedJumps = 0;
        let skippedSpeed = 0;
        let skippedMassiveErrors = 0;

        if (cleanedGpsPoints.length > 0) {
            // Siempre incluir el primer punto
            filteredRoutePoints.push(cleanedGpsPoints[0]);

            for (let i = 1; i < cleanedGpsPoints.length; i++) {
                const prevPoint = filteredRoutePoints[filteredRoutePoints.length - 1];
                const currentPoint = cleanedGpsPoints[i];

                // Calcular distancia entre el último punto aceptado y el actual
                const distance = calculateDistance(
                    prevPoint.latitude,
                    prevPoint.longitude,
                    currentPoint.latitude,
                    currentPoint.longitude
                );

                // Calcular tiempo entre puntos (en segundos)
                const timeDiff = Math.abs((currentPoint.timestamp.getTime() - prevPoint.timestamp.getTime()) / 1000);

                // Calcular velocidad (km/h)
                const calculatedSpeedKmh = timeDiff > 0 ? (distance / 1000) / (timeDiff / 3600) : 0;
                const reportedSpeedKmh = typeof currentPoint.speed === 'number' ? currentPoint.speed : 0;
                const speedToValidate = reportedSpeedKmh > 0 ? reportedSpeedKmh : calculatedSpeedKmh;

                // ✅ CORRECCIÓN CRÍTICA: Validaciones realistas basadas en tiempo y velocidad
                // Filtrar errores masivos, velocidades imposibles o saltos irrealistas
                const isMassiveError = distance > MAX_ABSOLUTE_DISTANCE; // > 10km (error GPS masivo real)
                const isExtremeSpeed = speedToValidate > MAX_SPEED_KMH; // Velocidad > 150 km/h

                // Calcular límite de distancia según tiempo (misma lógica que cleanGpsTrack)
                const isShortTime = timeDiff < 60; // Menos de 1 minuto
                const isModerateTime = timeDiff >= 60 && timeDiff <= 300; // 1-5 minutos
                const maxDistanceForTime = isShortTime ? 500 : (isModerateTime ? 2000 : 5000);
                const isUnrealisticDistance = distance > maxDistanceForTime;
                const hasValidTime = timeDiff <= 3600; // Máximo 1 hora entre puntos

                // Filtrar errores GPS masivos primero
                if (isMassiveError) {
                    skippedMassiveErrors++;
                    // Sin logging individual para evitar spam
                }
                // Filtrar velocidades extremadamente absurdas
                else if (isExtremeSpeed) {
                    skippedSpeed++;
                    // Sin logging individual para evitar spam
                }
                // Filtrar saltos irrealistas según tiempo
                else if (isUnrealisticDistance) {
                    skippedJumps++;
                    // Sin logging individual para evitar spam
                }
                // Aceptar el punto si tiene tiempo válido y distancia/velocidad razonables
                else if (hasValidTime) {
                    filteredRoutePoints.push(currentPoint);
                } else {
                    // Solo descartar si hay un gap temporal muy grande (> 1 hora)
                    skippedJumps++;
                    // Sin logging individual para evitar spam
                }
            }
        }

        logger.info(`🔍 Puntos GPS filtrados: ${filteredRoutePoints.length} de ${gpsPoints.length}`);
        logger.info(`🔍 Saltos GPS filtrados: ${skippedJumps}`);
        logger.info(`🔍 Velocidades irrealistas filtradas: ${skippedSpeed}`);
        logger.info(`🔍 Errores GPS masivos filtrados: ${skippedMassiveErrors}`);

        // ✅ CORRECCIÓN: Devolver puntos GPS aunque sean pocos (antes se devolvía array vacío)
        // Si hay menos de MIN_POINTS_FOR_VALID_ROUTE, aún devolvemos los puntos pero marcamos la ruta como "limitada"
        const hasValidRoute = filteredRoutePoints.length >= MIN_POINTS_FOR_VALID_ROUTE;
        if (!hasValidRoute && filteredRoutePoints.length > 0) {
            logger.warn(`⚠️ Ruta con pocos puntos: ${filteredRoutePoints.length} puntos (recomendado: ${MIN_POINTS_FOR_VALID_ROUTE}), pero se devuelven para visualización`);
        }

        // ✅ CORRECCIÓN CRÍTICA: Obtener mediciones de estabilidad para correlacionar valores faltantes
        const stabilityMeasurements = await prisma.stabilityMeasurement.findMany({
            where: { sessionId: id },
            select: {
                timestamp: true,
                ax: true,
                ay: true,
                az: true,
                gx: true,
                gy: true,
                gz: true,
                roll: true,
                pitch: true,
                yaw: true,
                si: true
            },
            orderBy: { timestamp: 'asc' }
        });

        logger.info(`📊 Encontradas ${stabilityMeasurements.length} mediciones de estabilidad para correlación`);

        // ✅ CORRECCIÓN CRÍTICA: Correlacionar eventos con mediciones de estabilidad para obtener valores faltantes
        for (const event of stabilityEvents) {
            const eventTime = new Date(event.timestamp).getTime();
            let closestMeasurement: any = null;
            let minTimeDiff = Infinity;

            // Buscar medición más cercana en ventana de ±5 segundos
            for (const measurement of stabilityMeasurements) {
                const measurementTime = new Date(measurement.timestamp).getTime();
                const timeDiff = Math.abs(measurementTime - eventTime);

                if (timeDiff <= 5000 && timeDiff < minTimeDiff) { // 5 segundos máximo
                    minTimeDiff = timeDiff;
                    closestMeasurement = measurement;
                }
            }

            if (closestMeasurement) {
                // Si el evento no tiene estos valores en details, agregarlos desde la medición
                let details: any = {};
                if (event.details) {
                    if (typeof event.details === 'string') {
                        try {
                            details = JSON.parse(event.details);
                        } catch {
                            details = {};
                        }
                    } else if (typeof event.details === 'object') {
                        details = event.details;
                    }
                }

                // ✅ Agregar valores faltantes desde la medición
                if (!details.roll && closestMeasurement.roll !== null) details.roll = closestMeasurement.roll;
                if (!details.ay && closestMeasurement.ay !== null) details.ay = closestMeasurement.ay;
                if (!details.ax && closestMeasurement.ax !== null) details.ax = closestMeasurement.ax;
                if (!details.az && closestMeasurement.az !== null) details.az = closestMeasurement.az;
                if (!details.gx && closestMeasurement.gx !== null) details.gx = closestMeasurement.gx;
                if (!details.gy && closestMeasurement.gy !== null) details.gy = closestMeasurement.gy;
                if (!details.gz && closestMeasurement.gz !== null) details.gz = closestMeasurement.gz;
                if (!details.si && closestMeasurement.si !== null) details.si = closestMeasurement.si;

                // Actualizar el evento con los details enriquecidos
                event.details = details;
            }
        }

        // ✅ CORRECCIÓN CRÍTICA: Intentar correlacionar eventos sin coordenadas con GPS disponible
        // Algunos eventos se guardaron sin GPS, pero podemos intentar correlacionarlos ahora
        // ✅ IMPORTANTE: Solo correlacionar eventos que realmente no tienen coordenadas válidas
        // y usar una ventana temporal más estricta para evitar "inventar" eventos
        const eventsWithoutCoordsForCorrelation = stabilityEvents.filter((e: any) =>
            !e.lat || !e.lon || e.lat === 0 || e.lon === 0 ||
            isNaN(Number(e.lat)) || isNaN(Number(e.lon))
        );

        if (eventsWithoutCoordsForCorrelation.length > 0 && cleanedGpsPoints.length > 0) {
            logger.info(`🔄 Intentando correlacionar ${eventsWithoutCoordsForCorrelation.length} eventos sin coordenadas con ${cleanedGpsPoints.length} puntos GPS disponibles`);

            let correlatedCount = 0;
            const correlationWindow = 90000; // 90 segundos para maximizar eventos mostrados en mapa (sesiones)
            const correlatedEventIds = new Set<string>();

            // ✅ Log de rango temporal para diagnóstico
            if (eventsWithoutCoordsForCorrelation.length > 0 && cleanedGpsPoints.length > 0) {
                const firstEventTime = new Date(eventsWithoutCoordsForCorrelation[0].timestamp);
                const lastEventTime = new Date(eventsWithoutCoordsForCorrelation[eventsWithoutCoordsForCorrelation.length - 1].timestamp);
                const firstGpsTime = new Date(cleanedGpsPoints[0].timestamp);
                const lastGpsTime = new Date(cleanedGpsPoints[cleanedGpsPoints.length - 1].timestamp);
                logger.info(`📅 Rango temporal - Eventos: ${firstEventTime.toISOString()} a ${lastEventTime.toISOString()}, GPS: ${firstGpsTime.toISOString()} a ${lastGpsTime.toISOString()}`);
            }

            // Primera pasada: ventana 90s
            for (const event of eventsWithoutCoordsForCorrelation) {
                if (correlatedEventIds.has(event.id)) continue;
                const eventTime = new Date(event.timestamp).getTime();
                let closestGPS: any = null;
                let minTimeDiff = Infinity;
                for (const gps of cleanedGpsPoints) {
                    const gpsTime = new Date(gps.timestamp).getTime();
                    const timeDiff = Math.abs(gpsTime - eventTime);
                    const hasValidGpsCoords = gps.latitude && gps.longitude &&
                        gps.latitude !== 0 && gps.longitude !== 0 &&
                        !isNaN(Number(gps.latitude)) && !isNaN(Number(gps.longitude));
                    if (hasValidGpsCoords && timeDiff <= correlationWindow && timeDiff < minTimeDiff) {
                        minTimeDiff = timeDiff;
                        closestGPS = gps;
                    }
                }
                if (closestGPS && minTimeDiff <= correlationWindow) {
                    event.lat = closestGPS.latitude;
                    event.lon = closestGPS.longitude;
                    if (closestGPS.speed && !event.speed) {
                        event.speed = closestGPS.speed > 0 && closestGPS.speed < 300 ? closestGPS.speed * 3.6 : closestGPS.speed;
                    }
                    correlatedEventIds.add(event.id);
                    correlatedCount++;
                }
            }

            // Segunda pasada: eventos aún sin coords → asignar el GPS más cercano en tiempo de toda la sesión
            for (const event of eventsWithoutCoordsForCorrelation) {
                if (correlatedEventIds.has(event.id)) continue;
                const eventTime = new Date(event.timestamp).getTime();
                let closestGPS: any = null;
                let minTimeDiff = Infinity;
                for (const gps of cleanedGpsPoints) {
                    const gpsTime = new Date(gps.timestamp).getTime();
                    const timeDiff = Math.abs(gpsTime - eventTime);
                    const hasValidGpsCoords = gps.latitude && gps.longitude &&
                        gps.latitude !== 0 && gps.longitude !== 0 &&
                        !isNaN(Number(gps.latitude)) && !isNaN(Number(gps.longitude));
                    if (hasValidGpsCoords && timeDiff < minTimeDiff) {
                        minTimeDiff = timeDiff;
                        closestGPS = gps;
                    }
                }
                if (closestGPS) {
                    event.lat = closestGPS.latitude;
                    event.lon = closestGPS.longitude;
                    if (closestGPS.speed && !event.speed) {
                        event.speed = closestGPS.speed > 0 && closestGPS.speed < 300 ? closestGPS.speed * 3.6 : closestGPS.speed;
                    }
                    correlatedEventIds.add(event.id);
                    correlatedCount++;
                    logger.debug(`✅ Evento ${event.id} correlacionado con GPS (fallback sesión, diferencia: ${(minTimeDiff / 1000).toFixed(1)}s)`);
                }
            }

            logger.info(`📊 Correlación completada: ${correlatedCount} de ${eventsWithoutCoordsForCorrelation.length} eventos correlacionados (ventana 90s + fallback por sesión)`);
        }

        // ✅ DEDUPLICACIÓN: Eliminar eventos duplicados antes de procesar
        // Usar un Map para mantener solo el primer evento con el mismo ID
        const uniqueEventsMap = new Map<string, any>();
        for (const event of stabilityEvents) {
            if (!uniqueEventsMap.has(event.id)) {
                uniqueEventsMap.set(event.id, event);
            }
        }
        const deduplicatedEvents = Array.from(uniqueEventsMap.values());

        logger.info(`📊 Eventos deduplicados: ${deduplicatedEvents.length} de ${stabilityEvents.length} totales`);

        // ✅ Procesar eventos: mapear, filtrar y limpiar
        const mappedEvents = deduplicatedEvents
            .map((e: any) => {
                // ✅ CORRECCIÓN CRÍTICA: Parsear details PRIMERO antes de calcular severidad
                let details: any = {};
                if (e.details) {
                    if (typeof e.details === 'string') {
                        try {
                            details = JSON.parse(e.details);
                        } catch (parseError) {
                            logger.warn('Error parseando details JSON', { eventId: e.id, error: parseError });
                            details = {};
                        }
                    } else if (typeof e.details === 'object') {
                        details = e.details;
                    }
                }

                // ✅ LOGGING: Ver estructura de details para diagnóstico
                if (e.id === stabilityEvents[0]?.id) {
                    logger.info('🔍 Estructura de details del primer evento', {
                        eventId: e.id,
                        detailsType: typeof e.details,
                        detailsKeys: details ? Object.keys(details) : [],
                        detailsSample: details ? {
                            si: details.si,
                            roll: details.roll,
                            ay: details.ay,
                            gx: details.gx,
                            hasValores: !!details.valores,
                            valoresKeys: details.valores ? Object.keys(details.valores) : []
                        } : null
                    });
                }

                // ✅ CORRECCIÓN CRÍTICA: Buscar valores en ambas estructuras (directa y anidada)
                // Algunos eventos tienen details.si, otros tienen details.valores.si
                const valores = details.valores || {};

                // Buscar valores primero en estructura directa, luego en valores anidados
                // ✅ CORRECCIÓN: Si si está como decimal (0.36 = 36%), mantenerlo así para el frontend
                const si = details.si ?? valores.si ?? 0;
                const roll = details.roll ?? valores.roll ?? 0;
                let ay = details.ay ?? valores.ay ?? 0;
                const ax = details.ax ?? valores.ax ?? 0;
                const az = details.az ?? valores.az ?? 0;
                let gx = details.gx ?? valores.gx ?? 0;
                const gy = details.gy ?? valores.gy ?? 0;
                const gz = details.gz ?? valores.gz ?? 0;

                // ✅ Unificado con summary-by-session: priorizar severity de BD, luego SI, luego type+SI (lista y mapa coinciden)
                const severity = resolveStabilitySeverityForEvent({ severity: e.severity, details, type: e.type });

                // ✅ CORRECCIÓN: Validar y corregir gx si es inválido
                if (Math.abs(gx) > 720) {
                    // Intentar obtener desde medición más cercana
                    const eventTime = new Date(e.timestamp).getTime();
                    let closestMeasurement: any = null;
                    let minTimeDiff = Infinity;

                    for (const measurement of stabilityMeasurements) {
                        const measurementTime = new Date(measurement.timestamp).getTime();
                        const timeDiff = Math.abs(measurementTime - eventTime);
                        if (timeDiff <= 5000 && timeDiff < minTimeDiff) {
                            minTimeDiff = timeDiff;
                            closestMeasurement = measurement;
                        }
                    }

                    if (closestMeasurement && closestMeasurement.gx !== null && Math.abs(closestMeasurement.gx) <= 720) {
                        gx = closestMeasurement.gx;
                        logger.debug(`✅ gx corregido desde medición para evento ${e.id}`, { eventId: e.id, gxValue: gx });
                    } else {
                        gx = 0; // Establecer a 0 en lugar de mostrar error
                        logger.warn(`⚠️ gx inválido para evento ${e.id}, estableciendo a 0`, { eventId: e.id, originalGx: gx });
                    }
                }

                // ✅ CORRECCIÓN: Convertir ay de m/s² a mm/s² si es necesario
                if (ay !== 0 && Math.abs(ay) < 1000) {
                    ay = ay * 1000; // Convertir de m/s² a mm/s²
                }

                // Velocidad: puede estar en speed del evento, details.velocity, o valores.velocity
                // ✅ CORRECCIÓN: Si no hay velocidad en el evento, intentar obtenerla del GPS correlacionado
                let speed = e.speed ?? details.velocity ?? valores.velocity ?? valores.speed ?? 0;

                // Si la velocidad es 0 o null, buscar en el GPS correlacionado más cercano
                if (!speed || speed === 0) {
                    const eventTime = new Date(e.timestamp).getTime();
                    let closestGPSForSpeed: any = null;
                    let minTimeDiffForSpeed = Infinity;
                    const speedCorrelationWindow = 30000; // ✅ REDUCIDO a 30 segundos para mayor precisión

                    for (const gps of cleanedGpsPoints) {
                        const gpsTime = new Date(gps.timestamp).getTime();
                        const timeDiff = Math.abs(gpsTime - eventTime);

                        if (gps.speed && gps.speed > 0 && timeDiff <= speedCorrelationWindow && timeDiff < minTimeDiffForSpeed) {
                            minTimeDiffForSpeed = timeDiff;
                            closestGPSForSpeed = gps;
                        }
                    }

                    if (closestGPSForSpeed && closestGPSForSpeed.speed) {
                        // La velocidad en GPS puede estar en m/s (< 100) o km/h (>= 100)
                        // Si es < 100, asumimos m/s y convertimos a km/h
                        speed = closestGPSForSpeed.speed < 100
                            ? closestGPSForSpeed.speed * 3.6  // m/s → km/h
                            : closestGPSForSpeed.speed; // Ya está en km/h
                        logger.debug(`✅ Velocidad obtenida de GPS correlacionado: ${speed.toFixed(1)} km/h (diferencia: ${(minTimeDiffForSpeed / 1000).toFixed(1)}s)`);
                    }
                }

                // Rotativo: puede estar en rotativoState del evento, details.rotativo, o can.rotativo
                const canData = details.can || {};
                const rotativoState = e.rotativoState ?? ((details.rotativo ? 1 : 0) || (canData?.rotativo ? 1 : 0));

                // ✅ LOGGING: Ver valores extraídos para diagnóstico
                if (e.id === stabilityEvents[0]?.id) {
                    logger.info('🔍 Valores extraídos del primer evento', {
                        eventId: e.id,
                        si,
                        roll,
                        ay,
                        gx,
                        speed,
                        rotativoState,
                        eSpeed: e.speed,
                        eRotativoState: e.rotativoState
                    });
                }

                // ✅ CORRECCIÓN CRÍTICA: Validar coordenadas (no null, no undefined, no 0, dentro de rango válido)
                const lat = e.lat;
                const lon = e.lon;
                const hasValidCoordinates = lat !== null && lat !== undefined &&
                    lon !== null && lon !== undefined &&
                    lat !== 0 && lon !== 0 &&
                    !isNaN(Number(lat)) && !isNaN(Number(lon)) &&
                    Number(lat) >= -90 && Number(lat) <= 90 &&
                    Number(lon) >= -180 && Number(lon) <= 180;

                // ✅ Construir objeto de evento con todos los valores
                // IMPORTANTE: Hacer spread de details PRIMERO, luego sobrescribir con valores extraídos
                const { si: _, roll: __, ay: ___, ax: ____, az: _____, gx: ______, gy: _______, gz: ________, velocity: _________, rotativo: __________, ...otherDetails } = details;

                const eventData: any = {
                    id: e.id,
                    lat: hasValidCoordinates ? Number(lat) : null,
                    lng: hasValidCoordinates ? Number(lon) : null,
                    type: e.type || 'unknown',
                    severity: severity,
                    timestamp: e.timestamp,
                    // Detalles del evento desde el JSON (sin los valores que vamos a sobrescribir)
                    ...otherDetails,
                    // ✅ Valores extraídos correctamente (PRIORITARIOS - van después para sobrescribir)
                    si: si, // SI como decimal (0.36 = 36%)
                    roll: roll,
                    ay: ay, // Ya convertido a mm/s² si era necesario
                    ax: ax,
                    az: az,
                    gx: gx,
                    gy: gy,
                    gz: gz,
                    speed: speed,
                    rotativoState: rotativoState,
                    // Para compatibilidad con frontend (mapeo de nombres nuevos a antiguos)
                    isLTRCritical: details.isRiesgoVuelco || false,
                    isDRSHigh: details.isDerivaPeligrosa || false,
                    isLateralGForceHigh: details.isManobraBrusca || false,
                    gpsTimeDiff: details.gpsTimeDiff,
                    // ✅ Flag para indicar si tiene coordenadas válidas
                    hasValidCoordinates
                };

                return eventData;
            })
            .map((e: any) => {
                // Enviar todos los eventos (con o sin coordenadas) para que la UI muestre cuenta y lista
                const { hasValidCoordinates, ...event } = e;
                return event;
            });

        // ✅ Estadísticas: eventos con/sin coordenadas (todos se envían; el mapa solo usará los con coords)
        const eventsWithValidCoords = mappedEvents.filter((e: any) => e.lat != null && e.lng != null && !isNaN(Number(e.lat)) && !isNaN(Number(e.lng))).length;
        const eventsWithoutCoords = mappedEvents.length - eventsWithValidCoords;

        // ✅ LOGGING CRÍTICO: Ver qué valores tiene el primer evento mapeado
        if (mappedEvents.length > 0) {
            const firstMapped = mappedEvents[0];
            logger.info(`📊 VALORES DEL PRIMER EVENTO MAPEADO (lo que se envía al frontend)`, {
                eventId: firstMapped.id,
                si: firstMapped.si,
                roll: firstMapped.roll,
                ay: firstMapped.ay,
                gx: firstMapped.gx,
                speed: firstMapped.speed,
                rotativoState: firstMapped.rotativoState,
                hasSi: 'si' in firstMapped,
                hasRoll: 'roll' in firstMapped,
                hasAy: 'ay' in firstMapped,
                hasGx: 'gx' in firstMapped,
                allKeys: Object.keys(firstMapped).slice(0, 20) // Primeros 20 campos
            });
        }

        logger.info(`📊 Eventos procesados: ${eventsWithValidCoords} con coordenadas válidas de ${deduplicatedEvents.length} totales (después de deduplicación)`, {
            sessionId: id,
            eventsWithCoords: eventsWithValidCoords,
            eventsWithoutCoords: eventsWithoutCoords,
            sampleMappedEvent: mappedEvents[0] ? {
                id: mappedEvents[0].id,
                lat: mappedEvents[0].lat,
                lng: mappedEvents[0].lng,
                type: mappedEvents[0].type,
                severity: mappedEvents[0].severity,
                si: mappedEvents[0].si,
                roll: mappedEvents[0].roll,
                ay: mappedEvents[0].ay,
                gx: mappedEvents[0].gx
            } : null
        });

        if (eventsWithValidCoords === 0 && deduplicatedEvents.length > 0) {
            logger.error(`🚨 PROBLEMA CRÍTICO: ${deduplicatedEvents.length} eventos encontrados pero NINGUNO tiene coordenadas válidas`, {
                sessionId: id,
                sampleRawEvent: deduplicatedEvents[0] ? {
                    id: deduplicatedEvents[0].id,
                    lat: deduplicatedEvents[0].lat,
                    lon: deduplicatedEvents[0].lon,
                    type: deduplicatedEvents[0].type,
                    hasDetails: !!deduplicatedEvents[0].details,
                    detailsType: typeof deduplicatedEvents[0].details
                } : null
            });
        }

        // Formatear respuesta completa
        const routeData = {
            route: filteredRoutePoints.map((p: any) => ({
                lat: p.latitude,
                lng: p.longitude,
                speed: p.speed || 0,
                timestamp: p.timestamp
            })),
            events: mappedEvents,
            session: {
                vehicleName: session.Vehicle?.name || 'Vehículo',  // ✅ Mayúscula
                startTime: session.startTime,
                endTime: session.endTime
            },
            stats: {
                validRoutePoints: filteredRoutePoints.length,
                validEvents: eventsWithValidCoords, // ✅ Eventos con coordenadas válidas
                totalGpsPoints: gpsPoints.length,
                cleanedGpsPoints: cleanedGpsPoints.length,
                totalEvents: deduplicatedEvents.length, // Total de eventos en BD (después de deduplicación)
                eventsWithValidCoords: eventsWithValidCoords, // Eventos con coordenadas válidas
                eventsWithoutCoords: eventsWithoutCoords, // Eventos sin coordenadas
                skippedJumps: skippedJumps,
                skippedSpeed: skippedSpeed,
                skippedMassiveErrors: skippedMassiveErrors,
                hasValidRoute: hasValidRoute, // ✅ Usar variable definida (true si >= 5 puntos, false si < 5 pero > 0)
                hasLimitedRoute: !hasValidRoute && filteredRoutePoints.length > 0, // ✅ Nueva: ruta con pocos puntos pero visible
                maxDistanceBetweenPoints: MAX_DISTANCE_BETWEEN_POINTS,
                minPointsRequired: MIN_POINTS_FOR_VALID_ROUTE
            }
        };

        res.json({ success: true, data: routeData });
    } catch (error: any) {
        logger.error('Error en /session-route/:id:', error);
        res.status(500).json({ success: false, error: 'Error cargando ruta de sesión' });
    }

    function cleanGpsTrack(points: SessionGpsPoint[]): SessionGpsPoint[] {
        if (!points || points.length === 0) {
            return [];
        }

        const cleaned: SessionGpsPoint[] = [];
        let discardedInvalid = 0;
        let discardedOutOfSpain = 0;
        let discardedJumps = 0;
        let discardedSpikes = 0;

        // ✅ CORRECCIÓN CRÍTICA: Valores mucho más permisivos para no descartar puntos válidos
        // Un vehículo puede moverse 1300m en 18-40 segundos a velocidades normales (110-260 km/h)
        const MAX_JUMP_DISTANCE_METERS = 10000; // Aumentado de 1200m a 10000m (10km)
        const MAX_INSTANT_SPEED_KMH = 2000; // Aumentado de 110 km/h a 2000 km/h (solo descartar velocidades absurdas)
        const MAX_LOOP_DISTANCE_METERS = 40;

        for (const point of points) {
            const latitude = Number(point.latitude);
            const longitude = Number(point.longitude);

            if (!isValidCoordinate(latitude, longitude)) {
                discardedInvalid++;
                logger.warn('GPS descartado por coordenada inválida', { latitude, longitude });
                continue;
            }

            if (!isCoordinateInSpain(latitude, longitude) && cleaned.length > 0) {
                const previous = cleaned[cleaned.length - 1];
                const distanceToPrev = haversine(previous.latitude, previous.longitude, latitude, longitude);
                const timeDiffRaw = (point.timestamp.getTime() - previous.timestamp.getTime()) / 1000;
                const timeDiff = Math.abs(timeDiffRaw);
                // ✅ CORRECCIÓN: Si el tiempo es muy pequeño (< 0.1s), usar mínimo razonable para evitar velocidades infinitas
                // Solo aplicar mínimo si la distancia también es pequeña (< 50m)
                const timeForSpeed = (distanceToPrev < 50 && timeDiff < 0.1) ? 0.1 : Math.max(timeDiff, 0.1);
                const instantSpeed = timeForSpeed > 0 ? (distanceToPrev / timeForSpeed) * 3.6 : Number.POSITIVE_INFINITY;

                // ✅ CORRECCIÓN: Solo descartar saltos REALMENTE absurdos (distancia > 10km O velocidad > 150 km/h)
                // Esto permite puntos válidos incluso fuera de España si el salto es razonable
                const isExtremeDistance = distanceToPrev > 10000; // 10km
                const isExtremeSpeed = instantSpeed > 150; // 150 km/h (velocidad razonable en autopista)

                if (isExtremeDistance || isExtremeSpeed) {
                    discardedOutOfSpain++;
                    // Sin logging individual para evitar spam
                    continue;
                }

                logger.warn(`⚠️ Coordenada fuera de España pero válida: lat=${latitude}, lng=${longitude}`);
            }

            if (cleaned.length > 0) {
                const previous = cleaned[cleaned.length - 1];
                const distanceToPrev = haversine(previous.latitude, previous.longitude, latitude, longitude);
                const timeDiffRaw = (point.timestamp.getTime() - previous.timestamp.getTime()) / 1000;
                const timeDiff = Math.abs(timeDiffRaw);

                // ✅ CORRECCIÓN CRÍTICA: Lógica mejorada para no descartar puntos válidos
                // 1. Si la distancia es muy pequeña (< 50m), siempre aceptar (ruido GPS normal)
                if (distanceToPrev < 50) {
                    cleaned.push(point);
                    continue;
                }

                // 2. Si hay un salto temporal grande (> 10 min), aceptar (vehículo pudo estar parado)
                if (timeDiff > 600) {
                    cleaned.push(point);
                    continue;
                }

                // 3. Calcular velocidad con protección para tiempos muy pequeños
                const timeForSpeed = timeDiff < 0.1 ? 0.1 : timeDiff;
                const instantSpeed = timeForSpeed > 0 ? (distanceToPrev / timeForSpeed) * 3.6 : Number.POSITIVE_INFINITY;

                // 4. Filtrar saltos irrealistas pero permitir movimientos normales
                // Lógica realista basada en tiempo y velocidad:
                // - Si el tiempo es corto (< 60s), permitir hasta 500m (movimiento normal en ciudad, ~30 km/h)
                // - Si el tiempo es moderado (60-300s), permitir hasta 2000m (movimiento en carretera, ~24-120 km/h)
                // - Si el tiempo es largo (> 300s), permitir hasta 5000m (gaps temporales)
                // - Velocidad máxima razonable: 150 km/h (autopista)
                // - Descartar si: distancia > límite para el tiempo O velocidad > 150 km/h O salto extremo > 10km
                const isShortTime = timeDiff < 60; // Menos de 1 minuto
                const isModerateTime = timeDiff >= 60 && timeDiff <= 300; // 1-5 minutos
                const isLongTime = timeDiff > 300; // Más de 5 minutos

                const maxDistanceForTime = isShortTime ? 500 : (isModerateTime ? 2000 : 5000);
                const isUnrealisticDistance = distanceToPrev > maxDistanceForTime;
                const isUnrealisticSpeed = instantSpeed > 150; // Máximo 150 km/h (velocidad razonable en autopista)
                const isExtremeJump = distanceToPrev > 10000; // Saltos extremos > 10km siempre se descartan

                // Descartar si: salto extremo O distancia irrealista O velocidad irrealista
                if (isExtremeJump || isUnrealisticDistance || isUnrealisticSpeed) {
                    discardedJumps++;
                    // Sin logging individual para evitar spam - solo resumen al final
                    continue;
                }
            }

            cleaned.push(point);
        }

        let finalPoints = cleaned;

        if (cleaned.length >= 3) {
            const spikeFiltered: SessionGpsPoint[] = [];

            for (let i = 0; i < cleaned.length; i++) {
                const current = cleaned[i];

                if (i === 0 || i === cleaned.length - 1) {
                    spikeFiltered.push(current);
                    continue;
                }

                const prev = cleaned[i - 1];
                const next = cleaned[i + 1];
                const prevToCurrent = haversine(prev.latitude, prev.longitude, current.latitude, current.longitude);
                const currentToNext = haversine(current.latitude, current.longitude, next.latitude, next.longitude);
                const prevToNext = haversine(prev.latitude, prev.longitude, next.latitude, next.longitude);

                // ✅ CORRECCIÓN: Usar umbral razonable (2000m) para detectar spikes
                // Solo descartar si hay un salto extremo en ambas direcciones Y el punto anterior y siguiente están muy cerca
                const isIsolatedSpike =
                    prevToCurrent > 2000 && // 2km
                    currentToNext > 2000 && // 2km
                    prevToNext < MAX_LOOP_DISTANCE_METERS;

                if (isIsolatedSpike) {
                    discardedSpikes++;
                    logger.warn('⚠️ Pico GPS descartado (ida y vuelta inmediata en limpieza)', {
                        prevToCurrent,
                        currentToNext,
                        prevToNext,
                    });
                    continue;
                }

                spikeFiltered.push(current);
            }

            finalPoints = spikeFiltered;
        }

        logger.info('Resultado de limpieza GPS (session-route)', {
            totalOriginal: points.length,
            totalCleaned: finalPoints.length,
            discardedInvalid,
            discardedOutOfSpain,
            discardedJumps,
            discardedSpikes,
        });

        return finalPoints;
    }

    function isValidCoordinate(lat: number, lng: number): boolean {
        return Number.isFinite(lat) &&
            Number.isFinite(lng) &&
            Math.abs(lat) <= 90 &&
            Math.abs(lng) <= 180 &&
            !(lat === 0 && lng === 0);
    }

    function isCoordinateInSpain(lat: number, lng: number): boolean {
        return lat >= 36 && lat <= 44 && lng >= -10 && lng <= 5;
    }

    function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
        const R = 6371000;
        const dLat = (lat2 - lat1) * Math.PI / 180;
        const dLon = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return R * c;
    }
});
router.use('/panel', panelRoutes);
router.use('/reports', reportsRoutes);
router.use('/route-analysis', routeAnalysisRoutes);
router.use('/simple-reports', simpleReportsRoutes);
router.use('/uploads', uploadsRoutes);

// POST /api/ingestion/delete-vehicle-all-data está en ingestion.ts (authenticate + requireOrg)
router.use('/ingestion', ingestionRoutes); // Ruta de ingesta automática
router.use('/automatic-upload', automaticUploadRoutes); // Ruta de subida automática
router.use('/upload', uploadRoutes);
router.use('/upload-unified', uploadUnifiedRoutes); // NUEVO: Sistema unificado de subida
router.use('/ai', unifiedCacheMiddleware, aiRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/trends', trendsRoutes);
router.use('/admin', adminRoutes);
// Ruta de debug (solo si el módulo está disponible)
if (debugRoutes) {
    router.use('/debug', debugRoutes); // DEBUG: Análisis de ingestión diaria
}
router.use('/observability', observabilityRoutes);
router.use('/sesion', sessionsUploadRoutes);
router.use('/organization-processor', organizationProcessorRoutes);
router.use('/organizations', organizationRoutes);

// Rutas de radar
router.use('/radar', radarRoutes);

// Rutas de parques
router.use('/parks', parksRoutes);
router.use('/zones', zonesRoutes);

// ✅ Endpoint temporal para reprocesamiento
import reprocessRoutes from './reprocess';
router.use('/reprocess', reprocessRoutes);
router.use('/geofences', geofencesRoutes);
router.use('/geofence-alerts', geofenceAlertsRoutes);
router.use('/knowledge', knowledgeRoutes);

// Rutas de geocodificación
router.use('/geocoding', geocodingRoutes);

// Rutas de KPIs de parque
router.use('/park-kpi', parkKPIRoutes);

// Rutas de KPIs avanzados
// router.use('/advanced-kpi', advancedKPIRoutes);

/**
 * ⚠️ DEPRECATED: Endpoint MOCK no usado por el frontend actual.
 * Genera datos mock para pruebas o desarrollo.
 * 
 * ✅ CORRECCIÓN 2026-01-05: Endpoint deshabilitado por seguridad
 * - Usaba req.query.organizationId sin validación
 * - No tenía autenticación
 * - No usado por frontend
 * 
 * Si se necesita en el futuro, mover a /api/dev/mock/executive-dashboard con requireOrg
 */
/*
router.get('/executive-dashboard', unifiedCacheMiddleware, (req, res) => {
    logger.info('🎯 Ejecutando endpoint executive-dashboard desde index');

    // ⚠️ DEPRECATED: Endpoint mock - usa req.query.organizationId sin validación
    // Extraer filtros globales
    const filters = {
        vehicles: req.query.vehicles ? (req.query.vehicles as string).split(',') : [],
        startDate: req.query.startDate as string,
        endDate: req.query.endDate as string,
        rotativo: req.query.rotativo as string,
        clave: req.query.clave ? (req.query.clave as string).split(',') : [],
        severity: req.query.severity ? (req.query.severity as string).split(',') : [],
        roadType: req.query.roadType ? (req.query.roadType as string).split(',') : [],
        sessionType: req.query.sessionType as string,
        organizationId: req.query.organizationId as string // ⚠️ DEPRECATED: Sin validación
    };

    logger.info('📊 Filtros aplicados al dashboard:', filters);

    // Datos mock con variación basada en filtros
    const baseData = {
        period: req.query.period || 'day',
        lastUpdate: new Date().toISOString(),
        organizationId: filters.organizationId || 'test-org',
        filtersApplied: filters,

        // Tiempos operativos (variar según filtros)
        timeInPark: 156.5 + (filters.vehicles.length * 10),
        timeOutOfPark: 43.2 + (filters.vehicles.length * 5),
        timeInParkWithRotary: filters.rotativo === 'on' ? 12.8 : (filters.rotativo === 'off' ? 0 : 12.8),
        timeInWorkshopWithRotary: 3.2,
        timeInEnclave5: filters.clave.includes('5') ? 8.5 : 0,
        timeInEnclave2: filters.clave.includes('2') ? 15.3 : 0,
        timeOutOfParkWithRotary: filters.rotativo === 'on' ? 28.7 : (filters.rotativo === 'off' ? 0 : 28.7),

        // Estados operativos
        vehiclesInPark: 12 + (filters.vehicles.length || 0),
        vehiclesOutOfPark: 8,
        vehiclesWithRotaryOn: filters.rotativo === 'on' ? 15 : (filters.rotativo === 'off' ? 0 : 15),
        vehiclesWithRotaryOff: filters.rotativo === 'off' ? 5 : (filters.rotativo === 'on' ? 0 : 5),
        vehiclesInWorkshop: 2,

        // Eventos e incidencias (filtrar por severidad)
        totalEvents: 47,
        criticalEvents: filters.severity.includes('G') ? 3 : 0,
        severeEvents: filters.severity.includes('M') ? 8 : 0,
        lightEvents: filters.severity.includes('L') ? 36 : 0,

        // Excesos y cumplimiento
        timeExcesses: 4,
        speedExcesses: 12,
        complianceRate: 94.2,

        // Métricas de estabilidad
        ltrScore: 8.7,
        ssfScore: 7.9,
        drsScore: 8.2,

        // Metadatos
        totalVehicles: 20,
        activeVehicles: 18,
        totalSessions: 25,

        // Información de filtros aplicados
        filtersInfo: {
            hasVehicleFilter: filters.vehicles.length > 0,
            hasDateFilter: !!(filters.startDate || filters.endDate),
            hasRotativoFilter: filters.rotativo !== 'all',
            hasClaveFilter: filters.clave.length < 4,
            hasSeverityFilter: filters.severity.length < 3,
            hasRoadTypeFilter: filters.roadType.length > 0
        }
    };

    res.json({
        success: true,
        data: baseData,
        message: 'Dashboard ejecutivo cargado exitosamente con filtros aplicados'
    });
});
*/

// Endpoint para obtener tipos de vía (filtro del dashboard)
// ✅ CORRECCIÓN 2026-01-05: Añadido authenticate y requireOrg por seguridad
router.get('/road-types', authenticate, requireOrg, (req, res) => {
    res.json({
        success: true,
        data: [
            { id: 'autopista', name: 'Autopista' },
            { id: 'urbana', name: 'Vía Urbana' },
            { id: 'rural', name: 'Vía Rural' },
            { id: 'tunel', name: 'Túnel' },
            { id: 'especial', name: 'Vía Especial' }
        ]
    });
});

// Rutas de KPIs (unificadas bajo /kpis)
router.use('/kpis', unifiedCacheMiddleware, kpiRoutes); // Executive dashboard, heatmap, speeding
router.use('/kpis', kpisOperationalRoutes); // KPIs operativos (summary, states, claves 0-5)
router.use('/kpis-calculation', unifiedCacheMiddleware, kpiCalculationRoutes);
router.use('/kpis-temp', kpisTempRoutes); // KPIs temporales (para resolver problema de importación)

// 🚀 Rutas de caché Redis (NUEVO - 3 nov 2025)
router.use('/cache', cacheRoutes);

// Rutas de claves operacionales (NUEVO - FASE 4)
router.use('/operational-keys', operationalKeysRoutes);

// CRUD mantenimiento: tasks y schedules (filtro por org)
router.use('/maintenance', maintenanceRoutes);

// Rutas del Módulo de Operaciones (Eventos Críticos, Alertas, Mantenimiento)
router.use('/operations', operationsRoutes);

// ❌ DESACTIVADO: Rutas del Módulo de Emergencias - Bomberos Madrid
// Estas rutas no se utilizan según las reglas del proyecto (Emergencias NO es módulo)
// router.use('/emergencies', emergencyDashboardRoutes);

// ❌ DESACTIVADO: Rutas de Alertas Inteligentes - Bomberos Madrid
// router.use('/intelligent-alerts', intelligentAlertsRoutes);

// ❌ DESACTIVADO: Rutas de Reportes de Emergencias - Bomberos Madrid
// router.use('/emergency-reports', emergencyReportsRoutes);

// Rutas de Análisis de Zonas de Riesgo - Bomberos Madrid
// router.use('/api/risk-zones', riskZoneAnalysisRoutes);

// Rutas de Tiempos de Respuesta - Bomberos Madrid
// router.use('/api/response-time', responseTimeRoutes);

// Rutas de Notificaciones Push - Bomberos Madrid ✅ ACTIVADAS
router.use('/push-notifications', pushNotificationsRoutes);

// M5-1: CRUD notificaciones (tabla Notification) + marcar leído; filtrado por usuario
router.use('/notifications', authenticate, requireOrg, notificacionesRoutes);

// Rutas de Escalamiento Automático de Alertas - Bomberos Madrid ✅ ACTIVADAS
router.use('/alert-escalation', alertEscalationRoutes);

// Rutas de Análisis de Eficiencia Operativa - Bomberos Madrid
// router.use('/api/operational-efficiency', operationalEfficiencyRoutes);

// Rutas de Reportes de Costos Operativos - Bomberos Madrid
// router.use('/api/operational-costs', operationalCostsRoutes);

// Rutas de API de Geofences - Bomberos Madrid
// router.use('/api/geofences', geofencesAPIRoutes);

// Rutas de exportación PDF
router.use('/pdf-export', pdfExportRoutes);

// Rutas de exportación Word (.docx)
router.use('/word-export', wordExportRoutes);
router.use('/formacion/reports', formacionReportsRoutes);

// Rutas de exportación CSV
router.use('/export', csvExportRoutes);

// Rutas de mapas estáticos
router.use('/map', mapRoutes);

// Rutas de generación de eventos
router.use('/generate-events', generateEventsRoutes);

// Rutas de parques de bomberos
router.use('/fire-stations', fireStationsRoutes);

// Rutas de eventos de estabilidad
router.use('/stability-events', stabilityEventsRoutes);

// Rutas de sistema de alertas
router.use('/alerts', alertsRoutes);
router.use('/alert-rules', alertRulesRoutes);

// Rutas de reportes
router.use('/reports', reportsRoutes);
router.use('/scheduled-reports', scheduledReportsRoutes);  // ✅ NUEVO: Reportes programados

// Rutas de tracking de procesamiento (con caché unificado)
router.use('/processing', unifiedCacheMiddleware, processingTrackingRoutes);

// Rutas de reportes de procesamiento
router.use('/processing-reports', processingReportsRoutes);

// ✅ NUEVO: Rutas de estadísticas y métricas de procesamiento
router.use('/processing-stats', processingStatsRoutes);

// Rutas de geocercas y reglas (con caché)
// ⚠️ IMPORT DINÁMICO: Usar import dinámico para evitar dependencia circular
// Se inicializa después de que el servidor esté listo
// Esperar un poco para que la inicialización asíncrona en server.ts termine
(async () => {
    try {
        // Esperar un poco para que la inicialización asíncrona en server.ts termine
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Importar dinámicamente para evitar dependencia circular
        const { getGeofenceServices } = await import('../config/geofenceServices');
        const geofenceServices = getGeofenceServices();
        if (geofenceServices && geofenceServices.geofenceRulesRouter && geofenceServices.realTimeGeofenceRouter) {
            router.use('/geofence-rules', unifiedCacheMiddleware, geofenceServices.geofenceRulesRouter);
            router.use('/real-time-geofence', unifiedCacheMiddleware, geofenceServices.realTimeGeofenceRouter);
            logger.info('✅ Rutas de geocercas activadas');
        } else {
            logger.warn('⚠️ Servicios de geocercas no completamente inicializados - rutas deshabilitadas');
        }
    } catch (error: any) {
        logger.warn('⚠️ Servicios de geocercas no disponibles:', error?.message || error);
    }
})().catch((error: any) => {
    logger.warn('⚠️ Error inicializando rutas de geocercas:', error?.message || error);
});

// ❌ DESACTIVADO: Logs de módulos de emergencias
// Estos logs generan ruido y no se utilizan según las reglas del proyecto
// (Emergencias NO es módulo, la info se refleja en KPIs)
// logger.info('🚒 Módulos de Emergencias activados:');
// logger.info('  ✅ Dashboard de Emergencias: /api/emergencies');
// logger.info('  ✅ Alertas Inteligentes: /api/intelligent-alerts');
// logger.info('  ✅ Reportes de Emergencias: /api/emergency-reports');
// logger.info('  ✅ Notificaciones Push: /api/push-notifications');
// logger.info('  ✅ Escalamiento de Alertas: /api/alert-escalation');
// logger.info('  ✅ Parques de Bomberos: /api/fire-stations');
// logger.info('  ✅ Eventos de Estabilidad: /api/stability-events');
// logger.info('  ✅ Sistema de Alertas: /api/alerts');
// logger.info('  ✅ KPIs Operativos: /api/v1/kpis');
// logger.info('  ✅ Ranking de Sesiones: /api/sessions/ranking');


/**
 * POST /api/clean-all-sessions
 * Endpoint para limpiar/eliminar todas las sesiones de una o varias organizaciones
 * Body opcional: { organizationIds?: string[] } - ADMIN puede enviar varios IDs
 * ⚠️ CUIDADO: Esta operación es destructiva y no se puede deshacer
 */
router.post('/clean-all-sessions', authenticate, async (req, res) => {
    try {
        // Verificar que el usuario es ADMIN o MANAGER
        if (req.user?.role !== 'ADMIN' && req.user?.role !== 'MANAGER') {
            logger.warn(`⚠️ Intento de limpieza de BD por usuario no autorizado: ${req.user?.id} (rol: ${req.user?.role})`);
            return res.status(403).json({
                success: false,
                error: 'Solo usuarios ADMIN o MANAGER pueden ejecutar esta acción'
            });
        }

        const body = req.body as { organizationIds?: string[] };
        let orgIds: string[];

        if (req.user?.role === 'ADMIN' && Array.isArray(body?.organizationIds) && body.organizationIds.length > 0) {
            // ADMIN con organizaciones seleccionadas explícitamente
            orgIds = body.organizationIds;
        } else {
            // MANAGER o ADMIN sin organizationIds: usar org del usuario
            const userOrgId = req.user?.organizationId ?? req.orgId;
            if (!userOrgId) {
                return res.status(400).json({
                    success: false,
                    error: 'Debe seleccionar al menos una organización o tener una organización asignada'
                });
            }
            orgIds = [userOrgId];
        }

        logger.warn(`⚠️ Iniciando limpieza de base de datos - OPERACIÓN DESTRUCTIVA`);
        logger.warn(`⚠️ Esta acción eliminará TODAS las sesiones de las organizaciones: ${orgIds.join(', ')}`);

        // Objeto para contar registros eliminados
        const deletedCounts = {
            sessions: 0,
            events: 0,
            segments: 0,
            gps: 0,
            can: 0,
            rotativo: 0,
            estabilidad: 0,
            geofenceEvents: 0,
            ingestionJobs: 0,
            operationalKeys: 0,
            dataQualityMetrics: 0
        };

        const orgWhere = { organizationId: { in: orgIds } } as const;
        const sessionWhere = { Session: { organizationId: { in: orgIds } } } as const;

        // ✅ Usar transacción para seguridad (todo o nada)
        // Timeout 10 min: limpieza con millones de registros (GPS, estabilidad, rotativo) puede tardar varios minutos
        await prisma.$transaction(async (tx) => {
            // ORDEN CORRECTO: Eliminar tablas dependientes primero, padres al final

            // 1. Eliminar segmentos operacionales (dependen de Session)
            logger.info(`🗑️ Eliminando segmentos operacionales para ${orgIds.length} org(s)...`);
            const seg = await tx.operationalStateSegment.deleteMany({ where: sessionWhere });
            deletedCounts.segments = seg.count;
            logger.info(`✅ Eliminados ${seg.count} segmentos operacionales`);

            // 2. Eliminar OperationalKeys (tabla vieja, por si acaso)
            try {
                logger.info(`🗑️ Eliminando OperationalKeys...`);
                const opKeys = await tx.operationalKey.deleteMany({ where: sessionWhere });
                deletedCounts.operationalKeys = opKeys.count;
                logger.info(`✅ Eliminados ${opKeys.count} OperationalKeys`);
            } catch (e) {
                logger.warn('No se pudieron eliminar OperationalKeys (tabla puede no existir)');
            }

            // 3. Eliminar eventos de estabilidad (dependen de Session)
            logger.info(`🗑️ Eliminando eventos de estabilidad...`);
            const evt = await tx.stability_events.deleteMany({ where: sessionWhere });
            deletedCounts.events = evt.count;
            logger.info(`✅ Eliminados ${evt.count} eventos de estabilidad`);

            // 3b. Eliminar GeofenceEvent (vinculados por organizationId, no por Session)
            logger.info(`🗑️ Eliminando eventos de geocercas...`);
            const gfe = await tx.geofenceEvent.deleteMany({ where: orgWhere });
            deletedCounts.geofenceEvents = gfe.count;
            logger.info(`✅ Eliminados ${gfe.count} eventos de geocercas`);

            // 3c. Eliminar IngestionJob (sessionIds[] quedarían huérfanos)
            try {
                const ij = await tx.ingestionJob.deleteMany({ where: orgWhere });
                deletedCounts.ingestionJobs = ij.count;
            } catch (e) {
                logger.warn('No se pudieron eliminar IngestionJob');
            }

            // 4. Eliminar mediciones GPS (dependen de Session)
            logger.info(`🗑️ Eliminando mediciones GPS...`);
            const gps = await tx.gpsMeasurement.deleteMany({ where: sessionWhere });
            deletedCounts.gps = gps.count;
            logger.info(`✅ Eliminadas ${gps.count} mediciones GPS`);

            // 5. Eliminar mediciones CAN (dependen de Session)
            logger.info(`🗑️ Eliminando mediciones CAN...`);
            const can = await tx.canMeasurement.deleteMany({ where: sessionWhere });
            deletedCounts.can = can.count;
            logger.info(`✅ Eliminadas ${can.count} mediciones CAN`);

            // 6. Eliminar mediciones Rotativo (dependen de Session)
            logger.info(`🗑️ Eliminando mediciones Rotativo...`);
            const rot = await tx.rotativoMeasurement.deleteMany({ where: sessionWhere });
            deletedCounts.rotativo = rot.count;
            logger.info(`✅ Eliminadas ${rot.count} mediciones Rotativo`);

            // 7. Eliminar mediciones de Estabilidad (dependen de Session)
            logger.info(`🗑️ Eliminando mediciones de Estabilidad...`);
            const stb = await tx.stabilityMeasurement.deleteMany({ where: sessionWhere });
            deletedCounts.estabilidad = stb.count;
            logger.info(`✅ Eliminadas ${stb.count} mediciones de Estabilidad`);

            // 8. Eliminar métricas de calidad (dependen de Session)
            try {
                logger.info(`🗑️ Eliminando métricas de calidad...`);
                const metrics = await tx.dataQualityMetrics.deleteMany({ where: sessionWhere });
                deletedCounts.dataQualityMetrics = metrics.count;
                logger.info(`✅ Eliminadas ${metrics.count} métricas de calidad`);
            } catch (e) {
                logger.warn('No se pudieron eliminar DataQualityMetrics (tabla puede no existir)');
            }

            // 9. Eliminar sesiones (tabla padre, al final)
            logger.info(`🗑️ Eliminando sesiones...`);
            const ses = await tx.session.deleteMany({ where: orgWhere });
            deletedCounts.sessions = ses.count;
            logger.info(`✅ Eliminadas ${ses.count} sesiones`);

            logger.warn(`✅ Limpieza completada exitosamente para ${orgIds.length} org(s):`, deletedCounts);
        }, {
            timeout: 600000, // 10 minutos - limpieza con millones de mediciones (GPS, estabilidad, rotativo) puede tardar varios minutos
            maxWait: 30000  // 30 segundos máximo de espera para iniciar la transacción
        });

        // Invalidar TODA la caché de KPIs de las organizaciones
        try {
            for (const oid of orgIds) {
                await kpiCacheService.invalidateAllByOrg(oid);
            }
            logger.info(`✅ Caché de KPIs invalidada para ${orgIds.length} org(s)`);
        } catch (cacheError) {
            logger.error('Error invalidando caché (no crítico):', cacheError);
        }

        logger.info('✅ Base de datos limpiada exitosamente');

        res.json({
            success: true,
            data: {
                message: 'Base de datos limpiada exitosamente',
                organizationIds: orgIds,
                deleted: deletedCounts
            }
        });

    } catch (error: any) {
        logger.error('❌ Error limpiando base de datos:', error);
        res.status(500).json({
            success: false,
            error: 'Error al limpiar base de datos',
            details: error.message
        });
    }
});

// System status routes
router.use('/system/maintenance-mode', maintenanceModeRoutes);
router.use('/system', systemStatusRoutes);

// Case Studies routes (Formación)
router.use('/case-studies', caseStudiesRoutes);
router.use('/conductor-exercises', conductorExercisesRoutes);
router.use('/evaluations', evaluationsRoutes);
router.use('/conductores', conductoresRoutes);

export default router;

