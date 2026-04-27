-- ========================================
-- Migration 007: Crear tabla evaluations
-- ========================================
-- Tabla para evaluaciones de sesiones por instructores
-- Autor: Sistema DobackSoft
-- Fecha: 2026-01-13

-- Eliminar tabla si existe (para desarrollo)
DROP TABLE IF EXISTS evaluations CASCADE;

-- Crear tabla evaluations
CREATE TABLE evaluations (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    session_id TEXT NOT NULL REFERENCES "Session"(id) ON DELETE CASCADE,
    instructor_id TEXT NOT NULL REFERENCES "User"(id) ON DELETE SET NULL,
    student_id TEXT, -- ID del estudiante/conductor evaluado (puede ser NULL)
    student_name VARCHAR(200), -- Nombre del estudiante si no está en sistema
    score INT NOT NULL CHECK (score >= 0 AND score <= 100),
    status VARCHAR(50) NOT NULL CHECK (status IN ('aprobado', 'mejorable', 'suspendido')),
    event_count INT DEFAULT 0,
    duration INT, -- Duración en segundos
    notes TEXT, -- Comentarios del instructor
    rating INT CHECK (rating >= 1 AND rating <= 5), -- Valoración con estrellas
    strong_points TEXT[], -- Puntos fuertes
    improvement_areas TEXT[], -- Áreas de mejora
    vehicle_id VARCHAR(50),
    vehicle_name VARCHAR(200),
    session_date TIMESTAMP,
    organization_id TEXT NOT NULL REFERENCES "Organization"(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Índices para búsquedas rápidas
CREATE INDEX idx_evaluations_session ON evaluations(session_id);
CREATE INDEX idx_evaluations_instructor ON evaluations(instructor_id);
CREATE INDEX idx_evaluations_org ON evaluations(organization_id);
CREATE INDEX idx_evaluations_status ON evaluations(status);
CREATE INDEX idx_evaluations_score ON evaluations(score);
CREATE INDEX idx_evaluations_date ON evaluations(session_date);
CREATE INDEX idx_evaluations_student ON evaluations(student_id) WHERE student_id IS NOT NULL;

-- Trigger para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION update_evaluations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_evaluations_updated_at
    BEFORE UPDATE ON evaluations
    FOR EACH ROW
    EXECUTE FUNCTION update_evaluations_updated_at();

-- Comentarios
COMMENT ON TABLE evaluations IS 'Evaluaciones de sesiones de conducción por instructores';
COMMENT ON COLUMN evaluations.session_id IS 'ID de la sesión evaluada';
COMMENT ON COLUMN evaluations.instructor_id IS 'ID del instructor que evalúa';
COMMENT ON COLUMN evaluations.student_id IS 'ID del estudiante/conductor (opcional)';
COMMENT ON COLUMN evaluations.score IS 'Puntuación de 0 a 100';
COMMENT ON COLUMN evaluations.status IS 'Estado: aprobado, mejorable, suspendido';
COMMENT ON COLUMN evaluations.rating IS 'Valoración de 1 a 5 estrellas';
COMMENT ON COLUMN evaluations.strong_points IS 'Array de puntos fuertes';
COMMENT ON COLUMN evaluations.improvement_areas IS 'Array de áreas a mejorar';

-- Mensaje de confirmación
DO $$
BEGIN
    RAISE NOTICE '✅ Tabla evaluations creada exitosamente';
    RAISE NOTICE '✅ Índices creados';
    RAISE NOTICE '✅ Trigger de updated_at configurado';
END $$;
