/**
 * 🔄 MÓDULO DE PROCESAMIENTO
 * 
 * Consolida:
 * - processing.ts
 * - processing-reports.ts
 * - processing-stats.ts
 * - processingTracking.ts
 * - smartProcessing.ts
 * - bulkDataProcessor.ts
 * - reprocess.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';

const router = Router();

// Aplicar middleware global
router.use(authenticate);
router.use(requireOrg);

// Importar y consolidar rutas de procesamiento
import processingRoutes from '../processing';
import processingReportsRoutes from '../processing-reports';
import processingStatsRoutes from '../processing-stats';
import processingTrackingRoutes from '../processingTracking';
import smartProcessingRoutes from '../smartProcessing';
import bulkDataProcessorRoutes from '../bulkDataProcessor';
import reprocessRoutes from '../reprocess';

// Rutas consolidadas
router.use('/', processingRoutes);
router.use('/reports', processingReportsRoutes);
router.use('/stats', processingStatsRoutes);
router.use('/tracking', processingTrackingRoutes);
router.use('/smart', smartProcessingRoutes);
router.use('/bulk', bulkDataProcessorRoutes);
router.use('/reprocess', reprocessRoutes);

export default router;
