-- ============================================
-- MIGRATION 006: Casos de Estudio para Formación (VERSION FINAL)
-- Descripción: Tabla para guardar sesiones/tramos como casos de estudio
-- Fecha: 2026-01-13
-- Compatible con esquema Prisma existente
-- ============================================

-- Tabla principal de casos de estudio
CREATE TABLE IF NOT EXISTS case_studies (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::TEXT,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    type VARCHAR(50) NOT NULL CHECK (type IN ('buena-practica', 'error-comun', 'caso-critico')),
    tags TEXT[], -- Array de tags para filtrado
    score INT CHECK (score >= 0 AND score <= 100), -- Puntuación 0-100
    
    -- Referencia a sesión completa (TEXT para compatibilidad con Prisma)
    session_id TEXT REFERENCES "Session"(id) ON DELETE CASCADE,
    vehicle_id VARCHAR(50) NOT NULL,
    vehicle_name VARCHAR(200),
    
    -- Metadatos de la sesión/tramo
    event_count INT DEFAULT 0,
    duration INT, -- Duración en segundos
    distance NUMERIC(10, 2), -- Distancia en km
    avg_speed NUMERIC(6, 2), -- Velocidad promedio
    max_speed NUMERIC(6, 2), -- Velocidad máxima
    rotativo_time INT, -- Tiempo con rotativo encendido (segundos)
    
    -- Fecha del recorrido (no de creación del caso)
    session_date TIMESTAMP,
    
    -- Thumbnail/preview
    thumbnail_url TEXT,
    
    -- Control de favoritos
    is_favorite BOOLEAN DEFAULT false,
    
    -- Auditoría (TEXT para compatibilidad con Prisma)
    created_by TEXT REFERENCES "User"(id) ON DELETE SET NULL,
    organization_id TEXT REFERENCES "Organization"(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    
    -- Constraint de validación
    CONSTRAINT case_studies_valid_score CHECK (score IS NULL OR (score >= 0 AND score <= 100))
);

-- Índices para optimizar búsquedas
CREATE INDEX IF NOT EXISTS idx_case_studies_organization ON case_studies(organization_id);
CREATE INDEX IF NOT EXISTS idx_case_studies_type ON case_studies(type);
CREATE INDEX IF NOT EXISTS idx_case_studies_session ON case_studies(session_id);
CREATE INDEX IF NOT EXISTS idx_case_studies_vehicle ON case_studies(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_case_studies_created_by ON case_studies(created_by);
CREATE INDEX IF NOT EXISTS idx_case_studies_favorite ON case_studies(is_favorite) WHERE is_favorite = true;
CREATE INDEX IF NOT EXISTS idx_case_studies_date ON case_studies(session_date DESC);
CREATE INDEX IF NOT EXISTS idx_case_studies_tags ON case_studies USING GIN(tags); -- Índice GIN para arrays

-- Trigger para actualizar updated_at automáticamente
CREATE OR REPLACE FUNCTION update_case_studies_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_update_case_studies_updated_at ON case_studies;
CREATE TRIGGER trigger_update_case_studies_updated_at
    BEFORE UPDATE ON case_studies
    FOR EACH ROW
    EXECUTE FUNCTION update_case_studies_updated_at();

-- Comentarios para documentación
COMMENT ON TABLE case_studies IS 'Casos de estudio guardados para formación de conductores de emergencias';
COMMENT ON COLUMN case_studies.type IS 'Tipo de caso: buena-practica, error-comun, caso-critico';
COMMENT ON COLUMN case_studies.tags IS 'Array de tags para categorización y búsqueda (ej: nocturno, lluvia, exceso-velocidad)';
COMMENT ON COLUMN case_studies.score IS 'Puntuación general del caso (0-100), puede ser NULL si no aplica';
COMMENT ON COLUMN case_studies.session_id IS 'Referencia a la sesión completa (NULL si es un tramo específico)';
COMMENT ON COLUMN case_studies.event_count IS 'Número total de eventos de estabilidad en el caso';
COMMENT ON COLUMN case_studies.rotativo_time IS 'Tiempo total con rotativo encendido en segundos';
COMMENT ON COLUMN case_studies.session_date IS 'Fecha del recorrido original (no la fecha de creación del caso)';

-- Verificar que la migración se aplicó correctamente
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'case_studies') THEN
        RAISE NOTICE '✅ Tabla case_studies creada correctamente';
        RAISE NOTICE '✅ 8 índices creados';
        RAISE NOTICE '✅ Trigger creado';
        RAISE NOTICE '';
        RAISE NOTICE '🎉 MIGRATION 006 COMPLETADA EXITOSAMENTE';
    ELSE
        RAISE EXCEPTION '❌ Error: Tabla case_studies no fue creada';
    END IF;
END $$;
