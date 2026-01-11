import { Router, Request, Response } from 'express';
import { AlertsService } from '../services/alerts/AlertsService';
import { requireAuth } from '../middleware/auth';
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
  requireAuth,
  requireOrg,
  async (req: Request, res: Response) => {
    try {
      const organizationId = req.organizationId!;
      const { severity, types, vehicleId } = req.query;

      const filters: any = {};
      
      if (severity) {
        filters.severity = typeof severity === 'string' ? [severity] : severity;
      }
      
      if (types) {
        filters.types = typeof types === 'string' ? [types] : types;
      }
      
      if (vehicleId) {
        filters.vehicleId = vehicleId as string;
      }

      const response = await alertsService.getAlertsForOrganization(
        organizationId,
        filters
      );

      res.json(response);

    } catch (error: any) {
      logger.error('Error obteniendo alertas', { error: error.message });
      res.status(500).json({
        error: 'Error al obtener alertas',
        details: error.message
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
  requireAuth,
  requireOrg,
  async (req: Request, res: Response) => {
    try {
      const organizationId = req.organizationId!;

      const alerts = await alertsService.getCriticalAlerts(organizationId);

      res.json({
        alerts,
        count: alerts.length
      });

    } catch (error: any) {
      logger.error('Error obteniendo alertas críticas', { error: error.message });
      res.status(500).json({
        error: 'Error al obtener alertas críticas',
        details: error.message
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
  requireAuth,
  requireOrg,
  async (req: Request, res: Response) => {
    try {
      const { vehicleId } = req.params;

      const alerts = await alertsService.getAlertsForVehicle(vehicleId);

      res.json({
        vehicleId,
        alerts,
        count: alerts.length
      });

    } catch (error: any) {
      logger.error('Error obteniendo alertas de vehículo', { error: error.message });
      res.status(500).json({
        error: 'Error al obtener alertas de vehículo',
        details: error.message
      });
    }
  }
);

export default router;
