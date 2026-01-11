import { Router, Request, Response } from 'express';
import { ExecutiveDashboardService } from '../services/ExecutiveDashboardService';
import { requireAuth } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { createLogger } from '../utils/logger';

const logger = createLogger('ExecutiveDashboardController');
const router = Router();
const executiveDashboardService = new ExecutiveDashboardService();

/**
 * GET /api/executive-dashboard/fleet-health
 * Obtiene métricas de salud de flota (HOY vs AYER vs SEMANA vs OBJETIVO)
 */
router.get(
  '/fleet-health',
  requireAuth,
  requireOrg,
  async (req: Request, res: Response) => {
    try {
      const organizationId = req.orgId!;

      const metrics = await executiveDashboardService.getFleetHealthMetrics(organizationId);

      res.json({
        success: true,
        data: metrics
      });

    } catch (error: any) {
      logger.error('Error obteniendo métricas de salud de flota', { error: error.message });
      res.status(500).json({
        error: 'Error al obtener métricas de salud de flota',
        details: error.message
      });
    }
  }
);

/**
 * GET /api/executive-dashboard/roi
 * Obtiene métricas de ROI económico mensual
 */
router.get(
  '/roi',
  requireAuth,
  requireOrg,
  async (req: Request, res: Response) => {
    try {
      const organizationId = req.orgId!;

      const metrics = await executiveDashboardService.getROIMetrics(organizationId);

      res.json({
        success: true,
        data: metrics
      });

    } catch (error: any) {
      logger.error('Error obteniendo métricas de ROI', { error: error.message });
      res.status(500).json({
        error: 'Error al obtener métricas de ROI',
        details: error.message
      });
    }
  }
);

export default router;
