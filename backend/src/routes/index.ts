import { Router } from 'express';
import { prisma } from '../config/prisma';
import { attachOrg } from '../middleware/attachOrg';
import { authenticate } from '../middleware/auth';
import {
    aiCacheMiddleware,
    dashboardCacheMiddleware,
    mapDataCacheMiddleware,
    processingCacheMiddleware
} from '../middleware/optimization';
import adminRoutes from './admin';
import aiRoutes from './ai';
// import alertEscalationRoutes from './alertEscalation';
import alertsRoutes from './alerts';
import authRoutes from './auth';
import dashboardRoutes from './dashboard';
import devicesRoutes from './devices';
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
// import intelligentAlertsRoutes from './intelligentAlerts';
import kpiCalculationRoutes from './kpiCalculation';
import kpiRoutes from './kpiRoutes';
// import advancedKPIRoutes from './advancedKPI';
import cacheRoutes from './cache';
import kpisOperationalRoutes from './kpis';
import kpisTempRoutes from './kpis-temp';
import mantenimientosRouter from './mantenimientos';
import observabilityRoutes from './observability';
import operationsRoutes from './operations';
// import operationalCostsRoutes from './operationalCosts';
// import operationalEfficiencyRoutes from './operationalEfficiency';
import organizationProcessorRoutes from './organizationProcessor';
import panelRoutes from './panel';
import parkKPIRoutes from './parkKPI';
import parksRoutes from './parks';
// import pushNotificationsRoutes from './pushNotifications';
import radarRoutes from './radar';
import reportsRoutes from './reports';
import simpleReportsRoutes from './simple-reports';
import speedAnalysisRoutes from './speedAnalysis';
import stabilityFiltersRoutes from './stabilityFilters';
// import responseTimeRoutes from './responseTime';
// import riskZoneAnalysisRoutes from './riskZoneAnalysis';
import { getGeofenceServices } from '../config/geofenceServices';
import csvExportRoutes from './csvExport';
import diagnosticsRoutes from './diagnostics';
import fireStationsRoutes from './fireStations';
import generateEventsRoutes from './generateEvents';
import pdfExportRoutes from './pdfExport';
import processingReportsRoutes from './processing-reports';
import processingStatsRoutes from './processing-stats';
import processingTrackingRoutes from './processingTracking';
import sessionsUploadRoutes from './sessionsUpload';
import stabilityRoutes from './stability';
import stabilityEventsRoutes from './stabilityEvents';

// Rutas de módulos de emergencia - Bomberos Madrid
import { TelemetryV2Controller } from '../controllers/TelemetryV2Controller';
import { DailyMissionAnalyzer } from '../services/DailyMissionAnalyzer';
import { haversineDistance } from '../services/parsers/gpsUtils';
import { logger } from '../utils/logger';
import alertEscalationRoutes from './alertEscalation';
import emergencyDashboardRoutes from './emergencyDashboard';
import emergencyReportsRoutes from './emergencyReports';
import intelligentAlertsRoutes from './intelligentAlerts';
import operationalKeysRoutes from './operationalKeys';
import pushNotificationsRoutes from './pushNotifications';
import telemetryRoutes from './telemetry';
import telemetryV2Routes from './telemetry-v2';
import uploadRoutes from './upload';
import uploadUnifiedRoutes from './upload-unified';
import uploadsRoutes from './uploads';
import vehicleRoutes from './vehicles';
import zonesRoutes from './zones';

const router = Router();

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

// Rutas de autenticación
router.use('/auth', authRoutes);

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

// Rutas de vehículos y telemetría
router.use('/vehicles', vehicleRoutes);
// router.use('/api/vehicles', vehicleRoutes); // Duplicado - ya está en línea 58
router.use('/telemetry', telemetryRoutes);
router.use('/telemetry-v2', telemetryV2Routes);

// Alias directo para /api/sessions -> /api/telemetry-v2/sessions
const telemetryV2Controller = new TelemetryV2Controller();
router.get('/sessions', authenticate, attachOrg, telemetryV2Controller.getSessions);
router.get('/sessions/ranking', authenticate, attachOrg, async (req, res) => {
    try {
        const orgId = (req as any).user?.organizationId || (req as any).orgId || req.query.organizationId as string;
        const limit = parseInt(req.query.limit as string) || 10;
        const metric = (req.query.metric as string) || 'events'; // events, distance, duration, speed
        const vehicleIds = req.query.vehicleIds ? (req.query.vehicleIds as string).split(',') : undefined;
        const startDate = req.query.startDate as string;
        const endDate = req.query.endDate as string;

        logger.info('Obteniendo ranking de sesiones', {
            organizationId: orgId,
            metric,
            limit,
            user: (req as any).user,
            orgIdFromReq: (req as any).orgId
        });

        if (!orgId) {
            logger.error('No se pudo obtener organizationId');
            return res.status(400).json({ success: false, error: 'Organization ID requerido' });
        }

        // Construir filtros
        const whereClause: any = {
            organizationId: orgId
        };

        logger.info('Filtros construidos:', whereClause);

        // Filtro de vehículos
        if (vehicleIds && vehicleIds.length > 0) {
            whereClause.vehicleId = { in: vehicleIds };
        }

        // Filtro de fechas
        if (startDate || endDate) {
            whereClause.startTime = {};
            if (startDate) whereClause.startTime.gte = new Date(startDate);
            if (endDate) whereClause.startTime.lte = new Date(endDate);
        }

        // Obtener sesiones con conteo de eventos
        const sessions = await prisma.session.findMany({
            where: whereClause,
            include: {
                Vehicle: {  // ✅ Mayúscula
                    select: { name: true }
                }
            },
            orderBy: { startTime: 'desc' },
            take: 1000 // Limitar para rendimiento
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

        // Cargar todos los eventos de todas las sesiones en una sola query
        const allEvents = await prisma.stability_events.findMany({
            where: { session_id: { in: sessionIds } },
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

        // Obtener detalles de eventos para el top ranking
        const topSessions = sortedSessions.slice(0, limit);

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

router.get('/sessions/daily-report', authenticate, attachOrg, async (req, res) => {
    try {
        const { vehicleId, date } = req.query;
        const orgId = (req as any).orgId;

        if (!vehicleId || typeof vehicleId !== 'string') {
            return res.status(400).json({ success: false, error: 'vehicleId requerido' });
        }

        if (!date || typeof date !== 'string') {
            return res.status(400).json({ success: false, error: 'date requerido (ISO)' });
        }

        const parsedDate = new Date(date);
        if (isNaN(parsedDate.getTime())) {
            return res.status(400).json({ success: false, error: 'date inválido' });
        }

        logger.info('Generando reporte diario de misiones', {
            vehicleId,
            date,
            organizationId: orgId,
        });

        // Optimización: desactivar geocodificación para mejorar velocidad
        // La geocodificación puede ser muy lenta con muchas sesiones
        const analyzer = new DailyMissionAnalyzer({
            skipGeocoding: true, // Desactivar geocodificación para mejorar velocidad
        });

        const missions = await analyzer.analyzeDay(vehicleId, parsedDate, orgId);

        res.json({ success: true, data: { missions } });
    } catch (error) {
        logger.error('Error generando reporte diario', { error });
        res.status(500).json({ success: false, error: 'Error generando reporte diario' });
    }
});
router.get('/sessions/:id', authenticate, attachOrg, telemetryV2Controller.getSession);
router.get('/sessions/:id/points', authenticate, attachOrg, telemetryV2Controller.getSessionPoints);

// Endpoint completo de sesión con ruta, eventos y estadísticas (compatible con backup)
router.get('/session-route/:id', authenticate, attachOrg, async (req, res) => {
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

        // Obtener puntos GPS
        const gpsPoints = await prisma.gpsMeasurement.findMany({
            where: { sessionId: id },
            orderBy: { timestamp: 'asc' }
        });

        // Obtener eventos de estabilidad usando SQL directo
        const stabilityEvents = await prisma.$queryRaw<any[]>`
            SELECT id, session_id, timestamp, lat, lon, type, severity, speed, "rotativoState", details, "keyType", "interpolatedGPS"
            FROM stability_events
            WHERE session_id = ${id}
            ORDER BY timestamp ASC
        `.catch(() => []) as any[];

        logger.info(`🔍 Encontrados ${stabilityEvents.length} eventos de estabilidad para sesión ${id}`);
        logger.info(`🔍 Encontrados ${gpsPoints.length} puntos GPS para sesión ${id}`);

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

        // Formatear respuesta completa
        const routeData = {
            route: filteredRoutePoints.map((p: any) => ({
                lat: p.latitude,
                lng: p.longitude,
                speed: p.speed || 0,
                timestamp: p.timestamp
            })),
            events: stabilityEvents.map((e: any) => {
                // Determinar severidad según tipo
                let severity = 'medium';
                if (e.type === 'rollover_imminent' || e.type === 'rollover_risk') {
                    severity = 'critical';
                } else if (e.type === 'dangerous_drift') {
                    severity = 'critical';
                } else if (e.type === 'abrupt_maneuver') {
                    severity = 'high';
                }

                return {
                    id: e.id,
                    lat: e.lat || 0,
                    lng: e.lon || 0,
                    type: e.type || 'unknown',
                    severity: severity,
                    timestamp: e.timestamp,
                    speed: e.speed || 0,
                    rotativoState: e.rotativoState || 0,
                    // Detalles del evento desde el JSON
                    ...e.details,
                    // Para compatibilidad con frontend (mapeo de nombres nuevos a antiguos)
                    isLTRCritical: e.details?.isRiesgoVuelco || false,
                    isDRSHigh: e.details?.isDerivaPeligrosa || false,
                    isLateralGForceHigh: e.details?.isManobraBrusca || false,
                    ax: e.details?.ax,
                    ay: e.details?.ay,
                    az: e.details?.az,
                    gx: e.details?.gx,
                    gy: e.details?.gy,
                    gz: e.details?.gz,
                    roll: e.details?.roll,
                    si: e.details?.si,
                    gpsTimeDiff: e.details?.gpsTimeDiff
                };
            }),
            session: {
                vehicleName: session.Vehicle?.name || 'Vehículo',  // ✅ Mayúscula
                startTime: session.startTime,
                endTime: session.endTime
            },
            stats: {
                validRoutePoints: filteredRoutePoints.length,
                validEvents: stabilityEvents.length,
                totalGpsPoints: gpsPoints.length,
                cleanedGpsPoints: cleanedGpsPoints.length,
                totalEvents: stabilityEvents.length,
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
router.use('/simple-reports', simpleReportsRoutes);
router.use('/uploads', uploadsRoutes);
router.use('/upload', uploadRoutes);
router.use('/upload-unified', uploadUnifiedRoutes); // NUEVO: Sistema unificado de subida
router.use('/ai', aiCacheMiddleware, aiRoutes);
router.use('/admin', adminRoutes);
router.use('/observability', observabilityRoutes);
router.use('/sesion', sessionsUploadRoutes);
router.use('/organization-processor', organizationProcessorRoutes);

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

// Rutas de geocodificación
router.use('/geocoding', geocodingRoutes);

// Rutas de KPIs de parque
router.use('/park-kpi', parkKPIRoutes);

// Rutas de KPIs avanzados
// router.use('/advanced-kpi', advancedKPIRoutes);

// Rutas del dashboard ejecutivo con filtros globales (con caché)
router.get('/executive-dashboard', dashboardCacheMiddleware, (req, res) => {
    logger.info('🎯 Ejecutando endpoint executive-dashboard desde index');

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
        organizationId: req.query.organizationId as string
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

// Endpoint para obtener tipos de vía (filtro del dashboard)
router.get('/road-types', (req, res) => {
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

// Rutas de KPIs (con caché)
router.use('/kpi', dashboardCacheMiddleware, kpiRoutes);
router.use('/kpi-calculation', dashboardCacheMiddleware, kpiCalculationRoutes);
router.use('/kpis', kpisOperationalRoutes); // KPIs operativos (claves 0-5)
router.use('/kpis-temp', kpisTempRoutes); // KPIs temporales (para resolver problema de importación)

// 🚀 Rutas de caché Redis (NUEVO - 3 nov 2025)
router.use('/cache', cacheRoutes);

// Rutas de claves operacionales (NUEVO - FASE 4)
router.use('/operational-keys', operationalKeysRoutes);

// Rutas del Módulo de Operaciones (Eventos Críticos, Alertas, Mantenimiento)
router.use('/operations', operationsRoutes);

// Rutas del Módulo de Emergencias - Bomberos Madrid ✅ ACTIVADAS
router.use('/emergencies', emergencyDashboardRoutes);

// Rutas de Alertas Inteligentes - Bomberos Madrid ✅ ACTIVADAS
router.use('/intelligent-alerts', intelligentAlertsRoutes);

// Rutas de Reportes de Emergencias - Bomberos Madrid ✅ ACTIVADAS
router.use('/emergency-reports', emergencyReportsRoutes);

// Rutas de Análisis de Zonas de Riesgo - Bomberos Madrid
// router.use('/api/risk-zones', riskZoneAnalysisRoutes);

// Rutas de Tiempos de Respuesta - Bomberos Madrid
// router.use('/api/response-time', responseTimeRoutes);

// Rutas de Notificaciones Push - Bomberos Madrid ✅ ACTIVADAS
router.use('/push-notifications', pushNotificationsRoutes);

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

// Rutas de exportación CSV
router.use('/export', csvExportRoutes);

// Rutas de generación de eventos
router.use('/generate-events', generateEventsRoutes);

// Rutas de parques de bomberos
router.use('/fire-stations', fireStationsRoutes);

// Rutas de eventos de estabilidad
router.use('/stability-events', stabilityEventsRoutes);

// Rutas de sistema de alertas
router.use('/alerts', alertsRoutes);

// Rutas de reportes
router.use('/reports', reportsRoutes);
router.use('/scheduled-reports', scheduledReportsRoutes);  // ✅ NUEVO: Reportes programados

// Rutas de tracking de procesamiento (con caché)
router.use('/processing', processingCacheMiddleware, processingTrackingRoutes);

// Rutas de reportes de procesamiento
router.use('/processing-reports', processingReportsRoutes);

// ✅ NUEVO: Rutas de estadísticas y métricas de procesamiento
router.use('/processing-stats', processingStatsRoutes);

// Rutas de geocercas y reglas (con caché)
try {
    const { geofenceRulesRouter, realTimeGeofenceRouter } = getGeofenceServices();
    router.use('/geofence-rules', mapDataCacheMiddleware, geofenceRulesRouter);
    router.use('/real-time-geofence', mapDataCacheMiddleware, realTimeGeofenceRouter);
    logger.info('✅ Rutas de geocercas activadas');
} catch (error) {
    logger.warn('⚠️ Servicios de geocercas no disponibles:', error);
}

// Confirmación de rutas activadas
logger.info('🚒 Módulos de Emergencias activados:');
logger.info('  ✅ Dashboard de Emergencias: /api/emergencies');
logger.info('  ✅ Alertas Inteligentes: /api/intelligent-alerts');
logger.info('  ✅ Reportes de Emergencias: /api/emergency-reports');
logger.info('  ✅ Notificaciones Push: /api/push-notifications');
logger.info('  ✅ Escalamiento de Alertas: /api/alert-escalation');
logger.info('  ✅ Parques de Bomberos: /api/fire-stations');
logger.info('  ✅ Eventos de Estabilidad: /api/stability-events');
logger.info('  ✅ Sistema de Alertas: /api/alerts');
logger.info('  ✅ KPIs Operativos: /api/v1/kpis');
logger.info('  ✅ Ranking de Sesiones: /api/sessions/ranking');


/**
 * POST /api/clean-all-sessions
 * Endpoint para limpiar/eliminar todas las sesiones de UNA organización
 * ⚠️ CUIDADO: Esta operación es destructiva y no se puede deshacer
 * ✅ CORREGIDO: Ahora solo elimina datos de la organización del usuario autenticado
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

        const orgId = req.user.organizationId;

        logger.warn(`⚠️ Iniciando limpieza de base de datos - OPERACIÓN DESTRUCTIVA`);
        logger.warn(`⚠️ Esta acción eliminará TODAS las sesiones de la organización ${orgId}`);

        // Objeto para contar registros eliminados
        const deletedCounts = {
            sessions: 0,
            events: 0,
            segments: 0,
            gps: 0,
            can: 0,
            rotativo: 0,
            estabilidad: 0,
            operationalKeys: 0,
            dataQualityMetrics: 0
        };

        // ✅ Usar transacción para seguridad (todo o nada)
        await prisma.$transaction(async (tx) => {
            // ORDEN CORRECTO: Eliminar tablas dependientes primero, padres al final

            // 1. Eliminar segmentos operacionales (dependen de Session)
            const seg = await tx.operational_state_segments.deleteMany({
                where: { Session: { organizationId: orgId } }
            });
            deletedCounts.segments = seg.count;

            // 2. Eliminar OperationalKeys (tabla vieja, por si acaso)
            try {
                const opKeys = await tx.operationalKey.deleteMany({
                    where: { Session: { organizationId: orgId } }
                });
                deletedCounts.operationalKeys = opKeys.count;
            } catch (e) {
                logger.warn('No se pudieron eliminar OperationalKeys (tabla puede no existir)');
            }

            // 3. Eliminar eventos de estabilidad (dependen de Session)
            const evt = await tx.stability_events.deleteMany({
                where: { Session: { organizationId: orgId } }
            });
            deletedCounts.events = evt.count;

            // 4. Eliminar mediciones GPS (dependen de Session)
            const gps = await tx.gpsMeasurement.deleteMany({
                where: { Session: { organizationId: orgId } }
            });
            deletedCounts.gps = gps.count;

            // 5. Eliminar mediciones CAN (dependen de Session)
            const can = await tx.canMeasurement.deleteMany({
                where: { Session: { organizationId: orgId } }
            });
            deletedCounts.can = can.count;

            // 6. Eliminar mediciones Rotativo (dependen de Session)
            const rot = await tx.rotativoMeasurement.deleteMany({
                where: { Session: { organizationId: orgId } }
            });
            deletedCounts.rotativo = rot.count;

            // 7. Eliminar mediciones de Estabilidad (dependen de Session)
            const stb = await tx.stabilityMeasurement.deleteMany({
                where: { Session: { organizationId: orgId } }
            });
            deletedCounts.estabilidad = stb.count;

            // 8. Eliminar métricas de calidad (dependen de Session)
            try {
                const metrics = await tx.dataQualityMetrics.deleteMany({
                    where: { Session: { organizationId: orgId } }
                });
                deletedCounts.dataQualityMetrics = metrics.count;
            } catch (e) {
                logger.warn('No se pudieron eliminar DataQualityMetrics (tabla puede no existir)');
            }

            // 9. Eliminar sesiones (tabla padre, al final)
            const ses = await tx.session.deleteMany({
                where: { organizationId: orgId }
            });
            deletedCounts.sessions = ses.count;

            logger.warn(`✅ Limpieza completada exitosamente para org ${orgId}:`, deletedCounts);
        });

        // Invalidar TODA la caché de KPIs de la organización
        try {
            await kpiCacheService.invalidateAllByOrg(orgId);
            logger.info('✅ Caché de KPIs invalidada');
        } catch (cacheError) {
            logger.error('Error invalidando caché (no crítico):', cacheError);
        }

        logger.info('✅ Base de datos limpiada exitosamente');

        res.json({
            success: true,
            data: {
                message: 'Base de datos limpiada exitosamente',
                organizationId: orgId,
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
router.use('/system', systemStatusRoutes);

export default router;
