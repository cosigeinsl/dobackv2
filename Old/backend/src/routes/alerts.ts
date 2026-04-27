import { Router, Request, Response } from 'express';
import { AlertsService } from '../services/alerts/AlertsService';
import { authenticate } from '../middleware/auth';
import { requireOrg } from '../middleware/requireOrg';
import { createLogger } from '../utils/logger';

const logger = createLogger('AlertsController');
const router = Router();
const alertsService = new AlertsService();

/**
 * GET /api/alerts
 * Obtiene todas las alertas para la organización del usuario
 */
router.get(
  '/',
  authenticate,
  requireOrg,
  async (req: Request, res: Response) => {
    try {
      const organizationId = req.orgId!;
      const { severity, types, vehicleId } = req.query;

      const filters: { severity?: string[]; types?: string[]; vehicleId?: string } = {};
      
      if (severity) {
        filters.severity = typeof severity === 'string' ? [severity] : (severity as string[]);
      }

      if (types) {
        filters.types = typeof types === 'string' ? [types] : (types as string[]);
      }
      
      if (vehicleId) {
        filters.vehicleId = vehicleId as string;
      }

      const response = await alertsService.getAlertsForOrganization(
        organizationId,
        filters
      );

      res.json(response);

    } catch (error: unknown) {
      logger.error('Error obteniendo alertas', { error: error instanceof Error ? error.message : String(error) });
      res.status(500).json({
        error: 'Error al obtener alertas',
        details: error instanceof Error ? error.message : String(error)
      });
    }
  }
);

/**
 * GET /api/alerts/critical
 * Obtiene solo alertas críticas y de alta prioridad
 */
router.get(
  '/critical',
  authenticate,
  requireOrg,
  async (req: Request, res: Response) => {
    try {
      const organizationId = req.orgId!;

      const alerts = await alertsService.getCriticalAlerts(organizationId);

      res.json({
        alerts,
        count: alerts.length
      });

    } catch (error: unknown) {
      logger.error('Error obteniendo alertas críticas', { error: error instanceof Error ? error.message : String(error) });
      res.status(500).json({
        error: 'Error al obtener alertas críticas',
        details: error instanceof Error ? error.message : String(error)
      });
    }
  }
);

/**
 * GET /api/alerts/vehicle/:vehicleId
 * Obtiene alertas para un vehículo específico
 */
router.get(
  '/vehicle/:vehicleId',
  authenticate,
  requireOrg,
  async (req: Request, res: Response) => {
    try {
      const { vehicleId } = req.params;
      const organizationId = req.orgId;
      if (!organizationId) return res.status(401).json({ error: 'Organization context required' });

      const alerts = await alertsService.getAlertsForVehicle(vehicleId, organizationId);

      res.json({
        vehicleId,
        alerts,
        count: alerts.length
      });

    } catch (error: unknown) {
      logger.error('Error obteniendo alertas de vehículo', { error: error instanceof Error ? error.message : String(error) });
      res.status(500).json({
        error: 'Error al obtener alertas de vehículo',
        details: error instanceof Error ? error.message : String(error)
      });
    }
  }
);

export default router;
