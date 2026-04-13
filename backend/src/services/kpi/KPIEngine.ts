/**
 * KPIEngine — Motor principal de cálculo de KPIs
 * 
 * Consolida la lógica de cálculo de KPIs en un solo lugar.
 * Reemplaza los múltiples servicios dispersos.
 * 
 * @module services/kpi/KPIEngine
 */

import { prisma } from '../../lib/prisma';
import { createLogger } from '../../utils/logger';
import { kpiCacheService } from './KPICacheService';

const logger = createLogger('KPIEngine');

export interface KPIResult {
  vehicleId: string;
  date: string;
  metrics: {
    totalDistance: number;
    totalDrivingTime: number;
    avgSpeed: number;
    maxSpeed: number;
    fuelEfficiency: number;
    safetyScore: number;
    stabilityScore: number;
  };
}

export class KPIEngine {
  /**
   * Calcula KPIs para un vehículo en una fecha específica
   */
  async calculateForVehicle(
    vehicleId: string,
    date: Date
  ): Promise<KPIResult> {
    const cacheKey = `kpi:${vehicleId}:${date.toISOString().split('T')[0]}`;
    
    // Check cache first
    const cached = await kpiCacheService.get<KPIResult>(cacheKey);
    if (cached) {
      logger.debug('KPI cache hit', { vehicleId, date });
      return cached;
    }

    logger.info('Calculating KPIs', { vehicleId, date });

    // Get sessions for the date
    const sessions = await prisma.session.findMany({
      where: {
        vehicleId,
        startTime: {
          gte: new Date(date.setHours(0, 0, 0, 0)),
          lt: new Date(date.setHours(23, 59, 59, 999)),
        },
        type: { not: 'TRAINING' }, // Exclude training sessions
      },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        vehicleId: true,
        organizationId: true,
      },
    });

    // Calculate metrics
    const metrics = this.computeMetrics(sessions);

    const result: KPIResult = {
      vehicleId,
      date: date.toISOString().split('T')[0],
      metrics,
    };

    // Cache for 1 hour
    await kpiCacheService.set(cacheKey, result, 3600);

    return result;
  }

  /**
   * Calcula métricas agregadas de las sesiones
   */
  computeMetrics(sessions: any[]): KPIResult['metrics'] {
    let totalDistance = 0;
    let totalDrivingTime = 0;
    let maxSpeed = 0;
    let speedSum = 0;
    let speedCount = 0;
    let stabilityEvents = 0;

    for (const session of sessions) {
      // Distance from GPS points
      if (session.gpsPoints && session.gpsPoints.length > 1) {
        totalDistance += this.calculateDistance(session.gpsPoints);
      }

      // Driving time
      if (session.startTime && session.endTime) {
        const duration = new Date(session.endTime).getTime() - 
                        new Date(session.startTime).getTime();
        totalDrivingTime += duration / 1000 / 60; // Convert to minutes
      }

      // Speed metrics
      if (session.gpsPoints) {
        for (const point of session.gpsPoints) {
          if (point.speed !== null && point.speed !== undefined) {
            maxSpeed = Math.max(maxSpeed, point.speed);
            speedSum += point.speed;
            speedCount++;
          }
        }
      }

      // Stability events count
      if (session.stabilityEvents) {
        stabilityEvents += session.stabilityEvents.length;
      }
    }

    const avgSpeed = speedCount > 0 ? speedSum / speedCount : 0;

    return {
      totalDistance: Math.round(totalDistance * 100) / 100, // km
      totalDrivingTime: Math.round(totalDrivingTime * 100) / 100, // minutes
      avgSpeed: Math.round(avgSpeed * 100) / 100, // km/h
      maxSpeed: Math.round(maxSpeed * 100) / 100, // km/h
      fuelEfficiency: this.calculateFuelEfficiency(totalDistance, totalDrivingTime),
      safetyScore: this.calculateSafetyScore(stabilityEvents, totalDistance),
      stabilityScore: this.calculateStabilityScore(stabilityEvents, sessions.length),
    };
  }

  /**
   * Calcula distancia total desde puntos GPS
   */
  calculateDistance(gpsPoints: any[]): number {
    let distance = 0;
    for (let i = 1; i < gpsPoints.length; i++) {
      const prev = gpsPoints[i - 1];
      const curr = gpsPoints[i];
      distance += this.haversine(
        prev.latitude, prev.longitude,
        curr.latitude, curr.longitude
      );
    }
    return distance / 1000; // Convert to km
  }

  /**
   * Fórmula de Haversine para distancia entre dos puntos
   */
  haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000; // Earth radius in meters
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  toRad(deg: number): number {
    return deg * (Math.PI / 180);
  }

  /**
   * Calcula eficiencia de combustible (estimación)
   */
  calculateFuelEfficiency(distance: number, timeMinutes: number): number {
    if (distance === 0 || timeMinutes === 0) return 0;
    // Estimación: 30L/100km para camiones
    const fuelUsed = (distance / 100) * 30;
    return Math.round((distance / fuelUsed) * 100) / 100; // km per liter
  }

  /**
   * Calcula score de seguridad (0-100)
   */
  calculateSafetyScore(events: number, distance: number): number {
    if (distance === 0) return 100;
    const eventsPerKm = events / distance;
    // Base 100, penalty per event per km
    const score = 100 - (eventsPerKm * 10);
    return Math.max(0, Math.min(100, Math.round(score)));
  }

  /**
   * Calcula score de estabilidad (0-100)
   */
  calculateStabilityScore(events: number, sessionCount: number): number {
    if (sessionCount === 0) return 100;
    const eventsPerSession = events / sessionCount;
    // Base 100, penalty per event per session
    const score = 100 - (eventsPerSession * 5);
    return Math.max(0, Math.min(100, Math.round(score)));
  }
}

export const kpiEngine = new KPIEngine();
