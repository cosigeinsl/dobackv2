/**
 * ⚙️ MÓDULO DE SISTEMA
 * 
 * Consolida:
 * - health.ts
 * - systemStatus.ts
 * - diagnostics.ts
 * - observability.ts
 * - debug.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';

const router = Router();

// Importar y consolidar rutas de sistema
import healthRoutes from '../health';
import systemStatusRoutes from '../systemStatus';
import diagnosticsRoutes from '../diagnostics';
import observabilityRoutes from '../observability';
import maintenanceModeRoutes from '../maintenanceMode';

// Rutas públicas (sin autenticación)
router.use('/health', healthRoutes);
router.use('/maintenance-mode', maintenanceModeRoutes);

// Rutas protegidas
router.use('/status', authenticate, requireOrg, systemStatusRoutes);
router.use('/diagnostics', authenticate, requireOrg, diagnosticsRoutes);
router.use('/observability', authenticate, requireOrg, observabilityRoutes);

// Debug (solo si está disponible Y habilitado por feature flag)
if (process.env.ENABLE_DEBUG_API === 'true') {
    try {
        const debugRoutes = require('../debug');
        router.use('/debug', authenticate, requireOrg, debugRoutes.default || debugRoutes);
    } catch (error) {
        // Módulo debug no disponible
    }
}

export default router;
