import { Router } from 'express';
import { StabilityController } from '../controllers/StabilityController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import stabilityEventsRoutes from './stabilityEvents';

const router = Router();
const stabilityController = new StabilityController();

// ✅ CORRECCIÓN 2026-01-05: Reemplazado attachOrg por requireOrg para seguridad cross-org
// Aplicar middleware de autenticación y organización a todas las rutas
router.use(authenticate);
router.use(requireOrg);

// Rutas para sesiones de estabilidad
router.get('/sessions', stabilityController.getSessions);
router.get('/sessions/:id', stabilityController.getSession);
router.get('/sessions/:id/events', stabilityController.getSessionEvents);
router.get('/sessions/:id/realtime', stabilityController.getRealtimeData);
router.post('/sessions/:id/export', stabilityController.exportStabilityData);
router.post('/sessions/:id/regenerate-events', stabilityController.regenerateSessionEvents);

// ⭐ NUEVO: Endpoint crítico para obtener datos completos (mediciones + GPS + eventos)
router.get('/session/:id/data', stabilityController.getSessionData);

// ⭐ NUEVO: Endpoint para obtener sesiones de un vehículo específico
router.get('/vehicle/:vehicleId/sessions', stabilityController.getVehicleSessions);

// ⭐ NUEVO: Endpoint para obtener datos del mapa de calor
router.get('/events/heatmap', stabilityController.getHeatmapData);

// ⭐ NUEVO: Endpoint para exportar mapa de calor a PDF
router.get('/events/heatmap/export', stabilityController.exportHeatmapPDF);

// GET /api/stability/events — listado de eventos (mismo contrato que /api/stability-events)
router.use('/events', stabilityEventsRoutes);

// Rutas para métricas y estadísticas
router.get('/metrics', stabilityController.getStabilityMetrics);
router.get('/stats', stabilityController.getStabilityStats);

// Rutas para comparaciones
router.post('/compare', stabilityController.compareSessions);
router.get('/comparisons', stabilityController.getComparisons);
router.post('/comparisons', stabilityController.saveComparison);
router.delete('/comparisons/:id', stabilityController.deleteComparison);

// Rutas para vehículos con datos de estabilidad
router.get('/vehicles', stabilityController.getVehiclesWithStability);

export default router;