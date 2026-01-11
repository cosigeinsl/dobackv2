/**
 * ⚠️ DEPRECATED - Usar UnifiedAlertsService
 *
 * Este servicio se mantiene solo por retrocompatibilidad
 * Todas las nuevas implementaciones deben usar UnifiedAlertsService
 *
 * @deprecated Usar unifiedAlertsService desde v2.0.0 (2026-01-11)
 */

import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';
import { OpenAIResponsesService } from '../OpenAIResponsesService';

const logger = createLogger('PredictiveAlertEngine');

export interface PredictiveAlert {
  id: string;
  vehicleId: string;
  vehicleName: string;
  type: 'MAINTENANCE' | 'ACCIDENT_RISK' | 'PERFORMANCE' | 'AVAILABILITY';
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  confidence: number; // 0-100%
  prediction: string;
  evidence: {
    patterns: string[];
    historicalComparison: any;
    statistics: any;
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
  createdAt: Date;
}

interface FailurePattern {
  name: string;
  signals: string[];
  leadTime: number; // días antes del fallo
  confidence: number;
  matchScore?: number;
}

interface VehicleTrends {
  siTrend: number; // slope (positivo=mejorando, negativo=deteriorando)
  eventsRatio: number; // eventos graves / total
  availabilityTrend: number;
  avgSpeed: number;
  kmSinceLastMaintenance: number;
  daysSinceLastMaintenance: number;
}

/**
 * @deprecated Usar unifiedAlertsService directamente
 */
export class PredictiveAlertEngine {
  private aiService: OpenAIResponsesService;

  constructor() {
    this.aiService = new OpenAIResponsesService();
  }

  /**
   * Verifica que prisma esté disponible
   */
  private isPrismaAvailable(): boolean {
    return !!(prisma && prisma.session && prisma.maintenanceRecord);
  }

  /**
   * Detecta necesidades de mantenimiento predictivo para un vehículo
   */
  async detectMaintenanceNeeds(vehicleId: string): Promise<PredictiveAlert[]> {
    logger.info(`Analizando necesidades de mantenimiento para vehículo ${vehicleId}`);

    try {
      // 1. Obtener datos históricos (últimos 30 días para mejor rendimiento)
      const sessions = await this.getHistoricalSessions(vehicleId, 30);
      
      if (sessions.length === 0) {
        logger.warn(`No hay datos históricos para vehículo ${vehicleId}`);
        return [];
      }

      // 2. Calcular tendencias
      const trends = await this.calculateTrends(vehicleId, sessions);

      // 3. Comparar con patrones conocidos de fallo
      const matchedPatterns = this.matchFailurePatterns(trends);

      // 4. Generar alertas para patrones con alta confianza
      const alerts: PredictiveAlert[] = [];

      for (const pattern of matchedPatterns) {
        if (pattern.matchScore! >= 0.7) {
          const vehicle = await prisma.vehicle.findUnique({
            where: { id: vehicleId },
            select: { name: true }
          });

          alerts.push({
            id: `pred_${vehicleId}_${Date.now()}`,
            vehicleId,
            vehicleName: vehicle?.name || 'Desconocido',
            type: 'MAINTENANCE',
            severity: pattern.matchScore! >= 0.85 ? 'CRITICAL' : 'HIGH',
            confidence: Math.round(pattern.matchScore! * 100),
            prediction: `Posible ${pattern.name.toLowerCase()} detectado`,
            evidence: {
              patterns: pattern.signals,
              historicalComparison: trends,
              statistics: {
                siTrend: trends.siTrend.toFixed(2),
                eventsRatio: trends.eventsRatio.toFixed(2),
                kmSinceMaintenance: trends.kmSinceLastMaintenance
              }
            },
            recommendedAction: this.getRecommendedAction(pattern),
            estimatedCost: this.estimateCosts(pattern),
            timeWindow: {
              start: new Date(),
              end: new Date(Date.now() + pattern.leadTime * 24 * 60 * 60 * 1000)
            },
            createdAt: new Date()
          });
        }
      }

      logger.info(`Generadas ${alerts.length} alertas predictivas para ${vehicleId}`);
      return alerts;

    } catch (error) {
      logger.error('Error detectando necesidades de mantenimiento', { error, vehicleId });
      return [];
    }
  }

  /**
   * Detecta necesidades de mantenimiento para toda la flota de una organización
   */
  async detectFleetMaintenanceNeeds(organizationId: string): Promise<PredictiveAlert[]> {
    const startTime = Date.now();
    logger.info(`Analizando necesidades de mantenimiento para organización ${organizationId}`);

    try {
      // Verificar que prisma esté disponible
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
        take: 20 // Limitar a 20 vehículos para rendimiento óptimo
      });

      logger.debug(`Encontrados ${vehicles.length} vehículos para analizar`);

      const allAlerts: PredictiveAlert[] = [];

      // Analizar cada vehículo en lotes para evitar sobrecargar la BD
      logger.debug('Analizando vehículos en lotes...');
      const analysisStart = Date.now();
      const BATCH_SIZE = 3; // Procesar de 3 en 3 para mejor rendimiento
      const alertsArrays: PredictiveAlert[][] = [];

      for (let i = 0; i < vehicles.length; i += BATCH_SIZE) {
        const batch = vehicles.slice(i, i + BATCH_SIZE);
        const batchPromises = batch.map(v => this.detectMaintenanceNeeds(v.id));
        const batchResults = await Promise.all(batchPromises);
        alertsArrays.push(...batchResults);
        logger.debug(`Procesado lote ${Math.floor(i/BATCH_SIZE) + 1}/${Math.ceil(vehicles.length/BATCH_SIZE)}`);
      }
      logger.debug(`Análisis completado en ${Date.now() - analysisStart}ms`);

      for (const alerts of alertsArrays) {
        allAlerts.push(...alerts);
      }

      // Ordenar por severidad y confianza
      allAlerts.sort((a, b) => {
        const severityOrder = { CRITICAL: 3, HIGH: 2, MEDIUM: 1 };
        const severityDiff = severityOrder[b.severity] - severityOrder[a.severity];
        if (severityDiff !== 0) return severityDiff;
        return b.confidence - a.confidence;
      });

      const totalTime = Date.now() - startTime;
      logger.info(`Generadas ${allAlerts.length} alertas predictivas para organización ${organizationId} en ${totalTime}ms`);
      return allAlerts;

    } catch (error) {
      logger.error('Error detectando necesidades de mantenimiento de flota', { error, organizationId });
      return [];
    }
  }

  /**
   * Obtiene sesiones históricas de un vehículo
   */
  private async getHistoricalSessions(vehicleId: string, days: number) {
    try {
      // Verificar que prisma esté disponible
      if (!this.isPrismaAvailable()) {
        logger.warn('Prisma no disponible, retornando array vacío');
        return [];
      }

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
            select: {
              si: true
            }
          },
          stability_events: {
            select: {
              severity: true
            }
          }
        },
        orderBy: { startTime: 'asc' }
      });
    } catch (error) {
      logger.error('Error obteniendo sesiones históricas', { error, vehicleId });
      return []; // Retornar array vacío en caso de error
    }
  }

  /**
   * Calcula tendencias clave del vehículo
   */
  private async calculateTrends(vehicleId: string, sessions: any[]): Promise<VehicleTrends> {
    try {
      // Calcular tendencia SI (regresión lineal simple)
      const siValues = sessions
        .map(s => s.StabilityMeasurement?.[0]?.si)
        .filter(si => si !== null && si !== undefined);

      const siTrend = this.calculateLinearTrend(siValues);

      // Calcular ratio de eventos graves
      const totalEvents = sessions.reduce((sum, s) => sum + (s.stability_events?.length || 0), 0);
      const graveEvents = sessions.reduce(
        (sum, s) => sum + (s.stability_events?.filter(e => e.severity === 'GRAVE').length || 0),
        0
      );
      const eventsRatio = totalEvents > 0 ? graveEvents / totalEvents : 0;

      // Calcular disponibilidad (simulado - necesitarías el cálculo real)
      const availabilityTrend = 0; // TODO: implementar cuando tengas KPIs de disponibilidad

      // Velocidad promedio
      const avgSpeed = sessions.length > 0
        ? sessions.reduce((sum, s) => sum + (s.avgSpeed || 0), 0) / sessions.length
        : 0;

      // Días desde último mantenimiento
      let daysSinceLastMaintenance = 365; // Valor por defecto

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
        availabilityTrend,
        avgSpeed,
        kmSinceLastMaintenance: daysSinceLastMaintenance * avgSpeed * 0.5, // Estimación
        daysSinceLastMaintenance
      };
    } catch (error) {
      logger.error('Error calculando tendencias', { error, vehicleId });
      // Retornar valores por defecto en caso de error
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
   * Calcula tendencia lineal simple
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
   * Compara tendencias con patrones conocidos de fallo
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

      // Deterioro suspensión
      if (pattern.name === 'Deterioro progresivo suspensión') {
        if (trends.siTrend < -0.05) matchScore += 0.4; // SI cayendo
        if (trends.eventsRatio > 0.15) matchScore += 0.3; // Muchos eventos graves
        matchScore += 0.3; // Base score
      }

      // Desgaste frenos
      if (pattern.name === 'Desgaste frenos') {
        if (trends.daysSinceLastMaintenance > 300) matchScore += 0.5;
        if (trends.eventsRatio > 0.1) matchScore += 0.3;
        matchScore += 0.2;
      }

      // Degradación general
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
   * Genera acción recomendada según patrón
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
   * Estima costes de ignorar vs atender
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
}
