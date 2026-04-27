import { Router } from 'express';
import { PanelController } from '../controllers/PanelController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();
const panelController = new PanelController();

// ✅ CORRECCIÓN 2026-01-05: Reemplazado attachOrg por requireOrg para seguridad cross-org
// Middleware de autenticación y organización
router.use(authenticate);
router.use(requireOrg);

// GET /api/panel — raíz (Swagger / clientes que llaman a la base)
router.get('/', (_req, res) => {
    res.json({
        success: true,
        data: {
            message: 'Panel API',
            links: {
                kpis: '/api/panel/kpis',
                vehiclesStats: '/api/panel/vehicles/stats',
                timeStats: '/api/panel/time/stats',
                speedStats: '/api/panel/speed/stats',
                geofenceStats: '/api/panel/geofence/stats',
                alerts: '/api/panel/alerts',
                realtime: '/api/panel/realtime',
                executiveSummary: '/api/panel/executive-summary'
            }
        }
    });
});

// Rutas de KPIs
router.get('/kpis', panelController.getKPIs);
router.get('/vehicles/stats', panelController.getVehicleStats);
router.get('/time/stats', panelController.getTimeStats);
router.get('/speed/stats', panelController.getSpeedStats);
router.get('/geofence/stats', panelController.getGeofenceStats);

// Rutas de heatmap
router.get('/heatmap/:type', panelController.getHeatmapData);

// Rutas de alertas
router.get('/alerts', panelController.getAlerts);
router.put('/alerts/:id/read', panelController.markAlertAsRead);

// Rutas de tiempo real
router.get('/realtime', panelController.getRealtimeEvents);

// Rutas de resumen ejecutivo
router.get('/executive-summary', panelController.getExecutiveSummary);

export default router;
