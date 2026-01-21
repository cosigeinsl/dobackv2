/**
 * 📊 MÓDULO DE DASHBOARDS
 * 
 * Consolida:
 * - dashboard.ts
 * - panel.ts
 * - executiveDashboard.ts
 * - emergencyDashboard.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';
import { unifiedCacheMiddleware } from '../../middleware/optimization';

const router = Router();

// Aplicar middleware global
router.use(authenticate);
router.use(requireOrg);

// Importar y consolidar rutas de dashboards
import dashboardRoutes from '../dashboard';
import panelRoutes from '../panel';
import executiveDashboardRoutes from '../executiveDashboard';
import emergencyDashboardRoutes from '../emergencyDashboard';

// Rutas consolidadas
router.use('/', unifiedCacheMiddleware, dashboardRoutes);
router.use('/panel', unifiedCacheMiddleware, panelRoutes);
router.use('/executive', unifiedCacheMiddleware, executiveDashboardRoutes);
router.use('/emergency', unifiedCacheMiddleware, emergencyDashboardRoutes);

export default router;
