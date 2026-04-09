import { Router } from 'express';
import { ProcessingTrackingController } from '../controllers/ProcessingTrackingController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();
const processingTrackingController = new ProcessingTrackingController();

// ✅ CORRECCIÓN 2026-01-05: Reemplazado attachOrg por requireOrg para seguridad cross-org
// Aplicar middleware de autenticación y organización a todas las rutas
router.use(authenticate);
router.use(requireOrg);

/**
 * GET /api/processing/stats
 * Obtiene estadísticas de procesamiento
 */
router.get('/stats', processingTrackingController.getProcessingStats);

/**
 * GET /api/processing/health
 * Obtiene el estado de salud del procesamiento
 */
router.get('/health', processingTrackingController.getProcessingHealth);

/**
 * GET /api/processing/events
 * Obtiene eventos de procesamiento recientes
 */
router.get('/events', processingTrackingController.getRecentEvents);

/**
 * GET /api/processing/incidents
 * Incidentes individuales (stability_events + speed_violations) por sessionIds.
 * Query: sessionIds, severity, type, page, limit
 */
router.get('/incidents', processingTrackingController.getIncidents);

/**
 * GET /api/processing/files
 * Archivos subidos recientes (ArchivoSubido) de la organización del token
 */
router.get('/files', processingTrackingController.getProcessingFiles);

/**
 * POST /api/processing/files/:fileId/reprocess
 * Reprocesa un archivo fallido
 */
router.post('/files/:fileId/reprocess', processingTrackingController.reprocessProcessingFile);

/**
 * DELETE /api/processing/files/:fileId
 * No implementado — respuesta 400 con código
 */
router.delete('/files/:fileId', processingTrackingController.deleteProcessingFileStub);

/**
 * POST /api/processing/start
 * Registra el inicio del procesamiento de un archivo
 */
router.post('/start', processingTrackingController.startProcessing);

/**
 * PUT /api/processing/progress/:eventId
 * Actualiza el progreso del procesamiento
 */
router.put('/progress/:eventId', processingTrackingController.updateProgress);

/**
 * PUT /api/processing/complete/:eventId
 * Registra la finalización exitosa del procesamiento
 */
router.put('/complete/:eventId', processingTrackingController.completeProcessing);

/**
 * PUT /api/processing/fail/:eventId
 * Registra un fallo en el procesamiento
 */
router.put('/fail/:eventId', processingTrackingController.failProcessing);

/**
 * PUT /api/processing/skip/:eventId
 * Marca un archivo como omitido
 */
router.put('/skip/:eventId', processingTrackingController.skipProcessing);

/**
 * GET /api/processing-tracking/historical/weekly
 * Tendencias semanales (últimas 12 semanas)
 */
router.get('/historical/weekly', processingTrackingController.getWeeklyTrends);

/**
 * GET /api/processing-tracking/historical/monthly
 * Tendencias mensuales (año específico)
 */
router.get('/historical/monthly', processingTrackingController.getMonthlyTrends);

/**
 * GET /api/processing-tracking/historical/yoy
 * Comparación año contra año
 */
router.get('/historical/yoy', processingTrackingController.getYearOverYearComparison);

/**
 * GET /api/processing-tracking/session-raw-data
 * Obtiene datos crudos de una sesión (GPS, Estabilidad, Rotativo) para debugging
 */
router.get('/session-raw-data', processingTrackingController.getSessionRawData);

export default router;
