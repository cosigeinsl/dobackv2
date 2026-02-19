/**
 * PDF Engine — API v2 Routes
 *
 * Nuevos endpoints de generación de PDF usando la arquitectura pdfEngine.
 * Prefijo: /api/v2/reports
 *
 * Endpoints:
 *   POST /api/v2/reports/session/:id/pdf       — Informe de sesión individual
 *   POST /api/v2/reports/comparison/pdf         — Informe comparativo dual
 *   POST /api/v2/reports/dashboard/pdf          — Panel de control
 *   POST /api/v2/reports/speed/pdf              — Análisis de velocidad
 *   POST /api/v2/reports/blackspots/pdf         — Puntos negros
 *   POST /api/v2/reports/kpis/pdf               — Indicadores clave
 *   POST /api/v2/reports/events/pdf             — Informe de eventos
 *   GET  /api/v2/reports/download/:filename     — Descarga de PDF
 *
 * Body (POST) típico:
 *   {
 *     "from": "2025-01-01",
 *     "to": "2025-01-31",
 *     "vehicleIds": ["uuid1", "uuid2"],    // optional
 *     "includeCharts": true,                // optional, default true
 *     "includeMap": true,                   // optional, default true
 *     "includeDetails": true,               // optional, default true
 *     "includeRecommendations": true        // optional, default true
 *   }
 *
 * Response:
 *   {
 *     "success": true,
 *     "data": {
 *       "fileName": "dashboard-abc123-1700000000.pdf",
 *       "downloadUrl": "/api/v2/reports/download/dashboard-abc123-1700000000.pdf",
 *       "size": "2.4 MB",
 *       "sizeBytes": 2516582,
 *       "generatedAt": "2025-01-15T10:30:00.000Z",
 *       "type": "dashboard"
 *     }
 *   }
 */

import { Router } from 'express';
import { PDFEngineController } from '../controllers/PDFEngineController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();

// Middleware: todas las rutas requieren autenticación y organización
router.use(authenticate);
router.use(requireOrg);

// ────────────────────────────────────────
// Session report
// ────────────────────────────────────────

/**
 * POST /api/v2/reports/session/:id/pdf
 * Genera informe PDF de una sesión individual.
 *
 * Body (optional):
 *   { includeMetrics, includeMap, includeCharts, includeStabilityEvents,
 *     includeSpeedViolations, includeGeofenceEvents, includeOperational,
 *     includeRecommendations }
 */
router.post('/session/:id/pdf', PDFEngineController.generateSessionPDF);

// ────────────────────────────────────────
// Comparator report
// ────────────────────────────────────────

/**
 * POST /api/v2/reports/comparison/pdf
 * Genera informe comparativo de dos sesiones.
 *
 * Body (required):
 *   { sessionIdA: string, sessionIdB: string }
 * Body (optional):
 *   { includeMetrics, includeDualMap, includeCharts, includeStabilityEvents,
 *     includeSpeedViolations, includeGeofenceEvents, includeOperational,
 *     includeRecommendations }
 */
router.post('/comparison/pdf', PDFEngineController.generateComparisonPDF);

// ────────────────────────────────────────
// Dashboard report
// ────────────────────────────────────────

/**
 * POST /api/v2/reports/dashboard/pdf
 * Genera informe de panel de control.
 *
 * Body (optional):
 *   { from, to, vehicleIds, includeKPIs, includeCharts, includeMap,
 *     includeEvents, includeRecommendations }
 */
router.post('/dashboard/pdf', PDFEngineController.generateDashboardPDF);

// ────────────────────────────────────────
// Speed analysis report
// ────────────────────────────────────────

/**
 * POST /api/v2/reports/speed/pdf
 * Genera informe de análisis de velocidad.
 *
 * Body (optional):
 *   { from, to, vehicleIds, includeCharts, includeMap, includeDetails,
 *     includeRecommendations }
 */
router.post('/speed/pdf', PDFEngineController.generateSpeedPDF);

// ────────────────────────────────────────
// Black spots report
// ────────────────────────────────────────

/**
 * POST /api/v2/reports/blackspots/pdf
 * Genera informe de puntos negros.
 *
 * Body (optional):
 *   { from, to, vehicleIds, minEventCount, includeMap, includeDetails,
 *     includeRecommendations }
 */
router.post('/blackspots/pdf', PDFEngineController.generateBlackSpotsPDF);

// ────────────────────────────────────────
// KPIs report
// ────────────────────────────────────────

/**
 * POST /api/v2/reports/kpis/pdf
 * Genera informe de indicadores clave.
 *
 * Body (optional):
 *   { from, to, vehicleIds, includeCharts, includeVehicleRanking,
 *     includeRecommendations }
 */
router.post('/kpis/pdf', PDFEngineController.generateKPIsPDF);

// ────────────────────────────────────────
// Events report
// ────────────────────────────────────────

/**
 * POST /api/v2/reports/events/pdf
 * Genera informe de eventos.
 *
 * Body (optional):
 *   { from, to, vehicleIds, category, severity,
 *     includeCharts, includeMap, includeDetails, includeRecommendations }
 *
 * category: 'stability' | 'speed' | 'geofence'
 * severity: 'GRAVE' | 'MODERADA' | 'LEVE'
 */
router.post('/events/pdf', PDFEngineController.generateEventsPDF);

// ────────────────────────────────────────
// Download
// ────────────────────────────────────────

/**
 * GET /api/v2/reports/download/:filename
 * Descarga un PDF generado.
 */
router.get('/download/:filename', PDFEngineController.downloadPDF);

export default router;
