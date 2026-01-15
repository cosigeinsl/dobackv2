-- ========================================
-- Migration 008: Sistema de Estudiantes para Formación (FIXED)
-- ========================================
-- Tablas para gestionar estudiantes/conductores en formación
-- Autor: Sistema DobackSoft
-- Fecha: 2026-01-13
-- Fix: Organization.id es TEXT, no UUID

-- ========================================
-- TABLA: students (Estudiantes/Conductores)
-- ========================================
CREATE TABLE IF NOT EXISTS students (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    
    -- Datos personales
    name VARCHAR(200) NOT NULL,
    email VARCHAR(200),
    phone VARCHAR(50),
    dni VARCHAR(20),
    
    -- Datos de licencia
    license_type VARCHAR(50), -- B, C, D, E, etc.
    license_number VARCHAR(50),
    license_expiry DATE,
    
    -- Estado y nivel
    status VARCHAR(50) DEFAULT 'activo' CHECK (status IN ('activo', 'inactivo', 'graduado', 'suspendido')),
    level VARCHAR(50) DEFAULT 'novato' CHECK (level IN ('novato', 'principiante', 'intermedio', 'avanzado', 'experto', 'master')),
    
    -- Metadatos
    notes TEXT,
    photo_url TEXT,
    
    -- Organización (TEXT porque Organization.id es TEXT)
    organization_id TEXT NOT NULL REFERENCES "Organization"(id) ON DELETE CASCADE,
    instructor_id TEXT REFERENCES "User"(id) ON DELETE SET NULL,
    
    -- Auditoría
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ========================================
-- TABLA: student_progress (Progreso acumulado)
-- ========================================
CREATE TABLE IF NOT EXISTS student_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    
    -- Métricas acumuladas
    total_hours NUMERIC(8,2) DEFAULT 0,
    total_km NUMERIC(10,2) DEFAULT 0,
    total_sessions INT DEFAULT 0,
    total_evaluations INT DEFAULT 0,
    
    -- Puntuaciones
    average_score NUMERIC(5,2),
    best_score INT,
    worst_score INT,
    last_score INT,
    
    -- Progreso
    approved_sessions INT DEFAULT 0,
    failed_sessions INT DEFAULT 0,
    improvement_rate NUMERIC(5,2), -- Porcentaje de mejora
    
    -- Gamificación
    xp_points INT DEFAULT 0,
    badges TEXT[] DEFAULT '{}',
    
    -- Fechas
    first_session_date TIMESTAMP,
    last_session_date TIMESTAMP,
    
    -- Auditoría
    updated_at TIMESTAMP DEFAULT NOW(),
    
    -- Solo un registro por estudiante
    CONSTRAINT student_progress_unique UNIQUE (student_id)
);

-- ========================================
-- TABLA: student_badges (Logros desbloqueados)
-- ========================================
CREATE TABLE IF NOT EXISTS student_badges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    
    badge_code VARCHAR(50) NOT NULL, -- codigo único del badge
    badge_name VARCHAR(100) NOT NULL, -- nombre visible
    badge_description TEXT,
    badge_icon VARCHAR(50), -- emoji o icono
    badge_category VARCHAR(50), -- conduccion, seguridad, velocidad, etc.
    
    -- Cuándo se obtuvo
    earned_at TIMESTAMP DEFAULT NOW(),
    session_id TEXT, -- Sesión donde se ganó (opcional, TEXT porque Session.id es TEXT)
    
    -- Evitar duplicados
    CONSTRAINT student_badges_unique UNIQUE (student_id, badge_code)
);

-- ========================================
-- ÍNDICES
-- ========================================
CREATE INDEX IF NOT EXISTS idx_students_org ON students(organization_id);
CREATE INDEX IF NOT EXISTS idx_students_status ON students(status);
CREATE INDEX IF NOT EXISTS idx_students_level ON students(level);
CREATE INDEX IF NOT EXISTS idx_students_instructor ON students(instructor_id);
CREATE INDEX IF NOT EXISTS idx_students_email ON students(email) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_students_dni ON students(dni) WHERE dni IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_student_progress_student ON student_progress(student_id);
CREATE INDEX IF NOT EXISTS idx_student_progress_score ON student_progress(average_score);

CREATE INDEX IF NOT EXISTS idx_student_badges_student ON student_badges(student_id);
CREATE INDEX IF NOT EXISTS idx_student_badges_code ON student_badges(badge_code);

-- ========================================
-- TRIGGERS
-- ========================================
CREATE OR REPLACE FUNCTION update_students_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_students_updated_at ON students;
CREATE TRIGGER trigger_students_updated_at
    BEFORE UPDATE ON students
    FOR EACH ROW
    EXECUTE FUNCTION update_students_updated_at();

DROP TRIGGER IF EXISTS trigger_student_progress_updated_at ON student_progress;
CREATE TRIGGER trigger_student_progress_updated_at
    BEFORE UPDATE ON student_progress
    FOR EACH ROW
    EXECUTE FUNCTION update_students_updated_at();

-- ========================================
-- BADGES PREDEFINIDOS
-- ========================================
-- Estos son los badges disponibles en el sistema
COMMENT ON TABLE student_badges IS 'Logros/badges ganados por estudiantes';

-- Lista de badges disponibles (para referencia, no insertamos datos):
-- primera_sesion: "Primera Sesión" - Completar la primera sesión
-- sin_eventos: "Conducción Perfecta" - Sesión sin ningún evento
-- mejora_10: "En Progreso" - Mejorar 10 puntos respecto a sesión anterior
-- aprobado_consecutivo_5: "Constancia" - 5 sesiones aprobadas consecutivas
-- km_100: "Centenario" - Acumular 100 km
-- km_500: "Viajero" - Acumular 500 km
-- km_1000: "Experto en Ruta" - Acumular 1000 km
-- horas_10: "10 Horas" - Acumular 10 horas de conducción
-- horas_50: "Veterano" - Acumular 50 horas
-- puntuacion_90: "Excelencia" - Obtener 90+ en una evaluación
-- puntuacion_100: "Perfección" - Obtener 100 en una evaluación
-- nocturno: "Búho" - Completar sesión nocturna
-- lluvia: "Conductor Seguro" - Completar sesión con lluvia
-- emergencia: "Respuesta Rápida" - Completar emergencia exitosamente

-- ========================================
-- COMENTARIOS
-- ========================================
COMMENT ON TABLE students IS 'Estudiantes/conductores en formación';
COMMENT ON COLUMN students.level IS 'Nivel de habilidad: novato, principiante, intermedio, avanzado, experto, master';
COMMENT ON COLUMN students.status IS 'Estado: activo, inactivo, graduado, suspendido';

COMMENT ON TABLE student_progress IS 'Progreso acumulado de cada estudiante';
COMMENT ON COLUMN student_progress.xp_points IS 'Puntos de experiencia para gamificación';
COMMENT ON COLUMN student_progress.badges IS 'Array de códigos de badges obtenidos (deprecado, usar student_badges)';

-- ========================================
-- VERIFICACIÓN
-- ========================================
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'students') THEN
        RAISE NOTICE '✅ Tabla students creada correctamente';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'student_progress') THEN
        RAISE NOTICE '✅ Tabla student_progress creada correctamente';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'student_badges') THEN
        RAISE NOTICE '✅ Tabla student_badges creada correctamente';
    END IF;
END $$;
