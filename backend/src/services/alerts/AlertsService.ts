/**
 * ⚠️ DEPRECATED - Usar UnifiedAlertsService
 *
 * Este servicio se mantiene solo por retrocompatibilidad
 * Todas las nuevas implementaciones deben usar UnifiedAlertsService
 *
 * @deprecated Usar unifiedAlertsService desde v2.0.0 (2026-01-11)
 */

import { unifiedAlertsService, Alert, AlertsResponse } from '../UnifiedAlertsService';
import { createLogger } from '../../utils/logger';

const logger = createLogger('AlertsService');

/**
 * @deprecated Usar unifiedAlertsService directamente
 */
export type Alert = Alert;

/**
 * @deprecated Usar unifiedAlertsService directamente
 */
export interface AlertsResponse = AlertsResponse;

/**
 * @deprecated Usar unifiedAlertsService directamente
 */
export class AlertsService {

  /**
   * @deprecated Usar unifiedAlertsService.getAlertsForOrganization()
   */
  async getAlertsForOrganization(
    organizationId: string,
    filters?: {
      severity?: string[];
      types?: string[];
      vehicleId?: string;
    }
  ): Promise<AlertsResponse> {
    logger.warn('AlertsService.getAlertsForOrganization() está deprecated. Usar unifiedAlertsService.getAlertsForOrganization()');
    return await unifiedAlertsService.getAlertsForOrganization(organizationId, filters);
  }

  /**
   * @deprecated Usar unifiedAlertsService.getCriticalAlerts()
   */
  async getCriticalAlerts(organizationId: string): Promise<Alert[]> {
    logger.warn('AlertsService.getCriticalAlerts() está deprecated. Usar unifiedAlertsService.getCriticalAlerts()');
    return await unifiedAlertsService.getCriticalAlerts(organizationId);
  }

  /**
   * @deprecated Usar unifiedAlertsService.getAlertsForVehicle()
   */
  async getAlertsForVehicle(vehicleId: string): Promise<Alert[]> {
    logger.warn('AlertsService.getAlertsForVehicle() está deprecated. Usar unifiedAlertsService.getAlertsForVehicle()');
    return await unifiedAlertsService.getAlertsForVehicle(vehicleId);
  }

}
