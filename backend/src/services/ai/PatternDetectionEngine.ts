/**
 * PatternDetectionEngine - Motor de detección de patrones en datos vehiculares
 * 
 * Analiza las 34.1M+ mediciones reales para detectar:
 * - Patrones temporales (hora del día, día de semana)
 * - Patrones geográficos (zonas de riesgo)
 * - Correlaciones entre sensores
 * - Anomalías y outliers
 * - Tendencias de deterioro
 * 
 * Usa OpenAI para generar insights naturales a partir de estadísticas calculadas.
 */

import { logger } from '../../utils/logger';
import { prisma } from '../../lib/prisma';
import { OpenAIResponsesService } from '../OpenAIResponsesService';

const aiService = new OpenAIResponsesService();

// ==================== TIPOS ====================

export interface PatternInput {
  organizationId: string;
  vehicleId?: string;
  startDate?: Date;
  endDate?: Date;
  sampleSize?: number; // Default: 10000
}

export interface TemporalPattern {
  hour: number;
  avgAccMag: number;
  eventCount: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

export interface GeographicPattern {
  lat: number;
  lon: number;
  radius: number;
  eventCount: number;
  avgSeverity: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

export interface SensorCorrelation {
  sensorA: string;
  sensorB: string;
  correlation: number;
  interpretation: string;
}

export interface Anomaly {
  measurementId: string;
  timestamp: Date;
  sensor: string;
  value: number;
  expectedRange: [number, number];
  deviationSigma: number;
}

export interface DeteriorationTrend {
  sensor: string;
  startDate: Date;
  endDate: Date;
  slope: number; // Units per day
  rSquared: number; // Goodness of fit
  interpretation: string;
}

export interface PatternDetectionResult {
  id: string;
  organizationId: string;
  vehicleId?: string;
  analysisDate: Date;
  dateRange: { start: Date; end: Date };
  sampleSize: number;
  
  // Resumen estadístico
  statistics: {
    totalMeasurements: number;
    analyzedMeasurements: number;
    avgAccMagnitude: number;
    stdAccMagnitude: number;
    maxAccMagnitude: number;
    avgTemperature: number;
    eventRate: number; // events per 1000 measurements
  };
  
  // Patrones detectados
  temporalPatterns: TemporalPattern[];
  geographicPatterns: GeographicPattern[];
  sensorCorrelations: SensorCorrelation[];
  anomalies: Anomaly[];
  deteriorationTrends: DeteriorationTrend[];
  
  // Insights generados por IA
  aiInsights: {
    summary: string;
    riskAssessment: string;
    recommendations: string[];
    confidenceLevel: 'low' | 'medium' | 'high';
  };
  
  // Metadata
  processingTimeMs: number;
  model: string;
}

// ==================== ENGINE ====================

export class PatternDetectionEngine {
  
  /**
   * Detecta patrones en datos de estabilidad de una organización/vehículo
   */
  async detectPatterns(input: PatternInput): Promise<PatternDetectionResult> {
    const startTime = Date.now();
    
    logger.info('[PatternDetectionEngine] Iniciando análisis', {
      organizationId: input.organizationId,
      vehicleId: input.vehicleId,
      dateRange: { start: input.startDate, end: input.endDate }
    });
    
    // 1. Obtener estadísticas básicas
    const stats = await this.calculateStatistics(input);
    
    // 2. Detectar patrones temporales
    const temporalPatterns = await this.detectTemporalPatterns(input);
    
    // 3. Detectar patrones geográficos (si hay GPS)
    const geographicPatterns = await this.detectGeographicPatterns(input);
    
    // 4. Calcular correlaciones entre sensores
    const sensorCorrelations = await this.calculateSensorCorrelations(input);
    
    // 5. Detectar anomalías
    const anomalies = await this.detectAnomalies(input, stats);
    
    // 6. Detectar tendencias de deterioro
    const deteriorationTrends = await this.detectDeteriorationTrends(input);
    
    // 7. Generar insights con IA
    const aiInsights = await this.generateAIInsights({
      statistics: stats,
      temporalPatterns,
      geographicPatterns,
      sensorCorrelations,
      anomalies,
      deteriorationTrends
    });
    
    const processingTimeMs = Date.now() - startTime;
    
    return {
      id: `pattern-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      organizationId: input.organizationId,
      vehicleId: input.vehicleId,
      analysisDate: new Date(),
      dateRange: {
        start: input.startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
        end: input.endDate || new Date()
      },
      sampleSize: stats.analyzedMeasurements,
      statistics: stats,
      temporalPatterns,
      geographicPatterns,
      sensorCorrelations,
      anomalies,
      deteriorationTrends,
      aiInsights,
      processingTimeMs,
      model: 'gpt-4o'
    };
  }
  
  // ==================== CÁLCULOS ESTADÍSTICOS ====================
  
  private async calculateStatistics(input: PatternInput) {
    const where = this.buildWhereClause(input);
    
    // Contar total de mediciones
    const totalCount = await prisma.stabilityMeasurement.count({ where });
    
    // Obtener muestra para cálculos
    const sampleSize = input.sampleSize || 10000;
    const sample = await prisma.stabilityMeasurement.findMany({
      where,
      take: sampleSize,
      orderBy: { timestamp: 'desc' },
      select: {
        accmag: true,
        temperature: true,
        isDRSHigh: true,
        isLTRCritical: true,
        isLateralGForceHigh: true
      }
    });
    
    // Calcular estadísticas
    const accMags = sample.map(m => m.accmag);
    const temps = sample.filter(m => m.temperature != null).map(m => m.temperature!);
    
    const avgAccMagnitude = this.mean(accMags);
    const stdAccMagnitude = this.stdDev(accMags);
    const maxAccMagnitude = Math.max(...accMags);
    const avgTemperature = temps.length > 0 ? this.mean(temps) : 0;
    
    // Contar eventos
    const eventCount = sample.filter(m => 
      m.isDRSHigh || m.isLTRCritical || m.isLateralGForceHigh
    ).length;
    
    return {
      totalMeasurements: totalCount,
      analyzedMeasurements: sample.length,
      avgAccMagnitude,
      stdAccMagnitude,
      maxAccMagnitude,
      avgTemperature,
      eventRate: (eventCount / sample.length) * 1000
    };
  }
  
  private async detectTemporalPatterns(input: PatternInput): Promise<TemporalPattern[]> {
    const where = this.buildWhereClause(input);
    
    // Agrupar por hora del día usando SQL
    const hourlyData = await prisma.$queryRaw<Array<{
      hour: number;
      count: bigint;
      avg_accmag: number;
      event_count: bigint;
    }>>`
      SELECT 
        EXTRACT(HOUR FROM timestamp) as hour,
        COUNT(*) as count,
        AVG(accmag) as avg_accmag,
        SUM(CASE WHEN "isDRSHigh" OR "isLTRCritical" OR "isLateralGForceHigh" THEN 1 ELSE 0 END) as event_count
      FROM "StabilityMeasurement"
      WHERE ${this.buildWhereSQL(where)}
      GROUP BY EXTRACT(HOUR FROM timestamp)
      ORDER BY hour
    `;
    
    return hourlyData.map(d => ({
      hour: Number(d.hour),
      avgAccMag: Number(d.avg_accmag),
      eventCount: Number(d.event_count),
      riskLevel: this.calculateRiskLevel(Number(d.event_count) / Number(d.count))
    }));
  }
  
  private async detectGeographicPatterns(input: PatternInput): Promise<GeographicPattern[]> {
    // Obtener eventos con coordenadas GPS
    const events = await prisma.stability_events.findMany({
      where: {
        Session: { organizationId: input.organizationId },
        ...(input.vehicleId ? { Session: { vehicleId: input.vehicleId } } : {}),
        ...(input.startDate ? { timestamp: { gte: input.startDate } } : {}),
        ...(input.endDate ? { timestamp: { lte: input.endDate } } : {})
      },
      take: 5000,
      select: {
        lat: true,
        lon: true,
        severity: true
      }
    });
    
    if (events.length === 0) return [];
    
    // Clustering simple por proximidad (grid-based)
    const gridSize = 0.001; // ~100m
    const clusters = new Map<string, { lats: number[]; lons: number[]; severities: number[] }>();
    
    for (const event of events) {
      if (!event.lat || !event.lon) continue;
      
      const gridKey = `${Math.round(event.lat / gridSize)}_${Math.round(event.lon / gridSize)}`;
      const cluster = clusters.get(gridKey) || { lats: [], lons: [], severities: [] };
      cluster.lats.push(event.lat);
      cluster.lons.push(event.lon);
      cluster.severities.push(this.severityToNumber(event.severity || 'LOW'));
      clusters.set(gridKey, cluster);
    }
    
    // Convertir clusters a patrones geográficos
    return Array.from(clusters.entries())
      .filter(([_, c]) => c.lats.length >= 3) // Mínimo 3 eventos
      .map(([_, c]) => ({
        lat: this.mean(c.lats),
        lon: this.mean(c.lons),
        radius: 100, // metros
        eventCount: c.lats.length,
        avgSeverity: this.mean(c.severities),
        riskLevel: this.calculateRiskLevelFromSeverity(this.mean(c.severities))
      }))
      .sort((a, b) => b.eventCount - a.eventCount)
      .slice(0, 20); // Top 20 zonas
  }
  
  private async calculateSensorCorrelations(input: PatternInput): Promise<SensorCorrelation[]> {
    const where = this.buildWhereClause(input);
    
    const sample = await prisma.stabilityMeasurement.findMany({
      where,
      take: 5000,
      select: {
        ax: true,
        ay: true,
        az: true,
        gx: true,
        gy: true,
        gz: true,
        accmag: true,
        roll: true,
        pitch: true,
        yaw: true
      }
    });
    
    const sensors = ['ax', 'ay', 'az', 'gx', 'gy', 'gz', 'accmag', 'roll', 'pitch', 'yaw'];
    const correlations: SensorCorrelation[] = [];
    
    // Calcular correlaciones entre pares de sensores
    for (let i = 0; i < sensors.length; i++) {
      for (let j = i + 1; j < sensors.length; j++) {
        const sensorA = sensors[i];
        const sensorB = sensors[j];
        
        const valuesA = sample.map(m => (m as any)[sensorA] ?? 0);
        const valuesB = sample.map(m => (m as any)[sensorB] ?? 0);
        
        const correlation = this.pearsonCorrelation(valuesA, valuesB);
        
        // Solo reportar correlaciones significativas (|r| > 0.5)
        if (Math.abs(correlation) > 0.5) {
          correlations.push({
            sensorA,
            sensorB,
            correlation,
            interpretation: this.interpretCorrelation(sensorA, sensorB, correlation)
          });
        }
      }
    }
    
    return correlations.sort((a, b) => Math.abs(b.correlation) - Math.abs(a.correlation));
  }
  
  private async detectAnomalies(input: PatternInput, stats: any): Promise<Anomaly[]> {
    const where = this.buildWhereClause(input);
    
    // Buscar mediciones que exceden 3 sigma
    const threshold = stats.avgAccMagnitude + 3 * stats.stdAccMagnitude;
    
    const anomalies = await prisma.stabilityMeasurement.findMany({
      where: {
        ...where,
        accmag: { gt: threshold }
      },
      take: 100,
      orderBy: { accmag: 'desc' },
      select: {
        id: true,
        timestamp: true,
        accmag: true,
        ax: true,
        ay: true,
        az: true
      }
    });
    
    return anomalies.map(m => ({
      measurementId: m.id,
      timestamp: m.timestamp,
      sensor: 'accmag',
      value: m.accmag,
      expectedRange: [
        stats.avgAccMagnitude - 2 * stats.stdAccMagnitude,
        stats.avgAccMagnitude + 2 * stats.stdAccMagnitude
      ] as [number, number],
      deviationSigma: (m.accmag - stats.avgAccMagnitude) / stats.stdAccMagnitude
    }));
  }
  
  private async detectDeteriorationTrends(input: PatternInput): Promise<DeteriorationTrend[]> {
    // Obtener promedios diarios de accmag
    const dailyAverages = await prisma.$queryRaw<Array<{
      date: Date;
      avg_accmag: number;
    }>>`
      SELECT 
        DATE(timestamp) as date,
        AVG(accmag) as avg_accmag
      FROM "StabilityMeasurement"
      WHERE ${this.buildWhereSQL(this.buildWhereClause(input))}
      GROUP BY DATE(timestamp)
      ORDER BY date
      LIMIT 90
    `;
    
    if (dailyAverages.length < 10) return [];
    
    // Regresión lineal simple
    const x = dailyAverages.map((_, i) => i);
    const y = dailyAverages.map(d => Number(d.avg_accmag));
    
    const slope = this.linearRegressionSlope(x, y);
    const rSquared = this.linearRegressionRSquared(x, y);
    
    // Solo reportar si hay tendencia significativa
    if (Math.abs(slope) < 0.01 || rSquared < 0.3) return [];
    
    return [{
      sensor: 'accmag',
      startDate: dailyAverages[0].date,
      endDate: dailyAverages[dailyAverages.length - 1].date,
      slope,
      rSquared,
      interpretation: slope > 0 
        ? 'Tendencia al alza en magnitud de aceleración - posible deterioro mecánico'
        : 'Tendencia a la baja en magnitud de aceleración - mejora o cambio de conducta'
    }];
  }
  
  // ==================== AI INSIGHTS ====================

  private async generateAIInsights(data: {
    statistics: any;
    temporalPatterns: TemporalPattern[];
    geographicPatterns: GeographicPattern[];
    sensorCorrelations: SensorCorrelation[];
    anomalies: Anomaly[];
    deteriorationTrends: DeteriorationTrend[];
  }): Promise<PatternDetectionResult['aiInsights']> {
    
    const prompt = `Analiza estos patrones detectados en datos de telemetría vehicular y genera insights accionables:

## Estadísticas Generales
- Total mediciones: ${data.statistics.totalMeasurements.toLocaleString()}
- Magnitud aceleración promedio: ${data.statistics.avgAccMagnitude.toFixed(3)} g
- Desviación estándar: ${data.statistics.stdAccMagnitude.toFixed(3)} g
- Máximo registrado: ${data.statistics.maxAccMagnitude.toFixed(3)} g
- Tasa de eventos: ${data.statistics.eventRate.toFixed(2)} eventos/1000 mediciones

## Patrones Temporales (hora del día)
${data.temporalPatterns.slice(0, 5).map(p => 
  `- Hora ${p.hour}:00 - AccMag: ${p.avgAccMag.toFixed(3)}g, Eventos: ${p.eventCount}, Riesgo: ${p.riskLevel}`
).join('\n')}

## Zonas de Riesgo Geográficas
${data.geographicPatterns.slice(0, 5).map(p => 
  `- (${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}) - ${p.eventCount} eventos, Severidad: ${p.avgSeverity.toFixed(2)}`
).join('\n')}

## Correlaciones de Sensores Significativas
${data.sensorCorrelations.slice(0, 5).map(c => 
  `- ${c.sensorA} ↔ ${c.sensorB}: r=${c.correlation.toFixed(3)} - ${c.interpretation}`
).join('\n')}

## Anomalías Detectadas
${data.anomalies.slice(0, 5).map(a => 
  `- ${a.timestamp.toISOString()}: ${a.value.toFixed(3)}g (${a.deviationSigma.toFixed(1)}σ)`
).join('\n')}

## Tendencias de Deterioro
${data.deteriorationTrends.map(t => 
  `- ${t.sensor}: slope=${t.slope.toFixed(4)}/día, R²=${t.rSquared.toFixed(3)} - ${t.interpretation}`
).join('\n') || 'Ninguna tendencia significativa detectada'}

Genera un análisis que incluya:
1. **Resumen Ejecutivo** (2-3 frases)
2. **Evaluación de Riesgo** (bajo/medio/alto/crítico con justificación)
3. **Recomendaciones Accionables** (3-5 priorizadas)

Responde en español rioplatense profesional.`;

    try {
      const response = await aiService.createResponse({
        input: prompt,
        instructions: `Eres un experto en análisis de telemetría vehicular y mantenimiento predictivo.
Analiza los datos proporcionados y genera insights accionables para fleet managers.
Sé específico, usa números, y prioriza recomendaciones por impacto.`,
        model: 'gpt-4o',
        reasoning_effort: 'medium',
        verbosity: 'medium',
        store: false
      });
      
      // Parsear respuesta
      const text = response.output_text;
      
      // Extraer secciones (simplificado)
      const summaryMatch = text.match(/Resumen Ejecutivo[:\s]*([\s\S]*?)(?=Evaluación|$)/i);
      const riskMatch = text.match(/Evaluación de Riesgo[:\s]*([\s\S]*?)(?=Recomendaciones|$)/i);
      const recsMatch = text.match(/Recomendaciones[:\s]*([\s\S]*?)$/i);
      
      return {
        summary: summaryMatch?.[1]?.trim() || text.slice(0, 500),
        riskAssessment: riskMatch?.[1]?.trim() || 'No determinado',
        recommendations: recsMatch?.[1]?.split('\n').filter(r => r.trim()).slice(0, 5) || [],
        confidenceLevel: data.anomalies.length > 10 ? 'high' : data.anomalies.length > 3 ? 'medium' : 'low'
      };
      
    } catch (error) {
      logger.error('[PatternDetectionEngine] Error generando AI insights', { error });
      return {
        summary: 'Análisis estadístico completado. Insights de IA no disponibles.',
        riskAssessment: 'Requiere análisis manual',
        recommendations: ['Revisar anomalías detectadas', 'Verificar zonas de riesgo geográfico'],
        confidenceLevel: 'low'
      };
    }
  }
  
  // ==================== HELPERS ====================
  
  private buildWhereClause(input: PatternInput) {
    return {
      Session: { organizationId: input.organizationId },
      ...(input.vehicleId ? { Session: { vehicleId: input.vehicleId } } : {}),
      ...(input.startDate || input.endDate ? {
        timestamp: {
          ...(input.startDate ? { gte: input.startDate } : {}),
          ...(input.endDate ? { lte: input.endDate } : {})
        }
      } : {})
    };
  }
  
  private buildWhereSQL(where: any): any {
    // Simplified - Prisma handles this
    return where;
  }
  
  private mean(values: number[]): number {
    if (values.length === 0) return 0;
    return values.reduce((a, b) => a + b, 0) / values.length;
  }
  
  private stdDev(values: number[]): number {
    if (values.length === 0) return 0;
    const avg = this.mean(values);
    const squareDiffs = values.map(v => Math.pow(v - avg, 2));
    return Math.sqrt(this.mean(squareDiffs));
  }
  
  private pearsonCorrelation(x: number[], y: number[]): number {
    const n = Math.min(x.length, y.length);
    if (n < 2) return 0;
    
    const meanX = this.mean(x.slice(0, n));
    const meanY = this.mean(y.slice(0, n));
    
    let num = 0, denX = 0, denY = 0;
    for (let i = 0; i < n; i++) {
      const dx = x[i] - meanX;
      const dy = y[i] - meanY;
      num += dx * dy;
      denX += dx * dx;
      denY += dy * dy;
    }
    
    const den = Math.sqrt(denX * denY);
    return den === 0 ? 0 : num / den;
  }
  
  private linearRegressionSlope(x: number[], y: number[]): number {
    const n = x.length;
    const meanX = this.mean(x);
    const meanY = this.mean(y);
    
    let num = 0, den = 0;
    for (let i = 0; i < n; i++) {
      num += (x[i] - meanX) * (y[i] - meanY);
      den += (x[i] - meanX) * (x[i] - meanX);
    }
    
    return den === 0 ? 0 : num / den;
  }
  
  private linearRegressionRSquared(x: number[], y: number[]): number {
    const n = x.length;
    const meanY = this.mean(y);
    const slope = this.linearRegressionSlope(x, y);
    const intercept = meanY - slope * this.mean(x);
    
    let ssRes = 0, ssTot = 0;
    for (let i = 0; i < n; i++) {
      const predicted = slope * x[i] + intercept;
      ssRes += (y[i] - predicted) * (y[i] - predicted);
      ssTot += (y[i] - meanY) * (y[i] - meanY);
    }
    
    return ssTot === 0 ? 0 : 1 - (ssRes / ssTot);
  }
  
  private severityToNumber(severity: string): number {
    const map: Record<string, number> = {
      'LOW': 1,
      'MEDIUM': 2,
      'HIGH': 3,
      'CRITICAL': 4
    };
    return map[severity] || 0;
  }
  
  private calculateRiskLevel(eventRate: number): 'low' | 'medium' | 'high' | 'critical' {
    if (eventRate > 0.1) return 'critical';
    if (eventRate > 0.05) return 'high';
    if (eventRate > 0.02) return 'medium';
    return 'low';
  }
  
  private calculateRiskLevelFromSeverity(avgSeverity: number): 'low' | 'medium' | 'high' | 'critical' {
    if (avgSeverity > 3.5) return 'critical';
    if (avgSeverity > 2.5) return 'high';
    if (avgSeverity > 1.5) return 'medium';
    return 'low';
  }
  
  private interpretCorrelation(sensorA: string, sensorB: string, correlation: number): string {
    const strength = Math.abs(correlation) > 0.8 ? 'fuerte' : 'moderada';
    const direction = correlation > 0 ? 'positiva' : 'negativa';
    
    const physicalPairs: Record<string, string> = {
      'ax_az': 'Frenado/aceleración afecta inclinación longitudinal',
      'ay_az': 'Curvas afectan balance lateral',
      'gx_roll': 'Velocidad angular X determina balance',
      'gy_pitch': 'Velocidad angular Y determina cabeceo',
      'accmag_ax': 'Magnitud dominada por aceleración longitudinal',
      'accmag_ay': 'Magnitud dominada por aceleración lateral'
    };
    
    const key = [sensorA, sensorB].sort().join('_');
    const physical = physicalPairs[key] || 'Correlación detectada entre sensores';
    
    return `Correlación ${strength} ${direction}: ${physical}`;
  }
}

// Singleton export
export const patternDetectionEngine = new PatternDetectionEngine();
