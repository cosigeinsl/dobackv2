/**
 * 🗺️ MÓDULO DE GEOCERCAS
 * 
 * Consolida:
 * - geofences.ts
 * - geofencesAPI.ts
 * - geofence-alerts.ts
 * - geofenceRules.ts
 * - realTimeGeofence.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';

const router = Router();

// Aplicar middleware global
router.use(authenticate);
router.use(requireOrg);

// Importar y consolidar rutas de geocercas
import geofencesRoutes from '../geofences';
import geofencesAPIRoutes from '../geofencesAPI';
import geofenceAlertsRoutes from '../geofence-alerts';
import geofenceRulesRoutes from '../geofenceRules';
import realTimeGeofenceRoutes from '../realTimeGeofence';

// Rutas consolidadas
router.use('/', geofencesRoutes);
router.use('/api', geofencesAPIRoutes);
router.use('/alerts', geofenceAlertsRoutes);
router.use('/rules', geofenceRulesRoutes);
router.use('/realtime', realTimeGeofenceRoutes);

export default router;
