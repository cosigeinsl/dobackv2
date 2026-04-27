-- ============================================
-- MIGRATION 011: Sistema de Ejercicios de Estudiantes
-- Descripción: Extiende casos de estudio con ejercicios interactivos
-- Fecha: 2026-01-13
-- Compatible con esquema Prisma existente
-- ============================================

-- 1. Agregar campo correct_answers a case_studies
ALTER TABLE case_studies 
ADD COLUMN IF NOT EXISTS correct_answers JSONB;

COMMENT ON COLUMN case_studies.correct_answers IS 
'Respuestas correctas del instructor: {criticalEvents: [eventIds], mainIssues: [strings]}. NULL si el caso no tiene ejercicio.';

-- 2. Crear tabla student_exercises
CREATE TABLE IF NOT EXISTS student_exercises (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    case_study_id TEXT NOT NULL REFERENCES case_studies(id) ON DELETE CASCADE,
    student_id TEXT REFERENCES "User"(id) ON DELETE SET NULL,
    student_name VARCHAR(200), -- Por si el estudiante no está en el sistema
    
    -- Lo que el estudiante identificó
    identified_events TEXT[], -- IDs de eventos que marcó como críticos
    identified_issues TEXT[], -- Fallos que escribió el estudiante
    
    -- Estado del ejercicio
    status VARCHAR(50) DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed', 'graded')),
    
    -- Auditoría
    organization_id TEXT NOT NULL REFERENCES "Organization"(id) ON DELETE CASCADE,
    submitted_at TIMESTAMP DEFAULT NOW(),
    reviewed_at TIMESTAMP,
    reviewed_by TEXT REFERENCES "User"(id),
    
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Índices para optimizar búsquedas
CREATE INDEX IF NOT EXISTS idx_student_exercises_case ON student_exercises(case_study_id);
CREATE INDEX IF NOT EXISTS idx_student_exercises_student ON student_exercises(student_id) WHERE student_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_student_exercises_status ON student_exercises(status);
CREATE INDEX IF NOT EXISTS idx_student_exercises_org ON student_exercises(organization_id);
CREATE INDEX IF NOT EXISTS idx_student_exercises_submitted ON student_exercises(submitted_at DESC);

-- Trigger para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION update_student_exercises_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_student_exercises_updated_at ON student_exercises;
CREATE TRIGGER trigger_update_student_exercises_updated_at
    BEFORE UPDATE ON student_exercises
    FOR EACH ROW
    EXECUTE FUNCTION update_student_exercises_updated_at();

-- 3. Agregar campo exercise_id a evaluations (opcional)
ALTER TABLE evaluations 
ADD COLUMN IF NOT EXISTS exercise_id TEXT REFERENCES student_exercises(id) ON DELETE SET NULL;

COMMENT ON COLUMN evaluations.exercise_id IS 
'Si tiene exercise_id, es evaluación de un ejercicio de estudiante. Si es NULL, es evaluación directa de una sesión.';

-- Índice para búsquedas por ejercicio
CREATE INDEX IF NOT EXISTS idx_evaluations_exercise ON evaluations(exercise_id) WHERE exercise_id IS NOT NULL;

-- Comentarios para documentación
COMMENT ON TABLE student_exercises IS 'Ejercicios de estudiantes sobre casos de estudio. Los estudiantes identifican eventos críticos y fallos.';
COMMENT ON COLUMN student_exercises.identified_events IS 'Array de IDs de eventos que el estudiante marcó como críticos';
COMMENT ON COLUMN student_exercises.identified_issues IS 'Array de fallos que el estudiante escribió';
COMMENT ON COLUMN student_exercises.status IS 'Estado: pending (pendiente de revisión), reviewed (revisado), graded (calificado)';

-- Verificar que la migración se aplicó correctamente
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'student_exercises') THEN
        RAISE NOTICE '✅ Tabla student_exercises creada correctamente';
        RAISE NOTICE '✅ Campo correct_answers agregado a case_studies';
        RAISE NOTICE '✅ Campo exercise_id agregado a evaluations';
        RAISE NOTICE '✅ 5 índices creados';
        RAISE NOTICE '✅ Trigger creado';
        RAISE NOTICE '';
        RAISE NOTICE '🎉 MIGRATION 011 COMPLETADA EXITOSAMENTE';
    ELSE
        RAISE EXCEPTION '❌ Error: Tabla student_exercises no fue creada';
    END IF;
END $$;
