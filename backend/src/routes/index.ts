/**
 * 🚀 REGISTRO DE RUTAS PRINCIPAL
 * 
 * Consolida todas las rutas modulares del backend.
 * Cada módulo en /routes/modules/ es responsable de sus propias rutas.
 */

import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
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
import caseStudiesRoutes from './caseStudies';
import evaluationsRoutes from './evaluations';
import mapRoutes from './mapRoutes';
import notificacionesRoutes from './notificaciones';
import operationalKeysRoutes from './operationalKeys';
import pushNotificationsRoutes from './pushNotifications';
import conductorExercisesRoutes from './conductorExercises';
import conductoresRoutes from './conductores';
import telemetryV2Routes from './telemetry-v2';
import { userRoutes } from './users';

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
// RUTAS DE SESIONES Y TELEMETRÍA
// ============================================================================
router.use('/sessions', sessionsRoutes);
router.use('/telemetry', telemetryRoutes);
router.use('/telemetry-v2', telemetryV2Routes);

// Alias para /session-route (frontend legacy)
router.get('/session-route/:id', authenticate, requireOrg, async (req, res) => {
    try {
        const { id } = req.params;
        const orgId = (req as any).orgId;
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

// ============================================================================
// RUTAS DE VEHÍCULOS
// ============================================================================
router.use('/vehicles', vehiclesRoutes);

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

// Geofence routes (dynamic import to avoid circular dependency)
(async () => {
    try {
        await new Promise(resolve => setTimeout(resolve, 2000));
        const { getGeofenceServices } = await import('../config/geofenceServices');
        const geofenceServices = getGeofenceServices();
        if (geofenceServices?.geofenceRulesRouter && geofenceServices?.realTimeGeofenceRouter) {
            router.use('/geofence-rules', unifiedCacheMiddleware, geofenceServices.geofenceRulesRouter);
            router.use('/real-time-geofence', unifiedCacheMiddleware, geofenceServices.realTimeGeofenceRouter);
            logger.info('Rutas de geocercas activadas');
        }
    } catch (error: any) {
        logger.warn('Servicios de geocercas no disponibles:', error?.message);
    }
})().catch(() => {});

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
// ENDPOINTS ADICIONALES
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

// Endpoint para limpiar sesiones (solo ADMIN/MANAGER)
router.post('/clean-all-sessions', authenticate, requireOrg, async (req, res) => {
    try {
        if (req.user?.role !== 'ADMIN' && req.user?.role !== 'MANAGER') {
            return res.status(403).json({ success: false, error: 'Solo usuarios ADMIN o MANAGER pueden ejecutar esta acción' });
        }

        const body = req.body as { organizationIds?: string[] };
        const { kpiCacheService } = await import('../services/KPICacheService');

        let orgIds: string[];
        if (req.user?.role === 'ADMIN' && Array.isArray(body?.organizationIds) && body.organizationIds.length > 0) {
            orgIds = body.organizationIds;
        } else {
            const userOrgId = req.user?.organizationId ?? req.orgId;
            if (!userOrgId) return res.status(400).json({ success: false, error: 'Debe seleccionar una organización' });
            orgIds = [userOrgId];
        }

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
    } catch (error: any) {
        logger.error('Error limpiando base de datos:', error);
        res.status(500).json({ success: false, error: 'Error al limpiar base de datos', details: error.message });
    }
});

export default router;
