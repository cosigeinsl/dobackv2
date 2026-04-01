/**
 * 🚀 REGISTRO DE RUTAS PRINCIPAL
 * 
 * Consolida todas las rutas modulares del backend.
 * Cada módulo en /routes/modules/ es responsable de sus propias rutas.
 */

import { Router } from 'express';
import { config } from '../config/env';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { requireRole } from '../middleware/authorization';
import { UserRole } from '../types/domain';
import { unifiedCacheMiddleware } from '../middleware/optimization';
import { mountReportingUploadAdminStack } from './registry/mountReportingUploadAdminStack';
import { logger } from '../utils/logger';

// ============================================================================
// MÓDULOS CONSOLIDADOS
// ============================================================================
import authRoutes from './modules/auth.routes';
import dashboardRoutes from './modules/dashboard.routes';
import eventsRoutes from './modules/events.routes';
import kpisRoutes from './modules/kpis.routes';
import operationsRoutes from './modules/operations.routes';
import processingRoutes from './modules/processing.routes';
import sessionsRoutes from './modules/sessions.routes';
import systemRoutes from './modules/system.routes';
import telemetryRoutes from './modules/telemetry.routes';
import vehiclesRoutes from './modules/vehicles.routes';

// ============================================================================
// RUTAS INDIVIDUALES (no consolidadas)
// ============================================================================
import automatedReportsRoutes from './automatedReports';
import alertRulesRoutes from './alert-rules';
import alertsRoutes from './alerts';
import devicesRoutes from './devices';
import executiveDashboardRoutes from './executiveDashboard';
import scheduledReportsRoutes from './scheduledReports';
import geocodingRoutes from './geocoding';
import gestorDeEventosRouter from './gestorDeEventos';
import hotspotsRoutes from './hotspots';
import cacheRoutes from './cache';
import mantenimientosRouter from './mantenimientos';
import parkKPIRoutes from './parkKPI';
import settingsRoutes from './settings';
import speedAnalysisRoutes from './speedAnalysis';
import stabilityFiltersRoutes from './stabilityFilters';
import csvExportRoutes from './csvExport';
import diagnosticsRoutes from './diagnostics';
import fireStationsRoutes from './fireStations';
import formacionReportsRoutes from './formacionReports';
import trainingRoutes from './training';
import generateEventsRoutes from './generateEvents';
import pdfExportRoutes from './pdfExport';
import stabilityRoutes from './stability';
import stabilityEventsRoutes from './stabilityEvents';
import wordExportRoutes from './wordExport';
import alertEscalationRoutes from './alertEscalation';
import fleetmindRoutes from './fleetmind.routes';
import caseStudiesRoutes from './caseStudies';
import commandCenterRoutes from './commandCenter';
import evaluationsRoutes from './evaluations';
import mapRoutes from './mapRoutes';
import notificacionesRoutes from './notificaciones';
import operationalKeysRoutes from './operationalKeys';
import pushNotificationsRoutes from './pushNotifications';
import conductorExercisesRoutes from './conductorExercises';
import conductoresRoutes from './conductores';
import telemetryV2Routes from './telemetry-v2';
import massUploadRoutes from './massUpload';
import uploadUnifiedRoutes from './upload-unified';
import uploadsRoutes from './uploads';
import { userRoutes } from './users';
import adminRoutes from './admin';
import aiRoutes from './ai';
import analyticsRoutes from './analytics';
import automaticUploadRoutes from './automaticUpload';
import ingestionRoutes from './ingestion';
import kpiCalculationRoutes from './kpiCalculation';
import kpiRoutes from './kpiRoutes';
import kpisOperationalRoutes from './kpis';
import kpisTempRoutes from './kpis-temp';
import maintenanceRoutes from './maintenance';
import observabilityRoutes from './observability';
import organizationProcessorRoutes from './organizationProcessor';
import { organizationRoutes } from './organizations';
import processingReportsRoutes from './processing-reports';
import processingStatsRoutes from './processing-stats';
import processingTrackingRoutes from './processingTracking';
import reportsRoutes from './reports';
import sessionsUploadRoutes from './sessionsUpload';
import trendsRoutes from './trends';

// ============================================================================
// DEBUG ROUTES (opcional)
// ============================================================================
import { Router as ExpressRouter } from 'express';

let debugRoutes: ExpressRouter | null = null;
try {
    const debugModule = require('./debug');
    debugRoutes = debugModule.default || debugModule;
} catch {
    debugRoutes = null;
}

const router = Router();

// ============================================================================
// RUTAS DE AUTENTICACIÓN Y USUARIOS
// ============================================================================
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/settings', settingsRoutes);

// ============================================================================
// RUTAS DE FORMACIÓN Y TRAINING
// ============================================================================
router.use('/training', trainingRoutes);

// ============================================================================
// RUTAS DE EVENTOS
// ============================================================================
router.use('/events', eventsRoutes);
router.use('/eventos', gestorDeEventosRouter);

// ============================================================================
// RUTAS DE VEHÍCULOS
// ============================================================================
router.use('/vehicles', vehiclesRoutes);

// ============================================================================
// RUTAS DE SESIONES Y TELEMETRÍA
// ============================================================================
router.use('/sessions', sessionsRoutes);
router.use('/telemetry', telemetryRoutes);
router.use('/telemetry-v2', telemetryV2Routes);

// Alias para /session-route (frontend legacy)
router.get('/session-route/:id', authenticate, requireOrg, async (req, res) => {
    try {
        const { id } = req.params;
        const orgId = req.orgId;
        const session = await import('../lib/prisma').then(p => p.prisma.session.findFirst({
            where: { id, organizationId: orgId },
            include: { Vehicle: true }
        }));
        if (!session) return res.status(404).json({ success: false, error: 'Sesión no encontrada' });
        res.redirect(`/api/sessions/route/${id}`);
    } catch (error) {
        res.status(500).json({ success: false, error: 'Error redireccionando' });
    }
});

// POST /api/ingestion/delete-vehicle-all-data está en ingestion.ts (authenticate + requireOrg)
router.use('/ingestion', ingestionRoutes); // Ruta de ingesta automática
router.use('/automatic-upload', automaticUploadRoutes); // Ruta de subida automática
router.use('/upload-unified', uploadUnifiedRoutes); // NUEVO: Sistema unificado de subida
router.use('/mass-upload', massUploadRoutes); // MassUpload / UploadData / SubidaManual (UnifiedFileProcessorV2)
router.use('/ai', unifiedCacheMiddleware, aiRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/trends', trendsRoutes);
router.use('/admin', adminRoutes);
// Ruta de debug (solo si el módulo está disponible Y habilitado por config)
if (debugRoutes && config.app.debugApi) {
    router.use('/debug', debugRoutes); // DEBUG: Análisis de ingestión diaria
}
router.use('/observability', observabilityRoutes);
router.use('/sesion', sessionsUploadRoutes);
router.use('/organization-processor', organizationProcessorRoutes);
router.use('/organizations', organizationRoutes);

// ============================================================================
// RUTAS DE STABILITY Y FILTROS
// ============================================================================
router.use('/stability', stabilityRoutes);
router.use('/stability-filters', stabilityFiltersRoutes);

// ============================================================================
// RUTAS DE ANÁLISIS
// ============================================================================
router.use('/speed', speedAnalysisRoutes);
router.use('/hotspots', hotspotsRoutes);
router.use('/diagnostics', diagnosticsRoutes);
router.use('/park-kpi', parkKPIRoutes);
router.use('/kpis', kpisRoutes);

// ============================================================================
// RUTAS DE DASHBOARD Y REPORTING
// ============================================================================
router.use('/dashboard', dashboardRoutes);
router.use('/executive-dashboard', executiveDashboardRoutes);
router.use('/automated-reports', automatedReportsRoutes);
router.use('/scheduled-reports', scheduledReportsRoutes);
router.use('/processing', processingRoutes);

// ============================================================================
// RUTAS DE DISPOSITIVOS
// ============================================================================
router.use('/devices', devicesRoutes);

// ============================================================================
// RUTAS DE MANTENIMIENTO
// ============================================================================
router.use('/mantenimientos', mantenimientosRouter);

// ============================================================================
// RUTAS DE OPERACIONES
// ============================================================================
router.use('/operations', operationsRoutes);

// ============================================================================
// RUTAS DE GEOCODIFICACIÓN Y GEOFENCES
// ============================================================================
router.use('/geocoding', geocodingRoutes);

// Geofence routes initialized below with NODE_ENV guard

// ============================================================================
// RUTAS DE CACHÉ
// ============================================================================
router.use('/cache', cacheRoutes);

// ============================================================================
// RUTAS DE CLAVES OPERACIONALES
// ============================================================================
router.use('/operational-keys', operationalKeysRoutes);

// ============================================================================
// RUTAS DE NOTIFICACIONES
// ============================================================================
router.use('/push-notifications', pushNotificationsRoutes);
router.use('/notifications', authenticate, requireOrg, notificacionesRoutes);

// ============================================================================
// RUTAS DE ALERTAS
// ============================================================================
router.use('/alert-escalation', alertEscalationRoutes);
router.use('/alerts', alertsRoutes);
router.use('/alert-rules', alertRulesRoutes);

// ============================================================================
// RUTAS DE FLEETMIND (RAG COPILOT)
// ============================================================================
router.use('/fleetmind', fleetmindRoutes);

// ============================================================================
// RUTAS DE EXPORTACIÓN
// ============================================================================
router.use('/pdf-export', pdfExportRoutes);
router.use('/word-export', wordExportRoutes);
router.use('/formacion/reports', formacionReportsRoutes);
router.use('/export', csvExportRoutes);

// ============================================================================
// RUTAS DE MAPAS
// ============================================================================
router.use('/map', mapRoutes);

// ============================================================================
// RUTAS DE GENERACIÓN
// ============================================================================
router.use('/generate-events', generateEventsRoutes);

// ============================================================================
// RUTAS DE PARQUES Y ESTACIONES
// ============================================================================
router.use('/fire-stations', fireStationsRoutes);

// ============================================================================
// RUTAS DE EVENTOS DE ESTABILIDAD
// ============================================================================
router.use('/stability-events', stabilityEventsRoutes);

// ============================================================================
// RUTAS DE FORMACIÓN
// ============================================================================
router.use('/case-studies', caseStudiesRoutes);
router.use('/conductor-exercises', conductorExercisesRoutes);
router.use('/evaluations', evaluationsRoutes);
router.use('/conductores', conductoresRoutes);

// ============================================================================
// RUTAS DE SISTEMA
// ============================================================================
router.use('/system', systemRoutes);

// ============================================================================
// REPORTING UPLOAD ADMIN STACK
// ============================================================================
mountReportingUploadAdminStack(router, { debugRoutes });

// ============================================================================
// ENDPOINTS ADICIONALES (sin duplicados)
// ============================================================================

// Tipos de vía para filtros del dashboard
router.get('/road-types', authenticate, requireOrg, (_req, res) => {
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

// Rutas de KPIs adicionales (cálculos y temporales)
router.use('/kpis-calculation', unifiedCacheMiddleware, kpiCalculationRoutes);
router.use('/kpis-temp', kpisTempRoutes); // KPIs temporales (para resolver problema de importación)

// CRUD mantenimiento: tasks y schedules (filtro por org)
router.use('/maintenance', maintenanceRoutes);

// Rutas de reportes
router.use('/reports', reportsRoutes);

// Rutas de tracking de procesamiento (con caché unificado) — sub-path to avoid collision with /processing module
router.use('/processing-tracking', unifiedCacheMiddleware, processingTrackingRoutes);

// Rutas de reportes de procesamiento
router.use('/processing-reports', processingReportsRoutes);

// Rutas de estadísticas y métricas de procesamiento
router.use('/processing-stats', processingStatsRoutes);

// Rutas de geocercas y reglas (con caché)
// ⚠️ IMPORT DINÁMICO: Usar import dinámico para evitar dependencia circular
// Se inicializa después de que el servidor esté listo
// En tests se omite: evita "import after teardown" y open handles
if (process.env.NODE_ENV !== 'test') {
    (async () => {
        try {
            await new Promise(resolve => setTimeout(resolve, 2000));
            const { getGeofenceServices } = await import('../config/geofenceServices');
            const geofenceServices = getGeofenceServices();
            if (geofenceServices && geofenceServices.geofenceRulesRouter && geofenceServices.realTimeGeofenceRouter) {
                router.use('/geofence-rules', unifiedCacheMiddleware, geofenceServices.geofenceRulesRouter);
                router.use('/real-time-geofence', unifiedCacheMiddleware, geofenceServices.realTimeGeofenceRouter);
                logger.info('✅ Rutas de geocercas activadas');
            } else {
                logger.warn('⚠️ Servicios de geocercas no completamente inicializados - rutas deshabilitadas');
            }
        } catch (error: unknown) {
            logger.warn('⚠️ Servicios de geocercas no disponibles:', (error as Error)?.message || error);
        }
    })().catch((error: unknown) => {
        logger.warn('⚠️ Error inicializando rutas de geocercas:', (error as Error)?.message || error);
    });
}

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
router.post('/clean-all-sessions', authenticate, requireOrg, requireRole([UserRole.ADMIN, UserRole.MANAGER]), async (req, res) => {
    try {

        const { kpiCacheService } = await import('../services/KPICacheService');

        // Usar req.orgId asignado por requireOrg middleware (multi-tenant correcto)
        const orgIds: string[] = [req.orgId];

        logger.warn(`Iniciando limpieza de BD para orgs: ${orgIds.join(', ')}`);

        const { deleteSessionsByOrganizations } = await import('../services/SessionDeleteService');
        const deletedCounts = await deleteSessionsByOrganizations({
            organizationIds: orgIds,
            actorUserId: req.user?.id,
            reason: 'Limpieza desde UI clean-all-sessions',
            source: 'clean-all-sessions'
        });

        for (const oid of orgIds) {
            await kpiCacheService.invalidateAllByOrg(oid);
        }

        res.json({ success: true, data: { message: 'Base de datos limpiada exitosamente', organizationIds: orgIds, deleted: deletedCounts } });
    } catch (error: unknown) {
        logger.error('Error limpiando base de datos:', error);
        res.status(500).json({ success: false, error: 'Error al limpiar base de datos', details: error instanceof Error ? error.message : 'Error desconocido' });
    }
});

// ============================================================================
// COMMAND CENTER (LIVE OPS)
// ============================================================================
router.use('/command-center', commandCenterRoutes);

export default router;
