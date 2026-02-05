import { Router } from 'express';
import { ObservabilityController } from '../controllers/ObservabilityController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();
const observabilityController = new ObservabilityController();

// ✅ Ruta pública: Web Vitals (llamada desde frontend sin sesión; no requiere auth)
router.post('/web-vitals', observabilityController.captureWebVital);

// ✅ CORRECCIÓN 2026-01-05: Reemplazado attachOrg por requireOrg para seguridad cross-org
// Aplicar middleware de autenticación y organización a todas las rutas
router.use(authenticate);
router.use(requireOrg);

// Rutas para gestión de logs
router.get('/logs', observabilityController.getLogs);
router.get('/logs/:id', observabilityController.getLog);
router.get('/logs/export', observabilityController.exportLogs);

// Rutas para gestión de métricas
router.get('/metrics', observabilityController.getMetrics);
router.get('/metrics/system', observabilityController.getSystemMetrics);
router.get('/metrics/performance', observabilityController.getPerformanceMetrics);
router.get('/metrics/export', observabilityController.exportMetrics);

// Rutas para health checks
router.get('/health', observabilityController.getHealth);
router.get('/health/:checkName', observabilityController.getHealthCheck);

// Rutas para gestión de errores
router.post('/errors', observabilityController.captureError);
router.get('/errors', observabilityController.getErrors);
router.post('/errors/:id/resolve', observabilityController.resolveError);

// Rutas para gestión de alertas
router.get('/alerts', observabilityController.getAlerts);
router.get('/alerts/:id', observabilityController.getAlert);
router.post('/alerts/:id/acknowledge', observabilityController.acknowledgeAlert);
router.post('/alerts/:id/resolve', observabilityController.resolveAlert);

// Rutas para gestión de tests
router.get('/tests/suites', observabilityController.getTestSuites);
router.get('/tests/suites/:id', observabilityController.getTestSuite);
router.post('/tests/run', observabilityController.runTestSuite);
router.get('/tests/:id', observabilityController.getTestResult);

// Rutas para estadísticas de observabilidad
router.get('/stats', observabilityController.getObservabilityStats);

// Rutas para métricas de caché y BullMQ
router.get('/cache-queue-metrics', observabilityController.getCacheAndQueueMetrics);

// Rutas para configuración de observabilidad
router.get('/settings', observabilityController.getObservabilitySettings);
router.put('/settings', observabilityController.updateObservabilitySettings);

// Ruta para borrar todas las sesiones (⚠️ OPERACIÓN DESTRUCTIVA)
router.post('/sessions/delete-all', observabilityController.deleteAllSessions);

export default router;
