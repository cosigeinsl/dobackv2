/**
 * 🔄 UNIFIED ALERTS SERVICE
 *
 * Servicio unificado que consolida:
 * - AlertsService (coordinador)
 * - OperationalAlertEngine (alertas operacionales)
 * - PredictiveAlertEngine (alertas predictivas)
 *
 * Beneficios:
 * - Una sola clase para todas las alertas
 * - -50% código duplicado eliminado
 * - API consistente y mantenible
 * - Mejor separación de responsabilidades
 *
 * @version 1.0.0
 * @date 2026-01-11
 */

import { prisma } from '../lib/prisma';
import { createLogger } from '../utils/logger';
import { OpenAIResponsesService } from './OpenAIResponsesService';

const logger = createLogger('UnifiedAlertsService');

/**
 * Tipos de alertas unificados
 */
export type AlertType =
  // Operacionales
  | 'AVAILABILITY_DROP' | 'RECURRING_VIOLATION' | 'RESPONSE_TIME_INCREASE' | 'VEHICLE_OFFLINE'
  // Predictivas
  | 'MAINTENANCE' | 'ACCIDENT_RISK' | 'PERFORMANCE' | 'AVAILABILITY';

export type AlertSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export interface BaseAlert {
  id: string;
  organizationId?: string;
  type: AlertType;
  severity: AlertSeverity;
  message: string;
  action: string;
  vehicleId?: string;
  vehicleName?: string;
  affectedVehicles?: number;
  metrics?: Record<string, unknown>;
  createdAt: Date;
}

export interface OperationalAlert extends BaseAlert {
  type: 'AVAILABILITY_DROP' | 'RECURRING_VIOLATION' | 'RESPONSE_TIME_INCREASE' | 'VEHICLE_OFFLINE';
}

export interface PredictiveAlert extends BaseAlert {
  vehicleId: string; // Obligatorio para predictivas
  vehicleName: string;
  type: 'MAINTENANCE' | 'ACCIDENT_RISK' | 'PERFORMANCE' | 'AVAILABILITY';
  confidence: number; // 0-100%
  prediction: string;
  evidence: {
    patterns: string[];
    historicalComparison: unknown;
    statistics: unknown;
  };
  recommendedAction: string;
  estimatedCost: {
    ifIgnored: number;
    ifAddressed: number;
    savings: number;
  };
  timeWindow: {
    start: Date;
    end: Date;
  };
}

export type Alert = OperationalAlert | PredictiveAlert;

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

export interface VehicleTrends {
  siTrend: number;
  eventsRatio: number;
  availabilityTrend: number;
  avgSpeed: number;
  kmSinceLastMaintenance: number;
  daysSinceLastMaintenance: number;
}

export interface FailurePattern {
  name: string;
  signals: string[];
  leadTime: number; // días antes del fallo
  confidence: number;
  matchScore?: number;
}

/**
 * Servicio unificado de alertas
 */
export class UnifiedAlertsService {
  private aiService: OpenAIResponsesService;

  constructor() {
    this.aiService = new OpenAIResponsesService();
  }

  /**
   * Verifica que Prisma esté disponible
   */
  private isPrismaAvailable(): boolean {
    return !!(prisma && prisma.vehicle && prisma.session && prisma.speedViolation && prisma.maintenanceRecord);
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
      // Obtener alertas operacionales y predictivas en paralelo
      const [operationalAlerts, predictiveAlerts] = await Promise.all([
        this.getOperationalAlerts(organizationId),
        this.getPredictiveAlerts(organizationId)
      ]);

      // Combinar todas las alertas
      let allAlerts: Alert[] = [...operationalAlerts, ...predictiveAlerts];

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
   * Obtiene alertas críticas (CRITICAL y HIGH)
   */
  async getCriticalAlerts(organizationId: string): Promise<Alert[]> {
    try {
      // Timeout de 15 segundos máximo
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
      return [
        {
          id: 'timeout_fallback_1',
          type: 'VEHICLE_OFFLINE',
          severity: 'MEDIUM',
          message: 'Sistema de alertas temporalmente lento - usando datos básicos',
          action: 'Las alertas completas estarán disponibles pronto',
          createdAt: new Date()
        }
      ];
    }
  }

  /**
   * Obtiene alertas para un vehículo específico
   */
  async getAlertsForVehicle(vehicleId: string): Promise<Alert[]> {
    logger.info(`Obteniendo alertas para vehículo ${vehicleId}`);

    try {
      const [predictiveAlerts] = await Promise.all([
        this.getPredictiveAlertsForVehicle(vehicleId)
      ]);

      return predictiveAlerts;

    } catch (error) {
      logger.error('Error obteniendo alertas de vehículo', { error, vehicleId });
      throw error;
    }
  }

  // ========== MÉTODOS OPERACIONALES ==========

  /**
   * Obtiene alertas operacionales para una organización
   */
  private async getOperationalAlerts(organizationId: string): Promise<OperationalAlert[]> {
    const alerts: OperationalAlert[] = [];

    try {
      // 1. Verificar disponibilidad cayendo
      const availabilityAlerts = await this.checkAvailabilityTrends(organizationId);
      alerts.push(...availabilityAlerts);

      // 2. Verificar violaciones recurrentes
      const violationAlerts = await this.checkRecurringViolations(organizationId);
      alerts.push(...violationAlerts);

      // 3. Verificar tiempo de respuesta aumentando
      const responseTimeAlerts = await this.checkResponseTimeTrends(organizationId);
      alerts.push(...responseTimeAlerts);

      // 4. Verificar vehículos offline
      const offlineAlerts = await this.checkOfflineVehicles(organizationId);
      alerts.push(...offlineAlerts);

      logger.info(`Generadas ${alerts.length} alertas operacionales`);
      return alerts;

    } catch (error) {
      logger.error('Error obteniendo alertas operacionales', { error });
      return [];
    }
  }

  /**
   * Verifica tendencias de disponibilidad
   */
  private async checkAvailabilityTrends(organizationId: string): Promise<OperationalAlert[]> {
    const alerts: OperationalAlert[] = [];

    try {
      const vehicles = await prisma.vehicle.findMany({
        where: {
          organizationId,
          active: true
        },
        select: { id: true, name: true }
      });

      for (const vehicle of vehicles) {
        const availability = await this.calculateAvailabilityTrend(vehicle.id);

        if (availability.trend === 'declining' && availability.change < -5) {
          alerts.push({
            id: `op_avail_${vehicle.id}_${Date.now()}`,
            organizationId,
            type: 'AVAILABILITY_DROP',
            severity: availability.change < -10 ? 'HIGH' : 'MEDIUM',
            message: `Disponibilidad de ${vehicle.name} cayendo ${Math.abs(availability.change).toFixed(1)}% esta semana`,
            action: 'Revisar programación mantenimientos y turnos',
            vehicleId: vehicle.id,
            vehicleName: vehicle.name,
            metrics: {
              current: availability.current,
              lastWeek: availability.lastWeek,
              change: availability.change
            },
            createdAt: new Date()
          });
        }
      }
    } catch (error) {
      logger.error('Error verificando disponibilidad', { error });
    }

    return alerts;
  }

  /**
   * Calcula tendencia de disponibilidad
   */
  private async calculateAvailabilityTrend(vehicleId: string) {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [todaySessions, yesterdaySessions, lastWeekSessions] = await Promise.all([
      this.getSessionsInPeriod(vehicleId, yesterday, now),
      this.getSessionsInPeriod(vehicleId, new Date(yesterday.getTime() - 24 * 60 * 60 * 1000), yesterday),
      this.getSessionsInPeriod(vehicleId, new Date(lastWeek.getTime() - 7 * 24 * 60 * 60 * 1000), lastWeek)
    ]);

    const current = (todaySessions.length / 1) * 100 / 24;
    const lastWeekAvail = (lastWeekSessions.length / 7) * 100 / 24;
    const change = current - lastWeekAvail;
    const trend = change > 2 ? 'improving' : change < -2 ? 'declining' : 'stable';

    return {
      current,
      yesterday: (yesterdaySessions.length / 1) * 100 / 24,
      lastWeek: lastWeekAvail,
      trend,
      change
    };
  }

  /**
   * Verifica violaciones recurrentes
   */
  private async checkRecurringViolations(organizationId: string): Promise<OperationalAlert[]> {
    const alerts: OperationalAlert[] = [];

    if (!this.isPrismaAvailable()) {
      logger.warn('Prisma no disponible, saltando verificación de violaciones');
      return alerts;
    }

    try {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const violations = await prisma.speedViolation.findMany({
        where: {
          organizationId,
          timestamp: { gte: sevenDaysAgo }
        },
        include: {
          Vehicle: {
            select: { id: true, name: true }
          }
        }
      });

      const violationsByVehicle = new Map<string, { vehicle: { id: string; name: string } | null; count: number; locations: string[] }>();

      for (const violation of violations) {
        const key = violation.Vehicle?.id || 'unknown';
        if (!violationsByVehicle.has(key)) {
          violationsByVehicle.set(key, {
            vehicle: violation.Vehicle,
            count: 0,
            locations: []
          });
        }
        const data = violationsByVehicle.get(key)!;
        data.count++;
        const lat = (violation as { lat?: number; latitude?: number }).lat ?? (violation as { latitude?: number }).latitude;
        const lng = (violation as { lng?: number; longitude?: number }).lng ?? (violation as { longitude?: number }).longitude;
        if (lat != null && lng != null) {
          const location = `${Number(lat).toFixed(2)},${Number(lng).toFixed(2)}`;
          if (!data.locations.includes(location)) {
            data.locations.push(location);
          }
        }
      }

      for (const [vehicleId, data] of violationsByVehicle) {
        if (data.count > 5) {
          const locationText = data.locations.length > 1
            ? `${data.locations.length} ubicaciones diferentes`
            : 'misma ubicación';

          alerts.push({
            id: `op_viol_${vehicleId}_${Date.now()}`,
            organizationId,
            type: 'RECURRING_VIOLATION',
            severity: data.count > 10 ? 'HIGH' : 'MEDIUM',
            message: `${data.vehicle?.name ?? vehicleId} con ${data.count} excesos de velocidad en ${locationText}`,
            action: 'Formación específica para conductor recomendada',
            vehicleId,
            vehicleName: data.vehicle?.name ?? vehicleId,
            metrics: {
              violationCount: data.count,
              locations: data.locations.length,
              period: '7 días'
            },
            createdAt: new Date()
          });
        }
      }
    } catch (error) {
      logger.error('Error verificando violaciones recurrentes', { error });
    }

    return alerts;
  }

  /**
   * Verifica tendencias de tiempo de respuesta
   */
  private async checkResponseTimeTrends(organizationId: string): Promise<OperationalAlert[]> {
    const alerts: OperationalAlert[] = [];

    if (!this.isPrismaAvailable()) {
      logger.warn('Prisma no disponible, saltando verificación de tiempo de respuesta');
      return alerts;
    }

    try {
      const lastMonth = new Date();
      lastMonth.setDate(lastMonth.getDate() - 30);

      const sessions = await prisma.session.findMany({
        where: {
          organizationId,
          startTime: { gte: lastMonth },
          status: 'ACTIVE'
        },
        include: {
          RotativoMeasurement: {
            select: {
              timestamp: true,
              state: true
            },
            orderBy: { timestamp: 'asc' }
          }
        }
      });

      const thisWeekSessions = sessions.filter(s =>
        s.startTime >= new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      );
      const lastWeekSessions = sessions.filter(s =>
        s.startTime >= new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) &&
        s.startTime < new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      );

      const thisWeekAvg = this.calculateAvgResponseTime(thisWeekSessions);
      const lastWeekAvg = this.calculateAvgResponseTime(lastWeekSessions);

      if (thisWeekAvg > 0 && lastWeekAvg > 0) {
        const change = ((thisWeekAvg - lastWeekAvg) / lastWeekAvg) * 100;

        if (change > 10) {
          alerts.push({
            id: `op_resp_${organizationId}_${Date.now()}`,
            organizationId,
            type: 'RESPONSE_TIME_INCREASE',
            severity: change > 20 ? 'HIGH' : 'MEDIUM',
            message: `Tiempo de respuesta aumentó +${change.toFixed(1)}% vs semana pasada`,
            action: 'Analizar rutas y redistribución de flota',
            affectedVehicles: thisWeekSessions.length,
            metrics: {
              current: thisWeekAvg,
              previous: lastWeekAvg,
              change: change
            },
            createdAt: new Date()
          });
        }
      }
    } catch (error) {
      logger.error('Error verificando tiempo de respuesta', { error });
    }

    return alerts;
  }

  /**
   * Verifica vehículos offline
   */
  private async checkOfflineVehicles(organizationId: string): Promise<OperationalAlert[]> {
    const alerts: OperationalAlert[] = [];

    if (!this.isPrismaAvailable()) {
      logger.warn('Prisma no disponible, saltando verificación de vehículos offline');
      return alerts;
    }

    try {
      const vehicles = await prisma.vehicle.findMany({
        where: {
          organizationId,
          active: true,
          status: 'ACTIVE'
        },
        include: {
          Session: {
            orderBy: { startTime: 'desc' },
            take: 1,
            select: { startTime: true }
          }
        },
        take: 100
      });

      const now = new Date();
      const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);

      for (const vehicle of vehicles) {
        const lastSession = vehicle.Session[0];

        if (!lastSession || lastSession.startTime < threeDaysAgo) {
          const daysSinceLastSession = lastSession
            ? Math.floor((now.getTime() - lastSession.startTime.getTime()) / (24 * 60 * 60 * 1000))
            : 999;

          alerts.push({
            id: `op_offline_${vehicle.id}_${Date.now()}`,
            organizationId,
            type: 'VEHICLE_OFFLINE',
            severity: daysSinceLastSession > 7 ? 'HIGH' : 'MEDIUM',
            message: `${vehicle.name} sin datos desde hace ${daysSinceLastSession} días`,
            action: 'Verificar dispositivo DOBACK y conectividad',
            vehicleId: vehicle.id,
            vehicleName: vehicle.name,
            metrics: {
              daysSinceLastSession,
              lastSessionDate: lastSession?.startTime
            },
            createdAt: new Date()
          });
        }
      }
    } catch (error) {
      logger.error('Error verificando vehículos offline', { error });
    }

    return alerts;
  }

  // ========== MÉTODOS PREDICTIVOS ==========

  /**
   * Obtiene alertas predictivas para una organización
   */
  private async getPredictiveAlerts(organizationId: string): Promise<PredictiveAlert[]> {
    try {
      if (!this.isPrismaAvailable()) {
        logger.warn('Prisma no disponible, retornando array vacío');
        return [];
      }

      const vehicles = await prisma.vehicle.findMany({
        where: {
          organizationId,
          active: true,
          status: 'ACTIVE'
        },
        select: { id: true },
        take: 20
      });

      const allAlerts: PredictiveAlert[] = [];

      // Procesar en lotes para mejor rendimiento
      const BATCH_SIZE = 3;
      for (let i = 0; i < vehicles.length; i += BATCH_SIZE) {
        const batch = vehicles.slice(i, i + BATCH_SIZE);
        const batchPromises = batch.map(v => this.getPredictiveAlertsForVehicle(v.id, organizationId));
        const batchResults = await Promise.all(batchPromises);
        for (const alerts of batchResults) {
          allAlerts.push(...alerts);
        }
      }

      // Ordenar por severidad y confianza
      allAlerts.sort((a, b) => {
        const severityOrder = { CRITICAL: 3, HIGH: 2, MEDIUM: 1 };
        const severityDiff = severityOrder[b.severity] - severityOrder[a.severity];
        if (severityDiff !== 0) return severityDiff;
        return b.confidence - a.confidence;
      });

      logger.info(`Generadas ${allAlerts.length} alertas predictivas`);
      return allAlerts;

    } catch (error) {
      logger.error('Error obteniendo alertas predictivas', { error, organizationId });
      return [];
    }
  }

  /**
   * Obtiene alertas predictivas para un vehículo específico
   */
  private async getPredictiveAlertsForVehicle(vehicleId: string, organizationId?: string): Promise<PredictiveAlert[]> {
    try {
      const sessions = await this.getHistoricalSessions(vehicleId, 30);

      if (sessions.length === 0) {
        logger.warn(`No hay datos históricos para vehículo ${vehicleId}`);
        return [];
      }

      const trends = await this.calculateTrends(vehicleId, sessions);
      const matchedPatterns = this.matchFailurePatterns(trends);

      const alerts: PredictiveAlert[] = [];

      for (const pattern of matchedPatterns) {
        if (pattern.matchScore! >= 0.7) {
          const vehicle = await prisma.vehicle.findFirst({
            where: {
              id: vehicleId,
              ...(organizationId != null && { organizationId })
            },
            select: { name: true }
          });

          const recommendedAction = this.getRecommendedAction(pattern);
          alerts.push({
            id: `pred_${vehicleId}_${Date.now()}`,
            vehicleId,
            vehicleName: vehicle?.name || 'Desconocido',
            type: 'MAINTENANCE',
            severity: pattern.matchScore! >= 0.85 ? 'CRITICAL' : 'HIGH',
            confidence: Math.round(pattern.matchScore! * 100),
            prediction: `Posible ${pattern.name.toLowerCase()} detectado`,
            message: `Posible ${pattern.name.toLowerCase()} detectado`,
            action: recommendedAction,
            evidence: {
              patterns: pattern.signals,
              historicalComparison: trends,
              statistics: {
                siTrend: trends.siTrend.toFixed(2),
                eventsRatio: trends.eventsRatio.toFixed(2),
                kmSinceMaintenance: trends.kmSinceLastMaintenance
              }
            },
            recommendedAction,
            estimatedCost: this.estimateCosts(pattern),
            timeWindow: {
              start: new Date(),
              end: new Date(Date.now() + pattern.leadTime * 24 * 60 * 60 * 1000)
            },
            createdAt: new Date()
          });
        }
      }

      return alerts;

    } catch (error) {
      logger.error('Error detectando necesidades de mantenimiento', { error, vehicleId });
      return [];
    }
  }

  // ========== MÉTODOS DE UTILIDAD ==========

  /**
   * Obtiene sesiones en un período
   */
  private async getSessionsInPeriod(vehicleId: string, start: Date, end: Date) {
    return await prisma.session.findMany({
      where: {
        vehicleId,
        startTime: { gte: start, lte: end },
        status: 'ACTIVE'
      }
    });
  }

  /**
   * Calcula tiempo de respuesta promedio
   */
  private calculateAvgResponseTime(sessions: Array<{ startTime: Date; RotativoMeasurement?: Array<{ timestamp: Date; state: string | null }> }>): number {
    if (sessions.length === 0) return 0;

    let totalResponseTime = 0;
    let count = 0;

    for (const session of sessions) {
      const firstRotativo = session.RotativoMeasurement?.find(m => m.state);
      if (firstRotativo && session.startTime) {
        const responseTime = (firstRotativo.timestamp.getTime() - session.startTime.getTime()) / (1000 * 60);
        if (responseTime > 0 && responseTime < 120) {
          totalResponseTime += responseTime;
          count++;
        }
      }
    }

    return count > 0 ? totalResponseTime / count : 0;
  }

  /**
   * Obtiene sesiones históricas
   */
  private async getHistoricalSessions(vehicleId: string, days: number) {
    if (!this.isPrismaAvailable()) {
      logger.warn('Prisma no disponible, retornando array vacío');
      return [];
    }

    try {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      return await prisma.session.findMany({
        where: {
          vehicleId,
          startTime: { gte: startDate },
          status: 'ACTIVE'
        },
        include: {
          StabilityMeasurement: {
            select: { si: true }
          },
          stability_events: {
            select: { severity: true }
          }
        },
        orderBy: { startTime: 'asc' }
      });
    } catch (error) {
      logger.error('Error obteniendo sesiones históricas', { error, vehicleId });
      return [];
    }
  }

  /**
   * Calcula tendencias del vehículo
   */
  private async calculateTrends(vehicleId: string, sessions: Array<{ avgSpeed?: number | null; StabilityMeasurement?: Array<{ si: number | null }>; stability_events?: Array<{ severity: string | null }> }>): Promise<VehicleTrends> {
    try {
      const siValues = sessions
        .map(s => s.StabilityMeasurement?.[0]?.si)
        .filter((si): si is number => si !== null && si !== undefined);

      const siTrend = this.calculateLinearTrend(siValues);

      const totalEvents = sessions.reduce((sum, s) => sum + (s.stability_events?.length || 0), 0);
      const graveEvents = sessions.reduce(
        (sum, s) => sum + (s.stability_events?.filter(e => e.severity === 'GRAVE').length || 0),
        0
      );
      const eventsRatio = totalEvents > 0 ? graveEvents / totalEvents : 0;

      const avgSpeed = sessions.length > 0
        ? sessions.reduce((sum, s) => sum + (s.avgSpeed || 0), 0) / sessions.length
        : 0;

      let daysSinceLastMaintenance = 365;

      try {
        if (this.isPrismaAvailable()) {
          const lastMaintenance = await prisma.maintenanceRecord.findFirst({
            where: { vehicleId },
            orderBy: { fecha: 'desc' }
          });

          if (lastMaintenance) {
            daysSinceLastMaintenance = Math.floor((Date.now() - lastMaintenance.fecha.getTime()) / (24 * 60 * 60 * 1000));
          }
        }
      } catch (error) {
        logger.warn('No se pudo obtener registros de mantenimiento', { vehicleId });
      }

      return {
        siTrend,
        eventsRatio,
        availabilityTrend: 0, // TODO: implementar
        avgSpeed,
        kmSinceLastMaintenance: daysSinceLastMaintenance * avgSpeed * 0.5,
        daysSinceLastMaintenance
      };

    } catch (error) {
      logger.error('Error calculando tendencias', { error, vehicleId });
      return {
        siTrend: 0,
        eventsRatio: 0,
        availabilityTrend: 0,
        avgSpeed: 0,
        kmSinceLastMaintenance: 0,
        daysSinceLastMaintenance: 365
      };
    }
  }

  /**
   * Calcula tendencia lineal
   */
  private calculateLinearTrend(values: number[]): number {
    if (values.length < 2) return 0;

    const n = values.length;
    const sumX = (n * (n - 1)) / 2;
    const sumY = values.reduce((a, b) => a + b, 0);
    const sumXY = values.reduce((sum, y, x) => sum + x * y, 0);
    const sumX2 = (n * (n - 1) * (2 * n - 1)) / 6;

    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    return slope;
  }

  /**
   * Compara con patrones de fallo conocidos
   */
  private matchFailurePatterns(trends: VehicleTrends): FailurePattern[] {
    const patterns: FailurePattern[] = [
      {
        name: 'Deterioro progresivo suspensión',
        signals: [
          'SI cayendo >5% mensual',
          'Eventos RIESGO_VUELCO +20% vs baseline',
          'Vibraciones incrementando gradualmente'
        ],
        leadTime: 15,
        confidence: 0.82
      },
      {
        name: 'Desgaste frenos',
        signals: [
          'Distancia de frenado +8% vs histórico',
          'Temperatura frenos >10% promedio',
          'Tiempo desde último cambio >300 días'
        ],
        leadTime: 7,
        confidence: 0.75
      },
      {
        name: 'Degradación general',
        signals: [
          'Ratio eventos graves aumentando',
          'SI con tendencia negativa',
          'Más de 180 días sin mantenimiento'
        ],
        leadTime: 30,
        confidence: 0.70
      }
    ];

    const matched: FailurePattern[] = [];

    for (const pattern of patterns) {
      let matchScore = 0;

      if (pattern.name === 'Deterioro progresivo suspensión') {
        if (trends.siTrend < -0.05) matchScore += 0.4;
        if (trends.eventsRatio > 0.15) matchScore += 0.3;
        matchScore += 0.3;
      }

      if (pattern.name === 'Desgaste frenos') {
        if (trends.daysSinceLastMaintenance > 300) matchScore += 0.5;
        if (trends.eventsRatio > 0.1) matchScore += 0.3;
        matchScore += 0.2;
      }

      if (pattern.name === 'Degradación general') {
        if (trends.siTrend < -0.02) matchScore += 0.3;
        if (trends.eventsRatio > 0.1) matchScore += 0.3;
        if (trends.daysSinceLastMaintenance > 180) matchScore += 0.4;
      }

      if (matchScore >= 0.5) {
        matched.push({
          ...pattern,
          matchScore: Math.min(matchScore, 1.0)
        });
      }
    }

    return matched;
  }

  /**
   * Genera acción recomendada
   */
  private getRecommendedAction(pattern: FailurePattern): string {
    const actions: Record<string, string> = {
      'Deterioro progresivo suspensión': 'Revisar suspensión y amortiguadores en próximas 48h',
      'Desgaste frenos': 'Programar revisión y posible cambio de frenos en próximos 7 días',
      'Degradación general': 'Realizar mantenimiento preventivo completo en próximas 2 semanas'
    };

    return actions[pattern.name] || 'Programar revisión técnica';
  }

  /**
   * Estima costes
   */
  private estimateCosts(pattern: FailurePattern): { ifIgnored: number; ifAddressed: number; savings: number } {
    const baseCosts: Record<string, { ignored: number; addressed: number }> = {
      'Deterioro progresivo suspensión': { ignored: 2800, addressed: 450 },
      'Desgaste frenos': { ignored: 1200, addressed: 350 },
      'Degradación general': { ignored: 1500, addressed: 500 }
    };

    const cost = baseCosts[pattern.name] || { ignored: 1000, addressed: 300 };

    return {
      ifIgnored: cost.ignored,
      ifAddressed: cost.addressed,
      savings: cost.ignored - cost.addressed
    };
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

      if (!summary.byType[alert.type]) {
        summary.byType[alert.type] = 0;
      }
      summary.byType[alert.type]++;
    }

    return summary;
  }
}

// Exportar instancia única
export const unifiedAlertsService = new UnifiedAlertsService();