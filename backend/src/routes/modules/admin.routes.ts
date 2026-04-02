/**
 * 👑 MÓDULO DE ADMINISTRACIÓN
 * 
 * Consolida:
 * - admin.ts
 * - admin/migrateOperationalKeys.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';
import { authorize } from '../../middleware/auth';
import { auditMiddleware } from '../../middleware/audit';

const router = Router();

// Aplicar middleware global - solo ADMIN
router.use(authenticate);
router.use(requireOrg);
router.use(authorize(['ADMIN']));
router.use(auditMiddleware('admin'));

// Importar y consolidar rutas de administración
import adminRoutes from '../admin';
import migrateOperationalKeysRoutes from '../admin/migrateOperationalKeys';

// Rutas consolidadas
router.use('/', adminRoutes);
router.use('/migrate-operational-keys', migrateOperationalKeysRoutes);

export default router;
