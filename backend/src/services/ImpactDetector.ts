/**
 * FASE 3A: Impact Detector
 * 
 * Detector simplificado de impactos verticales (baches, badenes)
 * basado en aceleración vertical (az).
 * 
 * SIMPLIFICACIÓN: Usa stability_events (no tabla separada)
 * 
 * @author DobackSoft
 * @version 1.0
 */

import { IMPACT_THRESHOLDS_MS2, G_MS2, toGs } from '../utils/unitsConfig';
import { logger } from '../utils/logger';

export interface ImpactEvent {
    type: 'IMPACTO_BACHE_LEVE' | 'IMPACTO_BACHE_MODERADO' | 'IMPACTO_BACHE_SEVERO';
    severity: 'LEVE' | 'MODERADA' | 'GRAVE';
    verticalAccel: number;  // az en m/s²
    verticalAccelGs: number;  // az en g (para logs)
    speed?: number;
    timestamp: Date;
    lat?: number;
    lon?: number;
    description: string;
}

export interface ImpactDetectorConfig {
    // Umbrales de impacto (m/s²)
    leveThreshold: number;      // default: 14.7 m/s² (1.5g)
    moderadoThreshold: number;  // default: 19.6 m/s² (2.0g)
    severoThreshold: number;    // default: 24.5 m/s² (2.5g)
    
    // Deduplicación temporal (ms)
    deduplicationWindowMs: number;  // default: 1000ms (1 segundo)
    
    // Velocidad mínima para detectar (km/h)
    minSpeedKmh: number;  // default: 5 km/h
}

/**
 * Configuración por defecto del detector de impactos
 */
export const DEFAULT_IMPACT_CONFIG: ImpactDetectorConfig = {
    leveThreshold: IMPACT_THRESHOLDS_MS2.LEVE,
    moderadoThreshold: IMPACT_THRESHOLDS_MS2.MODERADO,
    severoThreshold: IMPACT_THRESHOLDS_MS2.SEVERO,
    deduplicationWindowMs: 1000,  // 1 segundo
    minSpeedKmh: 5
};

/**
 * Detector de impactos verticales (baches)
 */
export class ImpactDetector {
    private config: ImpactDetectorConfig;
    private lastImpactTimestamp: Date | null = null;
    
    constructor(config: Partial<ImpactDetectorConfig> = {}) {
        this.config = { ...DEFAULT_IMPACT_CONFIG, ...config };
    }
    
    /**
     * Detecta impactos verticales basándose en az
     * 
     * @param verticalAccel - Aceleración vertical (az) en m/s²
     * @param speed - Velocidad en km/h
     * @param timestamp - Timestamp del evento
     * @param lat - Latitud (opcional)
     * @param lon - Longitud (opcional)
     * @returns Evento de impacto o null
     */
    detect(
        verticalAccel: number,
        speed: number,
        timestamp: Date,
        lat?: number,
        lon?: number
    ): ImpactEvent | null {
        // 1. Filtrar si velocidad es muy baja
        if (speed < this.config.minSpeedKmh) {
            return null;
        }
        
        // 2. Calcular magnitud absoluta de az
        const absVerticalAccel = Math.abs(verticalAccel);
        
        // 3. Verificar si supera umbral mínimo
        if (absVerticalAccel < this.config.leveThreshold) {
            return null;  // No es un impacto significativo
        }
        
        // 4. Deduplicación temporal
        if (this.shouldDeduplicate(timestamp)) {
            return null;
        }
        
        // 5. Clasificar impacto
        const impactEvent = this.classifyImpact(
            absVerticalAccel,
            speed,
            timestamp,
            lat,
            lon
        );
        
        // 6. Actualizar último timestamp
        if (impactEvent) {
            this.lastImpactTimestamp = timestamp;
        }
        
        return impactEvent;
    }
    
    /**
     * Verifica si debe deduplicar el impacto
     * 
     * Evita detectar múltiples impactos en ventana temporal
     */
    private shouldDeduplicate(timestamp: Date): boolean {
        if (!this.lastImpactTimestamp) {
            return false;
        }
        
        const timeDiffMs = timestamp.getTime() - this.lastImpactTimestamp.getTime();
        
        if (timeDiffMs < this.config.deduplicationWindowMs) {
            logger.debug('Impacto deduplicado', {
                timeDiffMs,
                windowMs: this.config.deduplicationWindowMs
            });
            return true;
        }
        
        return false;
    }
    
    /**
     * Clasifica el impacto según magnitud
     */
    private classifyImpact(
        absVerticalAccel: number,
        speed: number,
        timestamp: Date,
        lat?: number,
        lon?: number
    ): ImpactEvent {
        // Convertir a g para descripción
        const verticalAccelGs = toGs(absVerticalAccel);
        
        // Clasificar según umbrales
        if (absVerticalAccel >= this.config.severoThreshold) {
            return {
                type: 'IMPACTO_BACHE_SEVERO',
                severity: 'GRAVE',
                verticalAccel: absVerticalAccel,
                verticalAccelGs,
                speed,
                timestamp,
                lat,
                lon,
                description: `Impacto severo: ${verticalAccelGs.toFixed(2)}g (${absVerticalAccel.toFixed(1)} m/s²)`
            };
        } else if (absVerticalAccel >= this.config.moderadoThreshold) {
            return {
                type: 'IMPACTO_BACHE_MODERADO',
                severity: 'MODERADA',
                verticalAccel: absVerticalAccel,
                verticalAccelGs,
                speed,
                timestamp,
                lat,
                lon,
                description: `Impacto moderado: ${verticalAccelGs.toFixed(2)}g (${absVerticalAccel.toFixed(1)} m/s²)`
            };
        } else {
            return {
                type: 'IMPACTO_BACHE_LEVE',
                severity: 'LEVE',
                verticalAccel: absVerticalAccel,
                verticalAccelGs,
                speed,
                timestamp,
                lat,
                lon,
                description: `Impacto leve: ${verticalAccelGs.toFixed(2)}g (${absVerticalAccel.toFixed(1)} m/s²)`
            };
        }
    }
    
    /**
     * Resetea el estado del detector (útil para nuevas sesiones)
     */
    reset(): void {
        this.lastImpactTimestamp = null;
    }
    
    /**
     * Obtiene el último timestamp de impacto (para debugging)
     */
    getLastImpactTimestamp(): Date | null {
        return this.lastImpactTimestamp;
    }
}

/**
 * Instancia por defecto del detector
 */
export const impactDetector = new ImpactDetector();

/**
 * Helper para formatear impactos para almacenamiento
 */
export function formatImpactForStorage(impact: ImpactEvent): Record<string, any> {
    return {
        verticalAccel: impact.verticalAccel,
        verticalAccelGs: impact.verticalAccelGs,
        speed: impact.speed,
        lat: impact.lat,
        lon: impact.lon,
        description: impact.description
    };
}
