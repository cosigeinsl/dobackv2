import { Router } from 'express';
import { TelemetryV2Controller } from '../controllers/TelemetryV2Controller';
import { authenticate } from '../middleware/auth';
import { unifiedCacheMiddleware } from '../middleware/optimization';
import { requireOrg } from '../middleware/requireOrg';
import { logger } from '../utils/logger';

const router = Router();
const telemetryController = new TelemetryV2Controller();

// ✅ SEGURIDAD: Middleware de autenticación + validación org unificados
router.use(authenticate);
router.use(requireOrg);

// Endpoint de prueba para verificar autenticación
router.get('/test', (req, res) => {
    res.json({
        success: true,
        message: 'TelemetryV2 endpoint funcionando',
        user: req.user,
        orgId: req.orgId,
        timestamp: new Date().toISOString()
    });
});

// ✅ REFACTOR: Middleware global authenticate + requireOrg ya aplicados
// Rutas de sesiones de telemetría
router.get('/sessions', unifiedCacheMiddleware, telemetryController.getSessions);
router.get('/sessions/all', telemetryController.getAllSessions);
router.get('/sessions/daily-summary', unifiedCacheMiddleware, telemetryController.getDailySummary);
router.get('/sessions/available-dates', unifiedCacheMiddleware, telemetryController.getAvailableDates);
// Bootstrap del visor: sesiones + daily-summary en una sola respuesta (menos round-trips)
router.get('/visor/bootstrap', unifiedCacheMiddleware, telemetryController.getVisorBootstrap);
router.get('/sessions/:id', telemetryController.getSession);
router.get('/sessions/:id/points', telemetryController.getSessionPoints);
// ✅ NUEVO: Endpoints de ruta paginada para mejor UX
router.get('/sessions/:id/route/overview', telemetryController.getRouteOverview);
router.get('/sessions/:id/route/range', telemetryController.getRouteRange);
router.get('/sessions/:id/speed-violations', telemetryController.getSessionSpeedViolations);

// Rutas de eventos
router.get('/events', telemetryController.getEvents);

// Rutas de geocercas (Radar)
router.get('/radar/geofences', telemetryController.getGeofences);
router.post('/radar/geofences', telemetryController.createGeofence);
router.put('/radar/geofences/:id', telemetryController.updateGeofence);
router.delete('/radar/geofences/:id', telemetryController.deleteGeofence);
router.post('/radar/webhook', telemetryController.processRadarWebhook);

// Rutas de exportación
router.post('/sessions/:id/export/csv', telemetryController.exportToCSV);
router.post('/sessions/:id/export/pdf', telemetryController.exportToPDF);

// Rutas de tiles de TomTom (proxy)
router.get('/tomtom/tiles/:style/:z/:x/:y', telemetryController.getTomTomTiles);

export default router;
