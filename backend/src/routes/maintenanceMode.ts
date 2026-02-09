/**
 * Rutas para modo mantenimiento del sistema.
 * GET público (para que el frontend sepa si mostrar la pantalla).
 * PUT solo ADMIN (se añade en admin.ts).
 */

import { Request, Response, Router } from 'express';
import { getMaintenanceMode } from '../services/maintenanceModeService';

const router = Router();

/** GET /api/system/maintenance-mode - Público, sin auth */
router.get('/', (_req: Request, res: Response) => {
  res.json({ enabled: getMaintenanceMode() });
});

export default router;
