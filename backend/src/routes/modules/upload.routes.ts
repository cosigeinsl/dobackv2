/**
 * 📤 MÓDULO DE SUBIDA DE ARCHIVOS
 * 
 * Consolida:
 * - upload.ts
 * - upload-unified.ts
 * - upload-simple.ts
 * - uploads.ts
 * - sessionsUpload.ts
 * - massUpload.ts
 * - independentUpload.ts
 * - automaticUpload.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';

const router = Router();

// Aplicar middleware global
router.use(authenticate);
router.use(requireOrg);

// Importar y consolidar rutas de subida
import uploadRoutes from '../upload';
import uploadUnifiedRoutes from '../upload-unified';
import uploadSimpleRoutes from '../upload-simple';
import uploadsRoutes from '../uploads';
import sessionsUploadRoutes from '../sessionsUpload';
import massUploadRoutes from '../massUpload';
import independentUploadRoutes from '../independentUpload';
import automaticUploadRoutes from '../automaticUpload';

// Rutas consolidadas
router.use('/', uploadRoutes);
router.use('/unified', uploadUnifiedRoutes);
router.use('/simple', uploadSimpleRoutes);
router.use('/multiple', uploadsRoutes);
router.use('/sessions', sessionsUploadRoutes);
router.use('/mass', massUploadRoutes);
router.use('/independent', independentUploadRoutes);
router.use('/automatic', automaticUploadRoutes);

export default router;
