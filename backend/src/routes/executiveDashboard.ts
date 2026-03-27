import { Router, Request, Response } from 'express';
import { ExecutiveDashboardService } from '../services/ExecutiveDashboardService';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { createLogger } from '../utils/logger';

const logger = createLogger('ExecutiveDashboardController');
const router = Router();
const executiveDashboardService = new ExecutiveDashboardService();

/**
 * GET /api/executive-dashboard
 * Raíz: responde 200 con enlaces a sub-recursos (Swagger / clientes que llaman a la base)
 */
router.get(
  '/',
  authenticate,
  requireOrg,
  async (_req: Request, res: Response) => {
    res.json({
      success: true,
      data: {
        message: 'Executive Dashboard API',
        links: {
          fleetHealth: '/api/executive-dashboard/fleet-health',
          roi: '/api/executive-dashboard/roi'
        }
      }
    });
  }
);

/**
 * GET /api/executive-dashboard/fleet-health
 * Obtiene métricas de salud de flota (HOY vs AYER vs SEMANA vs OBJETIVO)
 */
router.get(
  '/fleet-health',
  authenticate,
  requireOrg,
  async (req: Request, res: Response) => {
    try {
      const organizationId = req.orgId!;

      const metrics = await executiveDashboardService.getFleetHealthMetrics(organizationId);

      res.json({
        success: true,
        data: metrics
      });

    } catch (error: unknown) {
      logger.error('Error obteniendo métricas de salud de flota', { error: error instanceof Error ? error.message : error });
      res.status(500).json({
        error: 'Error al obtener métricas de salud de flota',
        details: error instanceof Error ? error.message : 'Error desconocido'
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
  authenticate,
  requireOrg,
  async (req: Request, res: Response) => {
    try {
      const organizationId = req.orgId!;

      const metrics = await executiveDashboardService.getROIMetrics(organizationId);

      res.json({
        success: true,
        data: metrics
      });

    } catch (error: unknown) {
      logger.error('Error obteniendo métricas de ROI', { error: error instanceof Error ? error.message : error });
      res.status(500).json({
        error: 'Error al obtener métricas de ROI',
        details: error instanceof Error ? error.message : 'Error desconocido'
      });
    }
  }
);

export default router;
