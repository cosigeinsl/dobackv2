/**
 * @deprecated ⚠️ EXPERIMENTAL - NO USAR EN NUEVO CÓDIGO
 *
 * Esta factory nunca fue usada en producción. No hay rutas ni servicios activos
 * que la instancien. AutoSessionProcessor usa EventDetectorWithGPS directamente.
 * Excluido de compilación en tsconfig.json.
 *
 * NOTA: EventDetectorWithGPS importa `DetectionResult` como type-only desde aquí.
 * Si se elimina este archivo en el futuro, mover DetectionResult a EventDetectorWithGPS.
 *
 * Para detección de eventos en producción, usar SIEMPRE:
 * ```typescript
 * import { EventDetectorWithGPS } from './EventDetectorWithGPS';
 * ```
 *
 * DETECTOR CANÓNICO: EventDetectorWithGPS
 *
 * FASE -1: Event Detector Factory (experimental)
 *
 * DECISIÓN TÉCNICA: Constraint único previene duplicados
 * - @@unique([session_id, timestamp, type])
 * - Upsert con update:{} (inmutable)
 */

import { EventDetectorWithGPS } from './EventDetectorWithGPS';
import { AdvancedEventDetector } from './AdvancedEventDetector';
import { createLogger } from '../utils/logger';

const logger = createLogger('EventDetectorFactory');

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
 * ⚠️ IMPORTANTE: Todos los servicios deben usar este factory
 * para garantizar consistencia en la detección de eventos.
 * 
 * DETECTOR CANÓNICO: EventDetectorWithGPS
 * - Usado en todas las rutas activas (/api/generate-events, /api/generate-events/session/:id)
 * - Usado en todos los servicios (UploadPostProcessor, AutoSessionProcessor, BulkProcessingService)
 * - Reemplaza el detector legacy generateStabilityEventsForSession
 * 
 * @example
 * ```typescript
 * const detector = EventDetectorFactory.createDetector();
 * const result = await detector.detectEvents(sessionId);
 * ```
 * 
 * @example Uso directo (recomendado):
 * ```typescript
 * import { EventDetectorWithGPS } from './EventDetectorWithGPS';
 * const detector = new EventDetectorWithGPS();
 * const result = await detector.detectarYGuardarEventos(sessionId);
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
            logger.warn('Usando AdvancedEventDetector (experimental)');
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
