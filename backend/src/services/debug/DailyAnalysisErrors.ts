/**
 * 🔧 DailyAnalysisErrors - Tipos de error específicos para el analizador diario
 * 
 * Define tipos de error específicos para cada fase del análisis.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

export enum AnalysisPhase {
    PARSING_GPS = 'PARSING_GPS',
    PARSING_ESTABILIDAD = 'PARSING_ESTABILIDAD',
    PARSING_ROTATIVO = 'PARSING_ROTATIVO',
    SESSION_DETECTION = 'SESSION_DETECTION',
    SESSION_CORRELATION = 'SESSION_CORRELATION',
    SESSION_VALIDATION = 'SESSION_VALIDATION',
    STABILITY_ANALYSIS = 'STABILITY_ANALYSIS',
    VELOCITY_ANALYSIS = 'VELOCITY_ANALYSIS',
    OPERATIONAL_KEYS = 'OPERATIONAL_KEYS',
    ROUTE_BUILDING = 'ROUTE_BUILDING',
    NARRATIVE_GENERATION = 'NARRATIVE_GENERATION',
    GEOCODING = 'GEOCODING'
}

export class AnalysisError extends Error {
    constructor(
        public phase: AnalysisPhase,
        message: string,
        public originalError?: Error,
        public context?: Record<string, any>
    ) {
        super(message);
        this.name = 'AnalysisError';
    }

    toJSON() {
        return {
            phase: this.phase,
            message: this.message,
            originalError: this.originalError?.message,
            context: this.context
        };
    }
}

export class ParsingError extends AnalysisError {
    constructor(
        phase: AnalysisPhase,
        message: string,
        public fileName?: string,
        public lineNumber?: number,
        originalError?: Error
    ) {
        super(phase, message, originalError, { fileName, lineNumber });
        this.name = 'ParsingError';
    }
}

export class GeocodingError extends AnalysisError {
    constructor(
        message: string,
        public lat?: number,
        public lon?: number,
        public retryCount?: number,
        originalError?: Error
    ) {
        super(AnalysisPhase.GEOCODING, message, originalError, { lat, lon, retryCount });
        this.name = 'GeocodingError';
    }
}

/**
 * Retry logic para operaciones externas
 */
export async function withRetry<T>(
    operation: () => Promise<T>,
    maxRetries: number = 3,
    delayMs: number = 1000,
    phase: AnalysisPhase
): Promise<T> {
    let lastError: Error | undefined;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            return await operation();
        } catch (error) {
            lastError = error instanceof Error ? error : new Error(String(error));
            
            if (attempt < maxRetries) {
                const delay = delayMs * attempt; // Exponential backoff
                await new Promise(resolve => setTimeout(resolve, delay));
                continue;
            }
            
            throw new AnalysisError(
                phase,
                `Operation failed after ${maxRetries} attempts: ${lastError.message}`,
                lastError,
                { attempts: maxRetries }
            );
        }
    }

    throw lastError || new Error('Unknown error in retry logic');
}

