/**
 * 🏢 MÓDULO DE PARQUES Y ESTACIONES
 * 
 * Consolida:
 * - parks.ts
 * - parkKPI.ts
 * - fireStations.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';

const router = Router();

// Aplicar middleware global
router.use(authenticate);
router.use(requireOrg);

// Importar y consolidar rutas de parques
import parksRoutes from '../parks';
import parkKPIRoutes from '../parkKPI';
import fireStationsRoutes from '../fireStations';

// Rutas consolidadas
router.use('/', parksRoutes);
router.use('/kpi', parkKPIRoutes);
router.use('/fire-stations', fireStationsRoutes);

export default router;
