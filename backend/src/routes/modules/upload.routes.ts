/**
 * 📤 MÓDULO DE SUBIDA DE ARCHIVOS
 * 
 * Consolida:
 * - (Batch CMadrid / regenerate-all-events vive en `admin.ts` → `/api/admin/*`, ver `uploadOps.ts`.)
 * - upload-unified.ts
 * - upload-simple.ts (deprecado; no montado en `routes/index.ts` principal)
 * - uploads.ts
 * - sessionsUpload.ts
 * - massUpload.ts
 * - independentUpload.ts
 * - automaticUpload.ts
 */

import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireOrg } from '../../middleware/requireOrg';
import { auditMiddleware } from '../../middleware/audit';

const router = Router();

// Aplicar middleware global
router.use(authenticate);
router.use(requireOrg);
router.use(auditMiddleware('upload'));

// Importar y consolidar rutas de subida
import uploadUnifiedRoutes from '../upload-unified';
import uploadSimpleRoutes from '../upload-simple';
import uploadsRoutes from '../uploads';
import sessionsUploadRoutes from '../sessionsUpload';
import massUploadRoutes from '../massUpload';
import independentUploadRoutes from '../independentUpload';
import automaticUploadRoutes from '../automaticUpload';

// Rutas consolidadas
router.use('/unified', uploadUnifiedRoutes);
router.use('/simple', uploadSimpleRoutes);
router.use('/multiple', uploadsRoutes);
router.use('/sessions', sessionsUploadRoutes);
router.use('/mass', massUploadRoutes);
router.use('/independent', independentUploadRoutes);
router.use('/automatic', automaticUploadRoutes);

export default router;
