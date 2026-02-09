import { Router } from 'express';
import { createZone, deleteZone, getZone, getZones, updateZone } from '../controllers/zonesController';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { requireAdmin } from '../middleware/auth';

const router = Router();

// Autenticación y organización (handlers usan req.orgId)
router.use(authenticate, requireOrg);

router.get('/', getZones);
router.get('/:id', getZone);
router.post('/', requireAdmin, createZone);
router.put('/:id', requireAdmin, updateZone);
router.delete('/:id', requireAdmin, deleteZone);

export default router; 