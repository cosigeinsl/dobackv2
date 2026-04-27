import { Router } from 'express';
import { BulkDataProcessorController } from '../controllers/BulkDataProcessorController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();
const controller = new BulkDataProcessorController();

// Aplicar autenticación y multi-tenant a todas las rutas
router.use(authenticate);
router.use(requireOrg);

// Obtener vista general de datos disponibles
router.get('/overview', controller.getDataOverview.bind(controller));

// Procesar todos los datos de datosDoback
router.post('/process-all', controller.processAllData.bind(controller));

// Obtener emparejamiento de archivos por sesión
router.get(
    '/session-file-pairing',
    controller.getSessionFilePairing.bind(controller)
);

// Obtener resumen de cabeceras de archivos
router.get('/scan-headers', controller.getScanHeaders.bind(controller));

export default router;
