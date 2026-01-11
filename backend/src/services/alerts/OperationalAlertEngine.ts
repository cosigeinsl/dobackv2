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

const logger = createLogger('OperationalAlertEngine');

export interface OperationalAlert {
  id: string;
  organizationId: string;
  type: 'AVAILABILITY_DROP' | 'RECURRING_VIOLATION' | 'RESPONSE_TIME_INCREASE' | 'VEHICLE_OFFLINE';
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  message: string;
  action: string;
  vehicleId?: string;
  vehicleName?: string;
  affectedVehicles?: number;
  metrics?: any;
  createdAt: Date;
}

interface AvailabilityTrend {
  current: number;
  yesterday: number;
  lastWeek: number;
  trend: 'improving' | 'stable' | 'declining';
  change: number;
}

/**
 * @deprecated Usar unifiedAlertsService directamente
 */
export class OperationalAlertEngine {
  /**
   * Verifica que prisma esté disponible
   */
  private isPrismaAvailable(): boolean {
    return !!(prisma && prisma.vehicle && prisma.session && prisma.SpeedViolation);
  }

  /**
   * Monitorea la salud de la flota y genera alertas operacionales
   */
  async monitorFleetHealth(organizationId: string): Promise<OperationalAlert[]> {
    const startTime = Date.now();
    logger.info(`Monitoreando salud de flota para organización ${organizationId}`);

    const alerts: OperationalAlert[] = [];

    try {
      // 1. Verificar disponibilidad cayendo
      logger.debug('Verificando tendencias de disponibilidad...');
      const availabilityStart = Date.now();
      const availabilityAlerts = await this.checkAvailabilityTrends(organizationId);
      logger.debug(`Disponibilidad verificada en ${Date.now() - availabilityStart}ms`);
      alerts.push(...availabilityAlerts);

      // 2. Verificar excesos de velocidad recurrentes
      logger.debug('Verificando violaciones recurrentes...');
      const violationsStart = Date.now();
      const violationAlerts = await this.checkRecurringViolations(organizationId);
      logger.debug(`Violaciones verificadas en ${Date.now() - violationsStart}ms`);
      alerts.push(...violationAlerts);

      // 3. Verificar tiempo de respuesta aumentando
      logger.debug('Verificando tiempo de respuesta...');
      const responseStart = Date.now();
      const responseTimeAlerts = await this.checkResponseTimeTrends(organizationId);
      logger.debug(`Tiempo de respuesta verificado en ${Date.now() - responseStart}ms`);
      alerts.push(...responseTimeAlerts);

      // 4. Verificar vehículos offline
      logger.debug('Verificando vehículos offline...');
      const offlineStart = Date.now();
      const offlineAlerts = await this.checkOfflineVehicles(organizationId);
      logger.debug(`Vehículos offline verificados en ${Date.now() - offlineStart}ms`);
      alerts.push(...offlineAlerts);

      const totalTime = Date.now() - startTime;
      logger.info(`Generadas ${alerts.length} alertas operacionales para ${organizationId} en ${totalTime}ms`);
      return alerts;

    } catch (error) {
      logger.error('Error monitoreando salud de flota', { error, organizationId });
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
   * Calcula tendencia de disponibilidad de un vehículo
   */
  private async calculateAvailabilityTrend(vehicleId: string): Promise<AvailabilityTrend> {
    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Obtener sesiones por período
    const [todaySessions, yesterdaySessions, lastWeekSessions] = await Promise.all([
      this.getSessionsInPeriod(vehicleId, yesterday, now),
      this.getSessionsInPeriod(vehicleId, new Date(yesterday.getTime() - 24 * 60 * 60 * 1000), yesterday),
      this.getSessionsInPeriod(vehicleId, new Date(lastWeek.getTime() - 7 * 24 * 60 * 60 * 1000), lastWeek)
    ]);

    // Calcular disponibilidad (sesiones activas / días * 24)
    const current = (todaySessions.length / 1) * 100 / 24; // Simplificado
    const yesterdayAvail = (yesterdaySessions.length / 1) * 100 / 24;
    const lastWeekAvail = (lastWeekSessions.length / 7) * 100 / 24;

    const change = current - lastWeekAvail;
    const trend = change > 2 ? 'improving' : change < -2 ? 'declining' : 'stable';

    return {
      current,
      yesterday: yesterdayAvail,
      lastWeek: lastWeekAvail,
      trend,
      change
    };
  }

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
   * Verifica violaciones de velocidad recurrentes
   */
  private async checkRecurringViolations(organizationId: string): Promise<OperationalAlert[]> {
    const alerts: OperationalAlert[] = [];

    try {
      // Verificar que prisma esté disponible
      if (!this.isPrismaAvailable()) {
        logger.warn('Prisma no disponible, saltando verificación de violaciones');
        return alerts;
      }
      // Obtener violaciones de los últimos 7 días
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const violations = await prisma.SpeedViolation.findMany({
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

      // Agrupar por vehículo y ubicación aproximada
      const violationsByVehicle = new Map<string, { vehicle: any; count: number; locations: string[] }>();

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
        // Simplificación: agrupar por coordenadas redondeadas
        if (violation.lat && violation.lng) {
          const location = `${violation.lat.toFixed(2)},${violation.lng.toFixed(2)}`;
          if (!data.locations.includes(location)) {
            data.locations.push(location);
          }
        }
      }

      // Generar alertas para vehículos con más de 5 violaciones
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
            message: `${data.vehicle.name} con ${data.count} excesos de velocidad en ${locationText}`,
            action: 'Formación específica para conductor recomendada',
            vehicleId,
            vehicleName: data.vehicle.name,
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

    try {
      // Verificar que prisma esté disponible
      if (!this.isPrismaAvailable()) {
        logger.warn('Prisma no disponible, saltando verificación de tiempo de respuesta');
        return alerts;
      }
      // Obtener sesiones del último mes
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

      // Calcular tiempo de respuesta promedio por período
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
   * Calcula tiempo de respuesta promedio (simplificado)
   */
  private calculateAvgResponseTime(sessions: any[]): number {
    if (sessions.length === 0) return 0;

    let totalResponseTime = 0;
    let count = 0;

    for (const session of sessions) {
      // Encontrar primer momento con rotativo encendido (simplificación: cualquier estado)
      const firstRotativo = session.RotativoMeasurement?.find((m: any) => m.state);
      if (firstRotativo && session.startTime) {
        const responseTime = (firstRotativo.timestamp.getTime() - session.startTime.getTime()) / (1000 * 60); // minutos
        if (responseTime > 0 && responseTime < 120) { // Filtrar outliers
          totalResponseTime += responseTime;
          count++;
        }
      }
    }

    return count > 0 ? totalResponseTime / count : 0;
  }

  /**
   * Verifica vehículos offline
   */
  private async checkOfflineVehicles(organizationId: string): Promise<OperationalAlert[]> {
    const alerts: OperationalAlert[] = [];

    try {
      // Verificar que prisma esté disponible
      if (!this.isPrismaAvailable()) {
        logger.warn('Prisma no disponible, saltando verificación de vehículos offline');
        return alerts;
      }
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
        take: 100 // Limitar a 100 vehículos para evitar timeouts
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
}
