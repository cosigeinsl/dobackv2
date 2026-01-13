/**
 * FASE -1: Event Detector Factory
 * 
 * DETECTOR CANÓNICO: EventDetectorWithGPS
 * - Fuente única de verdad para generación de eventos
 * - Correlaciona estabilidad + GPS + CAN
 * - Usado en producción
 * 
 * DECISIÓN TÉCNICA: Constraint único previene duplicados
 * - @@unique([session_id, timestamp, type])
 * - Upsert con update:{} (inmutable)
 */

import { EventDetectorWithGPS } from './EventDetectorWithGPS';
import { AdvancedEventDetector } from './AdvancedEventDetector';

export interface IEventDetector {
    detectEvents(sessionId: string): Promise<DetectionResult>;
}

export interface DetectionResult {
    success: boolean;
    eventsGenerated: number;
    skipped?: boolean;
    reason?: string;
    errors?: string[];
}

/**
 * Factory para crear detector canónico
 * 
 * @example
 * ```typescript
 * const detector = EventDetectorFactory.createDetector();
 * const result = await detector.detectEvents(sessionId);
 * ```
 */
export class EventDetectorFactory {
    private static readonly CANONICAL_DETECTOR = 'EventDetectorWithGPS';
    
    /**
     * Crea el detector canónico
     * 
     * @param mode - 'production' (default) usa EventDetectorWithGPS
     *               'experimental' usa AdvancedEventDetector si feature flag activo
     * @returns Detector canónico
     */
    static createDetector(mode: 'production' | 'experimental' = 'production'): IEventDetector {
        // Feature flag opcional para testing experimental
        const useAdvanced = process.env.USE_ADVANCED_DETECTOR === 'true';
        
        if (mode === 'experimental' && useAdvanced) {
            console.warn('[EventDetectorFactory] Usando AdvancedEventDetector (experimental)');
            return new AdvancedEventDetector();
        }
        
        // CANÓNICO: EventDetectorWithGPS
        return new EventDetectorWithGPS();
    }
    
    /**
     * Devuelve el nombre del detector canónico
     * Útil para logging y auditoría
     */
    static getCanonicalName(): string {
        return this.CANONICAL_DETECTOR;
    }
    
    /**
     * Verifica si un detector es el canónico
     */
    static isCanonical(detectorName: string): boolean {
        return detectorName === this.CANONICAL_DETECTOR;
    }
}
