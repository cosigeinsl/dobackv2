/**
 * 📊 MÓDULO DE KPIs
 * 
 * Consolida:
 * - kpis.ts
 * - kpiRoutes.ts
 * - kpiCalculation.ts
 * - advancedKPI.ts
 * - kpis-temp.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';
import { unifiedCacheMiddleware } from '../../middleware/optimization';

const router = Router();

// Aplicar middleware global
router.use(authenticate);
router.use(requireOrg);

// Importar y consolidar rutas de KPIs
import kpisOperationalRoutes from '../kpis';
import kpiRoutes from '../kpiRoutes';
import kpiCalculationRoutes from '../kpiCalculation';
import kpisTempRoutes from '../kpis-temp';

// Rutas consolidadas
router.use('/', unifiedCacheMiddleware, kpisOperationalRoutes);
router.use('/routes', unifiedCacheMiddleware, kpiRoutes);
router.use('/calculation', unifiedCacheMiddleware, kpiCalculationRoutes);
router.use('/temp', kpisTempRoutes);

export default router;
