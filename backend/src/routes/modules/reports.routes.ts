/**
 * 📈 MÓDULO DE REPORTES
 *
 * Consolida:
 * - reports.ts
 * - reportRoutes.ts
 * - simple-reports.ts
 * - professionalReports.ts
 * - automatedReports.ts
 * - scheduledReports.ts
 * - webfleetReports.ts
 *
 * v15 T4-02: `emergencyReports` retirado — el router estaba deshabilitado con
 * middleware 501 y el servicio subyacente era Math.random() sobre DATA fake.
 * Frontend (`EmergencyModulesStatus.tsx`) trata 404 como "inactive", que es la
 * realidad correcta hasta que se reimplemente con datos reales.
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';

const router = Router();

// Aplicar middleware global
router.use(authenticate);
router.use(requireOrg);

// Importar y consolidar rutas de reportes
import reportsRoutes from '../reports';
import reportRoutes from '../reportRoutes';
import simpleReportsRoutes from '../simple-reports';
import professionalReportsRoutes from '../professionalReports';
import automatedReportsRoutes from '../automatedReports';
import scheduledReportsRoutes from '../scheduledReports';
import webfleetReportsRoutes from '../webfleetReports';

// Rutas consolidadas
router.use('/', reportsRoutes);
router.use('/routes', reportRoutes);
router.use('/simple', simpleReportsRoutes);
router.use('/professional', professionalReportsRoutes);
router.use('/automated', automatedReportsRoutes);
router.use('/scheduled', scheduledReportsRoutes);
router.use('/webfleet', webfleetReportsRoutes);

export default router;
