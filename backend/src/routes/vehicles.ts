import { Router } from 'express';
import { createVehicle, deleteVehicle, getVehicle, getVehicles, updateVehicle } from '../controllers/vehiclesController';
import { authenticate, requireAdmin } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';

const router = Router();

// authenticate carga usuario desde BD (organizationId actual); requireOrg asigna req.orgId
router.use(authenticate, requireOrg);

router.get('/', getVehicles);
router.get('/:id', getVehicle);
router.post('/', requireAdmin, createVehicle);
router.put('/:id', requireAdmin, updateVehicle);
router.delete('/:id', requireAdmin, deleteVehicle);

export default router;

