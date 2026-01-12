-- ============================================================
-- 05_create_processing_logs.sql
-- Crea tabla de logs de procesamiento para trazabilidad
-- Registra cada sesión procesada con métricas y errores
-- Idempotente + índices
-- ============================================================

BEGIN;

-- 1) Crear tabla processing_logs
CREATE TABLE IF NOT EXISTS processing_logs (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    session_id TEXT NOT NULL,
    parser_version INTEGER NOT NULL DEFAULT 2,
    processing_version VARCHAR(20) DEFAULT '1.0',
    config_version VARCHAR(20) DEFAULT '1.0',
    status VARCHAR(20) NOT NULL CHECK (status IN ('success', 'error', 'skipped', 'partial')),
    started_at TIMESTAMP NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMP,
    duration_ms INTEGER,
    
    -- Métricas de procesamiento
    measurements_processed INTEGER DEFAULT 0,
    events_generated INTEGER DEFAULT 0,
    files_count INTEGER DEFAULT 0,
    
    -- Validaciones
    has_gps_geometry BOOLEAN DEFAULT false,
    has_stability_events BOOLEAN DEFAULT false,
    physics_validation_passed BOOLEAN DEFAULT false,
    
    -- Errores y warnings
    error_message TEXT,
    warnings JSONB DEFAULT '[]'::jsonb,
    metadata JSONB DEFAULT '{}'::jsonb,
    
    -- Auditoría
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    
    -- Relación con Session
    CONSTRAINT fk_processing_logs_session
        FOREIGN KEY (session_id)
        REFERENCES "Session"(id)
        ON DELETE CASCADE
);

-- 2) Comentarios
COMMENT ON TABLE processing_logs IS 
    'Logs de procesamiento de sesiones para trazabilidad y monitoreo';
COMMENT ON COLUMN processing_logs.parser_version IS 
    'Versión del parser usado (1=v1, 2=v2 con fix 100x)';
COMMENT ON COLUMN processing_logs.processing_version IS 
    'Versión del pipeline de procesamiento';
COMMENT ON COLUMN processing_logs.config_version IS 
    'Versión de la configuración de upload usada';
COMMENT ON COLUMN processing_logs.status IS 
    'Estado: success=OK, error=falló, skipped=omitido, partial=parcial';
COMMENT ON COLUMN processing_logs.physics_validation_passed IS 
    'Si pasó validación física (az ≈ 9.81 m/s²)';

-- 3) Índices para queries frecuentes
CREATE INDEX IF NOT EXISTS idx_processing_logs_session
    ON processing_logs(session_id);

CREATE INDEX IF NOT EXISTS idx_processing_logs_status
    ON processing_logs(status);

CREATE INDEX IF NOT EXISTS idx_processing_logs_created
    ON processing_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_processing_logs_parser_version
    ON processing_logs(parser_version);

CREATE INDEX IF NOT EXISTS idx_processing_logs_status_created
    ON processing_logs(status, created_at DESC);

-- 4) Trigger para actualizar updated_at
CREATE OR REPLACE FUNCTION processing_logs_update_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    
    -- Calcular duración si finished_at está presente
    IF NEW.finished_at IS NOT NULL AND NEW.started_at IS NOT NULL THEN
        NEW.duration_ms = EXTRACT(EPOCH FROM (NEW.finished_at - NEW.started_at)) * 1000;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_processing_logs_update ON processing_logs;
CREATE TRIGGER trg_processing_logs_update
    BEFORE UPDATE ON processing_logs
    FOR EACH ROW
    EXECUTE FUNCTION processing_logs_update_timestamp();

COMMIT;

-- Verificación
SELECT 
    table_name,
    column_name,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE table_name = 'processing_logs'
ORDER BY ordinal_position;

-- Ver índices creados
SELECT indexname, indexdef
FROM pg_indexes
WHERE tablename = 'processing_logs'
ORDER BY indexname;

