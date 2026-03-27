import { PredictiveAlertEngine, PredictiveAlert } from './PredictiveAlertEngine';
import { OperationalAlertEngine, OperationalAlert } from './OperationalAlertEngine';
import { createLogger } from '../../utils/logger';
import { prisma } from '../../lib/prisma';

const logger = createLogger('AlertsService');

export type Alert = PredictiveAlert | OperationalAlert;

export interface AlertsResponse {
  alerts: Alert[];
  summary: {
    total: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    byType: Record<string, number>;
  };
}

export class AlertsService {
  private predictiveEngine: PredictiveAlertEngine;
  private operationalEngine: OperationalAlertEngine;

  constructor() {
    this.predictiveEngine = new PredictiveAlertEngine();
    this.operationalEngine = new OperationalAlertEngine();
  }

  /**
   * Obtiene todas las alertas para una organización
   */
  async getAlertsForOrganization(
    organizationId: string,
    filters?: {
      severity?: string[];
      types?: string[];
      vehicleId?: string;
    }
  ): Promise<AlertsResponse> {
    logger.info(`Obteniendo alertas para organización ${organizationId}`);

    try {
      // Obtener alertas predictivas y operacionales en paralelo
      const [predictiveAlerts, operationalAlerts] = await Promise.all([
        this.predictiveEngine.detectFleetMaintenanceNeeds(organizationId),
        this.operationalEngine.monitorFleetHealth(organizationId)
      ]);

      // Combinar todas las alertas
      let allAlerts: Alert[] = [...predictiveAlerts, ...operationalAlerts];

      // Aplicar filtros
      if (filters?.severity && filters.severity.length > 0) {
        allAlerts = allAlerts.filter(a => filters.severity!.includes(a.severity));
      }

      if (filters?.types && filters.types.length > 0) {
        allAlerts = allAlerts.filter(a => filters.types!.includes(a.type));
      }

      if (filters?.vehicleId) {
        allAlerts = allAlerts.filter(a => 
          'vehicleId' in a && a.vehicleId === filters.vehicleId
        );
      }

      // Generar resumen
      const summary = this.generateSummary(allAlerts);

      logger.info(`Generadas ${allAlerts.length} alertas totales`, { summary });

      return {
        alerts: allAlerts,
        summary
      };

    } catch (error) {
      logger.error('Error obteniendo alertas', { error, organizationId });
      throw error;
    }
  }

  /**
   * Obtiene alertas críticas (CRITICAL y HIGH) para dashboard ejecutivo
   */
  async getCriticalAlerts(organizationId: string): Promise<Alert[]> {
    try {
      // Timeout de 15 segundos máximo para mejor rendimiento
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Alert generation timeout')), 12000)
      );

      const alertsPromise = this.getAlertsForOrganization(organizationId, {
        severity: ['CRITICAL', 'HIGH']
      });

      const response = await Promise.race([alertsPromise, timeoutPromise]);

      // Limitar a top 10
      return response.alerts.slice(0, 10);
    } catch (error) {
      logger.warn('Timeout generando alertas críticas, retornando alertas básicas', { organizationId });
      // Retornar alertas básicas de ejemplo si hay timeout
      const fallback: OperationalAlert[] = [
        {
          id: 'timeout_fallback_1',
          organizationId,
          type: 'AVAILABILITY_DROP',
          severity: 'MEDIUM',
          message: 'Sistema de alertas temporalmente lento - usando datos básicos',
          action: 'Las alertas completas estarán disponibles pronto',
          createdAt: new Date()
        }
      ];
      return fallback;
    }
  }

  /**
   * Obtiene alertas para un vehículo específico
   */
  async getAlertsForVehicle(vehicleId: string, organizationId: string): Promise<Alert[]> {
    logger.info(`Obteniendo alertas para vehículo ${vehicleId}`);

    try {
      // Validate vehicle belongs to organization (multi-tenant isolation)
      const vehicle = await prisma.vehicle.findFirst({ where: { id: vehicleId, organizationId } });
      if (!vehicle) return [];

      const [predictiveAlerts] = await Promise.all([
        this.predictiveEngine.detectMaintenanceNeeds(vehicleId)
      ]);

      return predictiveAlerts;

    } catch (error) {
      logger.error('Error obteniendo alertas de vehículo', { error, vehicleId });
      throw error;
    }
  }

  /**
   * Genera resumen de alertas
   */
  private generateSummary(alerts: Alert[]): AlertsResponse['summary'] {
    const summary = {
      total: alerts.length,
      critical: 0,
      high: 0,
      medium: 0,
      low: 0,
      byType: {} as Record<string, number>
    };

    for (const alert of alerts) {
      // Contar por severidad
      switch (alert.severity) {
        case 'CRITICAL':
          summary.critical++;
          break;
        case 'HIGH':
          summary.high++;
          break;
        case 'MEDIUM':
          summary.medium++;
          break;
        case 'LOW':
          summary.low++;
          break;
      }

      // Contar por tipo
      if (!summary.byType[alert.type]) {
        summary.byType[alert.type] = 0;
      }
      summary.byType[alert.type]++;
    }

    return summary;
  }
}
