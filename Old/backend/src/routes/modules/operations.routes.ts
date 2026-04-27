/**
 * 🔧 MÓDULO DE OPERACIONES
 * 
 * Consolida:
 * - operations.ts
 * - alerts.ts
 * - alertEscalation.ts
 * - intelligentAlerts.ts
 * - mantenimientos.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';

const router = Router();

// Aplicar middleware global
router.use(authenticate);
router.use(requireOrg);

// Importar y consolidar rutas de operaciones
import operationsRoutes from '../operations';
import alertsRoutes from '../alerts';
import alertEscalationRoutes from '../alertEscalation';
import intelligentAlertsRoutes from '../intelligentAlerts';
import mantenimientosRouter from '../mantenimientos';

// Rutas consolidadas
router.use('/', operationsRoutes);
router.use('/alerts', alertsRoutes);
router.use('/alert-escalation', alertEscalationRoutes);
router.use('/intelligent-alerts', intelligentAlertsRoutes);
router.use('/mantenimientos', mantenimientosRouter);

export default router;
