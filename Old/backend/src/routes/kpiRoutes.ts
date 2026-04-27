import { Request, Response, Router } from 'express';
import { compareDashboardPeriodsHandler, getExecutiveDashboardHandler } from '../controllers/executiveDashboardController';
import { getHeatmapHandler, getSpeedingHandler } from '../controllers/kpiController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();

// Autenticación y organización (req.orgId para controlador)
router.use(authenticate, requireOrg);

// Dashboard ejecutivo con datos reales
router.get('/dashboard', getExecutiveDashboardHandler);

// Comparativa de períodos del dashboard ejecutivo
router.post('/dashboard/compare', compareDashboardPeriodsHandler);

// Otros endpoints de KPI
router.get('/heatmap', getHeatmapHandler);
router.get('/speeding', getSpeedingHandler);

export default router;
