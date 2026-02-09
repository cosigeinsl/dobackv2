import { Router } from 'express';
import { AdvancedKPIController } from '../controllers/AdvancedKPIController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();

// Autenticación y organización (handlers usan req.orgId)
router.use(authenticate, requireOrg);

// Obtener KPIs avanzados de un vehículo específico
router.get('/vehicle/:vehicleId', AdvancedKPIController.getVehicleAdvancedKPI);

// Obtener formato de dashboard para KPIs avanzados
router.get('/dashboard', AdvancedKPIController.getDashboardFormat);

// Comparar KPIs entre fechas
router.get('/compare', AdvancedKPIController.compareKPIs);

export default router; 