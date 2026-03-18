import { Router } from 'express';
import multer from 'multer';
import { MassUploadController } from '../controllers/MassUploadController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();

router.use(authenticate);
router.use(requireOrg);
// ✅ FIX: Añadir límites para evitar problemas de memoria
// Límites consistentes con validator (100MB por archivo, 20 archivos total)
const upload = multer({ 
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 100 * 1024 * 1024, // 100 MB por archivo (consistente con validator)
        files: 20 // Máximo 20 archivos total (consistente con validator)
    }
});
const controller = new MassUploadController();

// Subida masiva de archivos - permite múltiples archivos de cada tipo
// ✅ FIX: Límites ajustados para ser consistentes con validator (20 archivos total)
// Nota: Aunque cada campo permite 50, el límite total de multer es 20 archivos
router.post(
    '/upload-multiple',
    upload.fields([
        { name: 'CAN', maxCount: 20 }, // ✅ Ajustado: Máximo 20 archivos CAN (consistente con validator)
        { name: 'GPS', maxCount: 20 }, // ✅ Ajustado: Máximo 20 archivos GPS
        { name: 'ESTABILIDAD', maxCount: 20 }, // ✅ Ajustado: Máximo 20 archivos de estabilidad
        { name: 'ROTATIVO', maxCount: 20 } // ✅ Ajustado: Máximo 20 archivos rotativos
    ]),
    controller.uploadMultipleFiles.bind(controller)
);

export default router;
