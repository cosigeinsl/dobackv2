import { Router } from 'express';
import { parkKPIController } from '../controllers/ParkKPIController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();

// Aplicar autenticación y organización a todas las rutas
router.use(authenticate, requireOrg);

// Obtener KPI de un parque específico
router.get('/:parkId', parkKPIController.getParkKPI.bind(parkKPIController));

// Calcular KPI de un parque específico
router.post('/:parkId/calculate', parkKPIController.calculateParkKPI.bind(parkKPIController));

// Calcular KPIs de todos los parques de una organización
router.post('/calculate-all', parkKPIController.calculateAllParksKPI.bind(parkKPIController));

// Obtener estadísticas de KPIs de parque
router.get('/stats', parkKPIController.getParkKPIStats.bind(parkKPIController));

export default router; 