/**
 * 🎯 ROUTER PRINCIPAL - CONSOLIDADO
 * 
 * Usa módulos consolidados de backend/src/routes/modules/
 * para reducir fragmentación de 102 archivos a ~15 módulos
 */

import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { unifiedCacheMiddleware } from '../middleware/optimization';
import { requireOrg } from '../middleware/requireOrg';
import { TelemetryV2Controller } from '../controllers/TelemetryV2Controller';
import { logger } from '../utils/logger';

// ============================================================================
// MÓDULOS CONSOLIDADOS
// ============================================================================
import authModule from './modules/auth.routes';
import kpisModule from './modules/kpis.routes';
import eventsModule from './modules/events.routes';
import telemetryModule from './modules/telemetry.routes';
import uploadModule from './modules/upload.routes';
import reportsModule from './modules/reports.routes';
import geofencesModule from './modules/geofences.routes';
import processingModule from './modules/processing.routes';
import operationsModule from './modules/operations.routes';
import dashboardModule from './modules/dashboard.routes';
import vehiclesModule from './modules/vehicles.routes';
import parksModule from './modules/parks.routes';
import systemModule from './modules/system.routes';
import adminModule from './modules/admin.routes';
import formacionModule from './modules/formacion.routes';

// ============================================================================
// RUTAS ESPECÍFICAS (no consolidadas aún)
// ============================================================================
import aiRoutes from './ai';
import devicesRoutes from './devices';
import hotspotsRoutes from './hotspots';
import speedAnalysisRoutes from './speedAnalysis';
import stabilityRoutes from './stability';
import stabilityFiltersRoutes from './stabilityFilters';
import operationalKeysRoutes from './operationalKeys';
import ingestionRoutes from './ingestion';
import geocodingRoutes from './geocoding';
import zonesRoutes from './zones';
import cacheRoutes from './cache';
import csvExportRoutes from './csvExport';
import pdfExportRoutes from './pdfExport';
import mapRoutes from './mapRoutes';
import radarRoutes from './radar';
import trajectory3dRoutes from './trajectory3d';
import organizationProcessorRoutes from './organizationProcessor';
import pushNotificationsRoutes from './pushNotifications';
import notificacionesRoutes from './notificaciones';
import { organizationRoutes as organizationsRoutes } from './organizations';
import dataRoutes from './dataRoutes';
import sessionMatcherRoutes from './sessionMatcher';
import sessionVerificationRoutes from './sessionVerification';
import responseTimeRoutes from './responseTime';
import riskZoneAnalysisRoutes from './riskZoneAnalysis';
import operationalCostsRoutes from './operationalCosts';
import operationalEfficiencyRoutes from './operationalEfficiency';
import dailyProcessingRoutes from './dailyProcessing';
import testRoutes from './test';

const router = Router();

// ============================================================================
// RUTAS PÚBLICAS
// ============================================================================
router.use('/auth', authModule);

// ============================================================================
// RUTAS PROTEGIDAS - MÓDULOS CONSOLIDADOS
// ============================================================================
router.use('/kpis', kpisModule);
router.use('/events', eventsModule);
router.use('/telemetry', telemetryModule);
router.use('/upload', uploadModule);
router.use('/reports', reportsModule);
router.use('/geofences', geofencesModule);
router.use('/processing', processingModule);
router.use('/operations', operationsModule);
router.use('/dashboard', dashboardModule);
router.use('/vehicles', vehiclesModule);
router.use('/parks', parksModule);
router.use('/system', systemModule);
router.use('/admin', adminModule);
router.use('/formacion', formacionModule);

// ============================================================================
// RUTAS PROTEGIDAS - ESPECÍFICAS (no consolidadas aún)
// ============================================================================
router.use('/ai', authenticate, requireOrg, unifiedCacheMiddleware, aiRoutes);
router.use('/devices', authenticate, requireOrg, devicesRoutes);
router.use('/hotspots', authenticate, requireOrg, unifiedCacheMiddleware, hotspotsRoutes);
router.use('/speed', authenticate, requireOrg, speedAnalysisRoutes);
router.use('/stability', authenticate, requireOrg, stabilityRoutes);
router.use('/stability-filters', authenticate, requireOrg, stabilityFiltersRoutes);
router.use('/operational-keys', authenticate, requireOrg, operationalKeysRoutes);
router.use('/ingestion', authenticate, requireOrg, ingestionRoutes);
router.use('/geocoding', authenticate, requireOrg, geocodingRoutes);
router.use('/zones', authenticate, requireOrg, zonesRoutes);
router.use('/cache', authenticate, requireOrg, cacheRoutes);
router.use('/csv-export', authenticate, requireOrg, csvExportRoutes);
router.use('/pdf-export', authenticate, requireOrg, pdfExportRoutes);
router.use('/map', authenticate, requireOrg, mapRoutes);
router.use('/radar', authenticate, requireOrg, radarRoutes);
router.use('/trajectory3d', authenticate, requireOrg, trajectory3dRoutes);
router.use('/organization-processor', authenticate, requireOrg, organizationProcessorRoutes);
router.use('/push-notifications', authenticate, requireOrg, pushNotificationsRoutes);
router.use('/notificaciones', authenticate, requireOrg, notificacionesRoutes);
router.use('/organizations', authenticate, requireOrg, organizationsRoutes);
router.use('/data', authenticate, requireOrg, dataRoutes);
router.use('/session-matcher', authenticate, requireOrg, sessionMatcherRoutes);
router.use('/session-verification', authenticate, requireOrg, sessionVerificationRoutes);
router.use('/response-time', authenticate, requireOrg, responseTimeRoutes);
router.use('/risk-zone-analysis', authenticate, requireOrg, riskZoneAnalysisRoutes);
router.use('/operational-costs', authenticate, requireOrg, operationalCostsRoutes);
router.use('/operational-efficiency', authenticate, requireOrg, operationalEfficiencyRoutes);
router.use('/daily-processing', authenticate, requireOrg, dailyProcessingRoutes);

// ============================================================================
// RUTAS ESPECIALES
// ============================================================================

// Alias directo para /api/sessions -> /api/telemetry-v2/sessions
const telemetryV2Controller = new TelemetryV2Controller();
router.get('/sessions', authenticate, requireOrg, telemetryV2Controller.getSessions);
router.get('/sessions/ranking', authenticate, requireOrg, async (req, res) => {
    try {
        const orgId = req.orgId;
        if (!orgId) {
            logger.error('Organization ID no encontrado en /sessions/ranking');
            return res.status(400).json({
                success: false,
                error: 'Organization ID requerido'
            });
        }

        const limit = parseInt(req.query.limit as string) || 10;
        const metric = (req.query.metric as string) || 'events';
        const vehicleIds = req.query.vehicleIds ? (req.query.vehicleIds as string).split(',') : undefined;
        const startDate = req.query.startDate as string;
        const endDate = req.query.endDate as string;

        logger.info('Obteniendo ranking de sesiones', {
            organizationId: orgId,
            metric,
            limit
        });

        const whereClause: Record<string, unknown> = {
            organizationId: orgId
        };

        if (vehicleIds && vehicleIds.length > 0) {
            whereClause.vehicleId = { in: vehicleIds };
        }

        if (startDate || endDate) {
            const startTimeFilter: { gte?: Date; lte?: Date } = {};
            if (startDate) startTimeFilter.gte = new Date(startDate);
            if (endDate) {
                const endDateObj = new Date(endDate);
                endDateObj.setHours(23, 59, 59, 999);
                startTimeFilter.lte = endDateObj;
            }
            whereClause.startTime = startTimeFilter;
        }

        const requestedLimit = req.query.limit ? parseInt(req.query.limit as string) : undefined;
        const shouldLimit = requestedLimit !== undefined && requestedLimit > 0;
        const maxLimit = shouldLimit ? Math.min(requestedLimit, 10000) : 10000;

        const sessions = await prisma.session.findMany({
            where: whereClause,
            include: {
                Vehicle: {
                    select: {
                        id: true,
                        identifier: true,
                        name: true
                    }
                },
                _count: {
                    select: {
                        stability_events: true
                    }
                }
            },
            orderBy: {
                startTime: 'desc'
            },
            take: maxLimit
        });

        // Ordenar según métrica
        let sortedSessions = [...sessions];
        if (metric === 'events') {
            sortedSessions.sort((a, b) => b._count.stability_events - a._count.stability_events);
        } else if (metric === 'distance') {
            // Calcular distancia desde GPS
            sortedSessions = sortedSessions.sort((a, b) => {
                // Simplificado - en producción usar cálculo real de distancia
                return (b.endTime?.getTime() || 0) - (a.endTime?.getTime() || 0);
            });
        }

        const limitedSessions = sortedSessions.slice(0, limit);

        res.json({
            success: true,
            data: {
                sessions: limitedSessions.map(s => ({
                    id: s.id,
                    vehicleId: s.vehicleId,
                    vehicleName: s.Vehicle?.name || s.Vehicle?.identifier || 'N/A',
                    startTime: s.startTime,
                    endTime: s.endTime,
                    eventsCount: s._count.stability_events,
                    metric: metric
                })),
                total: sessions.length,
                limit
            }
        });
    } catch (error: unknown) {
        logger.error('Error obteniendo ranking de sesiones:', error);
        res.status(500).json({
            success: false,
            error: 'Error obteniendo ranking de sesiones'
        });
    }
});

// ============================================================================
// RUTAS DE TEST (solo desarrollo)
// ============================================================================
if (process.env.NODE_ENV !== 'production') {
    router.use('/test', testRoutes);
}

export default router;
