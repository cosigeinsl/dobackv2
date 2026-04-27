/**
 * 📡 MÓDULO DE TELEMETRÍA
 * 
 * Consolida:
 * - telemetry.ts
 * - telemetry-v2.ts
 * - telemetryRoutes.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';
import { unifiedCacheMiddleware } from '../../middleware/optimization';

const router = Router();

// Aplicar middleware global
router.use(authenticate);
router.use(requireOrg);

// Importar y consolidar rutas de telemetría
import telemetryRoutes from '../telemetry';
import telemetryV2Routes from '../telemetry-v2';
import telemetryRoutesAlt from '../telemetryRoutes';

// Rutas consolidadas
router.use('/', telemetryRoutes);
router.use('/v2', telemetryV2Routes);
router.use('/routes', unifiedCacheMiddleware, telemetryRoutesAlt);

export default router;
