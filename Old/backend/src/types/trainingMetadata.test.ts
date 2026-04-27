/**
 * FASE 6: Tests para Training Metadata Types
 */

import {
    DriverProfile,
    TrainingMetadata,
    isValidTrainingMetadata,
    createInitialTrainingMetadata,
    markAsEvaluated,
    convertToReference
} from './trainingMetadata';

describe('TrainingMetadata Types', () => {
    describe('isValidTrainingMetadata', () => {
        it('debe aceptar metadata vacío', () => {
            expect(isValidTrainingMetadata({})).toBe(true);
        });
        
        it('debe aceptar metadata completo válido', () => {
            const metadata: TrainingMetadata = {
                driverProfile: 'novice',
                isTrainingSession: true,
                instructorId: 'instructor-1',
                trainingNotes: 'Sesión inicial',
                trainingObjectives: ['Mejorar giros', 'Reducir velocidad'],
                evaluated: false,
                tags: ['formacion', 'inicial']
            };
            
            expect(isValidTrainingMetadata(metadata)).toBe(true);
        });
        
        it('debe rechazar driverProfile inválido', () => {
            const metadata = {
                driverProfile: 'invalid'
            };
            
            expect(isValidTrainingMetadata(metadata)).toBe(false);
        });
        
        it('debe rechazar isTrainingSession no booleano', () => {
            const metadata = {
                isTrainingSession: 'true'
            };
            
            expect(isValidTrainingMetadata(metadata)).toBe(false);
        });
        
        it('debe rechazar evaluated no booleano', () => {
            const metadata = {
                evaluated: 1
            };
            
            expect(isValidTrainingMetadata(metadata)).toBe(false);
        });
        
        it('debe rechazar evaluationId sin evaluated=true', () => {
            const metadata = {
                evaluationId: 'eval-1',
                evaluated: false
            };
            
            expect(isValidTrainingMetadata(metadata)).toBe(false);
        });
        
        it('debe aceptar evaluationId con evaluated=true', () => {
            const metadata = {
                evaluationId: 'eval-1',
                evaluated: true
            };
            
            expect(isValidTrainingMetadata(metadata)).toBe(true);
        });
        
        it('debe rechazar null', () => {
            expect(isValidTrainingMetadata(null)).toBe(false);
        });
        
        it('debe rechazar undefined', () => {
            expect(isValidTrainingMetadata(undefined)).toBe(false);
        });
        
        it('debe rechazar string', () => {
            expect(isValidTrainingMetadata('metadata')).toBe(false);
        });
    });
    
    describe('createInitialTrainingMetadata', () => {
        it('debe crear metadata inicial con valores por defecto', () => {
            const metadata = createInitialTrainingMetadata();
            
            expect(metadata.driverProfile).toBe('intermediate');
            expect(metadata.isTrainingSession).toBe(false);
            expect(metadata.evaluated).toBe(false);
            expect(metadata.tags).toEqual([]);
        });
        
        it('debe crear metadata inicial con perfil novice', () => {
            const metadata = createInitialTrainingMetadata('novice', true);
            
            expect(metadata.driverProfile).toBe('novice');
            expect(metadata.isTrainingSession).toBe(true);
            expect(metadata.evaluated).toBe(false);
        });
        
        it('debe crear metadata inicial con perfil expert', () => {
            const metadata = createInitialTrainingMetadata('expert', false);
            
            expect(metadata.driverProfile).toBe('expert');
            expect(metadata.isTrainingSession).toBe(false);
        });
    });
    
    describe('markAsEvaluated', () => {
        it('debe marcar metadata como evaluado', () => {
            const initial = createInitialTrainingMetadata();
            const evaluated = markAsEvaluated(initial, 'eval-123', 85);
            
            expect(evaluated.evaluated).toBe(true);
            expect(evaluated.evaluationId).toBe('eval-123');
            expect(evaluated.evaluationScore).toBe(85);
            expect(evaluated.evaluatedAt).toBeDefined();
        });
        
        it('debe preservar metadata existente', () => {
            const initial: TrainingMetadata = {
                driverProfile: 'novice',
                isTrainingSession: true,
                instructorId: 'instructor-1',
                trainingNotes: 'Primera sesión',
                evaluated: false
            };
            
            const evaluated = markAsEvaluated(initial, 'eval-456', 72);
            
            expect(evaluated.driverProfile).toBe('novice');
            expect(evaluated.isTrainingSession).toBe(true);
            expect(evaluated.instructorId).toBe('instructor-1');
            expect(evaluated.trainingNotes).toBe('Primera sesión');
            expect(evaluated.evaluated).toBe(true);
            expect(evaluated.evaluationId).toBe('eval-456');
            expect(evaluated.evaluationScore).toBe(72);
        });
        
        it('debe generar timestamp de evaluación', () => {
            const initial = createInitialTrainingMetadata();
            const evaluated = markAsEvaluated(initial, 'eval-789', 90);
            
            expect(evaluated.evaluatedAt).toBeDefined();
            const timestamp = new Date(evaluated.evaluatedAt as string);
            expect(timestamp.getTime()).toBeGreaterThan(0);
        });
    });
    
    describe('convertToReference', () => {
        it('debe convertir a caso de buena práctica', () => {
            const initial = createInitialTrainingMetadata('expert');
            const reference = convertToReference(initial, 'good_practice');
            
            expect(reference.isReference).toBe(true);
            expect(reference.referenceCategory).toBe('good_practice');
        });
        
        it('debe convertir a caso de error común', () => {
            const initial = createInitialTrainingMetadata('novice');
            const reference = convertToReference(initial, 'common_error');
            
            expect(reference.isReference).toBe(true);
            expect(reference.referenceCategory).toBe('common_error');
        });
        
        it('debe convertir a caso crítico', () => {
            const initial = createInitialTrainingMetadata('intermediate');
            const reference = convertToReference(initial, 'critical_case');
            
            expect(reference.isReference).toBe(true);
            expect(reference.referenceCategory).toBe('critical_case');
        });
        
        it('debe preservar metadata existente', () => {
            const initial: TrainingMetadata = {
                driverProfile: 'expert',
                isTrainingSession: true,
                evaluated: true,
                evaluationId: 'eval-1',
                evaluationScore: 95,
                tags: ['excelente']
            };
            
            const reference = convertToReference(initial, 'good_practice');
            
            expect(reference.driverProfile).toBe('expert');
            expect(reference.isTrainingSession).toBe(true);
            expect(reference.evaluated).toBe(true);
            expect(reference.evaluationId).toBe('eval-1');
            expect(reference.evaluationScore).toBe(95);
            expect(reference.tags).toEqual(['excelente']);
            expect(reference.isReference).toBe(true);
            expect(reference.referenceCategory).toBe('good_practice');
        });
    });
    
    describe('Casos de uso completos', () => {
        it('debe soportar flujo completo de formación', () => {
            // 1. Crear sesión inicial de novato
            let metadata = createInitialTrainingMetadata('novice', true);
            expect(metadata.driverProfile).toBe('novice');
            expect(metadata.isTrainingSession).toBe(true);
            
            // 2. Añadir notas del instructor
            metadata = {
                ...metadata,
                instructorId: 'instructor-123',
                trainingNotes: 'Primera sesión. Necesita practicar giros.',
                trainingObjectives: ['Mejorar control en curvas', 'Reducir velocidad']
            };
            
            // 3. Evaluar la sesión
            metadata = markAsEvaluated(metadata, 'eval-abc', 68);
            expect(metadata.evaluated).toBe(true);
            expect(metadata.evaluationScore).toBe(68);
            
            // 4. Marcar como caso de estudio si es relevante
            if (metadata.evaluationScore && metadata.evaluationScore < 70) {
                metadata = convertToReference(metadata, 'common_error');
                expect(metadata.isReference).toBe(true);
                expect(metadata.referenceCategory).toBe('common_error');
            }
        });
        
        it('debe soportar sesión de referencia sin evaluación', () => {
            let metadata = createInitialTrainingMetadata('expert', false);
            
            // Marcar directamente como buena práctica
            metadata = convertToReference(metadata, 'good_practice');
            metadata = {
                ...metadata,
                tags: ['conduccion-defensiva', 'emergencias', 'referencia']
            };
            
            expect(metadata.isReference).toBe(true);
            expect(metadata.referenceCategory).toBe('good_practice');
            expect(metadata.evaluated).toBe(false);
            expect(metadata.tags?.length).toBe(3);
        });
    });
});
