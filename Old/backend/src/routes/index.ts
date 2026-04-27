/**
 * 🚀 REGISTRO DE RUTAS PRINCIPAL
 * 
 * Consolida todas las rutas modulares del backend.
 * Cada módulo en /routes/modules/ es responsable de sus propias rutas.
 */

import { Router } from 'express';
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
// executiveDashboardRoutes removed — consolidated into modules/dashboard.routes.ts as /dashboard/executive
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
// diagnosticsRoutes removed — consolidated into modules/system.routes.ts as /system/diagnostics
import fireStationsRoutes from './fireStations';
import formacionReportsRoutes from './formacionReports';
import trainingRoutes from './training';
import generateEventsRoutes from './generateEvents';
import pdfExportRoutes from './pdfExport';
import pdfEngineRoutes from './pdfEngineRoutes';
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
// telemetryV2Routes removed — consolidated into modules/telemetry.routes.ts as /telemetry/v2
// NOTE: massUpload, upload-unified, uploads, admin, ai, analytics, automaticUpload,
// ingestion, observability, organizationProcessor, organizations, reports, sessionsUpload,
// trends are imported and mounted by mountReportingUploadAdminStack — do NOT import here.
import { userRoutes } from './users';
// KPI calculation + temp routes consolidated in modules/kpis.routes.ts
import maintenanceRoutes from './maintenance';
import processingReportsRoutes from './processing-reports';
import processingStatsRoutes from './processing-stats';
import processingTrackingRoutes from './processingTracking';
import adminForensicsRoutes from './adminForensics';
import adminForensicsManualRoutes from './adminForensicsManual';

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
router.use('/users', authenticate, requireOrg, userRoutes);
router.use('/settings', authenticate, requireOrg, settingsRoutes);

// ============================================================================
// RUTAS DE FORMACIÓN Y TRAINING
// ============================================================================
router.use('/training', trainingRoutes);

// ============================================================================
// RUTAS DE EVENTOS
// ============================================================================
router.use('/events', authenticate, requireOrg, eventsRoutes);
router.use('/eventos', authenticate, requireOrg, gestorDeEventosRouter);

// ============================================================================
// RUTAS DE VEHÍCULOS
// ============================================================================
router.use('/vehicles', authenticate, requireOrg, vehiclesRoutes);

// RUTAS DE ENTREGABLES (control diario/semanal)
// ============================================================================
import deliverablesRoutes from './deliverables';
router.use('/deliverables', authenticate, requireOrg, deliverablesRoutes);

// RUTAS DE LENS (umbrales de detección — versionado con audit trail)
// ============================================================================
import lensRoutes from './lens';
router.use('/lens', lensRoutes);

// ============================================================================
// RUTAS DE SESIONES Y TELEMETRÍA
// ============================================================================
router.use('/sessions', authenticate, requireOrg, sessionsRoutes);
router.use('/telemetry', authenticate, requireOrg, telemetryRoutes);
// /telemetry-v2 removed — use /telemetry/v2 (modules/telemetry.routes.ts)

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

// NOTE: /ingestion, /automatic-upload, /upload-unified, /mass-upload, /ai, /analytics,
// /trends, /admin, /debug, /observability, /sesion, /organization-processor, /organizations
// are mounted by mountReportingUploadAdminStack (below) — do NOT add them here again.

// ============================================================================
// RUTAS DE ADMIN FORENSICS (validador de sesiones raw vs procesado, ADMIN-only)
// ============================================================================
router.use('/admin/forensics/manual', authenticate, requireOrg, adminForensicsManualRoutes);
router.use('/admin/forensics', authenticate, requireOrg, adminForensicsRoutes);

// ============================================================================
// RUTAS DE STABILITY Y FILTROS
// ============================================================================
router.use('/stability', authenticate, requireOrg, stabilityRoutes);
router.use('/stability-filters', authenticate, requireOrg, stabilityFiltersRoutes);

// ============================================================================
// RUTAS DE ANÁLISIS
// ============================================================================
router.use('/speed', authenticate, requireOrg, speedAnalysisRoutes);
router.use('/hotspots', authenticate, requireOrg, hotspotsRoutes);
// /diagnostics removed — use /system/diagnostics (modules/system.routes.ts)
router.use('/park-kpi', authenticate, requireOrg, parkKPIRoutes);
router.use('/kpis', authenticate, requireOrg, kpisRoutes);

// ============================================================================
// RUTAS DE DASHBOARD Y REPORTING
// ============================================================================
router.use('/dashboard', authenticate, requireOrg, dashboardRoutes);
// /executive-dashboard removed — use /dashboard/executive (modules/dashboard.routes.ts)
router.use('/automated-reports', authenticate, requireOrg, automatedReportsRoutes);
router.use('/scheduled-reports', authenticate, requireOrg, scheduledReportsRoutes);
router.use('/processing', authenticate, requireOrg, processingRoutes);

// ============================================================================
// RUTAS DE DISPOSITIVOS
// ============================================================================
router.use('/devices', authenticate, requireOrg, devicesRoutes);

// ============================================================================
// RUTAS DE MANTENIMIENTO
// ============================================================================
router.use('/mantenimientos', authenticate, requireOrg, mantenimientosRouter);

// ============================================================================
// RUTAS DE OPERACIONES
// ============================================================================
router.use('/operations', authenticate, requireOrg, operationsRoutes);

// ============================================================================
// RUTAS DE GEOCODIFICACIÓN Y GEOFENCES
// ============================================================================
router.use('/geocoding', authenticate, requireOrg, geocodingRoutes);

// Geofence routes initialized below with NODE_ENV guard

// ============================================================================
// RUTAS DE CACHÉ
// ============================================================================
router.use('/cache', authenticate, requireOrg, cacheRoutes);

// ============================================================================
// RUTAS DE CLAVES OPERACIONALES
// ============================================================================
router.use('/operational-keys', authenticate, requireOrg, operationalKeysRoutes);

// ============================================================================
// RUTAS DE NOTIFICACIONES
// ============================================================================
router.use('/push-notifications', authenticate, requireOrg, pushNotificationsRoutes);
router.use('/notifications', authenticate, requireOrg, notificacionesRoutes);

// ============================================================================
// RUTAS DE ALERTAS
// ============================================================================
router.use('/alert-escalation', authenticate, requireOrg, alertEscalationRoutes);
router.use('/alerts', authenticate, requireOrg, alertsRoutes);
router.use('/alert-rules', authenticate, requireOrg, alertRulesRoutes);

// ============================================================================
// RUTAS DE FLEETMIND (RAG COPILOT)
// ============================================================================
router.use('/fleetmind', authenticate, requireOrg, fleetmindRoutes);

// ============================================================================
// RUTAS DE EXPORTACIÓN
// ============================================================================
router.use('/pdf-export', authenticate, requireOrg, pdfExportRoutes);
router.use('/v2/reports', pdfEngineRoutes);
router.use('/word-export', authenticate, requireOrg, wordExportRoutes);
router.use('/formacion/reports', authenticate, requireOrg, formacionReportsRoutes);
router.use('/export', authenticate, requireOrg, csvExportRoutes);

// ============================================================================
// RUTAS DE MAPAS
// ============================================================================
router.use('/map', authenticate, requireOrg, mapRoutes);

// ============================================================================
// RUTAS DE GENERACIÓN
// ============================================================================
router.use('/generate-events', authenticate, requireOrg, generateEventsRoutes);

// ============================================================================
// RUTAS DE PARQUES Y ESTACIONES
// ============================================================================
router.use('/fire-stations', authenticate, requireOrg, fireStationsRoutes);

// ============================================================================
// RUTAS DE EVENTOS DE ESTABILIDAD
// ============================================================================
router.use('/stability-events', authenticate, requireOrg, stabilityEventsRoutes);

// ============================================================================
// RUTAS DE FORMACIÓN
// ============================================================================
router.use('/case-studies', authenticate, requireOrg, caseStudiesRoutes);
router.use('/conductor-exercises', authenticate, requireOrg, conductorExercisesRoutes);
router.use('/evaluations', authenticate, requireOrg, evaluationsRoutes);
router.use('/conductores', authenticate, requireOrg, conductoresRoutes);

// ============================================================================
// RUTAS DE SISTEMA
// ============================================================================
router.use('/system', authenticate, requireOrg, systemRoutes);

// ============================================================================
// PIPELINE REPORTS (Auditoría de ingesta)
// ============================================================================
import pipelineReportRoutes from './modules/pipeline-report.routes';
router.use('/pipeline/report', authenticate, requireOrg, pipelineReportRoutes);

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

// KPI calculation and temp routes are mounted via /kpis module (kpis.routes.ts)
// Frontend uses /api/kpis/calculation/ and /api/kpis/temp/

// CRUD mantenimiento: tasks y schedules (filtro por org)
router.use('/maintenance', authenticate, requireOrg, maintenanceRoutes);

// NOTE: /reports is mounted by mountReportingUploadAdminStack — do NOT add here again.

// Rutas de tracking de procesamiento (con caché unificado) — sub-path to avoid collision with /processing module
router.use('/processing-tracking', authenticate, requireOrg, unifiedCacheMiddleware, processingTrackingRoutes);

// Rutas de reportes de procesamiento
router.use('/processing-reports', authenticate, requireOrg, processingReportsRoutes);

// Rutas de estadísticas y métricas de procesamiento
router.use('/processing-stats', authenticate, requireOrg, processingStatsRoutes);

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
                router.use('/geofence-rules', authenticate, requireOrg, unifiedCacheMiddleware, geofenceServices.geofenceRulesRouter);
                router.use('/real-time-geofence', authenticate, requireOrg, unifiedCacheMiddleware, geofenceServices.realTimeGeofenceRouter);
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
        const orgIds: string[] = [req.orgId ?? ''].filter(Boolean);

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
router.use('/command-center', authenticate, requireOrg, commandCenterRoutes);

export default router;
