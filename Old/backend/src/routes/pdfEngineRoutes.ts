/**
 * PDF Engine v2 — Routes
 *
 * Endpoints para generación de PDF profesionales via pdfEngine/.
 * Reemplaza progresivamente las rutas de pdfExport.ts.
 *
 * Todos los endpoints: POST /api/v2/reports/{type}/pdf
 */

import { Router } from 'express';
import { PDFEngineController } from '../controllers/PDFEngineController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();

router.use(authenticate);
router.use(requireOrg);

// ── Session Reports ──
router.post('/session/:id/pdf', PDFEngineController.generateSessionPDF);
router.post('/comparison/pdf', PDFEngineController.generateComparisonPDF);

// ── Multi-session / Org Reports ──
router.post('/dashboard/pdf', PDFEngineController.generateDashboardPDF);
router.post('/speed/pdf', PDFEngineController.generateSpeedPDF);
router.post('/blackspots/pdf', PDFEngineController.generateBlackSpotsPDF);
router.post('/kpis/pdf', PDFEngineController.generateKPIsPDF);
router.post('/events/pdf', PDFEngineController.generateEventsPDF);

// ── Org Vehicles (new) ──
router.post('/org-vehicles/pdf', PDFEngineController.generateOrgVehiclesPDF);
router.post('/vehicle-fichas/pdf', PDFEngineController.generateVehicleFichasPDF);

// ── Download ──
router.get('/download/:filename', PDFEngineController.downloadPDF);

export default router;
