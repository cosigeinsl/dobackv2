/**
 * FASE 4: Contextual Engine
 * 
 * Motor unificado de análisis contextual para eventos de estabilidad.
 * Integra todos los ajustes contextuales y proporciona cache por sesión.
 * 
 * ARQUITECTURA:
 * - Usa ContextualSeverityAdjuster para ajustar severidad
 * - Usa SlopeDetector para calcular riesgo por pendiente
 * - Cache de contexto por sesión (optimización)
 * - Extensible para Fase 8 (clima, límites velocidad)
 * 
 * @author DobackSoft
 * @version 1.0
 */

import { 
    ContextualSeverityAdjuster,
    EventContext,
    ContextualSeverityResult,
    NormalizedSeverity
} from '../utils/contextualSeverityAdjuster';
import { SlopeDetector } from './SlopeDetector';
import { logger } from '../utils/logger';

export interface EnrichedEventContext extends EventContext {
    // Contexto del vehículo
    vehicleId?: string;
    vehicleType?: string;  // 'ambulancia', 'policia', 'bomberos', etc.
    
    // Contexto de la sesión
    sessionId?: string;
    sessionDuration?: number;  // Duración total sesión (segundos)
    sessionDistance?: number;  // Distancia total sesión (km)
    
    // Contexto temporal
    timestamp?: Date;
    timeOfDay?: 'madrugada' | 'mañana' | 'tarde' | 'noche';
    dayOfWeek?: number;  // 0=domingo, 6=sábado
    
    // Contexto acumulado (histórico sesión)
    previousEvents?: number;  // Número de eventos previos en sesión
    averageSI?: number;       // SI promedio de la sesión
}

export interface ContextualAnalysisResult {
    // Severidad ajustada
    severityResult: ContextualSeverityResult;
    
    // Factores de riesgo adicionales
    riskFactors: {
        slope?: number;        // Factor riesgo pendiente (0-1)
        fatigue?: number;      // Factor riesgo fatiga (0-1) - Fase 6
        congestion?: number;   // Factor riesgo congestión (0-1) - Fase 8
        overall: number;       // Factor riesgo total (0-1)
    };
    
    // Recomendaciones
    recommendations: string[];
    
    // Metadata
    analysisTimestamp: Date;
    cacheHit: boolean;
}

/**
 * Cache de contexto por sesión
 */
interface SessionContextCache {
    sessionId: string;
    context: Partial<EnrichedEventContext>;
    lastUpdate: Date;
    hitCount: number;
}

/**
 * Motor de análisis contextual unificado
 */
export class ContextualEngine {
    private severityAdjuster: ContextualSeverityAdjuster;
    private slopeDetector: SlopeDetector;
    private sessionCache: Map<string, SessionContextCache> = new Map();
    
    // Configuración de cache
    private readonly CACHE_TTL_MS = 300000;  // 5 minutos
    private readonly MAX_CACHE_SIZE = 100;
    
    constructor() {
        this.severityAdjuster = new ContextualSeverityAdjuster();
        this.slopeDetector = new SlopeDetector();
    }
    
    /**
     * Analiza un evento con todo su contexto
     * 
     * @param baseSeverity - Severidad base del evento (del SI)
     * @param context - Contexto enriquecido del evento
     * @returns Análisis contextual completo
     */
    analyze(
        baseSeverity: NormalizedSeverity,
        context: EnrichedEventContext
    ): ContextualAnalysisResult {
        const startTime = Date.now();
        
        // 1. Obtener contexto cacheado de sesión (si existe)
        const cachedContext = this.getCachedContext(context.sessionId);
        const enrichedContext = { ...cachedContext, ...context };
        
        // 2. Ajustar severidad con ContextualSeverityAdjuster
        const severityResult = this.severityAdjuster.adjust(
            baseSeverity,
            enrichedContext
        );
        
        // 3. Calcular factores de riesgo adicionales
        const riskFactors = this.calculateRiskFactors(enrichedContext);
        
        // 4. Generar recomendaciones
        const recommendations = this.generateRecommendations(
            severityResult,
            riskFactors,
            enrichedContext
        );
        
        // 5. Actualizar cache de sesión
        if (context.sessionId) {
            this.updateSessionCache(context.sessionId, enrichedContext);
        }
        
        const analysisTime = Date.now() - startTime;
        
        logger.debug('Análisis contextual completado', {
            sessionId: context.sessionId,
            baseSeverity,
            adjustedSeverity: severityResult.adjustedSeverity,
            overallRisk: riskFactors.overall,
            analysisTimeMs: analysisTime,
            cacheHit: cachedContext !== null
        });
        
        return {
            severityResult,
            riskFactors,
            recommendations,
            analysisTimestamp: new Date(),
            cacheHit: cachedContext !== null
        };
    }
    
    /**
     * Calcula factores de riesgo adicionales
     */
    private calculateRiskFactors(context: EnrichedEventContext): {
        slope?: number;
        fatigue?: number;
        congestion?: number;
        overall: number;
    } {
        const factors: { slope?: number; fatigue?: number; congestion?: number } = {};
        
        // Factor de riesgo por pendiente
        if (context.pitch !== undefined) {
            factors.slope = this.slopeDetector.getSlopeRiskFactor(context.pitch);
        }
        
        // Factor de riesgo por fatiga (Fase 6 - preparación)
        if (context.sessionDuration !== undefined) {
            factors.fatigue = this.calculateFatigueRisk(context.sessionDuration);
        }
        
        // Factor de riesgo por congestión (Fase 8 - preparación)
        // factors.congestion = this.calculateCongestionRisk(context);
        
        // Calcular riesgo total (promedio ponderado)
        const validFactors = Object.values(factors).filter(f => f !== undefined) as number[];
        const overall = validFactors.length > 0
            ? validFactors.reduce((sum, f) => sum + f, 0) / validFactors.length
            : 0;
        
        return {
            ...factors,
            overall
        };
    }
    
    /**
     * Calcula factor de riesgo por fatiga
     * Basado en duración de la sesión
     */
    private calculateFatigueRisk(sessionDurationSeconds: number): number {
        // Umbral: > 4 horas = riesgo alto
        const hours = sessionDurationSeconds / 3600;
        
        if (hours < 2) return 0;        // Sin riesgo
        if (hours < 4) return 0.3;      // Riesgo leve
        if (hours < 6) return 0.6;      // Riesgo moderado
        return 0.9;                     // Riesgo alto
    }
    
    /**
     * Genera recomendaciones basadas en el análisis
     */
    private generateRecommendations(
        severityResult: ContextualSeverityResult,
        riskFactors: { slope?: number; fatigue?: number; overall: number },
        context: EnrichedEventContext
    ): string[] {
        const recommendations: string[] = [];
        
        // Recomendaciones por severidad ajustada
        if (severityResult.adjustedSeverity === 'GRAVE') {
            recommendations.push('Revisar maniobra inmediatamente con el conductor');
            recommendations.push('Considerar formación específica en este tipo de situación');
        }
        
        // Recomendaciones por ajustes aplicados
        for (const adjustment of severityResult.adjustments) {
            if (adjustment.factor === 'slope' && adjustment.magnitude > 0.3) {
                recommendations.push('Zona con pendiente pronunciada: reducir velocidad en futuros trayectos');
            }
            if (adjustment.factor === 'speed' && adjustment.magnitude > 0.2) {
                recommendations.push('Exceso de velocidad detectado: revisar límites de velocidad');
            }
        }
        
        // Recomendaciones por fatiga
        if (riskFactors.fatigue && riskFactors.fatigue > 0.6) {
            recommendations.push('Sesión prolongada detectada: considerar descanso');
        }
        
        // Recomendación por acumulación de eventos
        if (context.previousEvents && context.previousEvents > 5) {
            recommendations.push('Múltiples eventos en esta sesión: revisar condiciones de conducción');
        }
        
        // Si no hay recomendaciones específicas
        if (recommendations.length === 0 && severityResult.adjustedSeverity !== 'LEVE') {
            recommendations.push('Revisar contexto del evento con el conductor');
        }
        
        return recommendations;
    }
    
    /**
     * Obtiene contexto cacheado de sesión
     */
    private getCachedContext(sessionId?: string): Partial<EnrichedEventContext> | null {
        if (!sessionId) return null;
        
        const cached = this.sessionCache.get(sessionId);
        
        if (!cached) return null;
        
        // Verificar TTL
        const age = Date.now() - cached.lastUpdate.getTime();
        if (age > this.CACHE_TTL_MS) {
            this.sessionCache.delete(sessionId);
            return null;
        }
        
        cached.hitCount++;
        return cached.context;
    }
    
    /**
     * Actualiza cache de contexto de sesión
     */
    private updateSessionCache(
        sessionId: string,
        context: Partial<EnrichedEventContext>
    ): void {
        // Limpiar cache si supera tamaño máximo
        if (this.sessionCache.size >= this.MAX_CACHE_SIZE) {
            this.clearOldestCacheEntries();
        }
        
        // Preservar hitCount si ya existe
        const existing = this.sessionCache.get(sessionId);
        const hitCount = existing ? existing.hitCount : 0;
        
        this.sessionCache.set(sessionId, {
            sessionId,
            context: {
                vehicleId: context.vehicleId,
                vehicleType: context.vehicleType,
                sessionDuration: context.sessionDuration,
                sessionDistance: context.sessionDistance,
                averageSI: context.averageSI
            },
            lastUpdate: new Date(),
            hitCount
        });
    }
    
    /**
     * Limpia entradas más antiguas del cache
     */
    private clearOldestCacheEntries(): void {
        const entries = Array.from(this.sessionCache.entries());
        entries.sort((a, b) => a[1].lastUpdate.getTime() - b[1].lastUpdate.getTime());
        
        // Eliminar 20% más antiguos
        const toRemove = Math.ceil(entries.length * 0.2);
        for (let i = 0; i < toRemove; i++) {
            this.sessionCache.delete(entries[i][0]);
        }
        
        logger.debug('Cache limpiado', {
            removed: toRemove,
            remaining: this.sessionCache.size
        });
    }
    
    /**
     * Limpia cache de una sesión específica
     */
    clearSessionCache(sessionId: string): void {
        this.sessionCache.delete(sessionId);
    }
    
    /**
     * Limpia todo el cache
     */
    clearAllCache(): void {
        this.sessionCache.clear();
        logger.info('Cache de ContextualEngine limpiado completamente');
    }
    
    /**
     * Obtiene estadísticas del cache
     */
    getCacheStats(): {
        size: number;
        maxSize: number;
        entries: Array<{ sessionId: string; hitCount: number; age: number }>;
    } {
        const now = Date.now();
        const entries = Array.from(this.sessionCache.entries()).map(([sessionId, cache]) => ({
            sessionId,
            hitCount: cache.hitCount,
            age: now - cache.lastUpdate.getTime()
        }));
        
        return {
            size: this.sessionCache.size,
            maxSize: this.MAX_CACHE_SIZE,
            entries
        };
    }
}

/**
 * Instancia por defecto del motor contextual
 */
export const contextualEngine = new ContextualEngine();
