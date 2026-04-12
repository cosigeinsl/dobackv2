import { Router } from 'express';
import { createVehicle, deleteVehicle, getVehicle, getVehicles, updateVehicle } from '../controllers/vehiclesController';
import { authenticate, requireAdmin } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { validateBody } from '../middleware/validate';
import { createVehicleSchema, updateVehicleSchema } from '../middleware/schemas';

const router = Router();

// authenticate carga usuario desde BD (organizationId actual); requireOrg asigna req.orgId
router.use(authenticate, requireOrg);

router.get('/', getVehicles);
router.get('/:id', getVehicle);
router.post('/', requireAdmin, validateBody(createVehicleSchema), createVehicle);
router.put('/:id', requireAdmin, validateBody(updateVehicleSchema), updateVehicle);
router.delete('/:id', requireAdmin, deleteVehicle);

export default router;

