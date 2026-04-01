/**
 * @deprecated ⚠️ EXPERIMENTAL - NO USAR EN NUEVO CÓDIGO
 *
 * Este detector compuesto no está importado en ningún lugar del código de
 * producción. Solo es referenciado en su propio test.
 * Excluido de compilación en tsconfig.json.
 *
 * Para detección de eventos en producción, usar SIEMPRE:
 * ```typescript
 * import { EventDetectorWithGPS } from './EventDetectorWithGPS';
 * ```
 *
 * DETECTOR CANÓNICO: EventDetectorWithGPS
 *
 * FASE 5: Compound Event Detector (experimental)
 *
 * Orquestador de múltiples detectores de eventos de estabilidad.
 * Consolida eventos de diferentes fuentes, prioriza y deduplica.
 *
 * ARQUITECTURA:
 * - Integra EventDetectorWithGPS (detector principal)
 * - Integra SlopeDetector (pendientes)
 * - Integra ImpactDetector (baches)
 * - Integra ContextualEngine (análisis contextual)
 * - Priorización automática por severidad + tipo
 * - Deduplicación espaciotemporal
 *
 * @author DobackSoft
 * @version 1.0
 */

import { SlopeDetector, SlopeEvent } from './SlopeDetector';
import { ImpactDetector, ImpactEvent } from './ImpactDetector';
import { ContextualEngine, EnrichedEventContext } from './ContextualEngine';
import { EventSeverity } from '@prisma/client';
import { logger } from '../utils/logger';

/**
 * Evento unificado de cualquier detector
 */
export interface UnifiedEvent {
    // Identificación
    id?: string;
    source: 'stability' | 'slope' | 'impact';  // Fuente del evento
    
    // Clasificación
    type: string;
    severity: EventSeverity;
    baseSeverity?: EventSeverity;  // Severidad base (antes de ajuste contextual)
    
    // Temporal
    timestamp: Date;
    
    // Espacial
    lat?: number;
    lon?: number;
    
    // Datos IMU
    ax?: number;  // Aceleración lateral (m/s²)
    ay?: number;  // Aceleración longitudinal (m/s²)
    az?: number;  // Aceleración vertical (m/s²)
    roll?: number;
    pitch?: number;
    yaw?: number;
    
    // Velocidad
    speed?: number;  // km/h
    speedLimit?: number;
    
    // Metadata
    description?: string;
    interpolatedGPS?: boolean;
    turnDirection?: 'derecha' | 'izquierda' | 'frontal' | 'recto';
    rotativo?: boolean;
    
    // Análisis contextual
    contextualAnalysis?: {
        adjustedSeverity: EventSeverity;
        adjustments: Array<{
            factor: string;
            reason: string;
            impact: 'increase' | 'decrease';
            magnitude: number;
        }>;
        riskFactors: {
            slope?: number;
            fatigue?: number;
            overall: number;
        };
        recommendations: string[];
    };
    
    // Prioridad (calculada)
    priority?: number;  // 0-100, mayor = más prioritario
}

/**
 * Datos de entrada para detección
 */
export interface DetectionInput {
    // IMU
    ax: number;
    ay: number;
    az: number;
    roll: number;
    pitch: number;
    yaw: number;
    
    // GPS
    lat?: number;
    lon?: number;
    speed: number;  // km/h
    
    // CAN
    speedLimit?: number;
    rotativo?: boolean;
    
    // Temporal
    timestamp: Date;
    
    // Contexto de sesión (opcional)
    sessionId?: string;
    vehicleId?: string;
    vehicleType?: string;
    sessionDuration?: number;
    previousEvents?: number;
}

/**
 * Resultado de detección compuesta
 */
export interface CompoundDetectionResult {
    events: UnifiedEvent[];
    stats: {
        totalDetected: number;
        bySource: {
            stability: number;
            slope: number;
            impact: number;
        };
        bySeverity: {
            LEVE: number;
            MODERADA: number;
            GRAVE: number;
        };
        deduplicated: number;
    };
    executionTimeMs: number;
}

/**
 * Configuración del detector compuesto
 */
export interface CompoundDetectorConfig {
    // Detectores habilitados
    enableSlopeDetection: boolean;
    enableImpactDetection: boolean;
    enableContextualAnalysis: boolean;
    
    // Deduplicación
    spatialDeduplicationMeters: number;  // default: 10m
    temporalDeduplicationMs: number;     // default: 2000ms
    
    // Priorización
    priorityWeights: {
        severity: number;    // default: 0.6
        speed: number;       // default: 0.2
        contextual: number;  // default: 0.2
    };
    
    // Límites
    maxEventsPerDetection: number;  // default: 10
}

/**
 * Configuración por defecto
 */
export const DEFAULT_COMPOUND_CONFIG: CompoundDetectorConfig = {
    enableSlopeDetection: true,
    enableImpactDetection: true,
    enableContextualAnalysis: true,
    spatialDeduplicationMeters: 10,
    temporalDeduplicationMs: 2000,
    priorityWeights: {
        severity: 0.6,
        speed: 0.2,
        contextual: 0.2
    },
    maxEventsPerDetection: 10
};

/**
 * Detector compuesto que orquesta múltiples detectores
 */
export class CompoundEventDetector {
    private slopeDetector: SlopeDetector;
    private impactDetector: ImpactDetector;
    private contextualEngine: ContextualEngine;
    private config: CompoundDetectorConfig;
    
    constructor(config: Partial<CompoundDetectorConfig> = {}) {
        this.config = { ...DEFAULT_COMPOUND_CONFIG, ...config };
        this.slopeDetector = new SlopeDetector();
        this.impactDetector = new ImpactDetector();
        this.contextualEngine = new ContextualEngine();
    }
    
    /**
     * Detecta eventos usando todos los detectores habilitados
     */
    async detect(input: DetectionInput): Promise<CompoundDetectionResult> {
        const startTime = Date.now();
        
        const events: UnifiedEvent[] = [];
        const stats = {
            bySource: { stability: 0, slope: 0, impact: 0 },
            bySeverity: { LEVE: 0, MODERADA: 0, GRAVE: 0 }
        };
        
        // 1. Detectar eventos de pendiente
        if (this.config.enableSlopeDetection) {
            const slopeEvents = this.slopeDetector.detect(
                input.pitch,
                input.ay,
                input.speed,
                input.timestamp
            );
            
            for (const slopeEvent of slopeEvents) {
                events.push(this.convertSlopeEvent(slopeEvent, input));
                stats.bySource.slope++;
            }
        }
        
        // 2. Detectar impactos verticales
        if (this.config.enableImpactDetection) {
            const impactEvent = this.impactDetector.detect(
                input.az,
                input.speed,
                input.timestamp,
                input.lat,
                input.lon
            );
            
            if (impactEvent) {
                events.push(this.convertImpactEvent(impactEvent, input));
                stats.bySource.impact++;
            }
        }
        
        // 3. Análisis contextual (si está habilitado)
        if (this.config.enableContextualAnalysis) {
            for (const event of events) {
                await this.applyContextualAnalysis(event, input);
            }
        }
        
        // 4. Deduplicar eventos similares
        const deduplicatedEvents = this.deduplicateEvents(events);
        const deduplicatedCount = events.length - deduplicatedEvents.length;
        
        // 5. Calcular prioridades
        for (const event of deduplicatedEvents) {
            event.priority = this.calculatePriority(event);
        }
        
        // 6. Ordenar por prioridad (mayor primero)
        deduplicatedEvents.sort((a, b) => (b.priority || 0) - (a.priority || 0));
        
        // 7. Limitar eventos
        const finalEvents = deduplicatedEvents.slice(0, this.config.maxEventsPerDetection);
        
        // 8. Actualizar estadísticas
        for (const event of finalEvents) {
            const sev = (event.contextualAnalysis?.adjustedSeverity || event.severity) as keyof typeof stats.bySeverity;
            if (sev in stats.bySeverity) {
                stats.bySeverity[sev]++;
            }
        }
        
        const executionTime = Date.now() - startTime;
        
        logger.debug('Detección compuesta completada', {
            totalDetected: events.length,
            deduplicated: deduplicatedCount,
            final: finalEvents.length,
            timeMs: executionTime
        });
        
        return {
            events: finalEvents,
            stats: {
                totalDetected: events.length,
                bySource: stats.bySource,
                bySeverity: stats.bySeverity,
                deduplicated: deduplicatedCount
            },
            executionTimeMs: executionTime
        };
    }
    
    /**
     * Convierte SlopeEvent a UnifiedEvent
     */
    private convertSlopeEvent(slopeEvent: SlopeEvent, input: DetectionInput): UnifiedEvent {
        return {
            source: 'slope',
            type: slopeEvent.type,
            severity: slopeEvent.severity as EventSeverity,
            baseSeverity: slopeEvent.severity as EventSeverity,
            timestamp: slopeEvent.timestamp,
            lat: input.lat,
            lon: input.lon,
            ax: input.ax,
            ay: slopeEvent.longitudinalAccel,
            az: input.az,
            roll: input.roll,
            pitch: slopeEvent.pitch,
            yaw: input.yaw,
            speed: slopeEvent.speed,
            speedLimit: input.speedLimit,
            description: slopeEvent.description,
            rotativo: input.rotativo
        };
    }
    
    /**
     * Convierte ImpactEvent a UnifiedEvent
     */
    private convertImpactEvent(impactEvent: ImpactEvent, input: DetectionInput): UnifiedEvent {
        return {
            source: 'impact',
            type: impactEvent.type,
            severity: impactEvent.severity as EventSeverity,
            baseSeverity: impactEvent.severity as EventSeverity,
            timestamp: impactEvent.timestamp,
            lat: impactEvent.lat || input.lat,
            lon: impactEvent.lon || input.lon,
            ax: input.ax,
            ay: input.ay,
            az: impactEvent.verticalAccel,
            roll: input.roll,
            pitch: input.pitch,
            yaw: input.yaw,
            speed: impactEvent.speed,
            speedLimit: input.speedLimit,
            description: impactEvent.description,
            rotativo: input.rotativo
        };
    }
    
    /**
     * Aplica análisis contextual a un evento
     */
    private async applyContextualAnalysis(event: UnifiedEvent, input: DetectionInput): Promise<void> {
        const context: EnrichedEventContext = {
            vehicleId: input.vehicleId,
            vehicleType: input.vehicleType,
            sessionId: input.sessionId,
            sessionDuration: input.sessionDuration,
            timestamp: input.timestamp,
            previousEvents: input.previousEvents,
            pitch: event.pitch,
            speed: event.speed,
            speedLimit: event.speedLimit,
            rotativo: event.rotativo
        };
        
        const analysis = this.contextualEngine.analyze(
            event.baseSeverity || event.severity,
            context
        );
        
        event.contextualAnalysis = {
            adjustedSeverity: analysis.severityResult.adjustedSeverity as EventSeverity,
            adjustments: analysis.severityResult.adjustments,
            riskFactors: analysis.riskFactors,
            recommendations: analysis.recommendations
        };
    }
    
    /**
     * Deduplica eventos similares en tiempo/espacio
     */
    private deduplicateEvents(events: UnifiedEvent[]): UnifiedEvent[] {
        if (events.length <= 1) return events;
        
        const deduplicated: UnifiedEvent[] = [];
        
        for (const event of events) {
            const isDuplicate = deduplicated.some(existing => 
                this.areSimilarEvents(existing, event)
            );
            
            if (!isDuplicate) {
                deduplicated.push(event);
            }
        }
        
        return deduplicated;
    }
    
    /**
     * Determina si dos eventos son similares (duplicados)
     */
    private areSimilarEvents(event1: UnifiedEvent, event2: UnifiedEvent): boolean {
        // 1. Mismo tipo
        if (event1.type !== event2.type) return false;
        
        // 2. Cercanos en tiempo
        const timeDiffMs = Math.abs(event1.timestamp.getTime() - event2.timestamp.getTime());
        if (timeDiffMs > this.config.temporalDeduplicationMs) return false;
        
        // 3. Cercanos en espacio (si tienen GPS)
        if (event1.lat && event1.lon && event2.lat && event2.lon) {
            const distanceMeters = this.calculateDistance(
                event1.lat, event1.lon,
                event2.lat, event2.lon
            );
            
            if (distanceMeters > this.config.spatialDeduplicationMeters) return false;
        }
        
        return true;
    }
    
    /**
     * Calcula distancia en metros entre dos coordenadas GPS (Haversine)
     */
    private calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
        const R = 6371e3; // Radio de la Tierra en metros
        const φ1 = (lat1 * Math.PI) / 180;
        const φ2 = (lat2 * Math.PI) / 180;
        const Δφ = ((lat2 - lat1) * Math.PI) / 180;
        const Δλ = ((lon2 - lon1) * Math.PI) / 180;
        
        const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
                  Math.cos(φ1) * Math.cos(φ2) *
                  Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
        
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        
        return R * c;
    }
    
    /**
     * Calcula prioridad de un evento (0-100)
     */
    private calculatePriority(event: UnifiedEvent): number {
        const weights = this.config.priorityWeights;
        
        // 1. Componente de severidad (0-100)
        const adjustedSeverity = event.contextualAnalysis?.adjustedSeverity || event.severity;
        const severityScore = this.severityToScore(adjustedSeverity);
        
        // 2. Componente de velocidad (0-100)
        const speedScore = event.speed
            ? Math.min(100, (event.speed / 120) * 100)
            : 0;
        
        // 3. Componente contextual (0-100)
        const contextualScore = event.contextualAnalysis?.riskFactors.overall
            ? event.contextualAnalysis.riskFactors.overall * 100
            : 0;
        
        // Prioridad ponderada
        const priority = 
            severityScore * weights.severity +
            speedScore * weights.speed +
            contextualScore * weights.contextual;
        
        return Math.round(priority);
    }
    
    /**
     * Convierte severidad a score (0-100)
     */
    private severityToScore(severity: EventSeverity): number {
        switch (severity) {
            case 'GRAVE': return 100;
            case 'MODERADA': return 60;
            case 'LEVE': return 30;
            default: return 0;
        }
    }
    
    /**
     * Obtiene estadísticas del detector
     */
    getConfig(): CompoundDetectorConfig {
        return { ...this.config };
    }
    
    /**
     * Actualiza configuración
     */
    updateConfig(config: Partial<CompoundDetectorConfig>): void {
        this.config = { ...this.config, ...config };
    }
    
    /**
     * Resetea todos los detectores
     */
    reset(): void {
        this.slopeDetector = new SlopeDetector();
        this.impactDetector = new ImpactDetector();
        this.contextualEngine.clearAllCache();
    }
}

/**
 * Instancia por defecto del detector compuesto
 */
export const compoundDetector = new CompoundEventDetector();
