/**
 * FASE 2: Contextual Severity Adjuster
 * 
 * Ajusta la severidad de eventos basándose en factores contextuales
 * SIN modificar la severidad base (que viene del SI).
 * 
 * Los ajustes se almacenan en `details.context` para trazabilidad.
 * 
 * PRINCIPIO FUNDAMENTAL:
 * - `event.severity` = INMUTABLE (clasificación base desde SI)
 * - `details.context.adjustedSeverity` = severidad ajustada por contexto
 * - `details.context.adjustments` = array de ajustes aplicados
 * 
 * @author DobackSoft
 * @version 1.0
 */

import { SLOPE_THRESHOLDS_DEG } from './unitsConfig';

export type NormalizedSeverity = 'LEVE' | 'MODERADA' | 'GRAVE';

export interface SeverityAdjustment {
    factor: string;              // Nombre del factor (ej: 'slope', 'speed', 'weather')
    reason: string;              // Descripción del ajuste
    impact: 'increase' | 'decrease';  // Dirección del ajuste
    magnitude: number;           // Magnitud del ajuste (0-1)
}

export interface ContextualSeverityResult {
    baseSeverity: NormalizedSeverity;      // Severidad original (del SI)
    adjustedSeverity: NormalizedSeverity;  // Severidad después de ajustes
    adjustments: SeverityAdjustment[];     // Lista de ajustes aplicados
    totalAdjustment: number;               // Ajuste total aplicado (-1 a +1)
}

export interface EventContext {
    // Contexto de pendiente
    pitch?: number;                  // Ángulo de inclinación (°)
    
    // Contexto de velocidad
    speed?: number;                  // Velocidad actual (km/h)
    speedLimit?: number;             // Límite de velocidad (km/h)
    
    // Contexto de emergencia
    rotativo?: boolean;              // Estado del rotativo
    
    // Contexto meteorológico (Fase 8)
    weather?: 'lluvia' | 'nieve' | 'niebla' | 'despejado';
    
    // Contexto de zona (Fase 7)
    roadType?: 'urbano' | 'interurbano' | 'autopista';
    isBlackSpot?: boolean;           // ¿Es un punto negro conocido?
}

/**
 * Mapeo de severidad a valor numérico (para cálculos)
 */
const SEVERITY_TO_VALUE: Record<NormalizedSeverity, number> = {
    'LEVE': 1,
    'MODERADA': 2,
    'GRAVE': 3
};

/**
 * Mapeo inverso (valor a severidad)
 */
const VALUE_TO_SEVERITY: Record<number, NormalizedSeverity> = {
    1: 'LEVE',
    2: 'MODERADA',
    3: 'GRAVE'
};

/**
 * Ajustador contextual de severidad
 */
export class ContextualSeverityAdjuster {
    
    /**
     * Ajusta la severidad de un evento basándose en su contexto
     * 
     * @param baseSeverity - Severidad base del evento (del SI)
     * @param context - Contexto del evento
     * @returns Resultado con severidad ajustada y lista de ajustes
     */
    adjust(
        baseSeverity: NormalizedSeverity,
        context: EventContext
    ): ContextualSeverityResult {
        const adjustments: SeverityAdjustment[] = [];
        
        // 1. Ajuste por pendiente pronunciada
        const slopeAdjustment = this.adjustForSlope(context.pitch);
        if (slopeAdjustment) {
            adjustments.push(slopeAdjustment);
        }
        
        // 2. Ajuste por exceso de velocidad
        const speedAdjustment = this.adjustForSpeed(context.speed, context.speedLimit);
        if (speedAdjustment) {
            adjustments.push(speedAdjustment);
        }
        
        // 3. Ajuste por contexto de emergencia
        const emergencyAdjustment = this.adjustForEmergency(context.rotativo);
        if (emergencyAdjustment) {
            adjustments.push(emergencyAdjustment);
        }
        
        // 4. Calcular ajuste total
        const totalAdjustment = this.calculateTotalAdjustment(adjustments);
        
        // 5. Aplicar ajuste a la severidad
        const adjustedSeverity = this.applySeverityAdjustment(
            baseSeverity,
            totalAdjustment
        );
        
        return {
            baseSeverity,
            adjustedSeverity,
            adjustments,
            totalAdjustment
        };
    }
    
    /**
     * Ajuste por pendiente pronunciada
     * 
     * Rationale: Una curva en pendiente pronunciada es más peligrosa
     * que la misma curva en terreno plano.
     */
    private adjustForSlope(pitch?: number): SeverityAdjustment | null {
        if (pitch === undefined || pitch === null) {
            return null;
        }
        
        const absPitch = Math.abs(pitch);
        
        // Pendiente pronunciada (> 12°)
        if (absPitch >= SLOPE_THRESHOLDS_DEG.PRONUNCIADA) {
            const magnitude = Math.min((absPitch - 12) / 10, 0.5);  // Max +0.5
            
            return {
                factor: 'slope',
                reason: `Pendiente pronunciada de ${absPitch.toFixed(1)}°`,
                impact: 'increase',
                magnitude
            };
        }
        
        return null;
    }
    
    /**
     * Ajuste por exceso de velocidad
     * 
     * Rationale: Eventos a alta velocidad son más peligrosos.
     */
    private adjustForSpeed(speed?: number, speedLimit?: number): SeverityAdjustment | null {
        if (!speed || !speedLimit) {
            return null;
        }
        
        const excess = speed - speedLimit;
        
        // Exceso significativo (>20 km/h)
        if (excess > 20) {
            const magnitude = Math.min(excess / 50, 0.3);  // Max +0.3
            
            return {
                factor: 'speed',
                reason: `Exceso de velocidad: ${excess.toFixed(0)} km/h sobre límite`,
                impact: 'increase',
                magnitude
            };
        }
        
        return null;
    }
    
    /**
     * Ajuste por contexto de emergencia
     * 
     * Rationale: Eventos durante emergencias (rotativo ON) son esperados
     * y menos críticos.
     */
    private adjustForEmergency(rotativo?: boolean): SeverityAdjustment | null {
        if (rotativo === true) {
            return {
                factor: 'emergency',
                reason: 'Contexto de emergencia (rotativo activo)',
                impact: 'decrease',
                magnitude: 0.2  // Reducir -0.2
            };
        }
        
        return null;
    }
    
    /**
     * Calcula el ajuste total sumando todos los ajustes individuales
     * 
     * @param adjustments - Lista de ajustes
     * @returns Ajuste total (-1 a +1)
     */
    private calculateTotalAdjustment(adjustments: SeverityAdjustment[]): number {
        let total = 0;
        
        for (const adj of adjustments) {
            const value = adj.impact === 'increase' ? adj.magnitude : -adj.magnitude;
            total += value;
        }
        
        // Clamp entre -1 y +1
        return Math.min(Math.max(total, -1), 1);
    }
    
    /**
     * Aplica el ajuste numérico a la severidad
     * 
     * @param baseSeverity - Severidad base
     * @param adjustment - Ajuste a aplicar (-1 a +1)
     * @returns Nueva severidad
     */
    private applySeverityAdjustment(
        baseSeverity: NormalizedSeverity,
        adjustment: number
    ): NormalizedSeverity {
        const baseValue = SEVERITY_TO_VALUE[baseSeverity];
        
        // Aplicar ajuste (multiplicamos por 2 para que ±0.5 cambie un nivel)
        const adjustedValue = baseValue + (adjustment * 2);
        
        // Clamp entre 1 (LEVE) y 3 (GRAVE)
        const clampedValue = Math.round(
            Math.min(Math.max(adjustedValue, 1), 3)
        ) as 1 | 2 | 3;
        
        return VALUE_TO_SEVERITY[clampedValue];
    }
}

/**
 * Instancia por defecto del ajustador
 */
export const contextualSeverityAdjuster = new ContextualSeverityAdjuster();

/**
 * Helper para formatear ajustes contextuales para almacenamiento
 */
export function formatContextualAdjustments(
    result: ContextualSeverityResult
): Record<string, any> {
    return {
        baseSeverity: result.baseSeverity,
        adjustedSeverity: result.adjustedSeverity,
        totalAdjustment: result.totalAdjustment,
        adjustments: result.adjustments.map(adj => ({
            factor: adj.factor,
            reason: adj.reason,
            impact: adj.impact,
            magnitude: adj.magnitude
        }))
    };
}
