/**
 * 🚗 MÓDULO DE VEHÍCULOS
 * 
 * Consolida:
 * - vehicles.ts
 * - vehicleRoutes.ts
 * - vehicleData.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';
import { auditMiddleware } from '../../middleware/audit';

const router = Router();

// Aplicar middleware global
router.use(authenticate);
router.use(requireOrg);
router.use(auditMiddleware('vehicles'));

// Importar y consolidar rutas de vehículos
import vehicleRoutes from '../vehicles';
import vehicleRoutesAlt from '../vehicleRoutes';
import vehicleDataRoutes from '../vehicleData';

// Rutas consolidadas
router.use('/', vehicleRoutes);
router.use('/routes', vehicleRoutesAlt);
router.use('/data', vehicleDataRoutes);

export default router;
