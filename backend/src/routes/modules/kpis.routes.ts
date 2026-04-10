/**
 * 📊 MÓDULO DE KPIs
 *
 * Consolida:
 * - kpis.ts — Canonical KPI endpoints (reads from advancedVehicleKPI)
 * - kpiRoutes.ts — Heatmap, speeding (TelemetryService)
 * - kpiCalculation.ts — Legacy dashboard endpoint (@deprecated)
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';
import { unifiedCacheMiddleware } from '../../middleware/optimization';

const router = Router();

router.use(authenticate);
router.use(requireOrg);

import kpisOperationalRoutes from '../kpis';
import kpiRoutes from '../kpiRoutes';
import kpiCalculationRoutes from '../kpiCalculation';

router.use('/', unifiedCacheMiddleware, kpisOperationalRoutes);
router.use('/routes', unifiedCacheMiddleware, kpiRoutes);
router.use('/calculation', unifiedCacheMiddleware, kpiCalculationRoutes);

export default router;
