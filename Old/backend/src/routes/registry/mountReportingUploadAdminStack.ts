/**
 * Montaje de rutas: panel, reportes, ingesta, subidas, admin, debug (condicional), knowledge.
 * Extraído de routes/index.ts para reducir monolito (auditoría F-09).
 */
import type { Router } from 'express';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import adminRoutes from '../modules/admin.routes';
import aiRoutes from '../ai';
import analyticsRoutes from '../analytics';
import automaticUploadRoutes from '../automaticUpload';
import geofenceAlertsRoutes from '../geofence-alerts';
import geofencesRoutes from '../modules/geofences.routes';
import ingestionRoutes from '../ingestion';
import knowledgeRoutes from '../knowledge';
// observabilityRoutes removed — consolidated into modules/system.routes.ts as /system/observability
import organizationProcessorRoutes from '../organizationProcessor';
import { organizationRoutes } from '../organizations';
// panelRoutes removed — consolidated into modules/dashboard.routes.ts as /dashboard/panel
import parksRoutes from '../modules/parks.routes';
import radarRoutes from '../radar';
import reportsLabRoutes from '../reportsLab';
import reportsRoutes from '../modules/reports.routes';
import routeAnalysisRoutes from '../routeAnalysis';
import sessionsUploadRoutes from '../sessionsUpload';
import simpleReportsRoutes from '../simple-reports';
import trendsRoutes from '../trends';
import uploadRoutes from '../modules/upload.routes';
import uploadUnifiedRoutes from '../upload-unified';
import uploadsRoutes from '../uploads';
import massUploadRoutes from '../massUpload';
import zonesRoutes from '../zones';
import { unifiedCacheMiddleware } from '../../middleware/optimization';

export function mountReportingUploadAdminStack(
    router: Router,
    options: { debugRoutes: Router | null }
): void {
    // /panel removed — use /dashboard/panel (modules/dashboard.routes.ts)
    router.use('/reports', reportsRoutes);
    router.use('/reports-lab', reportsLabRoutes);
    router.use('/route-analysis', routeAnalysisRoutes);
    router.use('/simple-reports', simpleReportsRoutes);
    router.use('/uploads', uploadsRoutes);
    router.use('/ingestion', ingestionRoutes);
    router.use('/automatic-upload', automaticUploadRoutes);
    router.use('/upload', uploadRoutes);
    router.use('/upload-unified', uploadUnifiedRoutes);
    router.use('/mass-upload', massUploadRoutes);
    router.use('/ai', unifiedCacheMiddleware, aiRoutes);
    router.use('/analytics', analyticsRoutes);
    router.use('/trends', trendsRoutes);
    router.use('/admin', adminRoutes);
    if (options.debugRoutes && env.ENABLE_DEBUG_API) {
        router.use('/debug', options.debugRoutes);
    } else if (options.debugRoutes && !env.ENABLE_DEBUG_API) {
        logger.info('Rutas /api/debug no montadas (ENABLE_DEBUG_API=false)');
    }
    // /observability removed — use /system/observability (modules/system.routes.ts)
    router.use('/sesion', sessionsUploadRoutes);
    router.use('/organization-processor', organizationProcessorRoutes);
    router.use('/organizations', organizationRoutes);
    router.use('/radar', radarRoutes);
    router.use('/parks', parksRoutes);
    router.use('/zones', zonesRoutes);
    router.use('/geofences', geofencesRoutes);
    router.use('/geofence-alerts', geofenceAlertsRoutes);
    router.use('/knowledge', knowledgeRoutes);
}
