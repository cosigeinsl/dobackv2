/**
 * FASE 6: Training Metadata Types
 * 
 * Define tipos para metadata de formación de conductores
 * almacenada en el campo trainingMetadata de Session
 */

/**
 * Perfil del conductor
 */
export type DriverProfile = 'novice' | 'intermediate' | 'expert';

/**
 * Metadata de formación completa
 */
export interface TrainingMetadata {
    /**
     * Perfil del conductor (novato, intermedio, experto)
     */
    driverProfile?: DriverProfile;
    
    /**
     * Indica si es una sesión de formación
     */
    isTrainingSession?: boolean;
    
    /**
     * ID del instructor (opcional)
     */
    instructorId?: string;
    
    /**
     * Notas u observaciones del instructor
     */
    trainingNotes?: string;
    
    /**
     * Objetivos de formación para esta sesión
     */
    trainingObjectives?: string[];
    
    /**
     * Indica si la sesión ha sido evaluada
     */
    evaluated?: boolean;
    
    /**
     * ID de la evaluación (si evaluated = true)
     */
    evaluationId?: string;
    
    /**
     * Fecha de la evaluación
     */
    evaluatedAt?: Date | string;
    
    /**
     * Puntuación de la evaluación (0-100)
     */
    evaluationScore?: number;
    
    /**
     * Tags asociados a la sesión de formación
     */
    tags?: string[];
    
    /**
     * Indica si es una sesión de referencia (caso de estudio)
     */
    isReference?: boolean;
    
    /**
     * Categoría de la sesión de referencia
     */
    referenceCategory?: 'good_practice' | 'common_error' | 'critical_case';
}

/**
 * Helper para validar training metadata
 */
export function isValidTrainingMetadata(data: unknown): data is TrainingMetadata {
    if (!data || typeof data !== 'object') return false;
    const d = data as Record<string, unknown>;

    // Validar driverProfile si existe
    if (d.driverProfile && !['novice', 'intermediate', 'expert'].includes(d.driverProfile as string)) {
        return false;
    }

    // Validar isTrainingSession si existe
    if (d.isTrainingSession !== undefined && typeof d.isTrainingSession !== 'boolean') {
        return false;
    }

    // Validar evaluated si existe
    if (d.evaluated !== undefined && typeof d.evaluated !== 'boolean') {
        return false;
    }

    // Si tiene evaluationId, debe estar evaluated
    if (d.evaluationId && !d.evaluated) {
        return false;
    }

    return true;
}

/**
 * Helper para crear training metadata inicial
 */
export function createInitialTrainingMetadata(
    driverProfile: DriverProfile = 'intermediate',
    isTrainingSession: boolean = false
): TrainingMetadata {
    return {
        driverProfile,
        isTrainingSession,
        evaluated: false,
        tags: []
    };
}

/**
 * Helper para marcar sesión como evaluada
 */
export function markAsEvaluated(
    metadata: TrainingMetadata,
    evaluationId: string,
    score: number
): TrainingMetadata {
    return {
        ...metadata,
        evaluated: true,
        evaluationId,
        evaluationScore: score,
        evaluatedAt: new Date().toISOString()
    };
}

/**
 * Helper para convertir a caso de estudio
 */
export function convertToReference(
    metadata: TrainingMetadata,
    category: 'good_practice' | 'common_error' | 'critical_case'
): TrainingMetadata {
    return {
        ...metadata,
        isReference: true,
        referenceCategory: category
    };
}
